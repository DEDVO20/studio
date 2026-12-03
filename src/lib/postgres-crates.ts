import 'server-only';

import type { PoolClient } from 'pg';
import { billingDay, billingRangeBounds, isBillingDay } from '@/lib/billing-period';
import { unclassifiedCrateProduct, type CrateProductBalance } from '@/lib/crate-products';
import { query, withTransaction } from '@/lib/postgres';

type CrateReturn = {
  requestId: string;
  customerId: string;
  productId: string;
  quantity: number;
  createdBy: string;
  createdByName: string;
};

export const crateMovementQuantity = 'opening_quantity + delivered - received + classification_quantity';

export async function getCrateProductBalances(customerId: string, client?: PoolClient, cutoff?: Date): Promise<CrateProductBalance[]> {
  const sql = `
    SELECT m.product_id, COALESCE(p.name, MAX(NULLIF(m.product_name, '')), $3) AS product_name,
      SUM(${crateMovementQuantity})::text AS balance
    FROM crate_movements m LEFT JOIN products p ON p.id = m.product_id
    WHERE m.customer_id = $1 AND ($2::timestamptz IS NULL OR m.created_at < $2)
    GROUP BY m.product_id, p.name
    HAVING SUM(${crateMovementQuantity}) <> 0
    ORDER BY product_name, m.product_id
  `;
  const values = [customerId.toLowerCase(), cutoff ?? null, unclassifiedCrateProduct];
  type Row = { product_id: string | null; product_name: string; balance: string };
  const result = client ? await client.query<Row>(sql, values) : await query<Row>(sql, values);
  return result.rows.map((row) => ({ productId: row.product_id, productName: row.product_name, balance: Number(row.balance) }));
}

export async function listCrateActivity(bounds: { start: Date; end: Date }, customer: string, product = '') {
  const { rows } = await query<{
    customer_id: string;
    customer_name: string;
    product_id: string | null;
    product_name: string;
    opening: string;
    loaded: string;
    delivered: string;
    received: string;
    classified: string;
    closing: string;
  }>(`
    WITH balances AS (
      SELECT customer_id, product_id, MAX(customer_name) AS customer_snapshot, MAX(NULLIF(product_name, '')) AS product_snapshot,
        COALESCE(SUM(${crateMovementQuantity}) FILTER (WHERE created_at < $1), 0) AS opening,
        COALESCE(SUM(opening_quantity) FILTER (WHERE created_at >= $1), 0) AS loaded,
        COALESCE(SUM(delivered) FILTER (WHERE created_at >= $1), 0) AS delivered,
        COALESCE(SUM(received) FILTER (WHERE created_at >= $1), 0) AS received,
        COALESCE(SUM(classification_quantity) FILTER (WHERE created_at >= $1), 0) AS classified,
        SUM(${crateMovementQuantity}) AS closing
      FROM crate_movements
      WHERE created_at < $2
      GROUP BY customer_id, product_id
      HAVING BOOL_OR(created_at >= $1) OR SUM(${crateMovementQuantity}) <> 0
    ), named AS (
      SELECT b.*, COALESCE(c.name, b.customer_snapshot) AS customer_name,
        COALESCE(p.name, b.product_snapshot, $5) AS product_name
      FROM balances b LEFT JOIN customers c ON c.id::text = b.customer_id
      LEFT JOIN products p ON p.id = b.product_id
    )
    SELECT * FROM named
    WHERE ($3 = '' OR strpos(lower(customer_name), lower($3)) > 0)
      AND ($4 = '' OR strpos(lower(product_name), lower($4)) > 0)
    ORDER BY customer_name, product_name, customer_id, product_id
  `, [bounds.start, bounds.end, customer, product, unclassifiedCrateProduct]);
  return rows.map((row) => ({
    id: row.customer_id,
    name: row.customer_name,
    productId: row.product_id,
    productName: row.product_name,
    opening: Number(row.opening),
    loaded: Number(row.loaded),
    delivered: Number(row.delivered),
    received: Number(row.received),
    classified: Number(row.classified),
    closing: Number(row.closing),
  }));
}

export async function recordSaleCrates(client: PoolClient, input: {
  invoiceId: string;
  customerId: string;
  customerName: string;
  productId: string;
  productName: string;
  delivered: number;
  received: number;
  createdBy: string;
  createdByName: string;
}) {
  await client.query(
    `INSERT INTO crate_movements (
      invoice_id, customer_id, customer_name, product_id, product_name, delivered, received, created_by, created_by_name
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [input.invoiceId, input.customerId, input.customerName, input.productId, input.productName,
      input.delivered, input.received, input.createdBy, input.createdByName]
  );
}

export async function registerCrateReturn(input: CrateReturn) {
  return withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
      `crate-return:${input.requestId}`,
    ]);

    const customerResult = await client.query<{ name: string }>(
      'SELECT name FROM customers WHERE id = $1 FOR UPDATE',
      [input.customerId]
    );
    const customer = customerResult.rows[0];
    if (!customer) {
      throw new Error('Cliente no encontrado.');
    }

    const previous = await client.query<{
      customer_id: string;
      product_id: string | null;
      received: number;
      created_by: string;
    }>(
      'SELECT customer_id, product_id, received, created_by FROM crate_movements WHERE id = $1 AND received > 0 AND invoice_id IS NULL',
      [input.requestId]
    );
    const productBalance = (await getCrateProductBalances(input.customerId, client))
      .find((entry) => entry.productId === input.productId);
    const balance = productBalance?.balance ?? 0;
    const existing = previous.rows[0];
    if (existing) {
      if (existing.customer_id !== input.customerId || existing.product_id !== input.productId || existing.received !== input.quantity ||
          existing.created_by !== input.createdBy) {
        throw new Error('La devolución ya está registrada con otros datos.');
      }
      return balance;
    }

    const productName = productBalance?.productName ?? await crateProductName(client, input.productId);

    await client.query(
      `INSERT INTO crate_movements (
        id, customer_id, customer_name, product_id, product_name, received, created_by, created_by_name
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [input.requestId, input.customerId, customer.name, input.productId, productName,
        input.quantity, input.createdBy, input.createdByName]
    );

    return balance - input.quantity;
  });
}

export async function listReturnableCrateProducts() {
  const result = await query<{ id: string; name: string; sku: string }>(
    'SELECT id, name, sku FROM products WHERE returnable_crates_per_unit > 0 ORDER BY name, id'
  );
  return result.rows;
}

export async function getCrateSetup() {
  const [customers, products, openings] = await Promise.all([
    query<{ id: string; name: string; unclassified: string }>(`
      SELECT c.id, c.name, COALESCE(m.balance, 0)::text AS unclassified
      FROM customers c LEFT JOIN (
        SELECT customer_id, SUM(${crateMovementQuantity}) AS balance
        FROM crate_movements WHERE product_id IS NULL GROUP BY customer_id
      ) m ON m.customer_id = c.id::text
      ORDER BY c.name, c.id
    `),
    listReturnableCrateProducts(),
    query<{ customerId: string; productId: string; quantity: number }>(`
      SELECT customer_id AS "customerId", product_id AS "productId", opening_quantity AS quantity
      FROM crate_movements WHERE opening_quantity > 0 AND product_id IS NOT NULL
    `),
  ]);
  return { customers: customers.rows.map((row) => ({ ...row, unclassified: Number(row.unclassified) })),
    products, openings: openings.rows };
}

async function lockCrateCustomer(client: PoolClient, customerId: string) {
  const result = await client.query<{ name: string }>('SELECT name FROM customers WHERE id = $1 FOR UPDATE', [customerId]);
  if (!result.rows[0]) throw new Error('Cliente no encontrado.');
  return result.rows[0].name;
}

async function crateProductName(client: PoolClient, productId: string) {
  const result = await client.query<{ name: string }>(
    'SELECT name FROM products WHERE id = $1 AND returnable_crates_per_unit > 0', [productId]
  );
  if (!result.rows[0]) throw new Error('Selecciona un producto configurado con canastas retornables.');
  return result.rows[0].name;
}

export async function registerCrateOpeningBalance(input: {
  customerId: string;
  productId: string;
  quantity: number;
  effectiveDate: string;
  reference: string;
  createdBy: string;
  createdByName: string;
}) {
  if (!isBillingDay(input.effectiveDate) || input.effectiveDate > billingDay(new Date())) {
    throw new Error('La fecha efectiva debe ser de hoy o anterior.');
  }
  const { start } = billingRangeBounds({ from: input.effectiveDate, to: input.effectiveDate });

  return withTransaction(async (client) => {
    const customerName = await lockCrateCustomer(client, input.customerId);

    const existing = await client.query<{
      id: string; opening_quantity: number; opening_reference: string; created_at: Date;
    }>(
      `SELECT id, opening_quantity, opening_reference, created_at
       FROM crate_movements WHERE customer_id = $1 AND product_id = $2 AND opening_quantity > 0`,
      [input.customerId, input.productId]
    );
    const opening = existing.rows[0];
    if (opening) {
      if (opening.opening_quantity === input.quantity && opening.created_at.getTime() === start.getTime() &&
          opening.opening_reference === input.reference) {
        return opening.id;
      }
      throw new Error('Este cliente ya tiene un saldo inicial para ese producto.');
    }

    const productName = await crateProductName(client, input.productId);
    const earliest = await client.query<{ first_movement: Date | null }>(
      'SELECT MIN(created_at) AS first_movement FROM crate_movements WHERE customer_id = $1 AND product_id = $2',
      [input.customerId, input.productId]
    );
    const firstMovement = earliest.rows[0].first_movement;
    if (firstMovement && start > firstMovement) {
      throw new Error(`El primer movimiento es del ${billingDay(firstMovement)}. Usa esa fecha o una anterior para el saldo inicial.`);
    }

    const movement = await client.query<{ id: string }>(`
      INSERT INTO crate_movements (
        customer_id, customer_name, product_id, product_name, opening_quantity, opening_reference, created_at, created_by, created_by_name
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING id
    `, [input.customerId, customerName, input.productId, productName, input.quantity, input.reference,
      start, input.createdBy, input.createdByName]);
    return movement.rows[0].id;
  });
}

export async function classifyCrateBalance(input: {
  requestId: string;
  customerId: string;
  productId: string;
  quantity: number;
  reference: string;
  createdBy: string;
  createdByName: string;
}) {
  return withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`crate-classification:${input.requestId}`]);
    const customerName = await lockCrateCustomer(client, input.customerId);
    const previous = await client.query<{ customer_id: string; product_id: string; classification_quantity: number; opening_reference: string }>(
      `SELECT customer_id, product_id, classification_quantity, opening_reference FROM crate_movements
       WHERE classification_id = $1 AND classification_quantity > 0`,
      [input.requestId]
    );
    const unclassified = (await getCrateProductBalances(input.customerId, client))
      .find((entry) => entry.productId === null)?.balance ?? 0;
    const existing = previous.rows[0];
    if (existing) {
      if (existing.customer_id !== input.customerId || existing.product_id !== input.productId ||
          existing.classification_quantity !== input.quantity || existing.opening_reference !== input.reference) {
        throw new Error('Esta clasificación ya se registró con otros datos.');
      }
      return unclassified;
    }
    if (input.quantity > unclassified) {
      throw new Error(`Solo quedan ${unclassified} canastas por identificar para este cliente.`);
    }
    const productName = await crateProductName(client, input.productId);
    await client.query(`
      INSERT INTO crate_movements (
        customer_id, customer_name, product_id, product_name, classification_id, classification_quantity,
        opening_reference, created_by, created_by_name
      ) VALUES
        ($1, $2, NULL, '', $5, -$6::integer, $7, $8, $9),
        ($1, $2, $3, $4, $5, $6::integer, $7, $8, $9)
    `, [input.customerId, customerName, input.productId, productName, input.requestId,
      input.quantity, input.reference, input.createdBy, input.createdByName]);
    return unclassified - input.quantity;
  });
}

import 'server-only';

import { query, withTransaction } from '@/lib/postgres';
import { unclassifiedCrateProduct, type CrateProductBalance } from '@/lib/crate-products';
import { crateMovementQuantity } from '@/lib/postgres-crates';

// The cutoff is exclusive. Entries recorded at midnight belong to the following period.
function openInvoicesSql(forCustomer = false) {
  const customerFilter = forCustomer ? 'AND i.customer_id = $2' : '';
  return `
    SELECT i.id, i.invoice_number, i.customer_id, i.created_at, i.total, i.balance
    FROM invoices i
    WHERE $1::timestamptz IS NULL AND i.status <> 'cancelled' AND i.balance > 0
      ${customerFilter}
    UNION ALL
    SELECT i.id, i.invoice_number, i.customer_id, i.created_at, i.total, i.total - paid.amount
    FROM invoices i
    CROSS JOIN LATERAL (
      SELECT COALESCE(SUM(p.amount), 0) AS amount
      FROM payments p WHERE p.invoice_id = i.id AND p.created_at < $1
    ) paid
    WHERE $1::timestamptz IS NOT NULL AND i.created_at < $1
      AND (i.cancelled_at IS NULL OR i.cancelled_at >= $1)
      AND i.total > paid.amount
      ${customerFilter}
  `;
}

export async function listReceivables(cutoff: Date | null = null) {
  const { rows } = await query<{
    customer_id: string;
    customer_name: string;
    money_due: string;
    crates_due: string;
    crates_credit: string;
    crate_products: CrateProductBalance[] | null;
  }>(`
    WITH open_invoices AS (${openInvoicesSql()}), money AS (
      SELECT customer_id, SUM(balance) AS due
      FROM open_invoices
      GROUP BY customer_id
    ), by_crate_product AS (
      SELECT m.customer_id, m.product_id, COALESCE(p.name, MAX(NULLIF(m.product_name, '')), $2) AS product_name,
        SUM(${crateMovementQuantity}) AS due
      FROM crate_movements m LEFT JOIN products p ON p.id = m.product_id
      WHERE $1::timestamptz IS NULL OR m.created_at < $1
      GROUP BY m.customer_id, m.product_id, p.name
      HAVING SUM(${crateMovementQuantity}) <> 0
    ), crates AS (
      SELECT customer_id, SUM(GREATEST(due, 0)) AS due, SUM(GREATEST(-due, 0)) AS credit,
        JSONB_AGG(JSONB_BUILD_OBJECT('productId', product_id, 'productName', product_name, 'balance', due)
          ORDER BY product_name, product_id) AS crate_products
      FROM by_crate_product
      GROUP BY customer_id
    ), balances AS (
      SELECT customer_id, COALESCE(money.due, 0) AS money_due, COALESCE(crates.due, 0) AS crates_due,
        COALESCE(crates.credit, 0) AS crates_credit, crates.crate_products
      FROM money FULL JOIN crates USING (customer_id)
    )
    SELECT b.customer_id, b.money_due, b.crates_due, b.crates_credit, b.crate_products,
      COALESCE(
        c.name,
        (SELECT i.customer_name FROM invoices i
         WHERE i.customer_id = b.customer_id ORDER BY i.created_at DESC, i.id DESC LIMIT 1),
        (SELECT m.customer_name FROM crate_movements m
         WHERE m.customer_id = b.customer_id ORDER BY m.created_at DESC, m.id DESC LIMIT 1)
      ) AS customer_name
    FROM balances b
    LEFT JOIN customers c ON c.id::text = b.customer_id
    ORDER BY customer_name, b.customer_id
  `, [cutoff, unclassifiedCrateProduct]);

  return rows.map((row) => ({
    customerId: row.customer_id,
    customerName: row.customer_name,
    moneyDue: Number(row.money_due),
    cratesDue: Number(row.crates_due),
    cratesCredit: Number(row.crates_credit),
    crateProducts: row.crate_products ?? [],
  }));
}

export async function getReceivableDetail(customerId: string, cutoff: Date | null = null) {
  return withTransaction(async (client) => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const account = await client.query<{ name: string | null }>(`
      SELECT COALESCE(
        (SELECT name FROM customers WHERE id::text = $1),
        (SELECT customer_name FROM invoices
         WHERE customer_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1),
        (SELECT customer_name FROM crate_movements
         WHERE customer_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1)
      ) AS name
    `, [customerId]);
    const customerName = account.rows[0].name;
    if (!customerName) return null;

    const invoices = await client.query<{
      id: string;
      invoice_number: string;
      created_at: Date;
      total: string;
      balance: string;
    }>(`
      ${openInvoicesSql(true)}
      ORDER BY created_at DESC, id DESC
    `, [cutoff, customerId]);

    const payments = await client.query<{
      id: string;
      invoice_id: string;
      invoice_number: string;
      created_at: Date;
      amount: string;
    }>(`
      SELECT p.id, p.invoice_id, p.invoice_number, p.created_at, p.amount
      FROM payments p
      WHERE p.invoice_id = ANY($1::uuid[])
      AND ($2::timestamptz IS NULL OR p.created_at < $2)
      ORDER BY p.created_at DESC, p.id DESC
    `, [invoices.rows.map((invoice) => invoice.id), cutoff]);

    const movements = await client.query<{
      id: string;
      invoice_id: string | null;
      invoice_number: string | null;
      product_id: string | null;
      product_name: string;
      created_at: Date;
      recorded_at: Date;
      created_by_name: string;
      delivered: number;
      received: number;
      opening_quantity: number;
      opening_reference: string;
      classification_quantity: number;
    }>(`
      SELECT m.id, m.invoice_id, i.invoice_number, m.created_at, m.recorded_at, m.created_by_name,
        m.delivered, m.received, m.opening_quantity, m.opening_reference, m.classification_quantity,
        m.product_id, COALESCE(p.name, NULLIF(m.product_name, ''), $3) AS product_name
      FROM crate_movements m
      LEFT JOIN invoices i ON i.id = m.invoice_id
      LEFT JOIN products p ON p.id = m.product_id
      WHERE m.customer_id = $1 AND ($2::timestamptz IS NULL OR m.created_at < $2)
      ORDER BY m.created_at DESC, m.id DESC
    `, [customerId, cutoff, unclassifiedCrateProduct]);

    const balanceByProduct = new Map<string | null, CrateProductBalance>();
    for (const movement of movements.rows) {
      const existing = balanceByProduct.get(movement.product_id) ?? {
        productId: movement.product_id, productName: movement.product_name, balance: 0,
      };
      existing.balance += movement.opening_quantity + movement.delivered - movement.received + movement.classification_quantity;
      balanceByProduct.set(movement.product_id, existing);
    }
    const crateProducts = [...balanceByProduct.values()].filter((entry) => entry.balance !== 0)
      .sort((first, second) => first.productName.localeCompare(second.productName, 'es-CO'));

    return {
      customerName,
      moneyDue: invoices.rows.reduce((sum, invoice) => sum + Number(invoice.balance), 0),
      cratesDue: crateProducts.reduce((sum, entry) => sum + Math.max(0, entry.balance), 0),
      cratesCredit: crateProducts.reduce((sum, entry) => sum + Math.max(0, -entry.balance), 0),
      crateProducts,
      invoices: invoices.rows,
      payments: payments.rows,
      movements: movements.rows,
    };
  });
}

import 'server-only';

import type { Product } from '@/lib/types';
import { query } from '@/lib/postgres';

type ProductRow = {
  id: string;
  name: string;
  description: string;
  sku: string;
  barcode: string;
  price: string | number;
  cost: string | number;
  tax_rate: string | number;
  stock: number;
  min_stock: number;
  category: string;
  supplier: string;
  image_url: string;
  is_active: boolean;
  returnable_crates_per_unit: number;
  created_at: Date | string;
  updated_at: Date | string;
};

type ProductInput = {
  name: string;
  description?: string;
  sku?: string;
  barcode?: string;
  price: number;
  cost: number;
  taxRate: number;
  stock: number;
  minStock: number;
  category: string;
  supplier?: string;
  imageUrl?: string;
  isActive: boolean;
  returnableCratesPerUnit?: number;
};

function asDate(value: Date | string) {
  return value instanceof Date ? value : new Date(value);
}

function asNumber(value: string | number) {
  return typeof value === 'number' ? value : Number(value);
}

function mapProduct(row: ProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    sku: row.sku,
    barcode: row.barcode,
    price: asNumber(row.price),
    cost: asNumber(row.cost),
    taxRate: asNumber(row.tax_rate),
    stock: row.stock,
    minStock: row.min_stock,
    category: row.category,
    supplier: row.supplier,
    imageUrl: row.image_url,
    isActive: row.is_active,
    returnableCratesPerUnit: row.returnable_crates_per_unit,
    createdAt: asDate(row.created_at),
    updatedAt: asDate(row.updated_at),
  };
}

function normalizeProductInput(input: ProductInput) {
  return {
    name: input.name,
    description: input.description ?? '',
    sku: input.sku ?? '',
    barcode: input.barcode ?? '',
    price: input.price,
    cost: input.cost,
    taxRate: input.taxRate,
    stock: input.stock,
    minStock: input.minStock,
    category: input.category,
    supplier: input.supplier ?? '',
    imageUrl:
      input.imageUrl || `https://picsum.photos/seed/${input.sku || `prod-${Date.now()}`}/400/400`,
    isActive: input.isActive,
    returnableCratesPerUnit: input.returnableCratesPerUnit,
  };
}

export async function listProducts(filter?: { search: string; category: string; lowStock: boolean }) {
  const result = await query<ProductRow>(
    `
      SELECT
        id,
        name,
        description,
        sku,
        barcode,
        price,
        cost,
        tax_rate,
        stock,
        min_stock,
        category,
        supplier,
        image_url,
        is_active,
        returnable_crates_per_unit,
        created_at,
        updated_at
      FROM products
      ${filter ? `WHERE ($1 = '' OR strpos(lower(name), lower($1)) > 0
        OR strpos(lower(sku), lower($1)) > 0 OR strpos(lower(barcode), lower($1)) > 0)
        AND ($2 = '' OR category = $2) AND (NOT $3::boolean OR stock <= min_stock)` : ''}
      ORDER BY created_at DESC
    `,
    filter ? [filter.search, filter.category, filter.lowStock] : []
  );

  return result.rows.map(mapProduct);
}

export async function listProductCategories() {
  const result = await query<{ category: string }>('SELECT DISTINCT category FROM products ORDER BY category');
  return result.rows.map((row) => row.category);
}

export async function createProduct(input: ProductInput) {
  const normalized = normalizeProductInput(input);

  const result = await query<ProductRow>(
    `
      INSERT INTO products (
        name,
        description,
        sku,
        barcode,
        price,
        cost,
        tax_rate,
        stock,
        min_stock,
        category,
        supplier,
        image_url,
        is_active,
        returnable_crates_per_unit
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, COALESCE($14, 0))
      RETURNING
        id,
        name,
        description,
        sku,
        barcode,
        price,
        cost,
        tax_rate,
        stock,
        min_stock,
        category,
        supplier,
        image_url,
        is_active,
        returnable_crates_per_unit,
        created_at,
        updated_at
    `,
    [
      normalized.name,
      normalized.description,
      normalized.sku,
      normalized.barcode,
      normalized.price,
      normalized.cost,
      normalized.taxRate,
      normalized.stock,
      normalized.minStock,
      normalized.category,
      normalized.supplier,
      normalized.imageUrl,
      normalized.isActive,
      normalized.returnableCratesPerUnit ?? null,
    ]
  );

  return mapProduct(result.rows[0]);
}

export async function updateProduct(productId: string, input: ProductInput) {
  const normalized = normalizeProductInput(input);

  const result = await query<ProductRow>(
    `
      UPDATE products
      SET
        name = $2,
        description = $3,
        sku = $4,
        barcode = $5,
        price = $6,
        cost = $7,
        tax_rate = $8,
        stock = $9,
        min_stock = $10,
        category = $11,
        supplier = $12,
        image_url = $13,
        is_active = $14,
        returnable_crates_per_unit = COALESCE($15, returnable_crates_per_unit),
        updated_at = NOW()
      WHERE id = $1
      RETURNING
        id,
        name,
        description,
        sku,
        barcode,
        price,
        cost,
        tax_rate,
        stock,
        min_stock,
        category,
        supplier,
        image_url,
        is_active,
        returnable_crates_per_unit,
        created_at,
        updated_at
    `,
    [
      productId,
      normalized.name,
      normalized.description,
      normalized.sku,
      normalized.barcode,
      normalized.price,
      normalized.cost,
      normalized.taxRate,
      normalized.stock,
      normalized.minStock,
      normalized.category,
      normalized.supplier,
      normalized.imageUrl,
      normalized.isActive,
      normalized.returnableCratesPerUnit ?? null,
    ]
  );

  if ((result.rowCount ?? 0) === 0) {
    return null;
  }

  return mapProduct(result.rows[0]);
}

export async function deleteProduct(productId: string) {
  await query('DELETE FROM products WHERE id = $1', [productId]);
}

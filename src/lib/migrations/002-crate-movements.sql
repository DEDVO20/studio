CREATE TABLE IF NOT EXISTS crate_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  invoice_id UUID UNIQUE REFERENCES invoices(id),
  delivered INTEGER NOT NULL DEFAULT 0 CHECK (delivered >= 0),
  received INTEGER NOT NULL DEFAULT 0 CHECK (received >= 0),
  created_by TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (invoice_id IS NOT NULL AND delivered > 0 AND received <= delivered)
    OR (invoice_id IS NULL AND delivered = 0 AND received > 0)
  ),
  CHECK (customer_id <> 'general' OR (invoice_id IS NOT NULL AND delivered = received))
);

CREATE INDEX IF NOT EXISTS idx_crate_movements_customer_date
  ON crate_movements (customer_id, created_at);

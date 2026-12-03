CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'seller', 'accountant')),
  photo_url TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  password_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  tax_id TEXT NOT NULL DEFAULT '',
  credit_limit NUMERIC(12, 2) NOT NULL DEFAULT 0,
  current_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sku TEXT NOT NULL DEFAULT '',
  barcode TEXT NOT NULL DEFAULT '',
  price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0,
  min_stock INTEGER NOT NULL DEFAULT 0,
  category TEXT NOT NULL DEFAULT '',
  supplier TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS returnable_crates_per_unit INTEGER NOT NULL DEFAULT 0
  CHECK (returnable_crates_per_unit >= 0);

CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT NOT NULL UNIQUE,
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  tax NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('pending', 'partial', 'paid', 'cancelled')),
  payment_method TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  due_date TIMESTAMPTZ NOT NULL,
  created_by TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

UPDATE invoices
SET cancelled_at = updated_at
WHERE status = 'cancelled' AND cancelled_at IS NULL;

CREATE TABLE IF NOT EXISTS crate_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  invoice_id UUID REFERENCES invoices(id),
  delivered INTEGER NOT NULL DEFAULT 0 CHECK (delivered >= 0),
  received INTEGER NOT NULL DEFAULT 0 CHECK (received >= 0),
  created_by TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT crate_movements_general_check CHECK (customer_id <> 'general' OR (invoice_id IS NOT NULL AND delivered = received))
);

CREATE INDEX IF NOT EXISTS idx_crate_movements_customer_date
  ON crate_movements (customer_id, created_at);

ALTER TABLE public.crate_movements
  ADD COLUMN IF NOT EXISTS opening_quantity INTEGER NOT NULL DEFAULT 0 CHECK (opening_quantity >= 0),
  ADD COLUMN IF NOT EXISTS opening_reference TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS recorded_at TIMESTAMPTZ;

UPDATE public.crate_movements SET recorded_at = created_at WHERE recorded_at IS NULL;

ALTER TABLE public.crate_movements
  ALTER COLUMN recorded_at SET DEFAULT NOW(),
  ALTER COLUMN recorded_at SET NOT NULL,
  DROP CONSTRAINT IF EXISTS crate_movements_check;

ALTER TABLE public.crate_movements
  ADD COLUMN IF NOT EXISTS product_id UUID,
  ADD COLUMN IF NOT EXISTS product_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS classification_quantity INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS classification_id UUID,
  DROP CONSTRAINT IF EXISTS crate_movements_invoice_id_key,
  DROP CONSTRAINT IF EXISTS crate_movements_check1,
  DROP CONSTRAINT IF EXISTS crate_movements_general_check,
  DROP CONSTRAINT IF EXISTS crate_movements_quantities_check,
  DROP CONSTRAINT IF EXISTS crate_movements_product_name_check,
  ADD CONSTRAINT crate_movements_product_name_check CHECK (product_id IS NULL OR btrim(product_name) <> ''),
  ADD CONSTRAINT crate_movements_general_check CHECK (customer_id <> 'general' OR (invoice_id IS NOT NULL AND delivered = received)),
  ADD CONSTRAINT crate_movements_quantities_check CHECK (
    (classification_quantity = 0 AND classification_id IS NULL AND (
      (invoice_id IS NOT NULL AND delivered > 0 AND received <= delivered AND opening_quantity = 0)
      OR (invoice_id IS NULL AND delivered = 0 AND received > 0 AND opening_quantity = 0)
      OR (invoice_id IS NULL AND delivered = 0 AND received = 0 AND opening_quantity > 0)
    ))
    OR (
      classification_id IS NOT NULL AND invoice_id IS NULL AND delivered = 0 AND received = 0 AND opening_quantity = 0
      AND ((product_id IS NULL AND classification_quantity < 0)
        OR (product_id IS NOT NULL AND classification_quantity > 0))
    )
  );

DROP INDEX IF EXISTS public.idx_crate_movements_customer_opening;

CREATE UNIQUE INDEX IF NOT EXISTS idx_crate_movements_invoice_product
  ON public.crate_movements (invoice_id, product_id) WHERE invoice_id IS NOT NULL AND product_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_crate_movements_invoice_unclassified
  ON public.crate_movements (invoice_id) WHERE invoice_id IS NOT NULL AND product_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_crate_movements_opening_product
  ON public.crate_movements (customer_id, product_id) WHERE opening_quantity > 0 AND product_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_crate_movements_opening_unclassified
  ON public.crate_movements (customer_id) WHERE opening_quantity > 0 AND product_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_crate_movements_customer_product_date
  ON public.crate_movements (customer_id, product_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_crate_movements_classification_debit
  ON public.crate_movements (classification_id) WHERE classification_quantity < 0;
CREATE UNIQUE INDEX IF NOT EXISTS idx_crate_movements_classification_credit
  ON public.crate_movements (classification_id) WHERE classification_quantity > 0;

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  payment_method TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  product_name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('purchase', 'sale', 'return', 'damaged', 'loss', 'count')),
  quantity INTEGER NOT NULL,
  previous_stock INTEGER NOT NULL,
  new_stock INTEGER NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date TIMESTAMPTZ NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  payment_method TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS settings (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_invoice_id ON payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_invoice_date ON payments(invoice_id, created_at);
CREATE INDEX IF NOT EXISTS idx_invoices_customer_id ON invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(created_at);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_product_id ON inventory_movements(product_id);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bodegastore_backend') THEN
    CREATE ROLE bodegastore_backend NOLOGIN NOBYPASSRLS;
  ELSIF EXISTS (
    SELECT 1 FROM pg_roles
    WHERE rolname = 'bodegastore_backend' AND (rolcanlogin OR rolsuper OR rolbypassrls)
  ) THEN
    RAISE EXCEPTION 'bodegastore_backend must be a non-login role without elevated privileges';
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO bodegastore_backend;

DO $$
DECLARE
  table_name text;
  browser_role text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'users', 'customers', 'products', 'invoices', 'payments',
    'inventory_movements', 'expenses', 'settings', 'crate_movements'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, bodegastore_backend', table_name);

    FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', table_name, browser_role);
      END IF;
    END LOOP;

    IF table_name = ANY (ARRAY['customers', 'products', 'expenses']) THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO bodegastore_backend', table_name);
    ELSIF table_name = ANY (ARRAY['payments', 'inventory_movements', 'crate_movements']) THEN
      EXECUTE format('GRANT SELECT, INSERT ON TABLE public.%I TO bodegastore_backend', table_name);
    ELSE
      EXECUTE format('GRANT SELECT, INSERT, UPDATE ON TABLE public.%I TO bodegastore_backend', table_name);
    END IF;

    EXECUTE format('DROP POLICY IF EXISTS backend_access ON public.%I', table_name);
    IF table_name = ANY (ARRAY['payments', 'inventory_movements', 'crate_movements']) THEN
      EXECUTE format('DROP POLICY IF EXISTS backend_read ON public.%I', table_name);
      EXECUTE format('DROP POLICY IF EXISTS backend_append ON public.%I', table_name);
      EXECUTE format('CREATE POLICY backend_read ON public.%I FOR SELECT TO bodegastore_backend USING (true)', table_name);
      EXECUTE format('CREATE POLICY backend_append ON public.%I FOR INSERT TO bodegastore_backend WITH CHECK (true)', table_name);
    ELSE
      EXECUTE format('CREATE POLICY backend_access ON public.%I TO bodegastore_backend USING (true) WITH CHECK (true)', table_name);
    END IF;
  END LOOP;
END
$$;

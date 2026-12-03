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

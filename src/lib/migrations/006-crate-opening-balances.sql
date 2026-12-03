ALTER TABLE public.crate_movements
  ADD COLUMN IF NOT EXISTS opening_quantity INTEGER NOT NULL DEFAULT 0 CHECK (opening_quantity >= 0),
  ADD COLUMN IF NOT EXISTS opening_reference TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS recorded_at TIMESTAMPTZ;

UPDATE public.crate_movements SET recorded_at = created_at WHERE recorded_at IS NULL;

ALTER TABLE public.crate_movements
  ALTER COLUMN recorded_at SET DEFAULT NOW(),
  ALTER COLUMN recorded_at SET NOT NULL,
  DROP CONSTRAINT IF EXISTS crate_movements_check,
  DROP CONSTRAINT IF EXISTS crate_movements_quantities_check,
  ADD CONSTRAINT crate_movements_quantities_check CHECK (
    (invoice_id IS NOT NULL AND delivered > 0 AND received <= delivered AND opening_quantity = 0)
    OR (invoice_id IS NULL AND delivered = 0 AND received > 0 AND opening_quantity = 0)
    OR (invoice_id IS NULL AND delivered = 0 AND received = 0 AND opening_quantity > 0)
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_crate_movements_customer_opening
  ON public.crate_movements (customer_id) WHERE opening_quantity > 0;

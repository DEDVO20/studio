ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

UPDATE public.invoices
SET cancelled_at = updated_at
WHERE status = 'cancelled' AND cancelled_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_payments_invoice_date
  ON public.payments(invoice_id, created_at);

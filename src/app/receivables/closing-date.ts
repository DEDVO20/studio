import { addBillingDays, billingRangeBounds, getBillingPeriod, isBillingDay } from '@/lib/billing-period';

export function parseReceivablesClosingDate(value: string | string[] | undefined, now = new Date()) {
  const latest = getBillingPeriod(now, 1).to;
  if (value === undefined || value === '') return { latest, period: null, bounds: null, invalid: false };
  if (
    typeof value !== 'string' || !isBillingDay(value) || value > latest ||
    new Date(`${value}T00:00:00Z`).getUTCDay() !== 2
  ) {
    return { latest, period: null, bounds: null, invalid: true };
  }

  const period = { from: addBillingDays(value, -6), to: value };
  return { latest, period, bounds: billingRangeBounds(period), invalid: false };
}

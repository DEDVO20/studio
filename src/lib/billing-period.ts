export const billingTimeZone = 'America/Bogota';

export type BillingRange = { from: string; to: string };
export type BillingRangeMode = 'current' | 'previous' | 'custom' | 'all';

const dateInColombia = new Intl.DateTimeFormat('en-CA', {
  timeZone: billingTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const offsetInColombia = new Intl.DateTimeFormat('en-CA', {
  timeZone: billingTimeZone,
  timeZoneName: 'longOffset',
});
const dateLabel = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const shortDateLabel = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
});
const timeLabel = new Intl.DateTimeFormat('es-CO', {
  timeZone: billingTimeZone,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function utcDay(day: string) {
  return new Date(`${day}T00:00:00.000Z`);
}

export function isBillingDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith('0000-')) return false;
  const parsed = utcDay(day);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day;
}

export function billingDay(instant: Date | string) {
  const date = typeof instant === 'string' ? new Date(instant) : instant;
  const parts = dateInColombia.formatToParts(date);
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value;
  return `${part('year')?.padStart(4, '0')}-${part('month')}-${part('day')}`;
}

export function addBillingDays(day: string, amount: number) {
  const date = utcDay(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().split('T')[0];
}

export function getBillingPeriod(now = new Date(), weeksAgo = 0): BillingRange {
  const today = billingDay(now);
  const weekday = utcDay(today).getUTCDay();
  const daysSinceWednesday = (weekday - 3 + 7) % 7;
  const from = addBillingDays(today, -daysSinceWednesday - weeksAgo * 7);
  return { from, to: addBillingDays(from, 6) };
}

function billingMidnight(day: string) {
  const wallClock = utcDay(day).getTime();
  // At Bogotá midnight the corresponding UTC instant is several hours after UTC midnight.
  const estimate = new Date(wallClock + 5 * 60 * 60 * 1000);
  const offset = offsetInColombia.formatToParts(estimate).find((part) => part.type === 'timeZoneName')?.value;
  const match = /^GMT([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(offset ?? '');
  if (!match) throw new Error('No se pudo determinar la hora de Colombia.');
  const offsetSeconds = Number(match[2]) * 3600 + Number(match[3]) * 60 + Number(match[4] ?? 0);
  return new Date(wallClock - offsetSeconds * 1000 * (match[1] === '-' ? -1 : 1));
}

export function billingRangeBounds({ from, to }: BillingRange) {
  return { start: billingMidnight(from), end: billingMidnight(addBillingDays(to, 1)) };
}

export function resolveBillingRange(mode: BillingRangeMode, custom: BillingRange) {
  if (mode === 'current' || mode === 'previous') {
    return getBillingPeriod(new Date(), mode === 'previous' ? 1 : 0);
  }
  if (mode === 'custom' && isBillingDay(custom.from) && isBillingDay(custom.to) && custom.from <= custom.to) {
    return custom;
  }
  return null;
}

export function invoicePeriodUrl(range: BillingRange | null) {
  return range ? `/api/invoices?${new URLSearchParams(range)}` : '/api/invoices';
}

export function formatBillingDay(day: string, short = false) {
  return (short ? shortDateLabel : dateLabel).format(utcDay(day));
}

export function formatBillingRange({ from, to }: BillingRange) {
  return from === to ? formatBillingDay(from) : `${formatBillingDay(from)} al ${formatBillingDay(to)}`;
}

export function formatBillingTimestamp(instant: Date | string) {
  return `${billingDay(instant)} ${timeLabel.format(new Date(instant))}`;
}

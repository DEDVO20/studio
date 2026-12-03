import type { Invoice } from '@/lib/types';

export type SalesReceipt = {
  id: string;
  invoiceNumber: string;
  invoiceId: string;
  customerName: string;
  date: Date;
  amount: number;
};

export type SoldProduct = { id: string; name: string; unitsSold: number; revenue: number };

const toCents = (value: number) => Math.round(value * 100);

// Allocate in cents so the parts always add up to the amount stored on the invoice.
function allocate(amount: number, weights: number[]) {
  const positive = weights.map((weight) => Math.max(0, weight));
  const basis = positive.reduce((sum, weight) => sum + weight, 0);
  const usable = basis > 0 ? positive : weights.map(() => 1);
  const divisor = BigInt(basis || usable.length || 1);
  const cents = BigInt(amount);
  let cumulative = BigInt(0);
  let allocated = BigInt(0);
  return usable.map((weight) => {
    cumulative += BigInt(weight);
    const next = (cents * cumulative) / divisor;
    const value = Number(next - allocated);
    allocated = next;
    return value;
  });
}

function invoiceParts(invoice: Invoice) {
  const subtotalWeights = invoice.items.map((item) => Math.max(0, toCents(item.subtotal)));
  const subtotals = allocate(toCents(invoice.subtotal), subtotalWeights);
  const taxes = allocate(toCents(invoice.tax), invoice.items.map((item) => Math.max(0, toCents(item.taxAmount ?? 0))));
  const discounts = allocate(toCents(invoice.discount), subtotalWeights);
  const total = allocate(toCents(invoice.total), subtotals.map(
    (subtotal, index) => Math.max(0, subtotal + taxes[index] - discounts[index])
  ));
  return { subtotals, taxes, discounts, total };
}

export function buildSalesReport(
  invoices: Invoice[],
  payments: Array<{ id: string; date: Date; amount: number; invoice: Invoice }>,
  productIds: string[],
) {
  const products = new Map<string, SoldProduct>();
  const selection = new Set(productIds);
  const useSelection = selection.size > 0;
  const matches = (productId: string) => !useSelection || selection.has(productId);
  const displayInvoices: Invoice[] = [];

  for (const invoice of invoices) {
    const parts = invoiceParts(invoice);
    const balances = useSelection ? allocate(toCents(invoice.balance), parts.total) : [];
    const indexes = invoice.items.flatMap((item, index) => matches(item.productId) ? [index] : []);
    if (useSelection && indexes.length === 0) continue;

    for (const index of indexes) {
      const item = invoice.items[index];
      const current = products.get(item.productId);
      if (current) {
        current.revenue += parts.total[index];
        current.unitsSold += item.quantity;
      } else {
        products.set(item.productId, {
          id: item.productId, name: item.productName, unitsSold: item.quantity, revenue: parts.total[index],
        });
      }
    }

    if (!useSelection) {
      displayInvoices.push(invoice);
      continue;
    }

    const totalFrom = (values: number[]) => indexes.reduce((sum, index) => sum + values[index], 0) / 100;
    const total = totalFrom(parts.total);
    const balance = totalFrom(balances);
    displayInvoices.push({
      ...invoice,
      items: indexes.map((index) => invoice.items[index]),
      subtotal: totalFrom(parts.subtotals),
      tax: totalFrom(parts.taxes),
      discount: totalFrom(parts.discounts),
      total,
      balance,
      paidAmount: totalFrom(allocate(toCents(invoice.paidAmount), parts.total)),
    });
  }

  const paymentParts = new Map<string, number[]>();
  const receipts: SalesReceipt[] = [];
  for (const { id, date, amount, invoice } of payments) {
    let received = toCents(amount);
    if (useSelection) {
      const totals = paymentParts.get(invoice.id) ?? invoiceParts(invoice).total;
      paymentParts.set(invoice.id, totals);
      const amounts = allocate(received, totals);
      received = invoice.items.reduce((sum, item, index) => sum + (matches(item.productId) ? amounts[index] : 0), 0);
      if (received === 0) continue;
    }
    receipts.push({ id, date, invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber,
      customerName: invoice.customerName, amount: received / 100 });
  }

  return {
    invoices: displayInvoices,
    receipts,
    products: Array.from(products.values(), (product) => ({ ...product, revenue: product.revenue / 100 }))
      .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue),
    billed: displayInvoices.reduce((sum, invoice) => sum + toCents(invoice.total), 0) / 100,
    outstanding: displayInvoices.reduce((sum, invoice) => sum + toCents(invoice.balance), 0) / 100,
    collected: receipts.reduce((sum, receipt) => sum + toCents(receipt.amount), 0) / 100,
  };
}

export type SalesReport = ReturnType<typeof buildSalesReport>;

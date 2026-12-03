import 'server-only';

import { addBillingDays, billingDay, getBillingPeriod } from '@/lib/billing-period';
import { listCustomers } from '@/lib/postgres-customers';
import { listInvoices } from '@/lib/postgres-invoices';
import { listInventoryProducts } from '@/lib/postgres-inventory';

export async function getDashboardSnapshot(today = new Date()) {
  const [invoices, customers, products] = await Promise.all([
    listInvoices(),
    listCustomers(),
    listInventoryProducts(),
  ]);

  const todayInColombia = billingDay(today);
  const billingPeriod = getBillingPeriod(today);

  const todaysInvoices = invoices.filter(
    (invoice) =>
      invoice.status !== 'cancelled' &&
      billingDay(invoice.createdAt) === todayInColombia
  );

  const newCustomers = customers.filter(
    (customer) => billingDay(customer.createdAt) === todayInColombia
  );

  const pendingInvoices = invoices.filter(
    (invoice) => invoice.status === 'pending' || invoice.status === 'partial'
  );

  const recentSales = invoices
    .filter((invoice) => invoice.status !== 'cancelled')
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 5);

  const lowStockProducts = products.filter(
    (product) => product.isActive && product.stock <= product.minStock
  );

  const periodSales = new Map<string, number | null>(
    Array.from({ length: 7 }, (_, offset) => {
      const day = addBillingDays(billingPeriod.from, offset);
      return [day, day <= todayInColombia ? 0 : null] as const;
    })
  );
  for (const invoice of invoices) {
    if (invoice.status === 'cancelled' || invoice.createdAt > today) continue;
    const date = billingDay(invoice.createdAt);
    const sales = periodSales.get(date);
    if (typeof sales === 'number') periodSales.set(date, sales + invoice.total);
  }

  return {
    stats: {
      todayRevenue: todaysInvoices.reduce((sum, invoice) => sum + invoice.total, 0),
      todaySalesCount: todaysInvoices.length,
      newCustomersCount: newCustomers.length,
      pendingInvoicesCount: pendingInvoices.length,
      pendingInvoicesTotal: pendingInvoices.reduce((sum, invoice) => sum + invoice.balance, 0),
    },
    recentSales,
    lowStockProducts,
    billingPeriod,
    salesByDay: Array.from(periodSales, ([date, sales]) => ({ date, sales })),
  };
}

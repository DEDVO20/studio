import { NextResponse } from 'next/server';
import { billingRangeBounds, isBillingDay } from '@/lib/billing-period';
import { getSalesReport } from '@/lib/postgres-invoices';
import { reportAccessError } from '@/lib/report-session';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const accessError = await reportAccessError();
    if (accessError) return accessError;
    const body = await request.json();
    const { from, to, customer, products } = body ?? {};
    if (typeof from !== 'string' || typeof to !== 'string' || !isBillingDay(from) || !isBillingDay(to) ||
        from > to || typeof customer !== 'string' || customer.length > 200 || !Array.isArray(products) ||
        !products.every((id: unknown) => typeof id === 'string' && id.length <= 100)) {
      return NextResponse.json({ message: 'Revisa el período y los filtros.' }, { status: 400 });
    }
    const report = await getSalesReport(billingRangeBounds({ from, to }), customer.trim(), products);
    return NextResponse.json(report);
  } catch (error) {
    console.error('Error loading sales report:', error);
    return NextResponse.json({ message: 'No se pudo cargar el informe de ventas.' }, { status: 500 });
  }
}

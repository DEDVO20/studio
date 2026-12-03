import { NextResponse } from 'next/server';

import { listInvoices } from '@/lib/postgres-invoices';
import { billingRangeBounds, isBillingDay } from '@/lib/billing-period';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const from = params.get('from');
    const to = params.get('to');
    if (from !== null || to !== null) {
      if (!from || !to || !isBillingDay(from) || !isBillingDay(to) || from > to) {
        return NextResponse.json({ message: 'Selecciona un rango válido de fechas.' }, { status: 400 });
      }
      const invoices = await listInvoices(billingRangeBounds({ from, to }));
      return NextResponse.json({ invoices });
    }
    const invoices = await listInvoices();
    return NextResponse.json({ invoices });
  } catch (error) {
    console.error('Error loading invoices from Postgres:', error);
    return NextResponse.json({ message: 'No se pudieron cargar las facturas.' }, { status: 500 });
  }
}

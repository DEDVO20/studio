import { NextResponse } from 'next/server';
import { billingRangeBounds, isBillingDay } from '@/lib/billing-period';
import { listCrateActivity } from '@/lib/postgres-crates';
import { reportAccessError } from '@/lib/report-session';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const accessError = await reportAccessError();
    if (accessError) return accessError;
    const params = new URL(request.url).searchParams;
    const from = params.get('from');
    const to = params.get('to');
    if (!from || !to || !isBillingDay(from) || !isBillingDay(to) || from > to) {
      return NextResponse.json({ message: 'Selecciona un período válido.' }, { status: 400 });
    }
    const rows = await listCrateActivity(
      billingRangeBounds({ from, to }), params.get('customer')?.trim() ?? '', params.get('product')?.trim() ?? ''
    );
    return NextResponse.json({ rows });
  } catch (error) {
    console.error('Error loading crate report:', error);
    return NextResponse.json({ message: 'No se pudo cargar el informe de canastas.' }, { status: 500 });
  }
}

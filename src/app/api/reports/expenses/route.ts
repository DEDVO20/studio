import { NextResponse } from 'next/server';
import { billingRangeBounds, isBillingDay } from '@/lib/billing-period';
import { listExpenseCategories, listExpenses } from '@/lib/postgres-expenses';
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
    const category = params.get('category') ?? '';
    const [expenses, categories] = await Promise.all([
      listExpenses({ ...billingRangeBounds({ from, to }), category }), listExpenseCategories(),
    ]);
    return NextResponse.json({ expenses, categories });
  } catch (error) {
    console.error('Error loading expenses report:', error);
    return NextResponse.json({ message: 'No se pudo cargar el informe de gastos.' }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import { listCustomers } from '@/lib/postgres-customers';
import { listReceivables } from '@/lib/postgres-receivables';
import { reportAccessError } from '@/lib/report-session';

export const runtime = 'nodejs';

const searchKey = (value: string) =>
  value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-CO').trim();

export async function GET(request: Request) {
  try {
    const accessError = await reportAccessError();
    if (accessError) return accessError;
    const params = new URL(request.url).searchParams;
    const search = searchKey(params.get('q') ?? '');
    const credit = params.get('credit');
    const [balances, customers] = await Promise.all([listReceivables(), listCustomers()]);
    const limits = new Map(customers.map((customer) => [customer.id, customer.creditLimit]));
    const rows = balances.filter((row) => searchKey(row.customerName).includes(search))
      .map((row) => ({ ...row, creditLimit: limits.get(row.customerId) ?? 0 }))
      .filter((row) => !credit || (credit === 'with' ? row.creditLimit > 0 : row.creditLimit === 0));
    return NextResponse.json({ rows });
  } catch (error) {
    console.error('Error loading customer report:', error);
    return NextResponse.json({ message: 'No se pudo cargar el informe de clientes.' }, { status: 500 });
  }
}

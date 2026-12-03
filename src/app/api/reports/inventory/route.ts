import { NextResponse } from 'next/server';
import { listProductCategories, listProducts } from '@/lib/postgres-products';
import { reportAccessError } from '@/lib/report-session';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const accessError = await reportAccessError();
    if (accessError) return accessError;
    const params = new URL(request.url).searchParams;
    const [products, categories] = await Promise.all([
      listProducts({
        search: params.get('q')?.trim() ?? '',
        category: params.get('category') ?? '',
        lowStock: params.get('stock') === 'low',
      }),
      listProductCategories(),
    ]);
    return NextResponse.json({ products, categories, capturedAt: new Date().toISOString() });
  } catch (error) {
    console.error('Error loading inventory report:', error);
    return NextResponse.json({ message: 'No se pudo cargar el informe de inventario.' }, { status: 500 });
  }
}

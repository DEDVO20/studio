import { NextResponse } from 'next/server';
import { z } from 'zod';

import { requireCollectionUser } from '@/lib/pos-session';
import { getCrateProductBalances, registerCrateReturn } from '@/lib/postgres-crates';

export const runtime = 'nodejs';

const uuid = z.string().uuid().toLowerCase();
const returnSchema = z.object({
  customerId: uuid,
  productId: uuid,
  requestId: uuid,
  quantity: z.number().int().min(1).max(2147483647),
});

export async function GET(request: Request) {
  try {
    const auth = await requireCollectionUser();
    if ('error' in auth) {
      return auth.error;
    }
    const customerId = uuid.safeParse(new URL(request.url).searchParams.get('customerId'));
    if (!customerId.success) {
      return NextResponse.json({ message: 'Selecciona un cliente identificado.' }, { status: 400 });
    }
    return NextResponse.json({ products: await getCrateProductBalances(customerId.data) });
  } catch (error) {
    console.error('Error loading crate balance:', error);
    return NextResponse.json({ message: 'No se pudo consultar el saldo de canastas.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireCollectionUser();
    if ('error' in auth) {
      return auth.error;
    }
    const parsed = returnSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ message: 'Selecciona un cliente, un producto y la cantidad de canastas.' }, { status: 400 });
    }
    const balance = await registerCrateReturn({
      ...parsed.data,
      createdBy: auth.user.id,
      createdByName: auth.user.displayName,
    });
    return NextResponse.json({ balance }, { status: 201 });
  } catch (error) {
    console.error('Error registering crate return:', error);
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'No se pudo registrar la devolución.' },
      { status: 400 }
    );
  }
}

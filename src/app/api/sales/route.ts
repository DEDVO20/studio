import { NextResponse } from 'next/server';
import { z } from 'zod';

import { requirePosUser } from '@/lib/pos-session';
import { createSale } from '@/lib/postgres-sales';

export const runtime = 'nodejs';

const saleSchema = z.object({
  customerId: z.union([z.literal('general'), z.string().uuid().toLowerCase()]).default('general'),
  requestId: z.string().uuid().toLowerCase().optional(),
  discount: z.coerce.number().finite().nonnegative().default(0),
  crates: z.array(z.object({
    productId: z.string().uuid().toLowerCase(),
    delivered: z.number().int().min(1).max(2147483647),
    received: z.number().int().min(0).max(2147483647),
  })).default([]),
  items: z.array(z.object({
    productId: z.string().uuid().toLowerCase(),
    quantity: z.number().int().min(1).max(2147483647),
  })),
});

export async function POST(request: Request) {
  try {
    const auth = await requirePosUser();
    if ('error' in auth) {
      return auth.error;
    }

    const parsed = saleSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ message: 'Revisa las cantidades y los datos de la venta.' }, { status: 400 });
    }

    const invoice = await createSale({
      ...parsed.data,
      createdBy: auth.user.id,
      createdByName: auth.user.displayName,
    });

    return NextResponse.json({ invoice }, { status: 201 });
  } catch (error) {
    console.error('Error creating sale in Postgres:', error);
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'No se pudo procesar la venta.' },
      { status: 400 }
    );
  }
}

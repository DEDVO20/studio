import { NextResponse } from 'next/server';
import { z } from 'zod';

import { getSessionUserId } from '@/lib/auth-session';
import { isBillingDay } from '@/lib/billing-period';
import { classifyCrateBalance, registerCrateOpeningBalance } from '@/lib/postgres-crates';
import { getUserById } from '@/lib/postgres-users';

export const runtime = 'nodejs';

const fields = {
  customerId: z.string().uuid().toLowerCase(),
  productId: z.string().uuid().toLowerCase(),
  quantity: z.number().int().min(1).max(2147483647),
  reference: z.string().trim().max(200).default(''),
};
const setupSchema = z.discriminatedUnion('mode', [
  z.object({ ...fields, mode: z.literal('opening'), effectiveDate: z.string().refine(isBillingDay) }),
  z.object({ ...fields, mode: z.literal('classify'), requestId: z.string().uuid().toLowerCase() }),
]);

export async function POST(request: Request) {
  try {
    const userId = await getSessionUserId();
    const user = userId ? await getUserById(userId) : null;
    if (!user?.isActive) {
      return NextResponse.json({ message: 'Debes iniciar sesión.' }, { status: 401 });
    }
    if (user.role !== 'admin') {
      return NextResponse.json({ message: 'Solo un administrador puede cargar saldos iniciales.' }, { status: 403 });
    }

    const parsed = setupSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ message: 'Revisa el cliente, el producto y la cantidad de canastas completas.' }, { status: 400 });
    }

    const actor = { createdBy: user.id, createdByName: user.displayName };
    if (parsed.data.mode === 'classify') {
      const unclassified = await classifyCrateBalance({ ...parsed.data, ...actor });
      return NextResponse.json({ unclassified }, { status: 201 });
    }
    const id = await registerCrateOpeningBalance({ ...parsed.data, ...actor });
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    console.error('Error registering crate opening balance:', error);
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'No se pudo guardar el saldo inicial.' },
      { status: 400 }
    );
  }
}

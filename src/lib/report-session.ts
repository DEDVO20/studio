import 'server-only';

import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth-session';
import { getUserById } from '@/lib/postgres-users';
import { hasPermission } from '@/lib/roles';

export async function reportAccessError() {
  const userId = await getSessionUserId();
  const user = userId ? await getUserById(userId) : null;
  if (!user?.isActive) {
    return NextResponse.json({ message: 'Debes iniciar sesión.' }, { status: 401 });
  }
  if (!hasPermission(user.role, '/reports')) {
    return NextResponse.json({ message: 'No tienes acceso a los informes.' }, { status: 403 });
  }
  return null;
}

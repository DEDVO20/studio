import 'server-only';

import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth-session';
import { getUserById } from '@/lib/postgres-users';
import { hasPermission } from '@/lib/roles';

async function requireOperationUser(path: '/pos' | '/collections', denied: string) {
  const userId = await getSessionUserId();
  const user = userId ? await getUserById(userId) : null;

  if (!user?.isActive) {
    return { error: NextResponse.json({ message: 'Debes iniciar sesión.' }, { status: 401 }) };
  }
  if (!hasPermission(user.role, path)) {
    return { error: NextResponse.json({ message: denied }, { status: 403 }) };
  }
  return { user };
}

export function requirePosUser() {
  return requireOperationUser('/pos', 'No tienes acceso al punto de venta.');
}

export function requireCollectionUser() {
  return requireOperationUser('/collections', 'No tienes acceso a Recolección.');
}

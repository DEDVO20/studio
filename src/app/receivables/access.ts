import 'server-only';

import { redirect } from 'next/navigation';
import { getSessionUserId } from '@/lib/auth-session';
import { getUserById } from '@/lib/postgres-users';
import { hasPermission } from '@/lib/roles';

export async function requireReceivablesAccess() {
  const userId = await getSessionUserId();
  const user = userId ? await getUserById(userId) : null;
  if (!user?.isActive) redirect('/login');
  if (!hasPermission(user.role, '/receivables')) redirect('/');
  return user;
}

import { redirect } from 'next/navigation';
import { getSessionUserId } from '@/lib/auth-session';
import { listReturnableCrateProducts } from '@/lib/postgres-crates';
import { listCustomers } from '@/lib/postgres-customers';
import { getUserById } from '@/lib/postgres-users';
import { hasPermission } from '@/lib/roles';
import { CrateCollections } from './crate-collections';

export default async function CollectionsPage({ searchParams }: {
  searchParams: Promise<{ cliente?: string | string[] }>;
}) {
  const userId = await getSessionUserId();
  const user = userId ? await getUserById(userId) : null;
  if (!user?.isActive) redirect('/login');
  if (!hasPermission(user.role, '/collections')) redirect('/');

  const [customers, catalog, params] = await Promise.all([listCustomers(), listReturnableCrateProducts(), searchParams]);
  return <CrateCollections
    customers={customers.map(({ id, name, phone }) => ({ id, name, phone }))}
    catalog={catalog}
    initialCustomerId={typeof params.cliente === 'string' ? params.cliente : ''}
  />;
}

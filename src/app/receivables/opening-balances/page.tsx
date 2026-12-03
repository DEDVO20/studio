import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { billingDay } from '@/lib/billing-period';
import { getCrateSetup } from '@/lib/postgres-crates';
import { requireReceivablesAccess } from '../access';
import { OpeningBalanceForm } from './opening-balance-form';

export default async function CrateOpeningBalancesPage() {
  const user = await requireReceivablesAccess();
  if (user.role !== 'admin') notFound();
  const setup = await getCrateSetup();

  return (
    <div className="space-y-4">
      <Button asChild variant="outline" size="sm"><Link href="/receivables">Volver a Cartera</Link></Button>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Saldos de canastas por producto</h1>
        <p className="text-sm text-muted-foreground">Carga saldos iniciales o asigna a un producto las canastas que quedaron por identificar.</p>
      </div>
      <OpeningBalanceForm {...setup} today={billingDay(new Date())} />
    </div>
  );
}

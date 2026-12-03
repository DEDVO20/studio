import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export const moneyFormat = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' });
export const cratesFormat = new Intl.NumberFormat('es-CO');

export function BalanceCards({ moneyDue, cratesDue, cratesCredit }: {
  moneyDue: number; cratesDue: number; cratesCredit: number;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Card>
        <CardHeader><CardTitle className="text-base">Dinero pendiente</CardTitle></CardHeader>
        <CardContent className="text-2xl font-semibold tabular-nums">{moneyFormat.format(moneyDue)}</CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Canastas pendientes</CardTitle></CardHeader>
        <CardContent className="text-2xl font-semibold tabular-nums">{cratesFormat.format(cratesDue)}</CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Canastas a favor</CardTitle></CardHeader>
        <CardContent className="text-2xl font-semibold tabular-nums">{cratesFormat.format(cratesCredit)}</CardContent>
      </Card>
    </div>
  );
}

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { listReceivables } from '@/lib/postgres-receivables';
import { formatBillingRange } from '@/lib/billing-period';
import { describeCrateBalance } from '@/lib/crate-products';
import { requireReceivablesAccess } from './access';
import { BalanceCards, moneyFormat } from './balance-cards';
import { parseReceivablesClosingDate } from './closing-date';

function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-CO').trim();
}

export default async function ReceivablesPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; debt?: string | string[]; close?: string | string[] }>;
}) {
  const user = await requireReceivablesAccess();
  const params = await searchParams;
  const search = typeof params.q === 'string' ? params.q : '';
  const selectedDebt = params.debt === 'money' || params.debt === 'crates' || params.debt === 'both'
    ? params.debt
    : 'all';
  const close = parseReceivablesClosingDate(params.close);
  const closingDay = close.period?.to ?? (typeof params.close === 'string' ? params.close : '');
  const rows = close.invalid ? [] : await listReceivables(close.bounds?.end);
  const name = normalizeSearch(search);
  const filtered = rows.filter((row) =>
    normalizeSearch(row.customerName).includes(name) &&
    (selectedDebt === 'all' ||
      (selectedDebt === 'money' && row.moneyDue > 0) ||
      (selectedDebt === 'crates' && row.cratesDue > 0) ||
      (selectedDebt === 'both' && row.moneyDue > 0 && row.cratesDue > 0))
  );
  const moneyDue = filtered.reduce((sum, row) => sum + row.moneyDue, 0);
  const cratesDue = filtered.reduce((sum, row) => sum + row.cratesDue, 0);
  const cratesCredit = filtered.reduce((sum, row) => sum + row.cratesCredit, 0);
  const isFiltered = name !== '' || selectedDebt !== 'all' || params.close !== undefined && params.close !== '';

  const filterParams = new URLSearchParams();
  if (name) filterParams.set('q', search);
  if (selectedDebt !== 'all') filterParams.set('debt', selectedDebt);
  const currentUrl = filterParams.size ? `/receivables?${filterParams}` : '/receivables';
  filterParams.set('close', close.latest);
  const latestCloseUrl = `/receivables?${filterParams}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Cartera</h1>
          <p className="text-sm text-muted-foreground">
            {close.period ? `Saldos al cierre del período del ${formatBillingRange(close.period)} · Hora de Colombia`
              : 'Saldos actuales de dinero y canastas por cliente.'}
          </p>
        </div>
        {user.role === 'admin' && (
          <Button asChild variant="outline"><Link href="/receivables/opening-balances">Saldos iniciales y clasificación</Link></Button>
        )}
      </div>
      {!close.invalid && <BalanceCards moneyDue={moneyDue} cratesDue={cratesDue} cratesCredit={cratesCredit} />}
      <Card>
        <CardHeader><CardTitle>Saldos por cliente</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <form className="flex flex-wrap items-end gap-3" action="/receivables">
            <div className="min-w-48 flex-1 space-y-1">
              <Label htmlFor="customer-search">Cliente</Label>
              <Input id="customer-search" name="q" type="search" placeholder="Buscar por nombre" defaultValue={search} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="debt-type">Tipo de deuda</Label>
              <select id="debt-type" name="debt" defaultValue={selectedDebt}
                className="block h-10 rounded-md border border-input bg-background px-3 text-sm">
                <option value="all">Cualquier saldo</option>
                <option value="money">Dinero pendiente</option>
                <option value="crates">Canastas pendientes</option>
                <option value="both">Dinero y canastas pendientes</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="closing-day">Fecha de cierre</Label>
              <Input id="closing-day" name="close" type="date" defaultValue={closingDay} max={close.latest}
                aria-describedby="closing-day-help" />
              <p id="closing-day-help" className="text-xs text-muted-foreground">Elige un martes. Vacío muestra el saldo actual.</p>
            </div>
            <Button type="submit">Filtrar</Button>
            {isFiltered && <Button asChild variant="ghost"><Link href="/receivables">Limpiar filtros</Link></Button>}
          </form>
          <div className="flex flex-wrap gap-2">
            {close.period?.to !== close.latest && (
              <Button asChild size="sm" variant="outline"><Link href={latestCloseUrl}>Último cierre</Link></Button>
            )}
            {(close.period || close.invalid) && (
              <Button asChild size="sm" variant="outline"><Link href={currentUrl}>Saldo actual</Link></Button>
            )}
          </div>
          {close.invalid ? (
            <p role="alert" className="text-sm text-destructive">Selecciona un martes de un período que ya haya terminado.</p>
          ) : <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cliente</TableHead>
                <TableHead className="text-right">Dinero pendiente</TableHead>
                <TableHead className="text-right">Saldo de canastas</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => (
                <TableRow key={row.customerId}>
                  <TableCell>
                    <Link
                      href={`/receivables/${encodeURIComponent(row.customerId)}${close.period ? `?close=${close.period.to}` : ''}`}
                      className="font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {row.customerName}
                    </Link>
                    {row.customerId === 'general' && <p className="text-xs text-muted-foreground">Facturas sin cliente identificado</p>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{moneyFormat.format(row.moneyDue)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.crateProducts.length > 0 ? (
                      <ul className="space-y-1">
                        {row.crateProducts.map((entry) => (
                          <li key={entry.productId ?? 'unclassified'}>{entry.productName}: <strong>{describeCrateBalance(entry.balance)}</strong></li>
                        ))}
                      </ul>
                    ) : '0'}
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="py-10 text-center text-muted-foreground">
                    {isFiltered ? 'Ningún cliente coincide con estos filtros.' : 'No hay saldos registrados.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>}
        </CardContent>
      </Card>
    </div>
  );
}

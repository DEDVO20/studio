import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getReceivableDetail } from '@/lib/postgres-receivables';
import { billingTimeZone, formatBillingRange } from '@/lib/billing-period';
import { describeCrateBalance } from '@/lib/crate-products';
import { hasPermission } from '@/lib/roles';
import { requireReceivablesAccess } from '../access';
import { BalanceCards, cratesFormat, moneyFormat } from '../balance-cards';
import { parseReceivablesClosingDate } from '../closing-date';

const dateFormat = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: billingTimeZone,
});

function InvoiceLink({ id, number }: { id: string; number: string }) {
  return <Link href={`/invoices/${id}`} className="text-primary underline-offset-4 hover:underline">{number}</Link>;
}

export default async function ReceivableDetailPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ close?: string | string[] }>;
}) {
  const user = await requireReceivablesAccess();
  const { id } = await params;
  const close = parseReceivablesClosingDate((await searchParams).close);
  if (close.invalid) notFound();
  const detail = await getReceivableDetail(id, close.bounds?.end);
  if (!detail) notFound();
  const periodStart = close.bounds?.start;
  const movements = periodStart
    ? detail.movements.filter((movement) => movement.created_at >= periodStart)
    : detail.movements;
  const delivered = movements.reduce((sum, movement) => sum + movement.delivered, 0);
  const received = movements.reduce((sum, movement) => sum + movement.received, 0);
  const loadedCrates = movements.reduce((sum, movement) => sum + movement.opening_quantity, 0);
  const openingByProduct = new Map<string | null, number>();
  if (periodStart) {
    for (const movement of detail.movements) {
      if (movement.created_at >= periodStart) continue;
      const quantity = movement.opening_quantity + movement.delivered - movement.received + movement.classification_quantity;
      openingByProduct.set(movement.product_id, (openingByProduct.get(movement.product_id) ?? 0) + quantity);
    }
  }
  const openingBalances = [...openingByProduct.values()];
  const openingCrates = openingBalances.reduce((sum, balance) => sum + Math.max(0, balance), 0);
  const openingCredit = openingBalances.reduce((sum, balance) => sum + Math.max(0, -balance), 0);
  const backUrl = close.period ? `/receivables?close=${close.period.to}` : '/receivables';

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm"><Link href={backUrl}>Volver a Cartera</Link></Button>
          {id !== 'general' && hasPermission(user.role, '/collections') && (
            <Button asChild size="sm"><Link href={`/collections?cliente=${encodeURIComponent(id)}`}>Registrar recolección</Link></Button>
          )}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{detail.customerName}</h1>
        {close.period && <p className="text-sm text-muted-foreground">Cierre del período del {formatBillingRange(close.period)} · Hora de Colombia</p>}
        {id === 'general' && <p className="text-sm text-muted-foreground">Facturas sin cliente identificado.</p>}
      </div>
      <BalanceCards moneyDue={detail.moneyDue} cratesDue={detail.cratesDue} cratesCredit={detail.cratesCredit} />
      {detail.crateProducts.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Saldo de canastas por producto</CardTitle></CardHeader>
          <CardContent>
            <dl className="space-y-2">
              {detail.crateProducts.map((entry) => (
                <div key={entry.productId ?? 'unclassified'} className="flex justify-between gap-3 text-sm">
                  <dt>{entry.productName}</dt><dd className="font-semibold tabular-nums">{describeCrateBalance(entry.balance)}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader><CardTitle>{close.period ? 'Facturas pendientes al cierre' : 'Facturas con saldo pendiente'}</CardTitle></CardHeader>
        <CardContent>
          {detail.invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay facturas con saldo pendiente.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Factura</TableHead>
                  <TableHead>Fecha de emisión</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Pendiente</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.invoices.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell><InvoiceLink id={invoice.id} number={invoice.invoice_number} /></TableCell>
                    <TableCell>{dateFormat.format(invoice.created_at)}</TableCell>
                    <TableCell className="text-right">{moneyFormat.format(Number(invoice.total))}</TableCell>
                    <TableCell className="text-right">{moneyFormat.format(Number(invoice.balance))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>{close.period ? 'Abonos hasta el cierre' : 'Abonos de facturas pendientes'}</CardTitle></CardHeader>
        <CardContent>
          {detail.payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay abonos en las facturas pendientes.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Factura</TableHead>
                  <TableHead className="text-right">Valor del abono</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.payments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell>{dateFormat.format(payment.created_at)}</TableCell>
                    <TableCell><InvoiceLink id={payment.invoice_id} number={payment.invoice_number} /></TableCell>
                    <TableCell className="text-right">{moneyFormat.format(Number(payment.amount))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>{close.period ? 'Canastas del período' : 'Movimientos de canastas'}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {close.period && (
            <dl className={`grid grid-cols-2 gap-3 rounded-md border p-3 text-sm ${loadedCrates ? 'sm:grid-cols-3 lg:grid-cols-5' : 'sm:grid-cols-4'}`}>
              <div><dt>Saldo inicial</dt><dd className="font-semibold tabular-nums">{cratesFormat.format(openingCrates)} pendientes</dd>
                {openingCredit > 0 && <dd>{cratesFormat.format(openingCredit)} a favor</dd>}</div>
              {loadedCrates > 0 && (
                <div><dt>Cargas iniciales</dt><dd className="font-semibold tabular-nums">{cratesFormat.format(loadedCrates)}</dd></div>
              )}
              <div><dt>Entregadas</dt><dd className="font-semibold tabular-nums">{cratesFormat.format(delivered)}</dd></div>
              <div><dt>Recibidas</dt><dd className="font-semibold tabular-nums">{cratesFormat.format(received)}</dd></div>
              <div><dt>Saldo al cierre</dt><dd className="font-semibold tabular-nums">{cratesFormat.format(detail.cratesDue)} pendientes</dd>
                {detail.cratesCredit > 0 && <dd>{cratesFormat.format(detail.cratesCredit)} a favor</dd>}</div>
            </dl>
          )}
          {movements.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay movimientos de canastas.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Movimiento</TableHead>
                  <TableHead>Producto</TableHead>
                  <TableHead>Registrado por</TableHead>
                  <TableHead className="text-right">Entregadas</TableHead>
                  <TableHead className="text-right">Recibidas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.map((movement) => (
                  <TableRow key={movement.id}>
                    <TableCell>
                      {dateFormat.format(movement.created_at)}
                      {movement.opening_quantity > 0 && (
                        <p className="text-xs text-muted-foreground">Cargado el {dateFormat.format(movement.recorded_at)}</p>
                      )}
                    </TableCell>
                    <TableCell>
                      {movement.opening_quantity > 0 ? (
                        <>
                          <span>Saldo inicial de {cratesFormat.format(movement.opening_quantity)} canastas</span>
                          {movement.opening_reference && <p className="text-xs text-muted-foreground">{movement.opening_reference}</p>}
                        </>
                      ) : movement.classification_quantity !== 0 ? (
                        <>
                          <span>Clasificación: {movement.classification_quantity > 0 ? '+' : ''}{movement.classification_quantity}</span>
                          {movement.opening_reference && <p className="text-xs text-muted-foreground">{movement.opening_reference}</p>}
                        </>
                      ) : movement.invoice_id && movement.invoice_number ? (
                        <InvoiceLink id={movement.invoice_id} number={movement.invoice_number} />
                      ) : 'Devolución'}
                    </TableCell>
                    <TableCell>{movement.product_name}</TableCell>
                    <TableCell>{movement.created_by_name}</TableCell>
                    <TableCell className="text-right">{cratesFormat.format(movement.delivered)}</TableCell>
                    <TableCell className="text-right">{cratesFormat.format(movement.received)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

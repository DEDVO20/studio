'use client';

import { useState } from 'react';
import { ClipboardList, Package, PackageCheck, PackageOpen } from 'lucide-react';
import { StatsCard } from '@/components/dashboard/stats-card';
import { BillingPeriodFilter } from '@/components/reports/billing-period-filter';
import { ReportDetailsTable } from '@/components/reports/report-details-table';
import { ReportExportMenu } from '@/components/reports/report-export-menu';
import { ReportStatus } from '@/components/reports/report-status';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCompanySettings } from '@/hooks/use-company-settings';
import { useReportData } from '@/hooks/use-report-data';
import { formatBillingRange, getBillingPeriod, resolveBillingRange, type BillingRangeMode } from '@/lib/billing-period';
import { downloadReportCsv, downloadReportPdf } from '@/lib/report-export';

type Row = {
  id: string; name: string; productId: string | null; productName: string; opening: number;
  loaded: number; delivered: number; received: number; classified: number; closing: number;
};
const headers = ['Cliente', 'Producto', 'Pendientes al inicio', 'A favor al inicio', 'Cargas iniciales', 'Entregadas',
  'Recibidas', 'Clasificación', 'Pendientes al final', 'A favor al final'];
const values = (row: Row) => [
  row.name, row.productName, Math.max(0, row.opening), Math.max(0, -row.opening), row.loaded, row.delivered,
  row.received, row.classified, Math.max(0, row.closing), Math.max(0, -row.closing),
];

export default function CratesReportPage() {
  const company = useCompanySettings();
  const [mode, setMode] = useState<BillingRangeMode>('current');
  const [custom, setCustom] = useState(() => getBillingPeriod());
  const [search, setSearch] = useState('');
  const [customer, setCustomer] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [product, setProduct] = useState('');
  const period = resolveBillingRange(mode, custom);
  const url = period ? `/api/reports/crates?${new URLSearchParams({ ...period, customer, product })}` : null;
  const { key, data, loading, error, reload } = useReportData<{ rows: Row[] }>(url);
  const rows = data?.rows ?? [];
  const totals = rows.reduce((sum, row) => ({
    opening: sum.opening + Math.max(0, row.opening), openingCredit: sum.openingCredit + Math.max(0, -row.opening),
    loaded: sum.loaded + row.loaded, delivered: sum.delivered + row.delivered, received: sum.received + row.received,
    classified: sum.classified + row.classified, closing: sum.closing + Math.max(0, row.closing),
    closingCredit: sum.closingCredit + Math.max(0, -row.closing),
  }), { opening: 0, openingCredit: 0, loaded: 0, delivered: 0, received: 0, classified: 0, closing: 0, closingCredit: 0 });
  const filename = period ? `reporte_canastas_${period.from}_${period.to}` : 'reporte_canastas';

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap justify-between gap-3">
            <div><CardTitle>Reporte de canastas</CardTitle><CardDescription>Entregas, devoluciones y saldos por cliente, producto y período.</CardDescription></div>
            <ReportExportMenu disabled={!rows.length}
              csv={() => downloadReportCsv(`${filename}.csv`, { headers, rows: rows.map(values) })}
              pdf={async () => {
                if (!period) return;
                await downloadReportPdf({
                  filename: `${filename}.pdf`, title: `Reporte de canastas · ${company.name}`,
                  caption: `${formatBillingRange(period)} · Cliente: ${customer || 'Todos'} · Producto: ${product || 'Todos'}`,
                  tables: [
                    { title: 'Resumen', headers: headers.slice(2),
                      rows: [[totals.opening, totals.openingCredit, totals.loaded, totals.delivered, totals.received,
                        totals.classified, totals.closing, totals.closingCredit]] },
                    { title: 'Canastas por cliente y producto', headers, rows: rows.map(values) },
                  ],
                });
              }}
            />
          </div>
          <div className="flex flex-wrap items-start gap-4">
            <BillingPeriodFilter mode={mode} onModeChange={setMode} custom={custom} onCustomChange={setCustom}
              range={period} label="Período comercial" />
            <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
              event.preventDefault(); setCustomer(search.trim()); setProduct(productSearch.trim());
            }}>
              <div className="space-y-1">
                <Label htmlFor="crates-report-customer">Cliente</Label>
                <Input id="crates-report-customer" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="crates-report-product">Producto</Label>
                <Input id="crates-report-product" type="search" value={productSearch} onChange={(event) => setProductSearch(event.target.value)} />
              </div>
              <Button type="submit" variant="outline">Filtrar</Button>
            </form>
            {(customer || product || mode !== 'current') && <Button className="mt-6" variant="ghost" onClick={() => {
              setCustomer(''); setSearch(''); setProduct(''); setProductSearch(''); setMode('current'); setCustom(getBillingPeriod());
            }}>Limpiar filtros</Button>}
          </div>
          {(customer || product) && <p className="text-sm text-muted-foreground">Cliente: {customer || 'Todos'} · Producto: {product || 'Todos'}</p>}
        </CardHeader>
      </Card>
      <ReportStatus loading={loading} error={error} reload={reload} />
      {(loading || data) && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatsCard title="Pendientes al inicio" value={totals.opening.toLocaleString('es-CO')} change={`${totals.openingCredit.toLocaleString('es-CO')} a favor al inicio`} icon={Package} isLoading={loading} />
          <StatsCard title="Canastas entregadas" value={totals.delivered.toLocaleString('es-CO')} icon={PackageOpen} isLoading={loading} />
          <StatsCard title="Canastas recibidas" value={totals.received.toLocaleString('es-CO')} icon={PackageCheck} isLoading={loading} />
          <StatsCard title="Pendientes al final" value={totals.closing.toLocaleString('es-CO')} change={`${totals.closingCredit.toLocaleString('es-CO')} a favor al final`} icon={ClipboardList} isLoading={loading} />
        </div>
      )}
      {data && <ReportDetailsTable key={key} title="Canastas por cliente y producto" headers={headers}
        rows={rows.map((row) => ({ id: `${row.id}:${row.productId ?? 'unclassified'}`, cells: values(row) }))}
        empty="No hay saldos ni movimientos con los filtros seleccionados." />}
    </div>
  );
}

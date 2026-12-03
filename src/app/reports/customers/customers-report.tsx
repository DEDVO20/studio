'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Banknote, Package, Users } from 'lucide-react';
import { StatsCard } from '@/components/dashboard/stats-card';
import { ReportDetailsTable } from '@/components/reports/report-details-table';
import { ReportExportMenu } from '@/components/reports/report-export-menu';
import { ReportStatus } from '@/components/reports/report-status';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCompanySettings } from '@/hooks/use-company-settings';
import { useReportData } from '@/hooks/use-report-data';
import { downloadReportCsv, downloadReportPdf, reportMoney } from '@/lib/report-export';
import { describeCrateBalance, type CrateProductBalance } from '@/lib/crate-products';

type Row = {
  customerId: string; customerName: string; creditLimit: number; moneyDue: number; cratesDue: number; cratesCredit: number;
  crateProducts: CrateProductBalance[];
};
const headers = ['Cliente', 'Límite de crédito', 'Uso de crédito', 'Dinero pendiente', 'Canastas pendientes', 'Canastas a favor', 'Canastas por producto'];

export default function CustomersReportPage() {
  const company = useCompanySettings();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ q: '', credit: '' });
  const url = `/api/reports/customers?${new URLSearchParams(filters)}`;
  const { key, data, loading, error, reload } = useReportData<{ rows: Row[] }>(url);
  const rows = data?.rows ?? [];
  const money = rows.reduce((sum, row) => sum + Math.round(row.moneyDue * 100), 0) / 100;
  const crates = rows.reduce((sum, row) => sum + row.cratesDue, 0);
  const cratesCredit = rows.reduce((sum, row) => sum + row.cratesCredit, 0);
  const usage = (row: Row) => row.creditLimit > 0 ? `${Math.round(100 * row.moneyDue / row.creditLimit)}%` : 'Sin límite';
  const breakdown = (row: Row) => row.crateProducts.map((entry) => `${entry.productName}: ${describeCrateBalance(entry.balance)}`).join(' · ');
  const detail = (row: Row) => [row.creditLimit > 0 ? reportMoney.format(row.creditLimit) : '—',
    usage(row), reportMoney.format(row.moneyDue), row.cratesDue, row.cratesCredit, breakdown(row)];

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <CardTitle>Reporte de clientes</CardTitle>
              <CardDescription>Saldos actuales de dinero, canastas y uso del crédito por cliente.</CardDescription>
            </div>
            <div className="flex gap-2">
              <Button asChild variant="outline"><Link href="/receivables">Ir a Cartera</Link></Button>
              <ReportExportMenu disabled={!rows.length}
                csv={() => downloadReportCsv('reporte_clientes.csv', {
                  headers, rows: rows.map((row) => [row.customerName, row.creditLimit || '', usage(row), row.moneyDue,
                    row.cratesDue, row.cratesCredit, breakdown(row)]),
                })}
                pdf={() => downloadReportPdf({
                  filename: 'reporte_clientes.pdf', title: `Reporte de clientes · ${company.name}`,
                  caption: `Saldos actuales · Cliente: ${filters.q || 'Todos'} · Crédito: ${filters.credit === 'with' ? 'Con límite' : filters.credit === 'without' ? 'Sin límite' : 'Todos'}`,
                  tables: [
                    { title: 'Resumen', headers: ['Clientes', 'Dinero pendiente', 'Canastas pendientes', 'Canastas a favor'],
                      rows: [[rows.length, reportMoney.format(money), crates, cratesCredit]] },
                    { title: 'Saldos por cliente', headers, rows: rows.map((row) => [row.customerName, ...detail(row)]) },
                  ],
                })}
              />
            </div>
          </div>
          <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
            event.preventDefault(); setFilters({ ...filters, q: search.trim() });
          }}>
            <div className="min-w-48 space-y-1">
              <Label htmlFor="client-search">Cliente</Label>
              <Input id="client-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="client-credit">Límite de crédito</Label>
              <select id="client-credit" value={filters.credit} onChange={(event) => setFilters({ ...filters, credit: event.target.value })}
                className="block h-10 rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Todos</option>
                <option value="with">Con límite</option>
                <option value="without">Sin límite</option>
              </select>
            </div>
            <Button type="submit" variant="outline">Filtrar</Button>
            {(filters.q || filters.credit) && <Button type="button" variant="ghost" onClick={() => {
              setSearch(''); setFilters({ q: '', credit: '' });
            }}>Limpiar filtros</Button>}
          </form>
          {filters.q && <p className="text-sm text-muted-foreground">Cliente filtrado: {filters.q}</p>}
        </CardHeader>
      </Card>
      <ReportStatus loading={loading} error={error} reload={reload} />
      {(loading || data) && (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatsCard title="Clientes con saldo" value={rows.length.toLocaleString('es-CO')} icon={Users} isLoading={loading} />
          <StatsCard title="Dinero pendiente" value={reportMoney.format(money)} icon={Banknote} isLoading={loading} />
          <StatsCard title="Canastas pendientes" value={crates.toLocaleString('es-CO')}
            change={`${cratesCredit.toLocaleString('es-CO')} canastas a favor`} icon={Package} isLoading={loading} />
        </div>
      )}
      {data && (
        <ReportDetailsTable key={key} title="Saldos por cliente" headers={headers} empty="No hay clientes con saldo para estos filtros."
          rows={rows.map((row) => ({ id: row.customerId, cells: [
            <Link href={`/receivables/${encodeURIComponent(row.customerId)}`}
              className="font-medium text-primary underline-offset-4 hover:underline">{row.customerName}</Link>, ...detail(row),
          ] }))}
        />
      )}
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Layers, Receipt, Wallet } from 'lucide-react';
import { StatsCard } from '@/components/dashboard/stats-card';
import { BillingPeriodFilter } from '@/components/reports/billing-period-filter';
import { ReportDetailsTable } from '@/components/reports/report-details-table';
import { ReportExportMenu } from '@/components/reports/report-export-menu';
import { ReportStatus } from '@/components/reports/report-status';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { useCompanySettings } from '@/hooks/use-company-settings';
import { useReportData } from '@/hooks/use-report-data';
import { billingDay, formatBillingDay, formatBillingRange, getBillingPeriod, resolveBillingRange, type BillingRangeMode } from '@/lib/billing-period';
import { downloadReportCsv, downloadReportPdf, reportMoney } from '@/lib/report-export';
import type { Expense } from '@/lib/types';

const headers = ['Fecha', 'Descripción', 'Categoría', 'Medio de pago', 'Monto'];
const summaryHeaders = ['Categoría', 'Gastos', 'Monto total'];

export default function ExpensesReportPage() {
  const company = useCompanySettings();
  const [mode, setMode] = useState<BillingRangeMode>('current');
  const [custom, setCustom] = useState(() => getBillingPeriod());
  const [category, setCategory] = useState('');
  const period = resolveBillingRange(mode, custom);
  const url = period ? `/api/reports/expenses?${new URLSearchParams({ ...period, category })}` : null;
  const { key, data, lastData, error, loading, reload } = useReportData<{ expenses: Expense[]; categories: string[] }>(url);
  const expenses = data?.expenses ?? [];
  const categoryOptions = Array.from(new Set([category, ...(lastData?.categories ?? [])])).filter(Boolean);
  const byCategory = new Map<string, { count: number; cents: number }>();
  for (const row of expenses) {
    const group = byCategory.get(row.category) ?? { count: 0, cents: 0 };
    group.count += 1;
    group.cents += Math.round(row.amount * 100);
    byCategory.set(row.category, group);
  }
  const categories = Array.from(byCategory, ([name, group]) => ({ name, ...group }))
    .sort((a, b) => b.cents - a.cents);
  const total = categories.reduce((sum, row) => sum + row.cents, 0) / 100;
  const fields = (row: Expense) => [formatBillingDay(billingDay(row.date)), row.description, row.category, row.paymentMethod];
  const filename = period ? `reporte_gastos_${period.from}_${period.to}` : 'reporte_gastos';

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap justify-between gap-3">
            <div><CardTitle>Reporte de gastos</CardTitle><CardDescription>Consulta gastos por categoría y fecha del gasto.</CardDescription></div>
            <ReportExportMenu disabled={!expenses.length}
              csv={() => downloadReportCsv(`${filename}.csv`, {
                headers, rows: expenses.map((row) => [...fields(row), row.amount]),
              })}
              pdf={async () => {
                if (!period) return;
                await downloadReportPdf({
                  filename: `${filename}.pdf`, title: `Reporte de gastos · ${company.name}`,
                  caption: `${formatBillingRange(period)} · Categoría: ${category || 'Todas'} · Total: ${reportMoney.format(total)}`,
                  tables: [
                    { title: 'Resumen por categoría', headers: summaryHeaders,
                      rows: categories.map((row) => [row.name, row.count, reportMoney.format(row.cents / 100)]) },
                    { title: 'Detalle de gastos', headers,
                      rows: expenses.map((row) => [...fields(row), reportMoney.format(row.amount)]) },
                  ],
                });
              }} />
          </div>
          <div className="flex flex-wrap items-start gap-4">
            <BillingPeriodFilter mode={mode} onModeChange={setMode} custom={custom} onCustomChange={setCustom}
              range={period} label="Período del gasto" />
            <div className="space-y-1">
              <Label htmlFor="expense-category">Categoría</Label>
              <select id="expense-category" value={category} onChange={(event) => setCategory(event.target.value)}
                className="block h-10 rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Todas las categorías</option>
                {categoryOptions.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </div>
            {(category || mode !== 'current') && (
              <Button className="mt-6" variant="ghost" onClick={() => {
                setCategory(''); setMode('current'); setCustom(getBillingPeriod());
              }}>Limpiar filtros</Button>
            )}
          </div>
        </CardHeader>
      </Card>
      <ReportStatus loading={loading} error={error} reload={reload} />
      {(loading || data) && (
        <div className="grid gap-4 md:grid-cols-3">
          <StatsCard title="Monto total" value={reportMoney.format(total)} icon={Wallet} isLoading={loading} />
          <StatsCard title="Gastos registrados" value={String(expenses.length)} icon={Receipt} isLoading={loading} />
          <StatsCard title="Categorías con gastos" value={String(categories.length)} icon={Layers} isLoading={loading} />
        </div>
      )}
      {data && (
        <>
          <ReportDetailsTable key={key} title="Resumen por categoría" headers={summaryHeaders}
            rows={categories.map((row) => ({ id: row.name, cells: [row.name, row.count, reportMoney.format(row.cents / 100)] }))}
            empty="No hay gastos con los filtros seleccionados." />
          <ReportDetailsTable key={`detail-${key}`} title="Detalle de gastos" headers={headers}
            rows={expenses.map((row) => ({ id: row.id, cells: [...fields(row), reportMoney.format(row.amount)] }))}
            empty="No hay gastos con los filtros seleccionados." />
        </>
      )}
    </div>
  );
}

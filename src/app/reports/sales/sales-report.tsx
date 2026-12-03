'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Banknote, ClipboardList, FileText, ShoppingBag } from 'lucide-react';
import { StatsCard } from '@/components/dashboard/stats-card';
import { BillingPeriodFilter } from '@/components/reports/billing-period-filter';
import { ProductFilter } from '@/components/reports/product-filter';
import { ReportDetailsTable } from '@/components/reports/report-details-table';
import { ReportExportMenu } from '@/components/reports/report-export-menu';
import { ReportStatus } from '@/components/reports/report-status';
import { SalesByDayChart } from '@/components/reports/sales-by-day-chart';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCompanySettings } from '@/hooks/use-company-settings';
import { useReportData } from '@/hooks/use-report-data';
import { formatBillingRange, formatBillingTimestamp, getBillingPeriod, resolveBillingRange, type BillingRangeMode } from '@/lib/billing-period';
import { downloadReportCsv, downloadReportPdf, reportMoney } from '@/lib/report-export';
import type { SalesReport } from '@/lib/sales-report';
import type { Product } from '@/lib/types';

const invoiceHeaders = ['Factura', 'Cliente', 'Emisión', 'Unidades', 'Subtotal', 'Impuestos', 'Descuento', 'Facturado', 'Pendiente actual'];
const receiptHeaders = ['Fecha de cobro', 'Factura', 'Cliente', 'Cobrado'];
const productHeaders = ['Producto', 'Unidades', 'Facturado'];
const amount = (value: number) => reportMoney.format(value);

function invoiceLink(id: string, number: string) {
  return <Link href={`/invoices/${id}`} className="font-medium text-primary underline-offset-4 hover:underline">{number}</Link>;
}

export default function SalesReportPage() {
  const company = useCompanySettings();
  const [products, setProducts] = useState<Product[]>([]);
  const [productsError, setProductsError] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [customer, setCustomer] = useState('');
  const [mode, setMode] = useState<BillingRangeMode>('current');
  const [custom, setCustom] = useState(() => getBillingPeriod());
  const period = resolveBillingRange(mode, custom);
  const body = period ? JSON.stringify({ ...period, customer, products: selected }) : undefined;
  const { key: requestKey, data: report, error, loading, reload } = useReportData<SalesReport>(
    body ? '/api/reports/sales' : null, body
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/products', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Products unavailable');
        const data = await response.json() as { products: Product[] };
        if (!controller.signal.aborted) setProducts(data.products);
      })
      .catch(() => { if (!controller.signal.aborted) setProductsError(true); });
    return () => controller.abort();
  }, []);

  const invoices = report?.invoices.map((invoice) => ({
    id: invoice.id, number: invoice.invoiceNumber, customer: invoice.customerName,
    date: formatBillingTimestamp(invoice.createdAt),
    units: invoice.items.reduce((sum, item) => sum + item.quantity, 0),
    amounts: [invoice.subtotal, invoice.tax, invoice.discount, invoice.total, invoice.balance],
  })) ?? [];
  const receipts = report?.receipts.map((row) => ({ ...row, timestamp: formatBillingTimestamp(row.date) })) ?? [];
  const units = invoices.reduce((sum, invoice) => sum + invoice.units, 0);
  const filename = period ? `reporte_ventas_${period.from}_${period.to}` : 'reporte_ventas';

  function exportCsv() {
    downloadReportCsv(`${filename}.csv`, {
      headers: ['Movimiento', 'Fecha (Colombia)', 'Factura', 'Cliente', 'Unidades', 'Subtotal', 'Impuestos',
        'Descuento', 'Facturado', 'Pendiente actual', 'Cobrado'],
      rows: [
        ...invoices.map((row) => ['Factura', row.date, row.number, row.customer, row.units, ...row.amounts, '']),
        ...receipts.map((row) => ['Cobro', row.timestamp, row.invoiceNumber, row.customerName, '', '', '', '', '', '', row.amount]),
      ],
    });
  }

  async function exportPdf() {
    if (!report || !period) return;
    const names = products.filter((product) => selected.includes(product.id)).map((product) => product.name);
    await downloadReportPdf({
      filename: `${filename}.pdf`,
      title: `Reporte de ventas · ${company.name}`,
      caption: `${formatBillingRange(period)} · Cliente: ${customer || 'Todos'} · Productos: ${names.join(', ') || 'Todos'}`,
      tables: [
        { title: 'Resumen', headers: ['Facturado', 'Cobrado en el período', 'Pendiente actual de lo facturado', 'Facturas', 'Unidades'],
          rows: [[amount(report.billed), amount(report.collected), amount(report.outstanding), invoices.length, units]] },
        { title: 'Facturas del período', headers: invoiceHeaders,
          rows: invoices.map((row) => [row.number, row.customer, row.date, row.units, ...row.amounts.map(amount)]) },
        { title: 'Cobros del período', headers: receiptHeaders,
          rows: receipts.map((row) => [row.timestamp, row.invoiceNumber, row.customerName, amount(row.amount)]) },
        { title: 'Productos vendidos', headers: productHeaders,
          rows: report.products.map((row) => [row.name, row.unitsSold, amount(row.revenue)]) },
      ],
    });
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <CardTitle>Reporte de ventas</CardTitle>
              <CardDescription>Consulta lo facturado por fecha de emisión y lo cobrado por fecha del abono.</CardDescription>
            </div>
            <ReportExportMenu disabled={!invoices.length && !receipts.length} csv={exportCsv} pdf={exportPdf} />
          </div>
          <div className="flex flex-wrap items-start gap-4">
            <BillingPeriodFilter mode={mode} onModeChange={setMode} custom={custom} onCustomChange={setCustom}
              range={period} label="Período comercial" />
            <form className="space-y-1" onSubmit={(event) => { event.preventDefault(); setCustomer(search.trim()); }}>
              <Label htmlFor="sales-customer">Cliente</Label>
              <div className="flex gap-2">
                <Input id="sales-customer" type="search" placeholder="Nombre del cliente" value={search} maxLength={200}
                  onChange={(event) => setSearch(event.target.value)} />
                <Button type="submit" variant="outline">Filtrar</Button>
              </div>
            </form>
            <div className="space-y-1">
              <p className="text-sm font-medium">Productos</p>
              {productsError ? <p className="text-sm text-destructive">No se pudo cargar el catálogo.</p>
                : <ProductFilter products={products} selectedIds={selected} onChange={setSelected} />}
            </div>
          </div>
          {(customer || selected.length > 0 || mode !== 'current') && (
            <div className="flex flex-wrap items-center gap-3">
              {customer && <p className="text-sm">Cliente filtrado: {customer}</p>}
              <Button size="sm" variant="ghost" onClick={() => {
                setSearch(''); setCustomer(''); setSelected([]); setMode('current'); setCustom(getBillingPeriod());
              }}>Limpiar filtros</Button>
            </div>
          )}
          {selected.length > 0 && (
            <p className="text-sm text-muted-foreground">Los descuentos, cobros y saldos se prorratean entre los productos de cada factura.</p>
          )}
        </CardHeader>
      </Card>
      <ReportStatus loading={false} error={error} reload={reload} />
      {(loading || report) && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatsCard title="Facturado" value={amount(report?.billed ?? 0)} change={`${invoices.length} facturas emitidas`} icon={FileText} isLoading={loading} />
          <StatsCard title="Cobrado en el período" value={amount(report?.collected ?? 0)} change={`${receipts.length} abonos registrados`} icon={Banknote} isLoading={loading} />
          <StatsCard title="Pendiente de lo facturado" value={amount(report?.outstanding ?? 0)} change="Saldo actual de esas facturas" icon={ClipboardList} isLoading={loading} />
          <StatsCard title="Unidades vendidas" value={units.toLocaleString('es-CO')} icon={ShoppingBag} isLoading={loading} />
        </div>
      )}
      {report && (
        <>
          <div className="grid gap-5 lg:grid-cols-2">
            <SalesByDayChart invoices={report.invoices} isLoading={false} />
            <ReportDetailsTable key={requestKey} title="Productos vendidos" headers={productHeaders}
              rows={report.products.map((row) => ({ id: row.id, cells: [row.name, row.unitsSold, amount(row.revenue)] }))}
              empty="No hay productos vendidos con los filtros seleccionados." />
          </div>
          <ReportDetailsTable key={`invoices-${requestKey}`} title="Facturas del período" headers={invoiceHeaders}
            rows={invoices.map((row) => ({ id: row.id,
              cells: [invoiceLink(row.id, row.number), row.customer, row.date, row.units, ...row.amounts.map(amount)] }))}
            empty="No hay facturas con los filtros seleccionados." />
          <ReportDetailsTable key={`receipts-${requestKey}`} title="Cobros del período" headers={receiptHeaders}
            rows={receipts.map((row) => ({ id: row.id,
              cells: [row.timestamp, invoiceLink(row.invoiceId, row.invoiceNumber), row.customerName, amount(row.amount)] }))}
            empty="No hay cobros con los filtros seleccionados." />
        </>
      )}
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Archive, CircleDollarSign, Package, TriangleAlert } from 'lucide-react';
import { StatsCard } from '@/components/dashboard/stats-card';
import { InventoryValueChart } from '@/components/reports/inventory-value-chart';
import { ReportDetailsTable } from '@/components/reports/report-details-table';
import { ReportExportMenu } from '@/components/reports/report-export-menu';
import { ReportStatus } from '@/components/reports/report-status';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCompanySettings } from '@/hooks/use-company-settings';
import { useReportData } from '@/hooks/use-report-data';
import { formatBillingTimestamp } from '@/lib/billing-period';
import { downloadReportCsv, downloadReportPdf, reportMoney } from '@/lib/report-export';
import type { Product } from '@/lib/types';

const headers = ['Producto', 'SKU', 'Categoría', 'Estado', 'Existencias', 'Mínimo', 'Costo unitario', 'Precio de venta', 'Valor a costo'];

export default function InventoryReportPage() {
  const company = useCompanySettings();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ q: '', category: '', stock: '' });
  const url = `/api/reports/inventory?${new URLSearchParams(filters)}`;
  const { key, data, lastData, error, loading, reload } = useReportData<{
    products: Product[]; categories: string[]; capturedAt: string;
  }>(url);
  const products = data?.products ?? [];
  const categories = Array.from(new Set([filters.category, ...(lastData?.categories ?? [])])).filter(Boolean);
  const units = products.reduce((sum, product) => sum + product.stock, 0);
  const value = products.reduce((sum, product) => sum + product.stock * Math.round(product.cost * 100), 0) / 100;
  const lowStock = products.filter((product) => product.stock <= product.minStock).length;
  const captured = data ? formatBillingTimestamp(data.capturedAt) : '';
  const status = (product: Product) => product.isActive ? 'Activo' : 'Archivado';
  const fields = (product: Product) =>
    [product.name, product.sku, product.category, status(product), product.stock, product.minStock];
  const rows = products.map((product) => ({
    id: product.id,
    cells: [...fields(product), reportMoney.format(product.cost), reportMoney.format(product.price), reportMoney.format(product.cost * product.stock)],
  }));
  const isFiltered = filters.q || filters.category || filters.stock;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <CardTitle>Reporte de inventario</CardTitle>
              <CardDescription>{captured ? `Existencias consultadas el ${captured} · Hora de Colombia` : 'Consulta existencias y valor a costo.'}</CardDescription>
            </div>
            <ReportExportMenu disabled={!products.length}
              csv={() => downloadReportCsv('reporte_inventario.csv', {
                headers: [...headers, 'Consultado (hora de Colombia)'],
                rows: products.map((product) => [...fields(product), product.cost, product.price, product.cost * product.stock, captured]),
              })}
              pdf={() => downloadReportPdf({
                filename: 'reporte_inventario.pdf', title: `Reporte de inventario · ${company.name}`,
                caption: `Consultado el ${captured} · Producto: ${filters.q || 'Todos'} · Categoría: ${filters.category || 'Todas'} · Stock: ${filters.stock ? 'Solo bajo' : 'Todos'}`,
                tables: [
                  { title: 'Resumen', headers: ['Valor a costo', 'Unidades', 'Productos', 'Bajo stock'],
                    rows: [[reportMoney.format(value), units, products.length, lowStock]] },
                  { title: 'Detalle del inventario', headers, rows: rows.map((row) => row.cells) },
                ],
              })}
            />
          </div>
          <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
            event.preventDefault(); setFilters({ ...filters, q: search.trim() });
          }}>
            <div className="min-w-48 space-y-1">
              <Label htmlFor="inventory-search">Producto, SKU o código</Label>
              <Input id="inventory-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="inventory-category">Categoría</Label>
              <select id="inventory-category" value={filters.category} onChange={(event) => setFilters({ ...filters, category: event.target.value })}
                className="block h-10 rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Todas las categorías</option>
                {categories.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="inventory-stock">Existencias</Label>
              <select id="inventory-stock" value={filters.stock} onChange={(event) => setFilters({ ...filters, stock: event.target.value })}
                className="block h-10 rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Todos los niveles</option>
                <option value="low">Solo bajo stock</option>
              </select>
            </div>
            <Button type="submit" variant="outline">Filtrar</Button>
            {isFiltered && <Button type="button" variant="ghost" onClick={() => {
              setSearch(''); setFilters({ q: '', category: '', stock: '' });
            }}>Limpiar filtros</Button>}
          </form>
          {filters.q && <p className="text-sm text-muted-foreground">Búsqueda aplicada: {filters.q}</p>}
        </CardHeader>
      </Card>
      <ReportStatus loading={loading} error={error} reload={reload} />
      {(loading || data) && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatsCard title="Valor a costo" value={reportMoney.format(value)} icon={CircleDollarSign} isLoading={loading} />
          <StatsCard title="Unidades en inventario" value={units.toLocaleString('es-CO')} icon={Package} isLoading={loading} />
          <StatsCard title="Productos" value={products.length.toLocaleString('es-CO')} icon={Archive} isLoading={loading} />
          <StatsCard title="Productos con bajo stock" value={lowStock.toLocaleString('es-CO')} icon={TriangleAlert} isLoading={loading} />
        </div>
      )}
      {data && (
        <>
          {products.length > 0 && <InventoryValueChart products={products} isLoading={false} />}
          <ReportDetailsTable key={key} title="Detalle del inventario" headers={headers} rows={rows}
            empty="No hay productos con los filtros seleccionados." />
        </>
      )}
    </div>
  );
}

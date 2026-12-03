'use client';

import { useRef, useState, type FormEvent } from 'react';
import { PackageCheck, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useReportData } from '@/hooks/use-report-data';
import { describeCrateBalance, type CrateProductBalance } from '@/lib/crate-products';
import { cn } from '@/lib/utils';

type Customer = { id: string; name: string; phone: string };
type Product = { id: string; name: string; sku: string };
const number = new Intl.NumberFormat('es-CO');
const searchKey = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-CO');

export function CrateCollections({ customers, catalog, initialCustomerId }: {
  customers: Customer[];
  catalog: Product[];
  initialCustomerId: string;
}) {
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const attempt = useRef<{ key: string; id: string } | null>(null);

  const customer = customers.find((item) => item.id === customerId);
  const { data, loading, error: loadError, reload } = useReportData<{ products: CrateProductBalance[] }>(
    customer ? `/api/crates/returns?${new URLSearchParams({ customerId })}` : null
  );
  const balances = data?.products ?? [];
  const choices = new Map(catalog.map((product) => [product.id, product]));
  for (const row of balances) {
    if (row.productId && !choices.has(row.productId)) {
      choices.set(row.productId, { id: row.productId, name: row.productName, sku: '' });
    }
  }
  const options = [...choices.values()].sort((a, b) => a.name.localeCompare(b.name, 'es-CO'));
  const visibleCustomers = customers.filter((item) =>
    searchKey(`${item.name} ${item.phone}`).includes(searchKey(search.trim()))
  );
  const selectedProduct = choices.get(productId);
  const productBalance = balances.find((row) => row.productId === productId)?.balance ?? 0;
  const due = balances.reduce((sum, row) => sum + Math.max(0, row.balance), 0);
  const credit = balances.reduce((sum, row) => sum + Math.max(0, -row.balance), 0);
  const units = Number(quantity);
  const validQuantity = Number.isInteger(units) && units > 0 && units <= 2147483647;

  function selectProduct(id: string) {
    setProductId(id);
    setQuantity('');
    setError('');
    setSuccess('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !customer || !selectedProduct || !data || !validQuantity) return;

    setSaving(true);
    setError('');
    setSuccess('');
    const fields = { customerId, productId, quantity: units };
    try {
      const key = JSON.stringify(fields);
      if (attempt.current?.key !== key) attempt.current = { key, id: crypto.randomUUID() };
      const response = await fetch('/api/crates/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, requestId: attempt.current.id }),
      });
      const result = await response.json() as { balance?: number; message?: string };
      if (!response.ok || typeof result.balance !== 'number') {
        throw new Error(result.message || 'No se pudo registrar la recolección.');
      }
      attempt.current = null;
      setQuantity('');
      setSuccess(`${selectedProduct.name}: ${number.format(units)} canastas recibidas. ${describeCrateBalance(result.balance)}.`);
      reload();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo registrar la recolección.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Recolección de envases</h1>
        <p className="mt-1 text-sm text-muted-foreground">Selecciona un cliente para consultar y recibir canastas completas por producto.</p>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(15rem,20rem)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="space-y-3">
            <CardTitle>Clientes</CardTitle>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input type="search" aria-label="Buscar cliente" placeholder="Nombre o teléfono"
                className="pl-9" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
          </CardHeader>
          <CardContent className="max-h-64 overflow-y-auto lg:max-h-[32rem]">
            {visibleCustomers.length ? (
              <ul className="space-y-1">
                {visibleCustomers.map((item) => (
                  <li key={item.id}>
                    <Button type="button" variant="ghost" disabled={saving} aria-pressed={item.id === customer?.id}
                      className={cn('h-auto w-full justify-start px-3 py-2 text-left', item.id === customer?.id && 'bg-accent text-accent-foreground')}
                      onClick={() => { setCustomerId(item.id); selectProduct(''); }}>
                      <span className="min-w-0 whitespace-normal">
                        <span className="block">{item.name}</span>
                        {item.phone && <span className="block text-xs font-normal text-muted-foreground">{item.phone}</span>}
                      </span>
                    </Button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">No hay clientes para esta búsqueda.</p>}
          </CardContent>
        </Card>
        {!customer ? (
          <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">Selecciona un cliente para ver su saldo de canastas.</CardContent></Card>
        ) : (
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>{customer.name}</CardTitle>
                {data && <CardDescription>{number.format(due)} pendientes · {number.format(credit)} a favor</CardDescription>}
              </CardHeader>
              <CardContent className="space-y-3">
                {loading && <p role="status" className="text-sm text-muted-foreground">Consultando saldo…</p>}
                {loadError && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
                  <p>{loadError}</p><Button type="button" variant="outline" size="sm" onClick={reload}>Reintentar</Button>
                </div>}
                {data && (balances.length ? (
                  <Table>
                    <TableHeader><TableRow>
                      <TableHead>Producto</TableHead><TableHead className="text-right">Pendientes</TableHead>
                      <TableHead className="text-right">A favor</TableHead><TableHead><span className="sr-only">Acción</span></TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {balances.map((row) => (
                        <TableRow key={row.productId ?? 'unclassified'}>
                          <TableCell>{row.productName}</TableCell>
                          <TableCell className="text-right tabular-nums">{number.format(Math.max(0, row.balance))}</TableCell>
                          <TableCell className="text-right tabular-nums">{number.format(Math.max(0, -row.balance))}</TableCell>
                          <TableCell className="text-right">{row.productId && (
                            <Button type="button" size="sm" variant="ghost" onClick={() => selectProduct(row.productId ?? '')}
                              disabled={saving} aria-label={`Recibir canastas de ${row.productName}`}>Recibir</Button>
                          )}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : <p className="text-sm text-muted-foreground">Este cliente está al día con sus canastas.</p>)}
                {balances.some((row) => row.productId === null) &&
                  <p className="text-sm text-muted-foreground">Un administrador puede asignar las canastas por identificar desde Cartera.</p>}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><PackageCheck className="h-5 w-5" />Registrar recolección</CardTitle>
                <CardDescription>Las canastas adicionales quedan a favor del cliente para el mismo producto.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={submit} className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
                    <div className="space-y-1">
                      <Label htmlFor="collection-product">Producto</Label>
                      <select id="collection-product" required disabled={saving || !data || !options.length} value={productId}
                        onChange={(event) => selectProduct(event.target.value)}
                        className="block h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                        <option value="">{options.length ? 'Selecciona un producto' : 'No hay productos retornables disponibles'}</option>
                        {options.map((product) => (
                          <option key={product.id} value={product.id}>{product.name}{product.sku ? ` · ${product.sku}` : ''}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="collection-quantity">Canastas recibidas</Label>
                      <Input id="collection-quantity" type="number" min={1} max={2147483647} step={1} required
                        disabled={saving || !data || !selectedProduct} value={quantity}
                        onChange={(event) => setQuantity(event.target.value)} />
                    </div>
                  </div>
                  {data && selectedProduct && (
                    <p className="text-sm text-muted-foreground" aria-live="polite">
                      Saldo actual: {describeCrateBalance(productBalance)}.
                      {validQuantity && ` Después de registrar: ${describeCrateBalance(productBalance - units)}.`}
                    </p>
                  )}
                  {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                  {success && <p role="status" className="text-sm font-medium text-primary">{success}</p>}
                  <Button type="submit" disabled={saving || !data || !selectedProduct || !validQuantity}>
                    {saving ? 'Guardando…' : 'Registrar recolección'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

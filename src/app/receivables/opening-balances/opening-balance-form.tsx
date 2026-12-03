'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function OpeningBalanceForm({ customers, products, openings, today }: {
  customers: Array<{ id: string; name: string; unclassified: number }>;
  products: Array<{ id: string; name: string }>;
  openings: Array<{ customerId: string; productId: string; quantity: number }>;
  today: string;
}) {
  const [entries, setEntries] = useState(customers);
  const [initial, setInitial] = useState(openings);
  const [mode, setMode] = useState<'opening' | 'classify'>('opening');
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(today);
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const attempt = useRef<{ key: string; id: string } | null>(null);

  const selected = entries.find((customer) => customer.id === customerId);
  const searchTerm = search.trim().toLocaleLowerCase('es-CO');
  const matches = entries.filter((customer) =>
    customer.id === customerId || customer.name.toLocaleLowerCase('es-CO').includes(searchTerm)
  );
  const registered = mode === 'opening' && initial.find((entry) => entry.customerId === customerId && entry.productId === productId);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !selected || !productId || registered) return;

    setSaving(true);
    setError('');
    setMessage('');
    try {
      const units = Number(quantity);
      const fields = { mode, customerId, productId, quantity: units, reference, effectiveDate };
      const key = JSON.stringify(fields);
      if (mode === 'classify' && attempt.current?.key !== key) attempt.current = { key, id: crypto.randomUUID() };
      const response = await fetch('/api/crates/opening-balances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, requestId: attempt.current?.id }),
      });
      const data = await response.json() as { message?: string; unclassified?: number };
      if (!response.ok) throw new Error(data.message || 'No se pudo guardar el movimiento.');

      if (mode === 'opening') {
        setInitial((current) => [...current, { customerId, productId, quantity: units }]);
      } else if (typeof data.unclassified === 'number') {
        const unclassified = data.unclassified;
        setEntries((current) => current.map((entry) => entry.id === customerId ? { ...entry, unclassified } : entry));
        setMessage(`Se clasificaron ${units} canastas. Quedan ${unclassified} por identificar.`);
        attempt.current = null;
      }
      setQuantity('');
      setReference('');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'No se pudo guardar el movimiento.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="max-w-2xl">
      <CardContent className="pt-6">
        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="opening-customer-search">Buscar cliente</Label>
            <Input id="opening-customer-search" type="search" value={search}
              onChange={(event) => setSearch(event.target.value)} disabled={saving} />
            <Label htmlFor="opening-customer">Cliente</Label>
            <select id="opening-customer" value={customerId} required disabled={saving}
              className="block h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              onChange={(event) => {
                setCustomerId(event.target.value);
                setQuantity('');
                setReference('');
                setError('');
                setMessage('');
                if (entries.find((entry) => entry.id === event.target.value)?.unclassified) setMode('classify');
              }}>
              <option value="">{matches.length ? 'Selecciona un cliente' : 'Sin clientes para esta búsqueda'}</option>
              {matches.map((entry) => (
                <option value={entry.id} key={entry.id}>
                  {entry.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="opening-mode">Movimiento</Label>
              <select id="opening-mode" value={mode} disabled={saving}
                className="block h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                onChange={(event) => { setMode(event.target.value as 'opening' | 'classify'); setQuantity(''); setError(''); setMessage(''); }}>
                <option value="opening">Cargar saldo inicial</option>
                <option value="classify">Clasificar saldo anterior</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="opening-product">Producto</Label>
              <select id="opening-product" value={productId} required disabled={saving}
                className="block h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                onChange={(event) => { setProductId(event.target.value); setQuantity(''); setError(''); setMessage(''); }}>
                <option value="">{products.length ? 'Selecciona un producto' : 'No hay productos con canastas configuradas'}</option>
                {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
              </select>
            </div>
          </div>
          {(selected?.unclassified ?? 0) > 0 && (
            <p className="text-sm text-muted-foreground">
              Canastas por identificar: {selected?.unclassified}. Usa «Clasificar saldo anterior» para asignarlas sin aumentar la deuda.
            </p>
          )}
          {message && <p role="status" className="text-sm">{message}</p>}
          {registered ? (
            <div className="space-y-3 rounded-md border p-3" role="status">
              <p className="text-sm">Saldo inicial de este producto: {registered.quantity} canastas completas.</p>
              <Button asChild variant="outline" size="sm"><Link href={`/receivables/${customerId}`}>Ver historial</Link></Button>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="opening-quantity">Canastas completas</Label>
                  <Input id="opening-quantity" type="number" min={1} max={mode === 'classify' ? selected?.unclassified : 2147483647} step={1} required
                    value={quantity} onChange={(event) => setQuantity(event.target.value)} disabled={saving} />
                </div>
                {mode === 'opening' && <div className="space-y-2">
                  <Label htmlFor="opening-date">Fecha efectiva</Label>
                  <Input id="opening-date" type="date" max={today} required value={effectiveDate}
                    onChange={(event) => setEffectiveDate(event.target.value)} disabled={saving} />
                </div>}
              </div>
              {mode === 'opening' && <p className="text-sm text-muted-foreground">
                Usa la fecha del conteo inicial, antes o el mismo día del primer movimiento de este producto.
              </p>}
              <div className="space-y-2">
                <Label htmlFor="opening-reference">Referencia del conteo (opcional)</Label>
                <Input id="opening-reference" value={reference} maxLength={200}
                  onChange={(event) => setReference(event.target.value)} disabled={saving} />
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button type="submit" disabled={saving || !selected || !productId || (mode === 'classify' && selected.unclassified === 0)}>
                {saving ? 'Guardando…' : mode === 'opening' ? 'Registrar saldo inicial' : 'Clasificar canastas'}
              </Button>
            </>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

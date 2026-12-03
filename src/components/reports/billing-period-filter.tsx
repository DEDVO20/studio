'use client';

import { useId } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatBillingRange, type BillingRange, type BillingRangeMode } from '@/lib/billing-period';

export function BillingPeriodFilter({ mode, onModeChange, custom, onCustomChange, range, allowAll = false,
  label = 'Período de emisión' }: {
  mode: BillingRangeMode;
  onModeChange: (mode: BillingRangeMode) => void;
  custom: BillingRange;
  onCustomChange: (range: BillingRange) => void;
  range: BillingRange | null;
  allowAll?: boolean;
  label?: string; 
}) {
  const id = useId();

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor={`${id}-period`}>{label}</Label>
          <select
            id={`${id}-period`}
            value={mode}
            onChange={(event) => onModeChange(event.target.value as BillingRangeMode)}
            className="block h-10 max-w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {allowAll && <option value="all">Todas las fechas</option>}
            <option value="current">Período actual</option>
            <option value="previous">Período anterior</option>
            <option value="custom">Rango personalizado</option>
          </select>
        </div>
        {mode === 'custom' && (
          <>
            <div className="space-y-1">
              <Label htmlFor={`${id}-from`}>Desde</Label>
              <Input id={`${id}-from`} type="date" value={custom.from}
                onChange={(event) => onCustomChange({ ...custom, from: event.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${id}-to`}>Hasta</Label>
              <Input id={`${id}-to`} type="date" min={custom.from || undefined} value={custom.to}
                onChange={(event) => onCustomChange({ ...custom, to: event.target.value })} />
            </div>
          </>
        )}
      </div>
      {range && <p className="text-sm text-muted-foreground">{formatBillingRange(range)} · Hora de Colombia</p>}
      {mode === 'custom' && !range && (
        <p className="text-sm text-muted-foreground" role="status">Selecciona las dos fechas en orden.</p>
      )}
    </div>
  );
}

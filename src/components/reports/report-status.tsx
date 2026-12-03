'use client';

import { Button } from '@/components/ui/button';

export function ReportStatus({ loading, error, reload }: { loading: boolean; error?: string; reload: () => void }) {
  if (error) return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-md border p-3">
      <p className="text-sm text-destructive">{error}</p>
      <Button variant="outline" size="sm" onClick={reload}>Reintentar</Button>
    </div>
  );
  return loading ? <p role="status" className="text-sm text-muted-foreground">Cargando informe…</p> : null;
}

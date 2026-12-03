'use client';

import { useEffect, useState } from 'react';

export function useReportData<T>(url: string | null, body?: string) {
  const [retry, setRetry] = useState(0);
  const [snapshot, setSnapshot] = useState<{ key: string; data?: T; error?: string }>();
  const key = url ? JSON.stringify([url, body, retry]) : null;
  const current = snapshot?.key === key ? snapshot : undefined;

  useEffect(() => {
    if (!url || !key) return;
    const controller = new AbortController();
    const options: RequestInit = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body } : {};
    void fetch(url, { ...options, cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          const payload = await response.json().catch(() => null) as { message?: string } | null;
          throw new Error(payload?.message || 'No se pudo cargar el informe.');
        }
        const data = await response.json() as T;
        if (!controller.signal.aborted) setSnapshot({ key, data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setSnapshot({ key, error: error instanceof Error ? error.message : 'No se pudo cargar el informe.' });
        }
      });
    return () => controller.abort();
  }, [body, key, url]);

  return { key, data: current?.data, lastData: snapshot?.data, error: current?.error, loading: key !== null && !current,
    reload: () => setRetry((attempt) => attempt + 1) };
}

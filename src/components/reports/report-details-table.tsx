'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const pageSize = 20;

export function ReportDetailsTable({ title, headers, rows, empty }: {
  title: string;
  headers: string[];
  rows: { id: string; cells: ReactNode[] }[];
  empty: string;
}) {
  const [page, setPage] = useState(0);
  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const current = Math.min(page, lastPage);
  const offset = current * pageSize;
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {rows.length ? (
          <Table>
            <TableHeader><TableRow>{headers.map((header) => <TableHead key={header}>{header}</TableHead>)}</TableRow></TableHeader>
            <TableBody>
              {rows.slice(offset, offset + pageSize).map((row) => (
                <TableRow key={row.id}>
                  {row.cells.map((cell, index) => <TableCell key={headers[index]}>{cell}</TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : <p className="text-sm text-muted-foreground">{empty}</p>}
        {lastPage > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">{offset + 1}–{Math.min(offset + pageSize, rows.length)} de {rows.length}</p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={current === 0} onClick={() => setPage(current - 1)}>Anterior</Button>
              <Button size="sm" variant="outline" disabled={current === lastPage} onClick={() => setPage(current + 1)}>Siguiente</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

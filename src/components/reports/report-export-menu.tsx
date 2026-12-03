'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useToast } from '@/hooks/use-toast';

export function ReportExportMenu({ disabled, csv, pdf }: { disabled: boolean; csv: () => void; pdf: () => Promise<void> }) {
  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);

  async function exportPdf() {
    setExporting(true);
    try {
      await pdf();
    } catch (error) {
      console.error('Error exporting report:', error);
      toast({ variant: 'destructive', title: 'No se pudo generar el PDF.' });
    } finally {
      setExporting(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" disabled={disabled || exporting}>
          <Download className="mr-2 h-4 w-4" />{exporting ? 'Generando PDF…' : 'Exportar'}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={csv}>Exportar a CSV</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void exportPdf()}>Exportar a PDF</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

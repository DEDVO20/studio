type Cell = string | number;
type ReportTable = { headers: string[]; rows: Cell[][] };

export const reportMoney = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

export function downloadReportCsv(filename: string, { headers, rows }: ReportTable) {
  const escape = (value: Cell) => {
    if (typeof value === 'number') return value.toFixed(2).replace(/\.00$/, '');
    const text = /^[\s]*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const csv = [headers, ...rows].map((row) => row.map(escape).join(',')).join('\r\n');
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadReportPdf(options: {
  filename: string;
  title: string;
  caption: string;
  tables: Array<ReportTable & { title: string }>;
}) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape' });
  const width = doc.internal.pageSize.getWidth() - 28;
  doc.setFontSize(17);
  const titleLines: string[] = doc.splitTextToSize(options.title, width);
  doc.text(titleLines, 14, 20);
  doc.setFontSize(10);
  const captionLines: string[] = doc.splitTextToSize(options.caption, width);
  const captionStart = 24 + titleLines.length * 6;
  doc.text(captionLines, 14, captionStart);
  let y = captionStart + captionLines.length * 5 + 5;
  for (const table of options.tables) {
    if (y > doc.internal.pageSize.getHeight() - 30) {
      doc.addPage();
      y = 16;
    }
    doc.setFontSize(11);
    doc.text(table.title, 14, y);
    autoTable(doc, {
      startY: y + 4,
      head: [table.headers],
      body: table.rows,
      styles: { fontSize: 9 },
    });
    const printed = doc as typeof doc & { lastAutoTable?: { finalY: number } };
    y = (printed.lastAutoTable?.finalY ?? y) + 10;
  }
  doc.save(options.filename);
}

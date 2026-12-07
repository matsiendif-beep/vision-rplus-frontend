// ════════════════════════════════════════════════════════════
//  Export des états financiers, un document à la fois :
//  PDF (pour lire, imprimer, joindre à un exposé) ou Excel
//  (pour retravailler les chiffres).
//
//  Chaque page décrit son document (titre, période, tableaux) ;
//  ce module le met en forme. Les bibliothèques sont chargées
//  seulement au moment de l'export.
// ════════════════════════════════════════════════════════════

export type CellValue = string | number | null;

export interface ExportColumn {
  header: string;
  /** amount : montant ; percent : pourcentage (12.3 = 12,3 %) ; text par défaut. */
  kind?: 'text' | 'amount' | 'percent';
  /** Largeur indicative en caractères (Excel) ; le PDF s'en sert comme proportion. */
  width?: number;
}

export type RowStyle = 'normal' | 'section' | 'subtotal' | 'total' | 'detail';

export interface ExportRow {
  cells: CellValue[];
  style?: RowStyle;
}

export interface ExportTable {
  title?: string;
  /** Onglet Excel (les tableaux d'un même onglet sont empilés). */
  sheet?: string;
  columns: ExportColumn[];
  rows: ExportRow[];
}

export interface ExportDocument {
  title: string;
  company: string;
  /** « Exercice 2026 — du 01/01/2026 au 30/09/2026 » */
  period?: string;
  currency?: string;
  tables: ExportTable[];
  /** Lignes de texte sous l'en-tête (équilibre du bilan, résultat…). */
  summary?: string[];
  notes?: string[];
  landscape?: boolean;
}

export type ExportFormat = 'pdf' | 'xlsx';

const NAVY: [number, number, number] = [26, 39, 68];
const ORANGE: [number, number, number] = [224, 123, 42];

const noDecimals = (currency?: string) => currency === 'XAF' || currency === 'XOF';

/** 1 234 567 (espaces simples : les polices standard du PDF n'ont pas l'espace fine). */
export function formatNumber(v: number, decimals: number): string {
  const sign = v < 0 ? '-' : '';
  const [int, dec] = Math.abs(v).toFixed(decimals).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return sign + grouped + (dec ? `,${dec}` : '');
}

function formatCell(v: CellValue, kind: ExportColumn['kind'], currency?: string): string {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'string') return v;
  if (kind === 'percent') return `${formatNumber(Math.round(v * 10) / 10 || 0, 1)} %`;
  if (kind === 'amount') return v === 0 ? '-' : formatNumber(v, noDecimals(currency) ? 0 : 2);
  return String(v);
}

const slug = (s: string) => s
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);

export function exportFileName(doc: ExportDocument, format: ExportFormat): string {
  const today = new Date().toISOString().slice(0, 10);
  return `${slug(doc.company)}_${slug(doc.title)}_${today}.${format}`;
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/** Remplace les caractères absents des polices standard du PDF. */
const pdfText = (s: string) => s
  .replace(/[  ]/g, ' ')
  .replace(/[−–—]/g, '-')
  .replace(/[‘’]/g, "'")
  .replace(/[“”]/g, '"')
  .replace(/…/g, '...')
  .replace(/→/g, '->')
  .replace(/≥/g, '>=').replace(/≤/g, '<=');

// ── PDF ─────────────────────────────────────────────────────
async function toPdf(doc: ExportDocument): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const { autoTable } = await import('jspdf-autotable');

  const pdf = new jsPDF({ orientation: doc.landscape ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const margin = 14;
  const edited = `Édité le ${new Date().toLocaleDateString('fr-FR')} avec Vision R+`;

  // En-tête
  pdf.setFont('helvetica', 'bold').setFontSize(9).setTextColor(...ORANGE);
  pdf.text(pdfText(doc.company), margin, 14);
  pdf.setFontSize(16).setTextColor(...NAVY);
  pdf.text(pdfText(doc.title), margin, 22);
  let y = 22;
  pdf.setFont('helvetica', 'normal').setFontSize(9).setTextColor(90, 100, 120);
  if (doc.period) { y += 6; pdf.text(pdfText(doc.period), margin, y); }
  if (doc.currency) { y += 5; pdf.text(`Montants en ${doc.currency === 'XAF' || doc.currency === 'XOF' ? 'FCFA' : doc.currency}`, margin, y); }
  for (const line of doc.summary ?? []) {
    y += 5;
    pdf.setTextColor(...NAVY).text(pdfText(line), margin, y);
  }
  y += 4;

  for (const table of doc.tables) {
    if (table.title) {
      if (y > pdf.internal.pageSize.getHeight() - 30) { pdf.addPage(); y = 16; }
      y += 6;
      pdf.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...NAVY);
      pdf.text(pdfText(table.title), margin, y);
      y += 2;
    }
    const totalWidth = table.columns.reduce((s, c) => s + (c.width ?? 12), 0);
    const usable = pageW - 2 * margin;
    autoTable(pdf, {
      startY: y + 1,
      margin: { left: margin, right: margin, top: 16, bottom: 14 },
      head: [table.columns.map((c) => pdfText(c.header))],
      body: table.rows.map((r) => r.cells.map((v, i) => pdfText(formatCell(v, table.columns[i]?.kind, doc.currency)))),
      theme: 'plain',
      styles: { font: 'helvetica', fontSize: 8, cellPadding: { top: 1.4, bottom: 1.4, left: 2, right: 2 }, textColor: [30, 41, 59], overflow: 'linebreak' },
      headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold' },
      columnStyles: Object.fromEntries(table.columns.map((c, i) => [i, {
        halign: c.kind === 'amount' || c.kind === 'percent' ? 'right' : 'left',
        cellWidth: ((c.width ?? 12) / totalWidth) * usable,
      }])),
      didParseCell: (data) => {
        if (data.section === 'head') {
          const kind = table.columns[data.column.index]?.kind;
          data.cell.styles.halign = kind === 'amount' || kind === 'percent' ? 'right' : 'left';
          return;
        }
        if (data.section !== 'body') return;
        const style = table.rows[data.row.index]?.style ?? 'normal';
        if (style === 'total') {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [226, 232, 240];
        } else if (style === 'subtotal') {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [241, 245, 249];
        } else if (style === 'section') {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = NAVY;
        } else if (style === 'detail') {
          data.cell.styles.fontSize = 7;
          data.cell.styles.textColor = [100, 116, 139];
        }
      },
      didDrawCell: (data) => {
        if (data.section === 'body') {
          pdf.setDrawColor(235, 238, 243).setLineWidth(0.1);
          pdf.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);
        }
      },
    });
    y = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
  }

  if (doc.notes?.length) {
    pdf.setFont('helvetica', 'normal').setFontSize(8).setTextColor(100, 116, 139);
    for (const note of doc.notes) {
      const lines = pdf.splitTextToSize(pdfText(note), pageW - 2 * margin) as string[];
      if (y + lines.length * 4 > pdf.internal.pageSize.getHeight() - 14) { pdf.addPage(); y = 16; }
      y += 4;
      pdf.text(lines, margin, y);
      y += (lines.length - 1) * 4;
    }
  }

  // Pied de page : société, date d'édition, pagination
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    const h = pdf.internal.pageSize.getHeight();
    pdf.setFont('helvetica', 'normal').setFontSize(7).setTextColor(148, 163, 184);
    pdf.text(pdfText(`${doc.company} - ${doc.title}`), margin, h - 7);
    pdf.text(pdfText(`${edited} - page ${p} / ${pages}`), pageW - margin, h - 7, { align: 'right' });
  }
  return pdf.output('blob');
}

// ── Excel ───────────────────────────────────────────────────
async function toXlsx(doc: ExportDocument): Promise<Blob> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Vision R+';
  wb.created = new Date();
  const amountFmt = noDecimals(doc.currency) ? '#,##0;-#,##0;"-"' : '#,##0.00;-#,##0.00;"-"';

  const sheets = new Map<string, ExportTable[]>();
  for (const t of doc.tables) {
    const name = (t.sheet ?? doc.title).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
    sheets.set(name, [...(sheets.get(name) ?? []), t]);
  }

  for (const [name, tables] of sheets) {
    const ws = wb.addWorksheet(name, {
      pageSetup: { orientation: doc.landscape ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 },
    });
    const widths: number[] = [];
    ws.addRow([doc.company]).font = { bold: true, color: { argb: 'FFE07B2A' } };
    ws.addRow([doc.title]).font = { bold: true, size: 14, color: { argb: 'FF1A2744' } };
    if (doc.period) ws.addRow([doc.period]).font = { color: { argb: 'FF5A6478' } };
    if (doc.currency) ws.addRow([`Montants en ${noDecimals(doc.currency) ? 'FCFA' : doc.currency}`]).font = { color: { argb: 'FF5A6478' } };
    for (const s of doc.summary ?? []) ws.addRow([s]);

    for (const table of tables) {
      ws.addRow([]);
      if (table.title) ws.addRow([table.title]).font = { bold: true, size: 12, color: { argb: 'FF1A2744' } };
      const head = ws.addRow(table.columns.map((c) => c.header));
      head.eachCell((cell, i) => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1A2744' } };
        const kind = table.columns[i - 1]?.kind;
        cell.alignment = { horizontal: kind === 'amount' || kind === 'percent' ? 'right' : 'left', vertical: 'middle', wrapText: true };
      });
      table.columns.forEach((c, i) => { widths[i] = Math.max(widths[i] ?? 0, c.width ?? 12); });

      for (const r of table.rows) {
        const row = ws.addRow(r.cells.map((v, i) => {
          if (typeof v === 'number' && table.columns[i]?.kind === 'percent') return v / 100;
          return v ?? null;
        }));
        row.eachCell({ includeEmpty: true }, (cell, i) => {
          const kind = table.columns[i - 1]?.kind;
          if (kind === 'amount') cell.numFmt = amountFmt;
          if (kind === 'percent') cell.numFmt = '0.0%';
          if (r.style === 'total' || r.style === 'subtotal') {
            cell.font = { bold: true };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: r.style === 'total' ? 'FFE2E8F0' : 'FFF1F5F9' } };
          } else if (r.style === 'section') {
            cell.font = { bold: true, color: { argb: 'FF1A2744' } };
          } else if (r.style === 'detail') {
            cell.font = { size: 9, color: { argb: 'FF64748B' } };
          }
        });
        if (r.style === 'detail') row.outlineLevel = 1;   // détail repliable dans Excel
      }
    }
    for (const n of doc.notes ?? []) { ws.addRow([]); ws.addRow([n]).font = { italic: true, color: { argb: 'FF64748B' } }; }
    widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    ws.properties.outlineProperties = { summaryBelow: false, summaryRight: false };
  }

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** Fichier du document (sans le télécharger). */
export const renderDocument = (doc: ExportDocument, format: ExportFormat): Promise<Blob> =>
  format === 'pdf' ? toPdf(doc) : toXlsx(doc);

export async function exportDocument(doc: ExportDocument, format: ExportFormat): Promise<void> {
  const blob = await renderDocument(doc, format);
  download(blob, exportFileName(doc, format));
}

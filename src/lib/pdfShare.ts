import type { Masjid } from './types';

export type PdfHeaderInfo = Pick<Masjid, 'name' | 'address' | 'phone'>;

const BRAND_RGB: [number, number, number] = [15, 92, 77];
const FOOTER_TEXT = 'Powered by ZUBKAS';

export interface BrandedTablePdf {
  title: string;
  /** Extra line under the title, e.g. the selected date range. */
  meta?: string | null;
  columns: string[];
  rows: (string | number)[][];
  /** Summary row rendered as the table footer (e.g. ["", "", "Total", "12,000"]). */
  footRow?: (string | number)[] | null;
  /** Column indexes that should be right-aligned (amount columns). */
  rightAlignColumns?: number[];
}

export interface ReceiptPdfData {
  receiptNo: string;
  donorName: string;
  fund: string;
  paymentMode: string;
  amount: number;
  amountInWords: string;
  date: string;
  /** Optional reference, e.g. linked family name. */
  notes?: string | null;
}

async function createDoc() {
  const [{ default: JsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  return { doc: new JsPDF(), autoTable };
}

/** Draws the centered "Powered by ZUBKAS" footer on every page. */
function stampFooter(doc: import('jspdf').jsPDF): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(140);
    doc.text(FOOTER_TEXT, pageWidth / 2, pageHeight - 8, { align: 'center' });
  }
}

function drawHeader(doc: import('jspdf').jsPDF, header: PdfHeaderInfo, title: string, meta?: string | null): number {
  doc.setFontSize(16);
  doc.setTextColor(...BRAND_RGB);
  doc.text(header.name || 'Masjid', 14, 16);

  doc.setFontSize(9);
  doc.setTextColor(100);
  let y = 22;
  if (header.address) {
    doc.text(header.address, 14, y);
    y += 5;
  }
  if (header.phone) {
    doc.text(`Phone: ${header.phone}`, 14, y);
    y += 5;
  }

  doc.setFontSize(12);
  doc.setTextColor(30);
  doc.text(title, 14, y + 5);
  if (meta) {
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(meta, 14, y + 10);
    return y + 18;
  }
  return y + 13;
}

/** Itemized branded report PDF (table + total + centered footer). */
export async function buildBrandedPdfBlob(header: PdfHeaderInfo, opts: BrandedTablePdf): Promise<Blob> {
  const { doc, autoTable } = await createDoc();
  const startY = drawHeader(doc, header, opts.title, opts.meta);

  const columnStyles: Record<number, { halign: 'right' }> = {};
  for (const idx of opts.rightAlignColumns ?? []) columnStyles[idx] = { halign: 'right' };

  autoTable(doc, {
    startY,
    head: [opts.columns],
    body: opts.rows,
    foot: opts.footRow ? [opts.footRow] : undefined,
    styles: { fontSize: 8 },
    headStyles: { fillColor: BRAND_RGB },
    footStyles: { fillColor: [234, 240, 238], textColor: [30, 41, 59], fontStyle: 'bold' },
    columnStyles,
  });

  stampFooter(doc);
  return doc.output('blob');
}

/** Single donation receipt PDF (details block + total + centered footer). */
export async function buildReceiptPdfBlob(header: PdfHeaderInfo, r: ReceiptPdfData): Promise<Blob> {
  const { doc, autoTable } = await createDoc();
  const startY = drawHeader(
    doc,
    header,
    `Donation Receipt — ${r.receiptNo}`,
    `Date: ${r.date}`,
  );

  autoTable(doc, {
    startY,
    head: [['Receipt Details', '']],
    body: [
      ['Received from', r.donorName],
      ['Payment mode', r.paymentMode],
      ['Fund', r.fund],
      ...(r.notes ? [['Notes', r.notes]] : []),
      ['Amount (₹)', r.amount.toLocaleString('en-IN')],
    ],
    foot: [['Total Received', `₹ ${r.amount.toLocaleString('en-IN')}`]],
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: BRAND_RGB },
    footStyles: { fillColor: [234, 240, 238], textColor: [30, 41, 59], fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'right' } },
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFontSize(9);
  doc.setTextColor(90);
  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? startY;
  doc.text(r.amountInWords, pageWidth / 2, finalY + 10, { align: 'center' });

  stampFooter(doc);
  return doc.output('blob');
}

export function pdfFileFromBlob(blob: Blob, filename: string): File {
  return new File([blob], filename, { type: 'application/pdf' });
}

/** Triggers a browser download for a PDF blob or file. */
export function downloadPdfFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export type PdfShareResult = 'shared' | 'downloaded' | 'cancelled';

/**
 * Shares a PDF to WhatsApp: native file share when the browser supports it,
 * otherwise downloads the PDF and opens wa.me with the summary text so the
 * user can attach the downloaded file manually.
 */
export async function sharePdfOnWhatsApp(file: File, summaryText: string): Promise<PdfShareResult> {
  // 1. Native PDF file share first (mobile & modern browsers/PWAs).
  if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: file.name,
        text: summaryText,
      });
      return 'shared';
    } catch (err) {
      // User closed the share sheet: do not fall back to wa.me.
      if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
      throw err;
    }
  }

  // 2. Fallback (desktop): download the PDF, then open WhatsApp with the text.
  downloadPdfFile(file, file.name);
  await new Promise((resolve) => setTimeout(resolve, 300));
  window.open(`https://wa.me/?text=${encodeURIComponent(summaryText)}`, '_blank');
  return 'downloaded';
}

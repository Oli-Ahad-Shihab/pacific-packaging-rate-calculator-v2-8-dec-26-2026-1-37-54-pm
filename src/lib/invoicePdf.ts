import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { fmtMoney } from './costEngine';
import { amountToWordsBdt, type InvoiceRecord } from './accountsTypes';

export function buildInvoicePdf(invoice: InvoiceRecord): {
  doc: jsPDF;
  filename: string;
} {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  const primaryBlue: [number, number, number] = [22, 75, 140];
  const mutedSlate: [number, number, number] = [82, 101, 122];
  const borderColor: [number, number, number] = [213, 222, 232];
  const metaFill: [number, number, number] = [234, 241, 248];
  const labelFill: [number, number, number] = [242, 245, 248];

  let y = 20;

  // Brand header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(21);
  doc.setTextColor(...primaryBlue);
  doc.text('PACIFIC PACKAGING', pageWidth / 2, y, { align: 'center' });
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...mutedSlate);
  doc.text('COMMERCIAL INVOICE', pageWidth / 2, y, { align: 'center' });
  y += 4;

  doc.setDrawColor(...primaryBlue);
  doc.setLineWidth(0.5);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  const getLastY = () =>
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y;

  // Invoice meta
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    body: [
      ['Invoice No.', invoice.invoiceNo, 'Invoice Date', invoice.invoiceDate],
      [
        'Status',
        invoice.status.toUpperCase(),
        'Due Date',
        invoice.dueDate || '—',
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [30, 41, 59],
      lineColor: borderColor,
      lineWidth: 0.25,
      cellPadding: 3,
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 28, fillColor: metaFill, fontStyle: 'bold' },
      1: { cellWidth: 61 },
      2: { cellWidth: 28, fillColor: metaFill, fontStyle: 'bold' },
      3: { cellWidth: 61 },
    },
  });
  y = getLastY() + 7;

  const sectionHeading = (title: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...primaryBlue);
    doc.text(title, marginX, y);
    y += 3;
  };

  // Bill To
  sectionHeading('BILL TO');
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    body: [
      [
        'Company Name',
        invoice.customerName || '—',
        'Contact Person',
        invoice.customerCompany || '—',
      ],
      [
        'Phone',
        invoice.customerPhone || '—',
        'Address',
        invoice.customerAddress || '—',
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [30, 41, 59],
      lineColor: borderColor,
      lineWidth: 0.25,
      cellPadding: 3,
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 28, fillColor: labelFill, fontStyle: 'bold' },
      1: { cellWidth: 61 },
      2: { cellWidth: 28, fillColor: labelFill, fontStyle: 'bold' },
      3: { cellWidth: 61 },
    },
  });
  y = getLastY() + 8;

  // Line items
  sectionHeading('INVOICE ITEMS');
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    head: [['#', 'Description', 'Qty', 'Unit Price (BDT)', 'Amount (BDT)']],
    body: invoice.items.map((item, idx) => [
      String(idx + 1),
      item.description,
      item.quantity.toLocaleString('en-US'),
      fmtMoney(item.unitPrice),
      fmtMoney(item.amount),
    ]),
    theme: 'grid',
    headStyles: {
      fillColor: primaryBlue,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      cellPadding: 3.5,
    },
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [30, 41, 59],
      lineColor: borderColor,
      lineWidth: 0.25,
      cellPadding: 3.2,
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 84 },
      2: { cellWidth: 20, halign: 'right' },
      3: { cellWidth: 32, halign: 'right' },
      4: { cellWidth: 32, halign: 'right' },
    },
  });
  y = getLastY() + 6;

  // Summary box aligned right
  const summaryRows: Array<[string, string]> = [
    ['Subtotal', `BDT ${fmtMoney(invoice.subtotal)}`],
  ];
  if (invoice.discount > 0) {
    summaryRows.push(['Discount', `- BDT ${fmtMoney(invoice.discount)}`]);
  }
  if (invoice.vatAmount > 0) {
    summaryRows.push([
      `VAT (${invoice.vatPercent}%)`,
      `BDT ${fmtMoney(invoice.vatAmount)}`,
    ]);
  }
  summaryRows.push(['Grand Total', `BDT ${fmtMoney(invoice.grandTotal)}`]);
  summaryRows.push(['Paid Amount', `BDT ${fmtMoney(invoice.paidAmount)}`]);
  summaryRows.push(['Due Amount', `BDT ${fmtMoney(invoice.dueAmount)}`]);

  autoTable(doc, {
    startY: y,
    margin: { left: pageWidth - marginX - 84, right: marginX },
    tableWidth: 84,
    body: summaryRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.8,
      textColor: [30, 41, 59],
      lineColor: borderColor,
      lineWidth: 0.25,
      cellPadding: 2.8,
    },
    columnStyles: {
      0: { cellWidth: 38, fillColor: labelFill, fontStyle: 'bold' },
      1: { cellWidth: 46, halign: 'right' },
    },
    didParseCell: (data) => {
      const label = String(summaryRows[data.row.index]?.[0] || '');
      if (label === 'Grand Total') {
        data.cell.styles.fillColor = metaFill;
        data.cell.styles.textColor = primaryBlue;
        data.cell.styles.fontStyle = 'bold';
      } else if (label === 'Due Amount' && invoice.dueAmount > 0) {
        data.cell.styles.textColor = [165, 30, 30];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });
  y = getLastY() + 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...mutedSlate);
  const wordsText = `In Words: ${amountToWordsBdt(invoice.grandTotal)}`;
  const wordsWrapped = doc.splitTextToSize(wordsText, contentWidth);
  doc.text(wordsWrapped, marginX, y);
  y += wordsWrapped.length * 4.5 + 6;

  if (invoice.notes && invoice.notes.trim()) {
    sectionHeading('NOTES / PAYMENT TERMS');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    const wrapped = doc.splitTextToSize(invoice.notes.trim(), contentWidth);
    doc.text(wrapped, marginX, y + 2);
    y += wrapped.length * 4.5 + 8;
  }

  y += 10;
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    body: [
      ['Authorized Signature', 'Received By'],
      ['________________________', '________________________'],
      ['Pacific Packaging', 'Customer Name / Signature'],
    ],
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [30, 41, 59],
      halign: 'center',
      cellPadding: 2.5,
    },
    columnStyles: {
      0: { cellWidth: contentWidth / 2 },
      1: { cellWidth: contentWidth / 2 },
    },
  });

  const safeNo = invoice.invoiceNo.replace(/[^a-zA-Z0-9_-]/g, '_') || 'invoice';
  return { doc, filename: `Pacific_Invoice_${safeNo}.pdf` };
}

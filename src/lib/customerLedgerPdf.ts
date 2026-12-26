import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { amountToWordsBdt } from './accountsTypes';
import { fmtMoney } from './costEngine';
import type { CustomerLedger, CustomerLedgerEntryType } from './customerLedgerEngine';

const TYPE_LABEL: Record<CustomerLedgerEntryType, string> = {
  sale: 'SALE',
  sale_payment: 'PAID (SALE)',
  payment: 'PAYMENT',
};

function formatBalance(val: number): string {
  if (val < -0.005) return `- BDT ${fmtMoney(Math.abs(val))} (Adv)`;
  return `BDT ${fmtMoney(Math.abs(val))}`;
}

export function buildCustomerLedgerPdf(ledger: CustomerLedger): {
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

  let y = 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...primaryBlue);
  doc.text('PACIFIC PACKAGING', pageWidth / 2, y, { align: 'center' });
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...mutedSlate);
  doc.text('CUSTOMER LEDGER STATEMENT', pageWidth / 2, y, { align: 'center' });
  y += 4;

  doc.setDrawColor(...primaryBlue);
  doc.setLineWidth(0.5);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  const getLastY = () =>
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y;

  // Customer details
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    body: [
      ['Company Name', ledger.customer.name, 'Statement Period', ledger.rangeLabel],
      [
        'Contact Person',
        ledger.customer.company || '—',
        'Phone',
        ledger.customer.phone || '—',
      ],
      [
        'Email',
        ledger.customer.email || '—',
        'Address',
        ledger.customer.address || '—',
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [30, 41, 59],
      lineColor: borderColor,
      lineWidth: 0.25,
      cellPadding: 2.8,
    },
    columnStyles: {
      0: { cellWidth: 32, fillColor: metaFill, fontStyle: 'bold' },
      1: { cellWidth: 57 },
      2: { cellWidth: 32, fillColor: metaFill, fontStyle: 'bold' },
      3: { cellWidth: 57 },
    },
  });
  y = getLastY() + 6;

  const sectionHeading = (title: string) => {
    if (y > 255) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...primaryBlue);
    doc.text(title, marginX, y);
    y += 3;
  };

  // Summary table
  sectionHeading('LEDGER SUMMARY');
  const closingLabel =
    ledger.closingBalance >= -0.005 ? 'Closing Receivable Due' : 'Advance Balance';
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    body: [
      ['Opening Receivable Balance', formatBalance(ledger.openingBalance)],
      ['Total Sales', `BDT ${fmtMoney(ledger.totalSales)}`],
      ['Paid on Sales', `BDT ${fmtMoney(ledger.totalPaidOnSales)}`],
      ['Direct Payments Received', `BDT ${fmtMoney(ledger.totalDirectPayments)}`],
      ['Total Received', `BDT ${fmtMoney(ledger.totalReceived)}`],
      [closingLabel, formatBalance(ledger.closingBalance)],
    ],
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
      0: { cellWidth: contentWidth * 0.6, fillColor: labelFill, fontStyle: 'bold' },
      1: { cellWidth: contentWidth * 0.4, halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.row.index === 5) {
        data.cell.styles.fillColor = metaFill;
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor =
          ledger.closingBalance > 0.01 ? [165, 30, 30] : [23, 114, 51];
      }
    },
  });
  y = getLastY() + 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...mutedSlate);
  const words = doc.splitTextToSize(
    `In Words (${closingLabel}): ${amountToWordsBdt(Math.abs(ledger.closingBalance))}`,
    contentWidth
  );
  doc.text(words, marginX, y + 2);
  y += words.length * 4.5 + 5;

  // Transactions table
  sectionHeading('TRANSACTION LEDGER');
  const bodyRows: Array<Array<string>> = [
    [
      ledger.startDate || '—',
      'OPENING',
      'Opening Balance Brought Forward',
      '—',
      '—',
      '—',
      fmtMoney(ledger.openingBalance),
    ],
  ];

  for (const row of ledger.rows) {
    const descParts = [row.reference ? `${row.reference}` : '', row.description || '']
      .filter(Boolean)
      .join(': ');
    bodyRows.push([
      row.date,
      TYPE_LABEL[row.entryType],
      descParts || '—',
      row.method,
      row.saleAmount > 0 ? fmtMoney(row.saleAmount) : '—',
      row.receivedAmount > 0 ? fmtMoney(row.receivedAmount) : '—',
      row.runningBalance < -0.005
        ? `- ${fmtMoney(Math.abs(row.runningBalance))}`
        : fmtMoney(Math.abs(row.runningBalance)),
    ]);
  }

  bodyRows.push([
    ledger.endDate || '—',
    'CLOSING',
    'Closing Balance / Total',
    '—',
    fmtMoney(ledger.totalSales),
    fmtMoney(ledger.totalReceived),
    ledger.closingBalance < -0.005
      ? `- ${fmtMoney(Math.abs(ledger.closingBalance))}`
      : fmtMoney(Math.abs(ledger.closingBalance)),
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    head: [
      [
        'Date',
        'Type',
        'Ref / Description',
        'Method',
        'Sale (BDT)',
        'Received (BDT)',
        'Balance (BDT)',
      ],
    ],
    body: bodyRows,
    theme: 'grid',
    headStyles: {
      fillColor: primaryBlue,
      textColor: [255, 255, 255],
      fontSize: 7.7,
    },
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      textColor: [30, 41, 59],
      lineColor: borderColor,
      lineWidth: 0.25,
      cellPadding: 2.3,
    },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 19 },
      3: { cellWidth: 15 },
      4: { halign: 'right', cellWidth: 21 },
      5: { halign: 'right', cellWidth: 23 },
      6: { halign: 'right', cellWidth: 23 },
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const lastIdx = bodyRows.length - 1;
        if (data.row.index === 0 || data.row.index === lastIdx) {
          data.cell.styles.fillColor = labelFill;
          data.cell.styles.fontStyle = 'bold';
        }
        if (data.row.index === lastIdx && data.column.index === 6) {
          data.cell.styles.textColor =
            ledger.closingBalance > 0.01 ? [165, 30, 30] : [23, 114, 51];
        }
      }
    },
  });

  y = getLastY() + 18;
  if (y > 270) {
    doc.addPage();
    y = 28;
  }

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(marginX, y, marginX + 55, y);
  doc.line(pageWidth - marginX - 55, y, pageWidth - marginX, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('Prepared By', marginX + 27.5, y + 4.5, { align: 'center' });
  doc.text('Customer / Authorized Signature', pageWidth - marginX - 27.5, y + 4.5, {
    align: 'center',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...mutedSlate);
  doc.text('Pacific Packaging Accounts', marginX + 27.5, y + 8.5, { align: 'center' });
  doc.text(ledger.customer.name, pageWidth - marginX - 27.5, y + 8.5, { align: 'center' });

  const safeName = ledger.customer.name
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return {
    doc,
    filename: `Pacific_Customer_Ledger_${safeName || 'Customer'}.pdf`,
  };
}

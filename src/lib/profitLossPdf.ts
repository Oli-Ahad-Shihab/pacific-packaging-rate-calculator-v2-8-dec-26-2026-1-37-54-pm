import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { fmtMoney } from './costEngine';
import { amountToWordsBdt } from './accountsTypes';
import type { ProfitLossReport } from './profitLossEngine';

const PERIOD_LABEL: Record<ProfitLossReport['mode'], string> = {
  daily: 'Daily Report',
  weekly: 'Weekly Report',
  monthly: 'Monthly Report',
  yearly: 'Yearly Report',
  custom: 'Custom Date Range',
};

export function buildProfitLossPdf(report: ProfitLossReport): {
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
  doc.text('PROFIT & LOSS STATEMENT', pageWidth / 2, y, { align: 'center' });
  y += 4;

  doc.setDrawColor(...primaryBlue);
  doc.setLineWidth(0.5);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  const getLastY = () =>
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y;

  // Report meta
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    body: [
      ['Report Type', PERIOD_LABEL[report.mode], 'Date Range', report.range.label],
      [
        'Sales Orders',
        String(report.salesCount),
        'Purchase Bills',
        String(report.purchaseBillsCount),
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
    },
    columnStyles: {
      0: { cellWidth: 30, fillColor: metaFill, fontStyle: 'bold' },
      1: { cellWidth: 59 },
      2: { cellWidth: 30, fillColor: metaFill, fontStyle: 'bold' },
      3: { cellWidth: 59 },
    },
  });
  y = getLastY() + 7;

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

  // Summary P&L Table
  sectionHeading('PROFIT / LOSS SUMMARY');
  const netLabel = report.netProfit >= 0 ? 'Net Profit' : 'Net Loss';
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    body: [
      ['Total Sales (Revenue)', `BDT ${fmtMoney(report.totalSales)}`],
      ['Total Purchases (Bills)', `BDT ${fmtMoney(report.totalPurchases)}`],
      [
        netLabel,
        `${report.netProfit < 0 ? '- ' : ''}BDT ${fmtMoney(Math.abs(report.netProfit))}`,
      ],
      [
        'Profit Margin',
        report.marginPct !== null ? `${report.marginPct.toFixed(2)}%` : '—',
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      textColor: [30, 41, 59],
      lineColor: borderColor,
      lineWidth: 0.25,
      cellPadding: 3.2,
    },
    columnStyles: {
      0: { cellWidth: contentWidth * 0.6, fillColor: labelFill, fontStyle: 'bold' },
      1: { cellWidth: contentWidth * 0.4, halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.row.index === 2) {
        data.cell.styles.fillColor = metaFill;
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor =
          report.netProfit >= 0 ? [23, 114, 51] : [165, 30, 30];
      }
    },
  });
  y = getLastY() + 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...mutedSlate);
  const words = doc.splitTextToSize(
    `In Words (${netLabel}): ${amountToWordsBdt(Math.abs(report.netProfit))}`,
    contentWidth
  );
  doc.text(words, marginX, y + 2);
  y += words.length * 4.5 + 5;

  // Cash flow summary
  sectionHeading('CASH FLOW SUMMARY');
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    body: [
      ['Collected on Sales', `BDT ${fmtMoney(report.cashCollectedOnSales)}`],
      ['Direct Customer Payments', `BDT ${fmtMoney(report.directCustomerPayments)}`],
      ['Total Cash Received', `BDT ${fmtMoney(report.totalCashIn)}`],
      ['Paid to Suppliers', `BDT ${fmtMoney(report.totalCashOut)}`],
      [
        'Net Cash Flow',
        `${report.netCashFlow < 0 ? '- ' : ''}BDT ${fmtMoney(Math.abs(report.netCashFlow))}`,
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
      0: { cellWidth: contentWidth * 0.6, fillColor: labelFill, fontStyle: 'bold' },
      1: { cellWidth: contentWidth * 0.4, halign: 'right' },
    },
    didParseCell: (data) => {
      if (data.row.index === 4) {
        data.cell.styles.fillColor = metaFill;
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor =
          report.netCashFlow >= 0 ? [23, 114, 51] : [165, 30, 30];
      }
    },
  });
  y = getLastY() + 7;

  // Breakdown buckets
  if (report.buckets.length > 0 && report.mode !== 'daily') {
    sectionHeading(
      report.bucketUnit === 'month' ? 'MONTHLY BREAKDOWN' : 'DAILY BREAKDOWN'
    );
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      tableWidth: contentWidth,
      head: [['Period', 'Sales (BDT)', 'Purchases (BDT)', 'Profit / Loss (BDT)', 'Margin']],
      body: report.buckets.map((b) => [
        b.label,
        fmtMoney(b.sales),
        fmtMoney(b.purchases),
        `${b.profit < 0 ? '- ' : ''}${fmtMoney(Math.abs(b.profit))}`,
        b.marginPct !== null ? `${b.marginPct.toFixed(1)}%` : '—',
      ]),
      theme: 'grid',
      headStyles: {
        fillColor: primaryBlue,
        textColor: [255, 255, 255],
        fontSize: 8.2,
      },
      styles: {
        font: 'helvetica',
        fontSize: 8,
        textColor: [30, 41, 59],
        lineColor: borderColor,
        lineWidth: 0.25,
        cellPadding: 2.6,
      },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
      },
    });
    y = getLastY() + 7;
  }

  // Sales entries
  if (report.salesInPeriod.length > 0) {
    sectionHeading('SALES IN PERIOD');
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      tableWidth: contentWidth,
      head: [['Date', 'Company / Customer', 'Item', 'Total (BDT)', 'Paid (BDT)']],
      body: report.salesInPeriod.map((s) => [
        s.date,
        s.customerName,
        s.itemSummary,
        fmtMoney(s.totalAmount),
        fmtMoney(s.paidAmount),
      ]),
      theme: 'grid',
      headStyles: {
        fillColor: primaryBlue,
        textColor: [255, 255, 255],
        fontSize: 8,
      },
      styles: {
        font: 'helvetica',
        fontSize: 7.8,
        textColor: [30, 41, 59],
        lineColor: borderColor,
        lineWidth: 0.25,
        cellPadding: 2.4,
      },
      columnStyles: {
        0: { cellWidth: 22 },
        3: { halign: 'right', cellWidth: 26 },
        4: { halign: 'right', cellWidth: 24 },
      },
    });
    y = getLastY() + 7;
  }

  // Purchase bills
  if (report.purchasesInPeriod.length > 0) {
    sectionHeading('PURCHASE BILLS IN PERIOD');
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      tableWidth: contentWidth,
      head: [['Date', 'Supplier', 'Bill / Description', 'Amount (BDT)']],
      body: report.purchasesInPeriod.map((t) => [
        t.date,
        t.partyName,
        [t.billNo, t.description].filter(Boolean).join(': ') || '—',
        fmtMoney(t.amount),
      ]),
      theme: 'grid',
      headStyles: {
        fillColor: primaryBlue,
        textColor: [255, 255, 255],
        fontSize: 8,
      },
      styles: {
        font: 'helvetica',
        fontSize: 7.8,
        textColor: [30, 41, 59],
        lineColor: borderColor,
        lineWidth: 0.25,
        cellPadding: 2.4,
      },
      columnStyles: {
        0: { cellWidth: 22 },
        3: { halign: 'right', cellWidth: 28 },
      },
    });
  }

  const safeStart = report.range.startDate.replace(/[^0-9-]/g, '');
  const safeEnd = report.range.endDate.replace(/[^0-9-]/g, '');
  const suffix = safeStart === safeEnd ? safeStart : `${safeStart}_to_${safeEnd}`;
  return { doc, filename: `Pacific_Profit_Loss_${report.mode}_${suffix}.pdf` };
}

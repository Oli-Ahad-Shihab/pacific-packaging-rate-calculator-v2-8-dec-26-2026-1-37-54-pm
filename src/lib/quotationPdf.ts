import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { CalculationResult } from './costEngine';
import { fmtMoney } from './costEngine';

export interface QuotationPdfParams {
  result: CalculationResult;
  customerName: string;
  companyName: string;
  address: string;
  phone: string;
  quotationNo: string;
  quotationDate: string;
  validity: string;
  notes: string;
  cartonDescription: string;
  customCartonRate?: number;
}

function formatTodayDdMmYyyy(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function buildQuotationPdf(params: QuotationPdfParams): {
  doc: jsPDF;
  base64: string;
  filename: string;
} {
  const {
    result,
    customerName,
    companyName,
    address,
    phone,
    quotationNo,
    quotationDate,
    validity,
    notes,
    cartonDescription,
    customCartonRate,
  } = params;

  const hasCustomRate =
    typeof customCartonRate === 'number' &&
    Number.isFinite(customCartonRate) &&
    customCartonRate >= 0;
  const effectiveUnitRate = hasCustomRate
    ? customCartonRate
    : result.total_cost_per_sheet;
  const effectiveTotalCost = hasCustomRate
    ? effectiveUnitRate * result.quantity
    : result.total_job_cost;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2; // 178mm
  const primaryBlue: [number, number, number] = [22, 75, 140]; // #164B8C
  const mutedSlate: [number, number, number] = [82, 101, 122]; // #52657A
  const borderColor: [number, number, number] = [213, 222, 232]; // #D5DEE8
  const metaFill: [number, number, number] = [234, 241, 248]; // #EAF1F8
  const labelFill: [number, number, number] = [242, 245, 248]; // #F2F5F8

  let y = 20;

  // Brand header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(21);
  doc.setTextColor(...primaryBlue);
  doc.text('PACIFIC PACKAGING', pageWidth / 2, y, { align: 'center' });
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...mutedSlate);
  doc.text('CORRUGATED BOX & CARTON QUOTATION', pageWidth / 2, y, { align: 'center' });
  y += 4;

  // Horizontal rule
  doc.setDrawColor(...primaryBlue);
  doc.setLineWidth(0.5);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  const getLastY = () =>
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y;

  // Meta table
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    body: [
      [
        'Quotation No.',
        quotationNo || '—',
        'Date',
        quotationDate || formatTodayDdMmYyyy(),
      ],
      ['Validity', validity || '7 days', 'Prepared by', 'Pacific Packaging'],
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
      2: { cellWidth: 24, fillColor: metaFill, fontStyle: 'bold' },
      3: { cellWidth: 65 },
    },
  });
  y = getLastY() + 8;

  const sectionHeading = (title: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...primaryBlue);
    doc.text(title, marginX, y);
    y += 3;
  };

  // Customer Details
  sectionHeading('CUSTOMER DETAILS');
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    body: [
      ['Customer', customerName || '—', 'Company', companyName || '—'],
      ['Phone', phone || '—', 'Address', address || '—'],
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
      2: { cellWidth: 24, fillColor: labelFill, fontStyle: 'bold' },
      3: { cellWidth: 65 },
    },
  });
  y = getLastY() + 8;

  // Product / Board Specification
  sectionHeading('PRODUCT / BOARD SPECIFICATION');
  const finalSizeText = `${fmtMoney(result.board_length_display)} x ${fmtMoney(
    result.board_width_display
  )} ${result.unit.toLowerCase()} (${Math.round(
    result.sheet_length_mm
  )} x ${Math.round(result.sheet_width_mm)} mm)`;
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    body: [
      [
        'Carton Type',
        result.carton_type_label || 'Master Carton',
        'Board Type',
        `${result.ply} Ply`,
      ],
      [
        'Cartons Across',
        `${result.cartons_across}`,
        'Order Quantity',
        `${result.quantity.toLocaleString('en-US')} Cartons`,
      ],
      ['Final Board Size', finalSizeText, 'Unit', result.unit],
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
      0: { cellWidth: 30, fillColor: labelFill, fontStyle: 'bold' },
      1: { cellWidth: 59 },
      2: { cellWidth: 29, fillColor: labelFill, fontStyle: 'bold' },
      3: { cellWidth: 60 },
    },
  });
  y = getLastY() + 8;

  // Carton Description & Rate
  sectionHeading('CARTON DESCRIPTION & RATE');
  const description =
    cartonDescription || `${result.ply} Ply ${result.carton_type_label || 'Corrugated Carton'}`;
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    head: [['Carton Description', 'Rate (BDT / Carton)']],
    body: [[description, fmtMoney(effectiveUnitRate)]],
    theme: 'grid',
    headStyles: {
      fillColor: primaryBlue,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
      cellPadding: 4,
    },
    styles: {
      font: 'helvetica',
      fontSize: 9,
      textColor: [30, 41, 59],
      lineColor: borderColor,
      lineWidth: 0.25,
      cellPadding: 4,
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 120 },
      1: { cellWidth: 58, halign: 'right' },
    },
  });
  y = getLastY() + 9;

  // Quotation Total
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...primaryBlue);
  doc.text(
    `Quotation Total: BDT ${fmtMoney(effectiveTotalCost)}`,
    pageWidth - marginX,
    y,
    { align: 'right' }
  );
  y += 10;

  // Notes / Terms
  if (notes && notes.trim()) {
    sectionHeading('NOTES / TERMS');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    const wrapped = doc.splitTextToSize(notes.trim(), contentWidth);
    doc.text(wrapped, marginX, y + 2);
    y += wrapped.length * 4.5 + 8;
  }

  // Thank you
  y += 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...mutedSlate);
  doc.text('Thank you for your business.', pageWidth / 2, y, { align: 'center' });
  y += 18;

  // Signature block
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    body: [
      ['Prepared By', 'Customer Acceptance'],
      ['________________________', '________________________'],
      ['Pacific Packaging', 'Name / Signature / Date'],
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

  const dataUri = doc.output('datauristring');
  const base64 = dataUri.split(',')[1] || '';
  const safeQuoteNo = (quotationNo || 'quotation').replace(/[^a-zA-Z0-9_-]/g, '_') || 'quotation';
  const filename = `Pacific_Quotation_${safeQuoteNo}.pdf`;

  return { doc, base64, filename };
}

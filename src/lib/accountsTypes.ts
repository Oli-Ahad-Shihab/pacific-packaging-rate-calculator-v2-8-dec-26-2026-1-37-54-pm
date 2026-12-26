export type PaymentMethodAll = 'Cash' | 'Bank' | 'bKash' | 'Nagad' | 'Cheque' | 'Credit';
export type PaymentMethodDirect = 'Cash' | 'Bank' | 'bKash' | 'Nagad' | 'Cheque';
export type PaymentStatus = 'paid' | 'partial' | 'unpaid';
export type PurchaseTxnType = 'purchase' | 'payment';

export const PAYMENT_METHODS_ALL: PaymentMethodAll[] = [
  'Cash',
  'Bank',
  'bKash',
  'Nagad',
  'Cheque',
  'Credit',
];

export const PAYMENT_METHODS_DIRECT: PaymentMethodDirect[] = [
  'Cash',
  'Bank',
  'bKash',
  'Nagad',
  'Cheque',
];

export const MATERIAL_TYPES: string[] = [
  'Paper Roll / Kraft',
  'Liner / Fluting Paper',
  'Silicate / Glue',
  'Printing Ink',
  'Plate / Die',
  'Lamination Film',
  'Transport / Logistics',
  'Other',
];

export const LIMITS = {
  NAME: 120,
  COMPANY: 120,
  PHONE: 40,
  EMAIL: 120,
  ADDRESS: 300,
  MATERIAL_TYPE: 80,
  NOTES: 500,
  INVOICE_NOTES: 600,
  BILL_NO: 60,
  ITEM_SUMMARY: 240,
  ITEM_DESC: 200,
  CARTON_TYPE: 60,
  DESCRIPTION: 300,
  REFERENCE: 120,
  MAX_ITEMS: 30,
  MAX_MONEY: 1_000_000_000,
};

export interface AccountCustomer {
  id: string;
  ownerId: string;
  name: string;
  company: string;
  phone: string;
  email: string;
  address: string;
  openingBalance: number;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PurchaseParty {
  id: string;
  ownerId: string;
  name: string;
  company: string;
  contactPerson?: string;
  phone: string;
  email: string;
  address: string;
  materialType: string;
  openingBalance: number;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PurchaseTransaction {
  id: string;
  ownerId: string;
  partyId: string;
  partyName: string;
  txnType: PurchaseTxnType;
  billNo: string;
  date: string;
  description: string;
  amount: number;
  paymentMethod: PaymentMethodAll;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SaleRecord {
  id: string;
  ownerId: string;
  customerId: string;
  customerName: string;
  invoiceNo: string;
  date: string;
  itemSummary: string;
  cartonType: string;
  quantity: number;
  unitRate: number;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentMethod: PaymentMethodAll;
  status: PaymentStatus;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerPayment {
  id: string;
  ownerId: string;
  customerId: string;
  customerName: string;
  date: string;
  amount: number;
  paymentMethod: PaymentMethodDirect;
  reference: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InvoiceItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface InvoiceRecord {
  id: string;
  ownerId: string;
  invoiceNo: string;
  invoiceDate: string;
  dueDate: string;
  customerId: string;
  customerName: string;
  customerCompany: string;
  customerPhone: string;
  customerAddress: string;
  items: InvoiceItem[];
  subtotal: number;
  discount: number;
  vatPercent: number;
  vatAmount: number;
  grandTotal: number;
  paidAmount: number;
  dueAmount: number;
  status: PaymentStatus;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function round2(val: number): number {
  return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
}

export function clampMoney(val: number, allowZero = true): number {
  const num = Number.isFinite(val) ? val : 0;
  const min = allowZero ? 0 : 0.01;
  return round2(Math.min(LIMITS.MAX_MONEY, Math.max(min, num)));
}

export function sanitizeText(val: string, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function isValidEmailOrEmpty(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  return trimmed.length <= LIMITS.EMAIL && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmed);
}

export function computePaymentState(
  totalAmount: number,
  rawPaidAmount: number
): { total: number; paid: number; due: number; status: PaymentStatus } {
  const total = clampMoney(totalAmount, true);
  const paid = Math.min(total, clampMoney(rawPaidAmount, true));
  const due = round2(Math.max(0, total - paid));
  let status: PaymentStatus = 'partial';
  if (due <= 0.01) {
    status = 'paid';
  } else if (paid <= 0.01) {
    status = 'unpaid';
  }
  return { total, paid, due, status };
}

export function generateDocNo(prefix: string): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const rand = String(Math.floor(100 + Math.random() * 900));
  return `${prefix}-${y}${m}${day}-${rand}`;
}

export function saleToInvoice(
  sale: SaleRecord,
  customer?: AccountCustomer | null
): InvoiceRecord {
  const fallbackNo = `SALE-${sale.date.replace(/-/g, '')}-${sale.id
    .slice(0, 4)
    .toUpperCase()}`;
  const description = sale.cartonType
    ? `${sale.cartonType} - ${sale.itemSummary}`
    : sale.itemSummary;
  const noteParts: string[] = [];
  if (sale.notes && sale.notes.trim()) noteParts.push(sale.notes.trim());
  if (sale.paymentMethod) noteParts.push(`Payment Method: ${sale.paymentMethod}`);

  return {
    id: sale.id,
    ownerId: sale.ownerId,
    invoiceNo: sale.invoiceNo?.trim() || fallbackNo,
    invoiceDate: sale.date,
    dueDate: '',
    customerId: sale.customerId,
    customerName: customer?.name || sale.customerName,
    customerCompany: customer?.company || '',
    customerPhone: customer?.phone || '',
    customerAddress: customer?.address || '',
    items: [
      {
        description,
        quantity: sale.quantity,
        unitPrice: sale.unitRate,
        amount: sale.totalAmount,
      },
    ],
    subtotal: sale.totalAmount,
    discount: 0,
    vatPercent: 0,
    vatAmount: 0,
    grandTotal: sale.totalAmount,
    paidAmount: sale.paidAmount,
    dueAmount: sale.dueAmount,
    status: sale.status,
    notes: noteParts.join('\n'),
  };
}

export function getSaleInvoiceNo(sale: SaleRecord): string {
  const trimmed = (sale.invoiceNo || '').trim();
  if (trimmed) return trimmed;
  return `SALE-${sale.date.replace(/-/g, '')}-${sale.id.slice(0, 4).toUpperCase()}`;
}

export function findMatchingInvoice(
  sale: SaleRecord,
  invoices: InvoiceRecord[]
): InvoiceRecord | undefined {
  const targetNo = getSaleInvoiceNo(sale).toLowerCase();
  return invoices.find(
    (inv) =>
      inv.customerId === sale.customerId &&
      inv.invoiceNo.trim().toLowerCase() === targetNo
  );
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function underThousand(n: number): string {
  const parts: string[] = [];
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} Hundred`);
    n %= 100;
  }
  if (n >= 20) {
    parts.push(
      TENS[Math.floor(n / 10)] + (n % 10 > 0 ? ` ${ONES[n % 10]}` : '')
    );
  } else if (n > 0) {
    parts.push(ONES[n]);
  }
  return parts.join(' ');
}

export function amountToWordsBdt(amount: number): string {
  const safe = Math.max(0, Math.min(999999999.99, round2(amount)));
  const taka = Math.floor(safe);
  const paisa = Math.round((safe - taka) * 100);

  if (taka === 0 && paisa === 0) return 'Zero Taka Only';

  const parts: string[] = [];
  let rem = taka;
  const crore = Math.floor(rem / 10000000);
  if (crore > 0) {
    parts.push(`${underThousand(crore)} Crore`);
    rem %= 10000000;
  }
  const lakh = Math.floor(rem / 100000);
  if (lakh > 0) {
    parts.push(`${underThousand(lakh)} Lakh`);
    rem %= 100000;
  }
  const thousand = Math.floor(rem / 1000);
  if (thousand > 0) {
    parts.push(`${underThousand(thousand)} Thousand`);
    rem %= 1000;
  }
  if (rem > 0) {
    parts.push(underThousand(rem));
  }

  let out = taka > 0 ? `${parts.join(' ')} Taka` : '';
  if (paisa > 0) {
    out += `${out ? ' and ' : ''}${underThousand(paisa)} Paisa`;
  }
  return `${out} Only`;
}


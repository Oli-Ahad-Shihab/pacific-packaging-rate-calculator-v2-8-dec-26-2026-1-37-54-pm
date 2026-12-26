import {
  type AccountCustomer,
  type CustomerPayment,
  type InvoiceRecord,
  round2,
  type SaleRecord,
} from './accountsTypes';

export type CustomerLedgerEntryType = 'sale' | 'sale_payment' | 'payment';

export interface CustomerLedgerRow {
  id: string;
  date: string;
  entryType: CustomerLedgerEntryType;
  reference: string;
  description: string;
  method: string;
  saleAmount: number;
  receivedAmount: number;
  runningBalance: number;
  deletablePaymentId?: string;
}

export interface CustomerLedger {
  customer: AccountCustomer;
  startDate: string;
  endDate: string;
  rangeLabel: string;
  baseOpeningBalance: number;
  openingBalance: number;
  totalSales: number;
  totalPaidOnSales: number;
  totalDirectPayments: number;
  totalReceived: number;
  totalInvoiced: number;
  closingBalance: number;
  rows: CustomerLedgerRow[];
}

const TYPE_SORT_ORDER: Record<CustomerLedgerEntryType, number> = {
  sale: 0,
  sale_payment: 1,
  payment: 2,
};

interface RawEntry {
  id: string;
  date: string;
  entryType: CustomerLedgerEntryType;
  reference: string;
  description: string;
  method: string;
  saleAmount: number;
  receivedAmount: number;
  deletablePaymentId?: string;
}

export function buildCustomerLedger(
  customer: AccountCustomer,
  allSales: SaleRecord[],
  allPayments: CustomerPayment[],
  allInvoices: InvoiceRecord[],
  startDate = '',
  endDate = ''
): CustomerLedger {
  const safeStart = startDate.trim();
  const safeEnd = endDate.trim();

  const rawEntries: RawEntry[] = [];

  for (const s of allSales) {
    if (s.customerId !== customer.id) continue;
    const qtyLabel = `${s.quantity.toLocaleString('en-US')} × ৳${round2(s.unitRate).toFixed(2)}`;
    const descParts = [s.itemSummary, s.cartonType ? `${s.cartonType} (${qtyLabel})` : qtyLabel]
      .filter(Boolean)
      .join(' · ');

    rawEntries.push({
      id: `sale-${s.id}`,
      date: s.date,
      entryType: 'sale',
      reference: s.invoiceNo || '',
      description: descParts || 'Sale order',
      method: s.paymentMethod || '—',
      saleAmount: round2(s.totalAmount),
      receivedAmount: 0,
    });

    if (s.paidAmount > 0.005) {
      rawEntries.push({
        id: `salepay-${s.id}`,
        date: s.date,
        entryType: 'sale_payment',
        reference: s.invoiceNo || '',
        description: `Payment received on sale${s.itemSummary ? ` (${s.itemSummary})` : ''}`,
        method: s.paymentMethod || '—',
        saleAmount: 0,
        receivedAmount: round2(s.paidAmount),
      });
    }
  }

  for (const p of allPayments) {
    if (p.customerId !== customer.id) continue;
    rawEntries.push({
      id: `pay-${p.id}`,
      date: p.date,
      entryType: 'payment',
      reference: p.reference || '',
      description: p.notes?.trim() || 'Direct payment received',
      method: p.paymentMethod || '—',
      saleAmount: 0,
      receivedAmount: round2(p.amount),
      deletablePaymentId: p.id,
    });
  }

  rawEntries.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const oa = TYPE_SORT_ORDER[a.entryType];
    const ob = TYPE_SORT_ORDER[b.entryType];
    if (oa !== ob) return oa - ob;
    return a.reference.localeCompare(b.reference);
  });

  const baseOpeningBalance = round2(customer.openingBalance || 0);
  let openingBalance = baseOpeningBalance;
  const inRange: RawEntry[] = [];

  for (const entry of rawEntries) {
    if (safeStart && entry.date < safeStart) {
      openingBalance = round2(openingBalance + entry.saleAmount - entry.receivedAmount);
      continue;
    }
    if (safeEnd && entry.date > safeEnd) {
      continue;
    }
    inRange.push(entry);
  }

  let running = openingBalance;
  let totalSales = 0;
  let totalPaidOnSales = 0;
  let totalDirectPayments = 0;

  const rows: CustomerLedgerRow[] = inRange.map((entry) => {
    totalSales = round2(totalSales + entry.saleAmount);
    if (entry.entryType === 'sale_payment') {
      totalPaidOnSales = round2(totalPaidOnSales + entry.receivedAmount);
    } else if (entry.entryType === 'payment') {
      totalDirectPayments = round2(totalDirectPayments + entry.receivedAmount);
    }
    running = round2(running + entry.saleAmount - entry.receivedAmount);
    return {
      ...entry,
      runningBalance: running,
    };
  });

  const totalReceived = round2(totalPaidOnSales + totalDirectPayments);
  const totalInvoiced = round2(
    allInvoices
      .filter((inv) => inv.customerId === customer.id)
      .reduce((sum, inv) => sum + (inv.grandTotal || 0), 0)
  );

  let rangeLabel = 'All Dates';
  if (safeStart && safeEnd) {
    rangeLabel = safeStart === safeEnd ? safeStart : `${safeStart} to ${safeEnd}`;
  } else if (safeStart) {
    rangeLabel = `From ${safeStart}`;
  } else if (safeEnd) {
    rangeLabel = `Up to ${safeEnd}`;
  }

  return {
    customer,
    startDate: safeStart,
    endDate: safeEnd,
    rangeLabel,
    baseOpeningBalance,
    openingBalance,
    totalSales,
    totalPaidOnSales,
    totalDirectPayments,
    totalReceived,
    totalInvoiced,
    closingBalance: running,
    rows,
  };
}

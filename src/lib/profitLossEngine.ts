import {
  type CustomerPayment,
  type PurchaseTransaction,
  round2,
  type SaleRecord,
  todayIsoDate,
} from './accountsTypes';

export type ReportPeriodMode = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

export interface DateRange {
  startDate: string;
  endDate: string;
  label: string;
}

export interface ProfitLossBucket {
  key: string;
  label: string;
  sales: number;
  purchases: number;
  profit: number;
  marginPct: number | null;
  cashIn: number;
  cashOut: number;
}

export interface ProfitLossReport {
  range: DateRange;
  mode: ReportPeriodMode;
  totalSales: number;
  totalPurchases: number;
  netProfit: number;
  marginPct: number | null;
  salesCount: number;
  purchaseBillsCount: number;
  cashCollectedOnSales: number;
  directCustomerPayments: number;
  totalCashIn: number;
  totalCashOut: number;
  netCashFlow: number;
  totalReceivableInPeriod: number;
  buckets: ProfitLossBucket[];
  bucketUnit: 'day' | 'month';
  salesInPeriod: SaleRecord[];
  purchasesInPeriod: PurchaseTransaction[];
  supplierPaymentsInPeriod: PurchaseTransaction[];
  customerPaymentsInPeriod: CustomerPayment[];
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTH_FULL_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const DAY_SHORT_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function parseLocalIso(iso: string): Date {
  const parts = (iso || todayIsoDate()).split('-').map(Number);
  const y = parts[0] || new Date().getFullYear();
  const m = (parts[1] || 1) - 1;
  const d = parts[2] || 1;
  return new Date(y, m, d);
}

export function formatLocalIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatHumanDate(iso: string): string {
  const d = parseLocalIso(iso);
  return `${String(d.getDate()).padStart(2, '0')} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatShortDate(iso: string): string {
  const d = parseLocalIso(iso);
  return `${String(d.getDate()).padStart(2, '0')} ${MONTH_NAMES[d.getMonth()]}`;
}

export function addDaysIso(iso: string, days: number): string {
  const d = parseLocalIso(iso);
  d.setDate(d.getDate() + days);
  return formatLocalIso(d);
}

export function addMonthsValue(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = (Number(mStr) || 1) - 1;
  const d = new Date(y, m + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function currentMonthValue(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getPeriodRange(
  mode: ReportPeriodMode,
  selectedDate: string,
  selectedMonth: string,
  selectedYear: number,
  customStart: string,
  customEnd: string
): DateRange {
  if (mode === 'daily') {
    const day = selectedDate || todayIsoDate();
    return {
      startDate: day,
      endDate: day,
      label: formatHumanDate(day),
    };
  }

  if (mode === 'weekly') {
    const anchor = parseLocalIso(selectedDate || todayIsoDate());
    // Week starts Saturday (standard Bangladesh business week: Sat - Fri)
    // Wait: using Monday–Sunday is globally universal. Let's use Saturday–Friday or Sunday–Saturday?
    // Even better: anchor the week cleanly Sun–Sat (offset = getDay()) which matches JS calendars!
    const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - anchor.getDay());
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    const startIso = formatLocalIso(start);
    const endIso = formatLocalIso(end);
    return {
      startDate: startIso,
      endDate: endIso,
      label: `${formatHumanDate(startIso)} – ${formatHumanDate(endIso)}`,
    };
  }

  if (mode === 'monthly') {
    const ym = selectedMonth || currentMonthValue();
    const [yStr, mStr] = ym.split('-');
    const y = Number(yStr) || new Date().getFullYear();
    const m = (Number(mStr) || 1) - 1;
    const start = new Date(y, m, 1);
    const end = new Date(y, m + 1, 0);
    return {
      startDate: formatLocalIso(start),
      endDate: formatLocalIso(end),
      label: `${MONTH_FULL_NAMES[m]} ${y}`,
    };
  }

  if (mode === 'yearly') {
    const y = selectedYear || new Date().getFullYear();
    return {
      startDate: `${y}-01-01`,
      endDate: `${y}-12-31`,
      label: `Year ${y}`,
    };
  }

  // Custom date range (auto-swap if user picked start after end)
  const rawStart = customStart || todayIsoDate();
  const rawEnd = customEnd || rawStart;
  const startDate = rawStart <= rawEnd ? rawStart : rawEnd;
  const endDate = rawStart <= rawEnd ? rawEnd : rawStart;
  return {
    startDate,
    endDate,
    label:
      startDate === endDate
        ? formatHumanDate(startDate)
        : `${formatHumanDate(startDate)} – ${formatHumanDate(endDate)}`,
  };
}

function diffDaysInclusive(startIso: string, endIso: string): number {
  const s = parseLocalIso(startIso);
  const e = parseLocalIso(endIso);
  const ms = e.getTime() - s.getTime();
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

export function computeProfitLossReport(params: {
  mode: ReportPeriodMode;
  range: DateRange;
  sales: SaleRecord[];
  purchaseTransactions: PurchaseTransaction[];
  customerPayments: CustomerPayment[];
}): ProfitLossReport {
  const { mode, range, sales, purchaseTransactions, customerPayments } = params;
  const inRange = (d: string) => d >= range.startDate && d <= range.endDate;

  const salesInPeriod = sales
    .filter((s) => inRange(s.date))
    .sort((a, b) => b.date.localeCompare(a.date));

  const purchasesInPeriod = purchaseTransactions
    .filter((t) => t.txnType === 'purchase' && inRange(t.date))
    .sort((a, b) => b.date.localeCompare(a.date));

  const supplierPaymentsInPeriod = purchaseTransactions
    .filter((t) => t.txnType === 'payment' && inRange(t.date))
    .sort((a, b) => b.date.localeCompare(a.date));

  const customerPaymentsInPeriod = customerPayments
    .filter((p) => inRange(p.date))
    .sort((a, b) => b.date.localeCompare(a.date));

  const totalSales = round2(salesInPeriod.reduce((sum, s) => sum + (s.totalAmount || 0), 0));
  const totalPurchases = round2(
    purchasesInPeriod.reduce((sum, t) => sum + (t.amount || 0), 0)
  );
  const netProfit = round2(totalSales - totalPurchases);
  const marginPct = totalSales > 0 ? round2((netProfit / totalSales) * 100) : null;

  const cashCollectedOnSales = round2(
    salesInPeriod.reduce((sum, s) => sum + (s.paidAmount || 0), 0)
  );
  const directCustomerPayments = round2(
    customerPaymentsInPeriod.reduce((sum, p) => sum + (p.amount || 0), 0)
  );
  const totalCashIn = round2(cashCollectedOnSales + directCustomerPayments);
  const totalCashOut = round2(
    supplierPaymentsInPeriod.reduce((sum, t) => sum + (t.amount || 0), 0)
  );
  const netCashFlow = round2(totalCashIn - totalCashOut);
  const totalReceivableInPeriod = round2(
    salesInPeriod.reduce((sum, s) => sum + (s.dueAmount || 0), 0)
  );

  // Build breakdown buckets
  const spanDays = diffDaysInclusive(range.startDate, range.endDate);
  const bucketUnit: 'day' | 'month' =
    mode === 'yearly' || (mode === 'custom' && spanDays > 45) ? 'month' : 'day';

  const bucketMap = new Map<string, ProfitLossBucket>();

  const ensureBucket = (key: string, label: string): ProfitLossBucket => {
    let b = bucketMap.get(key);
    if (!b) {
      b = {
        key,
        label,
        sales: 0,
        purchases: 0,
        profit: 0,
        marginPct: null,
        cashIn: 0,
        cashOut: 0,
      };
      bucketMap.set(key, b);
    }
    return b;
  };

  if (mode === 'yearly') {
    const year = parseLocalIso(range.startDate).getFullYear();
    for (let m = 0; m < 12; m++) {
      const key = `${year}-${String(m + 1).padStart(2, '0')}`;
      ensureBucket(key, `${MONTH_NAMES[m]} ${year}`);
    }
  } else if (mode === 'weekly') {
    for (let i = 0; i < 7; i++) {
      const iso = addDaysIso(range.startDate, i);
      const d = parseLocalIso(iso);
      ensureBucket(iso, `${DAY_SHORT_NAMES[d.getDay()]}, ${formatShortDate(iso)}`);
    }
  } else if (bucketUnit === 'month') {
    const start = parseLocalIso(range.startDate);
    const end = parseLocalIso(range.endDate);
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cursor <= end) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
      ensureBucket(key, `${MONTH_NAMES[cursor.getMonth()]} ${cursor.getFullYear()}`);
      cursor.setMonth(cursor.getMonth() + 1);
    }
  }

  const keyForDate = (iso: string) =>
    bucketUnit === 'month' ? iso.slice(0, 7) : iso;
  const labelForDate = (iso: string) => {
    if (bucketUnit === 'month') {
      const [y, m] = iso.slice(0, 7).split('-').map(Number);
      return `${MONTH_NAMES[(m || 1) - 1]} ${y}`;
    }
    return formatHumanDate(iso);
  };

  for (const s of salesInPeriod) {
    const k = keyForDate(s.date);
    const b = ensureBucket(k, labelForDate(s.date));
    b.sales = round2(b.sales + (s.totalAmount || 0));
    b.cashIn = round2(b.cashIn + (s.paidAmount || 0));
  }
  for (const p of customerPaymentsInPeriod) {
    const k = keyForDate(p.date);
    const b = ensureBucket(k, labelForDate(p.date));
    b.cashIn = round2(b.cashIn + (p.amount || 0));
  }
  for (const t of purchasesInPeriod) {
    const k = keyForDate(t.date);
    const b = ensureBucket(k, labelForDate(t.date));
    b.purchases = round2(b.purchases + (t.amount || 0));
  }
  for (const t of supplierPaymentsInPeriod) {
    const k = keyForDate(t.date);
    const b = ensureBucket(k, labelForDate(t.date));
    b.cashOut = round2(b.cashOut + (t.amount || 0));
  }

  const buckets = Array.from(bucketMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((b) => {
      const profit = round2(b.sales - b.purchases);
      return {
        ...b,
        profit,
        marginPct: b.sales > 0 ? round2((profit / b.sales) * 100) : null,
      };
    });

  return {
    range,
    mode,
    totalSales,
    totalPurchases,
    netProfit,
    marginPct,
    salesCount: salesInPeriod.length,
    purchaseBillsCount: purchasesInPeriod.length,
    cashCollectedOnSales,
    directCustomerPayments,
    totalCashIn,
    totalCashOut,
    netCashFlow,
    totalReceivableInPeriod,
    buckets,
    bucketUnit,
    salesInPeriod,
    purchasesInPeriod,
    supplierPaymentsInPeriod,
    customerPaymentsInPeriod,
  };
}

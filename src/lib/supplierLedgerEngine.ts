import { type PurchaseParty, type PurchaseTransaction, round2 } from './accountsTypes';

export interface SupplierLedgerRow {
  txn: PurchaseTransaction;
  billAmount: number;
  paymentAmount: number;
  runningBalance: number;
}

export interface SupplierLedger {
  party: PurchaseParty;
  startDate: string;
  endDate: string;
  rangeLabel: string;
  baseOpeningBalance: number;
  openingBalance: number;
  totalPurchases: number;
  totalPaid: number;
  closingBalance: number;
  rows: SupplierLedgerRow[];
}

export function buildSupplierLedger(
  party: PurchaseParty,
  allTransactions: PurchaseTransaction[],
  startDate = '',
  endDate = ''
): SupplierLedger {
  const safeStart = startDate.trim();
  const safeEnd = endDate.trim();

  const partyTxns = allTransactions
    .filter((t) => t.partyId === party.id)
    .slice()
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      if (a.txnType !== b.txnType) return a.txnType === 'purchase' ? -1 : 1;
      return (a.billNo || '').localeCompare(b.billNo || '');
    });

  const baseOpeningBalance = round2(party.openingBalance || 0);
  let openingBalance = baseOpeningBalance;
  const inRange: PurchaseTransaction[] = [];

  for (const t of partyTxns) {
    if (safeStart && t.date < safeStart) {
      openingBalance = round2(
        openingBalance + (t.txnType === 'purchase' ? t.amount : -t.amount)
      );
      continue;
    }
    if (safeEnd && t.date > safeEnd) {
      continue;
    }
    inRange.push(t);
  }

  let running = openingBalance;
  let totalPurchases = 0;
  let totalPaid = 0;

  const rows: SupplierLedgerRow[] = inRange.map((txn) => {
    const billAmount = txn.txnType === 'purchase' ? round2(txn.amount) : 0;
    const paymentAmount = txn.txnType === 'payment' ? round2(txn.amount) : 0;
    totalPurchases = round2(totalPurchases + billAmount);
    totalPaid = round2(totalPaid + paymentAmount);
    running = round2(running + billAmount - paymentAmount);
    return {
      txn,
      billAmount,
      paymentAmount,
      runningBalance: running,
    };
  });

  let rangeLabel = 'All Dates';
  if (safeStart && safeEnd) {
    rangeLabel = safeStart === safeEnd ? safeStart : `${safeStart} to ${safeEnd}`;
  } else if (safeStart) {
    rangeLabel = `From ${safeStart}`;
  } else if (safeEnd) {
    rangeLabel = `Up to ${safeEnd}`;
  }

  return {
    party,
    startDate: safeStart,
    endDate: safeEnd,
    rangeLabel,
    baseOpeningBalance,
    openingBalance,
    totalPurchases,
    totalPaid,
    closingBalance: running,
    rows,
  };
}

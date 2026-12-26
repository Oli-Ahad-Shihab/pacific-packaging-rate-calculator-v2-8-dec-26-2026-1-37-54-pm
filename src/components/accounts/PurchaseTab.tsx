import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, Wallet, X } from 'lucide-react';
import { fmtMoney } from '../../lib/costEngine';
import {
  createPurchaseTransaction,
  deletePurchaseTransaction,
} from '../../lib/accountsService';
import {
  LIMITS,
  PAYMENT_METHODS_ALL,
  type PaymentMethodAll,
  type PurchaseParty,
  type PurchaseTransaction,
  type PurchaseTxnType,
  todayIsoDate,
} from '../../lib/accountsTypes';
import { CreateSupplierModal } from './CreateSupplierModal';
import { SupplierCombobox } from './SupplierCombobox';

interface PurchaseTabProps {
  suppliers: PurchaseParty[];
  transactions: PurchaseTransaction[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
  onGoToSuppliers: () => void;
  canDelete?: boolean;
  canCreateSupplier?: boolean;
}

export const PurchaseTab: React.FC<PurchaseTabProps> = ({
  suppliers,
  transactions,
  onRefresh,
  onError,
  onSuccess,
  onGoToSuppliers,
  canDelete = true,
  canCreateSupplier = true,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | PurchaseTxnType>('all');
  const [supplierFilter, setSupplierFilter] = useState<string>('all');
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [partyId, setPartyId] = useState('');
  const [supplierInput, setSupplierInput] = useState('');
  const [createSupplierOpen, setCreateSupplierOpen] = useState(false);
  const [createSupplierInitialName, setCreateSupplierInitialName] = useState('');
  const [txnType, setTxnType] = useState<PurchaseTxnType>('purchase');
  const [billNo, setBillNo] = useState('');
  const [date, setDate] = useState(todayIsoDate());
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodAll>('Credit');

  const kpis = useMemo(() => {
    let totalPurchases = 0;
    let totalPaid = 0;
    let billCount = 0;
    let openingTotal = 0;
    for (const s of suppliers) {
      openingTotal += s.openingBalance || 0;
    }
    for (const t of transactions) {
      if (t.txnType === 'purchase') {
        totalPurchases += t.amount;
        billCount += 1;
      } else {
        totalPaid += t.amount;
      }
    }
    const payable = Math.max(0, openingTotal + totalPurchases - totalPaid);
    return { billCount, totalPurchases, totalPaid, payable };
  }, [suppliers, transactions]);

  const payableBySupplier = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of suppliers) {
      map.set(s.id, s.openingBalance || 0);
    }
    for (const t of transactions) {
      const prev = map.get(t.partyId) ?? 0;
      map.set(t.partyId, t.txnType === 'purchase' ? prev + t.amount : prev - t.amount);
    }
    return map;
  }, [suppliers, transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (typeFilter !== 'all' && t.txnType !== typeFilter) return false;
      if (supplierFilter !== 'all' && t.partyId !== supplierFilter) return false;
      if (!q) return true;
      return (
        t.partyName.toLowerCase().includes(q) ||
        t.billNo.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [transactions, search, typeFilter, supplierFilter]);

  const openEntryForm = (type: PurchaseTxnType) => {
    setTxnType(type);
    setPaymentMethod(type === 'purchase' ? 'Credit' : 'Cash');
    setDate(todayIsoDate());
    setBillNo('');
    setDescription('');
    setAmount('');
    if (partyId) {
      const match = suppliers.find((s) => s.id === partyId);
      setSupplierInput(match ? match.name : '');
    } else {
      setSupplierInput('');
    }
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const typed = supplierInput.trim().toLowerCase();
    const supplier =
      suppliers.find((s) => s.id === partyId) ??
      (typed
        ? suppliers.find((s) => s.name.trim().toLowerCase() === typed)
        : undefined);
    if (!supplier) {
      onError(
        canCreateSupplier
          ? 'Please search and select a supplier, or click "+ Create New Supplier".'
          : 'Please search and select an existing supplier.'
      );
      return;
    }
    setSaving(true);
    try {
      await createPurchaseTransaction({
        partyId: supplier.id,
        partyName: supplier.name,
        txnType,
        billNo,
        date,
        description,
        amount: Number(amount) || 0,
        paymentMethod,
      });
      setShowForm(false);
      setBillNo('');
      setDescription('');
      setAmount('');
      onSuccess(
        txnType === 'purchase'
          ? 'Purchase bill saved.'
          : 'Supplier payment saved.'
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deletePurchaseTransaction(id);
      setConfirmDeleteId(null);
      onSuccess('Purchase entry deleted.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete entry.');
    }
  };

  const selectedSupplier = suppliers.find((s) => s.id === partyId) ?? null;
  const selectedPayable = selectedSupplier
    ? payableBySupplier.get(selectedSupplier.id) ?? 0
    : 0;

  return (
    <div>
      {/* KPIs */}
      <div className="pp-grid-4" style={{ marginBottom: 16 }}>
        <div className="pp-metric">
          <div className="pp-metric-label">Purchase Bills</div>
          <div className="pp-metric-value">{kpis.billCount}</div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Total Purchases</div>
          <div className="pp-metric-value">৳ {fmtMoney(kpis.totalPurchases)}</div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Total Paid</div>
          <div className="pp-metric-value pp-text-success">
            ৳ {fmtMoney(kpis.totalPaid)}
          </div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Payable Due</div>
          <div className="pp-metric-value pp-text-danger">
            ৳ {fmtMoney(kpis.payable)}
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="pp-acct-toolbar">
        <div className="pp-acct-filters">
          <div className="pp-search-wrap">
            <Search size={16} />
            <input
              type="text"
              className="pp-input pp-search-input"
              placeholder="Search by supplier, bill no, or description..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="pp-select"
            style={{ width: 160 }}
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as 'all' | PurchaseTxnType)
            }
          >
            <option value="all">All Entries</option>
            <option value="purchase">Purchase Bills</option>
            <option value="payment">Payments</option>
          </select>
          <select
            className="pp-select"
            style={{ width: 180 }}
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
          >
            <option value="all">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="pp-acct-toolbar-btns">
          <button
            type="button"
            className="pp-btn-secondary pp-btn-sm"
            onClick={() => openEntryForm('payment')}
          >
            <Wallet size={15} /> Record Payment
          </button>
          <button
            type="button"
            className="pp-btn-primary pp-btn-sm"
            style={{ width: 'auto' }}
            onClick={() => openEntryForm('purchase')}
          >
            <Plus size={16} /> Add Purchase
          </button>
        </div>
      </div>

      {/* Add Purchase / Payment Form */}
      {showForm && (
        <form className="pp-card" onSubmit={handleSave} style={{ marginTop: 12 }}>
          <div className="pp-card-header-row">
            <div className="pp-card-title" style={{ margin: 0 }}>
              {txnType === 'purchase' ? 'Add Purchase Bill' : 'Record Supplier Payment'}
            </div>
            <button
              type="button"
              className="pp-icon-btn"
              onClick={() => setShowForm(false)}
            >
              <X size={16} />
            </button>
          </div>
          <div className="pp-radio-group" style={{ marginTop: 8 }}>
            <label className="pp-radio-item">
              <input
                type="radio"
                checked={txnType === 'purchase'}
                onChange={() => {
                  setTxnType('purchase');
                  setPaymentMethod('Credit');
                }}
              />
              <span>Purchase Bill (Increases Payable)</span>
            </label>
            <label className="pp-radio-item">
              <input
                type="radio"
                checked={txnType === 'payment'}
                onChange={() => {
                  setTxnType('payment');
                  setPaymentMethod('Cash');
                }}
              />
              <span>Payment to Supplier (Reduces Payable)</span>
            </label>
          </div>

          <div className="pp-grid-3" style={{ marginTop: 8 }}>
            <div className="pp-field">
              <div className="pp-metric-label-row" style={{ marginBottom: 5 }}>
                <label className="pp-label" style={{ margin: 0 }}>
                  Supplier *
                </label>
                {canCreateSupplier && (
                  <button
                    type="button"
                    className="pp-metric-reset"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                    onClick={() => {
                      const hasExact = suppliers.some(
                        (s) =>
                          s.name.trim().toLowerCase() ===
                          supplierInput.trim().toLowerCase()
                      );
                      setCreateSupplierInitialName(
                        hasExact ? '' : supplierInput.trim()
                      );
                      setCreateSupplierOpen(true);
                    }}
                  >
                    <Plus size={12} /> Create New Supplier
                  </button>
                )}
              </div>
              <SupplierCombobox
                suppliers={suppliers}
                selectedSupplierId={partyId}
                inputText={supplierInput}
                onInputTextChange={setSupplierInput}
                allowCreate={canCreateSupplier}
                onSelectSupplier={(supplier) =>
                  setPartyId(supplier ? supplier.id : '')
                }
                onOpenCreateModal={(initialName) => {
                  if (!canCreateSupplier) return;
                  setCreateSupplierInitialName(initialName);
                  setCreateSupplierOpen(true);
                }}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Date *</label>
              <input
                type="date"
                required
                className="pp-input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Bill / Ref No.</label>
              <input
                maxLength={LIMITS.BILL_NO}
                className="pp-input"
                placeholder="e.g. PUR-2026-001"
                value={billNo}
                onChange={(e) => setBillNo(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Amount (৳) *</label>
              <input
                type="number"
                required
                min={0.01}
                step="0.01"
                className="pp-input"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Payment Method</label>
              <select
                className="pp-select"
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as PaymentMethodAll)
                }
              >
                {PAYMENT_METHODS_ALL.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="pp-field">
              <label className="pp-label">Description</label>
              <input
                maxLength={LIMITS.DESCRIPTION}
                className="pp-input"
                placeholder={
                  txnType === 'purchase'
                    ? 'e.g. 500 KG Kraft Liner 150 GSM'
                    : 'e.g. Bank transfer against bill'
                }
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          {selectedSupplier && (
            <div className="pp-alert pp-alert-info" style={{ marginTop: 4 }}>
              Current payable for <strong>{selectedSupplier.name}</strong>: ৳{' '}
              <strong>{fmtMoney(selectedPayable)}</strong>
              {Number(amount) > 0 && (
                <>
                  {' '}
                  → After entry: ৳{' '}
                  <strong>
                    {fmtMoney(
                      txnType === 'purchase'
                        ? selectedPayable + Number(amount)
                        : selectedPayable - Number(amount)
                    )}
                  </strong>
                </>
              )}
            </div>
          )}

          <div className="pp-form-actions">
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="pp-btn-primary pp-btn-sm"
              style={{ width: 'auto' }}
              disabled={saving}
            >
              {saving
                ? 'Saving...'
                : txnType === 'purchase'
                ? 'Save Purchase'
                : 'Save Payment'}
            </button>
          </div>
        </form>
      )}

      {/* Entries table */}
      <div className="pp-table-wrap" style={{ marginTop: 12 }}>
        <table className="pp-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Supplier</th>
              <th>Type</th>
              <th>Bill / Description</th>
              <th>Method</th>
              <th className="pp-num">Amount</th>
              <th className="pp-num">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 20 }}>
                  {transactions.length === 0
                    ? 'No purchase entries yet. Click "Add Purchase" to get started.'
                    : 'No entries match your filter.'}
                </td>
              </tr>
            ) : (
              filtered.map((t) => (
                <tr key={t.id}>
                  <td>{t.date}</td>
                  <td>{t.partyName}</td>
                  <td>
                    <span
                      className={`pp-status-badge ${
                        t.txnType === 'purchase'
                          ? 'pp-status-partial'
                          : 'pp-status-paid'
                      }`}
                    >
                      {t.txnType === 'purchase' ? 'BILL' : 'PAYMENT'}
                    </span>
                  </td>
                  <td>
                    {t.billNo && <strong>{t.billNo}: </strong>}
                    {t.description || '—'}
                  </td>
                  <td>{t.paymentMethod}</td>
                  <td className="pp-num">৳ {fmtMoney(t.amount)}</td>
                  <td className="pp-num">
                    <div className="pp-row-actions">
                      {canDelete && (confirmDeleteId === t.id ? (
                        <>
                          <button
                            type="button"
                            className="pp-btn-danger-sm"
                            onClick={() => handleDelete(t.id)}
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            className="pp-icon-btn"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            <X size={14} />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="pp-icon-btn"
                          title="Delete Entry"
                          onClick={() => setConfirmDeleteId(t.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {createSupplierOpen && (
        <CreateSupplierModal
          initialName={createSupplierInitialName}
          suppliers={suppliers}
          onClose={() => setCreateSupplierOpen(false)}
          onCreated={async (created) => {
            setCreateSupplierOpen(false);
            setPartyId(created.id);
            setSupplierInput(created.name);
            onSuccess(`Supplier "${created.name}" created and selected.`);
            await onRefresh();
          }}
        />
      )}
    </div>
  );
};

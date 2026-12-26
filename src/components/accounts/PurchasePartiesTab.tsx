import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Eye,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { fmtMoney } from '../../lib/costEngine';
import {
  createPurchaseParty,
  createPurchaseTransaction,
  deletePurchaseParty,
  deletePurchaseTransaction,
  updatePurchaseParty,
} from '../../lib/accountsService';
import {
  LIMITS,
  MATERIAL_TYPES,
  PAYMENT_METHODS_ALL,
  type PaymentMethodAll,
  type PurchaseParty,
  type PurchaseTransaction,
  type PurchaseTxnType,
  todayIsoDate,
} from '../../lib/accountsTypes';
import {
  buildMaterialOptions,
  loadCustomMaterials,
  saveCustomMaterial,
} from '../../lib/materialOptions';
import {
  buildSupplierLedger,
  type SupplierLedger,
} from '../../lib/supplierLedgerEngine';
import { buildSupplierLedgerPdf } from '../../lib/supplierLedgerPdf';
import { SupplierLedgerPreviewModal } from './SupplierLedgerPreviewModal';

interface PurchasePartiesTabProps {
  parties: PurchaseParty[];
  transactions: PurchaseTransaction[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
  canDelete?: boolean;
}

const emptyPartyForm = {
  name: '',
  company: '',
  contactPerson: '',
  phone: '',
  email: '',
  address: '',
  materialType: MATERIAL_TYPES[0],
  customMaterialType: '',
  openingBalance: '0',
  notes: '',
};

export const PurchasePartiesTab: React.FC<PurchasePartiesTabProps> = ({
  parties,
  transactions,
  onRefresh,
  onError,
  onSuccess,
  canDelete = true,
}) => {
  const [search, setSearch] = useState('');
  const [showPartyForm, setShowPartyForm] = useState(false);
  const [editingPartyId, setEditingPartyId] = useState<string | null>(null);
  const [partyForm, setPartyForm] = useState(emptyPartyForm);
  const [savedCustomMaterials, setSavedCustomMaterials] = useState<string[]>(() =>
    loadCustomMaterials()
  );
  const [saving, setSaving] = useState(false);
  const [confirmDeletePartyId, setConfirmDeletePartyId] = useState<string | null>(
    null
  );

  const [txnParty, setTxnParty] = useState<PurchaseParty | null>(null);
  const [txnType, setTxnType] = useState<PurchaseTxnType>('purchase');
  const [txnBillNo, setTxnBillNo] = useState('');
  const [txnDate, setTxnDate] = useState(todayIsoDate());
  const [txnDesc, setTxnDesc] = useState('');
  const [txnAmount, setTxnAmount] = useState('');
  const [txnMethod, setTxnMethod] = useState<PaymentMethodAll>('Credit');

  const [ledgerFilterPartyId, setLedgerFilterPartyId] = useState<string>('');
  const [ledgerStartDate, setLedgerStartDate] = useState<string>('');
  const [ledgerEndDate, setLedgerEndDate] = useState<string>('');
  const [previewLedgerDoc, setPreviewLedgerDoc] = useState<{
    ledger: SupplierLedger;
    autoPrint: boolean;
  } | null>(null);
  const ledgersSectionRef = useRef<HTMLDivElement>(null);

  const summaryByParty = useMemo(() => {
    const map = new Map<
      string,
      { purchases: number; paid: number; payable: number }
    >();
    for (const p of parties) {
      map.set(p.id, {
        purchases: 0,
        paid: 0,
        payable: p.openingBalance || 0,
      });
    }
    for (const t of transactions) {
      const row = map.get(t.partyId);
      if (row) {
        if (t.txnType === 'purchase') row.purchases += t.amount;
        else row.paid += t.amount;
      }
    }
    for (const p of parties) {
      const row = map.get(p.id)!;
      row.payable = (p.openingBalance || 0) + row.purchases - row.paid;
    }
    return map;
  }, [parties, transactions]);

  const kpis = useMemo(() => {
    let totalPurchases = 0;
    let totalPaid = 0;
    let totalPayable = 0;
    for (const p of parties) {
      const row = summaryByParty.get(p.id);
      if (row) {
        totalPurchases += row.purchases;
        totalPaid += row.paid;
        totalPayable += Math.max(0, row.payable);
      }
    }
    return { totalPurchases, totalPaid, totalPayable };
  }, [parties, summaryByParty]);

  const materialOptions = useMemo(
    () => buildMaterialOptions(savedCustomMaterials, parties),
    [savedCustomMaterials, parties]
  );

  const filteredParties = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return parties;
    return parties.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.company.toLowerCase().includes(q) ||
        (p.contactPerson || '').toLowerCase().includes(q) ||
        p.materialType.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q)
    );
  }, [parties, search]);

  const visibleLedgerParties = useMemo(() => {
    if (!ledgerFilterPartyId) return [];
    return parties.filter((p) => p.id === ledgerFilterPartyId);
  }, [parties, ledgerFilterPartyId]);

  const supplierLedgers = useMemo(() => {
    return visibleLedgerParties.map((p) =>
      buildSupplierLedger(p, transactions, ledgerStartDate, ledgerEndDate)
    );
  }, [visibleLedgerParties, transactions, ledgerStartDate, ledgerEndDate]);

  const openLedgerPreview = (party: PurchaseParty, autoPrint = false) => {
    const ledger = buildSupplierLedger(
      party,
      transactions,
      ledgerStartDate,
      ledgerEndDate
    );
    setPreviewLedgerDoc({ ledger, autoPrint });
  };

  const handleDownloadLedgerPdf = (ledger: SupplierLedger) => {
    const { doc, filename } = buildSupplierLedgerPdf(ledger);
    doc.save(filename);
  };

  const focusSupplierLedger = (partyId: string) => {
    const next = ledgerFilterPartyId === partyId ? '' : partyId;
    setLedgerFilterPartyId(next);
    if (next) {
      window.setTimeout(() => {
        ledgersSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  };

  const openAddParty = () => {
    setEditingPartyId(null);
    setPartyForm(emptyPartyForm);
    setShowPartyForm(true);
  };

  const openEditParty = (p: PurchaseParty) => {
    const existingMaterial = (p.materialType || '').trim();
    const isKnownOption = materialOptions.some(
      (opt) => opt !== 'Other' && opt.toLowerCase() === existingMaterial.toLowerCase()
    );
    setEditingPartyId(p.id);
    setPartyForm({
      name: p.name,
      company: p.company,
      contactPerson: p.contactPerson || '',
      phone: p.phone,
      email: p.email,
      address: p.address,
      materialType:
        existingMaterial && !isKnownOption
          ? 'Other'
          : existingMaterial || MATERIAL_TYPES[0],
      customMaterialType: existingMaterial && !isKnownOption ? existingMaterial : '',
      openingBalance: String(p.openingBalance ?? 0),
      notes: p.notes,
    });
    setShowPartyForm(true);
  };

  const openTxnModal = (party: PurchaseParty, type: PurchaseTxnType) => {
    setTxnParty(party);
    setTxnType(type);
    setTxnDate(todayIsoDate());
    setTxnBillNo('');
    setTxnDesc('');
    setTxnAmount('');
    setTxnMethod(type === 'purchase' ? 'Credit' : 'Cash');
  };

  const handleSaveParty = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedMaterial =
      partyForm.materialType === 'Other'
        ? partyForm.customMaterialType.trim()
        : partyForm.materialType;
    if (!resolvedMaterial) {
      onError('Please enter a custom material type.');
      return;
    }

    setSaving(true);
    try {
      if (partyForm.materialType === 'Other') {
        setSavedCustomMaterials(saveCustomMaterial(resolvedMaterial));
      }
      const payload = {
        name: partyForm.name,
        company: partyForm.company,
        contactPerson: partyForm.contactPerson,
        phone: partyForm.phone,
        email: partyForm.email,
        address: partyForm.address,
        materialType: resolvedMaterial,
        openingBalance: Number(partyForm.openingBalance) || 0,
        notes: partyForm.notes,
      };
      if (editingPartyId) {
        await updatePurchaseParty(editingPartyId, payload);
        onSuccess('Supplier updated.');
      } else {
        await createPurchaseParty(payload);
        onSuccess('Supplier added.');
      }
      setShowPartyForm(false);
      setEditingPartyId(null);
      setPartyForm(emptyPartyForm);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save supplier.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTxn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txnParty) return;
    setSaving(true);
    try {
      await createPurchaseTransaction({
        partyId: txnParty.id,
        partyName: txnParty.name,
        txnType,
        billNo: txnBillNo,
        date: txnDate,
        description: txnDesc,
        amount: Number(txnAmount) || 0,
        paymentMethod: txnMethod,
      });
      setTxnParty(null);
      onSuccess(
        txnType === 'purchase'
          ? 'Purchase bill recorded.'
          : 'Supplier payment recorded.'
      );
      await onRefresh();
    } catch (err) {
      onError(
        err instanceof Error ? err.message : 'Failed to record transaction.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteParty = async (id: string) => {
    try {
      await deletePurchaseParty(id);
      setConfirmDeletePartyId(null);
      if (ledgerFilterPartyId === id) setLedgerFilterPartyId('');
      onSuccess('Supplier deleted.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete party.');
    }
  };

  return (
    <div>
      {/* KPIs */}
      <div className="pp-grid-4" style={{ marginBottom: 16 }}>
        <div className="pp-metric">
          <div className="pp-metric-label">Suppliers</div>
          <div className="pp-metric-value">{parties.length}</div>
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
            ৳ {fmtMoney(kpis.totalPayable)}
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="pp-acct-toolbar">
        <div className="pp-search-wrap">
          <Search size={16} />
          <input
            type="text"
            className="pp-input pp-search-input"
            placeholder="Search supplier by name, contact person, material, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="pp-btn-primary pp-btn-sm"
          style={{ width: 'auto' }}
          onClick={openAddParty}
        >
          <Plus size={16} /> Add Supplier
        </button>
      </div>

      {/* Add / Edit Party Form */}
      {showPartyForm && (
        <form
          className="pp-card"
          onSubmit={handleSaveParty}
          style={{ marginTop: 12 }}
        >
          <div className="pp-card-header-row">
            <div className="pp-card-title" style={{ margin: 0 }}>
              {editingPartyId ? 'Edit Supplier' : 'Add Supplier'}
            </div>
            <button
              type="button"
              className="pp-icon-btn"
              onClick={() => setShowPartyForm(false)}
            >
              <X size={16} />
            </button>
          </div>
          <div className="pp-grid-3" style={{ marginTop: 10 }}>
            <div className="pp-field">
              <label className="pp-label">Supplier Name *</label>
              <input
                required
                maxLength={LIMITS.NAME}
                className="pp-input"
                placeholder="e.g. Meghna Paper Mills"
                value={partyForm.name}
                onChange={(e) =>
                  setPartyForm({ ...partyForm, name: e.target.value })
                }
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Contact Person</label>
              <input
                maxLength={LIMITS.NAME}
                className="pp-input"
                placeholder="e.g. Mr. Karim"
                value={partyForm.contactPerson}
                onChange={(e) =>
                  setPartyForm({ ...partyForm, contactPerson: e.target.value })
                }
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Material Type</label>
              <select
                className="pp-select"
                value={partyForm.materialType}
                onChange={(e) =>
                  setPartyForm({
                    ...partyForm,
                    materialType: e.target.value,
                    customMaterialType:
                      e.target.value === 'Other' ? partyForm.customMaterialType : '',
                  })
                }
              >
                {materialOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            {partyForm.materialType === 'Other' && (
              <div className="pp-field">
                <label className="pp-label">Custom Material Type *</label>
                <input
                  required
                  maxLength={LIMITS.MATERIAL_TYPE}
                  className="pp-input"
                  placeholder="Enter material name (saved for next use)"
                  value={partyForm.customMaterialType}
                  onChange={(e) =>
                    setPartyForm({
                      ...partyForm,
                      customMaterialType: e.target.value,
                    })
                  }
                />
                <div className="pp-help">
                  Automatically saved to the Material Type list for future use.
                </div>
              </div>
            )}
            <div className="pp-field">
              <label className="pp-label">Phone</label>
              <input
                maxLength={LIMITS.PHONE}
                className="pp-input"
                value={partyForm.phone}
                onChange={(e) =>
                  setPartyForm({ ...partyForm, phone: e.target.value })
                }
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Email</label>
              <input
                type="email"
                maxLength={LIMITS.EMAIL}
                className="pp-input"
                value={partyForm.email}
                onChange={(e) =>
                  setPartyForm({ ...partyForm, email: e.target.value })
                }
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Opening Payable Due (৳)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                className="pp-input"
                value={partyForm.openingBalance}
                onChange={(e) =>
                  setPartyForm({ ...partyForm, openingBalance: e.target.value })
                }
              />
            </div>
          </div>
          <div className="pp-grid-2">
            <div className="pp-field">
              <label className="pp-label">Address</label>
              <input
                maxLength={LIMITS.ADDRESS}
                className="pp-input"
                value={partyForm.address}
                onChange={(e) =>
                  setPartyForm({ ...partyForm, address: e.target.value })
                }
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Notes</label>
              <input
                maxLength={LIMITS.NOTES}
                className="pp-input"
                value={partyForm.notes}
                onChange={(e) =>
                  setPartyForm({ ...partyForm, notes: e.target.value })
                }
              />
            </div>
          </div>
          <div className="pp-form-actions">
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={() => setShowPartyForm(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="pp-btn-primary pp-btn-sm"
              style={{ width: 'auto' }}
              disabled={saving}
            >
              {saving ? 'Saving...' : editingPartyId ? 'Update Party' : 'Save Party'}
            </button>
          </div>
        </form>
      )}

      {/* Record Purchase Bill / Payment Form */}
      {txnParty && (
        <form
          className="pp-card"
          onSubmit={handleSaveTxn}
          style={{ marginTop: 12, borderColor: 'var(--primary-color)' }}
        >
          <div className="pp-card-header-row">
            <div className="pp-card-title" style={{ margin: 0 }}>
              {txnType === 'purchase' ? 'Add Purchase Bill' : 'Record Payment'} —{' '}
              {txnParty.name}
            </div>
            <button
              type="button"
              className="pp-icon-btn"
              onClick={() => setTxnParty(null)}
            >
              <X size={16} />
            </button>
          </div>
          <div className="pp-radio-group" style={{ marginTop: 6 }}>
            <label className="pp-radio-item">
              <input
                type="radio"
                checked={txnType === 'purchase'}
                onChange={() => {
                  setTxnType('purchase');
                  setTxnMethod('Credit');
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
                  setTxnMethod('Cash');
                }}
              />
              <span>Payment to Party (Reduces Payable)</span>
            </label>
          </div>
          <div className="pp-grid-4" style={{ marginTop: 8 }}>
            <div className="pp-field">
              <label className="pp-label">Date *</label>
              <input
                type="date"
                required
                className="pp-input"
                value={txnDate}
                onChange={(e) => setTxnDate(e.target.value)}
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
                value={txnAmount}
                onChange={(e) => setTxnAmount(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Bill / Ref No.</label>
              <input
                maxLength={LIMITS.BILL_NO}
                className="pp-input"
                value={txnBillNo}
                onChange={(e) => setTxnBillNo(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Payment Method</label>
              <select
                className="pp-select"
                value={txnMethod}
                onChange={(e) =>
                  setTxnMethod(e.target.value as PaymentMethodAll)
                }
              >
                {PAYMENT_METHODS_ALL.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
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
              value={txnDesc}
              onChange={(e) => setTxnDesc(e.target.value)}
            />
          </div>
          <div className="pp-form-actions">
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={() => setTxnParty(null)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="pp-btn-primary pp-btn-sm"
              style={{ width: 'auto' }}
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save Entry'}
            </button>
          </div>
        </form>
      )}

      {/* Parties table */}
      <div className="pp-table-wrap" style={{ marginTop: 12 }}>
        <table className="pp-table">
          <thead>
            <tr>
              <th>Supplier Name</th>
              <th>Contact Person</th>
              <th>Material</th>
              <th>Phone</th>
              <th className="pp-num">Opening Due</th>
              <th className="pp-num">Purchases</th>
              <th className="pp-num">Paid</th>
              <th className="pp-num">Payable Due</th>
              <th className="pp-num">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredParties.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: 20 }}>
                  {parties.length === 0
                    ? 'No suppliers yet. Click "Add Supplier" to add your suppliers.'
                    : 'No suppliers match your search.'}
                </td>
              </tr>
            ) : (
              filteredParties.map((p) => {
                const row = summaryByParty.get(p.id)!;
                return (
                  <tr key={p.id}>
                    <td>
                      <button
                        type="button"
                        className="pp-link-btn"
                        title="Open this supplier's ledger"
                        onClick={() => focusSupplierLedger(p.id)}
                      >
                        <strong>{p.name}</strong>
                      </button>
                    </td>
                    <td>{p.contactPerson || '—'}</td>
                    <td>{p.materialType || '—'}</td>
                    <td>{p.phone || '—'}</td>
                    <td className="pp-num">৳ {fmtMoney(p.openingBalance)}</td>
                    <td className="pp-num">৳ {fmtMoney(row.purchases)}</td>
                    <td className="pp-num">৳ {fmtMoney(row.paid)}</td>
                    <td
                      className={`pp-num ${
                        row.payable > 0.01 ? 'pp-text-danger' : 'pp-text-success'
                      }`}
                    >
                      <strong>৳ {fmtMoney(row.payable)}</strong>
                    </td>
                    <td className="pp-num">
                      <div className="pp-row-actions">
                        <button
                          type="button"
                          className="pp-icon-btn"
                          title="Preview Supplier Ledger"
                          onClick={() => openLedgerPreview(p, false)}
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          type="button"
                          className="pp-icon-btn"
                          title="Add Purchase Bill"
                          onClick={() => openTxnModal(p, 'purchase')}
                        >
                          <Plus size={15} />
                        </button>
                        <button
                          type="button"
                          className="pp-icon-btn"
                          title="Pay Party"
                          onClick={() => openTxnModal(p, 'payment')}
                        >
                          <Wallet size={15} />
                        </button>
                        <button
                          type="button"
                          className="pp-icon-btn"
                          title="Edit Party"
                          onClick={() => openEditParty(p)}
                        >
                          <Pencil size={15} />
                        </button>
                        {canDelete && (confirmDeletePartyId === p.id ? (
                          <>
                            <button
                              type="button"
                              className="pp-btn-danger-sm"
                              onClick={() => handleDeleteParty(p.id)}
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              className="pp-icon-btn"
                              onClick={() => setConfirmDeletePartyId(null)}
                            >
                              <X size={14} />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="pp-icon-btn"
                            title="Delete Party"
                            onClick={() => setConfirmDeletePartyId(p.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Individual Supplier Ledger (shown only after selecting a supplier) */}
      <div ref={ledgersSectionRef} className="pp-sub-label" style={{ marginTop: 22 }}>
        Supplier Ledger
      </div>
      <div className="pp-acct-toolbar" style={{ marginBottom: 12 }}>
        <div className="pp-acct-filters">
          <select
            className="pp-select"
            style={{ width: 280 }}
            value={ledgerFilterPartyId}
            onChange={(e) => setLedgerFilterPartyId(e.target.value)}
          >
            <option value="">Select a supplier to view ledger...</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {ledgerFilterPartyId && (
            <>
              <input
                type="date"
                className="pp-input"
                style={{ width: 155 }}
                aria-label="Ledger from date"
                title="From Date"
                value={ledgerStartDate}
                onChange={(e) => setLedgerStartDate(e.target.value)}
              />
              <input
                type="date"
                className="pp-input"
                style={{ width: 155 }}
                aria-label="Ledger to date"
                title="To Date"
                value={ledgerEndDate}
                onChange={(e) => setLedgerEndDate(e.target.value)}
              />
              <button
                type="button"
                className="pp-btn-secondary pp-btn-sm"
                onClick={() => {
                  setLedgerStartDate('');
                  setLedgerEndDate('');
                  setLedgerFilterPartyId('');
                }}
              >
                Clear Selection
              </button>
            </>
          )}
        </div>
      </div>

      {!ledgerFilterPartyId ? (
        <div className="pp-card" style={{ textAlign: 'center', padding: 20 }}>
          {parties.length === 0
            ? 'No suppliers yet. Add a supplier to start tracking their ledger.'
            : 'Click a supplier name in the list above or select one from the dropdown to view their detailed ledger.'}
        </div>
      ) : supplierLedgers.length === 0 ? (
        <div className="pp-card" style={{ textAlign: 'center', padding: 20 }}>
          Selected supplier was not found. Please pick another supplier.
        </div>
      ) : (
        <div className="pp-ledger-list">
          {supplierLedgers.map((ledger) => {
            const p = ledger.party;
            return (
              <div key={p.id} className="pp-ledger-card">
                <div className="pp-ledger-card-head">
                  <div>
                    <div className="pp-ledger-card-title">{p.name}</div>
                    <div className="pp-caption" style={{ margin: '2px 0 0' }}>
                      {[
                        p.contactPerson ? `Contact: ${p.contactPerson}` : '',
                        p.materialType || '',
                        p.phone || '',
                        ledger.rangeLabel !== 'All Dates'
                          ? `Period: ${ledger.rangeLabel}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Supplier Ledger'}
                    </div>
                    <div className="pp-ledger-stats">
                      <span className="pp-ledger-stat">
                        Opening: <strong>৳ {fmtMoney(ledger.openingBalance)}</strong>
                      </span>
                      <span className="pp-ledger-stat">
                        Bills: <strong>৳ {fmtMoney(ledger.totalPurchases)}</strong>
                      </span>
                      <span className="pp-ledger-stat pp-text-success">
                        Paid: <strong>৳ {fmtMoney(ledger.totalPaid)}</strong>
                      </span>
                      <span
                        className={`pp-ledger-stat ${
                          ledger.closingBalance > 0.01
                            ? 'pp-text-danger'
                            : 'pp-text-success'
                        }`}
                      >
                        {ledger.closingBalance < -0.005 ? 'Advance:' : 'Balance Due:'}{' '}
                        <strong>৳ {fmtMoney(Math.abs(ledger.closingBalance))}</strong>
                      </span>
                    </div>
                  </div>
                  <div className="pp-ledger-actions">
                    <button
                      type="button"
                      className="pp-btn-secondary pp-btn-sm"
                      onClick={() => openLedgerPreview(p, false)}
                    >
                      <Eye size={14} /> Preview
                    </button>
                    <button
                      type="button"
                      className="pp-btn-secondary pp-btn-sm"
                      onClick={() => openLedgerPreview(p, true)}
                    >
                      <Printer size={14} /> Print
                    </button>
                    <button
                      type="button"
                      className="pp-btn-secondary pp-btn-sm"
                      onClick={() => handleDownloadLedgerPdf(ledger)}
                    >
                      <Download size={14} /> PDF
                    </button>
                    <button
                      type="button"
                      className="pp-btn-secondary pp-btn-sm"
                      onClick={() => openTxnModal(p, 'purchase')}
                    >
                      <Plus size={14} /> Bill
                    </button>
                    <button
                      type="button"
                      className="pp-btn-primary pp-btn-sm"
                      style={{ width: 'auto' }}
                      onClick={() => openTxnModal(p, 'payment')}
                    >
                      <Wallet size={14} /> Pay
                    </button>
                  </div>
                </div>

                <div className="pp-table-wrap">
                  <table className="pp-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>Bill / Description</th>
                        <th>Method</th>
                        <th className="pp-num">Bill (৳)</th>
                        <th className="pp-num">Paid (৳)</th>
                        <th className="pp-num">Balance (৳)</th>
                        <th className="pp-num"></th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="pp-ledger-row-special">
                        <td>{ledger.startDate || '—'}</td>
                        <td>OPENING</td>
                        <td>Opening Balance Brought Forward</td>
                        <td>—</td>
                        <td className="pp-num">—</td>
                        <td className="pp-num">—</td>
                        <td className="pp-num">
                          {ledger.openingBalance < -0.005 ? '- ' : ''}৳{' '}
                          {fmtMoney(Math.abs(ledger.openingBalance))}
                        </td>
                        <td></td>
                      </tr>

                      {ledger.rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            style={{ textAlign: 'center', padding: 14 }}
                          >
                            No purchase or payment entries for {p.name} in this period.
                          </td>
                        </tr>
                      ) : (
                        ledger.rows.map((row) => {
                          const t = row.txn;
                          return (
                            <tr key={t.id}>
                              <td>{t.date}</td>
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
                              <td className="pp-num">
                                {row.billAmount > 0
                                  ? `৳ ${fmtMoney(row.billAmount)}`
                                  : '—'}
                              </td>
                              <td className="pp-num pp-text-success">
                                {row.paymentAmount > 0
                                  ? `৳ ${fmtMoney(row.paymentAmount)}`
                                  : '—'}
                              </td>
                              <td
                                className={`pp-num ${
                                  row.runningBalance > 0.01
                                    ? 'pp-text-danger'
                                    : 'pp-text-success'
                                }`}
                              >
                                <strong>
                                  {row.runningBalance < -0.005 ? '- ' : ''}৳{' '}
                                  {fmtMoney(Math.abs(row.runningBalance))}
                                </strong>
                              </td>
                              <td className="pp-num">
                                {canDelete && (
                                  <button
                                    type="button"
                                    className="pp-icon-btn"
                                    title="Delete entry"
                                    onClick={async () => {
                                      try {
                                        await deletePurchaseTransaction(t.id);
                                        onSuccess('Transaction deleted.');
                                        await onRefresh();
                                      } catch (err) {
                                        onError(
                                          err instanceof Error
                                            ? err.message
                                            : 'Failed to delete transaction.'
                                        );
                                      }
                                    }}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}

                      <tr className="pp-ledger-row-special">
                        <td>{ledger.endDate || '—'}</td>
                        <td>CLOSING</td>
                        <td>Total / Closing Balance</td>
                        <td>—</td>
                        <td className="pp-num">
                          ৳ {fmtMoney(ledger.totalPurchases)}
                        </td>
                        <td className="pp-num pp-text-success">
                          ৳ {fmtMoney(ledger.totalPaid)}
                        </td>
                        <td
                          className={`pp-num ${
                            ledger.closingBalance > 0.01
                              ? 'pp-text-danger'
                              : 'pp-text-success'
                          }`}
                        >
                          {ledger.closingBalance < -0.005 ? '- ' : ''}৳{' '}
                          {fmtMoney(Math.abs(ledger.closingBalance))}
                        </td>
                        <td></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewLedgerDoc && (
        <SupplierLedgerPreviewModal
          ledger={previewLedgerDoc.ledger}
          autoPrint={previewLedgerDoc.autoPrint}
          onClose={() => setPreviewLedgerDoc(null)}
          onDownloadPdf={() => handleDownloadLedgerPdf(previewLedgerDoc.ledger)}
        />
      )}
    </div>
  );
};

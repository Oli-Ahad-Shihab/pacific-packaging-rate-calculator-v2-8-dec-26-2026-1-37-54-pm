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
import type { CustomerRecord } from '../../lib/storage';
import {
  createCustomer,
  createCustomerPayment,
  deleteCustomer,
  deleteCustomerPayment,
  updateCustomer,
} from '../../lib/accountsService';
import {
  type AccountCustomer,
  type CustomerPayment,
  type InvoiceRecord,
  LIMITS,
  PAYMENT_METHODS_DIRECT,
  type PaymentMethodDirect,
  type SaleRecord,
  todayIsoDate,
} from '../../lib/accountsTypes';
import {
  buildCustomerLedger,
  type CustomerLedger,
  type CustomerLedgerEntryType,
} from '../../lib/customerLedgerEngine';
import { buildCustomerLedgerPdf } from '../../lib/customerLedgerPdf';
import { CustomerLedgerPreviewModal } from './CustomerLedgerPreviewModal';

const ENTRY_TYPE_META: Record<
  CustomerLedgerEntryType,
  { label: string; badgeClass: string }
> = {
  sale: { label: 'SALE', badgeClass: 'pp-status-partial' },
  sale_payment: { label: 'PAID (SALE)', badgeClass: 'pp-status-paid' },
  payment: { label: 'PAYMENT', badgeClass: 'pp-status-paid' },
};

interface CustomerManagementTabProps {
  customers: AccountCustomer[];
  sales: SaleRecord[];
  payments: CustomerPayment[];
  invoices: InvoiceRecord[];
  localCustomers: CustomerRecord[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
  canDelete?: boolean;
}

const emptyForm = {
  name: '',
  company: '',
  phone: '',
  email: '',
  address: '',
  openingBalance: '0',
  notes: '',
};

export const CustomerManagementTab: React.FC<CustomerManagementTabProps> = ({
  customers,
  sales,
  payments,
  invoices,
  localCustomers,
  onRefresh,
  onError,
  onSuccess,
  canDelete = true,
}) => {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [paymentCustomer, setPaymentCustomer] = useState<AccountCustomer | null>(null);
  const [payDate, setPayDate] = useState(todayIsoDate());
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethodDirect>('Cash');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const [selectedLedgerCustomerId, setSelectedLedgerCustomerId] =
    useState<string>('');
  const [ledgerStartDate, setLedgerStartDate] = useState<string>('');
  const [ledgerEndDate, setLedgerEndDate] = useState<string>('');
  const [previewLedgerDoc, setPreviewLedgerDoc] = useState<{
    ledger: CustomerLedger;
    autoPrint: boolean;
  } | null>(null);
  const ledgerSectionRef = useRef<HTMLDivElement>(null);
  const [importing, setImporting] = useState(false);

  const ledgerByCustomer = useMemo(() => {
    const map = new Map<
      string,
      {
        totalSales: number;
        paidOnSales: number;
        directPayments: number;
        totalInvoiced: number;
        netDue: number;
      }
    >();
    for (const c of customers) {
      map.set(c.id, {
        totalSales: 0,
        paidOnSales: 0,
        directPayments: 0,
        totalInvoiced: 0,
        netDue: c.openingBalance || 0,
      });
    }
    for (const s of sales) {
      const row = map.get(s.customerId);
      if (row) {
        row.totalSales += s.totalAmount;
        row.paidOnSales += s.paidAmount;
      }
    }
    for (const p of payments) {
      const row = map.get(p.customerId);
      if (row) {
        row.directPayments += p.amount;
      }
    }
    for (const inv of invoices) {
      const row = map.get(inv.customerId);
      if (row) {
        row.totalInvoiced += inv.grandTotal;
      }
    }
    for (const c of customers) {
      const row = map.get(c.id)!;
      row.netDue =
        (c.openingBalance || 0) +
        row.totalSales -
        row.paidOnSales -
        row.directPayments;
    }
    return map;
  }, [customers, sales, payments, invoices]);

  const totals = useMemo(() => {
    let receivable = 0;
    let totalCollected = 0;
    let totalSalesValue = 0;
    for (const c of customers) {
      const row = ledgerByCustomer.get(c.id);
      if (row) {
        totalSalesValue += row.totalSales;
        totalCollected += row.paidOnSales + row.directPayments;
        receivable += Math.max(0, row.netDue);
      }
    }
    return { receivable, totalCollected, totalSalesValue };
  }, [customers, ledgerByCustomer]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const importableLocalCustomers = useMemo(() => {
    const existingKeys = new Set(
      customers.map((c) => `${c.name.toLowerCase()}|${c.phone.trim()}`)
    );
    return localCustomers.filter(
      (lc) => !existingKeys.has(`${(lc.name || '').toLowerCase()}|${(lc.phone || '').trim()}`)
    );
  }, [customers, localCustomers]);

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const openEdit = (c: AccountCustomer) => {
    setEditingId(c.id);
    setForm({
      name: c.name,
      company: c.company,
      phone: c.phone,
      email: c.email,
      address: c.address,
      openingBalance: String(c.openingBalance ?? 0),
      notes: c.notes,
    });
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        company: form.company,
        phone: form.phone,
        email: form.email,
        address: form.address,
        openingBalance: Number(form.openingBalance) || 0,
        notes: form.notes,
      };
      if (editingId) {
        await updateCustomer(editingId, payload);
        onSuccess('Customer updated successfully.');
      } else {
        await createCustomer(payload);
        onSuccess('Customer added successfully.');
      }
      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteCustomer(id);
      setConfirmDeleteId(null);
      if (selectedLedgerCustomerId === id) setSelectedLedgerCustomerId('');
      onSuccess('Customer deleted.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete customer.');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentCustomer) return;
    setSaving(true);
    try {
      await createCustomerPayment({
        customerId: paymentCustomer.id,
        customerName: paymentCustomer.name,
        date: payDate,
        amount: Number(payAmount) || 0,
        paymentMethod: payMethod,
        reference: payRef,
        notes: payNotes,
      });
      setPaymentCustomer(null);
      setPayAmount('');
      setPayRef('');
      setPayNotes('');
      onSuccess(`Payment recorded for ${paymentCustomer.name}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setSaving(false);
    }
  };

  const handleImportLocal = async () => {
    if (importableLocalCustomers.length === 0) return;
    setImporting(true);
    try {
      let count = 0;
      for (const lc of importableLocalCustomers.slice(0, 20)) {
        await createCustomer({
          name: lc.name,
          company: lc.company || '',
          phone: lc.phone || '',
          email: '',
          address: lc.address || '',
          openingBalance: 0,
          notes: 'Imported from quotation history',
        });
        count += 1;
      }
      onSuccess(`Imported ${count} customer(s) from quotation history.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to import customers.');
    } finally {
      setImporting(false);
    }
  };

  const selectedCustomer = selectedLedgerCustomerId
    ? customers.find((c) => c.id === selectedLedgerCustomerId) ?? null
    : null;

  const selectedCustomerLedger = useMemo(() => {
    if (!selectedCustomer) return null;
    return buildCustomerLedger(
      selectedCustomer,
      sales,
      payments,
      invoices,
      ledgerStartDate,
      ledgerEndDate
    );
  }, [selectedCustomer, sales, payments, invoices, ledgerStartDate, ledgerEndDate]);

  const openLedgerPreview = (customer: AccountCustomer, autoPrint = false) => {
    const ledger = buildCustomerLedger(
      customer,
      sales,
      payments,
      invoices,
      ledgerStartDate,
      ledgerEndDate
    );
    setPreviewLedgerDoc({ ledger, autoPrint });
  };

  const handleDownloadLedgerPdf = (ledger: CustomerLedger) => {
    const { doc, filename } = buildCustomerLedgerPdf(ledger);
    doc.save(filename);
  };

  const focusCustomerLedger = (customerId: string) => {
    const next = selectedLedgerCustomerId === customerId ? '' : customerId;
    setSelectedLedgerCustomerId(next);
    if (next) {
      window.setTimeout(() => {
        ledgerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  };

  return (
    <div>
      {/* KPI row */}
      <div className="pp-grid-4" style={{ marginBottom: 16 }}>
        <div className="pp-metric">
          <div className="pp-metric-label">Total Customers</div>
          <div className="pp-metric-value">{customers.length}</div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Total Sales</div>
          <div className="pp-metric-value">৳ {fmtMoney(totals.totalSalesValue)}</div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Total Received</div>
          <div className="pp-metric-value">৳ {fmtMoney(totals.totalCollected)}</div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Receivable Due</div>
          <div className="pp-metric-value pp-text-danger">
            ৳ {fmtMoney(totals.receivable)}
          </div>
        </div>
      </div>

      {/* Action bar */}
      <div className="pp-acct-toolbar">
        <div className="pp-search-wrap">
          <Search size={16} />
          <input
            type="text"
            className="pp-input pp-search-input"
            placeholder="Search by company name, contact person, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="pp-acct-toolbar-btns">
          {importableLocalCustomers.length > 0 && (
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              disabled={importing}
              onClick={handleImportLocal}
            >
              <Download size={15} />
              {importing
                ? 'Importing...'
                : `Import Quotations (${importableLocalCustomers.length})`}
            </button>
          )}
          <button
            type="button"
            className="pp-btn-primary pp-btn-sm"
            style={{ width: 'auto' }}
            onClick={openAdd}
          >
            <Plus size={16} /> Add Customer
          </button>
        </div>
      </div>

      {/* Add / Edit Customer Form */}
      {showForm && (
        <form className="pp-card" onSubmit={handleSave} style={{ marginTop: 12 }}>
          <div className="pp-card-header-row">
            <div className="pp-card-title" style={{ margin: 0 }}>
              {editingId ? 'Edit Customer' : 'Add New Customer'}
            </div>
            <button
              type="button"
              className="pp-icon-btn"
              onClick={() => setShowForm(false)}
              aria-label="Close form"
            >
              <X size={16} />
            </button>
          </div>
          <div className="pp-grid-3" style={{ marginTop: 10 }}>
            <div className="pp-field">
              <label className="pp-label">Company Name *</label>
              <input
                required
                maxLength={LIMITS.NAME}
                className="pp-input"
                placeholder="e.g. Rahim Packaging Ltd."
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Contact Person</label>
              <input
                maxLength={LIMITS.COMPANY}
                className="pp-input"
                placeholder="e.g. Mr. Rahim"
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Phone</label>
              <input
                maxLength={LIMITS.PHONE}
                className="pp-input"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Email</label>
              <input
                type="email"
                maxLength={LIMITS.EMAIL}
                className="pp-input"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Opening Receivable Due (৳)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                className="pp-input"
                value={form.openingBalance}
                onChange={(e) =>
                  setForm({ ...form, openingBalance: e.target.value })
                }
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Address</label>
              <input
                maxLength={LIMITS.ADDRESS}
                className="pp-input"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
          </div>
          <div className="pp-field">
            <label className="pp-label">Notes</label>
            <input
              maxLength={LIMITS.NOTES}
              className="pp-input"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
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
              {saving ? 'Saving...' : editingId ? 'Update Customer' : 'Save Customer'}
            </button>
          </div>
        </form>
      )}

      {/* Receive Payment Form */}
      {paymentCustomer && (
        <form
          className="pp-card"
          onSubmit={handleRecordPayment}
          style={{ marginTop: 12, borderColor: 'var(--primary-color)' }}
        >
          <div className="pp-card-header-row">
            <div className="pp-card-title" style={{ margin: 0 }}>
              Receive Payment — {paymentCustomer.name}
            </div>
            <button
              type="button"
              className="pp-icon-btn"
              onClick={() => setPaymentCustomer(null)}
              aria-label="Close payment form"
            >
              <X size={16} />
            </button>
          </div>
          <div className="pp-grid-4" style={{ marginTop: 10 }}>
            <div className="pp-field">
              <label className="pp-label">Date *</label>
              <input
                type="date"
                required
                className="pp-input"
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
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
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Method</label>
              <select
                className="pp-select"
                value={payMethod}
                onChange={(e) =>
                  setPayMethod(e.target.value as PaymentMethodDirect)
                }
              >
                {PAYMENT_METHODS_DIRECT.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="pp-field">
              <label className="pp-label">Reference / TrxID</label>
              <input
                maxLength={LIMITS.REFERENCE}
                className="pp-input"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
              />
            </div>
          </div>
          <div className="pp-field">
            <label className="pp-label">Notes</label>
            <input
              maxLength={LIMITS.DESCRIPTION}
              className="pp-input"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
            />
          </div>
          <div className="pp-form-actions">
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={() => setPaymentCustomer(null)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="pp-btn-primary pp-btn-sm"
              style={{ width: 'auto' }}
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save Payment'}
            </button>
          </div>
        </form>
      )}

      {/* Customers Table */}
      <div className="pp-table-wrap" style={{ marginTop: 12 }}>
        <table className="pp-table">
          <thead>
            <tr>
              <th>Customer</th>
              <th>Phone</th>
              <th className="pp-num">Opening Due</th>
              <th className="pp-num">Total Sales</th>
              <th className="pp-num">Paid</th>
              <th className="pp-num">Net Due</th>
              <th className="pp-num">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 20 }}>
                  {customers.length === 0
                    ? 'No customers yet. Click "Add Customer" to create your first customer.'
                    : 'No customers match your search.'}
                </td>
              </tr>
            ) : (
              filtered.map((c) => {
                const row = ledgerByCustomer.get(c.id)!;
                return (
                  <tr key={c.id}>
                    <td>
                      <button
                        type="button"
                        className="pp-link-btn"
                        title="Open this customer's ledger"
                        onClick={() => focusCustomerLedger(c.id)}
                      >
                        <strong>{c.name}</strong>
                      </button>
                      {c.company && (
                        <div className="pp-caption" style={{ margin: 0 }}>
                          {c.company}
                        </div>
                      )}
                    </td>
                    <td>{c.phone || '—'}</td>
                    <td className="pp-num">৳ {fmtMoney(c.openingBalance)}</td>
                    <td className="pp-num">৳ {fmtMoney(row.totalSales)}</td>
                    <td className="pp-num">
                      ৳ {fmtMoney(row.paidOnSales + row.directPayments)}
                    </td>
                    <td
                      className={`pp-num ${
                        row.netDue > 0.01 ? 'pp-text-danger' : 'pp-text-success'
                      }`}
                    >
                      <strong>৳ {fmtMoney(row.netDue)}</strong>
                    </td>
                    <td className="pp-num">
                      <div className="pp-row-actions">
                        <button
                          type="button"
                          className="pp-icon-btn"
                          title="Preview Customer Ledger"
                          onClick={() => openLedgerPreview(c, false)}
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          type="button"
                          className="pp-icon-btn"
                          title="Receive Payment"
                          onClick={() => {
                            setPaymentCustomer(c);
                            setPayDate(todayIsoDate());
                          }}
                        >
                          <Wallet size={15} />
                        </button>
                        <button
                          type="button"
                          className="pp-icon-btn"
                          title="Edit Customer"
                          onClick={() => openEdit(c)}
                        >
                          <Pencil size={15} />
                        </button>
                        {canDelete && (confirmDeleteId === c.id ? (
                          <>
                            <button
                              type="button"
                              className="pp-btn-danger-sm"
                              onClick={() => handleDelete(c.id)}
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
                            title="Delete Customer"
                            onClick={() => setConfirmDeleteId(c.id)}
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

      {/* Individual Customer Ledger (shown only after selecting a customer) */}
      <div ref={ledgerSectionRef} className="pp-sub-label" style={{ marginTop: 22 }}>
        Customer Ledger
      </div>
      <div className="pp-acct-toolbar" style={{ marginBottom: 12 }}>
        <div className="pp-acct-filters">
          <select
            className="pp-select"
            style={{ width: 280 }}
            value={selectedLedgerCustomerId}
            onChange={(e) => setSelectedLedgerCustomerId(e.target.value)}
          >
            <option value="">Select a customer to view ledger...</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.company ? ` (${c.company})` : ''}
              </option>
            ))}
          </select>
          {selectedLedgerCustomerId && (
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
                  setSelectedLedgerCustomerId('');
                }}
              >
                Clear Selection
              </button>
            </>
          )}
        </div>
      </div>

      {!selectedLedgerCustomerId ? (
        <div className="pp-card" style={{ textAlign: 'center', padding: 20 }}>
          {customers.length === 0
            ? 'No customers yet. Add a customer to start tracking their ledger.'
            : 'Click a customer name in the list above or select one from the dropdown to view their detailed ledger.'}
        </div>
      ) : !selectedCustomerLedger ? (
        <div className="pp-card" style={{ textAlign: 'center', padding: 20 }}>
          Selected customer was not found. Please pick another customer.
        </div>
      ) : (
        <div className="pp-ledger-list">
          <div className="pp-ledger-card">
            <div className="pp-ledger-card-head">
              <div>
                <div className="pp-ledger-card-title">
                  {selectedCustomerLedger.customer.name}
                </div>
                <div className="pp-caption" style={{ margin: '2px 0 0' }}>
                  {[
                    selectedCustomerLedger.customer.company
                      ? `Contact: ${selectedCustomerLedger.customer.company}`
                      : '',
                    selectedCustomerLedger.customer.phone || '',
                    selectedCustomerLedger.customer.email || '',
                    selectedCustomerLedger.rangeLabel !== 'All Dates'
                      ? `Period: ${selectedCustomerLedger.rangeLabel}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Customer Ledger'}
                </div>
                <div className="pp-ledger-stats">
                  <span className="pp-ledger-stat">
                    Opening:{' '}
                    <strong>
                      ৳ {fmtMoney(selectedCustomerLedger.openingBalance)}
                    </strong>
                  </span>
                  <span className="pp-ledger-stat">
                    Sales:{' '}
                    <strong>৳ {fmtMoney(selectedCustomerLedger.totalSales)}</strong>
                  </span>
                  <span className="pp-ledger-stat pp-text-success">
                    Received:{' '}
                    <strong>
                      ৳ {fmtMoney(selectedCustomerLedger.totalReceived)}
                    </strong>
                  </span>
                  <span
                    className={`pp-ledger-stat ${
                      selectedCustomerLedger.closingBalance > 0.01
                        ? 'pp-text-danger'
                        : 'pp-text-success'
                    }`}
                  >
                    {selectedCustomerLedger.closingBalance < -0.005
                      ? 'Advance:'
                      : 'Balance Due:'}{' '}
                    <strong>
                      ৳ {fmtMoney(Math.abs(selectedCustomerLedger.closingBalance))}
                    </strong>
                  </span>
                </div>
              </div>
              <div className="pp-ledger-actions">
                <button
                  type="button"
                  className="pp-btn-secondary pp-btn-sm"
                  onClick={() =>
                    openLedgerPreview(selectedCustomerLedger.customer, false)
                  }
                >
                  <Eye size={14} /> Preview
                </button>
                <button
                  type="button"
                  className="pp-btn-secondary pp-btn-sm"
                  onClick={() =>
                    openLedgerPreview(selectedCustomerLedger.customer, true)
                  }
                >
                  <Printer size={14} /> Print
                </button>
                <button
                  type="button"
                  className="pp-btn-secondary pp-btn-sm"
                  onClick={() => handleDownloadLedgerPdf(selectedCustomerLedger)}
                >
                  <Download size={14} /> PDF
                </button>
                <button
                  type="button"
                  className="pp-btn-primary pp-btn-sm"
                  style={{ width: 'auto' }}
                  onClick={() => {
                    setPaymentCustomer(selectedCustomerLedger.customer);
                    setPayDate(todayIsoDate());
                  }}
                >
                  <Wallet size={14} /> Receive Payment
                </button>
              </div>
            </div>

            <div className="pp-table-wrap">
              <table className="pp-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Ref / Description</th>
                    <th>Method</th>
                    <th className="pp-num">Sale (৳)</th>
                    <th className="pp-num">Received (৳)</th>
                    <th className="pp-num">Balance (৳)</th>
                    <th className="pp-num"></th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="pp-ledger-row-special">
                    <td>{selectedCustomerLedger.startDate || '—'}</td>
                    <td>OPENING</td>
                    <td>Opening Balance Brought Forward</td>
                    <td>—</td>
                    <td className="pp-num">—</td>
                    <td className="pp-num">—</td>
                    <td className="pp-num">
                      {selectedCustomerLedger.openingBalance < -0.005 ? '- ' : ''}৳{' '}
                      {fmtMoney(Math.abs(selectedCustomerLedger.openingBalance))}
                    </td>
                    <td></td>
                  </tr>

                  {selectedCustomerLedger.rows.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: 14 }}>
                        No sales or payment entries for{' '}
                        {selectedCustomerLedger.customer.name} in this period.
                      </td>
                    </tr>
                  ) : (
                    selectedCustomerLedger.rows.map((row) => {
                      const meta = ENTRY_TYPE_META[row.entryType];
                      return (
                        <tr key={row.id}>
                          <td>{row.date}</td>
                          <td>
                            <span className={`pp-status-badge ${meta.badgeClass}`}>
                              {meta.label}
                            </span>
                          </td>
                          <td>
                            {row.reference && <strong>{row.reference}: </strong>}
                            {row.description || '—'}
                          </td>
                          <td>{row.method}</td>
                          <td className="pp-num">
                            {row.saleAmount > 0
                              ? `৳ ${fmtMoney(row.saleAmount)}`
                              : '—'}
                          </td>
                          <td className="pp-num pp-text-success">
                            {row.receivedAmount > 0
                              ? `৳ ${fmtMoney(row.receivedAmount)}`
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
                            {canDelete && row.deletablePaymentId && (
                              <button
                                type="button"
                                className="pp-icon-btn"
                                title="Remove payment"
                                onClick={async () => {
                                  try {
                                    await deleteCustomerPayment(
                                      row.deletablePaymentId!
                                    );
                                    onSuccess('Payment entry removed.');
                                    await onRefresh();
                                  } catch (err) {
                                    onError(
                                      err instanceof Error
                                        ? err.message
                                        : 'Failed to remove payment.'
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
                    <td>{selectedCustomerLedger.endDate || '—'}</td>
                    <td>CLOSING</td>
                    <td>Total / Closing Balance</td>
                    <td>—</td>
                    <td className="pp-num">
                      ৳ {fmtMoney(selectedCustomerLedger.totalSales)}
                    </td>
                    <td className="pp-num pp-text-success">
                      ৳ {fmtMoney(selectedCustomerLedger.totalReceived)}
                    </td>
                    <td
                      className={`pp-num ${
                        selectedCustomerLedger.closingBalance > 0.01
                          ? 'pp-text-danger'
                          : 'pp-text-success'
                      }`}
                    >
                      {selectedCustomerLedger.closingBalance < -0.005 ? '- ' : ''}৳{' '}
                      {fmtMoney(Math.abs(selectedCustomerLedger.closingBalance))}
                    </td>
                    <td></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div className="pp-caption" style={{ margin: 0 }}>
            Net Due = Opening Due + Total Sales − Paid on Sales − Direct Payments.
            (Total invoiced value: ৳{' '}
            {fmtMoney(selectedCustomerLedger.totalInvoiced)})
          </div>
        </div>
      )}

      {previewLedgerDoc && (
        <CustomerLedgerPreviewModal
          ledger={previewLedgerDoc.ledger}
          autoPrint={previewLedgerDoc.autoPrint}
          onClose={() => setPreviewLedgerDoc(null)}
          onDownloadPdf={() => handleDownloadLedgerPdf(previewLedgerDoc.ledger)}
        />
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FilePlus2,
  Lock,
  Plus,
  Printer,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { fmtMoney } from '../../lib/costEngine';
import {
  createInvoice,
  createSale,
  deleteSale,
  recordInvoicePayment,
  recordSalePayment,
} from '../../lib/accountsService';
import {
  type AccountCustomer,
  findMatchingInvoice,
  generateDocNo,
  getSaleInvoiceNo,
  type InvoiceRecord,
  LIMITS,
  PAYMENT_METHODS_ALL,
  type PaymentMethodAll,
  type PaymentStatus,
  round2,
  type SaleRecord,
  saleToInvoice,
  todayIsoDate,
} from '../../lib/accountsTypes';
import { buildInvoicePdf } from '../../lib/invoicePdf';
import { CreateCustomerModal } from './CreateCustomerModal';
import { CustomerCombobox } from './CustomerCombobox';
import { InvoicePreviewModal } from './InvoicePreviewModal';

interface SalesTabProps {
  customers: AccountCustomer[];
  sales: SaleRecord[];
  invoices?: InvoiceRecord[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
  onGoToCustomers: () => void;
  canDelete?: boolean;
  canCreateCustomer?: boolean;
  canCreateInvoice?: boolean;
}

export const SalesTab: React.FC<SalesTabProps> = ({
  customers,
  sales,
  invoices = [],
  onRefresh,
  onError,
  onSuccess,
  onGoToCustomers,
  canDelete = true,
  canCreateCustomer = true,
  canCreateInvoice = true,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncingInvoices, setSyncingInvoices] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [customerId, setCustomerId] = useState('');
  const [customerInput, setCustomerInput] = useState('');
  const [createCustomerOpen, setCreateCustomerOpen] = useState(false);
  const [createCustomerInitialName, setCreateCustomerInitialName] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [date, setDate] = useState(todayIsoDate());
  const [itemSummary, setItemSummary] = useState('');
  const [cartonType, setCartonType] = useState('Master Carton');
  const [quantity, setQuantity] = useState('1000');
  const [unitRate, setUnitRate] = useState('');
  const [paidAmount, setPaidAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodAll>('Cash');
  const [notes, setNotes] = useState('');

  const [paySale, setPaySale] = useState<SaleRecord | null>(null);
  const [addPaid, setAddPaid] = useState('');
  const [addPayMethod, setAddPayMethod] = useState<PaymentMethodAll>('Cash');

  const [previewDoc, setPreviewDoc] = useState<{
    invoice: InvoiceRecord;
    autoPrint: boolean;
  } | null>(null);

  const getSaleInvoice = (sale: SaleRecord): InvoiceRecord => {
    const existing = findMatchingInvoice(sale, invoices);
    if (existing) return existing;
    const customer = customers.find((c) => c.id === sale.customerId) ?? null;
    return saleToInvoice(sale, customer);
  };

  const salesWithoutInvoice = useMemo(() => {
    if (!canCreateInvoice) return [];
    return sales.filter((s) => !findMatchingInvoice(s, invoices));
  }, [sales, invoices, canCreateInvoice]);

  const handleDownloadSalePdf = (invoice: InvoiceRecord) => {
    const { doc, filename } = buildInvoicePdf(invoice);
    doc.save(filename);
  };

  const buildInvoiceInputFromSale = (sale: SaleRecord, customer: AccountCustomer | null) => {
    const draft = saleToInvoice(sale, customer);
    return {
      invoiceNo: draft.invoiceNo,
      invoiceDate: draft.invoiceDate,
      dueDate: draft.dueDate,
      customerId: draft.customerId,
      customerName: draft.customerName,
      customerCompany: draft.customerCompany,
      customerPhone: draft.customerPhone,
      customerAddress: draft.customerAddress,
      items: draft.items,
      discount: draft.discount,
      vatPercent: draft.vatPercent,
      paidAmount: draft.paidAmount,
      notes: draft.notes,
    };
  };

  const handleCreateSingleInvoice = async (sale: SaleRecord) => {
    if (!canCreateInvoice) return;
    if (findMatchingInvoice(sale, invoices)) {
      onSuccess(`Invoice ${getSaleInvoiceNo(sale)} already exists.`);
      return;
    }
    setSyncingInvoices(true);
    try {
      const customer = customers.find((c) => c.id === sale.customerId) ?? null;
      await createInvoice(buildInvoiceInputFromSale(sale, customer));
      onSuccess(`Invoice ${getSaleInvoiceNo(sale)} created in Invoices.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to create invoice.');
    } finally {
      setSyncingInvoices(false);
    }
  };

  const handleCreateMissingInvoices = async () => {
    if (!canCreateInvoice || salesWithoutInvoice.length === 0) return;
    setSyncingInvoices(true);
    let created = 0;
    try {
      for (const s of salesWithoutInvoice) {
        const customer = customers.find((c) => c.id === s.customerId) ?? null;
        await createInvoice(buildInvoiceInputFromSale(s, customer));
        created += 1;
      }
      onSuccess(
        `Created ${created} invoice${created === 1 ? '' : 's'} for existing sales.`
      );
      await onRefresh();
    } catch (err) {
      onError(
        err instanceof Error
          ? `Created ${created} invoice(s) before error: ${err.message}`
          : 'Failed to create some invoices.'
      );
      if (created > 0) await onRefresh();
    } finally {
      setSyncingInvoices(false);
    }
  };

  const computedTotal = useMemo(() => {
    const q = Number(quantity) || 0;
    const r = Number(unitRate) || 0;
    return round2(Math.max(0, q * r));
  }, [quantity, unitRate]);

  const kpis = useMemo(() => {
    let total = 0;
    let paid = 0;
    let due = 0;
    for (const s of sales) {
      total += s.totalAmount;
      paid += s.paidAmount;
      due += s.dueAmount;
    }
    return { total, paid, due, count: sales.length };
  }, [sales]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.customerName.toLowerCase().includes(q) ||
        s.invoiceNo.toLowerCase().includes(q) ||
        s.itemSummary.toLowerCase().includes(q)
      );
    });
  }, [sales, search, statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const typed = customerInput.trim().toLowerCase();
    const customer =
      customers.find((c) => c.id === customerId) ??
      (typed
        ? customers.find((c) => c.name.trim().toLowerCase() === typed)
        : undefined);
    if (!customer) {
      onError(
        canCreateCustomer
          ? 'Please search and select a customer, or click "+ Create New Customer".'
          : 'Please search and select an existing customer.'
      );
      return;
    }
    const finalInvoiceNo = invoiceNo.trim() || generateDocNo('INV');
    const qtyNum = Number(quantity) || 0;
    const rateNum = Number(unitRate) || 0;
    const paidNum = Number(paidAmount) || 0;

    setSaving(true);
    try {
      await createSale({
        customerId: customer.id,
        customerName: customer.name,
        invoiceNo: finalInvoiceNo,
        date,
        itemSummary,
        cartonType,
        quantity: qtyNum,
        unitRate: rateNum,
        totalAmount: computedTotal,
        paidAmount: paidNum,
        paymentMethod,
        notes,
      });

      let invoiceCreated = false;
      let invoiceErrMsg = '';
      if (canCreateInvoice) {
        const alreadyExists = invoices.some(
          (inv) =>
            inv.customerId === customer.id &&
            inv.invoiceNo.trim().toLowerCase() === finalInvoiceNo.toLowerCase()
        );
        if (!alreadyExists) {
          try {
            const description = cartonType
              ? `${cartonType} - ${itemSummary.trim()}`
              : itemSummary.trim();
            const noteParts: string[] = [];
            if (notes.trim()) noteParts.push(notes.trim());
            if (paymentMethod) noteParts.push(`Payment Method: ${paymentMethod}`);
            await createInvoice({
              invoiceNo: finalInvoiceNo,
              invoiceDate: date,
              dueDate: '',
              customerId: customer.id,
              customerName: customer.name,
              customerCompany: customer.company || '',
              customerPhone: customer.phone || '',
              customerAddress: customer.address || '',
              items: [
                {
                  description,
                  quantity: qtyNum,
                  unitPrice: rateNum,
                  amount: computedTotal,
                },
              ],
              discount: 0,
              vatPercent: 0,
              paidAmount: paidNum,
              notes: noteParts.join('\n'),
            });
            invoiceCreated = true;
          } catch (invErr) {
            invoiceErrMsg =
              invErr instanceof Error ? invErr.message : 'Failed to create invoice.';
          }
        }
      }

      setShowForm(false);
      setItemSummary('');
      setInvoiceNo('');
      setUnitRate('');
      setPaidAmount('0');
      setNotes('');
      if (invoiceErrMsg) {
        onError(
          `Sale saved (${finalInvoiceNo}), but invoice could not be created: ${invoiceErrMsg}`
        );
      } else if (invoiceCreated) {
        onSuccess(`Sale & Invoice ${finalInvoiceNo} created successfully.`);
      } else {
        onSuccess('Sale entry saved.');
      }
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save sale.');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paySale) return;
    const addAmt = Number(addPaid) || 0;
    setSaving(true);
    try {
      await recordSalePayment(paySale, addAmt, addPayMethod);
      if (canCreateInvoice) {
        const linkedInvoice = findMatchingInvoice(paySale, invoices);
        if (linkedInvoice && linkedInvoice.status !== 'paid') {
          try {
            await recordInvoicePayment(linkedInvoice, addAmt);
          } catch {
            // Keep sale payment success even if linked invoice update fails
          }
        }
      }
      setPaySale(null);
      setAddPaid('');
      onSuccess('Payment updated on sale.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update payment.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteSale(id);
      setConfirmDeleteId(null);
      onSuccess('Sale deleted.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete sale.');
    }
  };

  return (
    <div>
      {/* KPI row */}
      <div className="pp-grid-4" style={{ marginBottom: 16 }}>
        <div className="pp-metric">
          <div className="pp-metric-label">Total Sales Orders</div>
          <div className="pp-metric-value">{kpis.count}</div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Total Sales Value</div>
          <div className="pp-metric-value">৳ {fmtMoney(kpis.total)}</div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Collected Amount</div>
          <div className="pp-metric-value pp-text-success">
            ৳ {fmtMoney(kpis.paid)}
          </div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Due Receivable</div>
          <div className="pp-metric-value pp-text-danger">
            ৳ {fmtMoney(kpis.due)}
          </div>
        </div>
      </div>

      {/* Action bar */}
      <div className="pp-acct-toolbar">
        <div className="pp-acct-filters">
          <div className="pp-search-wrap">
            <Search size={16} />
            <input
              type="text"
              className="pp-input pp-search-input"
              placeholder="Search sale by customer, invoice no, or item..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="pp-select"
            style={{ width: 150 }}
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | PaymentStatus)
            }
          >
            <option value="all">All Status</option>
            <option value="paid">Paid</option>
            <option value="partial">Partial</option>
            <option value="unpaid">Unpaid</option>
          </select>
        </div>
        <div className="pp-acct-toolbar-btns">
          {canCreateInvoice && salesWithoutInvoice.length > 0 && (
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              disabled={syncingInvoices}
              onClick={() => void handleCreateMissingInvoices()}
            >
              <FilePlus2 size={15} />
              {syncingInvoices
                ? 'Creating Invoices...'
                : `Create Missing Invoices (${salesWithoutInvoice.length})`}
            </button>
          )}
          <button
            type="button"
            className="pp-btn-primary pp-btn-sm"
            style={{ width: 'auto' }}
            onClick={() => {
              if (customerId) {
                const match = customers.find((c) => c.id === customerId);
                setCustomerInput(match ? match.name : '');
              } else {
                setCustomerInput('');
              }
              if (!invoiceNo.trim()) {
                setInvoiceNo(generateDocNo('INV'));
              }
              setShowForm(true);
            }}
          >
            <Plus size={16} /> Add Sale
          </button>
        </div>
      </div>

      {/* Add Sale Form */}
      {showForm && (
        <form className="pp-card" onSubmit={handleCreate} style={{ marginTop: 12 }}>
          <div className="pp-card-header-row">
            <div className="pp-card-title" style={{ margin: 0 }}>
              Record New Sale
            </div>
            <button
              type="button"
              className="pp-icon-btn"
              onClick={() => setShowForm(false)}
            >
              <X size={16} />
            </button>
          </div>
          <div className="pp-grid-3" style={{ marginTop: 10 }}>
            <div className="pp-field">
              <div className="pp-metric-label-row" style={{ marginBottom: 5 }}>
                <label className="pp-label" style={{ margin: 0 }}>
                  Customer *
                </label>
                {canCreateCustomer && (
                  <button
                    type="button"
                    className="pp-metric-reset"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                    onClick={() => {
                      const hasExact = customers.some(
                        (c) =>
                          c.name.trim().toLowerCase() ===
                          customerInput.trim().toLowerCase()
                      );
                      setCreateCustomerInitialName(
                        hasExact ? '' : customerInput.trim()
                      );
                      setCreateCustomerOpen(true);
                    }}
                  >
                    <Plus size={12} /> Create New Customer
                  </button>
                )}
              </div>
              <CustomerCombobox
                customers={customers}
                selectedCustomerId={customerId}
                inputText={customerInput}
                onInputTextChange={setCustomerInput}
                allowCreate={canCreateCustomer}
                onSelectCustomer={(customer) =>
                  setCustomerId(customer ? customer.id : '')
                }
                onOpenCreateModal={(initialName) => {
                  if (!canCreateCustomer) return;
                  setCreateCustomerInitialName(initialName);
                  setCreateCustomerOpen(true);
                }}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Sale Date *</label>
              <input
                type="date"
                required
                className="pp-input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Invoice / Ref No.</label>
              <input
                maxLength={LIMITS.BILL_NO}
                className="pp-input"
                placeholder="Auto-generated if left blank"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Item / Order Summary *</label>
              <input
                required
                maxLength={LIMITS.ITEM_SUMMARY}
                className="pp-input"
                placeholder="e.g. 5 Ply Master Carton 20×16×12"
                value={itemSummary}
                onChange={(e) => setItemSummary(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Carton Type</label>
              <select
                className="pp-select"
                value={cartonType}
                onChange={(e) => setCartonType(e.target.value)}
              >
                <option value="Master Carton">Master Carton</option>
                <option value="Self Lock Carton">Self Lock Carton</option>
                <option value="Snap Bottom Lock">Snap Bottom Lock</option>
                <option value="Custom / Other">Custom / Other</option>
              </select>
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
              <label className="pp-label">Quantity (Cartons) *</label>
              <input
                type="number"
                required
                min={1}
                step="1"
                className="pp-input"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Unit Rate (৳) *</label>
              <input
                type="number"
                required
                min={0}
                step="0.01"
                className="pp-input"
                value={unitRate}
                onChange={(e) => setUnitRate(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Paid Now (৳)</label>
              <input
                type="number"
                min={0}
                max={computedTotal}
                step="0.01"
                className="pp-input"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
              />
            </div>
          </div>
          <div className="pp-alert pp-alert-info" style={{ marginTop: 4 }}>
            Total Sale: <strong>৳ {fmtMoney(computedTotal)}</strong> · Due:{' '}
            <strong>
              ৳ {fmtMoney(Math.max(0, computedTotal - (Number(paidAmount) || 0)))}
            </strong>
          </div>
          <div className="pp-field">
            <label className="pp-label">Notes</label>
            <input
              maxLength={LIMITS.NOTES}
              className="pp-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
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
              {saving ? 'Saving...' : 'Save Sale'}
            </button>
          </div>
        </form>
      )}

      {/* Record Payment on Sale */}
      {paySale && (
        <form
          className="pp-card"
          onSubmit={handleRecordPayment}
          style={{ marginTop: 12, borderColor: 'var(--primary-color)' }}
        >
          <div className="pp-card-header-row">
            <div className="pp-card-title" style={{ margin: 0 }}>
              Add Payment — {paySale.customerName} ({paySale.invoiceNo || paySale.date})
            </div>
            <button
              type="button"
              className="pp-icon-btn"
              onClick={() => setPaySale(null)}
            >
              <X size={16} />
            </button>
          </div>
          <div className="pp-caption">
            Total: ৳ {fmtMoney(paySale.totalAmount)} · Already Paid: ৳{' '}
            {fmtMoney(paySale.paidAmount)} · Remaining Due:{' '}
            <strong>৳ {fmtMoney(paySale.dueAmount)}</strong>
          </div>
          <div className="pp-grid-2" style={{ marginTop: 8 }}>
            <div className="pp-field">
              <label className="pp-label">Additional Payment (৳) *</label>
              <input
                type="number"
                required
                min={0.01}
                max={paySale.dueAmount}
                step="0.01"
                className="pp-input"
                value={addPaid}
                onChange={(e) => setAddPaid(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Payment Method</label>
              <select
                className="pp-select"
                value={addPayMethod}
                onChange={(e) =>
                  setAddPayMethod(e.target.value as PaymentMethodAll)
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
          <div className="pp-form-actions">
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={() => setPaySale(null)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="pp-btn-primary pp-btn-sm"
              style={{ width: 'auto' }}
              disabled={saving}
            >
              {saving ? 'Updating...' : 'Apply Payment'}
            </button>
          </div>
        </form>
      )}

      {/* Sales table */}
      <div className="pp-table-wrap" style={{ marginTop: 12 }}>
        <table className="pp-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Customer</th>
              <th>Item / Qty</th>
              <th className="pp-num">Total</th>
              <th className="pp-num">Paid</th>
              <th className="pp-num">Due</th>
              <th>Status</th>
              <th className="pp-num">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: 20 }}>
                  {sales.length === 0
                    ? 'No sales recorded yet. Click "Add Sale" to get started.'
                    : 'No sales match your filter.'}
                </td>
              </tr>
            ) : (
              filtered.map((s) => (
                <tr key={s.id}>
                  <td>
                    {s.date}
                    {s.invoiceNo && (
                      <div className="pp-caption" style={{ margin: 0 }}>
                        {s.invoiceNo}
                      </div>
                    )}
                  </td>
                  <td>{s.customerName}</td>
                  <td>
                    {s.itemSummary}
                    <div className="pp-caption" style={{ margin: 0 }}>
                      {s.cartonType} · {s.quantity.toLocaleString('en-US')} × ৳{' '}
                      {fmtMoney(s.unitRate)}
                    </div>
                  </td>
                  <td className="pp-num">৳ {fmtMoney(s.totalAmount)}</td>
                  <td className="pp-num">৳ {fmtMoney(s.paidAmount)}</td>
                  <td
                    className={`pp-num ${
                      s.dueAmount > 0.01 ? 'pp-text-danger' : 'pp-text-success'
                    }`}
                  >
                    ৳ {fmtMoney(s.dueAmount)}
                  </td>
                  <td>
                    <span className={`pp-status-badge pp-status-${s.status}`}>
                      {s.status === 'paid' && <Lock size={11} />}
                      {s.status.toUpperCase()}
                    </span>
                  </td>
                  <td className="pp-num">
                    <div className="pp-row-actions">
                      {canCreateInvoice && !findMatchingInvoice(s, invoices) && (
                        <button
                          type="button"
                          className="pp-icon-btn"
                          title="Create Invoice in Invoices tab"
                          disabled={syncingInvoices}
                          onClick={() => void handleCreateSingleInvoice(s)}
                        >
                          <FilePlus2 size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="pp-icon-btn"
                        title="Preview Invoice"
                        onClick={() =>
                          setPreviewDoc({
                            invoice: getSaleInvoice(s),
                            autoPrint: false,
                          })
                        }
                      >
                        <Eye size={15} />
                      </button>
                      <button
                        type="button"
                        className="pp-icon-btn"
                        title="Download PDF Invoice"
                        onClick={() => handleDownloadSalePdf(getSaleInvoice(s))}
                      >
                        <Download size={15} />
                      </button>
                      <button
                        type="button"
                        className="pp-icon-btn"
                        title="Print Invoice"
                        onClick={() =>
                          setPreviewDoc({
                            invoice: getSaleInvoice(s),
                            autoPrint: true,
                          })
                        }
                      >
                        <Printer size={15} />
                      </button>
                      {s.status !== 'paid' && (
                        <button
                          type="button"
                          className="pp-icon-btn"
                          title="Record Payment"
                          onClick={() => {
                            setPaySale(s);
                            setAddPaid(String(s.dueAmount));
                            setAddPayMethod(s.paymentMethod);
                          }}
                        >
                          <Wallet size={15} />
                        </button>
                      )}
                      {canDelete && (confirmDeleteId === s.id ? (
                        <>
                          <button
                            type="button"
                            className="pp-btn-danger-sm"
                            onClick={() => handleDelete(s.id)}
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
                          title="Delete Sale"
                          onClick={() => setConfirmDeleteId(s.id)}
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

      {previewDoc && (
        <InvoicePreviewModal
          invoice={previewDoc.invoice}
          autoPrint={previewDoc.autoPrint}
          onClose={() => setPreviewDoc(null)}
          onDownloadPdf={() => handleDownloadSalePdf(previewDoc.invoice)}
        />
      )}

      {createCustomerOpen && (
        <CreateCustomerModal
          initialName={createCustomerInitialName}
          onClose={() => setCreateCustomerOpen(false)}
          onCreated={async (created) => {
            setCreateCustomerOpen(false);
            setCustomerId(created.id);
            setCustomerInput(created.name);
            onSuccess(`Customer "${created.name}" created and selected.`);
            await onRefresh();
          }}
        />
      )}
    </div>
  );
};

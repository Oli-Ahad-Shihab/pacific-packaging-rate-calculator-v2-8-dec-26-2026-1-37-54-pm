import React, { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  Lock,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { fmtMoney } from '../../lib/costEngine';
import {
  createInvoice,
  deleteInvoice,
  recordInvoicePayment,
} from '../../lib/accountsService';
import {
  type AccountCustomer,
  generateDocNo,
  type InvoiceItem,
  type InvoiceRecord,
  LIMITS,
  type PaymentStatus,
  round2,
  todayIsoDate,
} from '../../lib/accountsTypes';
import { buildInvoicePdf } from '../../lib/invoicePdf';
import { CreateCustomerModal } from './CreateCustomerModal';
import { CustomerCombobox } from './CustomerCombobox';
import { InvoicePreviewModal } from './InvoicePreviewModal';

interface InvoicesTabProps {
  customers: AccountCustomer[];
  invoices: InvoiceRecord[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
  onGoToCustomers: () => void;
  canDelete?: boolean;
  canCreateCustomer?: boolean;
}

interface DraftLine {
  description: string;
  quantity: string;
  unitPrice: string;
}

export const InvoicesTab: React.FC<InvoicesTabProps> = ({
  customers,
  invoices,
  onRefresh,
  onError,
  onSuccess,
  onGoToCustomers,
  canDelete = true,
  canCreateCustomer = true,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [showBuilder, setShowBuilder] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [invoiceNo, setInvoiceNo] = useState(() => generateDocNo('INV'));
  const [invoiceDate, setInvoiceDate] = useState(todayIsoDate());
  const [dueDate, setDueDate] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerInput, setCustomerInput] = useState('');
  const [createCustomerOpen, setCreateCustomerOpen] = useState(false);
  const [createCustomerInitialName, setCreateCustomerInitialName] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([
    { description: '', quantity: '100', unitPrice: '' },
  ]);
  const [discount, setDiscount] = useState('0');
  const [vatPercent, setVatPercent] = useState('0');
  const [paidAmount, setPaidAmount] = useState('0');
  const [notes, setNotes] = useState(
    'Payment due within 7 days from invoice date.'
  );

  const [previewInvoice, setPreviewInvoice] = useState<InvoiceRecord | null>(
    null
  );
  const [payInvoice, setPayInvoice] = useState<InvoiceRecord | null>(null);
  const [addPaid, setAddPaid] = useState('');

  const totalsPreview = useMemo(() => {
    const subtotal = round2(
      lines.reduce(
        (sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0),
        0
      )
    );
    const disc = Math.min(subtotal, Math.max(0, Number(discount) || 0));
    const vatPct = Math.min(100, Math.max(0, Number(vatPercent) || 0));
    const vatAmt = round2(((subtotal - disc) * vatPct) / 100);
    const grandTotal = round2(subtotal - disc + vatAmt);
    const paid = Math.min(grandTotal, Math.max(0, Number(paidAmount) || 0));
    const due = round2(Math.max(0, grandTotal - paid));
    return { subtotal, disc, vatAmt, grandTotal, paid, due };
  }, [lines, discount, vatPercent, paidAmount]);

  const kpis = useMemo(() => {
    let value = 0;
    let paid = 0;
    let due = 0;
    for (const inv of invoices) {
      value += inv.grandTotal;
      paid += inv.paidAmount;
      due += inv.dueAmount;
    }
    return { count: invoices.length, value, paid, due };
  }, [invoices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inv.invoiceNo.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.customerCompany.toLowerCase().includes(q)
      );
    });
  }, [invoices, search, statusFilter]);

  const updateLine = (index: number, patch: Partial<DraftLine>) => {
    setLines((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
    );
  };

  const addLine = () => {
    if (lines.length >= LIMITS.MAX_ITEMS) return;
    setLines((prev) => [
      ...prev,
      { description: '', quantity: '100', unitPrice: '' },
    ]);
  };

  const removeLine = (index: number) => {
    if (lines.length <= 1) return;
    setLines((prev) => prev.filter((_, idx) => idx !== index));
  };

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
    const items: InvoiceItem[] = lines
      .map((l) => {
        const quantity = Number(l.quantity) || 0;
        const unitPrice = Number(l.unitPrice) || 0;
        return {
          description: l.description.trim(),
          quantity,
          unitPrice,
          amount: round2(quantity * unitPrice),
        };
      })
      .filter((i) => i.description.length > 0 && i.quantity > 0);

    if (items.length === 0) {
      onError('Add at least one valid invoice item.');
      return;
    }

    setSaving(true);
    try {
      await createInvoice({
        invoiceNo,
        invoiceDate,
        dueDate,
        customerId: customer.id,
        customerName: customer.name,
        customerCompany: customer.company,
        customerPhone: customer.phone,
        customerAddress: customer.address,
        items,
        discount: Number(discount) || 0,
        vatPercent: Number(vatPercent) || 0,
        paidAmount: Number(paidAmount) || 0,
        notes,
      });
      setShowBuilder(false);
      setInvoiceNo(generateDocNo('INV'));
      setLines([{ description: '', quantity: '100', unitPrice: '' }]);
      setDiscount('0');
      setVatPercent('0');
      setPaidAmount('0');
      onSuccess('Invoice created successfully.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to create invoice.');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payInvoice) return;
    setSaving(true);
    try {
      await recordInvoicePayment(payInvoice, Number(addPaid) || 0);
      setPayInvoice(null);
      setAddPaid('');
      onSuccess('Invoice payment updated.');
      await onRefresh();
    } catch (err) {
      onError(
        err instanceof Error ? err.message : 'Failed to update invoice payment.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = (invoice: InvoiceRecord) => {
    const { doc, filename } = buildInvoicePdf(invoice);
    doc.save(filename);
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteInvoice(id);
      setConfirmDeleteId(null);
      onSuccess('Invoice deleted.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete invoice.');
    }
  };

  return (
    <div>
      {/* KPIs */}
      <div className="pp-grid-4" style={{ marginBottom: 16 }}>
        <div className="pp-metric">
          <div className="pp-metric-label">Total Invoices</div>
          <div className="pp-metric-value">{kpis.count}</div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Total Invoiced</div>
          <div className="pp-metric-value">৳ {fmtMoney(kpis.value)}</div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Collected</div>
          <div className="pp-metric-value pp-text-success">
            ৳ {fmtMoney(kpis.paid)}
          </div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Outstanding Due</div>
          <div className="pp-metric-value pp-text-danger">
            ৳ {fmtMoney(kpis.due)}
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
              placeholder="Search invoice by no, customer, or company..."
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
        <button
          type="button"
          className="pp-btn-primary pp-btn-sm"
          style={{ width: 'auto' }}
          onClick={() => {
            if (customers.length === 0 && !canCreateCustomer) {
              onError('Add a customer first in Customer.');
              onGoToCustomers();
              return;
            }
            if (customerId) {
              const match = customers.find((c) => c.id === customerId);
              setCustomerInput(match ? match.name : '');
            } else {
              setCustomerInput('');
            }
            setInvoiceNo(generateDocNo('INV'));
            setShowBuilder(true);
          }}
        >
          <Plus size={16} /> Create Invoice
        </button>
      </div>

      {/* Invoice Builder */}
      {showBuilder && (
        <form
          className="pp-card"
          onSubmit={handleCreate}
          style={{ marginTop: 12 }}
        >
          <div className="pp-card-header-row">
            <div className="pp-card-title" style={{ margin: 0 }}>
              New Commercial Invoice
            </div>
            <button
              type="button"
              className="pp-icon-btn"
              onClick={() => setShowBuilder(false)}
            >
              <X size={16} />
            </button>
          </div>
          <div className="pp-grid-2" style={{ marginTop: 10 }}>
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
              <label className="pp-label">Invoice No. *</label>
              <input
                required
                maxLength={LIMITS.BILL_NO}
                className="pp-input"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Invoice Date *</label>
              <input
                type="date"
                required
                className="pp-input"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Due Date</label>
              <input
                type="date"
                className="pp-input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="pp-sub-label">Line Items</div>
          {lines.map((line, idx) => {
            const lineTotal = round2(
              (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0)
            );
            return (
              <div key={idx} className="pp-invoice-line">
                <input
                  required
                  maxLength={LIMITS.ITEM_DESC}
                  className="pp-input"
                  placeholder="Item description (e.g. 5 Ply Master Carton)"
                  value={line.description}
                  onChange={(e) =>
                    updateLine(idx, { description: e.target.value })
                  }
                />
                <input
                  type="number"
                  required
                  min={1}
                  step="1"
                  className="pp-input"
                  placeholder="Qty"
                  value={line.quantity}
                  onChange={(e) =>
                    updateLine(idx, { quantity: e.target.value })
                  }
                />
                <input
                  type="number"
                  required
                  min={0}
                  step="0.01"
                  className="pp-input"
                  placeholder="Unit Price (৳)"
                  value={line.unitPrice}
                  onChange={(e) =>
                    updateLine(idx, { unitPrice: e.target.value })
                  }
                />
                <div className="pp-invoice-line-total">৳ {fmtMoney(lineTotal)}</div>
                <button
                  type="button"
                  className="pp-icon-btn"
                  disabled={lines.length <= 1}
                  onClick={() => removeLine(idx)}
                  title="Remove item"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            className="pp-btn-secondary pp-btn-sm"
            onClick={addLine}
            disabled={lines.length >= LIMITS.MAX_ITEMS}
            style={{ marginBottom: 12 }}
          >
            <Plus size={14} /> Add Line Item
          </button>

          <div className="pp-grid-3">
            <div className="pp-field">
              <label className="pp-label">Discount (৳)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                className="pp-input"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">VAT / Tax (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.1"
                className="pp-input"
                value={vatPercent}
                onChange={(e) => setVatPercent(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Paid Amount (৳)</label>
              <input
                type="number"
                min={0}
                max={totalsPreview.grandTotal}
                step="0.01"
                className="pp-input"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
              />
            </div>
          </div>

          <div className="pp-alert pp-alert-info">
            Subtotal: <strong>৳ {fmtMoney(totalsPreview.subtotal)}</strong> ·
            Discount: <strong>৳ {fmtMoney(totalsPreview.disc)}</strong> · VAT:{' '}
            <strong>৳ {fmtMoney(totalsPreview.vatAmt)}</strong> · Grand Total:{' '}
            <strong>৳ {fmtMoney(totalsPreview.grandTotal)}</strong> · Due:{' '}
            <strong>৳ {fmtMoney(totalsPreview.due)}</strong>
          </div>

          <div className="pp-field">
            <label className="pp-label">Notes / Payment Terms</label>
            <textarea
              maxLength={LIMITS.INVOICE_NOTES}
              className="pp-textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="pp-form-actions">
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={() => setShowBuilder(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="pp-btn-primary pp-btn-sm"
              style={{ width: 'auto' }}
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save Invoice'}
            </button>
          </div>
        </form>
      )}

      {/* Apply payment form */}
      {payInvoice && (
        <form
          className="pp-card"
          onSubmit={handleRecordPayment}
          style={{ marginTop: 12, borderColor: 'var(--primary-color)' }}
        >
          <div className="pp-card-header-row">
            <div className="pp-card-title" style={{ margin: 0 }}>
              Record Payment — {payInvoice.invoiceNo} ({payInvoice.customerName})
            </div>
            <button
              type="button"
              className="pp-icon-btn"
              onClick={() => setPayInvoice(null)}
            >
              <X size={16} />
            </button>
          </div>
          <div className="pp-caption">
            Grand Total: ৳ {fmtMoney(payInvoice.grandTotal)} · Paid: ৳{' '}
            {fmtMoney(payInvoice.paidAmount)} · Due:{' '}
            <strong>৳ {fmtMoney(payInvoice.dueAmount)}</strong>
          </div>
          <div className="pp-field" style={{ maxWidth: 280, marginTop: 8 }}>
            <label className="pp-label">Additional Payment (৳) *</label>
            <input
              type="number"
              required
              min={0.01}
              max={payInvoice.dueAmount}
              step="0.01"
              className="pp-input"
              value={addPaid}
              onChange={(e) => setAddPaid(e.target.value)}
            />
          </div>
          <div className="pp-form-actions">
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={() => setPayInvoice(null)}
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

      {/* Invoices table */}
      <div className="pp-table-wrap" style={{ marginTop: 12 }}>
        <table className="pp-table">
          <thead>
            <tr>
              <th>Invoice No.</th>
              <th>Date</th>
              <th>Customer</th>
              <th className="pp-num">Grand Total</th>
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
                  {invoices.length === 0
                    ? 'No invoices yet. Click "Create Invoice" to build your first invoice.'
                    : 'No invoices match your filter.'}
                </td>
              </tr>
            ) : (
              filtered.map((inv) => (
                <tr key={inv.id}>
                  <td>
                    <strong>{inv.invoiceNo}</strong>
                    <div className="pp-caption" style={{ margin: 0 }}>
                      {inv.items.length} item(s)
                    </div>
                  </td>
                  <td>{inv.invoiceDate}</td>
                  <td>
                    {inv.customerName}
                    {inv.customerCompany && (
                      <div className="pp-caption" style={{ margin: 0 }}>
                        {inv.customerCompany}
                      </div>
                    )}
                  </td>
                  <td className="pp-num">৳ {fmtMoney(inv.grandTotal)}</td>
                  <td className="pp-num">৳ {fmtMoney(inv.paidAmount)}</td>
                  <td
                    className={`pp-num ${
                      inv.dueAmount > 0.01 ? 'pp-text-danger' : 'pp-text-success'
                    }`}
                  >
                    ৳ {fmtMoney(inv.dueAmount)}
                  </td>
                  <td>
                    <span className={`pp-status-badge pp-status-${inv.status}`}>
                      {inv.status === 'paid' && <Lock size={11} />}
                      {inv.status.toUpperCase()}
                    </span>
                  </td>
                  <td className="pp-num">
                    <div className="pp-row-actions">
                      <button
                        type="button"
                        className="pp-icon-btn"
                        title="Preview / Print"
                        onClick={() => setPreviewInvoice(inv)}
                      >
                        <Eye size={15} />
                      </button>
                      <button
                        type="button"
                        className="pp-icon-btn"
                        title="Download PDF"
                        onClick={() => handleDownloadPdf(inv)}
                      >
                        <Download size={15} />
                      </button>
                      {inv.status !== 'paid' && (
                        <button
                          type="button"
                          className="pp-icon-btn"
                          title="Record Payment"
                          onClick={() => {
                            setPayInvoice(inv);
                            setAddPaid(String(inv.dueAmount));
                          }}
                        >
                          <Wallet size={15} />
                        </button>
                      )}
                      {canDelete && (confirmDeleteId === inv.id ? (
                        <>
                          <button
                            type="button"
                            className="pp-btn-danger-sm"
                            onClick={() => handleDelete(inv.id)}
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
                          title="Delete Invoice"
                          onClick={() => setConfirmDeleteId(inv.id)}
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

      {previewInvoice && (
        <InvoicePreviewModal
          invoice={previewInvoice}
          onClose={() => setPreviewInvoice(null)}
          onDownloadPdf={() => handleDownloadPdf(previewInvoice)}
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

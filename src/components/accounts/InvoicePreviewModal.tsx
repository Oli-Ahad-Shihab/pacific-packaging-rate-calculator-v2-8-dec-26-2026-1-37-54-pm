import React, { useEffect } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { fmtMoney } from '../../lib/costEngine';
import { amountToWordsBdt, type InvoiceRecord } from '../../lib/accountsTypes';

interface InvoicePreviewModalProps {
  invoice: InvoiceRecord;
  autoPrint?: boolean;
  onClose: () => void;
  onDownloadPdf: () => void;
}

export const InvoicePreviewModal: React.FC<InvoicePreviewModalProps> = ({
  invoice,
  autoPrint = false,
  onClose,
  onDownloadPdf,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!autoPrint) return;
    const timer = window.setTimeout(() => {
      window.print();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [autoPrint]);

  return (
    <div
      className="pp-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Invoice Preview"
      onClick={onClose}
    >
      <div className="pp-modal-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="pp-modal-toolbar pp-no-print">
          <strong>Invoice Preview — {invoice.invoiceNo}</strong>
          <div className="pp-modal-toolbar-actions">
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={() => window.print()}
            >
              <Printer size={15} /> Print
            </button>
            <button
              type="button"
              className="pp-btn-primary pp-btn-sm"
              style={{ width: 'auto' }}
              onClick={onDownloadPdf}
            >
              <Download size={15} /> Download PDF
            </button>
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={onClose}
            >
              <X size={15} /> Close
            </button>
          </div>
        </div>

        <div className="pp-modal-body">
          <div id="pp-printable-invoice" className="pp-quote-sheet">
            <div className="pp-quote-brand">PACIFIC PACKAGING</div>
            <div className="pp-quote-subbrand">COMMERCIAL INVOICE</div>
            <div className="pp-quote-rule" />

            <table className="pp-quote-grid">
              <tbody>
                <tr>
                  <td className="pp-quote-label pp-quote-meta-label">Invoice No.</td>
                  <td>{invoice.invoiceNo}</td>
                  <td className="pp-quote-label pp-quote-meta-label">Invoice Date</td>
                  <td>{invoice.invoiceDate}</td>
                </tr>
                <tr>
                  <td className="pp-quote-label pp-quote-meta-label">Status</td>
                  <td>{invoice.status.toUpperCase()}</td>
                  <td className="pp-quote-label pp-quote-meta-label">Due Date</td>
                  <td>{invoice.dueDate || '—'}</td>
                </tr>
              </tbody>
            </table>

            <div className="pp-quote-section">BILL TO</div>
            <table className="pp-quote-grid">
              <tbody>
                <tr>
                  <td className="pp-quote-label">Company Name</td>
                  <td>{invoice.customerName || '—'}</td>
                  <td className="pp-quote-label">Contact Person</td>
                  <td>{invoice.customerCompany || '—'}</td>
                </tr>
                <tr>
                  <td className="pp-quote-label">Phone</td>
                  <td>{invoice.customerPhone || '—'}</td>
                  <td className="pp-quote-label">Address</td>
                  <td>{invoice.customerAddress || '—'}</td>
                </tr>
              </tbody>
            </table>

            <div className="pp-quote-section">INVOICE ITEMS</div>
            <table className="pp-quote-rate-table">
              <thead>
                <tr>
                  <th style={{ width: '6%', textAlign: 'center' }}>#</th>
                  <th style={{ width: '48%' }}>Description</th>
                  <th style={{ width: '12%', textAlign: 'right' }}>Qty</th>
                  <th style={{ width: '17%', textAlign: 'right' }}>Unit Price (BDT)</th>
                  <th style={{ width: '17%', textAlign: 'right' }}>Amount (BDT)</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item, idx) => (
                  <tr key={idx}>
                    <td style={{ textAlign: 'center' }}>{idx + 1}</td>
                    <td>{item.description}</td>
                    <td style={{ textAlign: 'right' }}>
                      {item.quantity.toLocaleString('en-US')}
                    </td>
                    <td style={{ textAlign: 'right' }}>{fmtMoney(item.unitPrice)}</td>
                    <td style={{ textAlign: 'right' }}>{fmtMoney(item.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
              <table className="pp-quote-grid" style={{ width: 290 }}>
                <tbody>
                  <tr>
                    <td className="pp-quote-label" style={{ width: '48%' }}>Subtotal</td>
                    <td style={{ textAlign: 'right' }}>BDT {fmtMoney(invoice.subtotal)}</td>
                  </tr>
                  {invoice.discount > 0 && (
                    <tr>
                      <td className="pp-quote-label">Discount</td>
                      <td style={{ textAlign: 'right' }}>
                        - BDT {fmtMoney(invoice.discount)}
                      </td>
                    </tr>
                  )}
                  {invoice.vatAmount > 0 && (
                    <tr>
                      <td className="pp-quote-label">VAT ({invoice.vatPercent}%)</td>
                      <td style={{ textAlign: 'right' }}>
                        BDT {fmtMoney(invoice.vatAmount)}
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td
                      className="pp-quote-label pp-quote-meta-label"
                      style={{ color: '#164b8c' }}
                    >
                      Grand Total
                    </td>
                    <td
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        color: '#164b8c',
                        background: '#eaf1f8',
                      }}
                    >
                      BDT {fmtMoney(invoice.grandTotal)}
                    </td>
                  </tr>
                  <tr>
                    <td className="pp-quote-label">Paid Amount</td>
                    <td style={{ textAlign: 'right' }}>BDT {fmtMoney(invoice.paidAmount)}</td>
                  </tr>
                  <tr>
                    <td className="pp-quote-label">Due Amount</td>
                    <td
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        color: invoice.dueAmount > 0 ? '#a51e1e' : '#177233',
                      }}
                    >
                      BDT {fmtMoney(invoice.dueAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div
              style={{
                marginTop: 10,
                fontSize: 12,
                color: '#334155',
                borderTop: '1px solid #d5dee8',
                paddingTop: 8,
              }}
            >
              <strong>In Words:</strong> {amountToWordsBdt(invoice.grandTotal)}
            </div>

            {invoice.notes && invoice.notes.trim() && (
              <>
                <div className="pp-quote-section">NOTES / PAYMENT TERMS</div>
                <div className="pp-quote-notes">{invoice.notes.trim()}</div>
              </>
            )}

            <div className="pp-quote-signs">
              <div>
                <div className="pp-quote-sign-line" />
                <div>
                  <strong>Authorized Signature</strong>
                </div>
                <div>Pacific Packaging</div>
              </div>
              <div>
                <div className="pp-quote-sign-line" />
                <div>
                  <strong>Received By</strong>
                </div>
                <div>Customer Name / Signature</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

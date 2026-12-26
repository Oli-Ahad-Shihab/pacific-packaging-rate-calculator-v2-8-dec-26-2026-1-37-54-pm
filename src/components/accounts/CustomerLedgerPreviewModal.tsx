import React, { useEffect } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { amountToWordsBdt } from '../../lib/accountsTypes';
import { fmtMoney } from '../../lib/costEngine';
import type {
  CustomerLedger,
  CustomerLedgerEntryType,
} from '../../lib/customerLedgerEngine';

interface CustomerLedgerPreviewModalProps {
  ledger: CustomerLedger;
  autoPrint?: boolean;
  onClose: () => void;
  onDownloadPdf: () => void;
}

const TYPE_LABEL: Record<CustomerLedgerEntryType, string> = {
  sale: 'SALE',
  sale_payment: 'PAID (SALE)',
  payment: 'PAYMENT',
};

export const CustomerLedgerPreviewModal: React.FC<
  CustomerLedgerPreviewModalProps
> = ({ ledger, autoPrint = false, onClose, onDownloadPdf }) => {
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

  const closingLabel =
    ledger.closingBalance >= -0.005 ? 'Closing Receivable Due' : 'Advance Balance';

  const formatBal = (val: number) =>
    val < -0.005
      ? `- BDT ${fmtMoney(Math.abs(val))} (Adv)`
      : `BDT ${fmtMoney(Math.abs(val))}`;

  return (
    <div
      className="pp-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Customer Ledger Preview - ${ledger.customer.name}`}
      onClick={onClose}
    >
      <div className="pp-modal-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="pp-modal-toolbar pp-no-print">
          <strong>Customer Ledger — {ledger.customer.name}</strong>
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
          <div id="pp-printable-customer-ledger" className="pp-quote-sheet">
            <div className="pp-quote-brand">PACIFIC PACKAGING</div>
            <div className="pp-quote-subbrand">CUSTOMER LEDGER STATEMENT</div>
            <div className="pp-quote-rule" />

            <table className="pp-quote-grid">
              <tbody>
                <tr>
                  <td className="pp-quote-label pp-quote-meta-label">Company Name</td>
                  <td>
                    <strong>{ledger.customer.name}</strong>
                  </td>
                  <td className="pp-quote-label pp-quote-meta-label">Period</td>
                  <td>{ledger.rangeLabel}</td>
                </tr>
                <tr>
                  <td className="pp-quote-label pp-quote-meta-label">Contact Person</td>
                  <td>{ledger.customer.company || '—'}</td>
                  <td className="pp-quote-label pp-quote-meta-label">Phone</td>
                  <td>{ledger.customer.phone || '—'}</td>
                </tr>
                <tr>
                  <td className="pp-quote-label pp-quote-meta-label">Email</td>
                  <td>{ledger.customer.email || '—'}</td>
                  <td className="pp-quote-label pp-quote-meta-label">Address</td>
                  <td>{ledger.customer.address || '—'}</td>
                </tr>
              </tbody>
            </table>

            <div className="pp-quote-section">LEDGER SUMMARY</div>
            <table className="pp-quote-grid">
              <tbody>
                <tr>
                  <td className="pp-quote-label" style={{ width: '60%' }}>
                    Opening Receivable Balance
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {formatBal(ledger.openingBalance)}
                  </td>
                </tr>
                <tr>
                  <td className="pp-quote-label">Total Sales</td>
                  <td style={{ textAlign: 'right' }}>
                    BDT {fmtMoney(ledger.totalSales)}
                  </td>
                </tr>
                <tr>
                  <td className="pp-quote-label">Paid on Sales</td>
                  <td style={{ textAlign: 'right' }}>
                    BDT {fmtMoney(ledger.totalPaidOnSales)}
                  </td>
                </tr>
                <tr>
                  <td className="pp-quote-label">Direct Payments Received</td>
                  <td style={{ textAlign: 'right' }}>
                    BDT {fmtMoney(ledger.totalDirectPayments)}
                  </td>
                </tr>
                <tr>
                  <td className="pp-quote-label">Total Received</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>
                    BDT {fmtMoney(ledger.totalReceived)}
                  </td>
                </tr>
                <tr>
                  <td
                    className="pp-quote-label pp-quote-meta-label"
                    style={{
                      color: ledger.closingBalance > 0.01 ? '#a51e1e' : '#177233',
                    }}
                  >
                    {closingLabel}
                  </td>
                  <td
                    style={{
                      textAlign: 'right',
                      fontWeight: 700,
                      background: '#eaf1f8',
                      color: ledger.closingBalance > 0.01 ? '#a51e1e' : '#177233',
                    }}
                  >
                    {formatBal(ledger.closingBalance)}
                  </td>
                </tr>
              </tbody>
            </table>

            <div style={{ marginTop: 8, fontSize: 12, color: '#334155' }}>
              <strong>In Words ({closingLabel}):</strong>{' '}
              {amountToWordsBdt(Math.abs(ledger.closingBalance))}
            </div>

            <div className="pp-quote-section">TRANSACTION LEDGER</div>
            <table className="pp-quote-rate-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Ref / Description</th>
                  <th>Method</th>
                  <th style={{ textAlign: 'right' }}>Sale (BDT)</th>
                  <th style={{ textAlign: 'right' }}>Received (BDT)</th>
                  <th style={{ textAlign: 'right' }}>Balance (BDT)</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ background: '#f2f5f8', fontWeight: 700 }}>
                  <td>{ledger.startDate || '—'}</td>
                  <td>OPENING</td>
                  <td>Opening Balance Brought Forward</td>
                  <td>—</td>
                  <td style={{ textAlign: 'right' }}>—</td>
                  <td style={{ textAlign: 'right' }}>—</td>
                  <td style={{ textAlign: 'right' }}>
                    {ledger.openingBalance < -0.005
                      ? `- ${fmtMoney(Math.abs(ledger.openingBalance))}`
                      : fmtMoney(Math.abs(ledger.openingBalance))}
                  </td>
                </tr>

                {ledger.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      style={{ textAlign: 'center', padding: 14, color: '#64748b' }}
                    >
                      No sales or payments recorded in this period.
                    </td>
                  </tr>
                ) : (
                  ledger.rows.map((row) => (
                    <tr key={row.id}>
                      <td>{row.date}</td>
                      <td>{TYPE_LABEL[row.entryType]}</td>
                      <td>
                        {row.reference && <strong>{row.reference}: </strong>}
                        {row.description || '—'}
                      </td>
                      <td>{row.method}</td>
                      <td style={{ textAlign: 'right' }}>
                        {row.saleAmount > 0 ? fmtMoney(row.saleAmount) : '—'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {row.receivedAmount > 0 ? fmtMoney(row.receivedAmount) : '—'}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {row.runningBalance < -0.005
                          ? `- ${fmtMoney(Math.abs(row.runningBalance))}`
                          : fmtMoney(Math.abs(row.runningBalance))}
                      </td>
                    </tr>
                  ))
                )}

                <tr style={{ background: '#eaf1f8', fontWeight: 700 }}>
                  <td>{ledger.endDate || '—'}</td>
                  <td>CLOSING</td>
                  <td>Closing Balance / Total</td>
                  <td>—</td>
                  <td style={{ textAlign: 'right' }}>{fmtMoney(ledger.totalSales)}</td>
                  <td style={{ textAlign: 'right' }}>
                    {fmtMoney(ledger.totalReceived)}
                  </td>
                  <td
                    style={{
                      textAlign: 'right',
                      color: ledger.closingBalance > 0.01 ? '#a51e1e' : '#177233',
                    }}
                  >
                    {ledger.closingBalance < -0.005
                      ? `- ${fmtMoney(Math.abs(ledger.closingBalance))}`
                      : fmtMoney(Math.abs(ledger.closingBalance))}
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="pp-quote-signs">
              <div>
                <div className="pp-quote-sign-line" />
                <div>
                  <strong>Prepared By</strong>
                </div>
                <div>Pacific Packaging Accounts</div>
              </div>
              <div>
                <div className="pp-quote-sign-line" />
                <div>
                  <strong>Customer Signature</strong>
                </div>
                <div>{ledger.customer.name}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

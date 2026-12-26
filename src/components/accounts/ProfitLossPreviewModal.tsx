import React, { useEffect } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { fmtMoney } from '../../lib/costEngine';
import { amountToWordsBdt } from '../../lib/accountsTypes';
import type { ProfitLossReport } from '../../lib/profitLossEngine';

interface ProfitLossPreviewModalProps {
  report: ProfitLossReport;
  autoPrint?: boolean;
  onClose: () => void;
  onDownloadPdf: () => void;
}

const MODE_LABELS: Record<ProfitLossReport['mode'], string> = {
  daily: 'Daily Report',
  weekly: 'Weekly Report',
  monthly: 'Monthly Report',
  yearly: 'Yearly Report',
  custom: 'Custom Date Range',
};

export const ProfitLossPreviewModal: React.FC<ProfitLossPreviewModalProps> = ({
  report,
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

  const netLabel = report.netProfit >= 0 ? 'Net Profit' : 'Net Loss';

  return (
    <div
      className="pp-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Profit and Loss Report Preview"
      onClick={onClose}
    >
      <div className="pp-modal-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="pp-modal-toolbar pp-no-print">
          <strong>Profit &amp; Loss Statement — {report.range.label}</strong>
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
          <div id="pp-printable-profit-loss" className="pp-quote-sheet">
            <div className="pp-quote-brand">PACIFIC PACKAGING</div>
            <div className="pp-quote-subbrand">PROFIT &amp; LOSS STATEMENT</div>
            <div className="pp-quote-rule" />

            <table className="pp-quote-grid">
              <tbody>
                <tr>
                  <td className="pp-quote-label pp-quote-meta-label">Report Type</td>
                  <td>{MODE_LABELS[report.mode]}</td>
                  <td className="pp-quote-label pp-quote-meta-label">Date Range</td>
                  <td>{report.range.label}</td>
                </tr>
                <tr>
                  <td className="pp-quote-label pp-quote-meta-label">Sales Orders</td>
                  <td>{report.salesCount}</td>
                  <td className="pp-quote-label pp-quote-meta-label">Purchase Bills</td>
                  <td>{report.purchaseBillsCount}</td>
                </tr>
              </tbody>
            </table>

            <div className="pp-quote-section">PROFIT / LOSS SUMMARY</div>
            <table className="pp-quote-grid">
              <tbody>
                <tr>
                  <td className="pp-quote-label" style={{ width: '60%' }}>
                    Total Sales (Revenue)
                  </td>
                  <td style={{ textAlign: 'right' }}>BDT {fmtMoney(report.totalSales)}</td>
                </tr>
                <tr>
                  <td className="pp-quote-label">Total Purchases (Bills)</td>
                  <td style={{ textAlign: 'right' }}>
                    BDT {fmtMoney(report.totalPurchases)}
                  </td>
                </tr>
                <tr>
                  <td
                    className="pp-quote-label pp-quote-meta-label"
                    style={{
                      color: report.netProfit >= 0 ? '#177233' : '#a51e1e',
                    }}
                  >
                    {netLabel}
                  </td>
                  <td
                    style={{
                      textAlign: 'right',
                      fontWeight: 700,
                      background: '#eaf1f8',
                      color: report.netProfit >= 0 ? '#177233' : '#a51e1e',
                    }}
                  >
                    {report.netProfit < 0 ? '- ' : ''}BDT{' '}
                    {fmtMoney(Math.abs(report.netProfit))}
                  </td>
                </tr>
                <tr>
                  <td className="pp-quote-label">Profit Margin</td>
                  <td style={{ textAlign: 'right' }}>
                    {report.marginPct !== null ? `${report.marginPct.toFixed(2)}%` : '—'}
                  </td>
                </tr>
              </tbody>
            </table>

            <div
              style={{
                marginTop: 8,
                fontSize: 12,
                color: '#334155',
              }}
            >
              <strong>In Words ({netLabel}):</strong>{' '}
              {amountToWordsBdt(Math.abs(report.netProfit))}
            </div>

            <div className="pp-quote-section">CASH FLOW SUMMARY</div>
            <table className="pp-quote-grid">
              <tbody>
                <tr>
                  <td className="pp-quote-label" style={{ width: '60%' }}>
                    Collected on Sales
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    BDT {fmtMoney(report.cashCollectedOnSales)}
                  </td>
                </tr>
                <tr>
                  <td className="pp-quote-label">Direct Customer Payments</td>
                  <td style={{ textAlign: 'right' }}>
                    BDT {fmtMoney(report.directCustomerPayments)}
                  </td>
                </tr>
                <tr>
                  <td className="pp-quote-label">Total Cash Received</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>
                    BDT {fmtMoney(report.totalCashIn)}
                  </td>
                </tr>
                <tr>
                  <td className="pp-quote-label">Paid to Suppliers</td>
                  <td style={{ textAlign: 'right' }}>
                    BDT {fmtMoney(report.totalCashOut)}
                  </td>
                </tr>
                <tr>
                  <td className="pp-quote-label pp-quote-meta-label">Net Cash Flow</td>
                  <td
                    style={{
                      textAlign: 'right',
                      fontWeight: 700,
                      background: '#eaf1f8',
                      color: report.netCashFlow >= 0 ? '#177233' : '#a51e1e',
                    }}
                  >
                    {report.netCashFlow < 0 ? '- ' : ''}BDT{' '}
                    {fmtMoney(Math.abs(report.netCashFlow))}
                  </td>
                </tr>
              </tbody>
            </table>

            {report.buckets.length > 0 && report.mode !== 'daily' && (
              <>
                <div className="pp-quote-section">
                  {report.bucketUnit === 'month' ? 'MONTHLY BREAKDOWN' : 'DAILY BREAKDOWN'}
                </div>
                <table className="pp-quote-rate-table">
                  <thead>
                    <tr>
                      <th>Period</th>
                      <th style={{ textAlign: 'right' }}>Sales (BDT)</th>
                      <th style={{ textAlign: 'right' }}>Purchases (BDT)</th>
                      <th style={{ textAlign: 'right' }}>Profit / Loss (BDT)</th>
                      <th style={{ textAlign: 'right' }}>Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.buckets.map((b) => (
                      <tr key={b.key}>
                        <td>{b.label}</td>
                        <td style={{ textAlign: 'right' }}>{fmtMoney(b.sales)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtMoney(b.purchases)}</td>
                        <td
                          style={{
                            textAlign: 'right',
                            fontWeight: 700,
                            color: b.profit >= 0 ? '#177233' : '#a51e1e',
                          }}
                        >
                          {b.profit < 0 ? '- ' : ''}
                          {fmtMoney(Math.abs(b.profit))}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {b.marginPct !== null ? `${b.marginPct.toFixed(1)}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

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
                  <strong>Approved By</strong>
                </div>
                <div>Authorized Signature</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

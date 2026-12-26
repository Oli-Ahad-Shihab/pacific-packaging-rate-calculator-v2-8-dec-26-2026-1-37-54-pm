import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Printer,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { fmtMoney } from '../../lib/costEngine';
import {
  type CustomerPayment,
  type PurchaseTransaction,
  type SaleRecord,
  todayIsoDate,
} from '../../lib/accountsTypes';
import {
  addDaysIso,
  addMonthsValue,
  computeProfitLossReport,
  currentMonthValue,
  getPeriodRange,
  type ReportPeriodMode,
} from '../../lib/profitLossEngine';
import { buildProfitLossPdf } from '../../lib/profitLossPdf';
import { ProfitLossPreviewModal } from './ProfitLossPreviewModal';

interface ProfitLossTabProps {
  sales: SaleRecord[];
  purchaseTransactions: PurchaseTransaction[];
  customerPayments: CustomerPayment[];
}

const MODE_OPTIONS: Array<{ id: ReportPeriodMode; label: string }> = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
  { id: 'custom', label: 'Custom Dates' },
];

export const ProfitLossTab: React.FC<ProfitLossTabProps> = ({
  sales,
  purchaseTransactions,
  customerPayments,
}) => {
  const today = todayIsoDate();
  const currentYear = Number(today.slice(0, 4)) || new Date().getFullYear();

  const [mode, setMode] = useState<ReportPeriodMode>('monthly');
  const [selectedDate, setSelectedDate] = useState(today);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthValue());
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [customStart, setCustomStart] = useState(`${today.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState(today);

  const [detailView, setDetailView] = useState<'sales' | 'purchases' | 'cash'>('sales');
  const [previewState, setPreviewState] = useState<{
    open: boolean;
    autoPrint: boolean;
  }>({ open: false, autoPrint: false });

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear, currentYear - 1]);
    for (const s of sales) {
      const y = Number(s.date?.slice(0, 4));
      if (y >= 2000 && y <= 2100) years.add(y);
    }
    for (const t of purchaseTransactions) {
      const y = Number(t.date?.slice(0, 4));
      if (y >= 2000 && y <= 2100) years.add(y);
    }
    for (const p of customerPayments) {
      const y = Number(p.date?.slice(0, 4));
      if (y >= 2000 && y <= 2100) years.add(y);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [sales, purchaseTransactions, customerPayments, currentYear]);

  const range = useMemo(
    () =>
      getPeriodRange(
        mode,
        selectedDate,
        selectedMonth,
        selectedYear,
        customStart,
        customEnd
      ),
    [mode, selectedDate, selectedMonth, selectedYear, customStart, customEnd]
  );

  const report = useMemo(
    () =>
      computeProfitLossReport({
        mode,
        range,
        sales,
        purchaseTransactions,
        customerPayments,
      }),
    [mode, range, sales, purchaseTransactions, customerPayments]
  );

  const maxBarValue = useMemo(() => {
    let max = 0;
    for (const b of report.buckets) {
      if (b.sales > max) max = b.sales;
      if (b.purchases > max) max = b.purchases;
    }
    return max;
  }, [report.buckets]);

  const handleStep = (direction: -1 | 1) => {
    if (mode === 'daily') {
      setSelectedDate((prev) => addDaysIso(prev, direction));
    } else if (mode === 'weekly') {
      setSelectedDate((prev) => addDaysIso(prev, direction * 7));
    } else if (mode === 'monthly') {
      setSelectedMonth((prev) => addMonthsValue(prev, direction));
    } else if (mode === 'yearly') {
      setSelectedYear((prev) => prev + direction);
    }
  };

  const handleJumpToday = () => {
    const nowIso = todayIsoDate();
    setSelectedDate(nowIso);
    setSelectedMonth(currentMonthValue());
    setSelectedYear(Number(nowIso.slice(0, 4)) || currentYear);
    setCustomStart(`${nowIso.slice(0, 7)}-01`);
    setCustomEnd(nowIso);
  };

  const handleDownloadPdf = () => {
    const { doc, filename } = buildProfitLossPdf(report);
    doc.save(filename);
  };

  const isProfit = report.netProfit >= 0;

  return (
    <div>
      {/* Period Selector Card */}
      <div className="pp-card" style={{ marginBottom: 14 }}>
        <div className="pp-pl-header-row">
          <div className="pp-segmented" role="tablist" aria-label="Report Period Mode">
            {MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={mode === opt.id}
                className={`pp-segmented-btn ${mode === opt.id ? 'active' : ''}`}
                onClick={() => setMode(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="pp-acct-toolbar-btns">
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={() => setPreviewState({ open: true, autoPrint: false })}
            >
              <Eye size={15} /> Preview
            </button>
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={() => setPreviewState({ open: true, autoPrint: true })}
            >
              <Printer size={15} /> Print
            </button>
            <button
              type="button"
              className="pp-btn-primary pp-btn-sm"
              style={{ width: 'auto' }}
              onClick={handleDownloadPdf}
            >
              <Download size={15} /> PDF
            </button>
          </div>
        </div>

        <div className="pp-pl-controls">
          {mode !== 'custom' && (
            <button
              type="button"
              className="pp-icon-btn"
              title="Previous period"
              aria-label="Previous period"
              onClick={() => handleStep(-1)}
            >
              <ChevronLeft size={16} />
            </button>
          )}

          {(mode === 'daily' || mode === 'weekly') && (
            <div className="pp-pl-date-field">
              <label className="pp-label" htmlFor="pl-date-input" style={{ margin: 0 }}>
                {mode === 'daily' ? 'Date' : 'Week containing'}
              </label>
              <input
                id="pl-date-input"
                type="date"
                className="pp-input"
                style={{ width: 170 }}
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              />
            </div>
          )}

          {mode === 'monthly' && (
            <div className="pp-pl-date-field">
              <label className="pp-label" htmlFor="pl-month-input" style={{ margin: 0 }}>
                Month
              </label>
              <input
                id="pl-month-input"
                type="month"
                className="pp-input"
                style={{ width: 185 }}
                value={selectedMonth}
                onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
              />
            </div>
          )}

          {mode === 'yearly' && (
            <div className="pp-pl-date-field">
              <label className="pp-label" htmlFor="pl-year-select" style={{ margin: 0 }}>
                Year
              </label>
              <select
                id="pl-year-select"
                className="pp-select"
                style={{ width: 130 }}
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}

          {mode === 'custom' && (
            <div className="pp-pl-custom-range">
              <div className="pp-pl-date-field">
                <label className="pp-label" htmlFor="pl-from-date" style={{ margin: 0 }}>
                  From
                </label>
                <input
                  id="pl-from-date"
                  type="date"
                  className="pp-input"
                  style={{ width: 165 }}
                  value={customStart}
                  onChange={(e) => e.target.value && setCustomStart(e.target.value)}
                />
              </div>
              <div className="pp-pl-date-field">
                <label className="pp-label" htmlFor="pl-to-date" style={{ margin: 0 }}>
                  To
                </label>
                <input
                  id="pl-to-date"
                  type="date"
                  className="pp-input"
                  style={{ width: 165 }}
                  value={customEnd}
                  onChange={(e) => e.target.value && setCustomEnd(e.target.value)}
                />
              </div>
            </div>
          )}

          {mode !== 'custom' && (
            <button
              type="button"
              className="pp-icon-btn"
              title="Next period"
              aria-label="Next period"
              onClick={() => handleStep(1)}
            >
              <ChevronRight size={16} />
            </button>
          )}

          <button
            type="button"
            className="pp-btn-secondary pp-btn-sm"
            onClick={handleJumpToday}
          >
            Today
          </button>

          <span className="pp-caption" style={{ margin: 0 }}>
            Showing: <strong>{report.range.label}</strong>
          </span>
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="pp-grid-4" style={{ marginBottom: 14 }}>
        <div className="pp-metric">
          <div className="pp-metric-label">Total Sales (Revenue)</div>
          <div className="pp-metric-value">৳ {fmtMoney(report.totalSales)}</div>
          <div className="pp-metric-hint">{report.salesCount} sale order(s)</div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Total Purchases (Bills)</div>
          <div className="pp-metric-value">৳ {fmtMoney(report.totalPurchases)}</div>
          <div className="pp-metric-hint">
            {report.purchaseBillsCount} purchase bill(s)
          </div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">
            {isProfit ? 'Net Profit' : 'Net Loss'}
          </div>
          <div
            className={`pp-metric-value ${
              isProfit ? 'pp-text-success' : 'pp-text-danger'
            }`}
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
          >
            {isProfit ? <TrendingUp size={22} /> : <TrendingDown size={22} />}
            <span>
              {isProfit ? '' : '- '}৳ {fmtMoney(Math.abs(report.netProfit))}
            </span>
          </div>
          <div className="pp-metric-hint">
            {report.marginPct !== null
              ? `Margin: ${report.marginPct.toFixed(2)}%`
              : 'No sales in selected period'}
          </div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Net Cash Flow</div>
          <div
            className={`pp-metric-value ${
              report.netCashFlow >= 0 ? 'pp-text-success' : 'pp-text-danger'
            }`}
          >
            {report.netCashFlow < 0 ? '- ' : ''}৳{' '}
            {fmtMoney(Math.abs(report.netCashFlow))}
          </div>
          <div className="pp-metric-hint">
            In: ৳ {fmtMoney(report.totalCashIn)} · Out: ৳ {fmtMoney(report.totalCashOut)}
          </div>
        </div>
      </div>

      {/* Cash Flow Snapshot */}
      <div className="pp-card" style={{ marginBottom: 14 }}>
        <div className="pp-card-header-row" style={{ flexWrap: 'wrap' }}>
          <div className="pp-card-title" style={{ margin: 0 }}>
            Cash Flow &amp; Receivables Snapshot
          </div>
          <div className="pp-caption" style={{ margin: 0 }}>
            Profit / Loss = Total Sales − Total Purchase Bills in selected dates
          </div>
        </div>
        <div className="pp-grid-4" style={{ marginTop: 10 }}>
          <div>
            <div className="pp-caption" style={{ margin: 0 }}>
              Collected on Sales
            </div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              ৳ {fmtMoney(report.cashCollectedOnSales)}
            </div>
          </div>
          <div>
            <div className="pp-caption" style={{ margin: 0 }}>
              Direct Customer Payments
            </div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              ৳ {fmtMoney(report.directCustomerPayments)}
            </div>
          </div>
          <div>
            <div className="pp-caption" style={{ margin: 0 }}>
              Paid to Suppliers
            </div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              ৳ {fmtMoney(report.totalCashOut)}
            </div>
          </div>
          <div>
            <div className="pp-caption" style={{ margin: 0 }}>
              Due on Period Sales
            </div>
            <div
              className={
                report.totalReceivableInPeriod > 0.01 ? 'pp-text-danger' : 'pp-text-success'
              }
              style={{ fontWeight: 700, fontSize: 16 }}
            >
              ৳ {fmtMoney(report.totalReceivableInPeriod)}
            </div>
          </div>
        </div>
      </div>

      {/* Visual Breakdown Table (Weekly / Monthly / Yearly / Custom) */}
      {mode !== 'daily' && (
        <div className="pp-card" style={{ marginBottom: 14 }}>
          <div className="pp-card-header-row" style={{ marginBottom: 8, flexWrap: 'wrap' }}>
            <div className="pp-card-title" style={{ margin: 0 }}>
              {report.bucketUnit === 'month' ? 'Monthly Breakdown' : 'Daily Breakdown'}
            </div>
            <div className="pp-pl-legend">
              <span>
                <i className="pp-pl-dot pp-pl-dot-sales" /> Sales
              </span>
              <span>
                <i className="pp-pl-dot pp-pl-dot-purchase" /> Purchases
              </span>
            </div>
          </div>

          {report.buckets.length === 0 ? (
            <div className="pp-caption" style={{ textAlign: 'center', padding: 14 }}>
              No sales or purchase activity recorded in {report.range.label}.
            </div>
          ) : (
            <div className="pp-table-wrap" style={{ margin: 0 }}>
              <table className="pp-table">
                <thead>
                  <tr>
                    <th>Period</th>
                    <th style={{ width: '28%' }}>Sales vs Purchases</th>
                    <th className="pp-num">Sales</th>
                    <th className="pp-num">Purchases</th>
                    <th className="pp-num">Profit / Loss</th>
                    <th className="pp-num">Margin</th>
                  </tr>
                </thead>
                <tbody>
                  {report.buckets.map((b) => {
                    const salesPct =
                      maxBarValue > 0 ? Math.round((b.sales / maxBarValue) * 100) : 0;
                    const purchPct =
                      maxBarValue > 0 ? Math.round((b.purchases / maxBarValue) * 100) : 0;
                    return (
                      <tr key={b.key}>
                        <td style={{ whiteSpace: 'nowrap' }}>{b.label}</td>
                        <td>
                          <div className="pp-pl-bars">
                            <div
                              className="pp-pl-bar pp-pl-bar-sales"
                              style={{ width: `${salesPct}%` }}
                              title={`Sales: ৳ ${fmtMoney(b.sales)}`}
                            />
                            <div
                              className="pp-pl-bar pp-pl-bar-purchase"
                              style={{ width: `${purchPct}%` }}
                              title={`Purchases: ৳ ${fmtMoney(b.purchases)}`}
                            />
                          </div>
                        </td>
                        <td className="pp-num">৳ {fmtMoney(b.sales)}</td>
                        <td className="pp-num">৳ {fmtMoney(b.purchases)}</td>
                        <td
                          className={`pp-num ${
                            b.profit > 0
                              ? 'pp-text-success'
                              : b.profit < 0
                              ? 'pp-text-danger'
                              : ''
                          }`}
                        >
                          <strong>
                            {b.profit < 0 ? '- ' : ''}৳ {fmtMoney(Math.abs(b.profit))}
                          </strong>
                        </td>
                        <td className="pp-num">
                          {b.marginPct !== null ? `${b.marginPct.toFixed(1)}%` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Detailed Entries */}
      <div className="pp-card">
        <div className="pp-card-header-row" style={{ flexWrap: 'wrap', marginBottom: 10 }}>
          <div className="pp-card-title" style={{ margin: 0 }}>
            Transactions in Selected Period
          </div>
          <div className="pp-segmented" role="group" aria-label="Transaction Details">
            <button
              type="button"
              className={`pp-segmented-btn ${detailView === 'sales' ? 'active' : ''}`}
              onClick={() => setDetailView('sales')}
            >
              Sales ({report.salesInPeriod.length})
            </button>
            <button
              type="button"
              className={`pp-segmented-btn ${detailView === 'purchases' ? 'active' : ''}`}
              onClick={() => setDetailView('purchases')}
            >
              Purchases ({report.purchasesInPeriod.length})
            </button>
            <button
              type="button"
              className={`pp-segmented-btn ${detailView === 'cash' ? 'active' : ''}`}
              onClick={() => setDetailView('cash')}
            >
              Cash Entries (
              {report.customerPaymentsInPeriod.length +
                report.supplierPaymentsInPeriod.length}
              )
            </button>
          </div>
        </div>

        {detailView === 'sales' && (
          <div className="pp-table-wrap" style={{ margin: 0 }}>
            <table className="pp-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Customer / Company</th>
                  <th>Item / Ref</th>
                  <th className="pp-num">Total</th>
                  <th className="pp-num">Paid</th>
                  <th className="pp-num">Due</th>
                </tr>
              </thead>
              <tbody>
                {report.salesInPeriod.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 18 }}>
                      No sales recorded in {report.range.label}.
                    </td>
                  </tr>
                ) : (
                  report.salesInPeriod.map((s) => (
                    <tr key={s.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{s.date}</td>
                      <td>{s.customerName}</td>
                      <td>
                        {s.invoiceNo && <strong>{s.invoiceNo}: </strong>}
                        {s.itemSummary}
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
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {detailView === 'purchases' && (
          <div className="pp-table-wrap" style={{ margin: 0 }}>
            <table className="pp-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Supplier</th>
                  <th>Bill / Description</th>
                  <th>Method</th>
                  <th className="pp-num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {report.purchasesInPeriod.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: 18 }}>
                      No purchase bills recorded in {report.range.label}.
                    </td>
                  </tr>
                ) : (
                  report.purchasesInPeriod.map((t) => (
                    <tr key={t.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{t.date}</td>
                      <td>{t.partyName}</td>
                      <td>
                        {t.billNo && <strong>{t.billNo}: </strong>}
                        {t.description || '—'}
                      </td>
                      <td>{t.paymentMethod}</td>
                      <td className="pp-num">৳ {fmtMoney(t.amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {detailView === 'cash' && (
          <div className="pp-table-wrap" style={{ margin: 0 }}>
            <table className="pp-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Party</th>
                  <th>Direction</th>
                  <th>Method / Ref</th>
                  <th className="pp-num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {report.customerPaymentsInPeriod.length === 0 &&
                report.supplierPaymentsInPeriod.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: 18 }}>
                      No direct customer or supplier cash payments recorded in{' '}
                      {report.range.label}.
                    </td>
                  </tr>
                ) : (
                  [
                    ...report.customerPaymentsInPeriod.map((p) => ({
                      id: `c-${p.id}`,
                      date: p.date,
                      party: p.customerName,
                      dir: 'IN' as const,
                      detail: [p.paymentMethod, p.reference, p.notes]
                        .filter(Boolean)
                        .join(' · '),
                      amount: p.amount,
                    })),
                    ...report.supplierPaymentsInPeriod.map((t) => ({
                      id: `s-${t.id}`,
                      date: t.date,
                      party: t.partyName,
                      dir: 'OUT' as const,
                      detail: [t.paymentMethod, t.billNo, t.description]
                        .filter(Boolean)
                        .join(' · '),
                      amount: t.amount,
                    })),
                  ]
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((row) => (
                      <tr key={row.id}>
                        <td style={{ whiteSpace: 'nowrap' }}>{row.date}</td>
                        <td>{row.party}</td>
                        <td>
                          <span
                            className={`pp-status-badge ${
                              row.dir === 'IN' ? 'pp-status-paid' : 'pp-status-partial'
                            }`}
                          >
                            {row.dir === 'IN' ? 'RECEIVED' : 'PAID OUT'}
                          </span>
                        </td>
                        <td>{row.detail || '—'}</td>
                        <td
                          className={`pp-num ${
                            row.dir === 'IN' ? 'pp-text-success' : 'pp-text-danger'
                          }`}
                        >
                          {row.dir === 'IN' ? '+ ' : '- '}৳ {fmtMoney(row.amount)}
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {previewState.open && (
        <ProfitLossPreviewModal
          report={report}
          autoPrint={previewState.autoPrint}
          onClose={() => setPreviewState({ open: false, autoPrint: false })}
          onDownloadPdf={handleDownloadPdf}
        />
      )}
    </div>
  );
};

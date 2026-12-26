import React, { useMemo, useState, useEffect } from 'react';
import type { CalculationResult, MeasureUnit } from '../lib/costEngine';
import {
  calculatePaperConsumptionKg,
  convertFromMm,
  fmtMeasure,
  fmtMoney,
  UNIT_LABEL,
} from '../lib/costEngine';
import type { CustomerRecord } from '../lib/storage';
import { buildQuotationPdf } from '../lib/quotationPdf';
import { CustomerCombobox } from './CustomerCombobox';
import { QuotationPreviewModal } from './QuotationPreviewModal';

interface CostResultSectionProps {
  result: CalculationResult;
  customers: CustomerRecord[];
  onSaveQuotation: (params: {
    name: string;
    company: string;
    phone: string;
    address: string;
    quoteNo: string;
    quoteDate: string;
    amount: number;
    pdfBase64: string;
    filename: string;
  }) => void;
}

function getTodayIso(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function isoToDdMmYyyy(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getDefaultQuoteNo(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `PP-${yyyy}${mm}${dd}-001`;
}

export const CostResultSection: React.FC<CostResultSectionProps> = ({
  result,
  customers,
  onSaveQuotation,
}) => {
  const [cartonDescription, setCartonDescription] = useState(
    `${result.ply} Ply ${result.carton_type_label}`
  );
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [quotationNo, setQuotationNo] = useState(getDefaultQuoteNo);
  const [quotationDateIso, setQuotationDateIso] = useState(getTodayIso);
  const [validity, setValidity] = useState('7 days');
  const [notes, setNotes] = useState(
    'Price is based on the specifications and quantity mentioned above. Any change in specification or quantity may affect the price.'
  );
  const [manualCartonRate, setManualCartonRate] = useState<string>(() =>
    result.total_cost_per_sheet.toFixed(2)
  );
  const [previewOpen, setPreviewOpen] = useState(false);

  // Sync default description when ply or carton type changes if user hasn't customized it
  useEffect(() => {
    setCartonDescription((prev) =>
      /^\d+\s+Ply\s+(Corrugated Carton|Master Carton|Self Lock Carton|Snap Bottom Lock)$/i.test(
        prev.trim()
      )
        ? `${result.ply} Ply ${result.carton_type_label}`
        : prev
    );
  }, [result.ply, result.carton_type_label]);

  // Sync editable quotation rate whenever a fresh calculation result arrives
  useEffect(() => {
    setManualCartonRate(result.total_cost_per_sheet.toFixed(2));
  }, [result]);

  const parsedRate = Number(manualCartonRate);
  const defaultRoundedRate = Number(result.total_cost_per_sheet.toFixed(2));
  const hasValidManualInput =
    manualCartonRate.trim() !== '' && Number.isFinite(parsedRate) && parsedRate >= 0;
  const isCustomRate =
    hasValidManualInput && Math.abs(parsedRate - defaultRoundedRate) > 0.0001;
  const effectiveCartonRate = isCustomRate ? parsedRate : result.total_cost_per_sheet;
  const effectiveQuotationTotal = isCustomRate
    ? effectiveCartonRate * result.quantity
    : result.total_job_cost;

  const paperKg = useMemo(() => calculatePaperConsumptionKg(result), [result]);

  const nameOptions = useMemo(
    () =>
      Array.from(
        new Set(customers.map((c) => (c.name || '').trim()).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })),
    [customers]
  );

  const phoneOptions = useMemo(
    () =>
      Array.from(
        new Set(customers.map((c) => (c.phone || '').trim()).filter(Boolean))
      ).sort(),
    [customers]
  );

  const handleSelectName = (selectedName: string) => {
    const match = customers.find(
      (c) => (c.name || '').trim().toLowerCase() === selectedName.trim().toLowerCase()
    );
    if (match) {
      setCustomerPhone(match.phone || '');
      setCompanyName(match.company || '');
      setCustomerAddress(match.address || '');
    }
  };

  const handleSelectPhone = (selectedPhone: string) => {
    const match = customers.find(
      (c) => (c.phone || '').trim() === selectedPhone.trim()
    );
    if (match) {
      setCustomerName(match.name || '');
      setCompanyName(match.company || '');
      setCustomerAddress(match.address || '');
    }
  };

  const handleDownloadPdf = () => {
    const formattedDate = isoToDdMmYyyy(quotationDateIso);
    const { doc, base64, filename } = buildQuotationPdf({
      result,
      customerName: customerName.trim(),
      companyName: companyName.trim(),
      address: customerAddress.trim(),
      phone: customerPhone.trim(),
      quotationNo: quotationNo.trim(),
      quotationDate: formattedDate,
      validity: validity.trim(),
      notes,
      cartonDescription,
      customCartonRate: isCustomRate ? effectiveCartonRate : undefined,
    });

    doc.save(filename);

    onSaveQuotation({
      name: customerName.trim(),
      company: companyName.trim(),
      phone: customerPhone.trim(),
      address: customerAddress.trim(),
      quoteNo: quotationNo.trim(),
      quoteDate: formattedDate,
      amount: effectiveQuotationTotal,
      pdfBase64: base64,
      filename,
    });
  };

  const handlePrint = () => {
    setPreviewOpen(true);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  return (
    <>
      <h2 id="cost-result" className="pp-h2">
        8. Cost Result
      </h2>
      {result.cartons_across >= 2 && (
        <div className="pp-alert pp-alert-info">
          <strong>Single Carton Price shown below:</strong> {result.cartons_across}{' '}
          cartons fit across the Rill Size, so full-board paper, working, and extra
          costs are divided by {result.cartons_across}.
        </div>
      )}
      {result.cartons_across >= 2 && (
        <div className="pp-sub-label">Single Carton Cost</div>
      )}
      <div className="pp-grid-4">
        <div className="pp-metric">
          <div className="pp-metric-label">Board Cost / Carton</div>
          <div className="pp-metric-value">
            ৳ {fmtMoney(result.board_cost_per_sheet)}
          </div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Working Cost / Carton</div>
          <div className="pp-metric-value">
            ৳ {fmtMoney(result.working_cost_per_sheet)}
          </div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Extra Cost / Carton</div>
          <div className="pp-metric-value">
            ৳ {fmtMoney(result.extra_cost_per_sheet)}
          </div>
        </div>
        <div className="pp-metric pp-metric-editable">
          <div className="pp-metric-label-row">
            <label htmlFor="result-carton-rate-input" className="pp-metric-label">
              {result.cartons_across >= 2
                ? 'Single Carton Price'
                : 'Total Cost / Carton'}
            </label>
            {isCustomRate && (
              <button
                type="button"
                className="pp-metric-reset"
                onClick={() =>
                  setManualCartonRate(result.total_cost_per_sheet.toFixed(2))
                }
              >
                Reset
              </button>
            )}
          </div>
          <div className="pp-metric-input-wrap">
            <span className="pp-metric-currency">৳</span>
            <input
              id="result-carton-rate-input"
              type="number"
              step="0.01"
              min="0"
              className="pp-metric-input"
              aria-label="Adjust Total Cost per Carton for Quotation"
              title="Click to adjust the rate used in the quotation"
              value={manualCartonRate}
              onChange={(e) => setManualCartonRate(e.target.value)}
              onBlur={() => {
                if (hasValidManualInput) {
                  setManualCartonRate(Math.max(0, parsedRate).toFixed(2));
                } else {
                  setManualCartonRate(result.total_cost_per_sheet.toFixed(2));
                }
              }}
            />
          </div>
          <div className="pp-metric-hint">
            {isCustomRate
              ? `Adjusted (Default: ৳ ${fmtMoney(result.total_cost_per_sheet)})`
              : 'Editable for quotation'}
          </div>
        </div>
      </div>

      {result.cartons_across >= 2 && (
        <>
          <div className="pp-sub-label">
            Full Board Cost ({result.cartons_across} Cartons)
          </div>
          <div className="pp-grid-4">
            <div className="pp-metric">
              <div className="pp-metric-label">Paper Cost / Full Board</div>
              <div className="pp-metric-value">
                ৳ {fmtMoney(result.board_cost_per_full_board)}
              </div>
            </div>
            <div className="pp-metric">
              <div className="pp-metric-label">Working Cost / Full Board</div>
              <div className="pp-metric-value">
                ৳ {fmtMoney(result.working_cost_per_full_board)}
              </div>
            </div>
            <div className="pp-metric">
              <div className="pp-metric-label">Extra Cost / Full Board</div>
              <div className="pp-metric-value">
                ৳ {fmtMoney(result.extra_cost_per_full_board)}
              </div>
            </div>
            <div className="pp-metric">
              <div className="pp-metric-label">Total Cost / Full Board</div>
              <div className="pp-metric-value">
                ৳ {fmtMoney(result.total_cost_per_full_board)}
              </div>
            </div>
          </div>
        </>
      )}

      <div className="pp-metric pp-result-total">
        <div className="pp-metric-label">
          Total Order Cost{isCustomRate ? ' (Quotation Total)' : ''}
        </div>
        <div className="pp-metric-value">
          ৳ {fmtMoney(effectiveQuotationTotal)}
        </div>
        {isCustomRate && (
          <div className="pp-metric-hint">
            Calculated default: ৳ {fmtMoney(result.total_job_cost)}
          </div>
        )}
      </div>

      <p className="pp-board-summary">
        <strong>Cutting Size × Rill Size:</strong>{' '}
        {fmtMeasure(result.board_length_display)} ×{' '}
        {fmtMeasure(result.board_width_display)} {result.unit} (
        {fmtMeasure(result.sheet_length_mm)} × {fmtMeasure(result.sheet_width_mm)} mm)
      </p>

      {(() => {
        const otherUnits = (['Inch', 'CM', 'MM'] as MeasureUnit[]).filter(
          (u) => u !== result.unit
        );
        const unitLabel = UNIT_LABEL[result.unit];
        const fmtU = (mmVal: number, u: MeasureUnit) =>
          `${fmtMeasure(convertFromMm(mmVal, u))} ${UNIT_LABEL[u]}`;
        return (
          <div className="pp-card" style={{ marginTop: 12 }}>
            <div className="pp-card-title">Board Calculation Summary</div>
            <div className="pp-grid-3" style={{ marginBottom: 10 }}>
              <div>
                <div className="pp-metric-label">Carton Type</div>
                <strong>{result.carton_type_label}</strong>
              </div>
              <div>
                <div className="pp-metric-label">Ply</div>
                <strong>{result.ply} Ply</strong>
              </div>
              <div>
                <div className="pp-metric-label">Cartons Across</div>
                <strong>{result.cartons_across}</strong>
              </div>
            </div>

            <div className="pp-grid-2" style={{ marginBottom: 10 }}>
              <div>
                <div className="pp-metric-label">
                  Final Cutting Size / Board Length
                  {result.manual_override ? ' (Manual)' : ''}
                </div>
                <div className="pp-metric-value" style={{ fontSize: 22 }}>
                  {fmtMeasure(result.board_length_display)} {unitLabel}
                </div>
                <div className="pp-caption" style={{ margin: 0 }}>
                  {otherUnits
                    .map((u) => fmtU(result.sheet_length_mm, u))
                    .join(' · ')}
                </div>
              </div>
              <div>
                <div className="pp-metric-label">
                  Final Rill Size / Board Width
                  {result.manual_override ? ' (Manual)' : ''}
                </div>
                <div className="pp-metric-value" style={{ fontSize: 22 }}>
                  {fmtMeasure(result.board_width_display)} {unitLabel}
                </div>
                <div className="pp-caption" style={{ margin: 0 }}>
                  {otherUnits
                    .map((u) => fmtU(result.sheet_width_mm, u))
                    .join(' · ')}
                </div>
              </div>
            </div>

            <div className="pp-table-wrap" style={{ marginBottom: 0 }}>
              <table className="pp-table">
                <tbody>
                  <tr>
                    <td>Auto Cutting Size / Board Length</td>
                    <td className="pp-num">
                      {fmtU(result.auto_board_length_mm, result.unit)}
                    </td>
                  </tr>
                  <tr>
                    <td>Auto Rill Size / Board Width</td>
                    <td className="pp-num">
                      {fmtU(result.auto_board_width_mm, result.unit)}
                    </td>
                  </tr>
                  <tr>
                    <td>Manufacturer Joint / Pasting Allowance</td>
                    <td className="pp-num">
                      {result.carton_type === 'self_lock'
                        ? '0 (Not applicable)'
                        : fmtU(result.joint_allowance_mm, result.unit)}
                    </td>
                  </tr>
                  <tr>
                    <td>Extra Board Allowance</td>
                    <td className="pp-num">
                      {fmtU(result.extra_allowance_mm, result.unit)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      <h3 className="pp-h3">Total Paper Required for Order</h3>
      <div className="pp-grid-3">
        <div className="pp-metric">
          <div className="pp-metric-label">Total Liner Paper</div>
          <div className="pp-metric-value">{fmtMoney(paperKg.liner)} KG</div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Total Media Paper</div>
          <div className="pp-metric-value">{fmtMoney(paperKg.media)} KG</div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Total Fluting Paper</div>
          <div className="pp-metric-value">{fmtMoney(paperKg.fluting)} KG</div>
        </div>
      </div>
      <div className="pp-caption">
        Media Paper + Fluting Total: {fmtMoney(paperKg.media + paperKg.fluting)} KG |
        All Paper Total: {fmtMoney(paperKg.total)} KG | Boards Required:{' '}
        {paperKg.boardsRequired.toLocaleString('en-US')} ({result.cartons_across}{' '}
        Carton{result.cartons_across === 1 ? '' : 's'} per board)
      </div>

      <h3 className="pp-h3">Paper Layer Breakdown</h3>
      <div className="pp-table-wrap">
        <table className="pp-table">
          <thead>
            <tr>
              <th>paper</th>
              <th>kind</th>
              <th className="pp-num">gsm</th>
              <th className="pp-num">rate_per_kg</th>
              <th className="pp-num">consumption_factor</th>
              <th className="pp-num">cost_per_m2</th>
            </tr>
          </thead>
          <tbody>
            {result.layers.map((layer, idx) => (
              <tr key={idx}>
                <td>{layer.paper}</td>
                <td>{layer.kind}</td>
                <td className="pp-num">{fmtMeasure(layer.gsm, 2)}</td>
                <td className="pp-num">{fmtMeasure(layer.rate_per_kg, 2)}</td>
                <td className="pp-num">{layer.consumption_factor.toFixed(2)}</td>
                <td className="pp-num">{layer.cost_per_m2.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="pp-h3">Working Cost Calculation</h3>
      <p>
        {result.cartons_across >= 2
          ? `Paper Cost ৳ ${fmtMoney(result.board_cost_per_sheet)} (Full Board ৳ ${fmtMoney(
              result.board_cost_per_full_board
            )} ÷ ${result.cartons_across}) × ${result.working_cost_percentage.toFixed(
              2
            )}% = ৳ ${fmtMoney(result.working_cost_per_sheet)} per carton`
          : `Paper Cost ৳ ${fmtMoney(result.board_cost_per_sheet)} × ${result.working_cost_percentage.toFixed(
              2
            )}% = ৳ ${fmtMoney(result.working_cost_per_sheet)} per carton`}
      </p>

      <h3 className="pp-h3">
        Additional Charges (Printing, Plate, Lamination, Die, Delivery)
      </h3>
      <div className="pp-table-wrap">
        <table className="pp-table">
          <thead>
            <tr>
              <th>Charge</th>
              <th className="pp-num">Entered Amount (৳)</th>
              <th>Basis</th>
              {result.cartons_across >= 2 && (
                <th className="pp-num">Amount / Full Board (৳)</th>
              )}
              <th className="pp-num">Amount / Carton (৳)</th>
            </tr>
          </thead>
          <tbody>
            {result.extra_charges.map((ch) => (
              <tr key={ch.name}>
                <td>{ch.name}</td>
                <td className="pp-num">{fmtMoney(ch.entered_amount)}</td>
                <td>
                  {ch.basis === 'per_sheet'
                    ? result.cartons_across >= 2
                      ? 'per_full_board'
                      : 'per_carton'
                    : 'total_order'}
                </td>
                {result.cartons_across >= 2 && (
                  <td className="pp-num">{ch.amount_per_full_board.toFixed(2)}</td>
                )}
                <td className="pp-num">{ch.amount_per_sheet.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pp-caption">
        {result.ply} Ply | Area: {fmtMeasure(result.sheet_area_m2, 2)} m² | Quantity:{' '}
        {result.quantity.toLocaleString('en-US')} Cartons | Fluting Factor:{' '}
        {result.fluting_factor.toFixed(2)}
      </div>

      <h3 id="quotation-details" className="pp-h3">
        9. Quotation Details
      </h3>
      <div className="pp-grid-2">
        <div>
          <div className="pp-field">
            <label className="pp-label" htmlFor="quote-carton-desc">
              Carton Description
            </label>
            <input
              id="quote-carton-desc"
              type="text"
              className="pp-input"
              value={cartonDescription}
              onChange={(e) => setCartonDescription(e.target.value)}
            />
          </div>
          <div className="pp-field">
            <label className="pp-label" htmlFor="quote-carton-rate">
              Carton Rate (BDT / Carton)
            </label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                id="quote-carton-rate"
                type="number"
                step="0.01"
                min="0"
                className="pp-input"
                value={manualCartonRate}
                onChange={(e) => setManualCartonRate(e.target.value)}
                onBlur={() => {
                  if (manualCartonRate.trim() !== '' && Number.isFinite(Number(manualCartonRate))) {
                    setManualCartonRate(Math.max(0, Number(manualCartonRate)).toFixed(2));
                  }
                }}
              />
              {isCustomRate && (
                <button
                  type="button"
                  className="pp-btn-secondary pp-btn-sm"
                  style={{ whiteSpace: 'nowrap' }}
                  onClick={() =>
                    setManualCartonRate(result.total_cost_per_sheet.toFixed(2))
                  }
                >
                  Reset
                </button>
              )}
            </div>
            <div className="pp-help">
              Calculated: ৳{fmtMoney(result.total_cost_per_sheet)} | Quotation Total:{' '}
              <strong>৳{fmtMoney(effectiveQuotationTotal)}</strong>
            </div>
          </div>
          <CustomerCombobox
            id="quote-customer-name"
            label="Customer Name"
            value={customerName}
            options={nameOptions}
            placeholder="Type a name or select from the list"
            onChange={setCustomerName}
            onSelectExisting={handleSelectName}
          />
          <CustomerCombobox
            id="quote-customer-phone"
            label="Phone"
            value={customerPhone}
            options={phoneOptions}
            placeholder="Type a phone number or select from the list"
            onChange={setCustomerPhone}
            onSelectExisting={handleSelectPhone}
          />
          <div className="pp-field">
            <label className="pp-label" htmlFor="quote-company-name">
              Company Name
            </label>
            <input
              id="quote-company-name"
              type="text"
              className="pp-input"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
          </div>
          <div className="pp-field">
            <label className="pp-label" htmlFor="quote-number">
              Quotation No.
            </label>
            <input
              id="quote-number"
              type="text"
              className="pp-input"
              value={quotationNo}
              onChange={(e) => setQuotationNo(e.target.value)}
            />
          </div>
        </div>

        <div>
          <div className="pp-field">
            <label className="pp-label" htmlFor="quote-address">
              Customer Address
            </label>
            <textarea
              id="quote-address"
              className="pp-textarea"
              value={customerAddress}
              onChange={(e) => setCustomerAddress(e.target.value)}
            />
          </div>
          <div className="pp-field">
            <label className="pp-label" htmlFor="quote-date">
              Quotation Date
            </label>
            <input
              id="quote-date"
              type="date"
              className="pp-input"
              value={quotationDateIso}
              onChange={(e) => setQuotationDateIso(e.target.value)}
            />
          </div>
          <div className="pp-field">
            <label className="pp-label" htmlFor="quote-validity">
              Quotation Validity
            </label>
            <input
              id="quote-validity"
              type="text"
              className="pp-input"
              value={validity}
              onChange={(e) => setValidity(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="pp-field">
        <label className="pp-label" htmlFor="quote-notes">
          Terms / Notes
        </label>
        <textarea
          id="quote-notes"
          className="pp-textarea"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      <div className="pp-quote-actions">
        <button
          type="button"
          className="pp-btn-primary"
          onClick={handleDownloadPdf}
        >
          Download PDF Quotation
        </button>
        <button
          type="button"
          className="pp-btn-secondary"
          onClick={() => setPreviewOpen(true)}
        >
          Preview
        </button>
        <button
          type="button"
          className="pp-btn-secondary"
          onClick={handlePrint}
        >
          Print
        </button>
      </div>

      <QuotationPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        onDownloadPdf={handleDownloadPdf}
        onPrint={handlePrint}
        quotationNo={quotationNo.trim()}
        quotationDate={isoToDdMmYyyy(quotationDateIso)}
        validity={validity.trim()}
        customerName={customerName.trim()}
        companyName={companyName.trim()}
        phone={customerPhone.trim()}
        address={customerAddress.trim()}
        ply={result.ply}
        cartonTypeLabel={result.carton_type_label}
        cartonsAcross={result.cartons_across}
        finalBoardSize={`${fmtMeasure(result.board_length_display)} × ${fmtMeasure(
          result.board_width_display
        )} ${result.unit.toLowerCase()} (${Math.round(
          result.sheet_length_mm
        )} × ${Math.round(result.sheet_width_mm)} mm)`}
        unit={result.unit}
        quantity={result.quantity}
        cartonDescription={cartonDescription}
        unitRate={effectiveCartonRate}
        totalAmount={effectiveQuotationTotal}
        notes={notes}
      />
    </>
  );
};

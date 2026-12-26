import React from 'react';
import { fmtMoney } from '../lib/costEngine';

interface QuotationPreviewModalProps {
  open: boolean;
  onClose: () => void;
  onDownloadPdf: () => void;
  onPrint: () => void;
  quotationNo: string;
  quotationDate: string;
  validity: string;
  customerName: string;
  companyName: string;
  phone: string;
  address: string;
  ply: number;
  cartonTypeLabel: string;
  cartonsAcross: number;
  finalBoardSize: string;
  unit: string;
  quantity: number;
  cartonDescription: string;
  unitRate: number;
  totalAmount: number;
  notes: string;
}

export const QuotationPreviewModal: React.FC<QuotationPreviewModalProps> = ({
  open,
  onClose,
  onDownloadPdf,
  onPrint,
  quotationNo,
  quotationDate,
  validity,
  customerName,
  companyName,
  phone,
  address,
  ply,
  cartonTypeLabel,
  cartonsAcross,
  finalBoardSize,
  unit,
  quantity,
  cartonDescription,
  unitRate,
  totalAmount,
  notes,
}) => {
  if (!open) return null;

  return (
    <div
      className="pp-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Quotation Preview"
      onClick={onClose}
    >
      <div className="pp-modal-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="pp-modal-toolbar pp-no-print">
          <strong>Quotation Preview</strong>
          <div className="pp-modal-toolbar-actions">
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={onPrint}
            >
              Print
            </button>
            <button
              type="button"
              className="pp-btn-primary pp-btn-sm"
              style={{ width: 'auto' }}
              onClick={onDownloadPdf}
            >
              Download PDF
            </button>
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>

        <div className="pp-modal-body">
          <div className="pp-quote-sheet" id="pp-printable-quotation">
            <div className="pp-quote-brand">PACIFIC PACKAGING</div>
            <div className="pp-quote-subbrand">
              CORRUGATED BOX &amp; CARTON QUOTATION
            </div>
            <div className="pp-quote-rule" />

            <table className="pp-quote-grid">
              <tbody>
                <tr>
                  <td className="pp-quote-label pp-quote-meta-label">Quotation No.</td>
                  <td>{quotationNo || '—'}</td>
                  <td className="pp-quote-label pp-quote-meta-label">Date</td>
                  <td>{quotationDate || '—'}</td>
                </tr>
                <tr>
                  <td className="pp-quote-label pp-quote-meta-label">Validity</td>
                  <td>{validity || '7 days'}</td>
                  <td className="pp-quote-label pp-quote-meta-label">Prepared by</td>
                  <td>Pacific Packaging</td>
                </tr>
              </tbody>
            </table>

            <div className="pp-quote-section">CUSTOMER DETAILS</div>
            <table className="pp-quote-grid">
              <tbody>
                <tr>
                  <td className="pp-quote-label">Customer</td>
                  <td>{customerName || '—'}</td>
                  <td className="pp-quote-label">Company</td>
                  <td>{companyName || '—'}</td>
                </tr>
                <tr>
                  <td className="pp-quote-label">Phone</td>
                  <td>{phone || '—'}</td>
                  <td className="pp-quote-label">Address</td>
                  <td>{address || '—'}</td>
                </tr>
              </tbody>
            </table>

            <div className="pp-quote-section">PRODUCT / BOARD SPECIFICATION</div>
            <table className="pp-quote-grid">
              <tbody>
                <tr>
                  <td className="pp-quote-label">Carton Type</td>
                  <td>{cartonTypeLabel}</td>
                  <td className="pp-quote-label">Board Type</td>
                  <td>{ply} Ply</td>
                </tr>
                <tr>
                  <td className="pp-quote-label">Cartons Across</td>
                  <td>{cartonsAcross}</td>
                  <td className="pp-quote-label">Order Quantity</td>
                  <td>{quantity.toLocaleString('en-US')} Cartons</td>
                </tr>
                <tr>
                  <td className="pp-quote-label">Final Board Size</td>
                  <td>{finalBoardSize}</td>
                  <td className="pp-quote-label">Unit</td>
                  <td>{unit}</td>
                </tr>
              </tbody>
            </table>

            <div className="pp-quote-section">CARTON DESCRIPTION &amp; RATE</div>
            <table className="pp-quote-rate-table">
              <thead>
                <tr>
                  <th>Carton Description</th>
                  <th style={{ textAlign: 'right', width: '32%' }}>
                    Rate (BDT / Carton)
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{cartonDescription || `${ply} Ply Corrugated Carton`}</td>
                  <td style={{ textAlign: 'right' }}>{fmtMoney(unitRate)}</td>
                </tr>
              </tbody>
            </table>

            <div className="pp-quote-total">
              Quotation Total: BDT {fmtMoney(totalAmount)}
            </div>

            {notes.trim() && (
              <>
                <div className="pp-quote-section">NOTES / TERMS</div>
                <div className="pp-quote-notes">{notes.trim()}</div>
              </>
            )}

            <div className="pp-quote-thanks">Thank you for your business.</div>

            <div className="pp-quote-signs">
              <div>
                <div>Prepared By</div>
                <div className="pp-quote-sign-line" />
                <div>Pacific Packaging</div>
              </div>
              <div>
                <div>Customer Acceptance</div>
                <div className="pp-quote-sign-line" />
                <div>Name / Signature / Date</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

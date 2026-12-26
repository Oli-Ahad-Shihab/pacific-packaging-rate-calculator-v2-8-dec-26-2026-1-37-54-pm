import React from 'react';
import {
  Calculator,
  FileText,
  LogOut,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Truck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { UserAccess } from '../lib/accessControl';
import { fmtMoney } from '../lib/costEngine';
import type { CustomerRecord, QuotationRecord } from '../lib/storage';
import { triggerBase64PdfDownload } from '../lib/storage';
import {
  getAllowedAccountsTabs,
  type AccountsTabId,
} from './accounts/AccountsSection';

export type AppView = 'calculator' | 'accounts';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  appView: AppView;
  onSelectView: (view: AppView) => void;
  accountsTab: AccountsTabId;
  onSelectAccountsTab: (tab: AccountsTabId) => void;
  access: UserAccess;
  onSignOut: () => void;
  customers: CustomerRecord[];
  selectedCustomerId: number | null;
  onSelectCustomer: (customerId: number) => void;
  customerQuotations: QuotationRecord[];
}

const CALC_NAV_ITEMS = [
  { href: '#board-size', icon: '▦', label: 'Board & Carton Size' },
  { href: '#order-quantity', icon: '▤', label: 'Order Quantity' },
  { href: '#paper-details', icon: '▧', label: 'Paper GSM & Rate' },
  { href: '#extra-costs', icon: '＋', label: 'Extra Costs' },
  { href: '#delivery-cost', icon: '➜', label: 'Delivery Cost' },
  { href: '#cost-result', icon: '▣', label: 'Cost Result' },
  { href: '#quotation-details', icon: '▤', label: 'Quotation' },
];

const ACCOUNTS_NAV_ITEMS: Array<{
  id: AccountsTabId;
  label: string;
  Icon: LucideIcon;
}> = [
  { id: 'sales', label: 'Sales', Icon: ShoppingCart },
  { id: 'purchase', label: 'Purchase', Icon: ShoppingBag },
  { id: 'customers', label: 'Customer', Icon: Users },
  { id: 'purchase_parties', label: 'Supplier', Icon: Truck },
  { id: 'invoices', label: 'Invoices', Icon: FileText },
  { id: 'profit_loss', label: 'Profit / Loss', Icon: TrendingUp },
  { id: 'users_access', label: 'Users & Access', Icon: ShieldCheck },
];

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  onClose,
  appView,
  onSelectView,
  accountsTab,
  onSelectAccountsTab,
  access,
  onSignOut,
  customers,
  selectedCustomerId,
  onSelectCustomer,
  customerQuotations,
}) => {
  const activeProfile =
    customers.find((c) => c.id === selectedCustomerId) ?? customers[0] ?? null;

  const canRateCalc = access.isAdmin || access.permissions.rateCalculator;
  const allowedAcctTabs = getAllowedAccountsTabs(access);
  const visibleAccountsItems = ACCOUNTS_NAV_ITEMS.filter((item) =>
    allowedAcctTabs.includes(item.id)
  );

  return (
    <>
      <div
        className={`pp-sidebar-backdrop ${open ? 'open' : ''}`}
        onClick={onClose}
      />
      <aside className={`pp-sidebar ${open ? 'open' : ''}`}>
        <div className="pp-sidebar-brand">
          <div className="pp-sidebar-logo-wrap">
            <img
              src="/assets/aistudio/Pacific_Logo-Round_a88bc25d.png"
              alt="Pacific Packaging"
              className="pp-sidebar-logo"
            />
          </div>
          <div className="pp-sidebar-sub" style={{ marginTop: 8 }}>
            RATE CALCULATOR &amp; ACCOUNTS
          </div>
        </div>
        <hr className="pp-sidebar-hr" />

        {canRateCalc && (
          <>
            <div className="pp-sidebar-kicker">WORKSPACE</div>
            <button
              type="button"
              className={`pp-nav-btn ${appView === 'calculator' ? 'active' : ''}`}
              onClick={() => {
                onSelectView('calculator');
                onClose();
              }}
            >
              <Calculator size={16} /> Rate Calculator
            </button>
          </>
        )}

        {visibleAccountsItems.length > 0 && (
          <>
            <div className="pp-sidebar-kicker" style={{ marginTop: 12 }}>
              ACCOUNTS
            </div>
            {visibleAccountsItems.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`pp-nav-btn ${
                  appView === 'accounts' && accountsTab === id ? 'active' : ''
                }`}
                onClick={() => {
                  onSelectView('accounts');
                  onSelectAccountsTab(id);
                  onClose();
                }}
              >
                <Icon size={16} /> {label}
              </button>
            ))}
          </>
        )}

        {appView === 'calculator' && canRateCalc && (
          <>
            <hr className="pp-sidebar-hr" />
            <div className="pp-sidebar-kicker">CALCULATOR SECTIONS</div>
            <nav>
              {CALC_NAV_ITEMS.map((item) => (
                <a
                  key={item.href}
                  className="pp-nav-link"
                  href={item.href}
                  onClick={onClose}
                >
                  {item.icon} &nbsp; {item.label}
                </a>
              ))}
            </nav>
          </>
        )}

        {canRateCalc && (
          <>
            <hr className="pp-sidebar-hr" />

            <div className="pp-sidebar-section-title">Quotation History</div>
            {customers.length > 0 && activeProfile ? (
              <div>
                <div className="pp-field">
                  <label className="pp-label" htmlFor="sidebar-customer-select">
                    Customer List
                  </label>
                  <select
                    id="sidebar-customer-select"
                    className="pp-select"
                    value={activeProfile.id}
                    onChange={(e) => onSelectCustomer(Number(e.target.value))}
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.company || 'No company specified'}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="pp-caption">Phone: {activeProfile.phone || 'N/A'}</div>
                <div className="pp-caption">
                  {activeProfile.address || 'No address saved'}
                </div>

                {customerQuotations.length > 0 ? (
                  <div style={{ marginTop: 10 }}>
                    {customerQuotations.map((sq) => (
                      <div key={sq.id} className="pp-sidebar-history-item">
                        <div className="pp-sidebar-history-meta">
                          <strong>{sq.quotation_no}</strong> · {sq.quotation_date} · ৳
                          {fmtMoney(sq.amount)}
                        </div>
                        <button
                          type="button"
                          className="pp-btn-primary pp-btn-sm"
                          onClick={() => triggerBase64PdfDownload(sq.pdfBase64, sq.filename)}
                        >
                          Download PDF
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="pp-caption">No quotations for this customer.</div>
                )}
              </div>
            ) : (
              <div className="pp-caption">
                Customers will appear here after downloading your first PDF quotation.
              </div>
            )}
          </>
        )}

        <hr className="pp-sidebar-hr" />
        <div className="pp-sidebar-user">
          <div className="pp-sidebar-user-email" title={access.email}>
            {access.displayName || access.email}
          </div>
          <div className="pp-caption" style={{ margin: '2px 0 8px' }}>
            {access.isSuperAdmin
              ? 'Super Admin'
              : access.isAdmin
              ? 'Admin'
              : 'Team Member'}
          </div>
          <button
            type="button"
            className="pp-btn-secondary pp-btn-sm"
            style={{ width: '100%' }}
            onClick={onSignOut}
          >
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </aside>
    </>
  );
};

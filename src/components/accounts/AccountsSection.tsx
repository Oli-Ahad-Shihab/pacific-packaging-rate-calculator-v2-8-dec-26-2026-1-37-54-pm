import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  LogOut,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Truck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { UserAccess } from '../../lib/accessControl';
import type { CustomerRecord } from '../../lib/storage';
import {
  type AccountsSnapshot,
  fetchAllAccountsData,
} from '../../lib/accountsService';
import { CustomerManagementTab } from './CustomerManagementTab';
import { InvoicesTab } from './InvoicesTab';
import { ProfitLossTab } from './ProfitLossTab';
import { PurchasePartiesTab } from './PurchasePartiesTab';
import { PurchaseTab } from './PurchaseTab';
import { SalesTab } from './SalesTab';
import { UsersAccessTab } from './UsersAccessTab';

export type AccountsTabId =
  | 'sales'
  | 'purchase'
  | 'customers'
  | 'purchase_parties'
  | 'invoices'
  | 'profit_loss'
  | 'users_access';

interface AccountsSectionProps {
  activeTab: AccountsTabId;
  onChangeTab: (tab: AccountsTabId) => void;
  localCustomers: CustomerRecord[];
  access: UserAccess;
  onSignOut: () => Promise<void>;
}

const emptyData: AccountsSnapshot = {
  customers: [],
  purchaseParties: [],
  purchaseTransactions: [],
  sales: [],
  customerPayments: [],
  invoices: [],
};

export function getAllowedAccountsTabs(access: UserAccess): AccountsTabId[] {
  const tabs: AccountsTabId[] = [];
  const p = access.permissions;
  if (access.isAdmin || p.sales) tabs.push('sales');
  if (access.isAdmin || p.purchase) tabs.push('purchase');
  if (access.isAdmin || p.customers) tabs.push('customers');
  if (access.isAdmin || p.suppliers) tabs.push('purchase_parties');
  if (access.isAdmin || p.invoices) tabs.push('invoices');
  if (access.isAdmin || p.profitLoss) tabs.push('profit_loss');
  if (access.isAdmin) tabs.push('users_access');
  return tabs;
}

const TAB_META: Array<{ id: AccountsTabId; label: string; Icon: LucideIcon }> = [
  { id: 'sales', label: 'Sales', Icon: ShoppingCart },
  { id: 'purchase', label: 'Purchase', Icon: ShoppingBag },
  { id: 'customers', label: 'Customer', Icon: Users },
  { id: 'purchase_parties', label: 'Supplier', Icon: Truck },
  { id: 'invoices', label: 'Invoices', Icon: FileText },
  { id: 'profit_loss', label: 'Profit / Loss', Icon: TrendingUp },
  { id: 'users_access', label: 'Users & Access', Icon: ShieldCheck },
];

export const AccountsSection: React.FC<AccountsSectionProps> = ({
  activeTab,
  onChangeTab,
  localCustomers,
  access,
  onSignOut,
}) => {
  const [loadingData, setLoadingData] = useState(false);
  const [data, setData] = useState<AccountsSnapshot>(emptyData);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const allowedTabs = useMemo(() => getAllowedAccountsTabs(access), [access]);
  const effectiveTab: AccountsTabId | null = allowedTabs.includes(activeTab)
    ? activeTab
    : allowedTabs[0] ?? null;

  useEffect(() => {
    if (effectiveTab && effectiveTab !== activeTab) {
      onChangeTab(effectiveTab);
    }
  }, [effectiveTab, activeTab, onChangeTab]);

  const refreshData = useCallback(async () => {
    setLoadingData(true);
    setErrorMsg(null);
    try {
      const snap = await fetchAllAccountsData(access);
      setData(snap);
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Failed to load accounts data.';
      try {
        const parsed = JSON.parse(msg);
        if (parsed && typeof parsed.error === 'string') msg = parsed.error;
      } catch {
        // plain error
      }
      setErrorMsg(msg);
    } finally {
      setLoadingData(false);
    }
  }, [access]);

  useEffect(() => {
    if (allowedTabs.length > 0 && allowedTabs.some((t) => t !== 'users_access')) {
      void refreshData();
    } else {
      setData(emptyData);
    }
  }, [allowedTabs, refreshData]);

  const notifyError = useCallback((msg: string) => {
    setSuccessMsg(null);
    setErrorMsg(msg);
  }, []);

  const notifySuccess = useCallback((msg: string) => {
    setErrorMsg(null);
    setSuccessMsg(msg);
  }, []);

  const canDelete = access.isAdmin || access.permissions.canDelete;
  const canCreateCustomer = access.isAdmin || access.permissions.customers;
  const canCreateSupplier = access.isAdmin || access.permissions.suppliers;

  return (
    <div>
      {/* Signed-in bar */}
      <div className="pp-acct-userbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <strong>Accounts Workspace</strong>
          <span className="pp-caption" style={{ margin: 0 }}>
            {access.email}
          </span>
          <span
            className={`pp-status-badge ${
              access.isAdmin ? 'pp-status-paid' : 'pp-status-partial'
            }`}
          >
            {access.isSuperAdmin ? 'SUPER ADMIN' : access.isAdmin ? 'ADMIN' : 'MEMBER'}
          </span>
        </div>
        <div className="pp-acct-toolbar-btns">
          {effectiveTab !== 'users_access' && (
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              disabled={loadingData}
              onClick={() => void refreshData()}
            >
              <RefreshCw size={14} className={loadingData ? 'pp-spin' : undefined} />
              {loadingData ? 'Syncing...' : 'Refresh'}
            </button>
          )}
          <button
            type="button"
            className="pp-btn-secondary pp-btn-sm"
            onClick={() => void onSignOut()}
          >
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </div>

      {/* Permission-filtered Accounts Tabs */}
      {allowedTabs.length > 0 && (
        <div className="pp-acct-tabs" role="tablist" aria-label="Accounts Sections">
          {TAB_META.filter((t) => allowedTabs.includes(t.id)).map(
            ({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={effectiveTab === id}
                className={`pp-acct-tab ${effectiveTab === id ? 'active' : ''}`}
                onClick={() => onChangeTab(id)}
              >
                <Icon size={16} /> {label}
              </button>
            )
          )}
        </div>
      )}

      {errorMsg && (
        <div className="pp-alert pp-alert-error" style={{ marginTop: 10 }}>
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="pp-alert pp-alert-success" style={{ marginTop: 10 }}>
          {successMsg}
        </div>
      )}

      <div style={{ marginTop: 12 }}>
        {!effectiveTab && (
          <div className="pp-card" style={{ textAlign: 'center', padding: 28 }}>
            You do not have permission to view any Accounts sections yet. Please ask
            your admin to update your access.
          </div>
        )}
        {effectiveTab === 'sales' && (
          <SalesTab
            customers={data.customers}
            sales={data.sales}
            invoices={data.invoices}
            onRefresh={refreshData}
            onError={notifyError}
            onSuccess={notifySuccess}
            onGoToCustomers={() => onChangeTab('customers')}
            canDelete={canDelete}
            canCreateCustomer={canCreateCustomer}
            canCreateInvoice={access.isAdmin || access.permissions.invoices}
          />
        )}
        {effectiveTab === 'purchase' && (
          <PurchaseTab
            suppliers={data.purchaseParties}
            transactions={data.purchaseTransactions}
            onRefresh={refreshData}
            onError={notifyError}
            onSuccess={notifySuccess}
            onGoToSuppliers={() => onChangeTab('purchase_parties')}
            canDelete={canDelete}
            canCreateSupplier={canCreateSupplier}
          />
        )}
        {effectiveTab === 'customers' && (
          <CustomerManagementTab
            customers={data.customers}
            sales={data.sales}
            payments={data.customerPayments}
            invoices={data.invoices}
            localCustomers={localCustomers}
            onRefresh={refreshData}
            onError={notifyError}
            onSuccess={notifySuccess}
            canDelete={canDelete}
          />
        )}
        {effectiveTab === 'purchase_parties' && (
          <PurchasePartiesTab
            parties={data.purchaseParties}
            transactions={data.purchaseTransactions}
            onRefresh={refreshData}
            onError={notifyError}
            onSuccess={notifySuccess}
            canDelete={canDelete}
          />
        )}
        {effectiveTab === 'invoices' && (
          <InvoicesTab
            customers={data.customers}
            invoices={data.invoices}
            onRefresh={refreshData}
            onError={notifyError}
            onSuccess={notifySuccess}
            onGoToCustomers={() => onChangeTab('customers')}
            canDelete={canDelete}
            canCreateCustomer={canCreateCustomer}
          />
        )}
        {effectiveTab === 'profit_loss' && (
          <ProfitLossTab
            sales={data.sales}
            purchaseTransactions={data.purchaseTransactions}
            customerPayments={data.customerPayments}
          />
        )}
        {effectiveTab === 'users_access' && access.isAdmin && (
          <UsersAccessTab
            currentUserEmail={access.email}
            onError={notifyError}
            onSuccess={notifySuccess}
          />
        )}
      </div>
    </div>
  );
};

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { LogIn, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  hasAccountsAccess,
  resolveUserAccess,
  SUPER_ADMIN_EMAIL,
  type UserAccess,
} from './lib/accessControl';
import { auth, googleProvider, testConnection } from './lib/firebase';
import {
  AVAILABLE_PLY_BY_CARTON_TYPE,
  CARTON_TYPE_LABEL,
  calculateBoardDimensions,
  calculateCost,
  convertFromMm,
  createDefaultLayers,
  fmtMeasure,
  fmtMoney,
  JOINT_DEFAULTS,
  toMm,
  UNIT_LABEL,
  type CalculationResult,
  type CartonType,
  type ChargeBasis,
  type ExtraCharge,
  type MeasureUnit,
  type PaperLayer,
  type PlyType,
} from './lib/costEngine';
import {
  getCustomers,
  getQuotationsForCustomer,
  loadSettings,
  saveCustomerAndQuotation,
  saveLaminationRate,
  type CustomerRecord,
  type QuotationRecord,
} from './lib/storage';
import { Sidebar, type AppView } from './components/Sidebar';
import { NumberInput } from './components/NumberInput';
import { CostResultSection } from './components/CostResultSection';
import {
  AccountsSection,
  getAllowedAccountsTabs,
  type AccountsTabId,
} from './components/accounts/AccountsSection';
import { ErrorBoundary } from './components/ErrorBoundary';

type SizeMode = 'auto' | 'manual';
type ChargeKey = 'Printing' | 'Plate' | 'Die';

interface ChargeState {
  basis: ChargeBasis;
  amount: number;
}

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [appView, setAppView] = useState<AppView>('calculator');
  const [accountsTab, setAccountsTab] = useState<AccountsTabId>('sales');

  // Auth & RBAC state protecting the entire app (Rate Calculator + Accounts)
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [access, setAccess] = useState<UserAccess | null>(null);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadAccess = useCallback(async (user: User) => {
    setCheckingAccess(true);
    setAuthError(null);
    try {
      const resolved = await resolveUserAccess(user);
      setAccess(resolved);
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Failed to verify user access.';
      try {
        const parsed = JSON.parse(msg);
        if (parsed && typeof parsed.error === 'string') msg = parsed.error;
      } catch {
        // plain error
      }
      setAuthError(msg);
      setAccess(null);
    } finally {
      setCheckingAccess(false);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setAuthUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        void loadAccess(currentUser);
      } else {
        setAccess(null);
      }
    });
    return unsub;
  }, [loadAccess]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const canRateCalc = Boolean(
    access && access.authorized && (access.isAdmin || access.permissions.rateCalculator)
  );
  const canAnyAccounts = Boolean(access && hasAccountsAccess(access));

  useEffect(() => {
    if (!access || !access.authorized) return;
    if (appView === 'calculator' && !canRateCalc && canAnyAccounts) {
      const firstTab = getAllowedAccountsTabs(access)[0];
      if (firstTab) setAccountsTab(firstTab);
      setAppView('accounts');
    } else if (appView === 'accounts' && !canAnyAccounts && canRateCalc) {
      setAppView('calculator');
    }
  }, [access, appView, canRateCalc, canAnyAccounts]);

  // Customers & Quotations state synced with localStorage
  const [customers, setCustomers] = useState<CustomerRecord[]>(() => getCustomers());
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(() => {
    const list = getCustomers();
    return list[0]?.id ?? null;
  });
  const [historyVersion, setHistoryVersion] = useState(0);

  const customerQuotations: QuotationRecord[] = useMemo(() => {
    if (!selectedCustomerId) return [];
    return getQuotationsForCustomer(selectedCustomerId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCustomerId, historyVersion]);

  // Core inputs
  const [cartonType, setCartonType] = useState<CartonType>('master');
  const [ply, setPly] = useState<PlyType>(3);
  const [sizeMode, setSizeMode] = useState<SizeMode>('auto');
  const [unit, setUnit] = useState<MeasureUnit>('Inch');

  // Auto RSC inputs
  const [cartonL, setCartonL] = useState(12.0);
  const [cartonW, setCartonW] = useState(10.0);
  const [cartonH, setCartonH] = useState(8.0);
  const [jointByUnit, setJointByUnit] = useState<Record<MeasureUnit, number>>({
    ...JOINT_DEFAULTS,
  });
  const [extraBoardLength, setExtraBoardLength] = useState(0.0);
  const [cartonsAcross, setCartonsAcross] = useState(1);
  const [manualOverride, setManualOverride] = useState(false);
  const [overrideLength, setOverrideLength] = useState(46.0);
  const [overrideWidth, setOverrideWidth] = useState(19.0);

  // Manual board size inputs
  const [manualLength, setManualLength] = useState(46.0);
  const [manualWidth, setManualWidth] = useState(18.0);

  // Paper layers stored per ply so switching ply preserves edits like Streamlit keys
  const [layersByPly, setLayersByPly] = useState<Record<PlyType, PaperLayer[]>>(() => ({
    3: createDefaultLayers(3),
    5: createDefaultLayers(5),
    7: createDefaultLayers(7),
  }));
  const [flutingFactor, setFlutingFactor] = useState(1.4);

  // Extra charges
  const [charges, setCharges] = useState<Record<ChargeKey, ChargeState>>({
    Printing: { basis: 'per_sheet', amount: 0 },
    Plate: { basis: 'per_sheet', amount: 0 },
    Die: { basis: 'per_sheet', amount: 0 },
  });

  // Lamination (persisted rate, default No)
  const [laminationEnabled, setLaminationEnabled] = useState<'Yes' | 'No'>('No');
  const [laminationRate, setLaminationRate] = useState(
    () => loadSettings().lamination_rate_per_sq_in
  );
  const [laminationMode, setLaminationMode] = useState<'Full' | 'Custom'>('Full');
  const [lamCustomLength, setLamCustomLength] = useState(46.0);
  const [lamCustomWidth, setLamCustomWidth] = useState(19.0);

  // Delivery & Order Quantity & Working Cost
  const [deliveryAmount, setDeliveryAmount] = useState(0);
  const [deliveryBasis, setDeliveryBasis] = useState<ChargeBasis>('per_sheet');
  const [quantity, setQuantity] = useState(1000);
  const [workingCostPercentage, setWorkingCostPercentage] = useState(40.0);

  // Calculation output
  const [lastResult, setLastResult] = useState<CalculationResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const availablePlies = AVAILABLE_PLY_BY_CARTON_TYPE[cartonType];
  const isSelfLock = cartonType === 'self_lock';
  const maxCartonsAcross = cartonType === 'master' ? 50 : 2;
  const effectivePly: PlyType = availablePlies.includes(ply) ? ply : 5;
  const effectiveAcrossInput = Math.max(1, Math.min(maxCartonsAcross, cartonsAcross));

  const unitLabel = UNIT_LABEL[unit];
  const jointAllowance = isSelfLock ? 0 : jointByUnit[unit];
  const activeLayers = layersByPly[effectivePly];

  const handleCartonTypeChange = (nextType: CartonType) => {
    setCartonType(nextType);
    const allowedPlies = AVAILABLE_PLY_BY_CARTON_TYPE[nextType];
    if (!allowedPlies.includes(ply)) {
      setPly(allowedPlies[allowedPlies.length - 1]);
    }
    if (nextType !== 'master' && cartonsAcross > 2) {
      setCartonsAcross(2);
    }
  };

  // Dedicated isolated board calculation dispatcher
  const autoDimensions = useMemo(
    () =>
      calculateBoardDimensions({
        cartonType,
        ply: effectivePly,
        unit,
        length: cartonL,
        width: cartonW,
        height: cartonH,
        cartonsAcross: effectiveAcrossInput,
        jointAllowance: isSelfLock ? 0 : jointByUnit[unit],
        extraAllowance: extraBoardLength,
      }),
    [
      cartonType,
      effectivePly,
      unit,
      cartonL,
      cartonW,
      cartonH,
      effectiveAcrossInput,
      isSelfLock,
      jointByUnit,
      extraBoardLength,
    ]
  );

  const autoBoardLengthDisplay = convertFromMm(autoDimensions.boardLengthMm, unit);
  const autoBoardWidthDisplay = convertFromMm(autoDimensions.boardWidthMm, unit);

  // Sync override fields when enabling manual override
  useEffect(() => {
    if (manualOverride) {
      setOverrideLength(Number(autoBoardLengthDisplay.toFixed(4)));
      setOverrideWidth(Number(autoBoardWidthDisplay.toFixed(4)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manualOverride]);

  const boardLengthDisplay =
    sizeMode === 'auto'
      ? manualOverride
        ? overrideLength
        : autoBoardLengthDisplay
      : manualLength;

  const boardWidthDisplay =
    sizeMode === 'auto'
      ? manualOverride
        ? overrideWidth
        : autoBoardWidthDisplay
      : manualWidth;

  const boardLengthMm = toMm(boardLengthDisplay, unit);
  const boardWidthMm = toMm(boardWidthDisplay, unit);
  const otherUnits = (['Inch', 'CM', 'MM'] as MeasureUnit[]).filter((u) => u !== unit);
  const formatUnitValue = (mmVal: number, u: MeasureUnit) =>
    `${fmtMeasure(convertFromMm(mmVal, u))} ${UNIT_LABEL[u]}`;

  // Keep custom lamination defaults synced when switching to Custom
  useEffect(() => {
    if (laminationMode === 'Custom') {
      setLamCustomLength(Number(boardLengthDisplay.toFixed(4)));
      setLamCustomWidth(Number(boardWidthDisplay.toFixed(4)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laminationMode]);

  // Lamination cost for the full board (calculateCost divides per_sheet charges by cartonsAcross for single carton)
  const effectiveCartonsAcross =
    sizeMode === 'auto' ? effectiveAcrossInput : 1;
  const lamLengthMm =
    laminationMode === 'Full' ? boardLengthMm : toMm(lamCustomLength, unit);
  const lamWidthMm =
    laminationMode === 'Full' ? boardWidthMm : toMm(lamCustomWidth, unit);
  const lamAreaSqIn = (lamLengthMm * lamWidthMm) / (25.4 * 25.4);
  const laminationPerFullBoard =
    laminationEnabled === 'Yes' ? lamAreaSqIn * laminationRate : 0.0;
  const laminationPerCarton = laminationPerFullBoard / effectiveCartonsAcross;

  const handleLaminationRateChange = (nextRate: number) => {
    setLaminationRate(nextRate);
    saveLaminationRate(nextRate);
  };

  const updateLayer = (index: number, patch: Partial<PaperLayer>) => {
    setLayersByPly((prev) => ({
      ...prev,
      [effectivePly]: prev[effectivePly].map((layer, i) =>
        i === index ? { ...layer, ...patch } : layer
      ),
    }));
  };

  const handleCalculate = () => {
    setErrorMessage(null);
    try {
      const extraCharges: ExtraCharge[] = [
        { name: 'Printing', amount: charges.Printing.amount, basis: charges.Printing.basis },
        { name: 'Plate', amount: charges.Plate.amount, basis: charges.Plate.basis },
        { name: 'Lamination', amount: laminationPerFullBoard, basis: 'per_sheet' },
        { name: 'Die', amount: charges.Die.amount, basis: charges.Die.basis },
        { name: 'Delivery', amount: deliveryAmount, basis: deliveryBasis },
      ];

      const computed = calculateCost({
        ply: effectivePly,
        sheet_length_mm: boardLengthMm,
        sheet_width_mm: boardWidthMm,
        quantity: Math.max(1, Math.round(quantity)),
        layers: activeLayers,
        fluting_factor: flutingFactor,
        extra_charges: extraCharges,
        working_cost_percentage: workingCostPercentage,
        size_mode: sizeMode,
        unit,
        board_length_display: boardLengthDisplay,
        board_width_display: boardWidthDisplay,
        cartons_across: effectiveCartonsAcross,
        carton_type: cartonType,
        carton_type_label: CARTON_TYPE_LABEL[cartonType],
        auto_board_length_mm: autoDimensions.boardLengthMm,
        auto_board_width_mm: autoDimensions.boardWidthMm,
        fixed_length_allowance_mm: autoDimensions.fixedLengthAllowanceMm,
        fixed_width_allowance_mm: autoDimensions.fixedWidthAllowanceMm,
        fixed_length_allowance_note: autoDimensions.fixedLengthAllowanceNote,
        fixed_width_allowance_note: autoDimensions.fixedWidthAllowanceNote,
        joint_allowance_mm: autoDimensions.jointAllowanceMm,
        extra_allowance_mm: autoDimensions.extraAllowanceMm,
        manual_override: sizeMode === 'manual' || manualOverride,
      });
      setLastResult(computed);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setErrorMessage(`Calculation failed: ${message}`);
    }
  };

  const handleSaveQuotation = (params: {
    name: string;
    company: string;
    phone: string;
    address: string;
    quoteNo: string;
    quoteDate: string;
    amount: number;
    pdfBase64: string;
    filename: string;
  }) => {
    saveCustomerAndQuotation(params);
    const updated = getCustomers();
    setCustomers(updated);
    if (params.name) {
      const found =
        (params.phone && updated.find((c) => c.phone === params.phone)) ||
        updated.find(
          (c) => c.name.toLowerCase() === params.name.trim().toLowerCase()
        );
      if (found) {
        setSelectedCustomerId(found.id);
      }
    }
    setHistoryVersion((v) => v + 1);
  };

  if (!authReady || (authUser && checkingAccess && !access)) {
    return (
      <div className="pp-auth-shell">
        <div className="pp-auth-panel">
          <div style={{ fontSize: 34 }}>📦</div>
          <div className="pp-auth-brand">PACIFIC PACKAGING</div>
          <div className="pp-caption" style={{ marginTop: 12 }}>
            {authReady ? 'Verifying your access permissions...' : 'Checking sign-in status...'}
          </div>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <div className="pp-auth-shell">
        <div className="pp-auth-panel">
          <div style={{ fontSize: 38 }}>📦</div>
          <div className="pp-auth-brand">PACIFIC PACKAGING</div>
          <div className="pp-caption" style={{ margin: '6px 0 18px' }}>
            Sign in with an authorized Google account to access the Rate Calculator and
            Accounts suite.
          </div>
          {authError && (
            <div className="pp-alert pp-alert-error" style={{ marginBottom: 14 }}>
              {authError}
            </div>
          )}
          <button
            type="button"
            className="pp-btn-primary"
            disabled={signingIn}
            onClick={() => void handleGoogleSignIn()}
          >
            <LogIn size={17} />
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </div>
    );
  }

  if (!access || !access.authorized) {
    return (
      <div className="pp-auth-shell">
        <div className="pp-auth-panel">
          <div style={{ color: '#d93025', display: 'flex', justifyContent: 'center' }}>
            <ShieldAlert size={40} />
          </div>
          <div className="pp-auth-brand" style={{ marginTop: 10 }}>
            Access Not Granted
          </div>
          <div className="pp-caption" style={{ margin: '8px 0 14px' }}>
            You are signed in as <strong>{authUser.email}</strong>, which is not yet
            enabled for this workspace. Please ask the admin (
            <strong>{SUPER_ADMIN_EMAIL}</strong>) to add your email in{' '}
            <strong>Users &amp; Access</strong>.
          </div>
          {authError && (
            <div className="pp-alert pp-alert-error" style={{ marginBottom: 14 }}>
              {authError}
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button
              type="button"
              className="pp-btn-primary pp-btn-sm"
              style={{ width: 'auto' }}
              disabled={checkingAccess}
              onClick={() => void loadAccess(authUser)}
            >
              <RefreshCw size={14} className={checkingAccess ? 'pp-spin' : undefined} />
              Check Access
            </button>
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={() => void handleSignOut()}
            >
              <LogOut size={14} /> Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!canRateCalc && !canAnyAccounts) {
    return (
      <div className="pp-auth-shell">
        <div className="pp-auth-panel">
          <div style={{ fontSize: 34 }}>🔒</div>
          <div className="pp-auth-brand" style={{ marginTop: 8 }}>
            No Sections Enabled
          </div>
          <div className="pp-caption" style={{ margin: '8px 0 16px' }}>
            Your account (<strong>{access.email}</strong>) is active, but no sections
            are currently checked. Ask the admin to enable at least one section.
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button
              type="button"
              className="pp-btn-primary pp-btn-sm"
              style={{ width: 'auto' }}
              onClick={() => void loadAccess(authUser)}
            >
              <RefreshCw size={14} /> Refresh Access
            </button>
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={() => void handleSignOut()}
            >
              <LogOut size={14} /> Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const effectiveAppView: AppView =
    appView === 'accounts' && canAnyAccounts
      ? 'accounts'
      : canRateCalc
      ? 'calculator'
      : 'accounts';

  return (
    <div className="pp-shell">
      <div className="pp-mobile-topbar">
        <strong>📦 Pacific Packaging</strong>
        <button
          type="button"
          className="pp-sidebar-toggle"
          onClick={() => setSidebarOpen((o) => !o)}
        >
          ☰ Menu
        </button>
      </div>

      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        appView={effectiveAppView}
        onSelectView={setAppView}
        accountsTab={accountsTab}
        onSelectAccountsTab={setAccountsTab}
        access={access}
        onSignOut={() => void handleSignOut()}
        customers={customers}
        selectedCustomerId={selectedCustomerId}
        onSelectCustomer={setSelectedCustomerId}
        customerQuotations={customerQuotations}
      />

      <main className="pp-main">
        <div className="pp-container">
          {/* Hero Header */}
          <div className="pp-hero">
            <div className="pp-hero-row">
              <div>
                <div className="pp-kicker">
                  PACIFIC PACKAGING · {effectiveAppView === 'accounts' ? 'ACCOUNTS SUITE' : 'FACTORY TOOL'}
                </div>
                <h1>
                  {effectiveAppView === 'accounts'
                    ? 'Pacific Packaging - Accounts'
                    : '📦 Pacific Packaging - Rate Calculator'}
                </h1>
                <p>
                  {effectiveAppView === 'accounts'
                    ? 'Sales, Purchase, Customer, Suppliers, Invoices & Profit / Loss'
                    : 'Corrugated Board & Carton Costing · Professional Edition'}
                </p>
              </div>
              {canRateCalc && canAnyAccounts && (
                <div className="pp-hero-switcher" role="group" aria-label="Workspace Switcher">
                  <button
                    type="button"
                    className={`pp-hero-switch-btn ${effectiveAppView === 'calculator' ? 'active' : ''}`}
                    onClick={() => setAppView('calculator')}
                  >
                    Rate Calculator
                  </button>
                  <button
                    type="button"
                    className={`pp-hero-switch-btn ${effectiveAppView === 'accounts' ? 'active' : ''}`}
                    onClick={() => setAppView('accounts')}
                  >
                    Accounts
                  </button>
                </div>
              )}
            </div>
          </div>

          {effectiveAppView === 'accounts' ? (
            <ErrorBoundary>
              <AccountsSection
                activeTab={accountsTab}
                onChangeTab={setAccountsTab}
                localCustomers={customers}
                access={access}
                onSignOut={handleSignOut}
              />
            </ErrorBoundary>
          ) : (
            <>
          <div className="pp-alert pp-alert-info">
            Supported Carton Types: <strong>Master Carton</strong> (3/5/7 Ply),{' '}
            <strong>Self Lock Carton</strong> (3/5 Ply), and{' '}
            <strong>Snap Bottom Lock</strong> (3/5 Ply). Each uses its own isolated
            board formula.
          </div>

          {/* Carton Type & Board Type */}
          <div id="board-size" />
          <h3 className="pp-h3">Carton &amp; Board Type</h3>
          <div className="pp-grid-2">
            <div className="pp-field">
              <label className="pp-label" htmlFor="carton-type-select">
                Carton Type
              </label>
              <select
                id="carton-type-select"
                className="pp-select"
                value={cartonType}
                onChange={(e) =>
                  handleCartonTypeChange(e.target.value as CartonType)
                }
              >
                <option value="master">Master Carton</option>
                <option value="self_lock">Self Lock Carton</option>
                <option value="snap_bottom_lock">Snap Bottom Lock</option>
              </select>
            </div>
            <div className="pp-field">
              <div className="pp-label">Board Type (Ply)</div>
              <div className="pp-radio-group" style={{ marginTop: 8 }}>
                {availablePlies.map((p) => (
                  <label key={p} className="pp-radio-item">
                    <input
                      type="radio"
                      name="ply"
                      checked={effectivePly === p}
                      onChange={() => setPly(p)}
                    />
                    <span>{p} Ply</span>
                  </label>
                ))}
              </div>
              {cartonType !== 'master' && (
                <div className="pp-help">7 Ply is available for Master Carton only.</div>
              )}
            </div>
          </div>

          {/* Section 1: Carton / Board Size */}
          <h3 className="pp-h3">1. Carton / Board Size</h3>
          <div className="pp-field">
            <div className="pp-label">Sizing method</div>
            <div className="pp-radio-group">
              <label className="pp-radio-item">
                <input
                  type="radio"
                  name="sizeMode"
                  checked={sizeMode === 'auto'}
                  onChange={() => setSizeMode('auto')}
                />
                <span>Board Size from {CARTON_TYPE_LABEL[cartonType]}</span>
              </label>
              <label className="pp-radio-item">
                <input
                  type="radio"
                  name="sizeMode"
                  checked={sizeMode === 'manual'}
                  onChange={() => setSizeMode('manual')}
                />
                <span>Direct Board Size Input</span>
              </label>
            </div>
          </div>

          <div className="pp-field" style={{ maxWidth: 260 }}>
            <label className="pp-label" htmlFor="measurement-unit">
              Measurement Unit
            </label>
            <select
              id="measurement-unit"
              className="pp-select"
              value={unit}
              onChange={(e) => setUnit(e.target.value as MeasureUnit)}
            >
              <option value="Inch">Inch</option>
              <option value="CM">CM</option>
              <option value="MM">MM</option>
            </select>
          </div>

          {sizeMode === 'auto' ? (
            <>
              <div className="pp-sub-label">
                {CARTON_TYPE_LABEL[cartonType]} – Finished Carton Size
              </div>
              <div className="pp-caption">
                L = Length, W = Width, H = Height. Enter all dimensions in the same unit.
              </div>
              <div className="pp-grid-3">
                <NumberInput
                  id="carton-l"
                  label={`Carton Length (${unitLabel})`}
                  value={cartonL}
                  onChange={setCartonL}
                  min={0.01}
                  step={0.25}
                />
                <NumberInput
                  id="carton-w"
                  label={`Carton Width (${unitLabel})`}
                  value={cartonW}
                  onChange={setCartonW}
                  min={0.01}
                  step={0.25}
                />
                <NumberInput
                  id="carton-h"
                  label={`Carton Height (${unitLabel})`}
                  value={cartonH}
                  onChange={setCartonH}
                  min={0.01}
                  step={0.25}
                />
              </div>

              <div className="pp-sub-label">Manufacturing Allowance</div>
              <div className={isSelfLock ? '' : 'pp-grid-2'}>
                {!isSelfLock ? (
                  <NumberInput
                    id="joint-allowance"
                    label={`Manufacturer Joint / Pasting Allowance (${unitLabel})`}
                    value={jointAllowance}
                    onChange={(val) =>
                      setJointByUnit((prev) => ({ ...prev, [unit]: val }))
                    }
                    min={0}
                    step={unit !== 'MM' ? 0.1 : 1.0}
                    help="Default: Inch = 2 in, CM = 5 cm, MM = 50 mm. Adjust if needed."
                  />
                ) : (
                  <div className="pp-alert pp-alert-warning" style={{ marginTop: 4 }}>
                    Manufacturer Joint / Pasting Allowance is <strong>0 (disabled)</strong>{' '}
                    for Self Lock Carton. Fixed formula allowance applies automatically.
                  </div>
                )}
                <div style={isSelfLock ? { maxWidth: 420 } : undefined}>
                  <NumberInput
                    id="extra-board-length"
                    label={`Extra Board Allowance (${unitLabel})`}
                    value={extraBoardLength}
                    onChange={setExtraBoardLength}
                    min={0}
                    step={0.1}
                    help="Additional user allowance added separately from the fixed formula allowance; keep 0 if not needed."
                  />
                </div>
              </div>

              <div style={{ maxWidth: 420 }}>
                <NumberInput
                  id="cartons-across"
                  label="How many cartons fit across the Rill Size?"
                  value={effectiveAcrossInput}
                  onChange={(v) =>
                    setCartonsAcross(Math.max(1, Math.min(maxCartonsAcross, Math.round(v))))
                  }
                  min={1}
                  max={maxCartonsAcross}
                  step={1}
                  help={
                    cartonType === 'master'
                      ? 'Use + / − buttons to adjust count (1–50). Rill Size recalculates automatically, and the final result shows the single carton price when 2 or more.'
                      : 'Currently supports 1 or 2 cartons across for this carton type. Single carton price is shown when 2 is selected.'
                  }
                />
              </div>

              <div className="pp-alert pp-alert-success">
                Automatic Board Size ({CARTON_TYPE_LABEL[cartonType]} · {effectivePly}{' '}
                Ply · {effectiveAcrossInput} Across)
              </div>
              <div className="pp-caption">
                {cartonType === 'master' &&
                autoDimensions.oneCartonRillInch !== undefined &&
                autoDimensions.combinedRillInch !== undefined &&
                autoDimensions.roundedRillInch !== undefined ? (
                  <>
                    Rill Size: {fmtMeasure(autoDimensions.oneCartonRillInch)} inch ×{' '}
                    {effectiveAcrossInput} Carton ={' '}
                    {fmtMeasure(autoDimensions.combinedRillInch)} inch → Rill Size{' '}
                    {fmtMeasure(autoDimensions.roundedRillInch, 0)} inch ({effectivePly}{' '}
                    Ply allowance applied after adding all rill sizes)
                  </>
                ) : (
                  <>
                    Cutting Size Formula: {autoDimensions.formulaLengthNote} | Rill
                    Size Formula: {autoDimensions.formulaWidthNote}
                  </>
                )}
              </div>
              <div className="pp-caption">
                Fixed Allowance — Cutting Size:{' '}
                <strong>{autoDimensions.fixedLengthAllowanceNote}</strong> | Rill Size:{' '}
                <strong>{autoDimensions.fixedWidthAllowanceNote}</strong> | Joint:{' '}
                <strong>
                  {isSelfLock
                    ? '0 (Not applicable)'
                    : formatUnitValue(autoDimensions.jointAllowanceMm, unit)}
                </strong>{' '}
                | Extra:{' '}
                <strong>{formatUnitValue(autoDimensions.extraAllowanceMm, unit)}</strong>
              </div>

              <label className="pp-checkbox">
                <input
                  type="checkbox"
                  checked={manualOverride}
                  onChange={(e) => setManualOverride(e.target.checked)}
                />
                <span>Edit Cutting Size / Rill Size manually</span>
              </label>

              {manualOverride ? (
                <div className="pp-grid-2">
                  <NumberInput
                    id="override-length"
                    label={`Cutting Size (${unitLabel})`}
                    value={overrideLength}
                    onChange={setOverrideLength}
                    min={0.01}
                    step={0.1}
                  />
                  <NumberInput
                    id="override-width"
                    label={`Rill Size (${unitLabel})`}
                    value={overrideWidth}
                    onChange={setOverrideWidth}
                    min={0.01}
                    step={0.1}
                  />
                </div>
              ) : (
                <div className="pp-grid-2">
                  <div className="pp-metric">
                    <div className="pp-metric-label">Cutting Size ({unitLabel})</div>
                    <div className="pp-metric-value">
                      {fmtMeasure(boardLengthDisplay)} {unitLabel}
                    </div>
                    <div className="pp-metric-hint">
                      {otherUnits
                        .map((u) => formatUnitValue(boardLengthMm, u))
                        .join(' · ')}
                    </div>
                  </div>
                  <div className="pp-metric">
                    <div className="pp-metric-label">Rill Size ({unitLabel})</div>
                    <div className="pp-metric-value">
                      {fmtMeasure(boardWidthDisplay)} {unitLabel}
                    </div>
                    <div className="pp-metric-hint">
                      {otherUnits
                        .map((u) => formatUnitValue(boardWidthMm, u))
                        .join(' · ')}
                    </div>
                  </div>
                </div>
              )}

              {manualOverride && (
                <div className="pp-caption">
                  Manual Final Size — Cutting Size:{' '}
                  {otherUnits.map((u) => formatUnitValue(boardLengthMm, u)).join(' · ')}{' '}
                  | Rill Size:{' '}
                  {otherUnits.map((u) => formatUnitValue(boardWidthMm, u)).join(' · ')}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="pp-sub-label">Manual Board Size</div>
              <div className="pp-grid-2">
                <NumberInput
                  id="manual-length"
                  label={`Cutting Size (${unitLabel})`}
                  value={manualLength}
                  onChange={setManualLength}
                  min={0.01}
                  step={0.25}
                />
                <NumberInput
                  id="manual-width"
                  label={`Rill Size (${unitLabel})`}
                  value={manualWidth}
                  onChange={setManualWidth}
                  min={0.01}
                  step={0.25}
                />
              </div>
              <div className="pp-caption">
                Other units — Cutting Size:{' '}
                {otherUnits.map((u) => formatUnitValue(boardLengthMm, u)).join(' · ')} |
                Rill Size:{' '}
                {otherUnits.map((u) => formatUnitValue(boardWidthMm, u)).join(' · ')}
              </div>
            </>
          )}

          {/* Section 3: Paper GSM & Rate */}
          <h3 id="paper-details" className="pp-h3">
            3. Paper GSM &amp; Rate
          </h3>
          <div className="pp-caption">
            Enter paper rate in BDT/KG. Fluting Factor applies only to Fluting Paper.
          </div>
          {activeLayers.map((layer, idx) => (
            <div key={`${effectivePly}-${idx}`} className="pp-card">
              <div className="pp-card-title">
                Layer {idx + 1}: {layer.name}
              </div>
              <div className="pp-grid-layer">
                <div className="pp-field">
                  <label
                    className="pp-label"
                    htmlFor={`layer-name-${effectivePly}-${idx}`}
                  >
                    Paper Name
                  </label>
                  <input
                    id={`layer-name-${effectivePly}-${idx}`}
                    type="text"
                    className="pp-input"
                    value={layer.name}
                    onChange={(e) => updateLayer(idx, { name: e.target.value })}
                  />
                </div>
                <NumberInput
                  id={`layer-gsm-${effectivePly}-${idx}`}
                  label="GSM"
                  value={layer.gsm}
                  onChange={(v) => updateLayer(idx, { gsm: v })}
                  min={1}
                  step={5}
                />
                <NumberInput
                  id={`layer-rate-${effectivePly}-${idx}`}
                  label="Rate (৳/KG)"
                  value={layer.rate_per_kg}
                  onChange={(v) => updateLayer(idx, { rate_per_kg: v })}
                  min={0.01}
                  step={1}
                />
              </div>
            </div>
          ))}

          {/* Section 4: Fluting Factor */}
          <h3 className="pp-h3">4. Fluting Factor</h3>
          <div style={{ maxWidth: 320 }}>
            <NumberInput
              id="fluting-factor"
              label="Fluting Factor"
              value={flutingFactor}
              onChange={setFlutingFactor}
              min={0.01}
              step={0.01}
              decimals={2}
              help="Adjust according to your factory's actual consumption."
            />
          </div>

          {/* Section 5: Extra Costs */}
          <h3 id="extra-costs" className="pp-h3">
            5. Extra Costs
          </h3>
          <div className="pp-caption">
            {effectiveCartonsAcross >= 2
              ? `Enter Printing, Plate, and Die costs per Full Board (${effectiveCartonsAcross} Cartons) or as a Total Order amount. Single carton costs are divided by ${effectiveCartonsAcross}. Lamination is calculated per square inch.`
              : 'Enter Printing, Plate, and Die costs per Carton or as a Total Order amount. Lamination is calculated per square inch.'}
          </div>
          <div className="pp-grid-2">
            {/* Printing */}
            <div className="pp-card">
              <div className="pp-card-title">Printing</div>
              <div className="pp-label">Printing charge basis</div>
              <div className="pp-radio-group">
                <label className="pp-radio-item">
                  <input
                    type="radio"
                    name="basis_Printing"
                    checked={charges.Printing.basis === 'per_sheet'}
                    onChange={() =>
                      setCharges((prev) => ({
                        ...prev,
                        Printing: { ...prev.Printing, basis: 'per_sheet' },
                      }))
                    }
                  />
                  <span>{effectiveCartonsAcross >= 2 ? 'Per Full Board' : 'Per Carton'}</span>
                </label>
                <label className="pp-radio-item">
                  <input
                    type="radio"
                    name="basis_Printing"
                    checked={charges.Printing.basis === 'total_job'}
                    onChange={() =>
                      setCharges((prev) => ({
                        ...prev,
                        Printing: { ...prev.Printing, basis: 'total_job' },
                      }))
                    }
                  />
                  <span>Total Order</span>
                </label>
              </div>
              <NumberInput
                id="charge-printing"
                label="Printing Amount (৳)"
                value={charges.Printing.amount}
                onChange={(amount) =>
                  setCharges((prev) => ({
                    ...prev,
                    Printing: { ...prev.Printing, amount },
                  }))
                }
                min={0}
                step={charges.Printing.basis === 'per_sheet' ? 0.5 : 100}
              />
            </div>

            {/* Plate */}
            <div className="pp-card">
              <div className="pp-card-title">Plate</div>
              <div className="pp-label">Plate charge basis</div>
              <div className="pp-radio-group">
                <label className="pp-radio-item">
                  <input
                    type="radio"
                    name="basis_Plate"
                    checked={charges.Plate.basis === 'per_sheet'}
                    onChange={() =>
                      setCharges((prev) => ({
                        ...prev,
                        Plate: { ...prev.Plate, basis: 'per_sheet' },
                      }))
                    }
                  />
                  <span>{effectiveCartonsAcross >= 2 ? 'Per Full Board' : 'Per Carton'}</span>
                </label>
                <label className="pp-radio-item">
                  <input
                    type="radio"
                    name="basis_Plate"
                    checked={charges.Plate.basis === 'total_job'}
                    onChange={() =>
                      setCharges((prev) => ({
                        ...prev,
                        Plate: { ...prev.Plate, basis: 'total_job' },
                      }))
                    }
                  />
                  <span>Total Order</span>
                </label>
              </div>
              <NumberInput
                id="charge-plate"
                label="Plate Amount (৳)"
                value={charges.Plate.amount}
                onChange={(amount) =>
                  setCharges((prev) => ({
                    ...prev,
                    Plate: { ...prev.Plate, amount },
                  }))
                }
                min={0}
                step={10}
              />
            </div>

            {/* Lamination */}
            <div className="pp-card">
              <div className="pp-segmented-row">
                <strong>Lamination</strong>
                <div className="pp-segmented" role="group" aria-label="Lamination toggle">
                  {(['Yes', 'No'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`pp-segmented-btn ${
                        laminationEnabled === opt ? 'active' : ''
                      }`}
                      onClick={() => setLaminationEnabled(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {laminationEnabled === 'Yes' ? (
                <>
                  <NumberInput
                    id="lamination-rate"
                    label="Lamination Rate (৳ / Sq. Inch)"
                    value={laminationRate}
                    onChange={handleLaminationRateChange}
                    min={0}
                    max={100}
                    step={0.0005}
                    decimals={4}
                    help="Adjusts by ৳0.0005 per click. Rate is saved automatically."
                  />
                  <div className="pp-label">Lamination Type</div>
                  <div className="pp-radio-group">
                    <label className="pp-radio-item">
                      <input
                        type="radio"
                        name="laminationMode"
                        checked={laminationMode === 'Full'}
                        onChange={() => setLaminationMode('Full')}
                      />
                      <span>Full</span>
                    </label>
                    <label className="pp-radio-item">
                      <input
                        type="radio"
                        name="laminationMode"
                        checked={laminationMode === 'Custom'}
                        onChange={() => setLaminationMode('Custom')}
                      />
                      <span>Custom</span>
                    </label>
                  </div>
                  {laminationMode === 'Custom' && (
                    <>
                      <div className="pp-caption">
                        Custom Lamination Size (defaults to Cutting Size &amp; Rill Size;
                        adjust using +/- if needed)
                      </div>
                      <div className="pp-grid-2">
                        <NumberInput
                          id="lam-custom-length"
                          label={`Lamination Length (${unitLabel})`}
                          value={lamCustomLength}
                          onChange={setLamCustomLength}
                          min={0.01}
                          step={0.25}
                        />
                        <NumberInput
                          id="lam-custom-width"
                          label={`Lamination Width (${unitLabel})`}
                          value={lamCustomWidth}
                          onChange={setLamCustomWidth}
                          min={0.01}
                          step={0.25}
                        />
                      </div>
                    </>
                  )}
                  <div className="pp-caption">
                    {effectiveCartonsAcross >= 2
                      ? `${fmtMeasure(lamLengthMm / 25.4)}" × ${fmtMeasure(
                          lamWidthMm / 25.4
                        )}" × ৳${laminationRate.toFixed(4)} = ৳${fmtMoney(
                          laminationPerFullBoard
                        )} / Full Board (৳${fmtMoney(laminationPerCarton)} / Carton)`
                      : `${fmtMeasure(lamLengthMm / 25.4)}" × ${fmtMeasure(
                          lamWidthMm / 25.4
                        )}" × ৳${laminationRate.toFixed(4)} = ৳${fmtMoney(
                          laminationPerCarton
                        )} / Carton`}
                  </div>
                </>
              ) : (
                <div className="pp-caption">
                  Lamination disabled — Amount: ৳0.00 / Carton
                </div>
              )}
            </div>

            {/* Die */}
            <div className="pp-card">
              <div className="pp-card-title">Die</div>
              <div className="pp-label">Die charge basis</div>
              <div className="pp-radio-group">
                <label className="pp-radio-item">
                  <input
                    type="radio"
                    name="basis_Die"
                    checked={charges.Die.basis === 'per_sheet'}
                    onChange={() =>
                      setCharges((prev) => ({
                        ...prev,
                        Die: { ...prev.Die, basis: 'per_sheet' },
                      }))
                    }
                  />
                  <span>{effectiveCartonsAcross >= 2 ? 'Per Full Board' : 'Per Carton'}</span>
                </label>
                <label className="pp-radio-item">
                  <input
                    type="radio"
                    name="basis_Die"
                    checked={charges.Die.basis === 'total_job'}
                    onChange={() =>
                      setCharges((prev) => ({
                        ...prev,
                        Die: { ...prev.Die, basis: 'total_job' },
                      }))
                    }
                  />
                  <span>Total Order</span>
                </label>
              </div>
              <NumberInput
                id="charge-die"
                label="Die Amount (৳)"
                value={charges.Die.amount}
                onChange={(amount) =>
                  setCharges((prev) => ({
                    ...prev,
                    Die: { ...prev.Die, amount },
                  }))
                }
                min={0}
                step={10}
              />
            </div>
          </div>

          {/* Section 6: Delivery Cost */}
          <h3 id="delivery-cost" className="pp-h3">
            6. Delivery Cost
          </h3>
          <div className="pp-caption">
            {effectiveCartonsAcross >= 2
              ? `Enter delivery cost per Full Board (${effectiveCartonsAcross} Cartons) or as a Total Order amount.`
              : 'Enter delivery cost per Carton or as a Total Order amount.'}
          </div>
          <div className="pp-grid-2">
            <NumberInput
              id="delivery-amount"
              label="Delivery Amount (৳)"
              value={deliveryAmount}
              onChange={setDeliveryAmount}
              min={0}
              step={10}
            />
            <div className="pp-field">
              <div className="pp-label">Delivery charge basis</div>
              <div className="pp-radio-group" style={{ marginTop: 10 }}>
                <label className="pp-radio-item">
                  <input
                    type="radio"
                    name="deliveryBasis"
                    checked={deliveryBasis === 'per_sheet'}
                    onChange={() => setDeliveryBasis('per_sheet')}
                  />
                  <span>{effectiveCartonsAcross >= 2 ? 'Per Full Board' : 'Per Carton'}</span>
                </label>
                <label className="pp-radio-item">
                  <input
                    type="radio"
                    name="deliveryBasis"
                    checked={deliveryBasis === 'total_job'}
                    onChange={() => setDeliveryBasis('total_job')}
                  />
                  <span>Total Order</span>
                </label>
              </div>
            </div>
          </div>

          {/* Section 7: Order Quantity */}
          <h3 id="order-quantity" className="pp-h3">
            7. Order Quantity
          </h3>
          <div style={{ maxWidth: 320 }}>
            <NumberInput
              id="order-quantity-input"
              label="Order Quantity (Cartons)"
              value={quantity}
              onChange={(v) => setQuantity(Math.max(1, Math.round(v)))}
              min={1}
              step={100}
            />
          </div>

          {/* Working Cost Percentage */}
          <h3 className="pp-h3">Working Cost Percentage</h3>
          <div className="pp-caption">
            Applied to total paper cost only. Include worker salary, electricity,
            silicate, and other production expenses.
          </div>
          <div style={{ maxWidth: 320 }}>
            <NumberInput
              id="working-cost-pct"
              label="Working Cost (%)"
              value={workingCostPercentage}
              onChange={setWorkingCostPercentage}
              min={0}
              max={500}
              step={0.5}
              decimals={1}
              help="Printing, Plate, Lamination, and Die are excluded here."
            />
          </div>

          <hr className="pp-hr" />

          <button
            type="button"
            className="pp-btn-primary"
            onClick={handleCalculate}
          >
            Calculate
          </button>

          {errorMessage && (
            <div className="pp-alert pp-alert-error">{errorMessage}</div>
          )}

          {lastResult ? (
            <CostResultSection
              result={lastResult}
              customers={customers}
              onSaveQuotation={handleSaveQuotation}
            />
          ) : (
            <div className="pp-alert pp-alert-warning" style={{ marginTop: 14 }}>
              Enter the details above first, then click &apos;Calculate&apos;.
            </div>
          )}

          <hr className="pp-hr" />
          <div className="pp-caption">
            Pacific Packaging - Rate Calculator | Version 2.9 | Master Carton, Self
            Lock Carton &amp; Snap Bottom Lock · Customer List &amp; Inline Suggestions.
          </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

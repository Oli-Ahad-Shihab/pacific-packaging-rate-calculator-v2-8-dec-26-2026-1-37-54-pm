import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALL_TRUE_PERMISSIONS,
  createTeamMember,
  deleteTeamMember,
  EMPTY_PERMISSIONS,
  listTeamMembers,
  type MemberPermissions,
  PERMISSION_ITEMS,
  type PermissionKey,
  SUPER_ADMIN_EMAIL,
  type TeamMemberRecord,
  updateTeamMember,
} from '../../lib/accessControl';
import { LIMITS } from '../../lib/accountsTypes';

interface UsersAccessTabProps {
  currentUserEmail: string;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

const DEFAULT_NEW_PERMISSIONS: MemberPermissions = {
  rateCalculator: true,
  sales: true,
  purchase: false,
  customers: true,
  suppliers: false,
  invoices: true,
  profitLoss: false,
  canDelete: false,
};

export const UsersAccessTab: React.FC<UsersAccessTabProps> = ({
  currentUserEmail,
  onError,
  onSuccess,
}) => {
  const [members, setMembers] = useState<TeamMemberRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [active, setActive] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [permissions, setPermissions] = useState<MemberPermissions>({
    ...DEFAULT_NEW_PERMISSIONS,
  });

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listTeamMembers();
      setMembers(list);
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Failed to load team members.';
      try {
        const parsed = JSON.parse(msg);
        if (parsed && typeof parsed.error === 'string') msg = parsed.error;
      } catch {
        // plain error
      }
      onError(msg);
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const kpis = useMemo(() => {
    const hasSuperInList = members.some((m) => m.email === SUPER_ADMIN_EMAIL);
    const total = members.length + (hasSuperInList ? 0 : 1);
    const activeCount =
      members.filter((m) => m.active).length + (hasSuperInList ? 0 : 1);
    const adminCount =
      members.filter((m) => m.active && m.isAdmin).length + (hasSuperInList ? 0 : 1);
    const disabledCount = members.filter((m) => !m.active).length;
    return { total, activeCount, adminCount, disabledCount };
  }, [members]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.email.toLowerCase().includes(q) ||
        m.displayName.toLowerCase().includes(q)
    );
  }, [members, search]);

  const openAdd = () => {
    setEditingEmail(null);
    setEmail('');
    setDisplayName('');
    setActive(true);
    setIsAdmin(false);
    setPermissions({ ...DEFAULT_NEW_PERMISSIONS });
    setShowForm(true);
  };

  const openEdit = (m: TeamMemberRecord) => {
    setEditingEmail(m.email);
    setEmail(m.email);
    setDisplayName(m.displayName);
    setActive(m.active);
    setIsAdmin(m.isAdmin);
    setPermissions(
      m.isAdmin ? { ...ALL_TRUE_PERMISSIONS } : { ...m.permissions }
    );
    setShowForm(true);
  };

  const togglePermission = (key: PermissionKey) => {
    setPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        email,
        displayName,
        active,
        isAdmin,
        permissions: isAdmin ? { ...ALL_TRUE_PERMISSIONS } : permissions,
      };
      if (editingEmail) {
        await updateTeamMember(payload);
        onSuccess(`Access updated for ${editingEmail}.`);
      } else {
        await createTeamMember(payload);
        onSuccess(`User "${email.trim().toLowerCase()}" added.`);
      }
      setShowForm(false);
      setEditingEmail(null);
      await loadMembers();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save user.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (m: TeamMemberRecord) => {
    if (m.email === SUPER_ADMIN_EMAIL) return;
    try {
      await updateTeamMember({
        email: m.email,
        displayName: m.displayName,
        active: !m.active,
        isAdmin: m.isAdmin,
        permissions: m.permissions,
      });
      onSuccess(
        !m.active
          ? `${m.email} enabled.`
          : `${m.email} disabled.`
      );
      await loadMembers();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleDelete = async (memberEmail: string) => {
    try {
      await deleteTeamMember(memberEmail);
      setConfirmDeleteEmail(null);
      onSuccess(`User "${memberEmail}" removed.`);
      await loadMembers();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to remove user.');
    }
  };

  return (
    <div>
      {/* KPIs */}
      <div className="pp-grid-4" style={{ marginBottom: 16 }}>
        <div className="pp-metric">
          <div className="pp-metric-label">Total Users</div>
          <div className="pp-metric-value">{kpis.total}</div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Active</div>
          <div className="pp-metric-value pp-text-success">{kpis.activeCount}</div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Admins</div>
          <div className="pp-metric-value">{kpis.adminCount}</div>
        </div>
        <div className="pp-metric">
          <div className="pp-metric-label">Disabled</div>
          <div className="pp-metric-value pp-text-danger">{kpis.disabledCount}</div>
        </div>
      </div>

      <div className="pp-alert pp-alert-info" style={{ marginBottom: 12 }}>
        Add team members using their <strong>Google email address</strong>. Users sign in
        with Google and can only access the sections checked below. Your primary admin
        account (<strong>{SUPER_ADMIN_EMAIL}</strong>) always has full access.
      </div>

      {/* Toolbar */}
      <div className="pp-acct-toolbar">
        <div className="pp-search-wrap">
          <Search size={16} />
          <input
            type="text"
            className="pp-input pp-search-input"
            placeholder="Search user by email or name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="pp-acct-toolbar-btns">
          <button
            type="button"
            className="pp-btn-secondary pp-btn-sm"
            disabled={loading}
            onClick={() => void loadMembers()}
          >
            <RefreshCw size={14} className={loading ? 'pp-spin' : undefined} />
            Refresh
          </button>
          <button
            type="button"
            className="pp-btn-primary pp-btn-sm"
            style={{ width: 'auto' }}
            onClick={openAdd}
          >
            <Plus size={16} /> Add User
          </button>
        </div>
      </div>

      {/* Add / Edit User Form */}
      {showForm && (
        <form className="pp-card" onSubmit={handleSave} style={{ marginTop: 12 }}>
          <div className="pp-card-header-row">
            <div className="pp-card-title" style={{ margin: 0 }}>
              {editingEmail ? `Edit Access — ${editingEmail}` : 'Add New User'}
            </div>
            <button
              type="button"
              className="pp-icon-btn"
              onClick={() => setShowForm(false)}
            >
              <X size={16} />
            </button>
          </div>

          <div className="pp-grid-2" style={{ marginTop: 10 }}>
            <div className="pp-field">
              <label className="pp-label">Google Email Address *</label>
              <input
                type="email"
                required
                disabled={Boolean(editingEmail)}
                maxLength={LIMITS.EMAIL}
                className="pp-input"
                placeholder="e.g. staff.name@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Name / Designation</label>
              <input
                maxLength={LIMITS.NAME}
                className="pp-input"
                placeholder="e.g. Mr. Hasan (Sales Officer)"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>
          </div>

          <div className="pp-radio-group" style={{ marginTop: 4, marginBottom: 12 }}>
            <label className="pp-checkbox" style={{ margin: 0 }}>
              <input
                type="checkbox"
                checked={active}
                disabled={editingEmail === SUPER_ADMIN_EMAIL}
                onChange={(e) => setActive(e.target.checked)}
              />
              <span>Account Active (allow sign-in)</span>
            </label>
            <label className="pp-checkbox" style={{ margin: 0 }}>
              <input
                type="checkbox"
                checked={isAdmin}
                disabled={editingEmail === SUPER_ADMIN_EMAIL}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsAdmin(checked);
                  if (checked) {
                    setPermissions({ ...ALL_TRUE_PERMISSIONS });
                  }
                }}
              />
              <span>
                <strong>Full Admin</strong> (all sections + manage users)
              </span>
            </label>
          </div>

          <div className="pp-metric-label-row" style={{ marginBottom: 6 }}>
            <div className="pp-sub-label" style={{ margin: 0 }}>
              Section Access Permissions
            </div>
            {!isAdmin && (
              <div style={{ display: 'flex', gap: 12 }}>
                <button
                  type="button"
                  className="pp-metric-reset"
                  onClick={() => setPermissions({ ...ALL_TRUE_PERMISSIONS })}
                >
                  Select All
                </button>
                <button
                  type="button"
                  className="pp-metric-reset"
                  onClick={() => setPermissions({ ...EMPTY_PERMISSIONS })}
                >
                  Clear All
                </button>
              </div>
            )}
          </div>

          <div className="pp-perm-grid">
            {PERMISSION_ITEMS.map((item) => {
              const checked = isAdmin || permissions[item.key];
              return (
                <label
                  key={item.key}
                  className={`pp-perm-item ${checked ? 'checked' : ''} ${
                    isAdmin ? 'disabled' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isAdmin}
                    onChange={() => togglePermission(item.key)}
                  />
                  <div>
                    <div className="pp-perm-title">{item.label}</div>
                    <div className="pp-perm-hint">{item.hint}</div>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="pp-form-actions" style={{ marginTop: 14 }}>
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="pp-btn-primary pp-btn-sm"
              style={{ width: 'auto' }}
              disabled={saving}
            >
              {saving ? 'Saving...' : editingEmail ? 'Update Access' : 'Save User'}
            </button>
          </div>
        </form>
      )}

      {/* Users Table */}
      <div className="pp-table-wrap" style={{ marginTop: 12 }}>
        <table className="pp-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Role</th>
              <th>Status</th>
              <th>Allowed Sections</th>
              <th className="pp-num">Actions</th>
            </tr>
          </thead>
          <tbody>
            {/* Always display primary super admin row */}
            <tr>
              <td>
                <strong>{SUPER_ADMIN_EMAIL}</strong>
                <div className="pp-caption" style={{ margin: 0 }}>
                  Primary Owner{' '}
                  {currentUserEmail === SUPER_ADMIN_EMAIL ? '(You)' : ''}
                </div>
              </td>
              <td>
                <span className="pp-status-badge pp-status-paid">
                  <Shield size={11} /> SUPER ADMIN
                </span>
              </td>
              <td>
                <span className="pp-status-badge pp-status-paid">ACTIVE</span>
              </td>
              <td>All sections &amp; User Management</td>
              <td className="pp-num">
                <span className="pp-caption" style={{ margin: 0 }}>
                  Protected
                </span>
              </td>
            </tr>

            {filtered
              .filter((m) => m.email !== SUPER_ADMIN_EMAIL)
              .map((m) => {
                const enabledLabels = m.isAdmin
                  ? ['All sections & User Management']
                  : PERMISSION_ITEMS.filter((p) => m.permissions[p.key]).map(
                      (p) => p.label
                    );
                return (
                  <tr key={m.email}>
                    <td>
                      <strong>{m.displayName || m.email}</strong>
                      <div className="pp-caption" style={{ margin: 0 }}>
                        {m.email}
                        {currentUserEmail === m.email ? ' (You)' : ''}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`pp-status-badge ${
                          m.isAdmin ? 'pp-status-paid' : 'pp-status-partial'
                        }`}
                      >
                        {m.isAdmin ? 'ADMIN' : 'CUSTOM'}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`pp-status-badge ${
                          m.active ? 'pp-status-paid' : 'pp-status-unpaid'
                        }`}
                        style={{ border: 'none', cursor: 'pointer' }}
                        title="Click to toggle active/disabled"
                        onClick={() => void handleToggleActive(m)}
                      >
                        {m.active ? 'ACTIVE' : 'DISABLED'}
                      </button>
                    </td>
                    <td>
                      {enabledLabels.length > 0 ? (
                        <div className="pp-perm-tags">
                          {enabledLabels.map((lbl) => (
                            <span key={lbl} className="pp-perm-tag">
                              {lbl}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="pp-caption" style={{ margin: 0 }}>
                          No sections enabled
                        </span>
                      )}
                    </td>
                    <td className="pp-num">
                      <div className="pp-row-actions">
                        <button
                          type="button"
                          className="pp-icon-btn"
                          title="Edit Access"
                          onClick={() => openEdit(m)}
                        >
                          <Pencil size={15} />
                        </button>
                        {confirmDeleteEmail === m.email ? (
                          <>
                            <button
                              type="button"
                              className="pp-btn-danger-sm"
                              onClick={() => void handleDelete(m.email)}
                            >
                              Remove
                            </button>
                            <button
                              type="button"
                              className="pp-icon-btn"
                              onClick={() => setConfirmDeleteEmail(null)}
                            >
                              <X size={14} />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="pp-icon-btn"
                            title="Remove User"
                            onClick={() => setConfirmDeleteEmail(m.email)}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

            {filtered.filter((m) => m.email !== SUPER_ADMIN_EMAIL).length === 0 && (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', padding: 18 }}>
                  {members.length === 0
                    ? 'No team members added yet. Click "Add User" to invite someone by Google email.'
                    : 'No matching users found.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

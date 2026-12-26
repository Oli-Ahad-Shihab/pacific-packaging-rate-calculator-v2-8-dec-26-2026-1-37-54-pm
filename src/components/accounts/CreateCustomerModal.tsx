import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { createCustomer } from '../../lib/accountsService';
import { LIMITS } from '../../lib/accountsTypes';

interface CreateCustomerModalProps {
  initialName?: string;
  onClose: () => void;
  onCreated: (created: { id: string; name: string; company: string }) => void;
}

export const CreateCustomerModal: React.FC<CreateCustomerModalProps> = ({
  initialName = '',
  onClose,
  onCreated,
}) => {
  const [name, setName] = useState(initialName);
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setErrorMsg(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMsg('Company name is required.');
      return;
    }

    setSaving(true);
    try {
      const id = await createCustomer({
        name: trimmedName,
        company,
        phone,
        email,
        address,
        openingBalance: Number(openingBalance) || 0,
        notes,
      });
      onCreated({ id, name: trimmedName, company: company.trim() });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to create customer.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="pp-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Create New Customer"
      onClick={onClose}
    >
      <div
        className="pp-modal-dialog"
        style={{ maxWidth: 680 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pp-modal-toolbar">
          <strong>Create New Customer</strong>
          <button
            type="button"
            className="pp-icon-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        <form className="pp-modal-body" onSubmit={handleSubmit}>
          {errorMsg && (
            <div className="pp-alert pp-alert-error" style={{ marginTop: 0 }}>
              {errorMsg}
            </div>
          )}

          <div className="pp-grid-2">
            <div className="pp-field">
              <label className="pp-label">Company Name *</label>
              <input
                required
                autoFocus
                maxLength={LIMITS.NAME}
                className="pp-input"
                placeholder="e.g. Rahim Packaging Ltd."
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Contact Person</label>
              <input
                maxLength={LIMITS.COMPANY}
                className="pp-input"
                placeholder="e.g. Mr. Rahim"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Phone</label>
              <input
                maxLength={LIMITS.PHONE}
                className="pp-input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Email</label>
              <input
                type="email"
                maxLength={LIMITS.EMAIL}
                className="pp-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Opening Receivable Due (৳)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                className="pp-input"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Address</label>
              <input
                maxLength={LIMITS.ADDRESS}
                className="pp-input"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          </div>
          <div className="pp-field">
            <label className="pp-label">Notes</label>
            <input
              maxLength={LIMITS.NOTES}
              className="pp-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="pp-form-actions" style={{ marginTop: 14 }}>
            <button
              type="button"
              className="pp-btn-secondary pp-btn-sm"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="pp-btn-primary pp-btn-sm"
              style={{ width: 'auto' }}
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save Customer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

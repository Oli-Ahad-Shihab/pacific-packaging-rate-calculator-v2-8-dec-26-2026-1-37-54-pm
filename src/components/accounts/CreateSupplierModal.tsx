import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { createPurchaseParty } from '../../lib/accountsService';
import { LIMITS, MATERIAL_TYPES, type PurchaseParty } from '../../lib/accountsTypes';
import {
  buildMaterialOptions,
  loadCustomMaterials,
  saveCustomMaterial,
} from '../../lib/materialOptions';

interface CreateSupplierModalProps {
  initialName?: string;
  suppliers: PurchaseParty[];
  onClose: () => void;
  onCreated: (created: { id: string; name: string; materialType: string }) => void;
}

export const CreateSupplierModal: React.FC<CreateSupplierModalProps> = ({
  initialName = '',
  suppliers,
  onClose,
  onCreated,
}) => {
  const [name, setName] = useState(initialName);
  const [contactPerson, setContactPerson] = useState('');
  const [materialType, setMaterialType] = useState(MATERIAL_TYPES[0]);
  const [customMaterialType, setCustomMaterialType] = useState('');
  const [savedCustomMaterials, setSavedCustomMaterials] = useState<string[]>(() =>
    loadCustomMaterials()
  );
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

  const materialOptions = useMemo(
    () => buildMaterialOptions(savedCustomMaterials, suppliers),
    [savedCustomMaterials, suppliers]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setErrorMsg(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMsg('Supplier name is required.');
      return;
    }
    const resolvedMaterial =
      materialType === 'Other' ? customMaterialType.trim() : materialType;
    if (!resolvedMaterial) {
      setErrorMsg('Please enter a custom material type.');
      return;
    }

    setSaving(true);
    try {
      if (materialType === 'Other') {
        setSavedCustomMaterials(saveCustomMaterial(resolvedMaterial));
      }
      const id = await createPurchaseParty({
        name: trimmedName,
        company: '',
        contactPerson,
        phone,
        email,
        address,
        materialType: resolvedMaterial,
        openingBalance: Number(openingBalance) || 0,
        notes,
      });
      onCreated({ id, name: trimmedName, materialType: resolvedMaterial });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to create supplier.'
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
      aria-label="Create New Supplier"
      onClick={onClose}
    >
      <div
        className="pp-modal-dialog"
        style={{ maxWidth: 680 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pp-modal-toolbar">
          <strong>Create New Supplier</strong>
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
              <label className="pp-label">Supplier Name *</label>
              <input
                required
                autoFocus
                maxLength={LIMITS.NAME}
                className="pp-input"
                placeholder="e.g. Meghna Paper Mills"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Contact Person</label>
              <input
                maxLength={LIMITS.NAME}
                className="pp-input"
                placeholder="e.g. Mr. Karim"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
              />
            </div>
            <div className="pp-field">
              <label className="pp-label">Material Type</label>
              <select
                className="pp-select"
                value={materialType}
                onChange={(e) => {
                  setMaterialType(e.target.value);
                  if (e.target.value !== 'Other') setCustomMaterialType('');
                }}
              >
                {materialOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            {materialType === 'Other' && (
              <div className="pp-field">
                <label className="pp-label">Custom Material Type *</label>
                <input
                  required
                  maxLength={LIMITS.MATERIAL_TYPE}
                  className="pp-input"
                  placeholder="Enter material name (saved for next use)"
                  value={customMaterialType}
                  onChange={(e) => setCustomMaterialType(e.target.value)}
                />
              </div>
            )}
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
              <label className="pp-label">Opening Payable Due (৳)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                className="pp-input"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
              />
            </div>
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
              {saving ? 'Saving...' : 'Save Supplier'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

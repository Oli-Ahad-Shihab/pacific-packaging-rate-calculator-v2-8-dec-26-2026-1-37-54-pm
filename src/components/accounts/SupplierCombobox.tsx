import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { PurchaseParty } from '../../lib/accountsTypes';

interface SupplierComboboxProps {
  suppliers: PurchaseParty[];
  selectedSupplierId: string;
  onSelectSupplier: (supplier: PurchaseParty | null) => void;
  onOpenCreateModal: (initialName: string) => void;
  inputText: string;
  onInputTextChange: (text: string) => void;
  allowCreate?: boolean;
}

export const SupplierCombobox: React.FC<SupplierComboboxProps> = ({
  suppliers,
  selectedSupplierId,
  onSelectSupplier,
  onOpenCreateModal,
  inputText,
  onInputTextChange,
  allowCreate = true,
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const matches = useMemo(() => {
    const q = inputText.trim().toLowerCase();
    if (!q) return suppliers.slice(0, 20);
    return suppliers
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.contactPerson || '').toLowerCase().includes(q) ||
          (s.materialType || '').toLowerCase().includes(q) ||
          (s.phone || '').toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [suppliers, inputText]);

  const trimmed = inputText.trim();
  const hasExact =
    trimmed.length > 0 &&
    suppliers.some((s) => s.name.trim().toLowerCase() === trimmed.toLowerCase());

  return (
    <div className="pp-combo" ref={wrapRef}>
      <div className="pp-search-wrap" style={{ minWidth: 0 }}>
        <Search size={15} />
        <input
          type="text"
          className="pp-input pp-search-input"
          placeholder="Type supplier name, material, or phone..."
          value={inputText}
          aria-expanded={open}
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            const nextVal = e.target.value;
            onInputTextChange(nextVal);
            if (selectedSupplierId) {
              const current = suppliers.find((s) => s.id === selectedSupplierId);
              if (!current || current.name !== nextVal) {
                onSelectSupplier(null);
              }
            }
            setOpen(true);
          }}
        />
      </div>

      {open && (
        <div className="pp-combo-menu" role="listbox">
          {matches.length > 0 ? (
            matches.map((s) => {
              const isSelected = s.id === selectedSupplierId;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className="pp-combo-option"
                  style={
                    isSelected
                      ? { background: 'var(--nav-link-hover)', fontWeight: 600 }
                      : undefined
                  }
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onSelectSupplier(s);
                    onInputTextChange(s.name);
                    setOpen(false);
                  }}
                >
                  <div>{s.name}</div>
                  <div className="pp-caption" style={{ margin: 0 }}>
                    {[s.materialType, s.contactPerson, s.phone]
                      .filter(Boolean)
                      .join(' · ') || 'No extra details'}
                  </div>
                </button>
              );
            })
          ) : (
            <div className="pp-caption" style={{ padding: '8px 12px', margin: 0 }}>
              No matching supplier found.
            </div>
          )}

          {allowCreate && (
            <button
              type="button"
              className="pp-combo-option pp-combo-new"
              style={{
                borderTop: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontWeight: 600,
                fontStyle: 'normal',
              }}
              onMouseDown={(e) => {
                e.preventDefault();
                setOpen(false);
                onOpenCreateModal(hasExact ? '' : trimmed);
              }}
            >
              <Plus size={14} />
              {trimmed && !hasExact
                ? `Create New Supplier "${trimmed}"`
                : 'Create New Supplier'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

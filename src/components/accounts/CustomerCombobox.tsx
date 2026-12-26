import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { AccountCustomer } from '../../lib/accountsTypes';

interface CustomerComboboxProps {
  customers: AccountCustomer[];
  selectedCustomerId: string;
  onSelectCustomer: (customer: AccountCustomer | null) => void;
  onOpenCreateModal: (initialName: string) => void;
  inputText: string;
  onInputTextChange: (text: string) => void;
  allowCreate?: boolean;
}

export const CustomerCombobox: React.FC<CustomerComboboxProps> = ({
  customers,
  selectedCustomerId,
  onSelectCustomer,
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
    if (!q) return customers.slice(0, 20);
    return customers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.company || '').toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q) ||
          (c.email || '').toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [customers, inputText]);

  const trimmed = inputText.trim();
  const hasExact =
    trimmed.length > 0 &&
    customers.some((c) => c.name.trim().toLowerCase() === trimmed.toLowerCase());

  return (
    <div className="pp-combo" ref={wrapRef}>
      <div className="pp-search-wrap" style={{ minWidth: 0 }}>
        <Search size={15} />
        <input
          type="text"
          className="pp-input pp-search-input"
          placeholder="Type company name, contact person, or phone..."
          value={inputText}
          aria-expanded={open}
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            const nextVal = e.target.value;
            onInputTextChange(nextVal);
            if (selectedCustomerId) {
              const current = customers.find((c) => c.id === selectedCustomerId);
              if (!current || current.name !== nextVal) {
                onSelectCustomer(null);
              }
            }
            setOpen(true);
          }}
        />
      </div>

      {open && (
        <div className="pp-combo-menu" role="listbox">
          {matches.length > 0 ? (
            matches.map((c) => {
              const isSelected = c.id === selectedCustomerId;
              return (
                <button
                  key={c.id}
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
                    onSelectCustomer(c);
                    onInputTextChange(c.name);
                    setOpen(false);
                  }}
                >
                  <div>{c.name}</div>
                  <div className="pp-caption" style={{ margin: 0 }}>
                    {[c.company, c.phone].filter(Boolean).join(' · ') ||
                      'No extra details'}
                  </div>
                </button>
              );
            })
          ) : (
            <div className="pp-caption" style={{ padding: '8px 12px', margin: 0 }}>
              No matching customer found.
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
                ? `Create New Customer "${trimmed}"`
                : 'Create New Customer'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

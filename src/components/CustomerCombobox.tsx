import React, { useState, useRef, useEffect } from 'react';

interface CustomerComboboxProps {
  id?: string;
  label: string;
  value: string;
  options: string[];
  placeholder: string;
  onChange: (value: string) => void;
  onSelectExisting: (value: string) => void;
}

/**
 * Inline searchable suggestion field mirroring Streamlit 1.47
 * st.selectbox(..., accept_new_options=True) from v2.8.
 */
export const CustomerCombobox: React.FC<CustomerComboboxProps> = ({
  id,
  label,
  value,
  options,
  placeholder,
  onChange,
  onSelectExisting,
}) => {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const query = value.trim().toLowerCase();
  const filtered = query
    ? options.filter((opt) => opt.toLowerCase().includes(query))
    : options;

  const exactMatch = options.some((opt) => opt.trim().toLowerCase() === query);

  return (
    <div className="pp-field pp-combo" ref={wrapperRef}>
      <label className="pp-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="text"
        className="pp-input"
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
      />
      {open && (filtered.length > 0 || (query && !exactMatch)) && (
        <div className="pp-combo-menu" role="listbox">
          {filtered.map((opt) => (
            <button
              key={opt}
              type="button"
              className="pp-combo-option"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(opt);
                onSelectExisting(opt);
                setOpen(false);
              }}
            >
              {opt}
            </button>
          ))}
          {query && !exactMatch && (
            <button
              type="button"
              className="pp-combo-option pp-combo-new"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(value.trim());
                setOpen(false);
              }}
            >
              Use as new: &ldquo;{value.trim()}&rdquo;
            </button>
          )}
        </div>
      )}
    </div>
  );
};

import React from 'react';

interface NumberInputProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  help?: string;
  id?: string;
}

export const NumberInput: React.FC<NumberInputProps> = ({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  decimals,
  help,
  id,
}) => {
  const clamp = (n: number) => {
    let next = n;
    if (min !== undefined && next < min) next = min;
    if (max !== undefined && next > max) next = max;
    // Prevent IEEE 754 noise like 0.006500000000000001
    const factor = decimals !== undefined ? Math.pow(10, decimals) : 1_000_000;
    return Math.round(next * factor) / factor;
  };

  const handleStep = (dir: 1 | -1) => {
    const base = Number.isFinite(value) ? value : min ?? 0;
    onChange(clamp(base + dir * step));
  };

  const handleInput = (raw: string) => {
    if (raw === '' || raw === '-') return;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    onChange(clamp(Number.isFinite(value) ? value : min ?? 0));
  };

  const displayValue =
    decimals !== undefined && Number.isFinite(value)
      ? value.toFixed(decimals)
      : Number.isFinite(value)
      ? String(Number(value.toFixed(6)))
      : '';

  return (
    <div className="pp-field">
      <label className="pp-label" htmlFor={id}>
        {label}
      </label>
      <div className="pp-number-wrap">
        <input
          id={id}
          type="number"
          value={displayValue}
          min={min}
          max={max}
          step={step}
          onChange={(e) => handleInput(e.target.value)}
          onBlur={handleBlur}
        />
        <button
          type="button"
          className="pp-number-btn"
          aria-label={`Decrease ${label}`}
          onClick={() => handleStep(-1)}
          disabled={min !== undefined && value <= min}
        >
          −
        </button>
        <button
          type="button"
          className="pp-number-btn"
          aria-label={`Increase ${label}`}
          onClick={() => handleStep(1)}
          disabled={max !== undefined && value >= max}
        >
          +
        </button>
      </div>
      {help && <div className="pp-help">{help}</div>}
    </div>
  );
};

import { useEffect, useState, type ReactNode } from 'react';
import type { Operator } from '@caculater/lp-core';
import { OP_SYMBOL } from '../format.ts';

/**
 * A number box that lets the user type freely ("", "-", "1.") and commits only parseable values. It follows the
 * outside value whenever that changes for another reason (an example was loaded, a row was removed).
 */
export function NumberInput({ value, onChange, label, min, className }: {
  value: number;
  onChange: (v: number) => void;
  label: string;
  min?: number;
  className?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    if (Number(text) !== value || text.trim() === '') setText(String(value));
    // Only react to outside changes, not to every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const invalid = text.trim() === '' || !Number.isFinite(Number(text)) || (min != null && Number(text) < min);
  return (
    <input
      className={`field num ${className ?? ''}`}
      type="text"
      inputMode="decimal"
      aria-label={label}
      aria-invalid={invalid || undefined}
      value={text}
      onChange={e => {
        setText(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value.trim() !== '' && Number.isFinite(n) && (min == null || n >= min)) onChange(n);
      }}
      onBlur={() => {
        if (invalid) setText(String(value));
      }}
    />
  );
}

export function TextInput({ value, onChange, label, className }: { value: string; onChange: (v: string) => void; label: string; className?: string }) {
  return <input className={`field ${className ?? ''}`} type="text" aria-label={label} value={value} onChange={e => onChange(e.target.value)} />;
}

export function OperatorSelect({ value, onChange, label }: { value: Operator; onChange: (v: Operator) => void; label: string }) {
  return (
    <select className="field op" aria-label={label} value={value} onChange={e => onChange(e.target.value as Operator)}>
      {(['<=', '>=', '='] as const).map(op => (
        <option key={op} value={op}>
          {OP_SYMBOL[op]}
        </option>
      ))}
    </select>
  );
}

/** A row of text toggles; exactly one is pressed. */
export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(o => (
        <button key={o.value} type="button" className="text-toggle" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <span className="stepper" role="group" aria-label={label}>
      <button type="button" className="icon-btn" aria-label={`減少${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        −
      </button>
      <span className="stepper-value">{value}</span>
      <button type="button" className="icon-btn" aria-label={`增加${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </span>
  );
}

export function RemoveButton({ onClick, label, disabled }: { onClick: () => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" className="icon-btn remove" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M2 2l8 8M10 2l-8 8" />
      </svg>
    </button>
  );
}

export function AddButton({ onClick, children, disabled }: { onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" className="add-btn" onClick={onClick} disabled={disabled}>
      + {children}
    </button>
  );
}

/** A labelled block inside an editor: small faint heading, then content. */
export function Block({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="block">
      <div className="block-head">
        <h3 className="block-title">{title}</h3>
        {aside}
      </div>
      {children}
    </div>
  );
}

/** Immutable helpers for editing arrays and matrices in params. */
export const setAt = <T,>(arr: readonly T[], i: number, v: T): T[] => arr.map((x, k) => (k === i ? v : x));
export const removeAt = <T,>(arr: readonly T[], i: number): T[] => arr.filter((_, k) => k !== i);
export const setCell = (m: readonly number[][], r: number, c: number, v: number): number[][] =>
  m.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : [...row]));

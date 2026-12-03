import type { Operator, VarType } from '@caculater/lp-core';

const SUB = '₀₁₂₃₄₅₆₇₈₉';

/** Rounds to at most `decimals` places and drops trailing zeros; −0 and tiny values print as 0. */
export function fmt(value: number | null | undefined, decimals = 4): string {
  if (value == null || !Number.isFinite(value)) return value === Infinity ? '∞' : value === -Infinity ? '−∞' : '—';
  if (Math.abs(value) < 1e-9) return '0';
  const f = 10 ** decimals;
  return (Math.round(value * f) / f).toLocaleString('en-US', { maximumFractionDigits: decimals }).replace('-', '−');
}

export const sub = (n: number) => String(n).replace(/\d/g, d => SUB[Number(d)]);
export const varSymbol = (i: number) => `x${sub(i + 1)}`;

export const OP_SYMBOL: Record<Operator, string> = { '<=': '≤', '>=': '≥', '=': '=' };
export const OP_WORD: Record<Operator, string> = { '<=': '最多', '>=': '至少', '=': '剛好' };

export const VAR_TYPE_LABEL: Record<VarType, string> = { cont: '連續 ≥ 0', free: '自由', int: '整數', bin: '0-1' };

/** "3x₁ − x₂ + 2x₃": zero terms dropped, unit coefficients bare. */
export function linearExpression(coeffs: number[]): string {
  const terms: string[] = [];
  coeffs.forEach((c, i) => {
    if (Math.abs(c) < 1e-12) return;
    const abs = Math.abs(c);
    const body = `${abs === 1 ? '' : fmt(abs)}${varSymbol(i)}`;
    terms.push(terms.length === 0 ? (c < 0 ? `−${body}` : body) : `${c < 0 ? '−' : '+'} ${body}`);
  });
  return terms.length ? terms.join(' ') : '0';
}

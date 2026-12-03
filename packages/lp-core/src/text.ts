import { createLpModel, type LpModel, type Operator, type VarType } from './model.ts';

/**
 * Plain-text form of a model, so a model can be written or edited as math:
 *
 *   max Z = 20 A + 15 B
 *   s.t.
 *     原料: 2 A + B <= 20
 *     A + 3 B <= 35
 *     A, B >= 0
 *     A int
 *
 * `formatModel` and `parseModel` are inverses for everything except the objective unit, which is not part of the text.
 */

export const MAX_TEXT_VARS = 12;

const IDENT_START = 'A-Za-z_\\u3400-\\u9fff';
const IDENT_PART = `${IDENT_START}0-9\\u2080-\\u2089→`;
const IDENT = new RegExp(`^[${IDENT_START}][${IDENT_PART}]*`);
const NUMBER = /^(\d+(\.\d*)?|\.\d+)/;
const WHOLE_IDENT = new RegExp(`^[${IDENT_START}][${IDENT_PART}]*$`);

/** True when `name` can be written in a formula as a variable. */
export const isVariableName = (name: string): boolean => WHOLE_IDENT.test(name);

/** Strips everything a formula could not carry; the result may be empty. */
export function cleanVariableName(raw: string): string {
  const kept = [...raw].filter(ch => new RegExp(`[${IDENT_PART}]`).test(ch)).join('');
  return kept.replace(new RegExp(`^[^${IDENT_START}]+`), '');
}

const defaultConstraintName = (i: number) => `限制式 ${i + 1}`;

function term(coef: number, name: string, first: boolean): string {
  const abs = Math.abs(coef);
  const body = abs === 1 ? name : `${abs} ${name}`;
  if (first) return coef < 0 ? `-${body}` : body;
  return `${coef < 0 ? '-' : '+'} ${body}`;
}

function expression(coeffs: number[], names: string[], keepZeros: boolean): string {
  const parts: string[] = [];
  coeffs.forEach((c, i) => {
    if (c === 0 && !keepZeros) return;
    parts.push(c === 0 ? (parts.length ? `+ 0 ${names[i]}` : `0 ${names[i]}`) : term(c, names[i], parts.length === 0));
  });
  if (parts.length) return parts.join(' ');
  return names.length ? `0 ${names[0]}` : '0';
}

export function formatModel(model: LpModel): string {
  const names = model.varNames;
  const lines = [`${model.type} Z = ${expression(model.objCoeffs, names, true)}`, 's.t.'];
  model.constraints.forEach((c, i) => {
    const label = c.name === defaultConstraintName(i) ? '' : `${c.name}: `;
    lines.push(`  ${label}${expression(c.coeffs, names, false)} ${c.op} ${c.rhs}`);
  });
  const pick = (types: VarType[]) => names.filter((_, i) => types.includes(model.varTypes[i]));
  const nonneg = pick(['cont', 'int']);
  if (nonneg.length) lines.push(`  ${nonneg.join(', ')} >= 0`);
  for (const [type, word] of [['int', 'int'], ['bin', 'bin'], ['free', 'free']] as const) {
    const list = pick([type]);
    if (list.length) lines.push(`  ${list.join(', ')} ${word}`);
  }
  return lines.join('\n');
}

export type ParseResult = { ok: true; model: LpModel; notes: string[] } | { ok: false; errors: string[] };

interface Linear {
  /** Variables written more than once in this expression; their terms were added together. */
  merged: Set<string>;
  coeffs: Map<string, number>;
  constant: number;
}

class LineError extends Error {}

function parseLinear(src: string, register: (name: string) => void): Linear {
  const coeffs = new Map<string, number>();
  const merged = new Set<string>();
  let constant = 0;
  let s = src.trim();
  if (s === '') throw new LineError('式子是空的');
  let first = true;
  while (s.length) {
    let sign = 1;
    let sawSign = false;
    while (s[0] === '+' || s[0] === '-') {
      if (s[0] === '-') sign = -sign;
      sawSign = true;
      s = s.slice(1).trimStart();
    }
    if (!first && !sawSign) throw new LineError(`看不懂「${s.split(/\s/)[0]}」，項與項之間要用 + 或 −`);
    first = false;
    const num = NUMBER.exec(s);
    let value: number | null = null;
    if (num) {
      value = Number(num[0]);
      s = s.slice(num[0].length).trimStart();
    }
    if (s[0] === '*') s = s.slice(1).trimStart();
    else if (value === null && s.length === 0) throw new LineError('式子結尾多了正負號');
    const id = IDENT.exec(s);
    if (id) {
      s = s.slice(id[0].length).trimStart();
      register(id[0]);
      if (coeffs.has(id[0])) merged.add(id[0]);
      coeffs.set(id[0], (coeffs.get(id[0]) ?? 0) + sign * (value ?? 1));
    } else if (value !== null) {
      constant += sign * value;
    } else {
      throw new LineError(`看不懂「${s.split(/\s/)[0]}」`);
    }
  }
  return { coeffs, constant, merged };
}

const normalize = (line: string) =>
  line
    .replace(/[＋]/g, '+')
    .replace(/[−－–—]/g, '-')
    .replace(/[×＊·]/g, '*')
    .replace(/[，、]/g, ',')
    .replace(/＜/g, '<')
    .replace(/＞/g, '>')
    .replace(/＝/g, '=')
    .replace(/：/g, ':')
    .replace(/≤|⩽|≦|=</g, '<=')
    .replace(/≥|⩾|≧|=>/g, '>=')
    .replace(/\*{2,}/g, '*');

const HEAD = /^(maximi[sz]e|minimi[sz]e|max|min|最大化|最小化|極大化|極小化|極大|極小|最大|最小)\s*(?:z\s*=\s*)?/i;
const SECTION = /^(s\.?\s?t\.?|subject\s+to|such\s+that|限制式?|限制條件|受限於|條件)\s*:?\s*$/i;
const KEYWORD: Record<string, VarType> = {
  int: 'int', integer: 'int', 整數: 'int', 整數變數: 'int',
  bin: 'bin', binary: 'bin', '0-1': 'bin', 二元: 'bin', 零壹: 'bin',
  free: 'free', 自由: 'free', 不限: 'free', 不限正負: 'free',
};

export function parseModel(text: string, unit = ''): ParseResult {
  const errors: string[] = [];
  const names: string[] = [];
  const register = (n: string) => {
    if (!names.includes(n)) names.push(n);
  };
  const types = new Map<string, VarType>();
  let type: 'max' | 'min' | null = null;
  let objective: Linear | null = null;
  const rows: Array<{ name: string | null; left: Linear; op: Operator; right: Linear }> = [];

  const lines = text.split(/\r?\n/);
  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const line = normalize(raw).replace(/(#|\/\/).*$/, '').trim();
    if (line === '' || SECTION.test(line)) return;
    const fail = (msg: string) => errors.push(`第 ${lineNo} 行：${msg}`);
    try {
      if (!type) {
        const head = HEAD.exec(line);
        if (!head) return fail('第一行要先寫目標，例如「max Z = 3x + 2y」');
        const word = head[1].toLowerCase();
        type = word.startsWith('max') || word.startsWith('最大') || word.startsWith('極大') ? 'max' : 'min';
        objective = parseLinear(line.slice(head[0].length), register);
        return;
      }
      if (HEAD.test(line) && !/(<=|>=|=|<|>)/.test(line.replace(HEAD, ''))) return fail('目標只能寫一次');

      // "A, B int" / "x free" / "x bin": a variable type line.
      const kw = /^(.*?)[\s,]+([A-Za-z0-9\-一-鿿]+)$/.exec(line);
      if (kw && KEYWORD[kw[2].toLowerCase()] && !/[<>=]/.test(line)) {
        for (const n of kw[1].split(',').map(x => x.trim()).filter(Boolean)) {
          if (!isVariableName(n)) return fail(`「${n}」不是變數名稱`);
          register(n);
          types.set(n, KEYWORD[kw[2].toLowerCase()]);
        }
        return;
      }

      let label: string | null = null;
      let body = line;
      const colon = line.indexOf(':');
      if (colon !== -1) {
        label = line.slice(0, colon).trim() || null;
        body = line.slice(colon + 1).trim();
      }
      const rel = /(<=|>=|<|>|=)/.exec(body);
      if (!rel) return fail('限制式需要 ≤、≥ 或 =');
      const op: Operator = rel[1] === '<=' || rel[1] === '<' ? '<=' : rel[1] === '>=' || rel[1] === '>' ? '>=' : '=';
      const leftSrc = body.slice(0, rel.index);
      const rightSrc = body.slice(rel.index + rel[1].length);
      if (/(<=|>=|<|>|=)/.test(rightSrc)) return fail('一條限制式只能有一個 ≤、≥ 或 =');

      // "A, B >= 0": the usual non-negativity line, not a constraint.
      if (op === '>=' && leftSrc.includes(',') && /^\s*0+(\.0*)?\s*$/.test(rightSrc)) {
        for (const n of leftSrc.split(',').map(x => x.trim()).filter(Boolean)) {
          if (!isVariableName(n)) return fail(`「${n}」不是變數名稱`);
          register(n);
          if (types.get(n) === 'free') types.delete(n);
        }
        return;
      }
      if (op === '>=' && isVariableName(leftSrc.trim()) && /^\s*0+(\.0*)?\s*$/.test(rightSrc)) {
        register(leftSrc.trim());
        if (types.get(leftSrc.trim()) === 'free') types.delete(leftSrc.trim());
        return;
      }
      rows.push({ name: label, left: parseLinear(leftSrc, register), op, right: parseLinear(rightSrc, register) });
    } catch (e) {
      if (e instanceof LineError) fail(e.message);
      else throw e;
    }
  });

  if (errors.length === 0 && !type) errors.push('還沒有目標，例如「max Z = 3x + 2y」');
  if (errors.length === 0 && names.length === 0) errors.push('沒有任何變數');
  if (names.length > MAX_TEXT_VARS) errors.push(`變數最多 ${MAX_TEXT_VARS} 個`);
  if (errors.length) return { ok: false, errors };

  const obj = objective as Linear | null;
  const model = createLpModel({
    type: type ?? 'max',
    unit,
    numVars: names.length,
    varNames: names,
    varTypes: names.map(n => types.get(n) ?? 'cont'),
    objCoeffs: names.map(n => obj?.coeffs.get(n) ?? 0),
    constraints: rows.map((r, i) => ({
      name: r.name ?? defaultConstraintName(i),
      coeffs: names.map(n => (r.left.coeffs.get(n) ?? 0) - (r.right.coeffs.get(n) ?? 0)),
      op: r.op,
      rhs: r.right.constant - r.left.constant,
    })),
  });
  // Objective constants shift Z but not the optimum point; they are not supported, so say so instead of dropping them.
  if (obj && obj.constant !== 0) return { ok: false, errors: ['目標函數不支援常數項，請只寫變數的項'] };
  const notes: string[] = [];
  const mergedNames = new Set<string>(obj?.merged ?? []);
  rows.forEach(r => [...r.left.merged, ...r.right.merged].forEach(n => mergedNames.add(n)));
  for (const n of names) {
    if (!mergedNames.has(n)) continue;
    const i = names.indexOf(n);
    const inObj = obj?.merged.has(n);
    notes.push(`${inObj ? '目標' : '限制式'}裡 ${n} 出現多次，已合併成一項（係數 ${inObj ? model.objCoeffs[i] : '相加'}）。`);
  }
  return { ok: true, model, notes };
}

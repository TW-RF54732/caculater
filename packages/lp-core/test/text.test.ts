import { describe, expect, test } from 'vitest';
import { createLpModel, formatModel, parseModel, solve, templates } from '../src/index.ts';

const parsed = (text: string) => {
  const r = parseModel(text);
  if (!r.ok) throw new Error(r.errors.join('; '));
  return r.model;
};

describe('parseModel', () => {
  test('reads the lecture example and solves it', () => {
    const m = parsed('max Z = 20x + 15y\ns.t.\n 原料: 2x + y <= 20\n x + 3y <= 35\n x, y >= 0');
    expect(m.varNames).toEqual(['x', 'y']);
    expect(m.objCoeffs).toEqual([20, 15]);
    expect(m.constraints.map(c => c.name)).toEqual(['原料', '限制式 2']);
    const s = solve(m);
    expect(s.status === 'optimal' && Math.round(s.z)).toBe(250);
  });

  test('accepts unicode symbols, loose spacing and terms on both sides', () => {
    const m = parsed('最小化 3x1 + 2*x2\n限制\n2 x1 − x2 ≥ 4\nx1 ≤ 10 − x2');
    expect(m.type).toBe('min');
    expect(m.constraints[0]).toMatchObject({ coeffs: [2, -1], op: '>=', rhs: 4 });
    expect(m.constraints[1]).toMatchObject({ coeffs: [1, 1], op: '<=', rhs: 10 });
  });

  test('variables that only appear in constraints are added with a zero objective', () => {
    const m = parsed('max 3x\nx + y <= 4');
    expect(m.varNames).toEqual(['x', 'y']);
    expect(m.objCoeffs).toEqual([3, 0]);
  });

  test('repeated variables are added together and reported', () => {
    const r = parseModel('min Z = 10 x + 20 y - 2 s + a - 12 a\nx + y + s + a <= 4');
    expect(r.ok && r.model.objCoeffs).toEqual([10, 20, -2, -11]);
    expect(r.ok && r.notes).toEqual(['目標裡 a 出現多次，已合併成一項（係數 -11）。']);
  });

  test('type lines', () => {
    const m = parsed('max x + y + z\nx + y + z <= 9\nx int\ny bin\nz free');
    expect(m.varTypes).toEqual(['int', 'bin', 'free']);
  });

  test('reports errors with line numbers', () => {
    expect(parseModel('3x + 2y')).toEqual({ ok: false, errors: ['第 1 行：第一行要先寫目標，例如「max Z = 3x + 2y」'] });
    const r = parseModel('max x\nx + <= 4\nx y <= 3');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map(e => e.slice(0, 5))).toEqual(['第 2 行', '第 3 行']);
    expect(parseModel('').ok).toBe(false);
  });
});

describe('formatModel', () => {
  test('round-trips every template example', () => {
    for (const t of templates) {
      for (const ex of [{ id: 'defaults', params: t.defaults() }, ...t.examples]) {
        const model = t.toModel(ex.params);
        const back = parseModel(formatModel(model), model.unit);
        expect(back.ok, `${t.id}/${ex.id}`).toBe(true);
        if (back.ok) expect(back.model, `${t.id}/${ex.id}`).toEqual(model);
      }
    }
  });

  test('keeps zero-coefficient variables in the objective and empty constraints', () => {
    const model = createLpModel({
      numVars: 2, varNames: ['a', 'b'], objCoeffs: [0, 1],
      constraints: [{ name: '空', coeffs: [0, 0], op: '>=', rhs: -1 }],
    });
    const back = parseModel(formatModel(model));
    expect(back.ok && back.model).toEqual(model);
  });
});

import { describe, expect, test } from 'vitest';
import { createLpModel, isFeasible, solve, validateLpModel, type Constraint, type VarType } from '../src/index.ts';

function model(type: 'max' | 'min', objCoeffs: number[], constraints: Array<Partial<Constraint>>, varTypes?: VarType[]) {
  return createLpModel({ type, numVars: objCoeffs.length, objCoeffs, constraints, varTypes });
}

describe('model', () => {
  test('creates and validates an LP model, padding missing arrays', () => {
    const m = createLpModel({ type: 'max', numVars: 2, objCoeffs: [2, 3], constraints: [{ coeffs: [1, 1], op: '<=', rhs: 10 }] });
    expect(validateLpModel(m).valid).toBe(true);
    expect(m.varNames).toEqual(['x1', 'x2']);
    expect(m.varTypes).toEqual(['cont', 'cont']);
  });

  test('reports a model without variables as invalid', () => {
    expect(validateLpModel(createLpModel({ numVars: 0 })).valid).toBe(false);
  });
});

describe('continuous LP', () => {
  test('solves the lecture example and returns shadow prices', () => {
    const s = solve(model('max', [20, 15], [
      { name: 'raw material', coeffs: [2, 1], op: '<=', rhs: 20 },
      { name: 'labor', coeffs: [1, 3], op: '<=', rhs: 35 },
    ]));
    expect(s.status).toBe('optimal');
    if (s.status !== 'optimal') return;
    expect(s.x).toEqual([5, 10]);
    expect(s.z).toBe(250);
    expect(s.integer).toBe(false);
    expect(s.constraints.map(c => c.shadowPrice)).toEqual([9, 2]);
  });

  test('solves a minimization with ≥ constraints through phase 1', () => {
    const s = solve(model('min', [5, 8], [
      { coeffs: [2, 3], op: '>=', rhs: 18 },
      { coeffs: [1, 1], op: '>=', rhs: 7 },
    ]));
    expect(s.status).toBe('optimal');
    if (s.status !== 'optimal') return;
    expect(s.z).toBeCloseTo(45);
    expect(s.x[0]).toBeCloseTo(9);
    expect(s.x[1]).toBeCloseTo(0);
    // Raising the binding ≥ requirement by 1 costs 2.5 more: positive shadow price on a min model means Z* rises.
    expect(s.constraints[0].shadowPrice).toBeCloseTo(2.5);
  });

  test('handles a free variable and a negative right-hand side', () => {
    const s = solve(model('min', [1, 1], [
      { coeffs: [1, 0], op: '>=', rhs: -4 },
      { coeffs: [0, 1], op: '>=', rhs: 2 },
    ], ['free', 'cont']));
    expect(s.status).toBe('optimal');
    if (s.status !== 'optimal') return;
    expect(s.x[0]).toBeCloseTo(-4);
    expect(s.z).toBeCloseTo(-2);
  });

  test('reports infeasible and unbounded models', () => {
    expect(solve(model('max', [10, 15], [
      { coeffs: [1, 1], op: '<=', rhs: 10 },
      { coeffs: [1, 1], op: '>=', rhs: 20 },
    ])).status).toBe('infeasible');
    expect(solve(model('max', [10, 20], [
      { coeffs: [1, 1], op: '>=', rhs: 5 },
      { coeffs: [-1, 1], op: '<=', rhs: 10 },
    ])).status).toBe('unbounded');
  });
});

describe('integer programming', () => {
  test('solves an integer model and drops LP duals', () => {
    const m = model('max', [8, 5], [
      { coeffs: [1, 1], op: '<=', rhs: 6 },
      { coeffs: [9, 5], op: '<=', rhs: 45 },
    ], ['int', 'int']);
    const s = solve(m);
    expect(s.status).toBe('optimal');
    if (s.status !== 'optimal') return;
    expect(s.z).toBe(40);
    expect(s.x.every(Number.isInteger)).toBe(true);
    expect(isFeasible(m, s.x)).toBe(true);
    expect(s.integer).toBe(true);
    expect(s.constraints.every(c => c.shadowPrice === null)).toBe(true);
  });

  test('respects binary bounds', () => {
    const s = solve(model('max', [5, 4, 3], [{ coeffs: [2, 3, 1], op: '<=', rhs: 5 }], ['bin', 'bin', 'bin']));
    expect(s.status).toBe('optimal');
    if (s.status !== 'optimal') return;
    expect(s.x).toEqual([1, 1, 0]);
    expect(s.z).toBe(9);
  });

  test('marks node-limit results', () => {
    const s = solve(model('max', [1], [{ coeffs: [1], op: '<=', rhs: 2.5 }], ['int']), { maxNodes: 1 });
    expect(s.status).toBe('limit');
  });
});

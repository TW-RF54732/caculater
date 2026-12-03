import { describe, expect, test } from 'vitest';
import {
  assignmentModel,
  assignmentTemplate,
  isFeasible,
  solve,
  templates,
  transportBalance,
  transportModel,
  transportTemplate,
  validateLpModel,
  type TransportParams,
} from '../src/index.ts';

const EXPECTED_STATUS: Record<string, string> = { 'general/infeasible': 'infeasible', 'general/unbounded': 'unbounded' };

describe('template registry', () => {
  test('ids are unique', () => {
    const ids = templates.map(t => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const t of templates) {
    test(`${t.id}: defaults and every example build a valid model that solves`, () => {
      const cases = [{ id: 'defaults', params: t.defaults() }, ...t.examples];
      for (const c of cases) {
        const m = t.toModel(c.params);
        expect(validateLpModel(m).errors, `${t.id}/${c.id}`).toEqual([]);
        const s = solve(m);
        expect(s.status, `${t.id}/${c.id}`).toBe(EXPECTED_STATUS[`${t.id}/${c.id}`] ?? 'optimal');
        if (s.status === 'optimal') {
          expect(isFeasible(m, s.x), `${t.id}/${c.id}`).toBe(true);
          if (t.report) expect(t.report(c.params, s).lines.length).toBeGreaterThan(0);
        }
      }
    });
  }

  test('defaults() returns a fresh copy each time', () => {
    for (const t of templates) expect(t.defaults()).not.toBe(t.defaults());
  });
});

describe('transport', () => {
  const small: TransportParams = { unit: '元', sources: [{ name: 'S1', supply: 10 }], destinations: [{ name: 'A', demand: 4 }, { name: 'B', demand: 6 }], costs: [[2, 3]] };

  test('builds supplies first, then demands', () => {
    const m = transportModel(small);
    expect(m.numVars).toBe(2);
    expect(m.constraints.map(c => [c.op, c.rhs])).toEqual([['<=', 10], ['=', 4], ['=', 6]]);
    expect(transportBalance(small).balanced).toBe(true);
  });

  test('treats floating-point totals within tolerance as balanced', () => {
    const p = { ...small, sources: [{ name: 'a', supply: 0.1 }, { name: 'b', supply: 0.2 }], destinations: [{ name: 'c', demand: 0.3 }] };
    expect(transportBalance(p).balanced).toBe(true);
  });

  test('surplus supply keeps demand equalities; shortage ships all supply', () => {
    const surplus = transportModel({ ...small, sources: [{ name: 'S1', supply: 11 }] });
    expect(surplus.constraints.map(c => c.op)).toEqual(['<=', '=', '=']);
    const short = { ...small, sources: [{ name: 'S1', supply: 8 }] };
    expect(transportModel(short).constraints.map(c => c.op)).toEqual(['=', '<=', '<=']);
    const s = solve(transportModel(short));
    expect(s.status).toBe('optimal');
    if (s.status === 'optimal') expect(transportTemplate.report!(short, s).lines.some(l => l.includes('短缺'))).toBe(true);
  });

  test('homework example reaches the known optimum', () => {
    const ex = transportTemplate.examples.find(e => e.id === 'homework')!;
    const s = solve(transportModel(ex.params));
    expect(s.status).toBe('optimal');
    if (s.status === 'optimal') expect(s.z).toBeCloseTo(10900);
  });
});

describe('assignment', () => {
  test('square problem assigns everyone exactly once', () => {
    const p = assignmentTemplate.examples.find(e => e.id === 'three')!.params;
    const s = solve(assignmentModel(p));
    expect(s.status).toBe('optimal');
    if (s.status !== 'optimal') return;
    expect(s.z).toBe(2 + 6 + 1);
    const table = assignmentTemplate.report!(p, s).table!;
    expect(table.cells.map(r => r.reduce((a, b) => a + b, 0))).toEqual([1, 1, 1]);
  });

  test('more agents than tasks leaves one agent idle', () => {
    const p = assignmentTemplate.examples.find(e => e.id === 'more-agents')!.params;
    const m = assignmentModel(p);
    expect(m.constraints.slice(0, 4).every(c => c.op === '<=')).toBe(true);
    const s = solve(m);
    expect(s.status).toBe('optimal');
    if (s.status === 'optimal') expect(s.x.reduce((a, b) => a + b, 0)).toBe(3);
  });
});

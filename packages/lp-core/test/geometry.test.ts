import { describe, expect, test } from 'vitest';
import { buildGraph2D, clipLineToBox, createLpModel, niceCeil, solve } from '../src/index.ts';

const lecture = createLpModel({
  type: 'max',
  numVars: 2,
  objCoeffs: [20, 15],
  constraints: [
    { coeffs: [2, 1], op: '<=', rhs: 20 },
    { coeffs: [1, 3], op: '<=', rhs: 35 },
  ],
});

describe('graph', () => {
  test('lecture example: four corner points, optimum at (5, 10)', () => {
    const s = solve(lecture);
    if (s.status !== 'optimal') throw new Error('expected optimal');
    const g = buildGraph2D(lecture, s);
    expect(g.vertices.map(v => [v.x, v.y])).toEqual([[0, 0], [0, 35 / 3], [5, 10], [10, 0]].map(([x, y]) => [x, expect.closeTo(y, 9)]));
    expect(g.optimum).toMatchObject({ x: 5, y: 10, z: 250 });
    expect(g.region.length).toBe(4);
    expect(g.isoLine).not.toBeNull();
    expect(g.bounds.minX).toBe(0);
  });

  test('infeasible model has an empty region and no corner points', () => {
    const m = createLpModel({
      numVars: 2,
      objCoeffs: [1, 1],
      constraints: [
        { coeffs: [1, 1], op: '<=', rhs: 10 },
        { coeffs: [1, 1], op: '>=', rhs: 20 },
      ],
    });
    const g = buildGraph2D(m, null);
    expect(g.region).toEqual([]);
    expect(g.vertices).toEqual([]);
  });

  test('free variable opens the negative half of its axis', () => {
    const m = createLpModel({ numVars: 2, varTypes: ['free', 'cont'], objCoeffs: [1, 1], constraints: [{ coeffs: [1, 1], op: '<=', rhs: 4 }] });
    expect(buildGraph2D(m).bounds.minX).toBeLessThan(0);
  });

  test('clipLineToBox and niceCeil', () => {
    expect(clipLineToBox(1, 1, 5, { minX: 0, maxX: 10, minY: 0, maxY: 10 })).toEqual([{ x: 0, y: 5 }, { x: 5, y: 0 }]);
    expect(clipLineToBox(1, 1, 50, { minX: 0, maxX: 10, minY: 0, maxY: 10 })).toBeNull();
    expect(niceCeil(12.5)).toBe(15);
    expect(niceCeil(43.75)).toBe(50);
  });
});

import { isIntegerModel, type LpModel } from './model.ts';
import { solveContinuousLP, type ConstraintResult, type InternalConstraint, type SolverModel } from './simplex.ts';

export interface SolvedConstraint extends Omit<ConstraintResult, 'shadowPrice'> {
  /** Shadow price at the optimal basis; null for integer models, where LP duals do not apply. */
  shadowPrice: number | null;
}

export interface SolutionPoint {
  z: number;
  x: number[];
  constraints: SolvedConstraint[];
}

interface Meta {
  /** Simplex pivots, summed over every branch-and-bound node. */
  iterations: number;
  /** Branch-and-bound nodes explored; 0 for a continuous model. */
  nodes: number;
  /** True when the model has int or bin variables. */
  integer: boolean;
}

export type Solution =
  | ({ status: 'optimal' } & SolutionPoint & Meta)
  /** A search limit was hit. An integer search may still carry its best incumbent, which is not proven optimal. */
  | ({ status: 'limit'; reason: 'nodes' | 'iterations' } & Partial<SolutionPoint> & Meta)
  | ({ status: 'infeasible' | 'unbounded' } & Meta);

export const DEFAULT_MAX_NODES = 250;

/** The solution point, when there is one: the optimum, or the best incumbent of an interrupted integer search. */
export function solutionPoint(s: Solution): SolutionPoint | null {
  if (s.status === 'optimal') return { z: s.z, x: s.x, constraints: s.constraints };
  if (s.status === 'limit' && s.x && s.z != null && s.constraints) return { z: s.z, x: s.x, constraints: s.constraints };
  return null;
}

const unitRow = (n: number, i: number) => Array.from({ length: n }, (_, k) => (k === i ? 1 : 0));

/** Solves an LP, or an integer/binary program by depth-first branch and bound over LP relaxations. */
export function solve(model: LpModel, { maxNodes = DEFAULT_MAX_NODES }: { maxNodes?: number } = {}): Solution {
  const n = model.numVars;
  const integer = isIntegerModel(model);
  const base: SolverModel = structuredClone(model);

  // Binary variables get an internal x ≤ 1 bound.
  for (let i = 0; i < n; i++) {
    if (base.varTypes[i] === 'bin') {
      base.constraints.push({ name: `_bin_${i}`, coeffs: unitRow(n, i), op: '<=', rhs: 1, isExtraBound: true });
    }
  }

  if (!integer) {
    const r = solveContinuousLP(base);
    const meta: Meta = { iterations: r.iterations, nodes: 0, integer };
    if (r.status === 'optimal') return { status: 'optimal', z: r.z, x: r.x, constraints: r.constraints, ...meta };
    if (r.status === 'iteration-limit') return { status: 'limit', reason: 'iterations', ...meta };
    return { status: r.status, ...meta };
  }

  const root = solveContinuousLP(base);
  if (root.status !== 'optimal') {
    const meta: Meta = { iterations: root.iterations, nodes: 1, integer };
    return root.status === 'iteration-limit' ? { status: 'limit', reason: 'iterations', ...meta } : { status: root.status, ...meta };
  }

  const isMax = model.type === 'max';
  const isInt = (i: number) => base.varTypes[i] === 'int' || base.varTypes[i] === 'bin';
  let best: { z: number; x: number[] } | null = null;
  let iterations = 0;
  let nodes = 0;
  const stack: InternalConstraint[][] = [[]];

  while (stack.length > 0 && nodes < maxNodes) {
    const cuts = stack.pop()!;
    nodes++;
    const r = solveContinuousLP({ ...base, constraints: [...base.constraints, ...cuts] });
    iterations += r.iterations || 1;
    if (r.status !== 'optimal') continue;
    if (best && (isMax ? r.z <= best.z + 1e-7 : r.z >= best.z - 1e-7)) continue;

    const frac = r.x.findIndex((v, i) => isInt(i) && Math.abs(v - Math.round(v)) > 1e-5);
    if (frac === -1) {
      best = { z: r.z, x: r.x };
      continue;
    }
    const v = r.x[frac];
    const row = unitRow(n, frac);
    stack.push([...cuts, { name: `_bb_le_${frac}`, coeffs: row, op: '<=', rhs: Math.floor(v), isExtraBound: true }]);
    stack.push([...cuts, { name: `_bb_ge_${frac}`, coeffs: row, op: '>=', rhs: Math.ceil(v), isExtraBound: true }]);
  }

  const meta: Meta = { iterations, nodes, integer };
  const truncated = stack.length > 0;
  if (!best) return truncated ? { status: 'limit', reason: 'nodes', ...meta } : { status: 'infeasible', ...meta };

  const x = best.x.map((v, i) => (isInt(i) ? Math.round(v) : v));
  const z = x.reduce((sum, v, i) => sum + (model.objCoeffs[i] || 0) * v, 0);
  const point: SolutionPoint = { z, x, constraints: evaluateConstraints(model, x) };
  return truncated ? { status: 'limit', reason: 'nodes', ...point, ...meta } : { status: 'optimal', ...point, ...meta };
}

/** LHS, slack and binding state of each model constraint at x, without duals. */
export function evaluateConstraints(model: LpModel, x: number[]): SolvedConstraint[] {
  return model.constraints.map((c, index) => {
    const lhs = c.coeffs.reduce((sum, a, i) => sum + a * (x[i] || 0), 0);
    const slack = Math.abs(c.rhs - lhs);
    return { index, name: c.name || `限制式 ${index + 1}`, op: c.op, coeffs: [...c.coeffs], lhs, rhs: c.rhs, slack, isBinding: slack <= 1e-5, shadowPrice: null };
  });
}

/** True when x satisfies every constraint and variable sign/integrality rule of the model. */
export function isFeasible(model: LpModel, x: number[], tol = 1e-6): boolean {
  if (x.some((v, i) => model.varTypes[i] !== 'free' && v < -tol)) return false;
  if (x.some((v, i) => (model.varTypes[i] === 'int' || model.varTypes[i] === 'bin') && Math.abs(v - Math.round(v)) > tol)) return false;
  if (x.some((v, i) => model.varTypes[i] === 'bin' && v > 1 + tol)) return false;
  return model.constraints.every(c => {
    const lhs = c.coeffs.reduce((sum, a, i) => sum + a * (x[i] || 0), 0);
    return c.op === '<=' ? lhs <= c.rhs + tol : c.op === '>=' ? lhs >= c.rhs - tol : Math.abs(lhs - c.rhs) <= tol;
  });
}

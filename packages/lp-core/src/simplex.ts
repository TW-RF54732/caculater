import type { Constraint, LpModel, Operator } from './model.ts';

/** A constraint the solver adds itself (binary bounds, branch-and-bound cuts). It is solved but not reported. */
export interface InternalConstraint extends Constraint {
  isExtraBound?: boolean;
}

export interface SolverModel extends Omit<LpModel, 'constraints'> {
  constraints: InternalConstraint[];
}

export interface ConstraintResult {
  /** Index of the constraint in the model the caller passed in. */
  index: number;
  name: string;
  op: Operator;
  coeffs: number[];
  lhs: number;
  rhs: number;
  /** |rhs − lhs|: slack for ≤, surplus for ≥. */
  slack: number;
  isBinding: boolean;
  /** Change in Z* per unit increase of rhs, for the LP at the optimal basis. Meaningless for integer models. */
  shadowPrice: number;
}

export type ContinuousResult =
  | { status: 'optimal'; z: number; x: number[]; iterations: number; constraints: ConstraintResult[] }
  | { status: 'infeasible' | 'unbounded' | 'iteration-limit'; iterations: number };

const EPS = 1e-8;
const MAX_ITER = 600;

/** Two-phase simplex with Bland-style tie breaking. Free variables are split into x⁺ − x⁻. */
export function solveContinuousLP(model: SolverModel): ContinuousResult {
  const isMax = model.type === 'max';
  const nOrig = model.numVars;

  // 1. Free variables become x⁺ − x⁻; varMap maps each original variable to its standard-form columns.
  type VarSlot = { type: 'free'; posIdx: number; negIdx: number } | { type: 'nonneg'; idx: number };
  const varMap: VarSlot[] = [];
  const stdObj: number[] = [];
  for (let i = 0; i < nOrig; i++) {
    const c = isMax ? model.objCoeffs[i] || 0 : -(model.objCoeffs[i] || 0);
    if (model.varTypes[i] === 'free') {
      const posIdx = stdObj.push(c) - 1;
      const negIdx = stdObj.push(-c) - 1;
      varMap.push({ type: 'free', posIdx, negIdx });
    } else {
      varMap.push({ type: 'nonneg', idx: stdObj.push(c) - 1 });
    }
  }
  const nDecisionCols = stdObj.length;

  // 2. Rows in standard-form columns.
  const raw = model.constraints.map((c, origIndex) => {
    const coeffs = new Array<number>(nDecisionCols).fill(0);
    for (let i = 0; i < nOrig; i++) {
      const v = c.coeffs[i] || 0;
      const slot = varMap[i];
      if (slot.type === 'free') {
        coeffs[slot.posIdx] = v;
        coeffs[slot.negIdx] = -v;
      } else {
        coeffs[slot.idx] = v;
      }
    }
    return { origIndex, isExtraBound: Boolean(c.isExtraBound), coeffs, op: c.op, rhs: c.rhs };
  });
  const m = raw.length;

  // 3. Make every RHS non-negative; remember flips, which reverse the sign of the dual.
  const rows = raw.map(c => {
    if (c.rhs < -EPS) {
      const op: Operator = c.op === '<=' ? '>=' : c.op === '>=' ? '<=' : '=';
      return { ...c, coeffs: c.coeffs.map(v => -v), op, rhs: -c.rhs, flipped: true };
    }
    return { ...c, rhs: Math.abs(c.rhs) <= EPS ? 0 : c.rhs, flipped: false };
  });

  // 4. Slack, surplus and artificial columns.
  let totalCols = nDecisionCols;
  const slackCols = new Array<number>(m).fill(-1);
  const artificialCols: Array<{ row: number; col: number }> = [];
  const basis = new Array<number>(m).fill(-1);
  rows.forEach((c, r) => {
    if (c.op === '<=') {
      slackCols[r] = totalCols;
      basis[r] = totalCols++;
    } else {
      if (c.op === '>=') slackCols[r] = totalCols++;
      artificialCols.push({ row: r, col: totalCols });
      basis[r] = totalCols++;
    }
  });
  const isArtificial = new Set(artificialCols.map(a => a.col));

  // Tableau: m constraint rows, then row m (phase 2 objective) and row m+1 (phase 1 objective).
  const tableau: number[][] = rows.map((c, r) => {
    const row = new Array<number>(totalCols + 1).fill(0);
    for (let j = 0; j < nDecisionCols; j++) row[j] = c.coeffs[j];
    if (c.op === '<=') row[slackCols[r]] = 1;
    else if (c.op === '>=') row[slackCols[r]] = -1;
    row[totalCols] = c.rhs;
    return row;
  });
  for (const a of artificialCols) tableau[a.row][a.col] = 1;

  const phase2Row = new Array<number>(totalCols + 1).fill(0);
  for (let j = 0; j < nDecisionCols; j++) phase2Row[j] = -stdObj[j];
  tableau.push(phase2Row);

  const phase1Row = new Array<number>(totalCols + 1).fill(0);
  for (const a of artificialCols) phase1Row[a.col] = 1;
  tableau.push(phase1Row);
  for (const a of artificialCols) {
    for (let j = 0; j <= totalCols; j++) tableau[m + 1][j] -= tableau[a.row][j];
  }

  let iterations = 0;

  const pivot = (pivotRow: number, pivotCol: number, lastRow: number) => {
    const pv = tableau[pivotRow][pivotCol];
    for (let j = 0; j <= totalCols; j++) tableau[pivotRow][j] /= pv;
    for (let r = 0; r <= lastRow; r++) {
      if (r === pivotRow) continue;
      const factor = tableau[r][pivotCol];
      if (Math.abs(factor) > 1e-11) {
        for (let j = 0; j <= totalCols; j++) tableau[r][j] -= factor * tableau[pivotRow][j];
      }
    }
    basis[pivotRow] = pivotCol;
  };

  const runPhase = (objRow: number, isPhase1: boolean): 'optimal' | 'unbounded' | 'iteration-limit' => {
    while (iterations < MAX_ITER) {
      let pivotCol = -1;
      let minCoeff = -1e-7;
      for (let j = 0; j < totalCols; j++) {
        if (!isPhase1 && isArtificial.has(j)) continue;
        if (tableau[objRow][j] < minCoeff) {
          minCoeff = tableau[objRow][j];
          pivotCol = j;
        }
      }
      if (pivotCol === -1) return 'optimal';

      let pivotRow = -1;
      let minRatio = Infinity;
      for (let r = 0; r < m; r++) {
        const a = tableau[r][pivotCol];
        if (a > 1e-7) {
          const ratio = tableau[r][totalCols] / a;
          if (ratio < minRatio - 1e-9 || (Math.abs(ratio - minRatio) <= 1e-9 && basis[r] > basis[pivotRow])) {
            minRatio = ratio;
            pivotRow = r;
          }
        }
      }
      if (pivotRow === -1) return 'unbounded';

      pivot(pivotRow, pivotCol, m + 1);
      iterations++;
    }
    return 'iteration-limit';
  };

  if (artificialCols.length > 0) {
    const status1 = runPhase(m + 1, true);
    if (status1 === 'iteration-limit') return { status: 'iteration-limit', iterations };
    if (status1 !== 'optimal' || Math.abs(tableau[m + 1][totalCols]) > 1e-5) return { status: 'infeasible', iterations };

    // Drive zero-valued artificials out of the basis where a real column can replace them.
    for (let r = 0; r < m; r++) {
      if (!isArtificial.has(basis[r])) continue;
      for (let j = 0; j < totalCols; j++) {
        if (!isArtificial.has(j) && Math.abs(tableau[r][j]) > 1e-6) {
          pivot(r, j, m);
          break;
        }
      }
    }
  }

  const status2 = runPhase(m, false);
  if (status2 !== 'optimal') return { status: status2, iterations };

  // 5. Read x* back from the basis.
  const stdVals = new Array<number>(totalCols).fill(0);
  for (let r = 0; r < m; r++) stdVals[basis[r]] = tableau[r][totalCols];
  const x = varMap.map(slot => (slot.type === 'free' ? stdVals[slot.posIdx] - stdVals[slot.negIdx] : stdVals[slot.idx]));
  const z = isMax ? tableau[m][totalCols] : -tableau[m][totalCols];

  // 6. LHS, slack, binding and shadow price for each caller-visible constraint. The reduced cost of row r's initial
  //    identity column (its slack or artificial) in the final objective row is c_B·B⁻¹·e_r, the dual of row r.
  const constraints: ConstraintResult[] = [];
  rows.forEach((row, r) => {
    if (row.isExtraBound) return;
    const orig = model.constraints[row.origIndex];
    let lhs = 0;
    for (let i = 0; i < nOrig; i++) lhs += (orig.coeffs[i] || 0) * x[i];
    const slack = Math.abs(orig.rhs - lhs);

    const idCol = row.op === '<=' ? slackCols[r] : (artificialCols.find(a => a.row === r)?.col ?? -1);
    let shadowPrice = 0;
    if (idCol !== -1) {
      const dZmax = tableau[m][idCol];
      const dZ = isMax ? dZmax : -dZmax;
      shadowPrice = row.flipped ? -dZ : dZ;
    }
    if (Math.abs(shadowPrice) < EPS) shadowPrice = 0;

    constraints.push({
      index: row.origIndex,
      name: orig.name || `限制式 ${row.origIndex + 1}`,
      op: orig.op,
      coeffs: [...orig.coeffs],
      lhs,
      rhs: orig.rhs,
      slack,
      isBinding: slack <= 1e-5,
      shadowPrice,
    });
  });

  return { status: 'optimal', z, x, iterations, constraints };
}

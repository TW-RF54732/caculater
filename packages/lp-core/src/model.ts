export type Sense = 'max' | 'min';
export type VarType = 'cont' | 'free' | 'int' | 'bin';
export type Operator = '<=' | '>=' | '=';

export const VARIABLE_TYPES: readonly VarType[] = Object.freeze(['cont', 'free', 'int', 'bin']);
export const OPERATORS: readonly Operator[] = Object.freeze(['<=', '>=', '=']);

export interface Constraint {
  name: string;
  coeffs: number[];
  op: Operator;
  rhs: number;
}

/** A linear model. Variables are non-negative unless their type is 'free'. */
export interface LpModel {
  type: Sense;
  /** Unit of the objective value, e.g. "元". */
  unit: string;
  numVars: number;
  varNames: string[];
  varTypes: VarType[];
  objCoeffs: number[];
  constraints: Constraint[];
}

export type LpModelInput = Partial<Omit<LpModel, 'constraints'>> & {
  constraints?: Array<Partial<Constraint>>;
};

const num = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** Normalizes loose input into a model whose arrays all have length numVars. */
export function createLpModel(input: LpModelInput = {}): LpModel {
  const numVars = Math.max(0, Math.trunc(num(input.numVars ?? input.objCoeffs?.length)));
  const fit = <T>(values: readonly T[] | undefined, fill: (i: number) => T): T[] =>
    Array.from({ length: numVars }, (_, i) => (values && i < values.length ? values[i] : fill(i)));

  return {
    type: input.type === 'min' ? 'min' : 'max',
    unit: input.unit ?? '',
    numVars,
    varNames: fit(input.varNames, i => `x${i + 1}`),
    varTypes: fit(input.varTypes, () => 'cont' as VarType).map(t => (VARIABLE_TYPES.includes(t) ? t : 'cont')),
    objCoeffs: fit(input.objCoeffs, () => 0).map(num),
    constraints: (input.constraints ?? []).map((c, i) => ({
      name: c.name ?? `限制式 ${i + 1}`,
      coeffs: fit(c.coeffs, () => 0).map(num),
      op: c.op && OPERATORS.includes(c.op) ? c.op : '<=',
      rhs: num(c.rhs),
    })),
  };
}

export function validateLpModel(model: LpModel): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!Number.isInteger(model.numVars) || model.numVars < 1) errors.push('至少需要一個決策變數');
  if (model.varNames.length !== model.numVars) errors.push('變數名稱數量與變數個數不符');
  if (model.objCoeffs.length !== model.numVars) errors.push('目標係數數量與變數個數不符');
  if (model.varTypes.some(t => !VARIABLE_TYPES.includes(t))) errors.push('變數型態不支援');
  if (model.objCoeffs.some(v => !Number.isFinite(v))) errors.push('目標係數必須是數字');
  model.constraints.forEach((c, i) => {
    if (c.coeffs.length !== model.numVars || !OPERATORS.includes(c.op)) errors.push(`第 ${i + 1} 條限制式格式不正確`);
    if (c.coeffs.some(v => !Number.isFinite(v)) || !Number.isFinite(c.rhs)) errors.push(`第 ${i + 1} 條限制式含有非數字`);
  });
  return { valid: errors.length === 0, errors };
}

export function cloneLpModel(model: LpModel): LpModel {
  return createLpModel(structuredClone(model));
}

export function isIntegerModel(model: LpModel): boolean {
  return model.varTypes.some(t => t === 'int' || t === 'bin');
}

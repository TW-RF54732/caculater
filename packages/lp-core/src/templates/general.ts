import { createLpModel, type LpModel } from '../model.ts';
import type { Template } from './types.ts';

const ex = (id: string, title: string, note: string, model: Parameters<typeof createLpModel>[0]) => ({ id, title, note, params: createLpModel(model) });

/** Free-form LP: the parameters are the model itself. */
export const generalTemplate: Template<LpModel> = {
  id: 'general',
  title: '一般線性規劃',
  summary: '自己寫目標函數與限制式，支援連續、自由、整數與 0-1 變數。',
  editor: 'lp',
  defaults: () =>
    createLpModel({
      type: 'max',
      unit: '元',
      numVars: 2,
      varNames: ['x1', 'x2'],
      objCoeffs: [20, 15],
      constraints: [
        { name: '限制式 1', coeffs: [2, 1], op: '<=', rhs: 20 },
        { name: '限制式 2', coeffs: [1, 3], op: '<=', rhs: 35 },
      ],
    }),
  examples: [
    ex('lecture', '課堂例題', '最佳解 x₁ = 5、x₂ = 10，Z* = 250', {
      type: 'max', unit: '元', numVars: 2, varNames: ['產品A', '產品B'], objCoeffs: [20, 15],
      constraints: [
        { name: '原料限制', coeffs: [2, 1], op: '<=', rhs: 20 },
        { name: '人力限制', coeffs: [1, 3], op: '<=', rhs: 35 },
      ],
    }),
    ex('min-cost', '最小化成本', '兩條 ≥ 限制式，要用到第一階段', {
      type: 'min', unit: '元', numVars: 2, varNames: ['方案甲', '方案乙'], objCoeffs: [5, 8],
      constraints: [
        { name: '基本產出需求', coeffs: [2, 3], op: '>=', rhs: 18 },
        { name: '品質綜合指標', coeffs: [1, 1], op: '>=', rhs: 7 },
      ],
    }),
    ex('integer', '整數規劃', '變數限定為整數，以分支界限法求解', {
      type: 'max', unit: '萬元', numVars: 2, varNames: ['機台A', '機台B'], varTypes: ['int', 'int'], objCoeffs: [8, 5],
      constraints: [
        { name: '資本預算上限', coeffs: [1, 1], op: '<=', rhs: 6 },
        { name: '廠房面積限制', coeffs: [9, 5], op: '<=', rhs: 45 },
      ],
    }),
    ex('infeasible', '無可行解', '兩條限制式互相衝突', {
      type: 'max', unit: '元', numVars: 2, varNames: ['產品A', '產品B'], objCoeffs: [10, 15],
      constraints: [
        { name: '產能上限', coeffs: [1, 1], op: '<=', rhs: 10 },
        { name: '最低訂單', coeffs: [1, 1], op: '>=', rhs: 20 },
      ],
    }),
    ex('unbounded', '無界解', '可行區域沒有上限', {
      type: 'max', unit: '元', numVars: 2, varNames: ['部位A', '部位B'], objCoeffs: [10, 20],
      constraints: [
        { name: '最低部位要求', coeffs: [1, 1], op: '>=', rhs: 5 },
        { name: '比例限制', coeffs: [-1, 1], op: '<=', rhs: 10 },
      ],
    }),
  ],
  toModel: params => createLpModel(params),
};

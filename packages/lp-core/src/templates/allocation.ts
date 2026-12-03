import { createLpModel, type LpModel, type Operator, type Sense } from '../model.ts';
import type { Template } from './types.ts';

/** Items (products, ingredients…) that each use some amount of every factor (resource, nutrient…). */
export interface AllocationParams {
  sense: Sense;
  unit: string;
  /** Decision quantities must be whole numbers. */
  integer: boolean;
  items: Array<{ name: string; value: number }>;
  factors: Array<{ name: string; op: Operator; limit: number }>;
  /** usage[f][i]: how much of factor f one unit of item i uses or provides. */
  usage: number[][];
}

/** Words the shared allocation editor uses for this template's rows and columns. */
export interface AllocationLabels {
  item: string;
  value: string;
  factor: string;
  limit: string;
}

export function allocationModel(p: AllocationParams): LpModel {
  return createLpModel({
    type: p.sense,
    unit: p.unit,
    numVars: p.items.length,
    varNames: p.items.map(item => item.name),
    varTypes: p.items.map(() => (p.integer ? 'int' : 'cont')),
    objCoeffs: p.items.map(item => item.value),
    constraints: p.factors.map((f, fi) => ({
      name: f.name,
      coeffs: p.items.map((_, i) => p.usage[fi]?.[i] ?? 0),
      op: f.op,
      rhs: f.limit,
    })),
  });
}

const alloc = (
  sense: Sense,
  unit: string,
  items: Array<[string, number]>,
  factors: Array<[string, Operator, number, number[]]>,
  integer = false,
): AllocationParams => ({
  sense,
  unit,
  integer,
  items: items.map(([name, value]) => ({ name, value })),
  factors: factors.map(([name, op, limit]) => ({ name, op, limit })),
  usage: factors.map(f => [...f[3]]),
});

export type AllocationTemplate = Template<AllocationParams> & { labels: AllocationLabels };

export const productionTemplate: AllocationTemplate = {
  id: 'production',
  title: '生產規劃／資源分配',
  summary: '有限的原料、工時或預算，決定各產品做多少，讓利潤最大。',
  editor: 'allocation',
  labels: { item: '產品', value: '單位利潤', factor: '資源', limit: '可用量' },
  defaults: () => alloc('max', '元', [['產品A', 20], ['產品B', 15]], [['原料', '<=', 20, [2, 1]], ['人力', '<=', 35, [1, 3]]]),
  examples: [
    {
      id: 'lecture',
      title: '課堂例題',
      note: '兩產品、兩資源；Z* = 250',
      params: alloc('max', '元', [['產品A', 20], ['產品B', 15]], [['原料', '<=', 20, [2, 1]], ['人力', '<=', 35, [1, 3]]]),
    },
    {
      id: 'sensitivity',
      title: '緊束與影子價格',
      note: '三條限制式，其中一條有剩餘',
      params: alloc('max', '元', [['產品A', 40], ['產品B', 30]], [['預算', '<=', 12, [1, 1]], ['人力', '<=', 16, [2, 1]], ['產品A產能', '<=', 6, [1, 0]]]),
    },
    {
      id: 'three-products',
      title: '三產品產線',
      note: '三個變數，不畫 2D 圖',
      params: alloc(
        'max',
        '千元',
        [['高階機種', 50], ['標準機種', 40], ['輕量機種', 30]],
        [['SMT產線工時', '<=', 120, [3, 2, 1]], ['晶片配額', '<=', 90, [2, 2, 1]], ['品管測試工時', '<=', 110, [1, 2, 3]]],
      ),
    },
    {
      id: 'flagship',
      title: '多產品生產計劃',
      params: alloc(
        'max',
        '千元',
        [['標準型', 30], ['進階型', 50], ['旗艦型', 80]],
        [['機台加工工時', '<=', 150, [2, 3, 5]], ['人工組裝工時', '<=', 95, [1, 2, 3]], ['關鍵零組件', '<=', 60, [1, 1, 2]]],
      ),
    },
    {
      id: 'machines',
      title: '機台採購（整數）',
      note: '台數必須是整數',
      params: alloc('max', '萬元', [['機台A', 8], ['機台B', 5]], [['資本預算', '<=', 6, [1, 1]], ['廠房面積', '<=', 45, [9, 5]]], true),
    },
  ],
  toModel: allocationModel,
};

export const blendingTemplate: AllocationTemplate = {
  id: 'blending',
  title: '配方混合／最低成本',
  summary: '多種原料混合，在達到各項成分要求的前提下，讓總成本最低。',
  editor: 'allocation',
  labels: { item: '原料', value: '單位成本', factor: '成分', limit: '需求量' },
  defaults: () => alloc('min', '元', [['穀物A', 12], ['大豆B', 18]], [['蛋白質', '>=', 36, [3, 6]], ['維生素', '>=', 28, [4, 2]], ['鈣質', '>=', 18, [2, 2]]]),
  examples: [
    {
      id: 'feed',
      title: '飼料配方',
      note: '三項營養的最低需求',
      params: alloc('min', '元', [['穀物A', 12], ['大豆B', 18]], [['蛋白質', '>=', 36, [3, 6]], ['維生素', '>=', 28, [4, 2]], ['鈣質', '>=', 18, [2, 2]]]),
    },
    {
      id: 'plans',
      title: '兩方案最低成本',
      params: alloc('min', '元', [['方案甲', 5], ['方案乙', 8]], [['基本產出', '>=', 18, [2, 3]], ['品質指標', '>=', 7, [1, 1]]]),
    },
  ],
  toModel: allocationModel,
};

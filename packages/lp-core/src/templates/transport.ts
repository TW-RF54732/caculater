import { createLpModel, type LpModel } from '../model.ts';
import type { Template } from './types.ts';

export interface TransportParams {
  unit: string;
  sources: Array<{ name: string; supply: number }>;
  destinations: Array<{ name: string; demand: number }>;
  /** costs[s][d]: cost of shipping one unit from source s to destination d. */
  costs: number[][];
}

const total = (values: number[]) => values.reduce((sum, v) => sum + (Number(v) || 0), 0);
const round = (v: number) => Math.round(v * 1e4) / 1e4;

export function transportBalance(p: TransportParams): { supply: number; demand: number; balanced: boolean } {
  const supply = total(p.sources.map(s => s.supply));
  const demand = total(p.destinations.map(d => d.demand));
  return { supply, demand, balanced: Math.abs(supply - demand) < 1e-9 };
}

/**
 * Variables are routes in row-major order (source × destination). Constraints are all supplies, then all demands.
 * When supply covers demand, every demand is met exactly and sources may keep a surplus. When demand exceeds supply,
 * every source ships all it has and destinations may fall short.
 */
export function transportModel(p: TransportParams): LpModel {
  const D = p.destinations.length;
  const n = p.sources.length * D;
  const { supply, demand } = transportBalance(p);
  const short = demand > supply + 1e-9;
  const row = (pick: (s: number, d: number) => boolean) =>
    Array.from({ length: n }, (_, k) => (pick(Math.floor(k / D), k % D) ? 1 : 0));

  return createLpModel({
    type: 'min',
    unit: p.unit,
    numVars: n,
    varNames: p.sources.flatMap(s => p.destinations.map(d => `${s.name}→${d.name}`)),
    objCoeffs: p.sources.flatMap((_, s) => p.destinations.map((__, d) => Number(p.costs[s]?.[d]) || 0)),
    constraints: [
      ...p.sources.map((src, s) => ({
        name: `供給 ${src.name}`,
        coeffs: row(si => si === s),
        op: short ? ('=' as const) : ('<=' as const),
        rhs: src.supply,
      })),
      ...p.destinations.map((dst, d) => ({
        name: `需求 ${dst.name}`,
        coeffs: row((_, di) => di === d),
        op: short ? ('<=' as const) : ('=' as const),
        rhs: dst.demand,
      })),
    ],
  });
}

const tp = (unit: string, sources: Array<[string, number]>, destinations: Array<[string, number]>, costs: number[][]): TransportParams => ({
  unit,
  sources: sources.map(([name, supply]) => ({ name, supply })),
  destinations: destinations.map(([name, demand]) => ({ name, demand })),
  costs: costs.map(r => [...r]),
});

const homework = [
  [16, 18, 11, 20],
  [14, 12, 13, 17],
  [13, 15, 17, 18],
];

export const transportTemplate: Template<TransportParams> = {
  id: 'transport',
  title: '運輸問題',
  summary: '從多個供給地運到多個需求地，滿足需求並讓總運費最低。',
  editor: 'transport',
  defaults: () => tp('元', [['倉庫A', 300], ['倉庫B', 300]], [['門市A', 250], ['門市B', 350]], [[6, 9], [8, 4]]),
  examples: [
    {
      id: 'homework',
      title: '作業例題',
      note: '3 個供給地 × 4 個需求地，供需平衡',
      params: tp('元', [['S1', 300], ['S2', 300], ['S3', 200]], [['A', 150], ['B', 250], ['C', 200], ['D', 200]], homework),
    },
    {
      id: 'surplus',
      title: '供過於求',
      note: '總供給 900 > 總需求 800',
      params: tp('元', [['S1', 400], ['S2', 300], ['S3', 200]], [['A', 150], ['B', 250], ['C', 200], ['D', 200]], homework),
    },
    {
      id: 'small',
      title: '兩倉庫兩門市',
      params: tp('元', [['倉庫A', 300], ['倉庫B', 300]], [['門市A', 250], ['門市B', 350]], [[6, 9], [8, 4]]),
    },
  ],
  toModel: transportModel,
  warnings(p) {
    const { supply, demand, balanced } = transportBalance(p);
    if (balanced) return [];
    return supply > demand
      ? [`總供給 ${round(supply)} 大於總需求 ${round(demand)}：需求全部滿足，部分供給地會有剩餘。`]
      : [`總需求 ${round(demand)} 大於總供給 ${round(supply)}：供給全部運出，部分需求無法滿足。`];
  },
  report(p, sol) {
    const D = p.destinations.length;
    const cells = p.sources.map((_, s) => p.destinations.map((__, d) => sol.x[s * D + d]));
    const shipped = cells.map(r => total(r));
    const received = p.destinations.map((_, d) => total(cells.map(r => r[d])));
    const lines = [`最低總運費 ${round(sol.z)} ${p.unit}。`];
    p.sources.forEach((s, i) => {
      const left = s.supply - shipped[i];
      if (left > 1e-6) lines.push(`${s.name} 剩餘 ${round(left)} 單位未運出。`);
    });
    p.destinations.forEach((d, i) => {
      const gap = d.demand - received[i];
      if (gap > 1e-6) lines.push(`${d.name} 短缺 ${round(gap)} 單位。`);
    });
    return {
      lines,
      table: {
        caption: '最佳運輸量',
        rowLabels: p.sources.map(s => s.name),
        colLabels: p.destinations.map(d => d.name),
        cells,
        rowTotals: { label: '運出', values: shipped },
        colTotals: { label: '收到', values: received },
      },
    };
  },
};

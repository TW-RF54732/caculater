import { createLpModel, type LpModel, type Sense } from '../model.ts';
import type { Template } from './types.ts';

export interface AssignmentParams {
  sense: Sense;
  unit: string;
  agents: string[];
  tasks: string[];
  /** costs[a][t]: cost (or value, when maximizing) of giving task t to agent a. */
  costs: number[][];
}

/**
 * One 0-1 variable per agent–task pair, in row-major order; agent rows come first, then task rows. The larger side
 * may leave members unassigned (≤ 1); the smaller side is always fully assigned (= 1).
 */
export function assignmentModel(p: AssignmentParams): LpModel {
  const A = p.agents.length;
  const T = p.tasks.length;
  const n = A * T;
  const row = (pick: (a: number, t: number) => boolean) =>
    Array.from({ length: n }, (_, k) => (pick(Math.floor(k / T), k % T) ? 1 : 0));
  return createLpModel({
    type: p.sense,
    unit: p.unit,
    numVars: n,
    varNames: p.agents.flatMap(a => p.tasks.map(t => `${a}→${t}`)),
    varTypes: Array.from({ length: n }, () => 'bin' as const),
    objCoeffs: p.agents.flatMap((_, a) => p.tasks.map((__, t) => Number(p.costs[a]?.[t]) || 0)),
    constraints: [
      ...p.agents.map((name, a) => ({
        name: `${name} 指派`,
        coeffs: row(ai => ai === a),
        op: A > T ? ('<=' as const) : ('=' as const),
        rhs: 1,
      })),
      ...p.tasks.map((name, t) => ({
        name: `${name} 指派`,
        coeffs: row((_, ti) => ti === t),
        op: T > A ? ('<=' as const) : ('=' as const),
        rhs: 1,
      })),
    ],
  });
}

const as = (sense: Sense, unit: string, agents: string[], tasks: string[], costs: number[][]): AssignmentParams => ({
  sense,
  unit,
  agents: [...agents],
  tasks: [...tasks],
  costs: costs.map(r => [...r]),
});

export const assignmentTemplate: Template<AssignmentParams> = {
  id: 'assignment',
  title: '指派問題',
  summary: '把人員或機器配給任務，每人最多一項，讓總成本或總時間最小。',
  editor: 'assignment',
  defaults: () => as('min', '小時', ['人員1', '人員2', '人員3'], ['任務A', '任務B', '任務C'], [[9, 2, 7], [6, 4, 3], [5, 8, 1]]),
  examples: [
    {
      id: 'three',
      title: '三人三任務',
      params: as('min', '小時', ['人員1', '人員2', '人員3'], ['任務A', '任務B', '任務C'], [[9, 2, 7], [6, 4, 3], [5, 8, 1]]),
    },
    {
      id: 'two',
      title: '兩人兩任務',
      note: '0-1 指派的最小例子',
      params: as('min', '小時', ['人員1', '人員2'], ['任務A', '任務B'], [[8, 6], [5, 9]]),
    },
    {
      id: 'more-agents',
      title: '人多於任務',
      note: '四人分三項任務，有一人不會被指派',
      params: as('min', '分鐘', ['甲', '乙', '丙', '丁'], ['任務A', '任務B', '任務C'], [[14, 5, 8], [2, 12, 6], [7, 8, 3], [2, 4, 6]]),
    },
  ],
  toModel: assignmentModel,
  warnings(p) {
    if (p.agents.length === p.tasks.length) return [];
    return p.agents.length > p.tasks.length ? ['人員多於任務：部分人員不會被指派。'] : ['任務多於人員：部分任務不會被指派。'];
  },
  report(p, sol) {
    const T = p.tasks.length;
    const cells = p.agents.map((_, a) => p.tasks.map((__, t) => Math.round(sol.x[a * T + t])));
    const what = p.sense === 'min' ? '最小總成本' : '最大總效益';
    const lines = [`${what} ${Math.round(sol.z * 1e4) / 1e4} ${p.unit}。`];
    p.agents.forEach((agent, a) => {
      const t = cells[a].indexOf(1);
      lines.push(t === -1 ? `${agent} 未指派。` : `${agent} → ${p.tasks[t]}（${p.costs[a][t]} ${p.unit}）`);
    });
    return { lines, table: { caption: '指派結果（1 = 指派）', rowLabels: p.agents, colLabels: p.tasks, cells } };
  },
};

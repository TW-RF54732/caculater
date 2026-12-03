import type { LpModel } from '../model.ts';
import type { Solution } from '../solve.ts';

export type OptimalSolution = Extract<Solution, { status: 'optimal' }>;

/** Which editor the UI shows for a template's parameters. */
export type EditorKind = 'lp' | 'allocation' | 'transport' | 'assignment';

/** A grid of numbers with labelled rows and columns, for template-specific result views. */
export interface ReportTable {
  caption: string;
  rowLabels: string[];
  colLabels: string[];
  cells: number[][];
  rowTotals?: { label: string; values: number[] };
  colTotals?: { label: string; values: number[] };
}

export interface Report {
  /** Plain-language sentences about the solution, most important first. */
  lines: string[];
  table?: ReportTable;
}

export interface Example<P> {
  id: string;
  title: string;
  note?: string;
  params: P;
}

/**
 * A template turns problem-shaped parameters (a cost matrix, a list of products…) into an LpModel. The engine solves
 * every template the same way; the template only decides how the problem is entered and how its result reads.
 */
export interface Template<P> {
  id: string;
  title: string;
  /** One sentence: what kind of problem this template is for. */
  summary: string;
  editor: EditorKind;
  defaults(): P;
  examples: Example<P>[];
  toModel(params: P): LpModel;
  /** Notes the editor shows before solving, e.g. an unbalanced transport problem. */
  warnings?(params: P): string[];
  report?(params: P, solution: OptimalSolution): Report;
}

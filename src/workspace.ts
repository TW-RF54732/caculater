import { useEffect, useMemo, useState } from 'react';
import { createLpModel, solve, templates, validateLpModel, type LpModel, type Solution } from '@caculater/lp-core';

const STORAGE_KEY = 'caculater.workspace.v3';

export const blankModel = (): LpModel =>
  createLpModel({
    type: 'max',
    numVars: 2,
    varNames: ['x', 'y'],
    constraints: [{ name: '限制式 1', coeffs: [0, 0], op: '<=', rhs: 0 }],
  });

/** The starting point: the first general example, so the page opens with something to read and change. */
export const startModel = (): LpModel => {
  const t = templates[0];
  return createLpModel(t.toModel(t.examples[0].params));
};

function load(): LpModel {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const model = createLpModel(JSON.parse(raw) as LpModel);
      if (validateLpModel(model).valid) return model;
    }
  } catch {
    // Unreadable storage: start fresh.
  }
  return startModel();
}

export interface Workspace {
  model: LpModel;
  setModel: (next: LpModel) => void;
  errors: string[];
  solution: Solution | null;
}

/** One model is the whole state; the table and the formula are two ways of editing it. */
export function useWorkspace(): Workspace {
  const [model, setModelState] = useState<LpModel>(load);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(model));
    } catch {
      // Storage full or blocked: the calculator still works for this visit.
    }
  }, [model]);

  const derived = useMemo(() => {
    const { errors } = validateLpModel(model);
    return { errors, solution: errors.length ? null : solve(model) };
  }, [model]);

  return { model, setModel: next => setModelState(createLpModel(next)), ...derived };
}

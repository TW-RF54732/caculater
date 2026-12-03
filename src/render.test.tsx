import { renderToString } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { createLpModel, solve, templates } from '@caculater/lp-core';
import { Canvas } from './calc/Canvas.tsx';
import { FormulaEditor } from './calc/FormulaEditor.tsx';
import { ModelTable } from './calc/ModelTable.tsx';
import { Results } from './results/Results.tsx';

const noop = () => {};

// Smoke test: the table, the formula and the results render without throwing for every template's defaults and
// examples (optimal, infeasible, unbounded, integer, 2-variable graph, many-variable tables).
describe('render', () => {
  for (const t of templates) {
    for (const c of [{ id: 'defaults', params: t.defaults() }, ...t.examples]) {
      test(`${t.id}/${c.id}`, () => {
        const model = createLpModel(t.toModel(c.params));
        const html = renderToString(
          <>
            <ModelTable model={model} onChange={noop} />
            <FormulaEditor model={model} onChange={noop} />
            <Canvas model={model} onChange={noop} solution={solve(model)} />
            <Results model={model} solution={solve(model)} />
          </>,
        );
        expect(html.length).toBeGreaterThan(500);
        if (model.numVars === 2) expect(html).toContain('<svg');
      });
    }
  }
});

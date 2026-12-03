# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A browser-based linear programming calculator (網頁版線性規劃計算器), built as a teaching tool for management science. It follows an "engine + templates" design. The page is a calculator around one general LP model. The top half is the calculation area: an input table (variables, types, objective, constraints) beside an editable formula, kept in sync both ways. Templates are only examples: the "插入範例" menu converts any template example into a plain model and loads it. The header has a 傳統/畫布 switch; canvas mode is not built yet. The shared engine solves on every edit, and the bottom half shows Z*, the variables, constraint and sensitivity analysis, and a 2D graph when there are two variables. UI text is Traditional Chinese (zh-Hant). The stack is React 19, TypeScript and Vite, with plain CSS variables styled after the sibling project `../zyninote`: dark, monochrome, thin lines.

## Commands

```bash
npm run dev        # Vite dev server
npm run build      # static build to dist/ (relative base, deployable to any static host)
npm test           # vitest: packages/lp-core/test + src/**/*.test.tsx render smoke tests
npm run typecheck  # tsc --noEmit over src and packages
npx vitest run packages/lp-core/test/solve.test.ts      # single file
npx vitest run -t "lecture example"                      # single test by name
```

## Architecture

`PROJECT_STRUCTURE.md` has the full map and the template contract.

- `packages/lp-core/` is an npm workspace package, `@caculater/lp-core`. It is shipped as TS source; `exports` points at `src/index.ts`. It must stay DOM-free and must not import from `src/`.
  - `solve(model)` is the entry point. It runs a two-phase simplex for LP and depth-first branch and bound (default 250 nodes) for `int`/`bin` variables. It returns a discriminated `Solution`: `optimal | infeasible | unbounded | limit`. A `limit` result may carry an unproven incumbent; use `solutionPoint()` to read it. Integer models set `integer: true` and return `shadowPrice: null`.
  - `buildGraph2D(model, optimum)` returns the region polygon, clipped constraint lines, corner points and the iso-Z line. Axes of `free` variables extend below zero.
  - Each template is a `Template<P>`: `defaults`, `examples`, `editor`, `toModel`, optional `warnings` and `report`. Templates are registered in `templates/index.ts`. `report()` reads `solution.x` by index, so the order of generated variables and constraints is a contract. Transport lists supplies first, then demands. Assignment lists agents first, then tasks.
- `packages/lp-core/src/text.ts` has `formatModel(model)` and `parseModel(text, unit)`, the formula text format (`max Z = 3x + 2y`, `s.t.`, `name: expr <= rhs`, `x int|bin|free`). The unit is not part of the text. Variable order is the order of the objective line, which lists every variable, so round-trips are exact.
- `src/workspace.ts` holds all UI state: one `LpModel`, persisted in localStorage under a versioned key (bump it if the model shape changes). The hook derives errors and the solution with `useMemo`.
- `src/calc/` is the calculation area: `ModelTable` (table), `FormulaEditor` (textarea that parses on every keystroke and keeps the last valid model on error), `ExamplesMenu`.
- `legacy/ai-parser/` is the old regex-based text-to-LP parser. It is not wired into the UI and is kept for later reference.

## Style rules

- Grayscale only: use the tokens in `src/styles.css`. The one exception is the graph's constraint lines, which use `--series-1..8`, a validated categorical palette assigned by constraint index. Text never takes a series color.
- Don't use boxes or cards. Separate sections with a single top rule and spacing, as zyninote does.

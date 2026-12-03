import type { LpModel } from '@caculater/lp-core';
import { OP_SYMBOL, fmt, linearExpression, varSymbol } from '../format.ts';

/** The model in textbook form, plus the variable legend. Long models fold after a few rows. */
export function ModelPreview({ model }: { model: LpModel }) {
  const signRules = groupSigns(model);
  return (
    <div className="model-preview">
      <pre className="math">
        <span className="math-key">{model.type === 'max' ? 'Max' : 'Min'}</span> Z = {linearExpression(model.objCoeffs)}
        {'\n'}
        <span className="math-key">s.t.</span>
        {model.constraints.map((c, i) => (
          <span key={i}>
            {'\n    '}
            {linearExpression(c.coeffs)} {OP_SYMBOL[c.op]} {fmt(c.rhs)}
            <span className="math-note">  {c.name}</span>
          </span>
        ))}
        {signRules.map((line, i) => (
          <span key={`s${i}`}>
            {'\n    '}
            {line}
          </span>
        ))}
      </pre>
      <details className="legend-details">
        <summary>變數對照（{model.numVars}）</summary>
        <ul className="var-legend">
          {model.varNames.map((name, i) => (
            <li key={i}>
              <span className="sym">{varSymbol(i)}</span> {name}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

/** "x₁, x₂ ≥ 0", "x₃ 為整數" … one line per variable type present. */
function groupSigns(model: LpModel): string[] {
  const by = (pred: (t: string) => boolean) => model.varTypes.flatMap((t, i) => (pred(t) ? [varSymbol(i)] : []));
  const list = (xs: string[]) => (xs.length > 4 ? `${xs[0]}, …, ${xs[xs.length - 1]}` : xs.join(', '));
  const out: string[] = [];
  const nonneg = by(t => t !== 'free' && t !== 'bin');
  const ints = by(t => t === 'int');
  const bins = by(t => t === 'bin');
  const free = by(t => t === 'free');
  if (nonneg.length) out.push(`${list(nonneg)} ≥ 0`);
  if (ints.length) out.push(`${list(ints)} 為整數`);
  if (bins.length) out.push(`${list(bins)} ∈ {0, 1}`);
  if (free.length) out.push(`${list(free)} 不限正負`);
  return out;
}

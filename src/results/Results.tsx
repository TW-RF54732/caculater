import { useState } from 'react';
import { solutionPoint, type LpModel, type Solution, type SolvedConstraint } from '@caculater/lp-core';
import { OP_SYMBOL, fmt, linearExpression, varSymbol } from '../format.ts';
import { Graph2D } from './Graph2D.tsx';

const MANY_VARS = 8;

export function Results({ model, solution }: { model: LpModel; solution: Solution }) {
  const point = solutionPoint(solution);
  if (!point) {
    return (
      <>
        <Failure model={model} solution={solution} />
        {model.numVars === 2 && (
          <Section title="圖解">
            <Graph2D model={model} optimum={null} />
          </Section>
        )}
      </>
    );
  }

  const { x, z, constraints } = point;

  return (
    <>
      <div className="hero">
        <p className="eyebrow">{solution.status === 'optimal' ? '最佳解' : '目前最佳整數解（未證明最佳）'}</p>
        <p className="hero-value">
          <span className="hero-label">{model.type === 'max' ? 'Max' : 'Min'} Z* =</span> {fmt(z)}
          {model.unit && <span className="hero-unit"> {model.unit}</span>}
        </p>
        <p className="card-meta">
          {solution.integer ? `分支界限 ${solution.nodes} 個節點、單形法 ${solution.iterations} 次樞軸` : `兩階段單形法 ${solution.iterations} 次樞軸`}
        </p>
        {solution.status === 'limit' && (
          <p className="notice">分支界限搜尋達到 {solution.nodes} 個節點上限，這個解可行但不一定最佳。請縮小問題規模後再試。</p>
        )}
      </div>

      <div className={`results-body${model.numVars === 2 ? ' has-graph' : ''}`}>
        <div className="results-main">
      <Section title="決策變數">
        <Variables model={model} x={x} />
      </Section>

      <Section title="限制式與敏感度">
        <ConstraintsTable constraints={constraints} integer={solution.integer} />
        <Insights constraints={constraints} integer={solution.integer} model={model} />
      </Section>
        </div>
        {model.numVars === 2 && (
          <div className="results-side">
            <Section title="圖解">
              <Graph2D model={model} optimum={{ x, z }} />
            </Section>
          </div>
        )}
      </div>
    </>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="section">
      <h2 className="section-title">{title}</h2>
      {children}
    </section>
  );
}

function Failure({ model, solution }: { model: LpModel; solution: Solution }) {
  const text =
    solution.status === 'infeasible'
      ? {
          title: '無可行解',
          body: '沒有任何一組數值能同時滿足所有限制式，可行區域是空集合。',
          fix: '檢查是否有互相衝突的條件，例如「最多 10」又「至少 20」。放寬 ≥ 的需求或提高 ≤ 的上限。',
        }
      : solution.status === 'unbounded'
        ? {
            title: '無界解',
            body: `可行區域往外無限延伸，目標值可以${model.type === 'max' ? '無限增加' : '無限減少'}。`,
            fix: '通常是漏了某項資源的上限（≤）限制式。',
          }
        : { title: '搜尋中止', body: '計算達到上限，還沒找到可行解。', fix: '請縮小問題規模（變數或整數變數數量）後再試。' };
  return (
    <div className="failure" role="status">
      <p className="eyebrow">結果</p>
      <p className="failure-title">{text.title}</p>
      <p>{text.body}</p>
      <p className="faint">{text.fix}</p>
    </div>
  );
}

function Variables({ model, x }: { model: LpModel; x: number[] }) {
  const many = model.numVars > MANY_VARS;
  const [onlyNonzero, setOnlyNonzero] = useState(true);
  const rows = model.varNames.map((name, i) => ({ i, name, v: x[i], contrib: model.objCoeffs[i] * x[i] }));
  const shown = many && onlyNonzero ? rows.filter(r => Math.abs(r.v) > 1e-9) : rows;
  return (
    <>
      {many && (
        <div className="table-tools">
          <button type="button" className="text-toggle" aria-pressed={onlyNonzero} onClick={() => setOnlyNonzero(v => !v)}>
            只顯示非零（{rows.length - shown.length} 個為 0）
          </button>
        </div>
      )}
      <table className="data-table">
        <thead>
          <tr>
            <th>變數</th>
            <th className="num">最佳值</th>
            <th className="num">目標係數</th>
            <th className="num">對 Z 的貢獻</th>
          </tr>
        </thead>
        <tbody>
          {shown.map(r => (
            <tr key={r.i} className={Math.abs(r.v) < 1e-9 ? 'is-zero' : ''}>
              <td>
                <span className="sym">{varSymbol(r.i)}</span> {r.name}
              </td>
              <td className="num strong">{fmt(r.v)}</td>
              <td className="num">{fmt(model.objCoeffs[r.i])}</td>
              <td className="num">{fmt(r.contrib)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function ConstraintsTable({ constraints, integer }: { constraints: SolvedConstraint[]; integer: boolean }) {
  return (
    <div className="grid-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th>限制式</th>
            <th className="num">左式</th>
            <th className="num">右端值</th>
            <th className="num">鬆弛／剩餘</th>
            <th className="num">影子價格</th>
            <th>狀態</th>
          </tr>
        </thead>
        <tbody>
          {constraints.map(c => (
            <tr key={c.index}>
              <td>
                <div>{c.name}</div>
                <div className="formula">
                  {linearExpression(c.coeffs)} {OP_SYMBOL[c.op]} {fmt(c.rhs)}
                </div>
              </td>
              <td className="num">{fmt(c.lhs)}</td>
              <td className="num">{fmt(c.rhs)}</td>
              <td className="num">{fmt(c.slack)}</td>
              <td className="num strong">{integer || c.shadowPrice == null ? '—' : fmt(c.shadowPrice)}</td>
              <td>{c.isBinding ? <span className="tag solid">緊束</span> : <span className="tag">有餘裕</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {integer && <p className="hint">整數模型沒有影子價格：限制式右端值變動時，整數最佳解不會隨之連續變化。</p>}
    </div>
  );
}

function Insights({ constraints, integer, model }: { constraints: SolvedConstraint[]; integer: boolean; model: LpModel }) {
  const unit = model.unit ? ` ${model.unit}` : '';
  const items = constraints.map(c => {
    const slackWord = c.op === '>=' ? '超出最低要求' : '還剩';
    if (!c.isBinding) {
      return { key: c.index, strong: false, text: `${c.name}${slackWord} ${fmt(c.slack)}，不是瓶頸；只放寬這一項不會改變 Z*。` };
    }
    if (integer || c.shadowPrice == null || c.shadowPrice === 0) {
      return { key: c.index, strong: true, text: `${c.name} 剛好用完（左式 = 右端值 = ${fmt(c.rhs)}）。` };
    }
    const dir = c.shadowPrice > 0 ? '增加' : '減少';
    return {
      key: c.index,
      strong: true,
      text: `${c.name} 是瓶頸。右端值每多 1 單位，Z* ${dir} ${fmt(Math.abs(c.shadowPrice))}${unit}（在最佳基底不變的範圍內）。`,
    };
  });
  return (
    <ul className="insights">
      {items.map(i => (
        <li key={i.key} className={i.strong ? 'is-strong' : ''}>
          {i.text}
        </li>
      ))}
    </ul>
  );
}

import { ExamplesMenu } from './calc/ExamplesMenu.tsx';
import { FormulaEditor } from './calc/FormulaEditor.tsx';
import { ModelTable } from './calc/ModelTable.tsx';
import { Results } from './results/Results.tsx';
import { blankModel, useWorkspace } from './workspace.ts';

export function App() {
  const ws = useWorkspace();

  return (
    <>
      <div className="topbar">
        <header className="header container">
          <span className="wordmark">LP 計算機</span>
          <div className="mode" role="radiogroup" aria-label="輸入模式">
            <button type="button" role="radio" aria-checked="true" className="mode-opt">
              傳統
            </button>
            <button type="button" role="radio" aria-checked="false" className="mode-opt" disabled title="畫布模式即將推出">
              畫布 <span className="mode-soon">即將推出</span>
            </button>
          </div>
          <div className="header-actions">
            <ExamplesMenu onPick={ws.setModel} />
            <button type="button" className="btn" onClick={() => ws.setModel(blankModel())}>
              清空
            </button>
          </div>
        </header>
      </div>

      <main className="page container">
        <section className="calc" aria-label="計算區">
          <div className="calc-pane">
            <h2 className="pane-title">變數與限制式</h2>
            <ModelTable model={ws.model} onChange={ws.setModel} />
          </div>
          <div className="calc-pane">
            <h2 className="pane-title">數學式</h2>
            <FormulaEditor model={ws.model} onChange={ws.setModel} />
          </div>
        </section>

        <section className="output" aria-label="結果" aria-live="polite">
          {ws.errors.length > 0 || !ws.solution ? (
            <div className="failure" role="alert">
              <p className="eyebrow">無法求解</p>
              <ul>
                {ws.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
          ) : (
            <Results model={ws.model} solution={ws.solution} />
          )}
        </section>
      </main>
    </>
  );
}

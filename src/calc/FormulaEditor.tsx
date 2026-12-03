import { useEffect, useRef, useState } from 'react';
import { formatModel, parseModel, type LpModel } from '@caculater/lp-core';

/**
 * The model as editable math. Typing re-reads the formula on every keystroke: a valid formula updates the model (and
 * so the table); an invalid one keeps the last good model and lists what to fix. Changes made elsewhere rewrite the text.
 */
export function FormulaEditor({ model, onChange }: { model: LpModel; onChange: (m: LpModel) => void }) {
  const [text, setText] = useState(() => formatModel(model));
  const [errors, setErrors] = useState<string[]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  // The model our own typing produced; any other model means the table (or an example) changed it.
  const own = useRef(JSON.stringify(model));

  useEffect(() => {
    const key = JSON.stringify(model);
    if (key !== own.current) {
      own.current = key;
      setText(formatModel(model));
      setErrors([]);
      setNotes([]);
    }
  }, [model]);

  const edit = (next: string) => {
    setText(next);
    const result = parseModel(next, model.unit);
    if (!result.ok) return setErrors(result.errors);
    setErrors([]);
    setNotes(result.notes);
    own.current = JSON.stringify(result.model);
    onChange(result.model);
  };

  return (
    <div className="formula">
      <textarea
        className="formula-input"
        aria-label="數學式"
        aria-invalid={errors.length > 0 || undefined}
        spellCheck={false}
        rows={Math.max(8, text.split('\n').length + 1)}
        value={text}
        onChange={e => edit(e.target.value)}
      />
      {errors.length > 0 ? (
        <ul className="formula-status is-error" role="alert">
          {errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
          <li className="faint">先保留上一次正確的模型，修好後會自動更新。</li>
        </ul>
      ) : (
        <ul className="formula-status">
          <li>與表格同步。可以直接改這裡的式子。</li>
          {notes.map((n, i) => (
            <li key={i} className="is-note">{n}</li>
          ))}
        </ul>
      )}
      <details className="syntax">
        <summary>寫法說明</summary>
        <ul>
          <li>第一行：<code>max Z = 3x + 2y</code> 或 <code>min …</code>。</li>
          <li>限制式一行一條，用 <code>&lt;=</code>、<code>&gt;=</code>、<code>=</code>（也可用 ≤ ≥）。前面可加名稱：<code>人力: x + 3y &lt;= 35</code>。</li>
          <li>變數名稱由式子裡出現的名字決定，中英文都可以，例如 <code>2 產品A + 3 產品B</code>。</li>
          <li>型態另起一行：<code>x int</code>（整數）、<code>y bin</code>（0-1）、<code>z free</code>（不限正負）。</li>
          <li><code>x, y &gt;= 0</code> 這種非負行可寫可不寫。</li>
        </ul>
      </details>
    </div>
  );
}

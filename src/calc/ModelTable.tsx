import { useEffect, useState } from 'react';
import { cleanVariableName, createLpModel, VARIABLE_TYPES, type LpModel, type VarType } from '@caculater/lp-core';
import { NumberInput, OperatorSelect, RemoveButton, Segmented, TextInput, removeAt, setAt } from '../components/fields.tsx';
import { VAR_TYPE_LABEL } from '../format.ts';

export const MAX_VARS = 12;

/** A variable name box: keeps only characters a formula can carry, and never commits an empty name. */
export function NameInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <input
      className="field name"
      aria-label={label}
      value={text}
      onChange={e => {
        const clean = cleanVariableName(e.target.value);
        setText(clean);
        if (clean) onChange(clean);
      }}
      onBlur={() => setText(value)}
    />
  );
}

/** Variables across, objective and constraints down. Every cell is an input. */
export function ModelTable({ model: m, onChange }: { model: LpModel; onChange: (m: LpModel) => void }) {
  const set = (patch: Partial<LpModel>) => onChange(createLpModel({ ...m, ...patch }));

  const nextVarName = () => {
    let n = m.numVars + 1;
    while (m.varNames.includes(`x${n}`)) n++;
    return `x${n}`;
  };
  const addVar = () =>
    set({
      numVars: m.numVars + 1,
      varNames: [...m.varNames, nextVarName()],
      varTypes: [...m.varTypes, 'cont'],
      objCoeffs: [...m.objCoeffs, 0],
      constraints: m.constraints.map(c => ({ ...c, coeffs: [...c.coeffs, 0] })),
    });
  const removeVar = (i: number) =>
    set({
      numVars: m.numVars - 1,
      varNames: removeAt(m.varNames, i),
      varTypes: removeAt(m.varTypes, i),
      objCoeffs: removeAt(m.objCoeffs, i),
      constraints: m.constraints.map(c => ({ ...c, coeffs: removeAt(c.coeffs, i) })),
    });
  // Names must stay unique, or the formula could not tell two variables apart.
  const rename = (i: number, name: string) => {
    if (m.varNames.some((n, k) => k !== i && n === name)) return;
    set({ varNames: setAt(m.varNames, i, name) });
  };
  const setConstraint = (r: number, patch: Partial<LpModel['constraints'][number]>) =>
    set({ constraints: setAt(m.constraints, r, { ...m.constraints[r], ...patch }) });
  const addConstraint = () =>
    set({ constraints: [...m.constraints, { name: `限制式 ${m.constraints.length + 1}`, coeffs: Array(m.numVars).fill(0), op: '<=', rhs: 0 }] });

  return (
    <div className="model-table">
      <div className="goal-row">
        <Segmented
          label="目標方向"
          value={m.type}
          onChange={type => set({ type })}
          options={[
            { value: 'max', label: '最大化' },
            { value: 'min', label: '最小化' },
          ]}
        />
        <label className="inline-label">
          單位
          <TextInput className="short" label="目標值單位" value={m.unit} onChange={unit => set({ unit })} />
        </label>
      </div>

      <div className="grid-scroll">
        <table className="grid">
          <thead>
            <tr>
              <th className="row-head" />
              {m.varNames.map((name, i) => (
                <th key={i} className="var-col">
                  <div className="var-head">
                    <span className="col-tag">變數 {i + 1}</span>
                    <RemoveButton label={`移除變數 ${name}`} disabled={m.numVars <= 1} onClick={() => removeVar(i)} />
                  </div>
                  <NameInput label={`變數 ${i + 1} 名稱`} value={name} onChange={v => rename(i, v)} />
                </th>
              ))}
              <th className="op-col" />
              <th className="rhs-col">右端值</th>
              <th className="rm-col" />
            </tr>
          </thead>
          <tbody>
            <tr className="type-row">
              <th className="row-head">型態</th>
              {m.varTypes.map((t, i) => (
                <td key={i}>
                  <select
                    className="field"
                    aria-label={`${m.varNames[i]} 型態`}
                    value={t}
                    onChange={e => set({ varTypes: setAt(m.varTypes, i, e.target.value as VarType) })}
                  >
                    {VARIABLE_TYPES.map(v => (
                      <option key={v} value={v}>
                        {VAR_TYPE_LABEL[v]}
                      </option>
                    ))}
                  </select>
                </td>
              ))}
              <td colSpan={3} />
            </tr>
            <tr className="obj-row">
              <th className="row-head">{m.type === 'max' ? '最大化 Z' : '最小化 Z'}</th>
              {m.objCoeffs.map((c, i) => (
                <td key={i}>
                  <NumberInput label={`目標係數 ${m.varNames[i]}`} value={c} onChange={v => set({ objCoeffs: setAt(m.objCoeffs, i, v) })} />
                </td>
              ))}
              <td colSpan={3} />
            </tr>
            {m.constraints.map((c, r) => (
              <tr key={r}>
                <th className="row-head">
                  <TextInput label={`限制式 ${r + 1} 名稱`} value={c.name} onChange={name => setConstraint(r, { name: name.replace(/[:：\n]/g, '') })} />
                </th>
                {c.coeffs.map((a, i) => (
                  <td key={i}>
                    <NumberInput label={`${c.name} 的 ${m.varNames[i]} 係數`} value={a} onChange={v => setConstraint(r, { coeffs: setAt(c.coeffs, i, v) })} />
                  </td>
                ))}
                <td>
                  <OperatorSelect label={`${c.name} 的關係`} value={c.op} onChange={op => setConstraint(r, { op })} />
                </td>
                <td>
                  <NumberInput label={`${c.name} 的右端值`} value={c.rhs} onChange={rhs => setConstraint(r, { rhs })} />
                </td>
                <td>
                  <RemoveButton label={`移除 ${c.name}`} onClick={() => set({ constraints: removeAt(m.constraints, r) })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="btn-row">
        <button type="button" className="btn" onClick={addVar} disabled={m.numVars >= MAX_VARS}>
          ＋ 新增變數
        </button>
        <button type="button" className="btn" onClick={addConstraint}>
          ＋ 新增限制式
        </button>
      </div>
    </div>
  );
}

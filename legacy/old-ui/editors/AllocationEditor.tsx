import type { AllocationLabels, AllocationParams } from '@caculater/lp-core';
import { AddButton, Block, NumberInput, OperatorSelect, RemoveButton, TextInput, removeAt, setAt, setCell } from '../components/fields.tsx';

const MAX_ITEMS = 12;

/** Items across, factors down: the same grid as the LP editor, in the problem's own words. */
export function AllocationEditor({ params: p, labels, onChange }: {
  params: AllocationParams;
  labels: AllocationLabels;
  onChange: (p: AllocationParams) => void;
}) {
  const set = (patch: Partial<AllocationParams>) => onChange({ ...p, ...patch });
  const nextName = (base: string, n: number) => `${base}${String.fromCharCode(65 + n)}`;

  return (
    <>
      <Block title="設定">
        <div className="inline-fields">
          <label className="inline-label">
            單位
            <TextInput className="short" label="目標值單位" value={p.unit} onChange={unit => set({ unit })} />
          </label>
          <label className="check">
            <input type="checkbox" checked={p.integer} onChange={e => set({ integer: e.target.checked })} />
            數量只能是整數
          </label>
        </div>
      </Block>

      <Block
        title={`${labels.item}與${labels.factor}`}
        aside={
          <AddButton
            disabled={p.items.length >= MAX_ITEMS}
            onClick={() =>
              set({ items: [...p.items, { name: nextName(labels.item, p.items.length), value: 0 }], usage: p.usage.map(r => [...r, 0]) })
            }
          >
            {labels.item}
          </AddButton>
        }
      >
        <div className="grid-scroll">
          <table className="grid">
            <thead>
              <tr>
                <th className="row-head" />
                {p.items.map((item, i) => (
                  <th key={i} className="var-col">
                    <div className="var-head">
                      <span className="sym">{labels.item}</span>
                      <RemoveButton
                        label={`移除 ${item.name}`}
                        disabled={p.items.length <= 1}
                        onClick={() => set({ items: removeAt(p.items, i), usage: p.usage.map(r => removeAt(r, i)) })}
                      />
                    </div>
                    <TextInput label={`${labels.item}名稱`} value={item.name} onChange={name => set({ items: setAt(p.items, i, { ...item, name }) })} />
                  </th>
                ))}
                <th className="op-col" />
                <th className="rhs-col">{labels.limit}</th>
                <th className="rm-col" />
              </tr>
            </thead>
            <tbody>
              <tr className="obj-row">
                <th className="row-head">{labels.value}</th>
                {p.items.map((item, i) => (
                  <td key={i}>
                    <NumberInput label={`${item.name} ${labels.value}`} value={item.value} onChange={value => set({ items: setAt(p.items, i, { ...item, value }) })} />
                  </td>
                ))}
                <td colSpan={3} />
              </tr>
              {p.factors.map((f, r) => (
                <tr key={r}>
                  <th className="row-head">
                    <TextInput label={`${labels.factor}名稱`} value={f.name} onChange={name => set({ factors: setAt(p.factors, r, { ...f, name }) })} />
                  </th>
                  {p.items.map((item, i) => (
                    <td key={i}>
                      <NumberInput
                        label={`每單位 ${item.name} 的 ${f.name}`}
                        value={p.usage[r]?.[i] ?? 0}
                        onChange={v => set({ usage: setCell(p.usage, r, i, v) })}
                      />
                    </td>
                  ))}
                  <td>
                    <OperatorSelect label={`${f.name} 的關係`} value={f.op} onChange={op => set({ factors: setAt(p.factors, r, { ...f, op }) })} />
                  </td>
                  <td>
                    <NumberInput label={`${f.name} ${labels.limit}`} value={f.limit} onChange={limit => set({ factors: setAt(p.factors, r, { ...f, limit }) })} />
                  </td>
                  <td>
                    <RemoveButton label={`移除 ${f.name}`} onClick={() => set({ factors: removeAt(p.factors, r), usage: removeAt(p.usage, r) })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <AddButton
          onClick={() =>
            set({
              factors: [...p.factors, { name: `${labels.factor}${p.factors.length + 1}`, op: p.sense === 'max' ? '<=' : '>=', limit: 0 }],
              usage: [...p.usage, Array(p.items.length).fill(0)],
            })
          }
        >
          {labels.factor}
        </AddButton>
        <p className="hint">表格中的數字是「每單位{labels.item}用掉（或提供）多少{labels.factor}」。</p>
      </Block>
    </>
  );
}

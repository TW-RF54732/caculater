import { transportBalance, type TransportParams } from '@caculater/lp-core';
import { AddButton, Block, NumberInput, RemoveButton, TextInput, removeAt, setAt, setCell } from '../components/fields.tsx';
import { fmt } from '../format.ts';

const MAX_SIDE = 8;

/** Cost matrix with supplies as the last column and demands as the last row. */
export function TransportEditor({ params: p, onChange }: { params: TransportParams; onChange: (p: TransportParams) => void }) {
  const set = (patch: Partial<TransportParams>) => onChange({ ...p, ...patch });
  const { supply, demand } = transportBalance(p);

  return (
    <>
      <Block title="設定">
        <div className="inline-fields">
          <label className="inline-label">
            單位
            <TextInput className="short" label="運費單位" value={p.unit} onChange={unit => set({ unit })} />
          </label>
        </div>
      </Block>
      <Block
        title="單位運費"
        aside={
          <span className="block-actions">
            <AddButton
              disabled={p.sources.length >= MAX_SIDE}
              onClick={() =>
                set({
                  sources: [...p.sources, { name: `供給${p.sources.length + 1}`, supply: 0 }],
                  costs: [...p.costs.map(r => [...r]), Array(p.destinations.length).fill(0)],
                })
              }
            >
              供給地
            </AddButton>
            <AddButton
              disabled={p.destinations.length >= MAX_SIDE}
              onClick={() =>
                set({ destinations: [...p.destinations, { name: `需求${p.destinations.length + 1}`, demand: 0 }], costs: p.costs.map(r => [...r, 0]) })
              }
            >
              需求地
            </AddButton>
          </span>
        }
      >
        <div className="grid-scroll">
          <table className="grid">
            <thead>
              <tr>
                <th className="row-head corner">供給地 ＼ 需求地</th>
                {p.destinations.map((d, j) => (
                  <th key={j} className="var-col">
                    <div className="var-head">
                      <span className="sym">需求地</span>
                      <RemoveButton
                        label={`移除 ${d.name}`}
                        disabled={p.destinations.length <= 1}
                        onClick={() => set({ destinations: removeAt(p.destinations, j), costs: p.costs.map(r => removeAt(r, j)) })}
                      />
                    </div>
                    <TextInput label="需求地名稱" value={d.name} onChange={name => set({ destinations: setAt(p.destinations, j, { ...d, name }) })} />
                  </th>
                ))}
                <th className="rhs-col">供給量</th>
                <th className="rm-col" />
              </tr>
            </thead>
            <tbody>
              {p.sources.map((s, i) => (
                <tr key={i}>
                  <th className="row-head">
                    <TextInput label="供給地名稱" value={s.name} onChange={name => set({ sources: setAt(p.sources, i, { ...s, name }) })} />
                  </th>
                  {p.destinations.map((d, j) => (
                    <td key={j}>
                      <NumberInput label={`${s.name} 到 ${d.name} 的單位運費`} value={p.costs[i]?.[j] ?? 0} onChange={v => set({ costs: setCell(p.costs, i, j, v) })} />
                    </td>
                  ))}
                  <td>
                    <NumberInput min={0} label={`${s.name} 供給量`} value={s.supply} onChange={supply => set({ sources: setAt(p.sources, i, { ...s, supply }) })} />
                  </td>
                  <td>
                    <RemoveButton
                      label={`移除 ${s.name}`}
                      disabled={p.sources.length <= 1}
                      onClick={() => set({ sources: removeAt(p.sources, i), costs: removeAt(p.costs, i) })}
                    />
                  </td>
                </tr>
              ))}
              <tr className="total-row">
                <th className="row-head">需求量</th>
                {p.destinations.map((d, j) => (
                  <td key={j}>
                    <NumberInput min={0} label={`${d.name} 需求量`} value={d.demand} onChange={demand => set({ destinations: setAt(p.destinations, j, { ...d, demand }) })} />
                  </td>
                ))}
                <td className="sum">
                  {fmt(supply)} ／ {fmt(demand)}
                </td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>
        <p className="hint">右下角是總供給 ／ 總需求。</p>
      </Block>
    </>
  );
}

import type { AssignmentParams } from '@caculater/lp-core';
import { AddButton, Block, NumberInput, RemoveButton, Segmented, TextInput, removeAt, setAt, setCell } from '../components/fields.tsx';

const MAX_SIDE = 8;

export function AssignmentEditor({ params: p, onChange }: { params: AssignmentParams; onChange: (p: AssignmentParams) => void }) {
  const set = (patch: Partial<AssignmentParams>) => onChange({ ...p, ...patch });

  return (
    <>
      <Block title="目標">
        <div className="inline-fields">
          <Segmented
            label="目標方向"
            value={p.sense}
            onChange={sense => set({ sense })}
            options={[
              { value: 'min', label: '成本最小' },
              { value: 'max', label: '效益最大' },
            ]}
          />
          <label className="inline-label">
            單位
            <TextInput className="short" label="單位" value={p.unit} onChange={unit => set({ unit })} />
          </label>
        </div>
      </Block>
      <Block
        title={p.sense === 'min' ? '指派成本' : '指派效益'}
        aside={
          <span className="block-actions">
            <AddButton
              disabled={p.agents.length >= MAX_SIDE}
              onClick={() => set({ agents: [...p.agents, `人員${p.agents.length + 1}`], costs: [...p.costs.map(r => [...r]), Array(p.tasks.length).fill(0)] })}
            >
              人員
            </AddButton>
            <AddButton
              disabled={p.tasks.length >= MAX_SIDE}
              onClick={() => set({ tasks: [...p.tasks, `任務${String.fromCharCode(65 + p.tasks.length)}`], costs: p.costs.map(r => [...r, 0]) })}
            >
              任務
            </AddButton>
          </span>
        }
      >
        <div className="grid-scroll">
          <table className="grid">
            <thead>
              <tr>
                <th className="row-head corner">人員 ＼ 任務</th>
                {p.tasks.map((t, j) => (
                  <th key={j} className="var-col">
                    <div className="var-head">
                      <span className="sym">任務</span>
                      <RemoveButton
                        label={`移除 ${t}`}
                        disabled={p.tasks.length <= 1}
                        onClick={() => set({ tasks: removeAt(p.tasks, j), costs: p.costs.map(r => removeAt(r, j)) })}
                      />
                    </div>
                    <TextInput label="任務名稱" value={t} onChange={v => set({ tasks: setAt(p.tasks, j, v) })} />
                  </th>
                ))}
                <th className="rm-col" />
              </tr>
            </thead>
            <tbody>
              {p.agents.map((a, i) => (
                <tr key={i}>
                  <th className="row-head">
                    <TextInput label="人員名稱" value={a} onChange={v => set({ agents: setAt(p.agents, i, v) })} />
                  </th>
                  {p.tasks.map((t, j) => (
                    <td key={j}>
                      <NumberInput label={`${a} 做 ${t}`} value={p.costs[i]?.[j] ?? 0} onChange={v => set({ costs: setCell(p.costs, i, j, v) })} />
                    </td>
                  ))}
                  <td>
                    <RemoveButton
                      label={`移除 ${a}`}
                      disabled={p.agents.length <= 1}
                      onClick={() => set({ agents: removeAt(p.agents, i), costs: removeAt(p.costs, i) })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Block>
    </>
  );
}

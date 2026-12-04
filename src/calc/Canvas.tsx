import '@xyflow/react/dist/style.css';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  Panel,
  Position,
  ReactFlow,
  applyNodeChanges,
  getBezierPath,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type EdgeProps,
  type Node,
  type NodeChange,
  type NodeProps,
} from '@xyflow/react';
import { VARIABLE_TYPES, createLpModel, solutionPoint, type LpModel, type Solution, type SolutionPoint, type VarType } from '@caculater/lp-core';
import { NumberInput, OperatorSelect, RemoveButton, Segmented, TextInput, removeAt, setAt } from '../components/fields.tsx';
import { VAR_TYPE_LABEL, fmt } from '../format.ts';
import { MAX_VARS, NameInput } from './ModelTable.tsx';

/**
 * Node canvas for the same model the table edits. The graph is derived from the model on every render, so there is
 * nothing to keep in sync: a node is a variable, a constraint or the objective, and a line is a non-zero coefficient
 * (no line means 0). Only node positions are stored here.
 */

interface Ctx {
  model: LpModel;
  setModel: (m: LpModel) => void;
  point: SolutionPoint | null;
}
const CanvasCtx = createContext<Ctx>(null as unknown as Ctx);
const useCanvas = () => useContext(CanvasCtx);

const POS_KEY = 'caculater.canvas.v1';
type Positions = Record<string, { x: number; y: number }>;

function loadPositions(): Positions {
  try {
    return JSON.parse(localStorage.getItem(POS_KEY) ?? '{}') as Positions;
  } catch {
    return {};
  }
}

const COL = { obj: 0, vars: 420, cons: 860 };
const ROW = 230;

function defaultPosition(id: string, m: LpModel): { x: number; y: number } {
  if (id === 'obj') return { x: COL.obj, y: (Math.max(m.numVars, m.constraints.length) * ROW) / 2 - 110 };
  if (id.startsWith('v:')) return { x: COL.vars, y: m.varNames.indexOf(id.slice(2)) * ROW };
  return { x: COL.cons, y: Number(id.slice(2)) * ROW };
}

/** Keeps existing node objects (size, selection, position) and adds or drops only what the model changed. */
function reconcileNodes(prev: Node[], m: LpModel, saved: Positions): Node[] {
  const old = new Map(prev.map(n => [n.id, n]));
  const make = (id: string, type: string, deletable = true): Node => {
    const existing = old.get(id);
    if (existing) return existing.deletable === deletable ? existing : { ...existing, deletable };
    return { id, type, position: saved[id] ?? defaultPosition(id, m), data: {}, deletable };
  };
  return [make('obj', 'obj', false), ...m.varNames.map(n => make(`v:${n}`, 'var', m.numVars > 1)), ...m.constraints.map((_, r) => make(`c:${r}`, 'con'))];
}

/* ---------- nodes ---------- */

const USED_HELP = {
  '<=': '這條限制式左邊的實際值（資源已用掉多少），不能超過上限。',
  '>=': '這條限制式左邊的實際值（已達成多少），至少要到下限。',
  '=': '這條限制式左邊的實際值，必須剛好等於右端值。',
} as const;

function ObjNode() {
  const { model: m, setModel, point } = useCanvas();
  return (
    <div className="cv-node cv-obj">
      <p className="cv-tag">目標</p>
      <div className="nodrag">
        <Segmented
          label="目標方向"
          value={m.type}
          onChange={type => setModel({ ...m, type })}
          options={[
            { value: 'max', label: '最大化' },
            { value: 'min', label: '最小化' },
          ]}
        />
      </div>
      <label className="cv-row nodrag">
        單位
        <TextInput className="short" label="目標值單位" value={m.unit} onChange={unit => setModel({ ...m, unit })} />
      </label>
      {point && (
        <p className="cv-result">
          Z* = <strong>{fmt(point.z)}</strong> {m.unit}
        </p>
      )}
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  );
}

function VarNode({ id }: NodeProps) {
  const { model: m, setModel, point } = useCanvas();
  const i = m.varNames.indexOf(id.slice(2));
  if (i < 0) return null;
  const set = (patch: Partial<LpModel>) => setModel({ ...m, ...patch });
  const removeVar = () =>
    set({
      numVars: m.numVars - 1,
      varNames: removeAt(m.varNames, i),
      varTypes: removeAt(m.varTypes, i),
      objCoeffs: removeAt(m.objCoeffs, i),
      constraints: m.constraints.map(c => ({ ...c, coeffs: removeAt(c.coeffs, i) })),
    });
  return (
    <div className="cv-node">
      <Handle type="target" position={Position.Left} id="in" />
      <div className="cv-head">
        <span className="cv-tag">變數 {i + 1}</span>
        <RemoveButton label={`移除變數 ${m.varNames[i]}`} disabled={m.numVars <= 1} onClick={removeVar} />
      </div>
      <div className="nodrag">
        <NameInput
          label={`變數 ${i + 1} 名稱`}
          value={m.varNames[i]}
          onChange={v => !m.varNames.some((n, k) => k !== i && n === v) && set({ varNames: setAt(m.varNames, i, v) })}
        />
      </div>
      <select
        className="field nodrag"
        aria-label={`${m.varNames[i]} 型態`}
        value={m.varTypes[i]}
        onChange={e => set({ varTypes: setAt(m.varTypes, i, e.target.value as VarType) })}
      >
        {VARIABLE_TYPES.map(v => (
          <option key={v} value={v}>
            {VAR_TYPE_LABEL[v]}
          </option>
        ))}
      </select>
      {point && (
        <p className="cv-result" title="求解後，這個變數的最佳數量。">
          最佳值 <strong>{fmt(point.x[i])}</strong>
        </p>
      )}
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  );
}

function ConNode({ id }: NodeProps) {
  const { model: m, setModel, point } = useCanvas();
  const r = Number(id.slice(2));
  const c = m.constraints[r];
  if (!c) return null;
  const set = (patch: Partial<typeof c>) => setModel({ ...m, constraints: setAt(m.constraints, r, { ...c, ...patch }) });
  const solved = point?.constraints[r];
  return (
    <div className={`cv-node${solved?.isBinding ? ' is-hot' : ''}`}>
      <Handle type="target" position={Position.Left} id="in" />
      <div className="cv-head">
        <span className="cv-tag">限制式 {r + 1}</span>
        <RemoveButton label={`移除 ${c.name}`} onClick={() => setModel({ ...m, constraints: removeAt(m.constraints, r) })} />
      </div>
      <div className="nodrag">
        <TextInput label={`限制式 ${r + 1} 名稱`} value={c.name} onChange={name => set({ name: name.replace(/[:：\n]/g, '') })} />
      </div>
      <div className="cv-row nodrag">
        <OperatorSelect label={`${c.name} 的關係`} value={c.op} onChange={op => set({ op })} />
        <NumberInput label={`${c.name} 的右端值`} value={c.rhs} onChange={rhs => set({ rhs })} />
      </div>
      {solved && (
        <div className="cv-result">
          <p title={USED_HELP[c.op]}>
            {c.op === '<=' ? '已用' : c.op === '>=' ? '已達' : '目前'} <strong>{fmt(solved.lhs)}</strong>
            {' / '}
            {c.op === '<=' ? '上限' : c.op === '>=' ? '至少' : '需要'} {fmt(c.rhs)}
          </p>
          <p title="緊束：剛好卡在這條限制式上，是限制結果的瓶頸。有餘裕：還沒用完，放寬它不會改善結果。">
            {solved.isBinding ? <span className="cv-bind">瓶頸（卡在這條）</span> : `還有餘裕 ${fmt(solved.slack)}`}
          </p>
          {solved.shadowPrice != null && solved.isBinding && solved.shadowPrice !== 0 && (
            <p title="影子價格：這條限制式的右端值多 1 單位，最佳目標值 Z* 會變動多少。">
              右端值 +1 → Z* {solved.shadowPrice > 0 ? '+' : '−'}
              <strong>{fmt(Math.abs(solved.shadowPrice))}</strong> {m.unit}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- edge: the line carries its coefficient ---------- */

function CoefInput({ value, onCommit }: { value: number; onCommit: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Number(text);
    if (text.trim() === '' || !Number.isFinite(n)) return setText(String(value));
    if (n !== value) onCommit(n);
  };
  return (
    <input
      className="cv-coef nodrag nopan"
      aria-label="係數"
      inputMode="decimal"
      value={text}
      size={Math.max(2, text.length)}
      onChange={e => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

type CoefData = { value: number; hot: boolean; near: boolean; prefix: string; suffix: string; help: string; onCommit: (v: number) => void; onRemove: () => void };

function CoefEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, data, selected }: EdgeProps<Edge<CoefData>>) {
  const [path, midX, midY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  const hot = data?.hot;
  // Lines from different variables cross in the middle, so constraint labels sit near the variable end instead.
  const near = data?.near;
  const lx = near ? sourceX + (targetX - sourceX) * 0.3 : midX;
  const ly = near ? sourceY + (targetY - sourceY) * 0.18 : midY;
  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} interactionWidth={28} style={{ stroke: hot || selected ? '#f5f5f5' : '#6a6a6a', strokeWidth: hot ? 3 : 1.5 }} />
      <EdgeLabelRenderer>
        <div className="cv-pill nodrag nopan" title={data?.help} style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)` }}>
          {data && (
            <>
              <span>{data.prefix}</span>
              <CoefInput value={data.value} onCommit={data.onCommit} />
              {data.suffix && <span>{data.suffix}</span>}
              <button type="button" className="cv-pill-x" aria-label="移除這條連線" title="移除這條連線（係數歸零）" onClick={data.onRemove}>
                ×
              </button>
            </>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const nodeTypes = { obj: ObjNode, var: VarNode, con: ConNode };
const edgeTypes = { coef: CoefEdge };

/* ---------- canvas ---------- */

function Toolbar({ onAddVar, onAddCon, onAuto, canAddVar }: { onAddVar: () => void; onAddCon: () => void; onAuto: () => void; canAddVar: boolean }) {
  const { fitView } = useReactFlow();
  return (
    <Panel position="top-left" className="cv-toolbar">
      <button type="button" className="btn" onClick={onAddVar} disabled={!canAddVar}>
        ＋ 變數
      </button>
      <button type="button" className="btn" onClick={onAddCon}>
        ＋ 限制式
      </button>
      <button type="button" className="btn" onClick={onAuto}>
        自動排版
      </button>
      <button type="button" className="btn" onClick={() => fitView({ duration: 200, padding: 0.2 })}>
        適合視窗
      </button>
    </Panel>
  );
}

function FitOnChange({ n }: { n: string }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    const t = setTimeout(() => fitView({ duration: 200, padding: 0.2 }), 60);
    return () => clearTimeout(t);
  }, [n, fitView]);
  return null;
}

export function Canvas({ model: m, onChange, solution }: { model: LpModel; onChange: (m: LpModel) => void; solution: Solution | null }) {
  const [positions, setPositions] = useState<Positions>(loadPositions);
  const point = useMemo(() => (solution ? solutionPoint(solution) : null), [solution]);

  const savePositions = useCallback((next: Positions) => {
    setPositions(next);
    try {
      localStorage.setItem(POS_KEY, JSON.stringify(next));
    } catch {
      // Positions are a convenience; ignore storage failures.
    }
  }, []);

  const setModel = useCallback((next: LpModel) => onChange(createLpModel(next)), [onChange]);

  // React Flow keeps each node's measured size and selection on the node object, so nodes live in state and are
  // updated with applyNodeChanges. Rebuilding them from the model on every frame would drop that and blank the canvas
  // while dragging. The model only decides which nodes exist.
  const [nodes, setNodes] = useState<Node[]>(() => reconcileNodes([], m, positions));
  const structure = `${m.varNames.join('\u0001')}|${m.constraints.length}|${m.numVars <= 1}`;
  useEffect(() => {
    setNodes(prev => reconcileNodes(prev, m, positions));
    // Only the node set matters here; values inside the model change without touching the nodes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [structure]);

  const [selectedEdges, setSelectedEdges] = useState<ReadonlySet<string>>(new Set());
  const onEdgesChange = useCallback((changes: EdgeChange[]) => {
    setSelectedEdges(prev => {
      const next = new Set(prev);
      for (const c of changes) {
        if (c.type === 'select') (c.selected ? next.add(c.id) : next.delete(c.id));
        else if (c.type === 'remove') next.delete(c.id);
      }
      return next;
    });
  }, []);

  const allEdges = useMemo<Edge<CoefData>[]>(() => {
    const out: Edge<CoefData>[] = [];
    m.objCoeffs.forEach((v, i) => {
      if (v === 0) return;
      out.push({
        id: `o:${i}`, type: 'coef', source: 'obj', sourceHandle: 'out', target: `v:${m.varNames[i]}`, targetHandle: 'in',
        markerEnd: { type: MarkerType.ArrowClosed, color: '#8a8a8a' },
        data: {
          value: v,
          hot: false,
          near: false,
          prefix: '每單位',
          suffix: m.unit,
          help: `目標係數：${m.varNames[i]} 每增加 1 單位，目標值 Z 就${v >= 0 ? '增加' : '減少'} ${Math.abs(v)} ${m.unit}。`,
          onCommit: n => setModel({ ...m, objCoeffs: setAt(m.objCoeffs, i, n) }),
          onRemove: () => setModel({ ...m, objCoeffs: setAt(m.objCoeffs, i, 0) }),
        },
      });
    });
    m.constraints.forEach((c, r) =>
      c.coeffs.forEach((v, i) => {
        if (v === 0) return;
        out.push({
          id: `e:${r}:${i}`, type: 'coef', source: `v:${m.varNames[i]}`, sourceHandle: 'out', target: `c:${r}`, targetHandle: 'in',
          data: {
            value: v,
            hot: !!point?.constraints[r]?.isBinding,
            near: true,
            prefix: '每單位用',
            suffix: '',
            help: `限制式係數：${m.varNames[i]} 每增加 1 單位，「${c.name}」左邊就增加 ${v}。`,
            onRemove: () => setModel({ ...m, constraints: setAt(m.constraints, r, { ...c, coeffs: setAt(c.coeffs, i, 0) }) }),
            onCommit: n => setModel({ ...m, constraints: setAt(m.constraints, r, { ...c, coeffs: setAt(c.coeffs, i, n) }) }),
          },
        });
      }),
    );
    return out;
  }, [m, point, setModel]);

  // Edges can briefly point at a node that has not been created yet (a variable was just added); skip those.
  const edges = useMemo(() => {
    const ids = new Set(nodes.map(n => n.id));
    return allEdges.filter(e => ids.has(e.source) && ids.has(e.target)).map(e => ({ ...e, selected: selectedEdges.has(e.id) }));
  }, [allEdges, nodes, selectedEdges]);

  const onNodesChange = useCallback((changes: NodeChange[]) => setNodes(ns => applyNodeChanges(changes, ns)), []);
  const onNodeDragStop = useCallback(
    (_: unknown, __: Node, dragged: Node[]) => savePositions({ ...positions, ...Object.fromEntries(dragged.map(n => [n.id, n.position])) }),
    [positions, savePositions],
  );

  const onConnect = useCallback(
    (conn: Connection) => {
      if (conn.source === 'obj' && conn.target.startsWith('v:')) {
        const i = m.varNames.indexOf(conn.target.slice(2));
        if (i >= 0 && m.objCoeffs[i] === 0) setModel({ ...m, objCoeffs: setAt(m.objCoeffs, i, 1) });
      } else if (conn.source.startsWith('v:') && conn.target.startsWith('c:')) {
        const i = m.varNames.indexOf(conn.source.slice(2));
        const r = Number(conn.target.slice(2));
        const c = m.constraints[r];
        if (i >= 0 && c && c.coeffs[i] === 0) setModel({ ...m, constraints: setAt(m.constraints, r, { ...c, coeffs: setAt(c.coeffs, i, 1) }) });
      }
    },
    [m, setModel],
  );

  const isValidConnection = useCallback(
    (c: Connection | Edge) => (c.source === 'obj' && c.target.startsWith('v:')) || (c.source.startsWith('v:') && c.target.startsWith('c:')),
    [],
  );

  // Delete key: a selected line sets its coefficient to 0; a selected node removes the variable or constraint.
  const onDelete = useCallback(
    ({ nodes: gone, edges: cut }: { nodes: Node[]; edges: Edge[] }) => {
      let objCoeffs = [...m.objCoeffs];
      let constraints = m.constraints.map(c => ({ ...c, coeffs: [...c.coeffs] }));
      for (const e of cut) {
        const p = e.id.split(':');
        if (p[0] === 'o') objCoeffs[Number(p[1])] = 0;
        else constraints[Number(p[1])].coeffs[Number(p[2])] = 0;
      }
      const dropVars = new Set(gone.filter(n => n.id.startsWith('v:')).map(n => m.varNames.indexOf(n.id.slice(2))));
      const dropCons = new Set(gone.filter(n => n.id.startsWith('c:')).map(n => Number(n.id.slice(2))));
      if (dropVars.size >= m.numVars) dropVars.clear();
      const keep = (_: unknown, k: number) => !dropVars.has(k);
      objCoeffs = objCoeffs.filter(keep);
      constraints = constraints.filter((_, r) => !dropCons.has(r)).map(c => ({ ...c, coeffs: c.coeffs.filter(keep) }));
      setModel({ ...m, numVars: m.numVars - dropVars.size, varNames: m.varNames.filter(keep), varTypes: m.varTypes.filter(keep), objCoeffs, constraints });
    },
    [m, setModel],
  );

  const addVar = () => {
    let n = m.numVars + 1;
    while (m.varNames.includes(`x${n}`)) n++;
    setModel({
      ...m,
      numVars: m.numVars + 1,
      varNames: [...m.varNames, `x${n}`],
      varTypes: [...m.varTypes, 'cont'],
      objCoeffs: [...m.objCoeffs, 0],
      constraints: m.constraints.map(c => ({ ...c, coeffs: [...c.coeffs, 0] })),
    });
  };
  const addCon = () =>
    setModel({ ...m, constraints: [...m.constraints, { name: `限制式 ${m.constraints.length + 1}`, coeffs: Array(m.numVars).fill(0), op: '<=', rhs: 0 }] });

  const ctx = useMemo<Ctx>(() => ({ model: m, setModel, point }), [m, setModel, point]);

  return (
    <CanvasCtx.Provider value={ctx}>
      <div className="canvas" aria-label="節點畫布">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStop={onNodeDragStop}
          onConnect={onConnect}
          isValidConnection={isValidConnection}
          onDelete={onDelete}
          nodesConnectable
          zoomOnDoubleClick={false}
          deleteKeyCode={["Backspace", "Delete"]}
          colorMode="dark"
          fitView
          fitViewOptions={{ padding: 0.2 }}
          minZoom={0.3}
          maxZoom={1.6}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="#343434" />
          <Controls showInteractive={false} />
          <Toolbar onAddVar={addVar} onAddCon={addCon} onAuto={() => {
              savePositions({});
              setNodes(ns => ns.map(n => ({ ...n, position: defaultPosition(n.id, m) })));
            }} canAddVar={m.numVars < MAX_VARS} />
          <FitOnChange n={`${m.numVars}/${m.constraints.length}`} />
        </ReactFlow>
        {m.numVars > 8 && <p className="cv-hint">變數很多時連線會很密，可按「自動排版」，或改用傳統模式。</p>}
      </div>
    </CanvasCtx.Provider>
  );
}

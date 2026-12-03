import { useMemo, useState } from 'react';
import { buildGraph2D, type LpModel, type Point2 } from '@caculater/lp-core';
import { fmt, varSymbol } from '../format.ts';

const W = 640;
const H = 420;
const PAD = { l: 56, r: 20, t: 16, b: 48 };
const SERIES = 8;
const SNAP_PX = 14;

/** Graphical method for a two-variable model: feasible region, constraint lines, corner points, Z* line. */
export function Graph2D({ model, optimum }: { model: LpModel; optimum: { x: number[]; z: number } | null }) {
  const g = useMemo(() => buildGraph2D(model, optimum), [model, optimum]);
  const [showIso, setShowIso] = useState(true);
  const [showVertices, setShowVertices] = useState(true);
  const [hover, setHover] = useState<{ x: number; y: number; vertex: number | null } | null>(null);

  const { minX, maxX, minY, maxY } = g.bounds;
  const pw = W - PAD.l - PAD.r;
  const ph = H - PAD.t - PAD.b;
  const sx = (x: number) => PAD.l + ((x - minX) / (maxX - minX)) * pw;
  const sy = (y: number) => PAD.t + ph - ((y - minY) / (maxY - minY)) * ph;
  const pts = (poly: Point2[]) => poly.map(p => `${sx(p.x)},${sy(p.y)}`).join(' ');
  const zAt = (x: number, y: number) => model.objCoeffs[0] * x + model.objCoeffs[1] * y;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const py = ((e.clientY - r.top) / r.height) * H;
    if (px < PAD.l || px > W - PAD.r || py < PAD.t || py > H - PAD.b) return setHover(null);
    let vertex: number | null = null;
    let best = (SNAP_PX * W) / r.width;
    g.vertices.forEach((v, i) => {
      const d = Math.hypot(sx(v.x) - px, sy(v.y) - py);
      if (d < best) {
        best = d;
        vertex = i;
      }
    });
    const x = minX + ((px - PAD.l) / pw) * (maxX - minX);
    const y = minY + ((PAD.t + ph - py) / ph) * (maxY - minY);
    setHover({ x, y, vertex });
  };

  // Direct labels: near the top end of each line, nudged apart when two would overlap.
  const labels: Array<{ index: number; name: string; x: number; y: number; anchor: 'start' | 'end' }> = [];
  for (const l of g.lines) {
    if (!l.segment) continue;
    const [a, b] = l.segment;
    const [top, other] = sy(a.y) <= sy(b.y) ? [a, b] : [b, a];
    const px = sx(top.x + (other.x - top.x) * 0.06);
    let py = sy(top.y + (other.y - top.y) * 0.06);
    const anchor = px > PAD.l + pw * 0.7 ? 'end' : 'start';
    py = Math.max(PAD.t + 14, Math.min(PAD.t + ph - 6, py));
    while (labels.some(o => Math.abs(o.y - py) < 15 && Math.abs(o.x - px) < 110)) py += 15;
    labels.push({ index: l.index, name: l.name, x: px + (anchor === 'start' ? 8 : -8), y: py, anchor });
  }

  const hv = hover?.vertex != null ? g.vertices[hover.vertex] : null;
  const readout = hv
    ? `頂點 P${hover!.vertex! + 1} (${fmt(hv.x, 2)}, ${fmt(hv.y, 2)})　Z = ${fmt(hv.z, 2)}`
    : hover
      ? `(${fmt(hover.x, 2)}, ${fmt(hover.y, 2)})　Z = ${fmt(zAt(hover.x, hover.y), 2)}`
      : '移到圖上查看座標與 Z 值';
  const isOptimal = (p: Point2) => g.optimum != null && Math.hypot(p.x - g.optimum.x, p.y - g.optimum.y) < 1e-6;

  return (
    <div className="graph">
      <div className="graph-bar">
        <span className="graph-readout" aria-live="polite">
          {readout}
        </span>
        <span className="segmented">
          <button type="button" className="text-toggle" aria-pressed={showIso} onClick={() => setShowIso(v => !v)} disabled={!g.isoLine}>
            Z* 線
          </button>
          <button type="button" className="text-toggle" aria-pressed={showVertices} onClick={() => setShowVertices(v => !v)}>
            頂點
          </button>
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="graph-svg"
        role="img"
        aria-label={`可行區域圖：${g.vertices.length} 個可行頂點`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <clipPath id="plot-clip">
            <rect x={PAD.l} y={PAD.t} width={pw} height={ph} />
          </clipPath>
        </defs>

        {g.ticks.x.map(t => (
          <g key={`x${t}`}>
            <line className="grid-line" x1={sx(t)} x2={sx(t)} y1={PAD.t} y2={PAD.t + ph} />
            <text className="tick" x={sx(t)} y={PAD.t + ph + 18} textAnchor="middle">
              {fmt(t, 2)}
            </text>
          </g>
        ))}
        {g.ticks.y.map(t => (
          <g key={`y${t}`}>
            <line className="grid-line" x1={PAD.l} x2={PAD.l + pw} y1={sy(t)} y2={sy(t)} />
            <text className="tick" x={PAD.l - 8} y={sy(t) + 4} textAnchor="end">
              {fmt(t, 2)}
            </text>
          </g>
        ))}
        {minX < 0 && <line className="axis-line" x1={sx(0)} x2={sx(0)} y1={PAD.t} y2={PAD.t + ph} />}
        {minY < 0 && <line className="axis-line" x1={PAD.l} x2={PAD.l + pw} y1={sy(0)} y2={sy(0)} />}
        <text className="axis-label" x={PAD.l + pw / 2} y={H - 6} textAnchor="middle">
          {varSymbol(0)} {model.varNames[0]}
        </text>
        <text className="axis-label" transform={`translate(14 ${PAD.t + ph / 2}) rotate(-90)`} textAnchor="middle">
          {varSymbol(1)} {model.varNames[1]}
        </text>

        <g clipPath="url(#plot-clip)">
          {g.region.length >= 3 && <polygon className="region" points={pts(g.region)} />}
          {g.lines.map(
            l =>
              l.segment && (
                <line
                  key={l.index}
                  className="constraint-line"
                  style={{ stroke: `var(--series-${(l.index % SERIES) + 1})` }}
                  x1={sx(l.segment[0].x)}
                  y1={sy(l.segment[0].y)}
                  x2={sx(l.segment[1].x)}
                  y2={sy(l.segment[1].y)}
                />
              ),
          )}
          {showIso && g.isoLine && (
            <line className="iso-line" x1={sx(g.isoLine[0].x)} y1={sy(g.isoLine[0].y)} x2={sx(g.isoLine[1].x)} y2={sy(g.isoLine[1].y)} />
          )}
          {showVertices &&
            g.vertices.map((v, i) =>
              isOptimal(v) ? null : <circle key={i} className={`vertex ${hover?.vertex === i ? 'hot' : ''}`} cx={sx(v.x)} cy={sy(v.y)} r={4.5} />,
            )}
          {g.optimum && <circle className="optimum" cx={sx(g.optimum.x)} cy={sy(g.optimum.y)} r={6} />}
          {labels.map(l => (
            <text key={l.index} className="line-label" x={l.x} y={l.y} textAnchor={l.anchor}>
              {l.name}
            </text>
          ))}
          {hover && hover.vertex == null && (
            <g className="crosshair">
              <line x1={sx(hover.x)} x2={sx(hover.x)} y1={PAD.t} y2={PAD.t + ph} />
              <line x1={PAD.l} x2={PAD.l + pw} y1={sy(hover.y)} y2={sy(hover.y)} />
            </g>
          )}
        </g>
      </svg>

      <ul className="graph-legend">
        {g.lines.map(l => (
          <li key={l.index}>
            <span className="key-line" style={{ background: `var(--series-${(l.index % SERIES) + 1})` }} />
            {l.name}
            {!l.segment && <span className="faint">（不在圖範圍內）</span>}
          </li>
        ))}
        {g.region.length >= 3 && (
          <li>
            <span className="key-area" />
            可行區域
          </li>
        )}
        {g.isoLine && showIso && (
          <li>
            <span className="key-dash" />
            Z = Z*
          </li>
        )}
      </ul>

      <table className="data-table compact">
        <caption>可行頂點（線性鬆弛）</caption>
        <thead>
          <tr>
            <th>頂點</th>
            <th className="num">{varSymbol(0)}</th>
            <th className="num">{varSymbol(1)}</th>
            <th className="num">Z</th>
          </tr>
        </thead>
        <tbody>
          {g.vertices.length === 0 && (
            <tr>
              <td colSpan={4} className="faint">
                沒有可行頂點
              </td>
            </tr>
          )}
          {g.vertices.map((v, i) => (
            <tr key={i} className={isOptimal(v) ? 'is-best' : hover?.vertex === i ? 'is-hot' : ''}>
              <td>
                P{i + 1}
                {isOptimal(v) && <span className="tag">最佳</span>}
              </td>
              <td className="num">{fmt(v.x, 2)}</td>
              <td className="num">{fmt(v.y, 2)}</td>
              <td className="num">{fmt(v.z, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

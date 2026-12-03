import type { LpModel } from './model.ts';

export interface Point2 {
  x: number;
  y: number;
}

/** Sutherland–Hodgman step: keeps the part of a convex polygon where a·x + b·y ≤ c. */
export function clipPolygonByHalfPlane(polygon: Point2[], a: number, b: number, c: number): Point2[] {
  if (!polygon.length) return [];
  const inside = (p: Point2) => a * p.x + b * p.y <= c + 1e-9;
  const intersection = (s: Point2, e: Point2): Point2 => {
    const sv = a * s.x + b * s.y - c;
    const ev = a * e.x + b * e.y - c;
    const t = sv / (sv - ev);
    return { x: s.x + t * (e.x - s.x), y: s.y + t * (e.y - s.y) };
  };
  const out: Point2[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const cur = polygon[i];
    const prev = polygon[(i + polygon.length - 1) % polygon.length];
    if (inside(cur) !== inside(prev)) out.push(intersection(prev, cur));
    if (inside(cur)) out.push(cur);
  }
  return out;
}

export interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** The part of the line a·x + b·y = c inside the box, or null when it misses the box. */
export function clipLineToBox(a: number, b: number, c: number, box: Bounds): [Point2, Point2] | null {
  const pts: Point2[] = [];
  const add = (p: Point2) => {
    const inBox = p.x >= box.minX - 1e-9 && p.x <= box.maxX + 1e-9 && p.y >= box.minY - 1e-9 && p.y <= box.maxY + 1e-9;
    if (inBox && !pts.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 1e-9)) pts.push(p);
  };
  if (Math.abs(b) > 1e-12) {
    add({ x: box.minX, y: (c - a * box.minX) / b });
    add({ x: box.maxX, y: (c - a * box.maxX) / b });
  }
  if (Math.abs(a) > 1e-12) {
    add({ x: (c - b * box.minY) / a, y: box.minY });
    add({ x: (c - b * box.maxY) / a, y: box.maxY });
  }
  if (pts.length < 2) return null;
  pts.sort((p, q) => p.x - q.x || p.y - q.y);
  return [pts[0], pts[pts.length - 1]];
}

/** Rounds up to 1, 1.5, 2, 3, 5, 8 or 10 × a power of ten. */
export function niceCeil(v: number): number {
  if (!(v > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  const step = [1, 1.5, 2, 3, 5, 8].find(s => n <= s) ?? 10;
  return step * p;
}

export interface Graph2D {
  bounds: Bounds;
  ticks: { x: number[]; y: number[] };
  /** Feasible region inside the bounds, as a convex polygon (empty when infeasible; 2 points when it is a segment). */
  region: Point2[];
  /** Each constraint's boundary line, clipped to the bounds; null when it lies outside them. */
  lines: Array<{ index: number; name: string; segment: [Point2, Point2] | null }>;
  /** Feasible corner points of the LP relaxation, with their objective value. */
  vertices: Array<Point2 & { z: number }>;
  /** Objective line through the optimum (Z = Z*), clipped to the bounds. */
  isoLine: [Point2, Point2] | null;
  optimum: (Point2 & { z: number }) | null;
}

const TICKS = 5;

/**
 * Everything needed to draw a two-variable model with the graphical method. Variables that are not 'free' are
 * non-negative, so their axis starts at 0.
 */
export function buildGraph2D(model: LpModel, optimum?: { x: number[]; z: number } | null): Graph2D {
  if (model.numVars !== 2) throw new Error('buildGraph2D needs a model with exactly two variables');
  const [c1, c2] = model.objCoeffs;
  const free = [model.varTypes[0] === 'free', model.varTypes[1] === 'free'];

  const corners = cornerPoints(model, free);

  // Axis extents: frame the feasible corners (and the optimum) with some room; with no corners, frame every intercept.
  let ex = 0;
  let ey = 0;
  if (corners.length) {
    for (const p of corners) {
      ex = Math.max(ex, Math.abs(p.x) * 1.35);
      ey = Math.max(ey, Math.abs(p.y) * 1.35);
    }
  } else {
    for (const c of model.constraints) {
      const [a, b] = c.coeffs;
      if (Math.abs(a) > 1e-9) ex = Math.max(ex, Math.abs(c.rhs / a) * 1.25);
      if (Math.abs(b) > 1e-9) ey = Math.max(ey, Math.abs(c.rhs / b) * 1.25);
    }
  }
  if (optimum) {
    ex = Math.max(ex, Math.abs(optimum.x[0]) * 1.35);
    ey = Math.max(ey, Math.abs(optimum.x[1]) * 1.35);
  }
  ex = Math.max(ex, 1);
  ey = Math.max(ey, 1);
  const maxX = niceCeil(ex);
  const maxY = niceCeil(ey);
  const bounds: Bounds = { minX: free[0] ? -maxX : 0, maxX, minY: free[1] ? -maxY : 0, maxY };
  const ticksFor = (lo: number, hi: number) => {
    const step = (hi - (lo < 0 ? 0 : lo)) / TICKS;
    const out: number[] = [];
    for (let v = lo < 0 ? -hi : lo; v <= hi + step / 2; v += step) out.push(Math.abs(v) < 1e-9 ? 0 : v);
    return out;
  };

  // Feasible region: start from the bounds box and clip by each constraint.
  let region: Point2[] = [
    { x: bounds.minX, y: bounds.minY },
    { x: bounds.maxX, y: bounds.minY },
    { x: bounds.maxX, y: bounds.maxY },
    { x: bounds.minX, y: bounds.maxY },
  ];
  for (const c of model.constraints) {
    const [a, b] = c.coeffs;
    if (c.op !== '>=') region = clipPolygonByHalfPlane(region, a, b, c.rhs);
    if (c.op !== '<=') region = clipPolygonByHalfPlane(region, -a, -b, -c.rhs);
  }
  region = dedupe(region);

  const lines = model.constraints.map((c, index) => ({
    index,
    name: c.name || `限制式 ${index + 1}`,
    segment: clipLineToBox(c.coeffs[0], c.coeffs[1], c.rhs, bounds),
  }));

  const vertices = corners;

  const opt = optimum ? { x: optimum.x[0], y: optimum.x[1], z: optimum.z } : null;
  const isoLine = opt && (Math.abs(c1) > 1e-12 || Math.abs(c2) > 1e-12) ? clipLineToBox(c1, c2, opt.z, bounds) : null;

  return {
    bounds,
    ticks: { x: ticksFor(bounds.minX, maxX), y: ticksFor(bounds.minY, maxY) },
    region,
    lines,
    vertices,
    isoLine,
    optimum: opt,
  };
}

/** Feasible corner points: pairwise intersections of constraint lines and sign axes that satisfy every constraint. */
function cornerPoints(model: LpModel, free: boolean[]): Graph2D['vertices'] {
  const [c1, c2] = model.objCoeffs;
  const all: Array<[number, number, number]> = model.constraints.map(c => [c.coeffs[0], c.coeffs[1], c.rhs]);
  if (!free[0]) all.push([1, 0, 0]);
  if (!free[1]) all.push([0, 1, 0]);
  const vertices: Graph2D['vertices'] = [];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const [a1, b1, r1] = all[i];
      const [a2, b2, r2] = all[j];
      const det = a1 * b2 - a2 * b1;
      if (Math.abs(det) < 1e-9) continue;
      const x = clean((r1 * b2 - r2 * b1) / det);
      const y = clean((a1 * r2 - a2 * r1) / det);
      if ((!free[0] && x < -1e-7) || (!free[1] && y < -1e-7)) continue;
      const ok = model.constraints.every(c => {
        const v = c.coeffs[0] * x + c.coeffs[1] * y;
        return c.op === '<=' ? v <= c.rhs + 1e-6 : c.op === '>=' ? v >= c.rhs - 1e-6 : Math.abs(v - c.rhs) <= 1e-6;
      });
      if (ok && !vertices.some(p => Math.hypot(p.x - x, p.y - y) < 1e-6)) vertices.push({ x, y, z: c1 * x + c2 * y });
    }
  }
  vertices.sort((p, q) => p.x - q.x || p.y - q.y);
  return vertices;
}

const clean = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);

function dedupe(poly: Point2[]): Point2[] {
  const out: Point2[] = [];
  for (const p of poly) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 1e-9) out.push(p);
  }
  if (out.length > 1 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) <= 1e-9) out.pop();
  return out;
}

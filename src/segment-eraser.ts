import type { Board, Ink, Point } from './model.ts';
import { uid } from './model.ts';
import { pressureProfile } from './ink-pressure.ts';
import type { InkSample } from './ink-pressure.ts';

const epsilon = 1e-9;
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const clamp = (t: number) => Math.max(0, Math.min(1, t));
function roots(a: number, b: number, c: number): number[] {
  if (Math.abs(a) < 1e-12) return Math.abs(b) < 1e-12 ? [] : [-c / b];
  const d = b * b - 4 * a * c;
  if (d < 0) return [];
  const q = -.5 * (b + (b >= 0 ? 1 : -1) * Math.sqrt(d));
  return q ? [q / a, c / q] : [-b / (2 * a)];
}
function sample(a: InkSample, b: InkSample, t: number): InkSample {
  if (t === 0) return a;
  if (t === 1) return b;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t,
    ...((a.pressure !== undefined || b.pressure !== undefined) && { pressure: (a.pressure ?? .5) + ((b.pressure ?? .5) - (a.pressure ?? .5)) * t }) };
}

// Intersect a linearly varying ink radius with the whole swept eraser capsule.
// Circle and strip roots split [0,1] into intervals with constant inside/outside state.
export function cutIntervals(p: Point, q: Point, a: Point, b: Point, r0: number, r1 = r0): [number, number][] {
  const v = minus(q, p), axis = minus(b, a), length2 = dot(axis, axis), dr = r1 - r0;
  const candidates = [0, 1];
  for (const end of [a, b]) {
    const w = minus(p, end);
    candidates.push(...roots(dot(v, v) - dr * dr, 2 * (dot(w, v) - r0 * dr), dot(w, w) - r0 * r0));
  }
  if (length2 > epsilon) {
    const w = minus(p, a), cross = w.x * axis.y - w.y * axis.x, dv = v.x * axis.y - v.y * axis.x;
    candidates.push(...roots(dv * dv / length2 - dr * dr, 2 * (cross * dv / length2 - r0 * dr), cross * cross / length2 - r0 * r0));
    const projectionSpeed = dot(v, axis);
    if (projectionSpeed) candidates.push(-dot(w, axis) / projectionSpeed, (length2 - dot(w, axis)) / projectionSpeed);
  }
  const sorted = [...new Set(candidates.filter(t => t >= 0 && t <= 1))].sort((x, y) => x - y);
  const intervals: [number, number][] = [];
  for (let i = 1; i < sorted.length; i++) {
    const lo = sorted[i - 1], hi = sorted[i], t = (lo + hi) / 2;
    if (hi - lo < epsilon) continue;
    const at = { x: p.x + v.x * t, y: p.y + v.y * t };
    const along = length2 ? clamp(dot(minus(at, a), axis) / length2) : 0;
    const distance = Math.hypot(at.x - a.x - axis.x * along, at.y - a.y - axis.y * along);
    if (distance < r0 + dr * t - epsilon) {
      if (intervals.length && Math.abs(intervals.at(-1)![1] - lo) < epsilon) intervals.at(-1)![1] = hi;
      else intervals.push([lo, hi]);
    }
  }
  return intervals;
}

export function eraseStroke(ink: Ink, from: Point, to: Point, radius: number, makeId = uid): Ink[] {
  if (!(radius > 0) || !Number.isFinite(radius)) return [ink];
  const a = { x: from.x - ink.x, y: from.y - ink.y }, b = { x: to.x - ink.x, y: to.y - ink.y };
  const padding = radius + ink.width * .825;
  const left = Math.min(a.x, b.x) - padding, right = Math.max(a.x, b.x) + padding;
  const top = Math.min(a.y, b.y) - padding, bottom = Math.max(a.y, b.y) + padding;
  if (ink.points.every(p => p.x < left) || ink.points.every(p => p.x > right) ||
      ink.points.every(p => p.y < top) || ink.points.every(p => p.y > bottom)) return [ink];
  const profile = pressureProfile(ink.points, ink.width);
  const r = (i: number) => radius + (profile?.[i].radius ?? ink.width / 2);
  if (ink.points.length === 1) {
    return cutIntervals(ink.points[0], ink.points[0], a, b, r(0)).length ? [] : [ink];
  }
  const fragments: InkSample[][] = [];
  let current: InkSample[] = [], changed = false;
  const flush = () => { if (current.length) fragments.push(current); current = []; };
  for (let i = 1; i < ink.points.length; i++) {
    const p = ink.points[i - 1], q = ink.points[i], cut = cutIntervals(p, q, a, b, r(i - 1), r(i));
    if (!cut.length) { if (!current.length) current.push(p); current.push(q); continue; }
    changed = true;
    let cursor = 0;
    for (const [lo, hi] of cut) {
      if (lo > cursor + epsilon) {
        if (!current.length) current.push(sample(p, q, cursor));
        current.push(sample(p, q, lo));
      }
      flush(); cursor = hi;
    }
    if (cursor < 1 - epsilon) current = [sample(p, q, cursor), q];
  }
  flush();
  if (!changed) return [ink];
  return fragments.map((points, i) => {
    const first = points[0] === ink.points[0], last = points.at(-1) === ink.points.at(-1);
    const headAtStart = ink.tip === 'both' && first;
    const headAtEnd = (ink.tip === 'arrow' || ink.tip === 'both') && last;
    // A cut is not a new arrow endpoint. Reverse a start-only head to use the
    // existing terminal-arrow renderer without inventing a new file property.
    const result = { ...ink, id: i ? makeId() : ink.id, points: headAtStart && !headAtEnd ? [...points].reverse() : points };
    if (ink.tip === 'arrow' || ink.tip === 'both') result.tip = headAtStart && headAtEnd ? 'both' : headAtStart || headAtEnd ? 'arrow' : 'none';
    return result;
  });
}

export function eraseSegments(board: Board, from: Point, to: Point, radius: number, makeId = uid): Board {
  const lockedGroups = new Set(board.items.filter(i => i.kind !== 'edge' && i.locked && i.group).map(i => i.group));
  let changed = false;
  const items = board.items.flatMap(item => {
    if (item.kind === 'edge' || item.locked || (item.group && lockedGroups.has(item.group))) return [item];
    if (item.kind === 'ink') {
      const fragments = eraseStroke(item, from, to, radius, makeId);
      if (fragments.length !== 1 || fragments[0] !== item) changed = true;
      return fragments;
    }
    if (item.kind === 'note') {
      const ink = item.ink.flatMap(stroke => eraseStroke(stroke,
        { x: from.x - item.x, y: from.y - item.y }, { x: to.x - item.x, y: to.y - item.y }, radius, makeId));
      if (ink.length === item.ink.length && ink.every((stroke, i) => stroke === item.ink[i])) return [item];
      changed = true;
      return [{ ...item, ink }];
    }
    return [item];
  });
  return changed ? { ...board, items } : board;
}

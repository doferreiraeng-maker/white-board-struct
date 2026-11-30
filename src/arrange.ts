import { bounds, contentBounds } from './model.ts';
import type { Board, Bounds, Point } from './model.ts';
import { moveItems, withGroups } from './groups.ts';
import { appearance } from './background.ts';

export const gridStep = 24;
export type ArrangeAction = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom' | 'spaceX' | 'spaceY';
export const arrangeLabels: Record<ArrangeAction, string> = {
  left: 'Alinhar à esquerda', centerX: 'Centralizar horizontalmente', right: 'Alinhar à direita',
  top: 'Alinhar ao topo', centerY: 'Centralizar verticalmente', bottom: 'Alinhar à base',
  spaceX: 'Distribuir vãos horizontais', spaceY: 'Distribuir vãos verticais',
};
type Unit = { ids: string[]; box: Bounds; locked: boolean };
export function arrangementUnits(board: Board, selected: Iterable<string>): Unit[] {
  const ids = new Set(withGroups(board, selected)), units = new Map<string, Unit>();
  for (const item of board.items) {
    if (!ids.has(item.id) || item.kind === 'edge') continue;
    const box = bounds(item);
    if (!box) continue;
    const key = item.group ? `group:${item.group}` : `item:${item.id}`;
    const unit = units.get(key);
    if (!unit) units.set(key, { ids: [item.id], box, locked: !!item.locked });
    else {
      const x = Math.min(unit.box.x, box.x), y = Math.min(unit.box.y, box.y);
      unit.box = { x, y, w: Math.max(unit.box.x + unit.box.w, box.x + box.w) - x,
        h: Math.max(unit.box.y + unit.box.h, box.y + box.h) - y };
      unit.ids.push(item.id); unit.locked ||= !!item.locked;
    }
  }
  return [...units.values()];
}

// Locked units are excluded from both the targets and the movable set. A partly
// locked group stays whole. Edges keep their IDs and derive geometry from endpoints.
export function arrange(board: Board, ids: Iterable<string>, action: ArrangeAction): Board {
  const units = arrangementUnits(board, ids).filter(u => !u.locked);
  const horizontal = ['left', 'centerX', 'right', 'spaceX'].includes(action);
  const axis = horizontal ? 'x' : 'y', size = horizontal ? 'w' : 'h';
  const distribute = action === 'spaceX' || action === 'spaceY';
  if (units.length < (distribute ? 3 : 2)) return board;
  let next = board;
  const move = (unit: Unit, delta: number) => {
    next = moveItems(next, unit.ids, horizontal ? delta : 0, horizontal ? 0 : delta);
  };
  if (distribute) {
    units.sort((a, b) => a.box[axis] - b.box[axis]);
    const first = units[0].box, last = units.at(-1)!.box;
    const gap = (last[axis] + last[size] - first[axis] - units.reduce((s, u) => s + u.box[size], 0)) / (units.length - 1);
    let cursor = first[axis] + first[size] + gap;
    for (const unit of units.slice(1, -1)) { move(unit, cursor - unit.box[axis]); cursor += unit.box[size] + gap; }
  } else {
    const start = Math.min(...units.map(u => u.box[axis]));
    const end = Math.max(...units.map(u => u.box[axis] + u.box[size]));
    const ratio = action === 'centerX' || action === 'centerY' ? 0.5 : action === 'right' || action === 'bottom' ? 1 : 0;
    const target = start + (end - start) * ratio;
    for (const unit of units) move(unit, target - unit.box[axis] - unit.box[size] * ratio);
  }
  return next;
}

export type Guide = { axis: 'x' | 'y'; position: number; source: 'object' | 'grid' };
export function snapMove(board: Board, ids: Iterable<string>, delta: Point, zoom: number, step = appearance(board).step) {
  const chosen = new Set(withGroups(board, ids));
  const moving = arrangementUnits(board, chosen).filter(u => !u.locked).flatMap(u => u.ids);
  const box = contentBounds(board.items.filter(i => moving.includes(i.id)));
  const guides: Guide[] = [];
  const result = { ...delta };
  if (!box || !(zoom > 0) || !Number.isFinite(zoom)) return { ...result, guides };
  const other = arrangementUnits(board, board.items.filter(i => !chosen.has(i.id)).map(i => i.id));
  for (const axis of ['x', 'y'] as const) {
    const size = axis === 'x' ? 'w' : 'h';
    const anchors = [box[axis], box[axis] + box[size] / 2, box[axis] + box[size]];
    let best: { distance: number; correction: number; guide: Guide } | undefined;
    const consider = (anchor: number, position: number, source: Guide['source']) => {
      const correction = position - anchor - delta[axis], distance = Math.abs(correction);
      if (distance <= 6 / zoom && (!best || distance < best.distance))
        best = { distance, correction, guide: { axis, position, source } };
    };
    for (const unit of other) for (const target of [unit.box[axis], unit.box[axis] + unit.box[size] / 2, unit.box[axis] + unit.box[size]])
      for (const anchor of anchors) consider(anchor, target, 'object');
    if (step > 0 && Number.isFinite(step)) {
      // Grid snaps the leading edge to document coordinates, independent of camera.
      consider(anchors[0], Math.round((anchors[0] + delta[axis]) / step) * step, 'grid');
    }
    if (best) { result[axis] += best.correction; guides.push(best.guide); }
  }
  return { ...result, guides };
}

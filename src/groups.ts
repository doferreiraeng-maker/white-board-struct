import { uid } from './model.ts';
import type { Board, Item } from './model.ts';

type Member = Exclude<Item, { kind: 'edge' }>;
const member = (item: Item): item is Member => item.kind !== 'edge';
function without<T extends Member>(item: T, field: 'group' | 'locked'): T {
  const copy = { ...item };
  delete copy[field];
  return copy;
}

// Selecting any member selects the whole group. The result follows the stacking order.
export function withGroups(board: Pick<Board, 'items'>, ids: Iterable<string>): string[] {
  const chosen = new Set(ids);
  const groups = new Set<string>();
  for (const item of board.items) if (chosen.has(item.id) && member(item) && item.group) groups.add(item.group);
  return board.items
    .filter((item) => chosen.has(item.id) || (member(item) && !!item.group && groups.has(item.group)))
    .map((item) => item.id);
}

// A connector is protected when both of its shapes are locked.
export function protectedIds(items: Item[]): Set<string> {
  const locked = new Set(items.filter((item) => member(item) && item.locked).map((item) => item.id));
  for (const item of items)
    if (item.kind === 'edge' && locked.has(item.from) && locked.has(item.to)) locked.add(item.id);
  return locked;
}

export function groupOf(board: Pick<Board, 'items'>, ids: Iterable<string>): string | undefined {
  const chosen = new Set(ids);
  const members = board.items.filter((item) => chosen.has(item.id) && member(item));
  const group = members[0]?.group;
  if (!group || members.some((item) => item.group !== group)) return;
  const size = board.items.filter((item) => member(item) && item.group === group).length;
  return size === members.length ? group : undefined;
}

// Groups have a single level. Grouping a selection that contains a group merges its members
// into the new group. Locked objects must be unlocked first. IDs and stacking order are kept.
export function groupItems(board: Board, ids: Iterable<string>): Board {
  const chosen = new Set(withGroups(board, ids));
  const members = board.items.filter((item) => chosen.has(item.id) && member(item));
  if (members.length < 2 || members.some((item) => item.locked) || groupOf(board, chosen)) return board;
  const group = uid();
  return {
    ...board,
    items: board.items.map((item) => (chosen.has(item.id) && member(item) ? { ...item, group } : item)),
  };
}

export function ungroupItems(board: Board, ids: Iterable<string>): Board {
  const chosen = new Set(withGroups(board, ids));
  const grouped = board.items.filter((item) => chosen.has(item.id) && member(item) && item.group);
  if (!grouped.length || grouped.some((item) => item.locked)) return board;
  return {
    ...board,
    items: board.items.map((item) =>
      chosen.has(item.id) && member(item) && item.group ? without(item, 'group') : item,
    ),
  };
}

export function setLocked(board: Board, ids: Iterable<string>, locked: boolean): Board {
  const chosen = new Set(withGroups(board, ids));
  let changed = false;
  const items = board.items.map((item) => {
    if (!chosen.has(item.id) || !member(item) || !!item.locked === locked) return item;
    changed = true;
    return locked ? { ...item, locked: true } : without(item, 'locked');
  });
  return changed ? { ...board, items } : board;
}

// Locked members stay in place. Connectors follow their shapes.
export function moveItems(board: Board, ids: Iterable<string>, dx: number, dy: number): Board {
  const chosen = new Set(ids);
  if (!dx && !dy) return board;
  let changed = false;
  const items = board.items.map((item) => {
    if (!chosen.has(item.id) || !member(item) || item.locked) return item;
    changed = true;
    return { ...item, x: item.x + dx, y: item.y + dy };
  });
  return changed ? { ...board, items } : board;
}

export function unlockedIds(board: Pick<Board, 'items'>, ids: Iterable<string>): Set<string> {
  const locked = protectedIds(board.items);
  return new Set([...ids].filter((id) => !locked.has(id)));
}

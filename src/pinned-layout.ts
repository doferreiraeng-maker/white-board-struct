import type { MapLayout, MindMapNode, Point } from './model.ts';

function connector(parent: MindMapNode, child: MindMapNode) {
  const x = parent.x + parent.w / 2, y = parent.y + parent.h / 2;
  const cx = child.x + child.w / 2, cy = child.y + child.h / 2;
  if (Math.abs(cx - x) >= Math.abs(cy - y)) {
    const sign = cx >= x ? 1 : -1, a = x + sign * parent.w / 2, b = cx - sign * child.w / 2;
    const mid = (a + b) / 2;
    return `M${a} ${y}C${mid} ${y} ${mid} ${cy} ${b} ${cy}`;
  }
  const sign = cy >= y ? 1 : -1, a = y + sign * parent.h / 2, b = cy - sign * child.h / 2;
  const mid = (a + b) / 2;
  return `M${x} ${a}C${x} ${mid} ${cx} ${mid} ${cx} ${b}`;
}

// A pin anchors the topic center in map coordinates. Unpinned children follow
// their parent, while a nested pin has its own anchor.
export function applyPins(auto: MapLayout): MapLayout {
  if (!auto.nodes.some(n => n.topic.parentId && n.topic.pin)) return auto;
  const shifts = new Map<string, Point>();
  const zero = { x: 0, y: 0 };
  const nodes = auto.nodes.map(n => {
    const { id, parentId, pin } = n.topic;
    const offset = parentId && pin
      ? { x: pin.x - (n.x + n.w / 2), y: pin.y - (n.y + n.h / 2) }
      : shifts.get(parentId ?? '') ?? zero;
    shifts.set(id, offset);
    return { ...n, x: n.x + offset.x, y: n.y + offset.y };
  });
  const byId = new Map(nodes.map(n => [n.topic.id, n]));
  const links = auto.links.map(link => {
    const child = byId.get(link.id)!, parent = byId.get(child.topic.parentId!)!;
    const a = shifts.get(parent.topic.id)!, b = shifts.get(link.id)!;
    if (a.x !== b.x || a.y !== b.y) return { id: link.id, path: connector(parent, child) };
    return a.x || a.y ? { ...link, offset: a } : link;
  });
  const x = Math.min(...nodes.map(n => n.x)), y = Math.min(...nodes.map(n => n.y));
  return { nodes, links, box: { x, y, w: Math.max(...nodes.map(n => n.x + n.w)) - x,
    h: Math.max(...nodes.map(n => n.y + n.h)) - y } };
}

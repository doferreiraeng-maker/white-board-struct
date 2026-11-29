import { MAX_MIND_MAP_TOPICS, effectiveLayout, mindMapChildren, revealTopic, uid, withBranchSides } from './model.ts';
import type { MindMap, MindMapTopic } from './model.ts';

export type Placement = 'child' | 'above' | 'below';
export type BranchCommand = 'up' | 'down' | 'promote' | 'demote';

export function descendants(map: MindMap, id: string) {
  const children = mindMapChildren(map);
  const ids = new Set([id]);
  for (const parent of ids) for (const topic of children.get(parent) ?? []) ids.add(topic.id);
  return ids;
}

export function moveBranch(map: MindMap, id: string, targetId: string, placement: Placement): MindMap {
  const source = map.topics.find(t => t.id === id);
  const target = map.topics.find(t => t.id === targetId);
  if (!source || !target || id === map.rootId || descendants(map, id).has(targetId)) return map;
  const parentId = placement === 'child' ? target.id : target.parentId;
  if (!parentId) return map;
  const topics = map.topics.filter(t => t !== source);
  const index = placement === 'child' ? topics.length : topics.indexOf(target) + Number(placement === 'below');
  const side = parentId === map.rootId ? target.side ?? source.side : undefined;
  const moved: MindMapTopic = { id, label: source.label, parentId, ...(source.layoutMode && { layoutMode: source.layoutMode }), ...(source.collapsed && { collapsed: true }) };
  if (side) moved.side = side;
  topics.splice(index, 0, moved);
  return revealTopic(withBranchSides({ ...map, topics }), id);
}

export function commandTarget(map: MindMap, id: string, command: BranchCommand) {
  const topic = map.topics.find(t => t.id === id);
  if (!topic?.parentId) return;
  if (command === 'promote') return topic.parentId === map.rootId ? undefined :
    { id: topic.parentId, placement: 'below' as const };
  const siblings = map.topics.filter(t => t.parentId === topic.parentId && ((map.layoutMode ?? 'radial') !== 'radial' || t.side === topic.side));
  const index = siblings.indexOf(topic);
  const target = siblings[index + (command === 'down' ? 1 : -1)];
  if (target) return { id: target.id, placement: (command === 'demote' ? 'child' : command === 'up' ? 'above' : 'below') as Placement };
}

// A subtree uses the ordinary portable map format. Only its root loses its external parent.
export function branchMaps(map: MindMap, selected: ReadonlySet<string>): MindMap[] {
  const parents = new Map(map.topics.map(t => [t.id, t.parentId]));
  return map.topics.filter(t => {
    if (!selected.has(t.id)) return false;
    for (let parent = t.parentId; parent; parent = parents.get(parent) ?? null)
      if (selected.has(parent)) return false;
    return true;
  }).map(root => {
    const ids = descendants(map, root.id);
    return withBranchSides({ ...map, id: uid(), layoutMode: effectiveLayout(map, root.id), rootId: root.id, topics: map.topics.filter(t => ids.has(t.id))
      .map(t => t === root ? { id: t.id, label: t.label, parentId: null, ...(t.collapsed && { collapsed: true }) } : t) });
  });
}

export function graftBranch(map: MindMap, parentId: string, branch: MindMap) {
  if (!map.topics.some(t => t.id === parentId) || map.topics.length + branch.topics.length > MAX_MIND_MAP_TOPICS)
    throw new Error('O destino é inválido ou o mapa excederia o limite de tópicos.');
  const ids = new Map(branch.topics.map(t => [t.id, uid()]));
  const topics = branch.topics.map(t => ({
    id: ids.get(t.id)!, label: t.label,
    ...(t.layoutMode && { layoutMode: t.layoutMode }),
    ...(t.id === branch.rootId && branch.layoutMode && branch.layoutMode !== 'radial' && { layoutMode: branch.layoutMode }), ...(t.collapsed && { collapsed: true }), parentId: t.parentId === null ? parentId : ids.get(t.parentId)!,
  }));
  return { map: revealTopic(withBranchSides({ ...map, topics: [...map.topics, ...topics] }), ids.get(branch.rootId)!), id: ids.get(branch.rootId)! };
}

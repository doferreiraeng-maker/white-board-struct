import { topicCenter, translatePin } from './map-branches.ts';
import { effectiveLayout, mindMapChildren, withBranchSides } from './model.ts';
import type { MindMap, MindMapTopic } from './model.ts';

export function topicPath(map: MindMap, id: string) {
  const byId = new Map(map.topics.map(t => [t.id, t]));
  const path: MindMapTopic[] = [];
  for (let topic = byId.get(id); topic; topic = topic.parentId ? byId.get(topic.parentId) : undefined)
    path.push(topic);
  return path.reverse();
}

export function visibleAncestor(map: MindMap, id: string) {
  const path = topicPath(map, id);
  return (path.find(t => t.collapsed) ?? path.at(-1))?.id ?? map.rootId;
}

export function mapLevels(map: MindMap) {
  const children = mindMapChildren(map);
  const depth = new Map([[map.rootId, 1]]);
  for (const [id, level] of depth)
    for (const child of children.get(id) ?? []) depth.set(child.id, level + 1);
  return depth;
}

export function setMapDepth(map: MindMap, level: number) {
  const depth = mapLevels(map), parents = mindMapChildren(map);
  return { ...map, topics: map.topics.map(t => ({
    ...t, collapsed: parents.has(t.id) && depth.get(t.id)! >= level || undefined,
  })) };
}

// Only this projection is rendered. Archives, clipboard and history use the full map.
export function projectMap(map: MindMap, focus?: string, match?: string): MindMap {
  if ((!focus && !match) || (focus && !map.topics.some(t => t.id === focus))) return map;
  const rootId = focus ?? map.rootId;
  const expand = new Set(topicPath(map, match ?? '').slice(0, -1).map(t => t.id));

  const children = mindMapChildren(map);
  const keep = new Set([rootId]);
  for (const id of keep) for (const child of children.get(id) ?? []) keep.add(child.id);
  const origin = focus ? topicCenter(map, focus) : { x: 0, y: 0 };
  return withBranchSides({ ...map, rootId, layoutMode: effectiveLayout(map, rootId), topics: map.topics.filter(t => keep.has(t.id)).map(t => ({
    ...translatePin(t, -origin.x, -origin.y), ...(t.id === rootId && { pin: undefined }), parentId: t.id === rootId ? null : t.parentId,
    collapsed: expand.has(t.id) ? undefined : t.collapsed,
  })) });
}

export function findMapTopics(maps: MindMap[], query: string) {
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
  const term = fold(query.trim());
  if (!term) return [];
  return maps.flatMap(map => map.topics.filter(t => fold(t.label).includes(term)).map(topic => ({
    mapId: map.id, topicId: topic.id, path: topicPath(map, topic.id).map(t => t.label).join(' › '),
  })));
}

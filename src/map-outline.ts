import {
  appendMindMapTopic, MAX_MIND_MAP_LABEL, MAX_MIND_MAP_TOPICS, mindMapChildren, uid,
} from './model.ts';
import type { MindMap, MindMapTopic } from './model.ts';

export type OutlineRow = { label: string; depth: number; parent: number | null };
export type OutlineResult = {
  rows: OutlineRow[];
  issues: { line: number; message: string }[];
  overLimit: boolean;
};

function sourceLines(text: string) {
  const lines: { label: string; indent: string; number: number }[] = [];
  for (const [index, raw] of text.split(/\r\n?|\n/).entries()) {
    const label = raw.trim();
    if (!label) continue;
    lines.push({ label, indent: raw.match(/^[ \t]*/)![0], number: index + 1 });
    if (lines.length > MAX_MIND_MAP_TOPICS) break;
  }
  return lines;
}

export function inferIndentWidth(text: string): number {
  const spaces = sourceLines(text).map(line => line.indent.replace(/\t/g, '').length);
  const shared = Math.min(...spaces);
  const offsets = spaces.map(n => n - shared).filter(n => n > 0);
  if (offsets.every(n => n % 4 === 0)) return 4;
  if (offsets.every(n => n % 2 === 0)) return 2;
  if (offsets.every(n => n % 3 === 0)) return 3;
  return 4;
}

export function parseOutline(text: string, indentWidth: number): OutlineResult {
  const lines = sourceLines(text);
  const overLimit = lines.length > MAX_MIND_MAP_TOPICS;
  if (overLimit) lines.pop();
  const rows: OutlineRow[] = [], issues: OutlineResult['issues'] = [];
  const ancestors: number[] = [];
  // A tab counts as one level. Remove the indentation shared by the entire excerpt.
  const widths = lines.map(line => Array.from(line.indent).reduce((n, c) => n + (c === '\t' ? indentWidth : 1), 0));
  const base = Math.min(...widths);
  for (const [index, line] of lines.entries()) {
    const units = (widths[index] - base) / indentWidth;
    if (!Number.isInteger(units)) issues.push({ line: line.number, message: 'o recuo ocupa uma fração de nível.' });
    else if (units > ancestors.length) issues.push({ line: line.number, message: 'o recuo pula um nível ou falta o tópico pai.' });
    if (line.label.length > MAX_MIND_MAP_LABEL)
      issues.push({ line: line.number, message: `o título excede ${MAX_MIND_MAP_LABEL} caracteres.` });
    const depth = Math.min(Math.floor(units), ancestors.length);
    rows.push({ label: line.label, depth, parent: ancestors[depth - 1] ?? null });
    ancestors[depth] = index;
    ancestors.length = depth + 1;
  }
  return { rows, issues, overLimit };
}

export function insertOutline(map: MindMap, parentId: string, rows: OutlineRow[]) {
  if (map.locked) throw new Error('Desbloqueie o mapa para importar o roteiro.');
  if (map.topics.length + rows.length > MAX_MIND_MAP_TOPICS)
    throw new Error('O roteiro excede o limite de tópicos do mapa.');
  const ids: string[] = [];
  let next = map;
  for (const row of rows) {
    const id = uid();
    const added = appendMindMapTopic(next, { id, label: row.label, parentId: row.parent === null ? parentId : ids[row.parent] });
    if (added === next) throw new Error('Confira os títulos e a hierarquia do roteiro.');
    ids.push(id);
    next = added;
  }
  return { map: next, firstId: ids[0] ?? parentId };
}

export type TopicOutlineRow = {
  topic: MindMapTopic; level: number; position: number; siblings: number; firstChild?: string;
};

export function visibleOutline(map: MindMap): TopicOutlineRow[] {
  const children = mindMapChildren(map);
  const rows: TopicOutlineRow[] = [];
  function visit(topic: MindMapTopic, level: number, position: number, siblings: number) {
    const branches = children.get(topic.id) ?? [];
    rows.push({ topic, level, position, siblings, firstChild: branches[0]?.id });
    if (!topic.collapsed) branches.forEach((child, index) => visit(child, level + 1, index + 1, branches.length));
  }
  const root = map.topics.find(t => t.id === map.rootId);
  if (root) visit(root, 1, 1, 1);
  return rows;
}

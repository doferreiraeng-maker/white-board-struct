import assert from 'node:assert/strict';
import test from 'node:test';
import { appendMindMapTopic, blank, createMindMap, initialCamera, layoutMindMap } from '../src/model.ts';
import { commandTarget } from '../src/map-branches.ts';
import { createHistory, hasUnsavedContent, record, step } from '../src/history.ts';
import { pack, unpack } from '../src/archive.ts';
import { projectMap } from '../src/map-visibility.ts';

function course() {
  let map = createMindMap({ x: 140, y: -220 }, 'Curso');
  for (const [id, parent, label] of [
    ['a', map.rootId, 'Solos'], ['b', map.rootId, 'Estruturas'], ['c', map.rootId, 'Custos'],
    ['a1', 'a', 'Classificação dos solos\npor granulometria e plasticidade'],
    ['a2', 'a', 'Ensaios'], ['a3', 'a2', 'Limite de liquidez'],
    ['b1', 'b', 'Concreto'], ['b2', 'b', 'Aço'], ['b3', 'b2', 'Perfis'],
  ]) map = appendMindMapTopic(map, { id, parentId: parent, label });
  return map;
}
test('caixas e subárvores preservam ordem e cabem em cada disposição, inclusive nas duas combinações', () => {
  const map = course();
  for (const mode of ['radial', 'org', 'list']) {
    for (const local of [undefined, 'org', 'list']) {
      const mixed = { ...map, layoutMode: mode, topics: map.topics.map(t => t.id === 'a' ? { ...t, layoutMode: local } : t) };
      const layout = layoutMindMap(mixed);
      const byId = new Map(layout.nodes.map(n => [n.topic.id, n]));
      assert.equal(layout.nodes.length, map.topics.length);
      assert.equal(layout.links.length, layout.nodes.length - 1);
      for (const [i, n] of layout.nodes.entries()) {
        assert.ok(n.x >= layout.box.x && n.y >= layout.box.y);
        assert.ok(n.x + n.w <= layout.box.x + layout.box.w && n.y + n.h <= layout.box.y + layout.box.h);
        for (const o of layout.nodes.slice(i + 1))
          assert.ok(n.x+n.w < o.x || o.x+o.w < n.x || n.y+n.h < o.y || o.y+o.h < n.y);
      }
      const a = byId.get('a'), b = byId.get('b'), a1 = byId.get('a1'), a2 = byId.get('a2');
      if (mode === 'org') assert.ok(a.x < b.x && a.y === b.y);
      if (mode === 'list') assert.ok(a.y < b.y && a.x === b.x);
      if (mode !== 'radial' && (local ?? mode) === 'list') assert.ok(a1.y < a2.y && a1.x === a2.x);
      if (mode !== 'radial' && (local ?? mode) === 'org') assert.ok(a1.x < a2.x && a1.y === a2.y);
      assert.deepEqual(layoutMindMap(structuredClone(mixed)), layout);
      assert.deepEqual(mixed.topics.map(t => [t.id, t.parentId]), map.topics.map(t => [t.id, t.parentId]));
    }
  }
});

test('modo global e exceção local participam do histórico, arquivo, navegação e foco', () => {
  const map = course(), original = { ...blank(), items: [map] };
  const org = { ...map, layoutMode: 'org' };
  assert.notDeepEqual(layoutMindMap(org), layoutMindMap(map));
  assert.equal(commandTarget(org, 'b', 'up').id, 'a');
  const mixed = { ...org, topics: org.topics.map(t => t.id === 'a' ? { ...t, layoutMode: 'list' } :
    t.id === 'b' ? { ...t, collapsed: true } : t) };
  const first = record(createHistory(original), { ...original, items: [org] });
  assert.ok(hasUnsavedContent(first));
  assert.equal(step(first, 'undo').present, original);
  const board = { ...original, items: [mixed] };
  assert.equal(step(record(first, board), 'undo').present.items[0], org);
  assert.equal(projectMap(mixed, 'a2').layoutMode, 'list');
  const reopened = unpack(pack(board, initialCamera)).board;
  assert.deepEqual(reopened, board);
  assert.deepEqual(layoutMindMap(reopened.items[0]), layoutMindMap(mixed));
  assert.ok(!layoutMindMap(mixed).nodes.some(n => n.topic.id === 'b1'));
});

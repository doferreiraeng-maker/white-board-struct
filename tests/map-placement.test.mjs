import assert from 'node:assert/strict';
import test from 'node:test';
import { appendMindMapTopic, blank, createMindMap, initialCamera, layoutMindMap } from '../src/model.ts';
import { createHistory, record, step } from '../src/history.ts';
import { topicCenter } from '../src/map-branches.ts';
import { positionBranch, detachBranch, attachMap } from '../src/map-placement.ts';
import { pack, unpack } from '../src/archive.ts';

function course() {
  let map = createMindMap({ x: -130, y: 260 }, 'Aula');
  for (const [id, parentId] of [['q', map.rootId], ['a', 'q'], ['b', 'q'], ['r', map.rootId], ['s', 'r']])
    map = appendMindMapTopic(map, { id, parentId, label: id });
  const drawing = { kind: 'shape', shape: 'process', label: 'Viga', color: '#394ad0', id: 'i', x: -42, y: 49, w: 90, h: 46 };
  return { ...blank(), items: [map, drawing] };
}

test('separar e reunir preserva IDs, ordem e âncoras internas nas novas coordenadas', () => {
  let board = course();
  board = positionBranch(board, board.items[0], 'a', { x: 100, y: -80 });
  const source = board.items[0], q = topicCenter(source, 'q');
  const detached = detachBranch(board, source, 'q', 'livre', { x: 450, y: 300 });
  assert.equal(detached.items[1], board.items[1]);
  const floating = detached.items[2];
  assert.equal(floating.rootId, 'q');
  assert.deepEqual(floating.topics.map(t => t.id), ['q','a','b']);
  assert.deepEqual(topicCenter(floating, 'a'), { x: 100-q.x, y: -80-q.y });
  const merged = attachMap(detached, floating, source.id, 'r', 's');
  assert.equal(merged.items.length, 2);
  assert.deepEqual(merged.items[0].topics.filter(t => t.parentId === 'r').map(t => t.id), ['q', 's']);
  assert.deepEqual(topicCenter(merged.items[0], 'a'), {
    x: floating.x + 100 - q.x - source.x, y: floating.y - 80 - q.y - source.y,
  });
  assert.equal(step(record(createHistory(detached), merged), 'undo').present, detached);
  assert.throws(() => attachMap(detached, floating, floating.id, 'a'));
  assert.throws(() => attachMap(detached, floating, source.id, 'r', 'q'));
  const collision = { ...floating, topics: [...floating.topics, { id: 'r', parentId: 'q', label: 'Outro' }] };
  assert.throws(() => attachMap(detached, collision, source.id, 'r'), /identificador/);
  assert.deepEqual(unpack(pack(merged, initialCamera)).board.items.map(i => i.id), [source.id, 'i']);
});

test('âncoras e ligações sobrevivem a novos irmãos, à reabertura e à troca de disposição', () => {
  const board = course(), pin = { x: -500, y: -23 };
  for (const layoutMode of ['radial','org','list']) {
    const map = { ...board.items[0], layoutMode };
    const fixed = positionBranch(board, map, 'q', pin);
    let changed = appendMindMapTopic(fixed.items[0], { id: 'x', parentId: 'r', label: 'Outra dúvida' });
    assert.deepEqual(topicCenter(changed, 'q'), pin);
    const layout = layoutMindMap(changed);
    assert.equal(layout.links.length, changed.topics.length - 1);
    assert.ok(layout.box.x < pin.x && layout.box.y < pin.y);
    const packed = { ...fixed, items: [changed, fixed.items[1]] };
    changed = unpack(pack(packed, initialCamera)).board.items[0];
    assert.deepEqual(topicCenter(changed, 'q'), pin);
    const auto = positionBranch(packed, changed, 'q');
    assert.notDeepEqual(topicCenter(auto.items[0], 'q'), pin);
    assert.equal(step(record(createHistory(packed), auto), 'undo').present, packed);
    assert.equal(auto.items[1], board.items[1]);
    assert.throws(() => positionBranch(board, map, 'q', { x: Infinity, y: 0 }));
  }
});

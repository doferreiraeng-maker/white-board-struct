import assert from 'node:assert/strict';
import test from 'node:test';
import { appendMindMapTopic, blank, createMindMap, initialCamera, layoutMindMap } from '../src/model.ts';
import { findMapTopics, projectMap, setMapDepth, visibleAncestor } from '../src/map-visibility.ts';
import { pack, unpack } from '../src/archive.ts';

test('dois níveis, busca temporária, foco e reabertura conservam a árvore de 500 tópicos', () => {
  let map = createMindMap({ x: 0, y: 0 }, 'Aula');
  for (const [id, parentId, label] of [['a', map.rootId, 'Solos'], ['b', map.rootId, 'Estruturas'],
    ['c', 'a', 'Ensaios'], ['d', 'c', 'Granulometria'], ['e', 'b', 'Aço']])
    map = appendMindMapTopic(map, { id, parentId, label });
  for (let i = 0; i < 494; i++) map = appendMindMapTopic(map, { id: 's' + i, parentId: 'e', label: 'Amostra' });
  const folded = setMapDepth(map, 2);
  const ids = m => layoutMindMap(m).nodes.map(n => n.topic.id);
  assert.deepEqual(ids(folded), [map.rootId, 'a', 'b']);
  assert.equal(visibleAncestor(folded, 'd'), 'a');
  assert.equal(findMapTopics([map], 'GRAŃULO')[0].path, 'Aula › Solos › Ensaios › Granulometria');
  assert.deepEqual(ids(projectMap(folded, undefined, 'd')), [map.rootId, 'a', 'c', 'd', 'b']);
  assert.deepEqual(ids(projectMap(map, 'c')), ['c', 'd']);
  const reopened = unpack(pack({ ...blank(), items: [folded] }, initialCamera)).board.items[0];
  assert.deepEqual(ids(reopened), ids(folded));
  assert.equal(reopened.topics.length, 500);
  assert.equal(ids(setMapDepth(reopened, Infinity)).length, 500);
});

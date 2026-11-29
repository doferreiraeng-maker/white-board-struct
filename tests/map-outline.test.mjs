import assert from 'node:assert/strict';
import test from 'node:test';
import { appendMindMapTopic, createMindMap, MAX_MIND_MAP_TOPICS } from '../src/model.ts';
import { commandTarget, moveBranch } from '../src/map-branches.ts';
import { inferIndentWidth, insertOutline, parseOutline, visibleOutline } from '../src/map-outline.ts';

test('lê seções, CRLF, tabs, espaços, linhas vazias e títulos acentuados', () => {
  const script = 'Água\r\n\tVazão\r\n\tPerdas\r\n     \r\nSolo\r\n  Fundação\r\n    Ensaio';
  assert.equal(inferIndentWidth(script), 2);
  assert.deepEqual(parseOutline(script, 2), {
    rows: [
      { label: 'Água', depth: 0, parent: null }, { label: 'Vazão', depth: 1, parent: 0 },
      { label: 'Perdas', depth: 1, parent: 0 }, { label: 'Solo', depth: 0, parent: null },
      { label: 'Fundação', depth: 1, parent: 3 }, { label: 'Ensaio', depth: 2, parent: 4 },
    ],
    issues: [], overLimit: false,
  });
  assert.deepEqual(parseOutline('  Geotecnia  ', 4).rows, [{ label: 'Geotecnia', depth: 0, parent: null }]);
  const fragment = '  Solo\n      Ensaio\n  Fundações';
  assert.equal(inferIndentWidth(fragment), 4);
  assert.deepEqual(parseOutline(fragment, 4).rows.map(r => r.depth), [0, 1, 0]);
});

test('recuos ambíguos, títulos longos e excesso de tópicos são sinalizados', () => {
  const source = 'Solo\n        Rocha\nFundações';
  assert.deepEqual(parseOutline(source, 4).issues.map(i => i.line), [2]);
  assert.equal(parseOutline(source, 8).rows[1].parent, 0);
  assert.equal(parseOutline(source, 8).issues.length, 0);
  assert.deepEqual(parseOutline('Aula\n   Solo\n' + 'a'.repeat(73), 4).issues.map(i => i.line), [2, 3]);
  assert.equal(parseOutline('   \n\t\r\n', 4).rows.length, 0);
  assert.equal(parseOutline('A\n'.repeat(MAX_MIND_MAP_TOPICS + 1), 4).overLimit, true);
});

test('roteiro usa a filiação do mapa e mantém o histórico de ordem e expansão dos tópicos', () => {
  let map = createMindMap({ x: 0, y: 0 }, 'Aula');
  map = appendMindMapTopic(map, { id: 'existente', parentId: map.rootId, label: 'Abertura' });
  const { rows } = parseOutline('Solos\n\tGranulometria\n\tClassificação\nFundações', 4);
  const result = insertOutline(map, map.rootId, rows);
  const [root, opening, soils, size, classification, foundations] = result.map.topics;
  assert.equal(result.firstId, soils.id);
  assert.equal(result.map.topics[1], map.topics[1]);
  assert.equal(classification.parentId, soils.id);
  assert.equal(foundations.parentId, root.id);
  assert.equal(size.parentId, soils.id);
  assert.equal(opening.parentId, root.id);
  assert.equal(map.topics.length, 2);

  const folded = { ...result.map, topics: result.map.topics.map(t => t === soils ? { ...t, collapsed: true } : t) };
  assert.deepEqual(visibleOutline(folded).map(r => [r.topic.id, r.level, r.position, r.siblings]),
    [[root.id, 1, 1, 1], [opening.id, 2, 1, 3], [soils.id, 2, 2, 3], [foundations.id, 2, 3, 3]]);
  const move = commandTarget(folded, soils.id, 'up', true);
  const reordered = moveBranch(folded, soils.id, move.id, move.placement, true);
  assert.equal(reordered.topics.find(t => t.id === soils.id).side, soils.side);
  assert.deepEqual(visibleOutline(reordered).map(r => r.topic.id), [root.id, soils.id, opening.id, foundations.id]);
  const promote = commandTarget(result.map, size.id, 'promote', true);
  assert.equal(moveBranch(result.map, size.id, promote.id, promote.placement, true).topics
    .find(t => t.id === size.id).parentId, root.id);
  assert.throws(() => insertOutline({ ...map, locked: true }, root.id, rows), /Desbloqueie/);
  assert.throws(() => insertOutline(map, root.id, Array(MAX_MIND_MAP_TOPICS).fill(rows[0])), /limite/);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pack, unpack } from '../src/archive.ts';
import { createHistory, record, step } from '../src/history.ts';
import { blank, edges, initialCamera } from '../src/model.ts';
import { paintOrder, reorderStack } from '../src/stacking.ts';

function diagram() {
  const shape = (id, x, state) => (
    { id, kind: 'shape', shape: 'process', label: id, color: '#394ad0', x, y: 0, w: 90, h: 60, ...state });
  return { ...blank('Sobreposição'), items: [
    shape('etapa-a', 0, { group: 'resumo' }),
    { id: 'nota', kind: 'text', text: 'Nota', color: '#333333', x: 30, y: 30, size: 20 },
    { id: 'seta', kind: 'edge', from: 'etapa-a', to: 'fundo', color: '#333333' },
    shape('fundo', 300, { locked: true }),
    shape('etapa-b', 150, { group: 'resumo' }),
  ] };
}
const ids = items => items.map(i => i.id);

test('mover um grupo não contíguo preserva a ordem interna, o bloqueio e a seta', () => {
  const board = diagram();
  const { board: front } = reorderStack(board, ['etapa-b', 'seta'], 'front');
  assert.deepEqual(ids(front.items), ['nota', 'fundo', 'seta', 'etapa-a', 'etapa-b']);
  const { board: back } = reorderStack(front, ['etapa-a'], 'back');
  assert.deepEqual(ids(back.items), ['etapa-a', 'etapa-b', 'seta', 'nota', 'fundo']);
  assert.deepEqual(ids(paintOrder(front.items)), ['seta', 'nota', 'fundo', 'etapa-a', 'etapa-b']);
  assert.deepEqual(edges(front), edges(board));
  for (const item of front.items) assert.equal(item, board.items.find(i => i.id === item.id));
  assert.deepEqual(unpack(pack(front, initialCamera)).board, front);
  const edited = record(createHistory(board), front);
  assert.equal(step(edited, 'undo').present, board);
});

test('Avançar e Recuar cruzam um vizinho sem inverter os objetos selecionados', () => {
  const board = diagram();
  const { board: oneStep } = reorderStack(board, ['etapa-b'], 'forward');
  assert.deepEqual(ids(oneStep.items), ['nota', 'etapa-a', 'seta', 'fundo', 'etapa-b']);
  const { board: back } = reorderStack(board, ['etapa-a'], 'backward');
  assert.deepEqual(ids(back.items), ['etapa-a', 'nota', 'seta', 'etapa-b', 'fundo']);
  const { board: contiguous } = reorderStack(board, ['etapa-a'], 'back');
  const { board: contiguousMoved } = reorderStack(contiguous, ['etapa-a'], 'forward');
  assert.deepEqual(ids(contiguousMoved.items), ['nota', 'etapa-a', 'seta', 'etapa-b', 'fundo']);
});

test('limites, seleção composta só por setas e objetos bloqueados não criam uma edição', () => {
  const board = diagram();
  assert.deepEqual(reorderStack(board, ['seta'], 'front'), { reason: 'no-objects' });
  assert.deepEqual(reorderStack(board, ['fundo'], 'back'), { reason: 'locked' });
  assert.deepEqual(reorderStack(board, ['fundo', 'etapa-b'], 'front'), { reason: 'locked' });
  const { board: front } = reorderStack(board, ['etapa-b'], 'front');
  assert.deepEqual(reorderStack(front, ['etapa-a'], 'forward'), { reason: 'limit' });
  const { board: back } = reorderStack(board, ['etapa-b'], 'back');
  assert.deepEqual(reorderStack(back, ['etapa-a'], 'back'), { reason: 'limit' });
});

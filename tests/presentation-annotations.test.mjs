import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkBoardCapacity, pack, unpack } from '../src/archive.ts';
import { createHistory, hasUnsavedContent, record, step } from '../src/history.ts';
import { blank, initialCamera } from '../src/model.ts';
import { appendAnnotations, createAnnotations, recordAnnotations, undoAnnotations } from '../src/presentation-annotations.ts';

const pen = { id: 'note-blue', kind: 'ink', x: -120, y: 35, width: 4, color: '#394ad0', marker: false,
  tip: 'arrow', points: [{ x: 0, y: 0, pressure: .2 }, { x: 48, y: 9, pressure: .8 }] };
const marker = { id: 'note-yellow', kind: 'ink', x: 680, y: -25, width: 28, color: '#f59e0b', marker: true,
  opacity: .4, points: [{ x: 0, y: 0 }, { x: 73, y: 0 }] };

test('tinta, borracha e limpeza são reversíveis no histórico exclusivo da sessão', () => {
  const empty = createAnnotations();
  assert.equal(recordAnnotations(empty, []), empty);
  assert.equal(undoAnnotations(empty), empty);
  const first = recordAnnotations(empty, [pen]);
  const both = recordAnnotations(first, [pen, marker]);
  assert.equal(recordAnnotations(both, both.strokes), both);
  const erased = recordAnnotations(both, [marker]);
  const cleared = recordAnnotations(erased, []);
  assert.equal(undoAnnotations(cleared).strokes, erased.strokes);
  assert.equal(undoAnnotations(erased).strokes, both.strokes);
  assert.equal(undoAnnotations(both).strokes, first.strokes);
  assert.deepEqual(undoAnnotations(first), empty);
  assert.deepEqual(createAnnotations(), empty);
});

test('incorporar vira uma edição única e o arquivo preserva estilos e coordenadas', () => {
  const original = { ...blank('Aula'), items: [{ ...pen, id: 'before' }],
    scenes: [{ id: 'aula', title: 'Aula', rect: { x: -256, y: -180, w: 512, h: 360 } }] };
  const initial = createHistory(original);
  assert.equal(appendAnnotations(original, []), original);
  const incorporated = appendAnnotations(original, [pen, marker]);
  assert.equal(incorporated.items[0], original.items[0]);
  assert.equal(incorporated.scenes, original.scenes);
  assert.equal(incorporated.assets, original.assets);
  const edited = record(initial, incorporated);
  assert.equal(edited.past.length, 1);
  assert.ok(hasUnsavedContent(edited));
  const reverted = step(edited, 'undo');
  assert.equal(reverted.present, original);
  assert.ok(!hasUnsavedContent(reverted));
  assert.equal(step(reverted, 'redo').present, incorporated);
  checkBoardCapacity(incorporated);
  const reopened = unpack(pack(incorporated, initialCamera)).board;
  assert.deepEqual(reopened.items, [original.items[0], pen, marker]);
  assert.deepEqual(reopened.scenes, original.scenes);
});

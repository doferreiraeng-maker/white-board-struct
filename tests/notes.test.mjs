import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { blank, bounds, initialCamera, removeItems, selectLasso, selectRectangle } from '../src/model.ts';
import { appendNoteInk, eraseNoteInk, noteLayout, noteMinHeight } from '../src/notes.ts';
import { checkBoardCapacity, pack, unpack } from '../src/archive.ts';
import { groupItems, moveItems, setLocked } from '../src/groups.ts';
import { reorderStack } from '../src/stacking.ts';
import { createHistory, record, step } from '../src/history.ts';
import { clipboardText, copySelection, pasteSelection, readClipboardText } from '../src/selection-clipboard.ts';

const a = { id: 'hipotese', kind: 'note', x: -260, y: -48, w: 240, size: 24, paper: 'yellow', text: '', ink: [] };
const b = { ...a, id: 'duvida', x: 90, y: 52, paper: 'pink', text: 'Dúvida ∑F = 0?', ink: [] };
const circle = { id: 'marca', kind: 'ink', x: 14, y: 22, width: 4, color: '#d95647', marker: false,
  points: [{ x: 0, y: 0, pressure: .2 }, { x: 75, y: 0, pressure: .8 }, { x: 65, y: 24 }, { x: 0, y: 0 }] };
const free = { ...circle, id: 'livre', x: -290, y: 18, points: [{ x: 0, y: 0 }, { x: 320, y: 0 }] };
const manifest = bytes => JSON.parse(strFromU8(unzipSync(bytes)['board.json']));
const archive = meta => zipSync({ 'board.json': strToU8(JSON.stringify(meta)) });

test('uma nota vazia tem papel, e as linhas de uma nota longa cabem na altura calculada', () => {
  const empty = noteLayout(a);
  assert.equal(empty.h, noteMinHeight);
  assert.deepEqual(bounds(a), { x: a.x, y: a.y, w: a.w, h: empty.h });
  const text = 'Ação e reação na ligação.\n\nHipótese de equilíbrio ∑F = 0. Indeslocabilidadehiperestática';
  const edited = { ...a, w: 146, text };
  const { h, layout, textY } = noteLayout(edited);
  assert.ok(h > empty.h);
  assert.ok(layout.lines.some(row => row.text === ''));
  assert.equal(layout.lines.map(row => row.text).join(''), text.replaceAll('\n', ''));
  assert.ok(textY + layout.lines.at(-1).y < h);
  const small = { x: edited.x + 3, y: edited.y + h - 4, w: 2, h: 2 };
  assert.deepEqual(selectRectangle([edited], small), [edited.id]);
  assert.deepEqual(selectLasso([edited], [small, { x: small.x + 4, y: small.y }, { x: small.x, y: small.y + 4 }]), [edited.id]);
});

test('tinta presa segue grupo, bloqueio, sobreposição e histórico sem mover tinta livre', () => {
  const blankBoard = { ...blank(), items: [a, b, free] };
  const annotated = appendNoteInk(blankBoard, a.id, circle);
  let grouped = groupItems(annotated, [a.id, b.id]);
  grouped = moveItems(grouped, [a.id, b.id], 54, -18);
  assert.equal(grouped.items[0].x, a.x + 54);
  assert.deepEqual(grouped.items[0].ink, [circle]);
  assert.equal(grouped.items[1].x, b.x + 54);
  assert.equal(grouped.items[2], free);
  const stacked = reorderStack(grouped, [a.id], 'front').board;
  assert.deepEqual(stacked.items.map(i => i.id), [free.id, a.id, b.id]);
  assert.deepEqual(stacked.items[1].ink, [circle]);
  const locked = setLocked(grouped, [a.id], true);
  assert.ok(locked.items[0].locked && locked.items[1].locked);
  assert.equal(appendNoteInk(locked, a.id, { ...circle, id: 'detalhe' }), locked);
  const targets = new Map([[a.id, new Set([circle.id])]]);
  assert.equal(eraseNoteInk(locked, targets), locked);
  const erased = eraseNoteInk(grouped, targets);
  assert.deepEqual(erased.items[0].ink, []);
  assert.equal(step(record(createHistory(grouped), erased), 'undo').present, grouped);
  const deleted = removeItems(grouped, new Set([a.id]));
  assert.deepEqual(deleted.items.map(i => i.id), [b.id, free.id]);
  assert.deepEqual(step(record(createHistory(grouped), deleted), 'undo').present.items[0].ink, [circle]);

  const spill = { ...a, ink: [{ ...circle, x: a.w - 5 }] };
  assert.ok(bounds(spill).w > a.w);
});

test('duplicar e colar remapeiam independentemente a nota e todas as suas marcas', () => {
  const marked = { ...a, text: 'Hipótese Δ', ink: [circle] };
  const board = { ...blank('Estática'), items: [marked, b, free] };
  const fragment = readClipboardText(clipboardText(copySelection(board, new Set([marked.id]))));
  assert.deepEqual(fragment.items, [marked]);
  const duplicated = pasteSelection(board, fragment).board;
  const copy = duplicated.items[3];
  assert.notEqual(copy.id, marked.id);
  assert.notEqual(copy.ink[0].id, circle.id);
  assert.notEqual(copy.ink[0].points, fragment.items[0].ink[0].points);
  assert.deepEqual(copy, { ...marked, id: copy.id, x: a.x + 24, y: a.y + 24, ink: [{ ...circle, id: copy.ink[0].id }] });
  assert.deepEqual(removeItems(duplicated, new Set([marked.id])).items, [b, free, copy]);
  const destination = { x: -510, y: 215 };
  const pasted = pasteSelection(blank(), fragment, destination).board.items[0];
  const box = bounds(pasted);
  assert.deepEqual({ x: box.x + box.w / 2, y: box.y + box.h / 2 }, destination);
  assert.notEqual(pasted.ink[0].id, copy.ink[0].id);
});

test('o .wbs v8 conserva notas, marcas locais com pressão, e recursos de versões anteriores', () => {
  const older = { ...blank(), background: { style: 'dotted', color: '#fefefd', step: 48 }, snap: true };
  assert.equal(manifest(pack(older, initialCamera)).version, 7);
  const board = { ...older, items: [{ ...a, ink: [circle] }, b, free] };
  const bytes = pack(board, initialCamera), meta = manifest(bytes);
  assert.equal(meta.version, 8);
  assert.deepEqual(unpack(bytes).board, board);
  assert.throws(() => unpack(archive({ ...meta, version: 7 })), /válido/);
  for (const bad of [{ paper: 'dark' }, { w: 0 }, { size: 128 }, { ink: null },
    { ink: [{ ...circle, id: free.id }] }, { ink: [circle, circle] }, { ink: [{ ...circle, locked: true }] },
    { ink: [{ ...circle, points: [{ x: 0, y: 0, pressure: 2 }] }] }]) {
    const items = [{ ...board.items[0], ...bad }, b, free];
    assert.throws(() => unpack(archive({ ...meta, board: { ...meta.board, items } })), /válido/);
    assert.throws(() => checkBoardCapacity({ ...board, items }));
  }
});

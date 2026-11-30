import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { checkBoardCapacity, pack, unpack } from '../src/archive.ts';
import { blank, bounds, initialCamera, selectRectangle } from '../src/model.ts';
import { clipboardText, copySelection, pasteSelection, readClipboardText } from '../src/selection-clipboard.ts';
import { captionLayout, clampTextBoxWidth, textBoxMaxWidth, textBoxMinWidth, textWidth } from '../src/text-box.ts';

const text = 'Equilíbrio ∑F = 0\n\nAção e reação  no apoio. Indeslocabilidadehiperestática\n';
const caption = { id: 'aula-a', kind: 'text', x: -165, y: 52, text, color: '#394ad0', size: 20 };
const manifest = bytes => JSON.parse(strFromU8(unzipSync(bytes)['board.json']));
const archive = doc => zipSync({ 'board.json': strToU8(JSON.stringify(doc)) });

test('largura fixa reorganiza palavras, mantém quebras manuais e não corta grafemas', () => {
  const legacy = captionLayout(caption);
  const narrow = { ...caption, width: 120 };
  const wrapped = captionLayout(narrow);
  assert.equal(legacy.width, textWidth(text.split('\n')[2], caption.size));
  assert.deepEqual(legacy.lines.map(line => line.text), text.split('\n'));
  assert.equal(wrapped.width, narrow.width);
  assert.ok(wrapped.height > legacy.height);
  assert.equal(wrapped.height, wrapped.lines.length * wrapped.lineHeight);
  assert.equal(wrapped.lines.filter(line => line.text === '').length, 2);
  assert.equal(wrapped.lines.map(line => line.text).join(''), text.replaceAll('\n', ''));
  assert.ok(wrapped.lines.every(line => textWidth(line.text, narrow.size) <= narrow.width));
  assert.deepEqual(bounds(narrow), { x: narrow.x, y: narrow.y, w: 120, h: wrapped.height });
  assert.deepEqual(selectRectangle([narrow], { x: narrow.x + 1, y: narrow.y + wrapped.height - 3, w: 4, h: 2 }), [narrow.id]);

  const unicode = { ...narrow, width: 50, text: 'a\u0301👩🏽‍🏫c\u0327' };
  assert.deepEqual(captionLayout(unicode).lines.map(line => line.text), ['a\u0301', '👩🏽‍🏫', 'c\u0327']);
  assert.equal(clampTextBoxWidth(-100), textBoxMinWidth);
  assert.equal(clampTextBoxWidth(1000000), textBoxMaxWidth);
});

test('o alinhamento distribui cada linha na caixa, mantendo a origem e a altura', () => {
  const source = { ...caption, width: 200, text: 'Título\n∑ F = 0' };
  const right = captionLayout({ ...source, align: 'right' });
  const center = captionLayout({ ...source, align: 'center' });
  const left = captionLayout(source);
  assert.equal(right.height, left.height);
  assert.equal(center.height, left.height);
  assert.ok(left.lines.every(line => line.x === 0));
  center.lines.forEach((line, n) => {
    assert.equal(line.x, (source.width - textWidth(line.text, source.size)) / 2);
    assert.equal(right.lines[n].x, line.x * 2);
    assert.equal(right.lines[n].y, line.y);
  });
});

test('o v6 conserva caixas formatadas, cenas, tinta e cópias portáteis', () => {
  const initial = { ...blank('Aula'), items: [caption] };
  assert.equal(manifest(pack(initial, initialCamera)).version, 1);
  assert.deepEqual(unpack(pack(initial, initialCamera)).board, initial);
  const styled = { ...caption, width: 150, align: 'center', bold: true, italic: true };
  const ink = { kind: 'ink', id: 'resolucao', x: 40, y: 55, color: '#394ad0', width: 7, marker: false,
    points: [{ x: 0, y: 0, pressure: .2 }, { x: 20, y: 10, pressure: .9 }] };
  const board = { ...initial, items: [styled, ink], scenes: [{ id: 'inicio', title: 'Enunciado', rect: { x: -200, y: 0, w: 370, h: 300 } }] };
  const bytes = pack(board, initialCamera);
  assert.equal(manifest(bytes).version, 6);
  assert.deepEqual(unpack(bytes).board, board);
  assert.throws(() => unpack(archive({ ...manifest(bytes), version: 5 })), /válido/);
  const fragment = readClipboardText(clipboardText(copySelection(board, new Set([styled.id]))));
  assert.deepEqual(fragment.items, [styled]);
  const pasted = pasteSelection(initial, fragment).board.items[1];
  assert.notEqual(pasted.id, styled.id);
  assert.deepEqual(pasted, { ...styled, id: pasted.id, x: styled.x + 24, y: styled.y + 24 });
});

test('propriedades inválidas não passam pela validação do arquivo nem da seleção', () => {
  const board = { ...blank(), items: [caption] };
  for (const patch of [{ width: 0 }, { width: 47 }, { width: textBoxMaxWidth + 1 }, { width: '200' },
    { width: null }, { align: 'justify' }, { bold: 1 }, { italic: 'true' }]) {
    const bad = { ...board, items: [{ ...caption, ...patch }] };
    assert.throws(() => unpack(archive({ ...manifest(pack(board, initialCamera)), version: 6, board: bad })), /válido/);
    assert.throws(() => checkBoardCapacity(bad), /limites/);
  }
});

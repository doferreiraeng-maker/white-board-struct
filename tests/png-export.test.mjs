import test from 'node:test';
import assert from 'node:assert/strict';
import { paintedInkBounds, pathData } from '../src/model.ts';
import { planPng } from '../src/png-size.ts';
import { exportPng } from '../src/storage.ts';

test('o enquadramento PNG considera os limites reais de um traço curvo espesso em coordenadas negativas', () => {
  const ink = { id: 'tinta', kind: 'ink', color: '#f00', x: -80, y: -40, width: 10, marker: false,
    points: [{ x: 0, y: 0 }, { x: 20, y: -60 }, { x: 40, y: 0 }] };
  assert.equal(pathData(ink), 'M 0 0 Q 20 -60 30 -30 L 40 0');
  const box = paintedInkBounds(ink);
  assert.deepEqual(box, { x: -85, y: -85, w: 50, h: 50 });
  assert.deepEqual(planPng(box, 2, 16), { requested: { x: -101, y: -101, width: 164, height: 164, scale: 2 } });
  const dot = paintedInkBounds({ ...ink, points: [ink.points[0]] });
  assert.equal(dot.w, 10.01);
  assert.equal(dot.h, 10);
});

test('a escala reduzida limita tanto o lado do canvas quanto a área de pixels após arredondamento', () => {
  for (const [w, h] of [[8192, 8192], [140_000, 41], [2e13, 1e13]]) {
    const { requested, reduced } = planPng({ x: -w / 2, y: -h / 2, w, h }, 2, 64);
    assert.equal(requested.scale, 2);
    assert.ok(reduced.scale > 0 && reduced.scale < 2);
    assert.ok(reduced.width <= 8192 && reduced.height <= 8192);
    assert.ok(reduced.width * reduced.height <= 16 * 1024 * 1024);
    assert.ok(reduced.width >= (w + 128) * reduced.scale);
    assert.ok(reduced.height >= (h + 128) * reduced.scale);
  }
});

test('o desktop recebe bytes PNG e propaga o cancelamento do diálogo', async () => {
  const previous = globalThis.window;
  const bytes = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
  globalThis.window = { __TAURI__: { core: { async invoke(command, data, options) {
    assert.equal(command, 'export_png');
    assert.deepEqual(data, bytes);
    assert.equal(decodeURIComponent(options.headers['x-board-name']), 'Aula de fundações.png');
    return false;
  } } } };
  try {
    assert.equal(await exportPng('Aula de fundações.png', new Blob([bytes], { type: 'image/png' })), false);
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});

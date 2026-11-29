import test from 'node:test';
import assert from 'node:assert/strict';
import { paintedInkBounds, pathData } from '../src/model.ts';
import { planPng, scenePreviewFrame } from '../src/png-size.ts';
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

test('a miniatura preserva o retângulo, limita os dois eixos e não aloca um bitmap vazio', () => {
  const rect = { x: -100, y: -66, w: 100, h: 80 };
  assert.deepEqual(scenePreviewFrame(rect), { x: -100, y: -66, width: 120, height: 96, scale: 1.2 });
  assert.deepEqual(scenePreviewFrame({ ...rect, w: 16000, h: 4 }),
    { x: -100, y: -66, width: 160, height: 1, scale: 0.01 });
  assert.deepEqual(scenePreviewFrame({ ...rect, w: 4, h: 16000 }),
    { x: -100, y: -66, width: 1, height: 96, scale: 0.006 });
  assert.deepEqual(scenePreviewFrame({ ...rect, w: 0.125, h: 0.25 }),
    { x: -100, y: -66, width: 1, height: 1, scale: 2 });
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

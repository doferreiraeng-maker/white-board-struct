import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultPresets, presetStorageKey, readPresets, savePresets } from '../src/presets.ts';
import { pack, unpack } from '../src/archive.ts';
import { blank, bounds, initialCamera, inkOpacity, inkTipData, paintedInkBounds, selectLasso } from '../src/model.ts';
import { strFromU8, unzipSync } from 'fflate';

test('estojo reabre com atributos e ordem personalizados e ignora preferências inválidas', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  }});
  try {
    const presets = structuredClone(defaultPresets).reverse();
    presets[0].name = 'Marca-texto pessoal';
    presets[0].opacity = 0.48;
    savePresets(presets);
    assert.deepEqual(readPresets(), presets);
    storage.set(presetStorageKey, JSON.stringify([{ ...presets[0], width: -1 }]));
    assert.deepEqual(readPresets(), defaultPresets);
    assert.notEqual(defaultPresets[0].name, 'Marca-texto pessoal');
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});

test('as pontas seguem as tangentes, entram no enquadramento e respondem à seleção por laço', () => {
  const ink = {
    id: 'cota', kind: 'ink', x: 31, y: -45, width: 12, color: '#394ad0', marker: false, tip: 'both',
    points: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0.001, y: 0 }, { x: 0.001, y: 0 }],
  };
  const heads = Array.from(inkTipData(ink).matchAll(/[ML] (\S+) (\S+)/g), ([, x, y]) => ({ x: +x + ink.x, y: +y + ink.y }));
  assert.equal(heads.length, 6);
  assert.ok(heads[0].x > heads[1].x && heads[2].x > heads[1].x, 'a ponta inicial aponta para trás');
  assert.ok(heads[3].x < heads[4].x && heads[5].x < heads[4].x, 'a ponta final aponta para a frente');
  for (const { x, y, w, h } of [bounds(ink), paintedInkBounds(ink)]) {
    const pad = ink.width / 2 - 1e-8;
    for (const point of heads)
      assert.ok(point.x >= x + pad && point.x <= x + w - pad && point.y >= y + pad && point.y <= y + h - pad);
  }
  const { x, y } = heads[0];
  const lasso = [{ x: x-1, y: y-1 }, { x: x+1, y: y-1 }, { x: x+1, y: y+1 }, { x: x-1, y: y+1 }];
  assert.deepEqual(selectLasso([ink], lasso), ['cota']);
  assert.deepEqual(selectLasso([{ ...ink, tip: 'none' }], lasso), []);
});

test('a aparência antiga não depende de preferências e os estilos novos preservam as cenas no v4', () => {
  const board = blank('Roteiro');
  const plain = { id: 'tinta', kind: 'ink', x: 0, y: 0, width: 16, color: '#208267', marker: true, points: [{ x: 0, y: 0 }, { x: 32, y: 1 }] };
  board.items = [plain];
  board.scenes = [{ id: 'cena', title: 'Roteiro', rect: { x: -50, y: -60, w: 200, h: 100 } }];
  const manifest = bytes => JSON.parse(strFromU8(unzipSync(bytes)['board.json']));
  const legacy = pack(board, initialCamera);
  assert.equal(manifest(legacy).version, 3);
  assert.equal(inkOpacity(unpack(legacy).board.items[0]), 0.35);
  const styled = { ...board, items: [{ ...plain, opacity: 0.4 }] };
  const modern = pack(styled, initialCamera);
  assert.equal(manifest(modern).version, 4);
  assert.deepEqual(unpack(modern).board, styled);
});

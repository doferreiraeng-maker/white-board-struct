import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultPresets, presetStorageKey, readPresets, savePresets } from '../src/presets.ts';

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

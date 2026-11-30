import assert from 'node:assert/strict';
import test from 'node:test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { checkBoardCapacity, pack, unpack } from '../src/archive.ts';
import { contactPressure, pressurePath, pressureProfile } from '../src/ink-pressure.ts';
import { blank, bounds, initialCamera, paintedInkBounds, pressureInkPath } from '../src/model.ts';
import { fingerDrawingKey, penEraser, readFingerDrawing, saveFingerDrawing } from '../src/pen-input.ts';

const ink = {
  id: 'formula', kind: 'ink', x: -35, y: 42, width: 12, color: '#394ad0', marker: false, tip: 'both',
  points: [{ x: 0, y: 0, pressure: 0.1 }, { x: 64, y: 2 }, { x: 150, y: 3, pressure: 0.95 }],
};

test('a pressão neutra não muda o traço legado e pressão crescente abre o contorno', () => {
  for (const value of [0, 0.5, 0.50001, NaN, Infinity, -0.01, 1.1])
    assert.equal(contactPressure(value), undefined);
  assert.equal(contactPressure(0.123456), 0.123);
  assert.equal(pressureProfile(ink.points.map(({ x, y }) => ({ x, y })), ink.width), undefined);
  const profile = pressureProfile(ink.points, ink.width);
  assert.ok(profile[0].radius < profile[1].radius && profile[1].radius < profile[2].radius);
  assert.ok(profile[2].radius > ink.width * 0.65);
  assert.deepEqual(bounds(ink), paintedInkBounds(ink));
  const frame = paintedInkBounds(ink);
  for (const p of profile)
    assert.ok(frame.y <= ink.y + p.y - p.radius + 1e-9 && frame.y + frame.h >= ink.y + p.y + p.radius - 1e-9);
  assert.ok(frame.h >= 2 * profile[2].radius);
  assert.ok(pressureInkPath(ink).length > pressurePath(profile).length, 'as pontas entram no preenchimento');
});

test('um toque pontual e amostras coincidentes produzem arcos finitos', () => {
  const dot = { ...ink, points: [{ x: 0, y: 0, pressure: 0.8 }] };
  assert.match(pressureInkPath(dot), / A /);
  assert.doesNotMatch(pressureInkPath(dot), /NaN|Infinity/);
  assert.ok(paintedInkBounds(dot).w > dot.width);
  const repeated = { ...ink, points: [...dot.points, { x: 0, y: 0, pressure: 0.1 }, { x: 0.1, y: 0.1, pressure: 0.9 }] };
  assert.doesNotMatch(pressureInkPath(repeated), /NaN|Infinity/);
});

test('v5 conserva a pressão, estilos e cenas sem migrar a tinta de largura fixa', () => {
  const board = {
    ...blank('Aula'), items: [ink],
    scenes: [{ id: 'quadro', title: 'Quadro', rect: { x: -200, y: -200, w: 400, h: 400 } }],
  };
  const manifest = bytes => JSON.parse(strFromU8(unzipSync(bytes)['board.json']));
  const bytes = pack(board, initialCamera);
  assert.equal(manifest(bytes).version, 5);
  const reopened = unpack(bytes).board;
  assert.deepEqual(reopened, board);
  assert.equal(pressureInkPath(reopened.items[0]), pressureInkPath(ink));
  const fixed = { ...ink, points: ink.points.map(({ x, y }) => ({ x, y })) };
  assert.equal(manifest(pack({ ...board, items: [fixed] }, initialCamera)).version, 4);
  assert.equal(manifest(pack({ ...board, items: [{ ...fixed, tip: undefined }] }, initialCamera)).version, 3);

  function altered(edit) {
    const document = manifest(bytes);
    edit(document);
    return zipSync({ 'board.json': strToU8(JSON.stringify(document)) });
  }
  assert.throws(() => unpack(altered(d => { d.version = 4; })), /não contém um quadro/);
  for (const pressure of [null, '0.6', -0.1, 1.01, {}]) {
    assert.throws(() => unpack(altered(d => { d.board.items[0].points[0].pressure = pressure; })), /não contém um quadro/);
    assert.throws(() => checkBoardCapacity({
      ...board, items: [{ ...ink, points: [{ x: 0, y: 0, pressure }] }],
    }), /limites/);
  }
  assert.equal(manifest(pack({ ...board, scenes: undefined }, initialCamera)).version, 5);
  assert.equal(unpack(pack({ ...board, scenes: undefined }, initialCamera)).board.scenes, undefined);
});

test('o apagador é exclusivo da caneta e distinto do botão lateral', () => {
  for (const [pointerType, button, buttons, expected] of [
    ['pen', 5, 0, true], ['pen', -1, 32, true], ['pen', 2, 2, false],
    ['pen', 0, 1, false], ['touch', 0, 1, false], ['mouse', 5, 32, false],
  ]) assert.equal(penEraser({ pointerType, button, buttons }), expected);
});

test('desenhar com o dedo é uma preferência local e tolera armazenamento indisponível', () => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  } });
  try {
    assert.equal(readFingerDrawing(), true);
    assert.equal(saveFingerDrawing(false), false);
    assert.equal(data.get(fingerDrawingKey), 'off');
    assert.equal(readFingerDrawing(), false);
    assert.equal(saveFingerDrawing(true), true);
    assert.equal(readFingerDrawing(), true);
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('indisponível'); } });
    assert.equal(readFingerDrawing(), true);
    assert.equal(saveFingerDrawing(false), false);
  } finally {
    if (prior) Object.defineProperty(globalThis, 'localStorage', prior);
    else delete globalThis.localStorage;
  }
});

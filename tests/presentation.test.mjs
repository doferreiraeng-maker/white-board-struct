import assert from 'node:assert/strict';
import test from 'node:test';
import { framePresentationScene } from '../src/board-scenes.ts';
import { minMapFitZoom, world } from '../src/model.ts';
import { presentationCommand, presentationStart, presentationTarget } from '../src/presentation.ts';

test('o roteiro começa na cena escolhida ou na primeira e não passa dos extremos', () => {
  const scenes = [{ id: 'c' }, { id: 'a' }, { id: 'b' }];
  assert.equal(presentationStart(scenes, 'a'), 'a');
  assert.equal(presentationStart(scenes, 'removida'), 'c');
  assert.equal(presentationStart([]), undefined);
  assert.equal(presentationTarget('previous', 0, 3), undefined);
  assert.equal(presentationTarget('next', 0, 3), 1);
  assert.equal(presentationTarget('next', 2, 3), undefined);
  assert.equal(presentationTarget('previous', 2, 3), 1);
  assert.equal(presentationTarget('first', 2, 3), 0);
  assert.equal(presentationTarget('last', 0, 3), 2);
  assert.equal(presentationTarget('return', 1, 3), 1);
  assert.equal(presentationTarget('next', -1, 0), undefined);
});

test('teclas de apresentador avançam e voltam sem reutilizar atalhos de edição', () => {
  for (const key of ['ArrowRight', 'ArrowDown', 'PageDown'])
    assert.equal(presentationCommand(key), 'next');
  for (const key of ['ArrowLeft', 'ArrowUp', 'PageUp'])
    assert.equal(presentationCommand(key), 'previous');
  assert.equal(presentationCommand('Home'), 'first');
  assert.equal(presentationCommand('End'), 'last');
  assert.equal(presentationCommand('0'), 'return');
  for (const key of ['Delete', 'a', 'z']) assert.equal(presentationCommand(key), undefined);
});

test('o enquadramento temporário mantém os quatro extremos, mesmo abaixo do zoom mínimo do editor', () => {
  const regions = [
    { x: -960, y: -240, w: 350, h: 920 },
    { x: -500_000_000, y: 94, w: 13_000_000, h: 1_800_000 },
  ];
  for (const view of [{ w: 1280, h: 720 }, { w: 1024, h: 768 }, { w: 390, h: 740 }]) {
    for (const rect of regions) {
      const camera = framePresentationScene(rect, view);
      assert.ok(camera.zoom > 0);
      const a = world({ x: 0, y: 0 }, camera, view), b = world({ x: view.w, y: view.h }, camera, view);
      assert.ok(a.x <= rect.x && a.y <= rect.y);
      assert.ok(b.x >= rect.x + rect.w && b.y >= rect.y + rect.h);
      if (rect === regions[1]) assert.ok(camera.zoom < minMapFitZoom);
    }
  }
  assert.equal(framePresentationScene(regions[0], { w: 0, h: 768 }), undefined);
});

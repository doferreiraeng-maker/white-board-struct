import assert from 'node:assert/strict';
import test from 'node:test';
import { laserFrame, laserPointMs, laserTrailMs, recordLaserSample } from '../src/laser.ts';

const sample = (x, time) => ({ x, y: 15, time });

test('o rastro desvanece antes do ponto e os dois expiram com o relógio controlado', () => {
  const first = sample(10, 100), last = sample(80, 180), path = [first, last];
  const early = laserFrame(path, 190, false);
  const late = laserFrame(path, 350, false);
  assert.deepEqual(early.segments.map(({ from, to }) => [from, to]), [[first, last]]);
  assert.ok(early.segments[0].opacity > late.segments[0].opacity);
  assert.deepEqual(laserFrame(path, first.time + laserTrailMs, false).segments, []);
  const faint = laserFrame(path, last.time + laserPointMs - 1, false);
  assert.equal(faint.point, last);
  assert.ok(faint.opacity > 0 && faint.opacity < 1);
  assert.equal(laserFrame(path, last.time + laserPointMs, false), undefined);
});

test('movimento reduzido conserva só o ponto mais recente sem transição', () => {
  const last = sample(55, 175), points = recordLaserSample([sample(21, 150)], last, true);
  assert.deepEqual(points, [last]);
  assert.deepEqual(laserFrame(points, 175, true), { point: last, opacity: 1, segments: [] });
  assert.equal(laserFrame(points, 175 + laserPointMs - 1, true).opacity, 1);
  assert.equal(laserFrame(points, 175 + laserPointMs, true), undefined);
});

test('o histórico visual tem tamanho limitado, remove amostras antigas e não liga gestos distantes', () => {
  let points = [];
  for (let n = 0; n < 250; n++) points = recordLaserSample(points, sample(n, n), false);
  assert.equal(points.length, 40);
  const still = sample(249, 252);
  points = recordLaserSample(points, still, false);
  assert.deepEqual(points.at(-1), still);
  assert.notEqual(points.at(-2).x, still.x);
  assert.deepEqual(recordLaserSample(points, sample(2, 252 + laserTrailMs), false), [sample(2, 252 + laserTrailMs)]);
});

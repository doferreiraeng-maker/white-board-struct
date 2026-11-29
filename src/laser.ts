export type LaserSample = { x: number; y: number; time: number };
export type LaserFrame = {
  point: LaserSample;
  opacity: number;
  segments: { from: LaserSample; to: LaserSample; opacity: number }[];
};

export const laserTrailMs = 340;
export const laserPointMs = 520;
const sampleLimit = 40;

export function recordLaserSample(samples: readonly LaserSample[], next: LaserSample, reduced: boolean): LaserSample[] {
  if (reduced) return [next];
  const recent = samples.filter(sample => next.time - sample.time < laserTrailMs).slice(1 - sampleLimit);
  const last = recent.at(-1);
  if (last?.x === next.x && last.y === next.y) recent.pop();
  return [...recent, next];
}

export function laserFrame(samples: readonly LaserSample[], time: number, reduced: boolean): LaserFrame | undefined {
  const point = samples.at(-1);
  if (!point || time - point.time >= laserPointMs) return;
  const opacity = reduced ? 1 : Math.min(1, (laserPointMs - (time - point.time)) / 150);
  const trail = reduced ? [] : samples.filter(sample => time - sample.time < laserTrailMs);
  const segments = trail.slice(1).map((to, i) => ({
    from: trail[i], to, opacity: Math.min(1, (laserTrailMs - (time - trail[i].time)) / laserTrailMs),
  }));
  return { point, opacity, segments };
}

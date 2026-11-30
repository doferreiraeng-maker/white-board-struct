import type { Point } from './model.ts';

export type InkSample = Point & { pressure?: number };
export type PressurePoint = Point & { radius: number };

const neutral = 0.5;

// Pointer Events uses 0.5 without pressure support. Zero can also arrive
// with no effective force reading, so neither changes the default width.
export function contactPressure(value: number): number | undefined {
  if (!Number.isFinite(value) || value < 0 || value > 1) return;
  const rounded = Math.round(value * 1000) / 1000;
  return rounded === 0 || rounded === neutral ? undefined : rounded;
}

export function hasInkPressure(points: readonly InkSample[]) {
  return points.some(p => p.pressure !== undefined);
}

export function pressureProfile(points: readonly InkSample[], width: number): PressurePoint[] | undefined {
  if (!hasInkPressure(points)) return;
  return points.map((point, i) => {
    const raw = point.pressure ?? neutral;
    const before = i > 0 ? points[i - 1].pressure ?? neutral : raw;
    const after = i < points.length - 1 ? points[i + 1].pressure ?? neutral : raw;
    const pressure = (before + 3 * raw + after) / 5;
    const factor = 0.35 + 1.3 * pressure * pressure * (3 - 2 * pressure);
    return { x: point.x, y: point.y, radius: width * factor / 2 };
  });
}

// The same filled path goes to SVG and Canvas. Rounded joins are disks and
// the common tangents bridge them. Every subpath winds the same way so
// overlapping sections fill once, including for translucent imported ink.
export function pressurePath(points: readonly PressurePoint[]): string {
  const parts: string[] = [];
  for (let i = 0; i < points.length; i++) {
    const b = points[i], { x, y, radius: r } = b;
    parts.push(
      'M ' + (x + r) + ' ' + y +
      ' A ' + r + ' ' + r + ' 0 1 1 ' + (x - r) + ' ' + y +
      ' A ' + r + ' ' + r + ' 0 1 1 ' + (x + r) + ' ' + y + ' Z',
    );
    if (!i) continue;
    const a = points[i - 1];
    const dx = x - a.x, dy = y - a.y, distance = Math.hypot(dx, dy);
    if (!distance) continue;
    const slope = (r - a.radius) / distance;
    if (Math.abs(slope) >= 1) continue; // One disk covers the other.
    const u = dx / distance, v = dy / distance;
    const cross = Math.sqrt(1 - slope * slope);
    const nx = v * cross - u * slope, ny = -u * cross - v * slope;
    const mx = -v * cross - u * slope, my = u * cross - v * slope;
    const at = (p: PressurePoint, ix: number, iy: number) =>
      (p.x + p.radius * ix) + ' ' + (p.y + p.radius * iy);
    parts.push('M ' + at(a, nx, ny) + ' L ' + at(b, nx, ny) + ' L ' + at(b, mx, my) + ' L ' + at(a, mx, my) + ' Z');
  }
  return parts.join(' ');
}

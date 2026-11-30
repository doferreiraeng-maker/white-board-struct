import type { Point } from './model.ts';
export type Ruler = Point & { angle: number; snap: boolean };
export const rulerLength = 360;
export function rulerAngle(angle: number, snap: boolean) {
  const value = snap ? Math.round(angle / 15) * 15 : angle;
  return ((value + 180) % 360 + 360) % 360 - 180;
}
export function rulerProjection(point: Point, ruler: Pick<Ruler, 'x' | 'y' | 'angle'>): Point {
  const radians = ruler.angle * Math.PI / 180, ux = Math.cos(radians), uy = Math.sin(radians);
  const along = (point.x - ruler.x) * ux + (point.y - ruler.y) * uy;
  return { x: ruler.x + along * ux, y: ruler.y + along * uy };
}
export function nearRuler(point: Point, ruler: Ruler, zoom: number) {
  const projected = rulerProjection(point, ruler);
  const radians = ruler.angle * Math.PI / 180;
  const along = (point.x - ruler.x) * Math.cos(radians) + (point.y - ruler.y) * Math.sin(radians);
  return along >= 0 && along <= rulerLength && Math.hypot(point.x - projected.x, point.y - projected.y) <= 8 / zoom;
}
export function straightPoint(start: Point, end: Point): Point {
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  return rulerProjection(end, { ...start, angle: Math.round(angle / (Math.PI / 4)) * 45 });
}

import type { Board } from './model.ts';

export type BackgroundStyle = 'plain' | 'ruled' | 'dotted' | 'squared';
export type Background = { style: BackgroundStyle; color: string; step: number };
export const backgroundLabels: Record<BackgroundStyle, string> = {
  plain: 'Liso', ruled: 'Pautado', dotted: 'Pontilhado', squared: 'Quadriculado',
};
export const paperColor = '#fefefd';
export function appearance(board: Pick<Board, 'grid' | 'background'>): Background {
  return board.background ?? { style: board.grid ? 'dotted' : 'plain', color: paperColor, step: 24 };
}
export function validBackground(value: unknown): value is Background {
  if (!value || typeof value !== 'object') return false;
  const b = value as Background;
  return Object.hasOwn(backgroundLabels, b.style) && typeof b.color === 'string' && /^#[a-f\d]{6}$/i.test(b.color)
    && Number.isFinite(b.step) && b.step >= 4 && b.step <= 512;
}
// Hide secondary lines only: never subdivide the logical grid when zooming in.
export function visiblePitch(step: number, zoom: number) {
  let pitch = step * zoom;
  while (pitch > 0 && pitch < 13) pitch *= 2;
  return pitch;
}
export function patternOrigin(camera: { x: number; y: number; zoom: number }, width: number, height: number, step: number) {
  const pitch = visiblePitch(step, camera.zoom);
  return { pitch, x: (width / 2 - camera.x * camera.zoom) % pitch,
    y: (height / 2 - camera.y * camera.zoom) % pitch };
}

import type { Bounds } from './model.ts';

// Bound both the bitmap's longest side and the decoded RGBA buffer.
const maxSide = 8192;
const maxPixels = 16 * 1024 * 1024;
export type PngFrame = { x: number; y: number; width: number; height: number; scale: number };

export function scenePreviewFrame({ x, y, w, h }: Bounds): PngFrame {
  const width = 160, height = 96;
  const scale = Math.min(2, width / w, height / h);
  return { x, y, scale, width: Math.max(1, Math.min(width, Math.ceil(w * scale))),
    height: Math.max(1, Math.min(height, Math.ceil(h * scale))) };
}

function fits({ width, height }: PngFrame) {
  return width <= maxSide && height <= maxSide && width * height <= maxPixels;
}

export function planPng(box: Bounds, scale: 1 | 2, margin: number) {
  const w = box.w + 2 * margin, h = box.h + 2 * margin;
  const frame = (factor: number): PngFrame => ({
    x: box.x - margin, y: box.y - margin, scale: factor,
    width: Math.max(1, Math.ceil(w * factor)), height: Math.max(1, Math.ceil(h * factor)),
  });
  const requested = frame(scale);
  if (fits(requested)) return { requested };

  // Search with rounded pixel dimensions so the suggested scale also fits after allocation.
  let low = 0, high = Math.min(scale, maxSide / w, maxSide / h, Math.sqrt(maxPixels / w / h));
  for (let i = 0; i < 40; i++) {
    const midpoint = (low + high) / 2;
    if (fits(frame(midpoint))) low = midpoint;
    else high = midpoint;
  }
  return { requested, reduced: frame(low) };
}

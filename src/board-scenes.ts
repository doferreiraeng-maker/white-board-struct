import { minMapFitZoom, uid, world } from './model.ts';
import type { Board, Bounds, Camera } from './model.ts';

export const MAX_SCENE_TITLE = 180;
type View = Pick<Bounds, 'w' | 'h'>;

export function isSceneRect(value: unknown): value is Bounds {
  if (!value || typeof value !== 'object') return false;
  const { x, y, w, h } = value as Partial<Bounds>;
  const coordinate = (n: unknown): n is number => typeof n === 'number' && Math.abs(n) < 1e13;
  return coordinate(x) && coordinate(y) && coordinate(w) && coordinate(h) &&
    w > 0 && h > 0 && x + w > x && y + h > y && coordinate(x + w) && coordinate(y + h);
}

function validView({ w, h }: View) {
  return Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0;
}

export function captureView(camera: Camera, view: View): Bounds | undefined {
  if (!validView(view) || !Number.isFinite(camera.zoom) || camera.zoom <= 0) return;
  const rect = { ...world({ x: 0, y: 0 }, camera, view), w: view.w / camera.zoom, h: view.h / camera.zoom };
  return isSceneRect(rect) ? rect : undefined;
}

// Fit the same world-space rectangle on either axis without stretching it.
export function frameScene({ x, y, w, h }: Bounds, view: View): Camera | undefined {
  if (!validView(view)) return;
  return {
    x: x + w / 2,
    y: y + h / 2,
    zoom: Math.max(minMapFitZoom, Math.min(12, view.w / w, view.h / h)),
  };
}

export function addBoardScene(board: Board, title: string, rect: Bounds): Board {
  title = title.trim();
  if (!title || title.length > MAX_SCENE_TITLE || !isSceneRect(rect)) return board;
  return { ...board, scenes: [...(board.scenes ?? []), { id: uid(), title, rect }] };
}

export function renameBoardScene(board: Board, id: string, title: string): Board {
  title = title.trim();
  const scenes = board.scenes;
  if (!title || title.length > MAX_SCENE_TITLE || !scenes?.some(s => s.id === id && s.title !== title)) return board;
  return { ...board, scenes: scenes.map(s => s.id === id ? { ...s, title } : s) };
}

export function moveBoardScene(board: Board, id: string, offset: -1 | 1): Board {
  const scenes = board.scenes;
  if (!scenes) return board;
  const from = scenes.findIndex(s => s.id === id);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= scenes.length) return board;
  const ordered = scenes.slice();
  [ordered[from], ordered[to]] = [ordered[to], ordered[from]];
  return { ...board, scenes: ordered };
}

export function removeBoardScene(board: Board, id: string): Board {
  if (!board.scenes?.some(s => s.id === id)) return board;
  const { scenes, ...content } = board;
  const remaining = scenes.filter(s => s.id !== id);
  return remaining.length ? { ...content, scenes: remaining } : content;
}

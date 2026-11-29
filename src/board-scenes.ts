import { minMapFitZoom, uid, world } from './model.ts';
import type { Board, Bounds, Camera, Point } from './model.ts';

export const MAX_SCENE_TITLE = 180;
type View = Pick<Bounds, 'w' | 'h'>;
export type SceneFrameGrip = 'move' | 'nw' | 'ne' | 'sw' | 'se';

export function isSceneRect(value: unknown): value is Bounds {
  if (!value || typeof value !== 'object') return false;
  const { x, y, w, h } = value as Partial<Bounds>;
  const coordinate = (n: unknown): n is number => typeof n === 'number' && Math.abs(n) < 1e13;
  return coordinate(x) && coordinate(y) && coordinate(w) && coordinate(h) &&
    w > 0 && h > 0 && x + w > x && y + h > y && coordinate(x + w) && coordinate(y + h);
}

export function sceneRectBetween(a: Point, b: Point): Bounds | undefined {
  const rect = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
  return isSceneRect(rect) ? rect : undefined;
}

export function dragSceneFrame({ x, y, w, h }: Bounds, grip: SceneFrameGrip, delta: Point, minSize: number): Bounds | undefined {
  if (grip === 'move') {
    const rect = { x: x + delta.x, y: y + delta.y, w, h };
    return isSceneRect(rect) ? rect : undefined;
  }
  const west = grip === 'nw' || grip === 'sw', north = grip === 'nw' || grip === 'ne';
  const minW = Math.min(w, minSize), minH = Math.min(h, minSize);
  const width = Math.max(minW, w + (west ? -delta.x : delta.x));
  const height = Math.max(minH, h + (north ? -delta.y : delta.y));
  const rect = { x: west ? x + (w - width) : x, y: north ? y + (h - height) : y, w: width, h: height };
  return isSceneRect(rect) ? rect : undefined;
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
function containScene({ x, y, w, h }: Bounds, view: View, margin: number, zoomFloor: number): Camera | undefined {
  if (!validView(view)) return;
  const inset = Math.max(0, Math.min(margin, view.w / 4, view.h / 4));
  return {
    x: x + w / 2,
    y: y + h / 2,
    zoom: Math.max(zoomFloor, Math.min(12, (view.w - inset * 2) / w, (view.h - inset * 2) / h)),
  };
}

export function frameScene(rect: Bounds, view: View, margin = 0) {
  return containScene(rect, view, margin, minMapFitZoom);
}

export function framePresentationScene(rect: Bounds, view: View) {
  // Presentation is transient and can zoom out below the saved editor camera's floor.
  return containScene(rect, view, 20, 0);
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

export function updateBoardSceneRect(board: Board, id: string, rect: Bounds): Board {
  const scenes = board.scenes;
  if (!scenes) return board;
  const scene = scenes.find(s => s.id === id);
  if (!scene || !isSceneRect(rect) ||
    (scene.rect.x === rect.x && scene.rect.y === rect.y && scene.rect.w === rect.w && scene.rect.h === rect.h)) return board;
  return { ...board, scenes: scenes.map(s => s.id === id ? { ...s, rect } : s) };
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

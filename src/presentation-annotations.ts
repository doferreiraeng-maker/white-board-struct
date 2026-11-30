import type { Board, Ink } from './model.ts';

export type PresentationTool = 'move' | 'laser' | 'pen' | 'eraser';

export type AnnotationHistory = {
  past: readonly (readonly Ink[])[];
  strokes: readonly Ink[];
};

const maxUndo = 80;

export function createAnnotations(): AnnotationHistory {
  return { past: [], strokes: [] };
}

export function recordAnnotations(history: AnnotationHistory, strokes: readonly Ink[]): AnnotationHistory {
  if (strokes === history.strokes || (!strokes.length && !history.strokes.length)) return history;
  return { past: [...history.past.slice(1 - maxUndo), history.strokes], strokes };
}

export function undoAnnotations(history: AnnotationHistory): AnnotationHistory {
  const strokes = history.past.at(-1);
  return strokes ? { past: history.past.slice(0, -1), strokes } : history;
}

export function appendAnnotations(board: Board, strokes: readonly Ink[]): Board {
  return strokes.length ? { ...board, items: [...board.items, ...strokes] } : board;
}

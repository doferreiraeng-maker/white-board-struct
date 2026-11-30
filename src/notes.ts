import type { Board, Note, NoteInk } from './model.ts';
import { captionLayout } from './text-box.ts';

export const notePapers = {
  yellow: { label: 'Amarela', fill: '#fff1b8', edge: '#c29844' },
  blue: { label: 'Azul-clara', fill: '#dceefb', edge: '#79a8cc' },
  green: { label: 'Verde-clara', fill: '#dff2d8', edge: '#82ab79' },
  pink: { label: 'Rosa', fill: '#fbe2eb', edge: '#c884a1' },
  lilac: { label: 'Lilás', fill: '#efe5fa', edge: '#a98ac6' },
} as const;
export type NotePaper = keyof typeof notePapers;
export const noteTextColor = '#26334b';
export const noteDefaultWidth = 240;
export const noteDefaultSize = 24;
export const noteMinWidth = 120;
export const noteMaxWidth = 2000;
export const noteMaxTextSize = 96;
export const noteMinHeight = 132;
export const noteRadius = 9;
const padding = 16;

export function validNotePaper(value: unknown): value is NotePaper {
  return typeof value === 'string' && Object.hasOwn(notePapers, value);
}

function measureNote({ text, w, size }: Note) {
  const content = { text, width: w - 2 * padding, size, color: noteTextColor };
  const layout = captionLayout(content);
  const textY = padding - Math.min(0, layout.box.y);
  const h = Math.max(noteMinHeight, textY + layout.box.y + layout.box.h + padding);
  return { w, h, textX: padding, textY, content, layout };
}

// Moving, recoloring or grouping a note keeps its ink array and text metrics.
const layouts = new WeakMap<Note['ink'], { text: string; size: number; layout: ReturnType<typeof measureNote> }>();
export function noteLayout(note: Note) {
  const previous = layouts.get(note.ink);
  if (previous?.text === note.text && previous.size === note.size && previous.layout.w === note.w) return previous.layout;
  const layout = measureNote(note);
  layouts.set(note.ink, { text: note.text, size: note.size, layout });
  return layout;
}

// The marks belong to the note, not to a second set of top-level objects.
export function appendNoteInk(board: Board, noteId: string, stroke: NoteInk): Board {
  const note = board.items.find(i => i.id === noteId);
  if (note?.kind !== 'note' || note.locked) return board;
  return { ...board, items: board.items.map(i => i === note ? { ...note, ink: [...note.ink, stroke] } : i) };
}

export function eraseNoteInk(board: Board, targets: ReadonlyMap<string, ReadonlySet<string>>): Board {
  if (!targets.size) return board;
  let changed = false;
  const items = board.items.map(item => {
    if (item.kind !== 'note' || item.locked) return item;
    const ids = targets.get(item.id);
    if (!ids?.size) return item;
    const ink = item.ink.filter(stroke => !ids.has(stroke.id));
    if (ink.length === item.ink.length) return item;
    changed = true;
    return { ...item, ink };
  });
  return changed ? { ...board, items } : board;
}

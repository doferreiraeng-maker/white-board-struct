import type { BoardScene } from './model.ts';

export type PresentationCommand = 'previous' | 'next' | 'first' | 'last' | 'return';

export function presentationCommand(key: string): PresentationCommand | undefined {
  switch (key) {
    case 'ArrowLeft': case 'ArrowUp': case 'PageUp': return 'previous';
    case 'ArrowRight': case 'ArrowDown': case 'PageDown': return 'next';
    case 'Home': return 'first';
    case 'End': return 'last';
    case '0': return 'return';
  }
}

export function presentationStart(scenes: readonly BoardScene[], preferred?: string): string | undefined {
  return (scenes.find(scene => scene.id === preferred) ?? scenes[0])?.id;
}

export function presentationTarget(command: PresentationCommand, index: number, count: number): number | undefined {
  if (!count) return;
  if (command === 'first') return 0;
  if (command === 'last') return count - 1;
  if (index < 0 || index >= count) return;
  const next = index + (command === 'next' ? 1 : command === 'previous' ? -1 : 0);
  return next >= 0 && next < count ? next : undefined;
}

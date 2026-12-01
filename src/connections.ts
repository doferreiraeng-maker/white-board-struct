import type { Board, Edge, Port } from './model.ts';
import { protectedIds } from './groups.ts';
export const ports = { auto: 'Automática', north: 'Norte', east: 'Leste', south: 'Sul', west: 'Oeste' } as const;
export const validPort = (p: unknown): p is Port => typeof p === 'string' && Object.hasOwn(ports, p);
export type Endpoint = 'from' | 'to';
export function connectable(board: Board, from: string, to: string): boolean {
  return from !== to && [from, to].every(id => board.items.some(i => i.id === id && i.kind === 'shape'));
}
export function reconnect(board: Board, id: string, end: Endpoint, shape: string, port: Port): Board {
  const old = board.items.find(i => i.id === id);
  if (old?.kind !== 'edge' || protectedIds(board.items).has(id)) return board;
  const next: Edge = { ...old, [end]: shape, [end === 'from' ? 'fromPort' : 'toPort']: port };
  if (!connectable(board, next.from, next.to) ||
      (old[end] === shape && (old[end === 'from' ? 'fromPort' : 'toPort'] ?? 'auto') === port)) return board;
  return { ...board, items: board.items.map(i => i.id === id ? next : i) };
}

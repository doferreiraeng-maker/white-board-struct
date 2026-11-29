import { colors, defaultMarkerOpacity } from './model.ts';
import type { InkTip } from './model.ts';

export type Preset = {
  id: string;
  name: string;
  tool: 'pen' | 'marker';
  color: string;
  width: number;
  opacity: number;
  tip: InkTip;
};

export const presetStorageKey = 'whiteboard-struct.tool-presets.v1';
export const presetLimit = 30;
export const defaultPresets: Preset[] = [
  { id: 'default-blue', name: 'Caneta azul', tool: 'pen', color: colors[1][1], width: 4, opacity: 1, tip: 'none' },
  { id: 'default-red', name: 'Caneta coral com seta', tool: 'pen', color: colors[5][1], width: 4, opacity: 1, tip: 'arrow' },
  { id: 'default-marker', name: 'Marca-texto âmbar', tool: 'marker', color: colors[4][1], width: 7, opacity: defaultMarkerOpacity, tip: 'none' },
];

export function readPresets(): Preset[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(presetStorageKey) ?? 'null');
    if (Array.isArray(value) && value.length >= 1 && value.length <= presetLimit &&
        value.every(validPreset) && new Set(value.map(p => p.id)).size === value.length) return value;
  } catch { /* local preferences can be unavailable in private or restricted storage */ }
  return defaultPresets;
}
export function savePresets(value: Preset[]): Preset[] {
  try { localStorage.setItem(presetStorageKey, JSON.stringify(value)); } catch { /* continue for this session */ }
  return value;
}
function validPreset(value: unknown): value is Preset {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<Preset>;
  return typeof p.id === 'string' && p.id.length >= 1 && p.id.length <= 80 &&
    typeof p.name === 'string' && p.name.trim().length > 0 && p.name.length <= 50 &&
    (p.tool === 'pen' || p.tool === 'marker') && typeof p.color === 'string' && /^#[a-f\d]{6}$/i.test(p.color) &&
    [2, 4, 7, 12].includes(p.width ?? 0) && typeof p.opacity === 'number' && p.opacity >= 0.05 && p.opacity <= 1 &&
    (p.tip === 'none' || p.tip === 'arrow' || p.tip === 'both');
}

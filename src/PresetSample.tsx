import type { Preset } from './presets';

export function PresetSample({ preset }: { preset: Pick<Preset, 'tool' | 'color' | 'width' | 'opacity' | 'tip'> }) {
  if (preset.tool === 'marker') return <svg className="preset-sample" viewBox="0 0 30 12" aria-hidden="true"><path d="M2 6 Q15 2 28 6" fill="none" stroke={preset.color} strokeWidth={Math.min(9, Math.max(3, preset.width * 4 * 0.3))} opacity={preset.opacity} strokeLinecap="square" /></svg>;
  const arrows = preset.tip === 'both' ? 'M7 3L2 6L7 9M23 3L28 6L23 9' : preset.tip === 'arrow' ? 'M23 3L28 6L23 9' : '';
  return <svg className="preset-sample" viewBox="0 0 30 12" aria-hidden="true"><path d={`M2 6 Q15 2 28 6 ${arrows}`} fill="none" stroke={preset.color} strokeWidth={Math.max(1.5, preset.width / 2.2)} strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

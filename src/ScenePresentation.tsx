import { ChevronLeft, ChevronRight, Minus, Plus, Scan, X } from 'lucide-react';
import type { ReactNode } from 'react';
import type { BoardScene } from './model';
import type { PresentationCommand } from './presentation';
import { LaserButton } from './PresentationLaser';
import { PresentationPreset } from './PresetSample';
import type { Preset } from './presets';
import { IconButton } from './ui';

export function ScenePresentation({ scenes, index, following, favorite, annotations, laser, onLaser, onCommand, onJump, onZoom, onExit }: {
  scenes: readonly BoardScene[];
  index: number;
  following: boolean;
  favorite?: Preset;
  annotations: ReactNode;
  laser: boolean;
  onLaser(): void;
  onCommand(command: PresentationCommand): void;
  onJump(id: string): void;
  onZoom(factor: number): void;
  onExit(): void;
}) {
  const scene = scenes[index];
  return (
    <section className="scene-presentation" aria-label="Apresentação por cenas">
      <div className="presentation-route">
        <IconButton label="Cena anterior" title="Cena anterior (← ou Page Up)"
          disabled={index === 0} onClick={() => onCommand('previous')}><ChevronLeft /></IconButton>
        <IconButton label="Próxima cena" title="Próxima cena (→ ou Page Down)"
          disabled={index === scenes.length - 1} onClick={() => onCommand('next')}><ChevronRight /></IconButton>
        <select aria-label="Índice de cenas" value={scene.id} onChange={e => onJump(e.currentTarget.value)}>
          {scenes.map((s, n) => <option key={s.id} value={s.id}>{n + 1}. {s.title}</option>)}
        </select>
        <span className="presentation-count" aria-hidden="true">{index + 1} / {scenes.length}</span>
        <span className="visually-hidden" role="status">
          Cena {index + 1} de {scenes.length}. {scene.title}.{!following && ' Exploração livre.'}
        </span>
      </div>
      <PresentationPreset preset={favorite} />
      {annotations}
      <div className="presentation-tools">
        {!following && <span className="presentation-exploring">Exploração livre</span>}
        <LaserButton active={laser} onToggle={onLaser} />
        <IconButton label="Voltar à cena atual" title="Voltar à cena atual (0)"
          onClick={() => onCommand('return')}><Scan /></IconButton>
        <IconButton label="Diminuir zoom" onClick={() => onZoom(0.8)}><Minus /></IconButton>
        <IconButton label="Aumentar zoom" onClick={() => onZoom(1.25)}><Plus /></IconButton>
        <button type="button" className="btn outline presentation-leave" onClick={onExit}
          aria-label="Sair da apresentação" title="Sair da apresentação (Esc)">
          <X size={16} /> <span>Sair</span>
        </button>
      </div>
    </section>
  );
}

import { useState } from 'react';
import type { Background, BackgroundStyle } from './background';
import { backgroundLabels, validBackground, visiblePitch } from './background';
import { BoardBackground } from './BoardBackground';
import { Modal } from './ui';

export function BackgroundDialog({ initial, onApply, onClose }: {
  initial: Background; onApply(value: Background): void; onClose(): void;
}) {
  const [draft, setDraft] = useState(initial);
  return <Modal title="Fundo do quadro" onClose={onClose}>
    <form className="preset-form" onSubmit={e => { e.preventDefault(); if (validBackground(draft)) onApply(draft); }}>
      <label>Estilo do fundo<select value={draft.style} onChange={e => setDraft({ ...draft, style: e.target.value as BackgroundStyle })}>
        {Object.entries(backgroundLabels).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>Cor da superfície<input type="color" value={draft.color} onChange={e => setDraft({ ...draft,color:e.target.value })} /></label>
      <label>Passo em unidades do quadro<input type="number" min="4" max="512" step="any" required value={Number.isFinite(draft.step) ? draft.step : ''}
        onChange={e => setDraft({ ...draft,step:e.target.valueAsNumber })} /></label>
      <p>O encaixe usa este passo, mesmo com fundo liso ou linhas ocultadas pelo zoom.</p>
      <svg viewBox="0 0 320 160" width="100%" height="160" role="img" aria-label="Amostra do fundo">
        <BoardBackground background={draft} pitch={visiblePitch(validBackground(draft) ? draft.step : 24,1)} id="background-preview" />
        <text x="22" y="70" fill="#26334b" fontSize="20">Aula · x + y = 10</text>
      </svg>
      <div className="modal-actions"><button type="button" className="btn" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn primary" disabled={!validBackground(draft)}>Aplicar fundo</button></div>
    </form>
  </Modal>;
}

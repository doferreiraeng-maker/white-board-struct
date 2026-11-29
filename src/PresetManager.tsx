import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw } from 'lucide-react';
import type { Brush } from './BoardCanvas';
import { defaultPresets } from './presets';
import type { Preset } from './presets';
import { Modal } from './ui';
import { PresetSample } from './PresetSample';

const fresh = (): Preset => ({ id: crypto.randomUUID(), name: 'Meu favorito', tool: 'pen', color: '#394ad0', width: 4, opacity: 0.35, tip: 'none' });

export function PresetManager({ presets, onChange, onClose, brush, tool }: {
  presets: Preset[];
  onChange: (value: Preset[]) => void;
  onClose: () => void;
  brush: Brush;
  tool: 'pen' | 'marker';
}) {
  const [selected, setSelected] = useState(0);
  const [draft, setDraft] = useState<Preset>(() => presets[0] ?? fresh());
  const [editingExisting, setEditingExisting] = useState(true);
  const update = (next: Partial<Preset>) => setDraft((value) => ({ ...value, ...next }));
  function choose(index: number) {
    setSelected(index);
    setDraft({ ...presets[index] });
    setEditingExisting(true);
  }
  function save() {
    const cleaned = { ...draft, name: draft.name.trim() || 'Meu favorito' };
    onChange(editingExisting ? presets.map((p, index) => index === selected ? cleaned : p) : [...presets, cleaned].slice(0, 30));
    if (!editingExisting) setSelected(presets.length);
    setEditingExisting(true);
  }
  function move(index: number, delta: number) {
    const next = [...presets], target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
    setSelected(target);
    setDraft({ ...next[target] });
  }
  return (
    <Modal title="Estojo de ferramentas" onClose={onClose}>
      <div className="preset-manager">
        <p className="preset-help">Salve combinações pessoais para os próximos traços. Os traços existentes mantêm suas próprias propriedades.</p>
        <div className="preset-layout">
          <div className="preset-list" aria-label="Favoritos salvos">
            {presets.map((p, index) => (
              <div className={'preset-row ' + (selected === index ? 'chosen' : '')} key={p.id}>
                <button className="preset-choice" onClick={() => choose(index)} aria-pressed={selected === index}>
                  <PresetSample preset={p} />
                  <span>{p.name}</span>
                </button>
                <button className="preset-order" aria-label={`Mover ${p.name} para cima`} disabled={!index} onClick={() => move(index, -1)}><ArrowUp size={15} /></button>
                <button className="preset-order" aria-label={`Mover ${p.name} para baixo`} disabled={index === presets.length - 1} onClick={() => move(index, 1)}><ArrowDown size={15} /></button>
              </div>
            ))}
          </div>
          <form className="preset-form" onSubmit={(event) => { event.preventDefault(); save(); }}>
            <label>Nome<input maxLength={50} value={draft.name} onChange={(e) => update({ name: e.target.value })} /></label>
            <label>Ferramenta<select value={draft.tool} onChange={(e) => update({ tool: e.target.value as Preset['tool'] })}><option value="pen">Caneta</option><option value="marker">Marca-texto</option></select></label>
            <label>Cor<input type="color" value={draft.color} onChange={(e) => update({ color: e.target.value })} /></label>
            <label>Espessura<select value={draft.width} onChange={(e) => update({ width: +e.target.value })}>{[2, 4, 7, 12].map((n) => <option value={n} key={n}>{n} px</option>)}</select></label>
            {draft.tool === 'marker' && <label>Opacidade <output>{Math.round(draft.opacity * 100)}%</output><input type="range" min="5" max="80" value={Math.round(draft.opacity * 100)} onChange={(e) => update({ opacity: +e.target.value / 100 })} /></label>}
            {draft.tool === 'pen' && <label>Pontas<select value={draft.tip} onChange={(e) => update({ tip: e.target.value as Preset['tip'] })}><option value="none">Sem seta</option><option value="arrow">Seta na ponta</option><option value="both">Setas nas duas pontas</option></select></label>}
            <div className="preset-actions">
              <button className="btn primary" type="submit">{editingExisting ? 'Salvar favorito' : 'Adicionar favorito'}</button>
              <button className="btn outline" type="button" onClick={() => { setDraft({ ...fresh(), tool, color: brush.color, width: brush.width, opacity: brush.markerOpacity, tip: brush.tip }); setEditingExisting(false); }}><Plus size={15} /> Novo</button>
            </div>
          </form>
        </div>
        <div className="preset-footer">
          <button className="btn outline" onClick={() => { onChange(defaultPresets); setSelected(0); setDraft({ ...defaultPresets[0] }); setEditingExisting(true); }}><RotateCcw size={15} /> Restaurar padrões</button>
          <span>Os 3 primeiros favoritos ficam no acesso rápido.</span>
        </div>
      </div>
    </Modal>
  );
}

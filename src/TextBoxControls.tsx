import { Bold, Italic } from 'lucide-react';
import type { Caption } from './model';
import { clampTextBoxWidth, textBoxMaxWidth, textBoxMinWidth } from './text-box';
import type { TextAlignment, TextBoxStyle } from './text-box';
import { IconButton } from './ui';

export function TextBoxControls({ caption, onChange }: { caption: Caption; onChange(style: TextBoxStyle): void }) {
  const width = caption.width?.toString() ?? '';
  return (
    <div className="text-box-controls" role="group" aria-label="Formatação da caixa de texto">
      <label className="size-select" title="Largura em pixels do quadro. Vazio ajusta ao conteúdo.">
        <span>Largura</span>
        <input key={caption.id + ':' + width} className="text-box-width" type="number" aria-label="Largura da caixa de texto"
          min={textBoxMinWidth} max={textBoxMaxWidth} step="1" placeholder="Auto" defaultValue={width}
          onBlur={e => {
            const input = e.currentTarget;
            if (input.validity.badInput) { input.value = width; return; }
            if (input.value === width) return;
            const next = input.value ? clampTextBoxWidth(input.valueAsNumber) : undefined;
            input.value = next?.toString() ?? '';
            onChange({ width: next });
          }}
          onKeyDown={e => {
            if (e.key !== 'Enter' && e.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'Escape') e.currentTarget.value = width;
            e.currentTarget.blur();
          }} />
      </label>
      <label className="size-select">
        <select aria-label="Alinhamento do texto" title="Alinhamento do texto" value={caption.align ?? 'left'}
          onChange={e => {
            const align = e.currentTarget.value as TextAlignment;
            onChange({ align: align === 'left' ? undefined : align });
          }}>
          <option value="left">Esquerda</option>
          <option value="center">Centro</option>
          <option value="right">Direita</option>
        </select>
      </label>
      <IconButton label="Negrito" active={!!caption.bold} onClick={() => onChange({ bold: caption.bold ? undefined : true })}><Bold /></IconButton>
      <IconButton label="Itálico" active={!!caption.italic} onClick={() => onChange({ italic: caption.italic ? undefined : true })}><Italic /></IconButton>
    </div>
  );
}

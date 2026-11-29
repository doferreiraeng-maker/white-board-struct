import { useRef, useState } from 'react';
import { Hand, Scan } from 'lucide-react';
import { isSceneRect } from './board-scenes';
import type { SceneFrameGrip } from './board-scenes';
import type { Bounds } from './model';
import { IconButton, Modal } from './ui';

const corners = ['nw', 'ne', 'sw', 'se'] as const satisfies readonly SceneFrameGrip[];

export function SceneFrameOutline({ rect, zoom }: { rect: Bounds; zoom: number }) {
  const { x, y, w, h } = rect;
  const hit = 13 / zoom, mark = 4.5 / zoom;
  return (
    <g className="scene-frame-outline" aria-hidden="true">
      <rect data-scene-frame data-scene-grip="move" x={x} y={y} width={w} height={h}
        fill="#167a8018" stroke="#17676d" strokeWidth={1.8 / zoom} strokeDasharray={[6 / zoom, 4 / zoom].join(' ')} />
      {corners.map(grip => {
        const cx = grip.endsWith('e') ? x + w : x, cy = grip.startsWith('s') ? y + h : y;
        return <g key={grip} data-scene-grip={grip}>
          <rect x={cx - hit} y={cy - hit} width={hit * 2} height={hit * 2} fill="transparent" />
          <rect x={cx - mark} y={cy - mark} width={mark * 2} height={mark * 2} rx={1.5 / zoom}
            fill="white" stroke="#17676d" strokeWidth={1.8 / zoom} pointerEvents="none" />
        </g>;
      })}
    </g>
  );
}

export function SceneFrameToolbar({ title, pan, hasFrame, onPan, onFit, onCoordinates, onCancel, onConfirm }: {
  title?: string;
  pan: boolean;
  hasFrame: boolean;
  onPan(): void;
  onFit(): void;
  onCoordinates(): void;
  onCancel(): void;
  onConfirm(): void;
}) {
  const touch = useRef<{ id: number; x: number; y: number; button: HTMLButtonElement } | undefined>(undefined);
  const dispatched = useRef<HTMLButtonElement | undefined>(undefined);
  return (
    <section className="scene-frame-toolbar" aria-label="Edição de moldura">
      <div className="scene-frame-instructions">
        <strong>{title === undefined ? 'Desenhar moldura' : 'Ajustar moldura'}</strong>
        {title !== undefined && <span className="scene-frame-title" title={title}>{title}</span>}
        <p>{pan ? 'Arraste para mover a vista. A moldura fica no lugar.'
          : hasFrame ? 'Arraste os cantos para redimensionar ou o interior para mover a moldura.'
          : 'Arraste entre dois cantos do quadro ou use as coordenadas.'}</p>
      </div>
      <div className="scene-frame-actions" onPointerDown={e => {
        dispatched.current = undefined;
        const button = (e.target as Element).closest('button');
        touch.current = e.pointerType === 'touch' && e.isPrimary && button && !button.disabled
          ? { id: e.pointerId, x: e.clientX, y: e.clientY, button } : undefined;
      }} onPointerCancel={() => { touch.current = undefined; }} onPointerUp={e => {
        const start = touch.current;
        touch.current = undefined;
        if (!start || start.id !== e.pointerId || start.button.disabled ||
            Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10 ||
            document.elementFromPoint(e.clientX, e.clientY)?.closest('button') !== start.button) return;
        // The browser can suppress its synthesized click immediately after a canvas drag.
        dispatched.current = start.button;
        start.button.click();
      }} onClickCapture={e => {
        if (e.detail > 0 && (e.target as Element).closest('button') === dispatched.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}>
        <IconButton label="Mover vista" active={pan} onClick={onPan}><Hand size={18} /></IconButton>
        <IconButton label="Enquadrar moldura" disabled={!hasFrame} onClick={onFit}><Scan size={18} /></IconButton>
        <button type="button" className="btn quiet" onClick={onCoordinates}>Coordenadas</button>
        <button type="button" className="btn outline" onClick={onCancel}>Cancelar</button>
        <button type="button" className="btn primary" disabled={!hasFrame} onClick={onConfirm}>
          {title === undefined ? 'Usar moldura' : 'Aplicar moldura'}
        </button>
      </div>
    </section>
  );
}

const coordinates = [['x', 'X da moldura'], ['y', 'Y da moldura'], ['w', 'Largura da moldura'], ['h', 'Altura da moldura']] as const;
export function SceneFrameCoordinates({ initial, onClose, onSubmit }: {
  initial: Bounds;
  onClose(): void;
  onSubmit(rect: Bounds): void;
}) {
  const [fields, setFields] = useState({ x: String(initial.x), y: String(initial.y), w: String(initial.w), h: String(initial.h) });
  const read = (key: keyof Bounds) => fields[key] === '' ? NaN : Number(fields[key]);
  const rect = { x: read('x'), y: read('y'), w: read('w'), h: read('h') };
  const valid = isSceneRect(rect);
  return (
    <Modal title="Coordenadas da moldura" onClose={onClose}>
      <form className="scene-frame-coordinates" onSubmit={e => {
        e.preventDefault();
        if (valid) onSubmit(rect);
      }}>
        <p>X e Y localizam o canto superior esquerdo em unidades do quadro. Largura e altura devem ser positivas.</p>
        <div>
          {coordinates.map(([key, label]) => (
            <label key={key}>{label}
              <input type="number" step="any" required value={fields[key]}
                onChange={e => setFields({ ...fields, [key]: e.currentTarget.value })} />
            </label>
          ))}
        </div>
        <footer className="modal-buttons">
          <button type="button" className="btn outline" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn primary" disabled={!valid}>Usar coordenadas</button>
        </footer>
      </form>
    </Modal>
  );
}

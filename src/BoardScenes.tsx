import { useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { ChevronDown, ChevronUp, Image as ImageIcon, Pencil, Play, Plus, Scan, Trash2, X } from 'lucide-react';
import { MAX_SCENE_TITLE } from './board-scenes';
import type { Board, BoardScene, Bounds } from './model';
import { createSceneThumbnailRenderer } from './scene';
import { IconButton, Modal } from './ui';

export type ScenePrompt = { kind: 'capture'; rect: Bounds } | { kind: 'rename'; scene: BoardScene };

export function SceneTitleDialog({ prompt, onClose, onSubmit }: {
  prompt: ScenePrompt;
  onClose(): void;
  onSubmit(title: string): void;
}) {
  const [title, setTitle] = useState(prompt.kind === 'rename' ? prompt.scene.title : '');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);
  return (
    <Modal title={prompt.kind === 'capture' ? 'Nova cena' : 'Renomear cena'} onClose={onClose}>
      <form className="copy-form" onSubmit={e => {
        e.preventDefault();
        if (title.trim()) onSubmit(title.trim());
      }}>
        <label htmlFor="board-scene-name">Nome da cena</label>
        <input id="board-scene-name" ref={field} value={title} maxLength={MAX_SCENE_TITLE}
          placeholder="Ex.: Resolução" required onChange={e => setTitle(e.currentTarget.value)} />
        <footer className="modal-buttons">
          <button className="btn outline" type="button" onClick={onClose}>Cancelar</button>
          <button className="btn primary" type="submit" disabled={!title.trim()}>Salvar cena</button>
        </footer>
      </form>
    </Modal>
  );
}

function useVisiblePreviews(panel: RefObject<HTMLElement | null>, scenes: Board['scenes']) {
  const [visible, setVisible] = useState(() => new Set<string>());
  useEffect(() => {
    const root = panel.current;
    if (!root || !scenes?.length) return;
    const targets = root.querySelectorAll<HTMLElement>('[data-scene-preview]');
    const ids = new Set(scenes.map(s => s.id));
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(ids);
      return;
    }
    setVisible(before => {
      const keep = [...before].filter(id => ids.has(id));
      return keep.length === before.size ? before : new Set(keep);
    });
    let active = true;
    const observer = new IntersectionObserver(entries => {
      if (!active) return;
      setVisible(before => {
        const next = new Set(before);
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.scenePreview!;
          if (entry.isIntersecting) next.add(id);
          else next.delete(id);
        }
        return next.size === before.size && [...next].every(id => before.has(id)) ? before : next;
      });
    }, { root, rootMargin: '48px 0px' });
    targets.forEach(target => observer.observe(target));
    return () => { active = false; observer.disconnect(); };
  }, [panel, scenes]);
  return visible;
}

type DrawThumbnail = ReturnType<typeof createSceneThumbnailRenderer>;
function ScenePreviewImage({ rect, draw }: { rect: Bounds; draw: DrawThumbnail }) {
  const [image, setImage] = useState<{ rect: Bounds; draw: DrawThumbnail; url: string }>();
  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    void draw(rect, controller.signal).then(blob => {
      if (!blob || controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setImage({ rect, draw, url });
    }).catch(() => { /* Keep the placeholder if a resource cannot be rendered. */ });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [rect, draw]);

  return image?.rect === rect && image.draw === draw
    ? <img src={image.url} alt="" decoding="async" draggable={false} />
    : <ImageIcon />;
}

export function BoardScenesPanel({ board, selectedSceneId, onClose, onCapture, onDraw, onAdjust, onLocate,
  onPresent, onRename, onMove, onRemove }: {
  board: Board;
  selectedSceneId?: string;
  onClose(): void;
  onCapture(): void;
  onDraw(): void;
  onAdjust(scene: BoardScene): void;
  onLocate(scene: BoardScene): void;
  onPresent(scene: BoardScene): void;
  onRename(scene: BoardScene): void;
  onMove(scene: BoardScene, offset: -1 | 1): void;
  onRemove(scene: BoardScene): void;
}) {
  const scenes = board.scenes ?? [];
  const { items, assets, grid, background } = board;
  const draw = useMemo(() => createSceneThumbnailRenderer({ items, assets, grid, background }), [items, assets, grid, background]);
  const panel = useRef<HTMLElement>(null);
  const visible = useVisiblePreviews(panel, board.scenes);
  const capture = useRef<HTMLButtonElement>(null);
  const locations = useRef(new Map<string, HTMLButtonElement>());
  const focusRow = (id?: string) => requestAnimationFrame(() => {
    (id ? locations.current.get(id) : capture.current)?.focus();
  });
  useEffect(() => { capture.current?.focus({ preventScroll: true }); }, []);
  function move(index: number, offset: -1 | 1) {
    if (!scenes[index + offset]) return;
    onMove(scenes[index], offset);
    focusRow(scenes[index].id);
  }
  return (
    <section className="board-scenes" id="board-scenes" data-scenes-panel ref={panel} aria-labelledby="board-scenes-title"
      onKeyDown={e => {
        const editorShortcut = (e.ctrlKey || e.metaKey) && ['s', 'z', 'y'].includes(e.key.toLowerCase());
        if (!editorShortcut) e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      }}>
      <header>
        <h2 id="board-scenes-title">Cenas do quadro</h2>
        <IconButton label="Fechar cenas" onClick={onClose}><X /></IconButton>
      </header>
      <p>Enquadre um trecho do quadro e capture a vista atual.</p>
      <button className="btn outline scene-capture" type="button" ref={capture} onClick={onCapture}>
        <Plus /> Capturar vista atual
      </button>
      <button className="btn quiet scene-draw" type="button" onClick={onDraw}><Scan /> Desenhar moldura</button>
      {scenes.length ? (
        <ol className="board-scene-list" aria-label="Roteiro de cenas">
          {scenes.map((s, index) => (
            <li key={s.id} className="board-scene-row">
              <button className="scene-locate" type="button" aria-label={'Ir para cena ' + s.title}
                aria-current={s.id === selectedSceneId ? 'location' : undefined}
                aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" title={s.title} ref={element => {
                  if (element) locations.current.set(s.id, element);
                  else locations.current.delete(s.id);
                }} onClick={() => onLocate(s)} onKeyDown={e => {
                  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
                  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                    e.preventDefault();
                    move(index, e.key === 'ArrowUp' ? -1 : 1);
                  }
                }}>
                <span className="scene-preview" data-scene-preview={s.id} aria-hidden="true">
                  {visible.has(s.id) ? <ScenePreviewImage rect={s.rect} draw={draw} /> : <ImageIcon />}
                </span>
                <span className="scene-number" aria-hidden="true">{index + 1}</span>
                <span className="scene-title">{s.title}</span>
              </button>
              <span className="scene-actions">
                <IconButton label={'Apresentar a partir de ' + s.title} onClick={() => onPresent(s)}><Play /></IconButton>
                <IconButton label={'Ajustar moldura de ' + s.title} onClick={() => onAdjust(s)}><Scan /></IconButton>
                <IconButton label={'Renomear cena ' + s.title} onClick={() => onRename(s)}><Pencil /></IconButton>
                <IconButton label={'Subir cena ' + s.title} disabled={index === 0} onClick={() => move(index, -1)}>
                  <ChevronUp />
                </IconButton>
                <IconButton label={'Descer cena ' + s.title} disabled={index === scenes.length - 1} onClick={() => move(index, 1)}>
                  <ChevronDown />
                </IconButton>
                <IconButton label={'Excluir cena ' + s.title} onClick={() => {
                  onRemove(s);
                  focusRow((scenes[index + 1] ?? scenes[index - 1])?.id);
                }}><Trash2 /></IconButton>
              </span>
            </li>
          ))}
        </ol>
      ) : <p className="scene-empty">Nenhuma cena criada.</p>}
    </section>
  );
}

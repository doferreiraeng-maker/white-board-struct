import { useMemo, useState } from 'react';
import { contentBounds, layoutMindMap, uid } from './model';
import type { Board, MindMap, Point } from './model';
import { topicCenter } from './map-branches';
import { topicPath } from './map-visibility';
import { attachMap, detachBranch, placementNames, positionBranch } from './map-placement';
import type { PlacementAction } from './map-placement';
import { Scene } from './scene';
import { Modal } from './ui';

export function BranchPlacementDialog({ board, map, topicId, action, onApply, onClose }: {
  board: Board; map: MindMap; topicId: string; action: PlacementAction;
  onApply(next: Board, mapId: string): void; onClose(): void;
}) {
  const [newId] = useState(uid);
  const center = useMemo(() => topicCenter(map, topicId), [map, topicId]);
  const boardBox = useMemo(() => contentBounds(board.items)!, [board]);
  const [initial] = useState(() => {
    if (action !== 'detach') return center;
    const atOrigin = detachBranch(board, map, topicId, newId, { x: 0, y: 0 });
    const local = layoutMindMap(atOrigin.items.at(-1) as MindMap).box;
    return { x: boardBox.x + boardBox.w + 64 - local.x, y: map.y + center.y };
  });
  const [x, setX] = useState(String(initial.x)), [y, setY] = useState(String(initial.y));
  const targets = board.items.filter((i): i is MindMap => i.kind === 'mind-map' && !i.locked && i.id !== map.id);
  const [targetId, setTargetId] = useState(targets[0]?.id ?? '');
  const target = targets.find(t => t.id === targetId);
  const [parentId, setParentId] = useState(target?.rootId ?? '');
  const [before, setBefore] = useState('');
  const resultId = action === 'detach' ? newId : action === 'attach' ? targetId : map.id;
  const preview = useMemo(() => {
    const at = { x: x.trim() ? Number(x) : NaN, y: y.trim() ? Number(y) : NaN };
    try {
      if (action === 'detach') return { board: detachBranch(board, map, topicId, newId, at) };
      if (action === 'attach') return { board: attachMap(board, map, targetId, parentId, before) };
      return { board: positionBranch(board, map, topicId, action === 'pin' ? at : undefined) };
    } catch (error) { return { error: error instanceof Error ? error.message : String(error) }; }
  }, [board, map, topicId, action, x, y, targetId, parentId, before, newId]);
  const shown = preview.board ?? board;
  const placed = shown.items.find(i => i.id === resultId);
  const node = placed?.kind === 'mind-map' ? layoutMindMap(placed).nodes.find(n => n.topic.id === topicId) : undefined;
  const box = contentBounds(shown.items)!;
  const left = Math.min(boardBox.x, box.x) - 90, top = Math.min(boardBox.y, box.y) - 90;
  const width = Math.max(boardBox.x + boardBox.w, box.x + box.w) + 90 - left;
  const height = Math.max(boardBox.y + boardBox.h, box.y + box.h) + 90 - top;
  const positional = action === 'pin' || action === 'detach';
  function choose(at: Point) {
    setX(String(Math.round(at.x - (action === 'pin' ? map.x : 0))));
    setY(String(Math.round(at.y - (action === 'pin' ? map.y : 0))));
  }
  return <Modal title={placementNames[action]} onClose={onClose}>
    <form className="branch-placement" onSubmit={event => {
      event.preventDefault();
      if (preview.board) onApply(preview.board, resultId);
    }}>
      {positional && <>
        <p>{action === 'pin' ? 'Clique na prévia ou informe o centro do ramo em relação à raiz. A ligação com o pai será mantida.'
          : 'Clique na prévia ou informe onde colocar a raiz do novo mapa no quadro.'}</p>
        <div className="placement-coordinates">
          <label>X <input type="number" step="any" required value={x} onChange={e => setX(e.target.value)} /></label>
          <label>Y <input type="number" step="any" required value={y} onChange={e => setY(e.target.value)} /></label>
        </div>
      </>}
      {action === 'attach' && <>
        <label>Mapa de destino<select value={targetId} onChange={e => {
          const id = e.target.value;
          setTargetId(id); setParentId(targets.find(t => t.id === id)!.rootId); setBefore('');
        }}>{targets.map(m => <option key={m.id} value={m.id}>{m.topics.find(t => t.id === m.rootId)?.label}</option>)}</select></label>
        <label>Tópico de destino<select value={parentId} onChange={e => { setParentId(e.target.value); setBefore(''); }}>
          {target?.topics.map(t => <option key={t.id} value={t.id}>{topicPath(target, t.id).map(p => p.label).join(' › ')}</option>)}
        </select></label>
        <label>Ordem entre irmãos<select value={before} onChange={e => setBefore(e.target.value)}>
          <option value="">No final</option>
          {target?.topics.filter(t => t.parentId === parentId).map(t => <option key={t.id} value={t.id}>Antes de {t.label}</option>)}
        </select></label>
      </>}
      {action === 'unpin' && <p>O ramo voltará à posição calculada para a disposição atual.</p>}
      <svg className={'placement-preview' + (positional ? ' positional' : '')} role="img" aria-label={'Prévia — ' + placementNames[action]}
        viewBox={`${left} ${top} ${width} ${height}`} onClick={event => {
          if (!positional) return;
          const matrix = event.currentTarget.getScreenCTM();
          if (matrix) choose(new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()));
        }}>
        <Scene board={shown} interactive={false} />
        {node && placed?.kind === 'mind-map' && <rect x={placed.x + node.x - 4} y={placed.y + node.y - 4}
          width={node.w + 8} height={node.h + 8} rx="8" fill="none" stroke="#394ad0" strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />}
      </svg>
      {preview.error && <p role="alert">{preview.error}</p>}
      <div className="modal-actions">
        <button className="btn outline" type="button" onClick={onClose}>Cancelar</button>
        <button className="btn primary" type="submit" disabled={!preview.board}>{placementNames[action]}</button>
      </div>
    </form>
  </Modal>;
}

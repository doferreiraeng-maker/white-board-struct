import { Eraser, Hand, PenLine, Trash2, Undo2 } from 'lucide-react';
import type { PresentationTool } from './presentation-annotations';
import { IconButton, Modal } from './ui';

export function AnnotationControls({ tool, canUndo, hasInk, onTool, onUndo, onClear }: {
  tool: PresentationTool;
  canUndo: boolean;
  hasInk: boolean;
  onTool(tool: PresentationTool): void;
  onUndo(): void;
  onClear(): void;
}) {
  return (
    <div className="presentation-annotation-tools" role="group" aria-label="Anotações da sessão">
      <span aria-hidden="true">Anotações</span>
      <IconButton label="Mover na apresentação" title="Mover na apresentação (H)" aria-keyshortcuts="H"
        active={tool === 'move'} onClick={() => onTool('move')}><Hand /></IconButton>
      <IconButton label="Caneta da apresentação" title="Caneta da apresentação (P)" aria-keyshortcuts="P"
        active={tool === 'pen'} onClick={() => onTool('pen')}><PenLine /></IconButton>
      <IconButton label="Borracha da apresentação" title="Apagar traços da sessão (E)" aria-keyshortcuts="E"
        active={tool === 'eraser'} onClick={() => onTool('eraser')}><Eraser /></IconButton>
      <IconButton label="Desfazer anotação" title="Desfazer na sessão (Ctrl+Z)" aria-keyshortcuts="Control+Z Meta+Z"
        disabled={!canUndo} onClick={onUndo}><Undo2 /></IconButton>
      <IconButton label="Limpar anotações da sessão" title="Limpar anotações de todas as cenas desta sessão (reversível)"
        disabled={!hasInk} onClick={onClear}><Trash2 /></IconButton>
    </div>
  );
}

export function AnnotationExitDialog({ count, error, onReturn, onDiscard, onKeep }: {
  count: number;
  error?: string;
  onReturn(): void;
  onDiscard(): void;
  onKeep(): void;
}) {
  return (
    <Modal title="Guardar anotações da apresentação?" descriptionId="annotation-exit-help" onClose={onReturn}>
      <p id="annotation-exit-help">
        {count === 1 ? 'Há 1 traço nesta sessão.' : `Há ${count} traços nesta sessão.`}{' '}
        Você pode guardar os traços no quadro em um passo reversível ou voltar para apagar os que não quer guardar.
      </p>
      {error && <p className="annotation-exit-error" role="alert">{error}</p>}
      <div className="modal-buttons">
        <button type="button" className="btn outline" autoFocus onClick={onReturn}>Voltar à apresentação</button>
        <button type="button" className="btn outline" onClick={onDiscard}>Descartar</button>
        <button type="button" className="btn primary" onClick={onKeep}>Incorporar ao quadro</button>
      </div>
    </Modal>
  );
}

import { useMemo, useState } from 'react';
import { inferIndentWidth, parseOutline } from './map-outline';
import type { OutlineRow } from './map-outline';
import { MAX_MIND_MAP_LABEL } from './model';
import { Modal, errorMessage } from './ui';

export function OutlinePasteDialog({ text, destination, capacity, onImport, onClose }: {
  text: string; destination?: string; capacity: number;
  onImport(rows: OutlineRow[], title: string): void; onClose(): void;
}) {
  const [source, setSource] = useState(text);
  const [indent, setIndent] = useState<number>();
  const [title, setTitle] = useState('Roteiro de aula');
  const [error, setError] = useState('');
  const width = useMemo(() => indent ?? inferIndentWidth(source), [indent, source]);
  const { rows, issues, overLimit } = useMemo(() => parseOutline(source, width), [source, width]);
  const tooMany = overLimit || rows.length > capacity;
  const ready = rows.length > 0 && !tooMany && !issues.length && (!!destination || !!title.trim());
  const previewIssues = issues.slice(0, 6);

  return <Modal title="Importar roteiro" onClose={onClose} descriptionId="outline-import-help">
    <form className="outline-import" onSubmit={e => {
      e.preventDefault();
      if (ready) {
        try { onImport(rows, title.trim()); } catch (e) { setError(errorMessage(e)); }
      }
    }}>
      {destination ? <p>Adicionar subtópicos em <strong>{destination}</strong>.</p> :
        <label>Título do novo mapa<input value={title} maxLength={MAX_MIND_MAP_LABEL} onChange={e => setTitle(e.target.value)} /></label>}
      <p id="outline-import-help">Use uma linha por tópico. Indente os subtópicos com tabulações ou grupos de espaços. Linhas em branco são ignoradas.</p>
      <label>Espaços por nível<select value={width} onChange={e => { setIndent(+e.target.value); setError(''); }}>
        {[1, 2, 3, 4, 8].map(n => <option key={n} value={n}>{n}</option>)}
      </select></label>
      <label>Texto do roteiro
        <textarea rows={5} value={source} onChange={e => { setSource(e.target.value); setError(''); }}
          aria-describedby="outline-import-help" autoFocus spellCheck={false} style={{ tabSize: width }} />
      </label>
      {issues.length > 0 && <div className="outline-problems" role="alert">
        <p>Ajuste o texto ou os espaços por nível para importar.</p>
        <ul>{previewIssues.map((issue, n) => <li key={n}>Linha {issue.line} · {issue.message}</li>)}</ul>
        {issues.length > previewIssues.length && <p>Mais {issues.length - previewIssues.length} ajustes pendentes.</p>}
      </div>}
      {tooMany && <p role="alert">Há espaço para {capacity} tópicos neste mapa. Reduza o roteiro para continuar.</p>}
      {error && <p role="alert">{error}</p>}
      {rows.length > 0 && <>
        <h3>Prévia da hierarquia</h3>
        <ol className="outline-preview" aria-label="Prévia da hierarquia">
          {rows.map((row, n) => <li key={n} data-level={row.depth + 1}
            style={{ paddingInlineStart: `min(${8 + row.depth * 18}px, 38%)` }}>
            <span className="visually-hidden">Nível {row.depth + 1}, </span>{row.label}
          </li>)}
        </ol>
      </>}
      <footer className="modal-buttons">
        <button type="button" className="btn secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn primary" disabled={!ready}>Importar {rows.length === 1 ? '1 tópico' : `${rows.length} tópicos`}</button>
      </footer>
    </form>
  </Modal>;
}

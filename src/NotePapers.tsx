import { Check } from 'lucide-react';
import { notePapers } from './notes';
import type { NotePaper } from './notes';

export function NotePapers({ inserting, value, onChange }: { inserting: boolean; value: NotePaper; onChange(paper: NotePaper): void }) {
  return (
    <div className="note-papers" role="group" aria-label={inserting ? 'Cor do papel da próxima nota' : 'Cor do papel da nota'}>
      {(Object.keys(notePapers) as NotePaper[]).map(paper => {
        const { fill, edge, label } = notePapers[paper];
        return (
          <button key={paper} type="button" className="note-paper-swatch" aria-label={`Nota ${label.toLowerCase()}`}
            title={label} aria-pressed={value === paper} style={{ backgroundColor: fill, borderColor: edge }}
            onClick={() => onChange(paper)}>
            {value === paper && <Check size={13} />}
          </button>
        );
      })}
    </div>
  );
}

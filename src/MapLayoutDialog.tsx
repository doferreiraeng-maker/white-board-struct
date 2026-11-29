import { layoutMindMap } from './model';
import type { BranchLayout, MapLayoutMode, MindMap } from './model';
import { Modal } from './ui';

const names = { radial: 'Mapa radial', org: 'Organograma', list: 'Lista vertical' } as const;
const modes = ['radial', 'org', 'list'] as const;
const sample: MindMap = {
  kind: 'mind-map', id: 'preview', rootId: 'a', x: 0, y: 0,
  topics: [
    { id: 'a', parentId: null, label: 'A' },
    { id: 'b', parentId: 'a', label: 'B', side: 'right' },
    { id: 'c', parentId: 'a', label: 'C', side: 'left' },
    { id: 'd', parentId: 'b', label: 'D' },
  ],
};

function Preview({ mode }: { mode: MapLayoutMode }) {
  const { nodes, links, box } = layoutMindMap({ ...sample, layoutMode: mode });
  return <svg aria-hidden="true" width="76" height="42"
    viewBox={`${box.x - 8} ${box.y - 8} ${box.w + 16} ${box.h + 16}`}>
    {links.map(link => <path key={link.id} d={link.path} fill="none" stroke="currentColor" strokeWidth="5" />)}
    {nodes.map(n => <rect key={n.topic.id} x={n.x} y={n.y} width={n.w} height={n.h} rx="7"
      fill={n.level === 1 ? 'currentColor' : '#dce1ff'} stroke="currentColor" strokeWidth="4" />)}
  </svg>;
}

export function MapLayoutDialog({ map, topicId, onChange, onClose }: {
  map: MindMap; topicId: string; onChange(next: MindMap): void; onClose(): void;
}) {
  const mode = map.layoutMode ?? 'radial';
  const topic = map.topics.find(t => t.id === topicId)!;
  function setBranch(layoutMode?: BranchLayout) {
    if (topic.layoutMode !== layoutMode)
      onChange({ ...map, topics: map.topics.map(t => t.id === topicId ? { ...t, layoutMode } : t) });
  }
  return <Modal title="Disposição do mapa" onClose={onClose}>
    <fieldset className="map-layout-options"><legend>Mapa inteiro</legend>
      {modes.map(m => <button type="button" key={m} aria-pressed={mode === m}
        onClick={() => mode !== m && onChange({ ...map, layoutMode: m })}>
        <Preview mode={m} />{names[m]}
      </button>)}
    </fieldset>
    {topicId !== map.rootId && mode !== 'radial' && <fieldset className="map-layout-options">
      <legend>Ramo «{topic.label}»</legend>
      <button type="button" aria-pressed={!topic.layoutMode} onClick={() => setBranch()}>Herdar disposição</button>
      {(['org', 'list'] as const).map(m => <button type="button" key={m}
        aria-pressed={topic.layoutMode === m} onClick={() => setBranch(m)}>
        <Preview mode={m} />{names[m]}
      </button>)}
    </fieldset>}
  </Modal>;
}

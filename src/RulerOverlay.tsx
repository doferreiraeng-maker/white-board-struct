import { useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Point } from './model';
import { rulerAngle, rulerLength } from './ruler';
import type { Ruler } from './ruler';

export function RulerOverlay({ ruler, zoom, toWorld, onChange }: {
  ruler: Ruler; zoom: number; toWorld(p: Point): Point; onChange(r: Ruler): void;
}) {
  const drag = useRef<{ id: number; original: Ruler; start: Point; rotate: boolean; offset: number } | undefined>(undefined);
  const down = (e: ReactPointerEvent<SVGCircleElement>, rotate: boolean) => {
    e.stopPropagation(); e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    const start = toWorld({ x: e.clientX, y: e.clientY });
    const offset = ruler.angle - Math.atan2(start.y - ruler.y, start.x - ruler.x) * 180 / Math.PI;
    drag.current = { id: e.pointerId, original: ruler, start, rotate, offset };
  };
  const move = (e: ReactPointerEvent<SVGCircleElement>) => {
    e.stopPropagation(); const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    const at = toWorld({ x: e.clientX, y: e.clientY });
    onChange(g.rotate ? { ...g.original, angle: rulerAngle(Math.atan2(at.y - g.original.y, at.x - g.original.x) * 180 / Math.PI + g.offset, ruler.snap) }
      : { ...g.original, x: g.original.x + at.x - g.start.x, y: g.original.y + at.y - g.start.y });
  };
  return <g data-ruler="" transform={`translate(${ruler.x} ${ruler.y}) rotate(${ruler.angle})`}>
    <g pointerEvents="none" aria-hidden="true">
      <rect x="0" y={-42 / zoom} width={rulerLength} height={42 / zoom} fill="#e5eaf3b3" />
      <line x1="0" y1="0" x2={rulerLength} y2="0" stroke="#a71953" strokeWidth={2 / zoom} />
      {Array.from({ length: 37 }, (_, i) => <g key={i}>
        <line x1={i * 10} x2={i * 10} y1="0" y2={-(i % 5 ? 7 : 14) / zoom} stroke="#536178" strokeWidth={1 / zoom} />
        {i % 5 === 0 && <text x={i * 10 + 3 / zoom} y={-19 / zoom} fontSize={10 / zoom} fill="#26334b">{i * 10}</text>}
      </g>)}
    </g>
    {[false, true].map(rotate => <circle key={String(rotate)} cx={rotate ? rulerLength : 0} cy={-30 / zoom} r={9 / zoom}
      fill="white" stroke="#a71953" strokeWidth={2 / zoom} role="button" tabIndex={0}
      aria-label={rotate ? 'Girar régua' : 'Mover régua'}
      onPointerDown={e => down(e, rotate)} onPointerMove={move}
      onPointerUp={e => { e.stopPropagation(); drag.current = undefined; }}
      onPointerCancel={e => { e.stopPropagation(); if (drag.current) onChange(drag.current.original); drag.current = undefined; }}
      onKeyDown={e => {
        if (e.key === 'Escape' && drag.current) { e.stopPropagation(); onChange(drag.current.original); drag.current = undefined; }
        if (!e.key.startsWith('Arrow')) return;
        e.preventDefault();e.stopPropagation();
        const sign = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 1;
        if (rotate) onChange({ ...ruler, angle: rulerAngle(ruler.angle + sign * (ruler.snap || e.shiftKey ? 15 : 1), ruler.snap) });
        else onChange({ ...ruler, x: ruler.x + (e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0) * (e.shiftKey ? 10 : 1),
          y: ruler.y + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0) * (e.shiftKey ? 10 : 1) });
      }} />)}
  </g>;
}

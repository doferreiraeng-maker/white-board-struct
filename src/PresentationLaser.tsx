import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { MousePointer2 } from 'lucide-react';
import { laserFrame, laserPointMs, recordLaserSample } from './laser';
import type { LaserFrame, LaserSample } from './laser';
import type { Camera } from './model';
import { IconButton } from './ui';

export function LaserButton({ active, onToggle }: { active: boolean; onToggle(): void }) {
  return (
    <IconButton label="Apontador laser" title="Apontador laser (L)" aria-keyshortcuts="L" className="presentation-laser-button"
      active={active} onClick={onToggle}><MousePointer2 /></IconButton>
  );
}

export function PresentationLaser({ surface, sceneId, camera, onDeactivate }: {
  surface: RefObject<HTMLDivElement | null>;
  sceneId?: string;
  camera: Camera;
  onDeactivate(): void;
}) {
  const [frame, setFrame] = useState<LaserFrame>();
  const reset = useRef<() => void>(() => {});

  useLayoutEffect(() => reset.current(), [sceneId, camera.x, camera.y, camera.zoom]);
  useEffect(() => {
    const surfaceElement = surface.current;
    const drawing = surfaceElement?.querySelector<SVGSVGElement>('svg.drawing');
    if (!surfaceElement || !drawing) return;
    const layer = surfaceElement, board = drawing;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let samples: LaserSample[] = [];
    let animation: number | undefined, timeout: number | undefined, contact: number | undefined;

    function stopClock() {
      if (animation !== undefined) cancelAnimationFrame(animation);
      if (timeout !== undefined) window.clearTimeout(timeout);
      animation = timeout = undefined;
      samples = [];
    }
    function clear() {
      stopClock();
      setFrame(undefined);
    }
    function releaseContact() {
      const id = contact;
      contact = undefined;
      if (id !== undefined && board.hasPointerCapture(id)) board.releasePointerCapture(id);
    }
    function paint(time: number) {
      animation = undefined;
      const visible = laserFrame(samples, time, false);
      setFrame(visible);
      if (visible) animation = requestAnimationFrame(paint);
      else samples = [];
    }
    function point(event: PointerEvent) {
      const rect = layer.getBoundingClientRect();
      const x = event.clientX - rect.left, y = event.clientY - rect.top;
      if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) {
        clear();
        return;
      }
      const time = performance.now(), reduced = preference.matches;
      samples = recordLaserSample(samples, { x, y, time }, reduced);
      if (reduced) {
        setFrame(laserFrame(samples, time, true));
        if (timeout !== undefined) window.clearTimeout(timeout);
        timeout = window.setTimeout(clear, laserPointMs);
      } else if (animation === undefined) animation = requestAnimationFrame(paint);
    }
    function down(event: PointerEvent) {
      if (event.button === 1) {
        releaseContact();
        clear(); // The board still handles middle-button pan.
        return;
      }
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.isPrimary || contact !== undefined) return;
      contact = event.pointerId;
      board.setPointerCapture(event.pointerId);
      point(event);
    }
    function move(event: PointerEvent) {
      if (!event.isPrimary || (event.buttons & ~1) || (contact !== undefined && contact !== event.pointerId) ||
          (event.pointerType === 'touch' && contact !== event.pointerId)) return;
      point(event);
    }
    function up(event: PointerEvent) {
      if (contact !== event.pointerId) return;
      point(event);
      releaseContact();
    }
    function cancel(event: PointerEvent) {
      if (contact !== event.pointerId) return;
      releaseContact();
      clear();
    }
    function leave(event: PointerEvent) {
      if (event.pointerType === 'mouse' && contact === undefined) clear();
    }
    function resetInput() {
      releaseContact();
      clear();
    }
    function deactivate() {
      resetInput();
      onDeactivate();
    }
    function visibility() {
      if (document.hidden) deactivate();
    }
    let w = layer.clientWidth, h = layer.clientHeight;
    const resize = new ResizeObserver(() => {
      if (w === layer.clientWidth && h === layer.clientHeight) return;
      w = layer.clientWidth;
      h = layer.clientHeight;
      clear();
    });
    resize.observe(layer);
    reset.current = resetInput;
    // Listen before the drawing surface treats a primary press as pan.
    board.addEventListener('pointerdown', down, true);
    board.addEventListener('pointermove', move);
    board.addEventListener('pointerup', up);
    board.addEventListener('pointercancel', cancel);
    board.addEventListener('lostpointercapture', cancel);
    board.addEventListener('pointerleave', leave);
    preference.addEventListener('change', clear);
    window.addEventListener('blur', deactivate);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      reset.current = () => {};
      resize.disconnect();
      board.removeEventListener('pointerdown', down, true);
      board.removeEventListener('pointermove', move);
      board.removeEventListener('pointerup', up);
      board.removeEventListener('pointercancel', cancel);
      board.removeEventListener('lostpointercapture', cancel);
      board.removeEventListener('pointerleave', leave);
      preference.removeEventListener('change', clear);
      window.removeEventListener('blur', deactivate);
      document.removeEventListener('visibilitychange', visibility);
      releaseContact();
      stopClock();
    };
  }, [surface, onDeactivate]);

  return (
    <svg className="presentation-laser-layer" aria-hidden="true" focusable="false">
      {frame?.segments.map(({ from, to, opacity }, n) => (
        <g key={n} opacity={opacity} strokeLinecap="round" data-laser-segment>
          <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#fff" strokeWidth="7" />
          <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#161820" strokeWidth="5" />
          <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#ff4657" strokeWidth="3" />
        </g>
      ))}
      {frame && <g transform={'translate(' + frame.point.x + ' ' + frame.point.y + ')'} opacity={frame.opacity}>
        <circle r="9" fill="#fff" />
        <circle r="7" fill="#161820" />
        <circle r="5" fill="#ff4657" data-laser-point />
      </g>}
    </svg>
  );
}

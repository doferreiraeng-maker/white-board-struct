import type { Background } from './background';

export function BoardBackground({ background, pitch, x = 0, y = 0, id = 'board-background' }: {
  background: Background; pitch: number; x?: number; y?: number; id?: string;
}) {
  return <svg width="100%" height="100%" pointerEvents="none" aria-hidden="true" data-background={background.style}>
    <rect width="100%" height="100%" fill={background.color} />
    {background.style !== 'plain' && <>
      <defs><pattern id={id} x={x} y={y} width={pitch} height={pitch} patternUnits="userSpaceOnUse">
        {background.style === 'dotted' ? [0, pitch].flatMap(cx => [0, pitch].map(cy =>
          <circle key={`${cx}:${cy}`} cx={cx} cy={cy} r="1" fill="#9299a8" />)) :
          <path d={background.style === 'ruled' ? `M0 0H${pitch} M0 ${pitch}H${pitch}` : `M0 ${pitch}V0H${pitch}V${pitch}Z`}
            stroke="#9299a8" strokeWidth="1" fill="none" />}
      </pattern></defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </>}
  </svg>;
}

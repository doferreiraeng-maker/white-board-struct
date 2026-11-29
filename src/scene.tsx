import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Asset, Board, Bounds, Figure, Item, MindMap, Point } from './model';
import { bounds, edges, inkOpacity, inkTipData, labelLines, layoutMindMap, mindMapChildren, paintedInkBounds, pathData, topicFontSize, topicLineHeight } from './model';
import { imageTypes, MAX_IMAGE, validImage } from './archive';
import { scenePreviewFrame } from './png-size';
import type { PngFrame } from './png-size';

export const boardPaper = '#fefefd';
export const boardGrid = { size: 24, center: 1.5, radius: 1, color: '#d5d7de' };
const shapeStroke = 2.5;
const edgeStroke = 2.6;
const mapLinkStroke = 2.5;
const captionBaseline = (size: number, line: number) => size * (0.92 + line * 1.25);
const shapeBaseline = (height: number, lines: number, line: number) => height / 2 + (line - (lines - 1) / 2) * 22 + 6;

function useImages(assets: Board['assets']) {
  const cache = useRef(new Map<string, { asset: Asset; url: string }>());
  const [urls, setUrls] = useState<Record<string, string>>({});
  useLayoutEffect(() => {
    for (const [key, r] of cache.current)
      if (assets[key] !== r.asset) {
        URL.revokeObjectURL(r.url);
        cache.current.delete(key);
      }
    for (const [key, a] of Object.entries(assets))
      if (!cache.current.has(key))
        cache.current.set(key, {
          asset: a,
          url: URL.createObjectURL(new Blob([a.bytes], { type: a.mime })),
        });
    setUrls(Object.fromEntries([...cache.current].map(([k, r]) => [k, r.url])));
  }, [assets]);
  useEffect(
    () => () => {
      for (const r of cache.current.values()) URL.revokeObjectURL(r.url);
      cache.current.clear();
    },
    [],
  );
  return urls;
}
function figureFill(color: string) {
  const c = [1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * 0.13 + 255 * 0.87));
  return `rgb(${c.join(',')})`;
}
export const shapeText = (i: Figure) =>
  labelLines(i.label, i.w * (i.shape === 'decision' ? 0.65 : 0.85), 18);
const mapInk = '#394ad0';
const mapLink = '#6875bc';
const topicBaseline = (height: number, lines: number, n: number) =>
  height / 2 + (n - (lines - 1) / 2) * topicLineHeight + 5;

function MindMapGlyph({ map, activeTopic, interactive }: {
  map: MindMap; activeTopic?: string; interactive?: boolean;
}) {
  const { nodes, links } = layoutMindMap(map);
  const children = mindMapChildren(map);
  const counts = new Map<string, number>();
  function count(id: string): number {
    const total = (children.get(id) ?? []).reduce((n, child) => n + 1 + count(child.id), 0);
    counts.set(id, total);
    return total;
  }
  count(map.rootId);
  return (
    <g
      data-item={map.id} data-kind="mind-map" data-group={map.group} data-locked={map.locked || undefined}
      transform={`translate(${map.x} ${map.y})`}
      role={interactive ? 'tree' : undefined}
      aria-label={interactive ? `Mapa mental: ${nodes[0].topic.label}` : undefined}
      aria-describedby={interactive ? 'mind-map-keyboard-help' : undefined}
    >
      {links.map(({ id, path, offset }) => (
        <g key={id} fill="none" transform={offset ? `translate(${offset.x} ${offset.y})` : undefined}>
          <path d={path} stroke="transparent" strokeWidth="14" />
          <path d={path} stroke={mapLink} strokeWidth={mapLinkStroke} />
        </g>
      ))}
      {nodes.map(({ topic, x, y, w, h, level, lines }) => {
        const root = topic.id === map.rootId, active = topic.id === activeTopic;
        const siblings = topic.parentId === null ? undefined : children.get(topic.parentId);
        return (
          <g
            key={topic.id}
            data-topic={topic.id}
            data-topic-active={active || undefined}
            transform={`translate(${x} ${y})`}
            role={interactive ? 'treeitem' : 'img'}
            aria-label={topic.label}
            tabIndex={interactive ? (topic.id === (activeTopic ?? map.rootId) ? 0 : -1) : undefined}
            aria-expanded={interactive && children.has(topic.id) ? !topic.collapsed : undefined}
            aria-description={topic.collapsed ? `${counts.get(topic.id)} descendentes ocultos` : undefined}
            aria-level={interactive ? level : undefined}
            aria-selected={interactive ? active : undefined}
            aria-posinset={interactive ? (siblings?.findIndex(sibling => sibling.id === topic.id) ?? 0) + 1 : undefined}
            aria-setsize={interactive ? siblings?.length ?? 1 : undefined}
          >
            <title>{topic.label}</title>
            <rect
              width={w} height={h} rx={12}
              fill={root ? mapInk : '#eef0ff'}
              stroke={active ? '#26334b' : mapInk}
              strokeWidth={active ? 3 : 1.5}
            />
            <text
              fill={root ? '#fff' : '#26334b'}
              textAnchor="middle"
              fontSize={topicFontSize}
              fontWeight="600"
              pointerEvents="none"
              aria-hidden="true"
            >
              {lines.map((line, n) => (
                <tspan key={n} x={w / 2} y={topicBaseline(h, lines.length, n)}>{line}</tspan>
              ))}
            </text>
            {interactive && children.has(topic.id) && (
              <g data-toggle-topic={topic.id} role="button"
                aria-label={topic.collapsed ? `Expandir ${topic.label}, ${counts.get(topic.id)} descendentes ocultos` : `Recolher ${topic.label}`}
                aria-expanded={!topic.collapsed} style={{ cursor: 'pointer' }}
                transform={`translate(${(map.layoutMode ?? 'radial') === 'radial' && x + w <= 0 ? -32 : w} ${h / 2 - 10})`}>
                <rect width="32" height="20" rx="8" fill="#eef0ff" stroke={mapLink} />
                <text x="16" y="14" textAnchor="middle" fontSize="12">{topic.collapsed ? '+' + counts.get(topic.id) : '−'}</text>
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}
function arrow(a: Point, b: Point) {
  const theta = Math.atan2(b.y - a.y, b.x - a.x),
    size = Math.min(12, Math.hypot(b.x - a.x, b.y - a.y) / 2);
  return {
    left: { x: b.x - size * Math.cos(theta - 0.44), y: b.y - size * Math.sin(theta - 0.44) },
    right: { x: b.x - size * Math.cos(theta + 0.44), y: b.y - size * Math.sin(theta + 0.44) },
  };
}
const Glyph = memo(function Glyph({ i, line, url, activeTopic, interactive }: {
  i: Item; line?: [Point, Point]; url?: string; activeTopic?: string; interactive?: boolean;
}) {
  if (i.kind === 'mind-map') return <MindMapGlyph map={i} activeTopic={activeTopic} interactive={interactive} />;
  if (i.kind === 'edge') {
    if (!line) return null;
    const [a, b] = line,
      tip = arrow(a, b);
    return (
      <g data-item={i.id} data-kind="edge">
        <path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke="transparent" strokeWidth="15" fill="none" />
        <path
          d={`M${a.x} ${a.y}L${b.x} ${b.y}M${tip.left.x} ${tip.left.y}L${b.x} ${b.y}L${tip.right.x} ${tip.right.y}`}
          fill="none"
          stroke={i.color}
          strokeWidth={edgeStroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    );
  }
  let child;
  if (i.kind === 'ink') {
    const d = pathData(i), tip = inkTipData(i);
    child = (
      <>
        <path d={d} fill="none" stroke="transparent" strokeWidth={Math.max(12, i.width)} />
        {tip && <path d={tip} fill="none" stroke="transparent" strokeWidth={Math.max(12, i.width)} />}
        <path
          d={d}
          fill="none"
          stroke={i.color}
          strokeWidth={i.width}
          opacity={inkOpacity(i)}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {tip && (
          <path d={tip} fill="none" stroke={i.color} strokeWidth={i.width}
            opacity={inkOpacity(i)} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
        )}
      </>
    );
  } else if (i.kind === 'image') {
    child = <image href={url} width={i.w} height={i.h} preserveAspectRatio="none" aria-label={i.alt} />;
  } else if (i.kind === 'text') {
    child = (
      <text
        fill={i.color}
        fontSize={i.size}
        fontWeight="500"
        xmlSpace="preserve"
        pointerEvents="bounding-box"
      >
        {i.text.split('\n').map((l, n) => (
          <tspan key={n} x={0} y={captionBaseline(i.size, n)}>
            {l || ' '}
          </tspan>
        ))}
      </text>
    );
  } else {
    const paint = { fill: figureFill(i.color), stroke: i.color, strokeWidth: shapeStroke };
    const lines = shapeText(i);
    child = (
      <>
        {i.shape === 'process' ? (
          <rect width={i.w} height={i.h} rx={7} {...paint} />
        ) : i.shape === 'terminal' ? (
          <ellipse cx={i.w / 2} cy={i.h / 2} rx={i.w / 2} ry={i.h / 2} {...paint} />
        ) : (
          <polygon points={`${i.w / 2},0 ${i.w},${i.h / 2} ${i.w / 2},${i.h} 0,${i.h / 2}`} {...paint} />
        )}
        <svg width={i.w} height={i.h} overflow="hidden" pointerEvents="none">
          <text fill="#26334b" textAnchor="middle" fontSize="18" fontWeight="600">
            {lines.map((l, n) => (
              <tspan key={n} x={i.w / 2} y={shapeBaseline(i.h, lines.length, n)}>
                {l}
              </tspan>
            ))}
          </text>
        </svg>
      </>
    );
  }
  return (
    <g
      data-item={i.id} data-kind={i.kind} data-group={i.group} data-locked={i.locked || undefined}
      transform={`translate(${i.x} ${i.y})`}
    >
      {child}
    </g>
  );
});
export function Scene({ board, focusedTopic, interactive }: {
  board: Board;
  focusedTopic?: { mapId: string; topicId: string };
  interactive: boolean;
}) {
  const urls = useImages(board.assets),
    lines = edges(board);
  return (
    <>
      {board.items
        .filter((i) => i.kind === 'edge')
        .map((i) => (
          <Glyph key={i.id} i={i} line={lines.get(i.id)} />
        ))}
      {board.items
        .filter((i) => i.kind !== 'edge')
        .map((i) => (
          <Glyph
            key={i.id}
            i={i}
            url={i.kind === 'image' ? urls[i.asset] : undefined}
            activeTopic={focusedTopic?.mapId === i.id ? focusedTopic.topicId : undefined}
            interactive={interactive}
          />
        ))}
    </>
  );
}
async function loadImage(asset: Asset) {
  const url = URL.createObjectURL(new Blob([asset.bytes], { type: asset.mime }));
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function imageAsset(file: File) {
  if (file.size > MAX_IMAGE) throw new Error('Cada imagem pode ter até 24 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = Object.keys(imageTypes).find((t) => validImage(bytes, t));
  if (!mime) throw new Error('Escolha uma imagem PNG, JPEG, WebP ou GIF.');
  const asset = { mime, bytes },
    image = await loadImage(asset);
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('Não foi possível ler essa imagem.');
  return { asset, w: image.naturalWidth, h: image.naturalHeight };
}
function drawMindMap(ctx: CanvasRenderingContext2D, map: MindMap) {
  const { nodes, links } = layoutMindMap(map);
  ctx.strokeStyle = mapLink;
  ctx.lineWidth = mapLinkStroke;
  for (const { path, offset } of links) {
    ctx.save();
    if (offset) ctx.translate(offset.x, offset.y);
    ctx.stroke(new Path2D(path));
    ctx.restore();
  }
  for (const { topic, x, y, w, h, lines } of nodes) {
    const root = topic.id === map.rootId;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fillStyle = root ? mapInk : '#eef0ff';
    ctx.fill();
    ctx.strokeStyle = mapInk;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = root ? '#fff' : '#26334b';
    ctx.font = `600 ${topicFontSize}px Barlow, sans-serif`;
    ctx.textAlign = 'center';
    lines.forEach((line, n) => ctx.fillText(line, x + w / 2, y + topicBaseline(h, lines.length, n)));
  }
}
export async function prepareRasterFonts() {
  await Promise.all([500, 600].map(weight => document.fonts.load(`${weight} 16px Barlow`)));
}

const pad = (b: Bounds, inset: number): Bounds =>
  ({ x: b.x - inset, y: b.y - inset, w: b.w + 2 * inset, h: b.h + 2 * inset });

function paintedBounds(item: Item, lines: ReturnType<typeof edges>, measure: CanvasRenderingContext2D): Bounds | undefined {
  if (item.kind === 'edge') {
    const line = lines.get(item.id);
    if (!line) return;
    const [a, b] = line, { left, right } = arrow(a, b);
    const xs = [a.x, b.x, left.x, right.x], ys = [a.y, b.y, left.y, right.y];
    const x = Math.min(...xs), y = Math.min(...ys);
    return pad({ x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }, edgeStroke / 2);
  }
  if (item.kind === 'ink') return paintedInkBounds(item);
  const box = bounds(item)!;
  if (item.kind === 'shape') {
    if (item.shape !== 'decision') return pad(box, shapeStroke / 2);
    // The live SVG uses a miter join, with bevel fallback above the default limit of four.
    const diagonal = Math.hypot(item.w, item.h);
    const strokeExtent = (side: number) => {
      const ratio = diagonal / side;
      return shapeStroke / 2 * (ratio <= 4 ? ratio : 1 / ratio);
    };
    const x = strokeExtent(item.h), y = strokeExtent(item.w);
    return { x: box.x - x, y: box.y - y, w: box.w + 2 * x, h: box.h + 2 * y };
  }
  if (item.kind === 'mind-map') return pad(box, mapLinkStroke / 2);
  if (item.kind !== 'text') return box;

  // Glyph ink can overhang its advance and exceed the nominal ascent, notably with accents.
  measure.font = `500 ${item.size}px Barlow, sans-serif`;
  let left = box.x, right = box.x + box.w, top = box.y, bottom = box.y + box.h;
  item.text.split('\n').forEach((line, n) => {
    const m = measure.measureText(line), y = item.y + captionBaseline(item.size, n);
    left = Math.min(left, item.x - m.actualBoundingBoxLeft);
    right = Math.max(right, item.x + m.actualBoundingBoxRight);
    top = Math.min(top, y - m.actualBoundingBoxAscent);
    bottom = Math.max(bottom, y + m.actualBoundingBoxDescent);
  });
  return { x: left, y: top, w: right - left, h: bottom - top };
}

type RasterScope = { selection: ReadonlySet<string> } | { clip: Bounds };
type RasterBoard = Pick<Board, 'items' | 'assets' | 'grid'>;
function rasterizer(board: RasterBoard, reuseBounds = false) {
  const lines = edges(board);
  const measure = document.createElement('canvas').getContext('2d');
  if (!measure) throw new Error('Não foi possível preparar a imagem.');
  const boxes = reuseBounds ? new Map<Item, Bounds>() : undefined;
  return (scope?: RasterScope) => {
    const selection = scope && 'selection' in scope ? scope.selection : undefined;
    const clip = scope && 'clip' in scope ? scope.clip : undefined;
    const items = selection ? board.items.filter(i => selection.has(i.id) ||
      (i.kind === 'edge' && selection.has(i.from) && selection.has(i.to))) : board.items;
    const visible: Item[] = clip ? [] : items;
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const item of items) {
      const cached = boxes?.get(item);
      const b = cached ?? paintedBounds(item, lines, measure);
      if (!b) continue;
      if (!cached) boxes?.set(item, b);
      if (clip) {
        if (b.x <= clip.x + clip.w && clip.x <= b.x + b.w &&
            b.y <= clip.y + clip.h && clip.y <= b.y + b.h) visible.push(item);
        continue;
      }
      left = Math.min(left, b.x);
      top = Math.min(top, b.y);
      right = Math.max(right, b.x + b.w);
      bottom = Math.max(bottom, b.y + b.h);
    }
    const box = clip ?? (Number.isFinite(left) ? { x: left, y: top, w: right - left, h: bottom - top } : undefined);
    return { items: visible, lines, box, clip, assets: board.assets, grid: board.grid };
  };
}

export function rasterScene(board: RasterBoard, scope?: RasterScope) {
  return rasterizer(board)(scope);
}

type RasterScene = ReturnType<typeof rasterScene>;

async function paintScene(ctx: CanvasRenderingContext2D, scene: RasterScene) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // The live scene paints connectors beneath the objects.
  for (const i of scene.items) {
    if (i.kind !== 'edge') continue;
    const line = scene.lines.get(i.id);
    if (!line) continue;
    const [a, b] = line;
    const tip = arrow(a, b);
    ctx.strokeStyle = i.color;
    ctx.lineWidth = edgeStroke;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.moveTo(tip.left.x, tip.left.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(tip.right.x, tip.right.y);
    ctx.stroke();
  }
  const images = new Map<string, HTMLImageElement>();
  for (const i of scene.items) {
    if (i.kind === 'edge') continue;
    ctx.save();
    ctx.translate(i.x, i.y);
    if (i.kind === 'ink') {
      ctx.strokeStyle = i.color;
      ctx.lineWidth = i.width;
      ctx.globalAlpha = inkOpacity(i);
      ctx.stroke(new Path2D(pathData(i)));
      const tip = inkTipData(i);
      if (tip) ctx.stroke(new Path2D(tip));
    } else if (i.kind === 'text') {
      ctx.fillStyle = i.color;
      ctx.font = `500 ${i.size}px Barlow, sans-serif`;
      i.text.split('\n').forEach((l, n) => ctx.fillText(l, 0, captionBaseline(i.size, n)));
    } else if (i.kind === 'shape') {
      ctx.beginPath();
      if (i.shape === 'terminal') ctx.ellipse(i.w / 2, i.h / 2, i.w / 2, i.h / 2, 0, 0, Math.PI * 2);
      else if (i.shape === 'process') ctx.roundRect(0, 0, i.w, i.h, { x: Math.min(7, i.w / 2), y: Math.min(7, i.h / 2) });
      else {
        ctx.moveTo(i.w / 2, 0);
        ctx.lineTo(i.w, i.h / 2);
        ctx.lineTo(i.w / 2, i.h);
        ctx.lineTo(0, i.h / 2);
        ctx.closePath();
      }
      ctx.fillStyle = figureFill(i.color);
      ctx.fill();
      ctx.lineWidth = shapeStroke;
      ctx.lineJoin = 'miter';
      ctx.miterLimit = 4;
      ctx.strokeStyle = i.color;
      ctx.stroke();
      ctx.beginPath();
      ctx.rect(0, 0, i.w, i.h);
      ctx.clip();
      ctx.fillStyle = '#26334b';
      ctx.font = '600 18px Barlow, sans-serif';
      ctx.textAlign = 'center';
      const lines = shapeText(i);
      lines.forEach((l, n) => ctx.fillText(l, i.w / 2, shapeBaseline(i.h, lines.length, n)));
    } else if (i.kind === 'image') {
      let image = images.get(i.asset);
      if (!image) {
        image = await loadImage(scene.assets[i.asset]);
        images.set(i.asset, image);
      }
      ctx.drawImage(image, 0, 0, i.w, i.h);
    } else {
      drawMindMap(ctx, i);
    }
    ctx.restore();
  }
}

function paintPaper(ctx: CanvasRenderingContext2D, frame: PngFrame, grid: boolean) {
  ctx.fillStyle = boardPaper;
  ctx.fillRect(0, 0, frame.width, frame.height);
  if (!grid) return;

  const tile = document.createElement('canvas');
  tile.width = tile.height = boardGrid.size;
  const dot = tile.getContext('2d');
  if (!dot) return;
  dot.fillStyle = boardGrid.color;
  dot.beginPath();
  dot.arc(boardGrid.center, boardGrid.center, boardGrid.radius, 0, Math.PI * 2);
  dot.fill();
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;
  // Keep dots readable if a very large board has been reduced to fit the bitmap.
  let pitch = boardGrid.size * frame.scale;
  while (pitch < 13) pitch *= 2;
  pattern.setTransform({ a: pitch / boardGrid.size, d: pitch / boardGrid.size,
    e: (-frame.x * frame.scale) % pitch, f: (-frame.y * frame.scale) % pitch });
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, frame.width, frame.height);
}

export async function renderPng(scene: RasterScene, frame: PngFrame, background: 'board' | 'transparent') {
  const canvas = document.createElement('canvas');
  canvas.width = frame.width;
  canvas.height = frame.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível alocar a imagem.');
  try {
    if (background === 'board') paintPaper(ctx, frame, scene.grid);
    ctx.setTransform(frame.scale, 0, 0, frame.scale, -frame.x * frame.scale, -frame.y * frame.scale);
    if (scene.clip) {
      // Padding is background only, even for strokes and images that cross a scene edge.
      const { x, y, w, h } = scene.clip;
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
    }
    await paintScene(ctx, scene);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Não foi possível gerar o PNG. Reduza a escala ou exporte uma seleção menor.'));
    }, 'image/png'));
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export function createSceneThumbnailRenderer(board: RasterBoard) {
  // Share measurements across nearby cards and decode only one preview at a time.
  let rasterize: ReturnType<typeof rasterizer> | undefined;
  let tail: Promise<unknown> = Promise.resolve();
  return (rect: Bounds, signal: AbortSignal) => {
    const task = tail.then(async () => {
      if (signal.aborted) return;
      if (!rasterize) {
        await prepareRasterFonts();
        if (signal.aborted) return;
        rasterize = rasterizer(board, true);
      }
      return renderPng(rasterize({ clip: rect }), scenePreviewFrame(rect), 'board');
    });
    tail = task.catch(() => undefined);
    return task;
  };
}

export async function thumbnail(board: Board): Promise<string | undefined> {
  await prepareRasterFonts();
  const scene = rasterScene(board);
  const b = scene.box;
  if (!b) return;
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 384, 192);
  const k = Math.min(345 / Math.max(1, b.w), 155 / Math.max(1, b.h), 2);
  ctx.translate(192, 96);
  ctx.scale(k, k);
  ctx.translate(-b.x - b.w / 2, -b.y - b.h / 2);
  await paintScene(ctx, scene);
  return canvas.toDataURL('image/webp', 0.63);
}

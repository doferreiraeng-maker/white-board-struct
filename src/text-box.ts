import type { Bounds } from './model.ts';

export type TextAlignment = 'left' | 'center' | 'right';
export type TextBoxStyle = { width?: number; align?: TextAlignment; bold?: boolean; italic?: boolean };
export type CaptionContent = TextBoxStyle & { text: string; size: number };

export const textBoxMinWidth = 48;
export const textBoxMaxWidth = 20000;
export const textBoxDefaultWidth = 320;
export const textBoxMaxLength = 20000;
export const boardFontFamily = 'Barlow, sans-serif';
export const captionWeight = (i: TextBoxStyle) => i.bold ? 700 : 500;
export const captionSlant = (i: TextBoxStyle) => i.italic ? 'italic' : 'normal';
export const captionFont = (i: CaptionContent) => `${captionSlant(i)} ${captionWeight(i)} ${i.size}px ${boardFontFamily}`;

export function hasTextBoxStyle(i: TextBoxStyle) {
  return i.width !== undefined || i.align !== undefined || i.bold !== undefined || i.italic !== undefined;
}

export function clampTextBoxWidth(width: number) {
  return Math.min(textBoxMaxWidth, Math.max(textBoxMinWidth, Math.round(width)));
}

export async function prepareBoardFonts() {
  await Promise.all(['500', '600', '700', 'italic 500', 'italic 700']
    .map(font => document.fonts.load(`${font} 16px Barlow`)));
}

type Metrics = Pick<TextMetrics, 'width' | 'actualBoundingBoxLeft' | 'actualBoundingBoxRight' |
  'actualBoundingBoxAscent' | 'actualBoundingBoxDescent'>;
let context: CanvasRenderingContext2D | null | undefined;
function measurer(font: string, size: number): (value: string) => Metrics {
  if (context === undefined)
    context = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  const canvas = context;
  if (canvas) {
    canvas.font = font;
    return value => canvas.measureText(value);
  }
  return value => {
    const width = value.length * size * 0.6;
    return { width, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width,
      actualBoundingBoxAscent: 0, actualBoundingBoxDescent: 0 };
  };
}

export function textWidth(value: string, size: number, weight = 500) {
  return measurer(`${weight} ${size}px ${boardFontFamily}`, size)(value).width;
}

const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('pt-BR', { granularity: 'grapheme' }) : null;
function wrapParagraph(text: string, width: number, measure: (value: string) => Metrics): string[] {
  if (measure(text).width <= width) return [text];
  const lines: string[] = [];
  let line = '';
  for (const run of text.match(/ +|[^ ]+/g) ?? []) {
    if (measure(line + run).width <= width) {
      line += run;
      continue;
    }
    // Prefer spaces, but split a word wider than the box without cutting a grapheme.
    if (line && !run.startsWith(' ')) {
      lines.push(line);
      line = '';
      if (measure(run).width <= width) { line = run; continue; }
    }
    const characters = segmenter ? Array.from(segmenter.segment(run), part => part.segment) : Array.from(run);
    for (const character of characters) {
      if (line && measure(line + character).width > width) {
        lines.push(line);
        line = '';
      }
      line += character;
    }
  }
  return [...lines, line];
}

type CaptionLayout = {
  width: number;
  height: number;
  lineHeight: number;
  box: Bounds;
  lines: { text: string; x: number; y: number }[];
};
// Captions are immutable, including while resizing. Reuse the metrics in the view, selection and PNG.
const layouts = new WeakMap<CaptionContent, CaptionLayout>();

export function captionLayout(caption: CaptionContent): CaptionLayout {
  const cached = layouts.get(caption);
  if (cached) return cached;
  const { size, align, width: fixedWidth } = caption;
  const measure = measurer(captionFont(caption), size);
  const paragraphs = caption.text.replace(/\r\n?/g, '\n').replaceAll('\t', ' ').split('\n');
  const rows = fixedWidth === undefined ? paragraphs : paragraphs.flatMap(p => wrapParagraph(p, fixedWidth, measure));
  const measured = rows.map(measure);
  // Widthless captions still grow to fit their longest explicit line, as in v0.1.0.
  const width = fixedWidth ?? measured.reduce((max, row) => Math.max(max, row.width), 12);
  const lineHeight = size * 1.25, height = rows.length * lineHeight;
  let left = 0, right = width, top = 0, bottom = height;
  const lines = rows.map((text, n) => {
    const m = measured[n], free = width - m.width;
    const x = align === 'right' ? free : align === 'center' ? free / 2 : 0;
    const y = size * (0.92 + n * 1.25);
    // Cover italic overhangs and accents in hit testing, framing and raster exports.
    if (text) {
      left = Math.min(left, x - m.actualBoundingBoxLeft);
      right = Math.max(right, x + m.actualBoundingBoxRight);
      top = Math.min(top, y - m.actualBoundingBoxAscent);
      bottom = Math.max(bottom, y + m.actualBoundingBoxDescent);
    }
    return { text, x, y };
  });
  const layout = { width, height, lineHeight, box: { x: left, y: top, w: right - left, h: bottom - top }, lines };
  layouts.set(caption, layout);
  return layout;
}

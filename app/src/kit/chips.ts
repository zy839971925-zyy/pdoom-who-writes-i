// Token chips (tiktokenizer idiom): rounded spans tinted per token id, id printed beneath.
import { rgba } from '../engine/palette';
import { F, font } from '../engine/type';

const TINTS = ['#6FF3C9', '#B79CFF', '#5E8CFF', '#FFB547', '#FF8FB1', '#9BE15D', '#4FD1E8'];
export const chipTint = (id: number) => TINTS[(id * 2654435761 >>> 0) % TINTS.length]!;

export interface ChipOpts {
  size?: number; // text px (default 34)
  alpha?: number;
  showId?: boolean;
  tint?: string;
  /** 0..1 highlight (fills brighter, mint outline) */
  hot?: number;
  paper?: boolean; // ink on light background
}
/** Width a chip will take for this text. */
export function chipWidth(c: CanvasRenderingContext2D, text: string, size = 34) {
  c.font = font(F.mono(500), size);
  return c.measureText(text.replace(/ /g, '·')).width + size * 0.5;
}
/** Draw a chip with its left edge at x and text baseline-centre y. Leading spaces show as a faint dot. */
export function drawChip(c: CanvasRenderingContext2D, x: number, y: number, text: string, id: number, o: ChipOpts = {}) {
  const s = o.size ?? 34, a = o.alpha ?? 1, hot = o.hot ?? 0;
  const tint = o.tint ?? chipTint(id);
  const shown = text.replace(/^ /, '·');
  c.save();
  c.globalAlpha *= a;
  c.font = font(F.mono(500), s);
  const w = c.measureText(shown).width + s * 0.5, h = s * 1.35;
  c.beginPath();
  c.roundRect(x, y - h / 2, w, h, s * 0.18);
  c.fillStyle = hexA(tint, (o.paper ? 0.22 : 0.16) + hot * 0.4);
  c.fill();
  c.lineWidth = 1.5;
  c.strokeStyle = hexA(tint, 0.55 + hot * 0.45);
  c.stroke();
  c.textBaseline = 'middle';
  c.fillStyle = o.paper ? rgba('ink', 0.92) : rgba('bone', 0.95);
  if (shown.startsWith('·')) {
    c.fillStyle = hexA(tint, 0.7);
    c.fillText('·', x + s * 0.25, y + s * 0.04);
    c.fillStyle = o.paper ? rgba('ink', 0.92) : rgba('bone', 0.95);
    c.fillText(shown.slice(1), x + s * 0.25 + c.measureText('·').width, y + s * 0.04);
  } else c.fillText(shown, x + s * 0.25, y + s * 0.04);
  if (o.showId !== false) {
    c.font = font(F.mono(400), s * 0.42);
    c.fillStyle = hexA(tint, 0.85);
    c.textAlign = 'center';
    c.fillText(String(id), x + w / 2, y + h / 2 + s * 0.42);
  }
  c.restore();
  return w;
}
export function hexA(hex: string, a: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

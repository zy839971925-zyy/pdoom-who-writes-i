// Shared helpers for chapter B (hook, foom, room, temp, shoggoth, heads): background, slams,
// the sampling flicker (rivals die, the chosen token locks in), tiny mono labels.
import { rgba } from '../engine/palette';
import { F, font } from '../engine/type';
import { W, H } from '../engine/gl';
import { clamp, ease, hash } from '../engine/util';

/** Ink backdrop: teal-black with a soft lift in the middle and a faint vignette. */
export function inkBg(c: CanvasRenderingContext2D, o: { cx?: number; cy?: number; lift?: number; base?: string } = {}) {
  c.fillStyle = rgba(o.base ?? 'ink', 1);
  c.fillRect(0, 0, W, H);
  const g = c.createRadialGradient(o.cx ?? W / 2, o.cy ?? H / 2, 60, o.cx ?? W / 2, o.cy ?? H / 2, 1150);
  g.addColorStop(0, rgba('ink3', 0.55 * (o.lift ?? 1)));
  g.addColorStop(0.55, rgba('ink2', 0.35 * (o.lift ?? 1)));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}

/** A faint engineering grid (major/minor) in a rect. */
export function grid(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, step: number, a = 0.06, col = 'ash') {
  c.save();
  c.fillStyle = rgba(col, a);
  for (let x = x0; x <= x1 + 0.1; x += step) c.fillRect(Math.round(x), y0, 1, y1 - y0);
  for (let y = y0; y <= y1 + 0.1; y += step) c.fillRect(x0, Math.round(y), x1 - x0, 1);
  c.restore();
}

/** Scale punch for a word landing at t0 (1.0 after it settles). */
export function slam(t: number, t0: number, amt = 0.18, dur = 0.22) {
  if (t < t0) return 1 + amt;
  return 1 + amt * (1 - ease.outExpo(clamp((t - t0) / dur)));
}
/** 0..1 appearance of something landing at t0 (snappy). */
export function land(t: number, t0: number, dur = 0.06) {
  return clamp((t - t0) / dur);
}

/** Tiny mono label. */
export function mono(c: CanvasRenderingContext2D, s: string, x: number, y: number, size = 14, col = rgba('ash', 0.8), align: CanvasTextAlign = 'left', weight = 400, spacing = 0) {
  c.save();
  c.font = font(F.mono(weight), size);
  c.fillStyle = col;
  c.textAlign = align;
  c.textBaseline = 'alphabetic';
  if (spacing) c.letterSpacing = `${spacing}px`;
  c.fillText(s, x, y);
  c.restore();
}

/**
 * The sampling moment of one word: before t0 the rivals (and the winner) cycle fast in violet, on t0
 * the chosen word locks in. Returns the string to display and whether it is locked.
 * `spin` = seconds before t0 the roulette runs.
 */
export function sampleFlicker(t: number, t0: number, chosen: string, rivals: string[], spin = 0.3, rate = 22, seed = 1): { s: string; locked: boolean; rival: boolean } {
  if (t >= t0) return { s: chosen, locked: true, rival: false };
  if (t < t0 - spin || !rivals.length) return { s: '', locked: false, rival: false };
  const k = Math.floor((t - (t0 - spin)) * rate);
  const i = Math.floor(hash(k, seed) * rivals.length);
  return { s: rivals[i]!, locked: false, rival: true };
}

/** Struck-through rival word (lost the sample). */
export function strikeWord(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, col: string, a: number, fam = F.mono(400)) {
  if (a <= 0.01) return 0;
  c.save();
  c.globalAlpha *= a;
  c.font = font(fam, size);
  c.fillStyle = col;
  c.textBaseline = 'alphabetic';
  c.fillText(s, x, y);
  const w = c.measureText(s).width;
  c.fillRect(x - 2, y - size * 0.32, w + 4, Math.max(1, size * 0.06));
  c.restore();
  return w;
}

export const lerpCol = (a: [number, number, number], b: [number, number, number], k: number) =>
  `rgb(${Math.round(a[0] + (b[0] - a[0]) * k)},${Math.round(a[1] + (b[1] - a[1]) * k)},${Math.round(a[2] + (b[2] - a[2]) * k)})`;

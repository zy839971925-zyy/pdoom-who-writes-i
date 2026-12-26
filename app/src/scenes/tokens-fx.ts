// Shared helpers for Chapter A scenes (tokens, circuits, loss, matrix, sampler).
// Pure functions of their arguments (deterministic), Canvas2D + LineBatch only.
import { W, H } from '../engine/gl';
import { rgba, LIN, HEX } from '../engine/palette';
import { F, font } from '../engine/type';
import type { LineBatch } from '../engine/lines';
import { clamp, ease, hash, lerp, smoothstep } from '../engine/util';
import { chipTint } from '../kit/chips';

export const MINT = HEX.signal;

/** Ink backdrop: teal-black with a soft teal pool of light and a faint dot grid (optionally drifting). */
export function inkBg(c: CanvasRenderingContext2D, o: { cx?: number; cy?: number; r?: number; glow?: number; grid?: number; gx?: number; gy?: number; step?: number } = {}) {
  c.fillStyle = rgba('ink', 1);
  c.fillRect(0, 0, W, H);
  const cx = o.cx ?? W / 2, cy = o.cy ?? H / 2, r = o.r ?? 900;
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, rgba('#0E2724', 0.9 * (o.glow ?? 1)));
  g.addColorStop(0.55, rgba('#08201D', 0.45 * (o.glow ?? 1)));
  g.addColorStop(1, rgba('ink', 0));
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  const ga = o.grid ?? 0.06;
  if (ga > 0) {
    const s = o.step ?? 48;
    const ox = ((o.gx ?? 0) % s + s) % s, oy = ((o.gy ?? 0) % s + s) % s;
    c.fillStyle = rgba('ash', ga);
    for (let y = oy - s; y < H + s; y += s) for (let x = ox - s; x < W + s; x += s) c.fillRect(x - 1, y - 1, 2, 2);
  }
}

/** Extruded (stacked) type: side copies receding toward (dx,dy) per layer, then the face. No outline. */
export function extruded(
  c: CanvasRenderingContext2D, text: string, fam: string, size: number, x: number, y: number,
  o: { depth?: number; dx?: number; dy?: number; face?: string; side?: string; sideFar?: string; align?: CanvasTextAlign; baseline?: CanvasTextBaseline; alpha?: number; tracking?: number } = {},
) {
  const depth = o.depth ?? 14, dx = o.dx ?? 0.9, dy = o.dy ?? 1.1;
  c.save();
  c.globalAlpha *= o.alpha ?? 1;
  c.font = font(fam, size);
  c.textAlign = o.align ?? 'left';
  c.textBaseline = o.baseline ?? 'alphabetic';
  if (o.tracking) c.letterSpacing = `${o.tracking}px`;
  const sideA = o.side ?? '#0F6B5A', sideB = o.sideFar ?? '#061413';
  for (let i = depth; i >= 1; i--) {
    c.fillStyle = mixHex(sideA, sideB, i / depth);
    c.fillText(text, x + dx * i, y + dy * i);
  }
  c.fillStyle = o.face ?? rgba('bone', 1);
  c.fillText(text, x, y);
  c.restore();
}

export function mixHex(a: string, b: string, k: number) {
  const pa = parseInt(a.replace('#', ''), 16), pb = parseInt(b.replace('#', ''), 16);
  const ch = (s: number) => Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, clamp(k)));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
export function hexA(hex: string, a: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Pop-in scale: overshoots then settles (0 before t0). */
export function pop(t: number, t0: number, dur = 0.28) {
  if (t < t0) return 0;
  const k = clamp((t - t0) / dur);
  return ease.outBack(k, 2.2);
}
/** 0..1 that rises on t0 over dur (outExpo). */
export const rise = (t: number, t0: number, dur = 0.25, fn = ease.outExpo) => (t <= t0 ? 0 : fn(clamp((t - t0) / dur)));

/** A big token chip: rounded tinted span around large display text, id in mono beneath. Returns width. */
export function bigChip(
  c: CanvasRenderingContext2D, x: number, y: number, text: string, id: number,
  o: { size?: number; fam?: string; alpha?: number; hot?: number; tint?: string; face?: string; idAlpha?: number; padX?: number; showDot?: boolean; measureOnly?: boolean; boxAlpha?: number } = {},
) {
  const s = o.size ?? 110, fam = o.fam ?? F.archivo(100, 700), tint = o.tint ?? chipTint(id), hot = o.hot ?? 0;
  c.save();
  c.font = font(fam, s);
  const lead = text.startsWith(' ');
  const shown = lead ? text.slice(1) : text;
  const dotW = lead && o.showDot !== false ? s * 0.28 : 0;
  const padX = o.padX ?? s * 0.16;
  const tw = c.measureText(shown).width;
  const w = tw + padX * 2 + dotW;
  if (o.measureOnly) { c.restore(); return w; }
  c.globalAlpha *= o.alpha ?? 1;
  const top = y - s * 0.86, h = s * 1.12;
  c.beginPath();
  c.roundRect(x, top, w, h, s * 0.14);
  c.fillStyle = hexA(tint, (0.1 + hot * 0.35) * (o.boxAlpha ?? 1));
  c.fill();
  c.lineWidth = Math.max(1.5, s * 0.018);
  c.strokeStyle = hexA(tint, (0.5 + hot * 0.5) * (o.boxAlpha ?? 1));
  c.stroke();
  if (dotW) {
    c.fillStyle = hexA(tint, 0.8);
    c.beginPath(); c.arc(x + padX * 0.7 + dotW * 0.35, y - s * 0.28, s * 0.045, 0, Math.PI * 2); c.fill();
  }
  c.textBaseline = 'alphabetic';
  c.fillStyle = o.face ?? rgba('bone', 1);
  c.fillText(shown, x + padX + dotW, y);
  const ia = o.idAlpha ?? 1;
  if (ia > 0) {
    c.globalAlpha *= ia;
    c.font = font(F.mono(500), Math.max(13, s * 0.2));
    c.fillStyle = hexA(tint, 0.95);
    c.textAlign = 'center';
    c.fillText(String(id), x + w / 2, top + h + Math.max(16, s * 0.26));
  }
  c.restore();
  return w;
}

/** Small mono annotation. */
export function mono(c: CanvasRenderingContext2D, text: string, x: number, y: number, o: { size?: number; color?: string; alpha?: number; align?: CanvasTextAlign; weight?: number; track?: number } = {}) {
  c.save();
  c.globalAlpha *= o.alpha ?? 1;
  c.font = font(F.mono(o.weight ?? 400), o.size ?? 16);
  c.letterSpacing = `${o.track ?? 0.5}px`;
  c.textAlign = o.align ?? 'left';
  c.textBaseline = 'alphabetic';
  c.fillStyle = o.color ?? rgba('ash', 0.85);
  c.fillText(text, x, y);
  c.restore();
}

/** Spark burst: streaks flying out of (x,y) from t0; additive LineBatch, HDR mint. */
export function sparkBurst(lb: LineBatch, x: number, y: number, t: number, t0: number, o: { n?: number; speed?: number; life?: number; seed?: number; color?: [number, number, number]; gain?: number; spread?: number; dir?: number; width?: number } = {}) {
  const dt = t - t0;
  const life = o.life ?? 0.7;
  if (dt < 0 || dt > life * 1.6) return;
  const n = o.n ?? 40, sp = o.speed ?? 900, seed = o.seed ?? 1, col = o.color ?? LIN.signal, gain = o.gain ?? 3;
  for (let i = 0; i < n; i++) {
    const h1 = hash(seed, i, 1), h2 = hash(seed, i, 2), h3 = hash(seed, i, 3);
    const l = life * (0.45 + 0.9 * h3);
    if (dt > l) continue;
    const a = (o.dir ?? 0) + (h1 - 0.5) * (o.spread ?? Math.PI * 2);
    const v = sp * (0.35 + h2);
    const k = dt / l;
    // decelerating travel with a little gravity
    const d = v * l * (1 - Math.pow(1 - k, 2.2)) * 0.5;
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d + 160 * dt * dt;
    const tail = Math.max(6, v * 0.035 * (1 - k));
    const fade = (1 - k) * (1 - k) * smoothstep(0, 0.06, dt) * Math.min(1, d / 30);
    lb.seg(px - Math.cos(a) * tail, py - Math.sin(a) * tail, 0, px, py, 0, (o.width ?? 2.2) * (1 - 0.5 * k), col[0] * gain, col[1] * gain, col[2] * gain, fade);
  }
}

/** Soft glow dot (Canvas2D radial gradient). */
export function glowDot(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, hexA(color, a));
  g.addColorStop(0.35, hexA(color, a * 0.35));
  g.addColorStop(1, hexA(color, 0));
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

export { smoothstep, clamp, lerp, ease };

/** drawIBeam from the kit, with the stem filled again (the kit's single path cancels where the
 *  stem overlaps the bottom serif under the nonzero rule, leaving a hole at large sizes). */
import { drawIBeam as kitIBeam, type IBeamOpts } from '../kit/ibeam';
export function IB(c: CanvasRenderingContext2D, x: number, y: number, h: number, o: IBeamOpts = {}) {
  kitIBeam(c, x, y, h, o);
  const sw = h * (o.weight ?? 0.085), sh = h * 0.075;
  c.save();
  c.fillStyle = rgba(o.color ?? 'bone', o.alpha ?? 1);
  c.fillRect(x - sw / 2, y - h / 2 + sh * 0.5, sw, h - sh);
  c.restore();
}

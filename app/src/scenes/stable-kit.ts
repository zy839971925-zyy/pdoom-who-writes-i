// Shared helpers for Chapter C (stable, singular, optim, atoms, sydney).
import * as THREE from 'three';
import { FSPass, W, H } from '../engine/gl';
import { LineBatch } from '../engine/lines';
import { rgba } from '../engine/palette';
import { F, font, layout } from '../engine/type';
import { clamp, ease, prog } from '../engine/util';
import type { Lyrics, Word } from '../engine/lyrics';

export { W, H };

/** Ink background: teal-black with a soft lift around (cx, cy) and a dark rim. Cheap (no loops). */
export function makeBg() {
  return new FSPass(/* glsl */ `
    uniform vec2 c; uniform float lift; uniform float rad; uniform vec3 tint;
    void main(){
      vec2 p = FRAG_PX;
      float d = length((p - c) / vec2(1.0, 1.0)) / rad;
      vec3 col = C_INK;
      col += tint * lift * exp(-d * d * 1.6);
      // gentle dark rim
      vec2 q = vUv - 0.5;
      col *= 1.0 - 0.55 * dot(q, q);
      fragColor = vec4(col, 1.0);
    }`, {
    c: { value: new THREE.Vector2(W / 2, H / 2) },
    lift: { value: 0.03 },
    rad: { value: 900 },
    tint: { value: new THREE.Vector3(0.02, 0.09, 0.07) },
  });
}
export function setBg(bg: FSPass, x: number, y: number, lift = 1, rad = 900) {
  // FRAG_PX has y up (gl), our coords y down
  (bg.u.c!.value as THREE.Vector2).set(x, H - y);
  bg.u.lift!.value = lift;
  bg.u.rad!.value = rad;
}

/** Find a word of a line by its (normalized) text. */
export function word(ly: Lyrics, line: string, w: string, nth = 0): Word {
  const l = ly.get(line, nth);
  const n = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const hit = l.words.find((x) => n(x.w) === n(w));
  if (!hit) throw new Error(`word ${w} not in ${line}`);
  return hit;
}

/** Quick landing envelope for a word: 0 before t0, eases to 1 over dur. */
export const land = (t: number, t0: number, dur = 0.22, fn = ease.outExpo) => prog(t, t0, t0 + dur, fn);

export interface TxtOpts {
  color?: string; alpha?: number; align?: 'left' | 'center' | 'right'; tracking?: number; baseline?: CanvasTextBaseline;
}
/** Draw a kerned string (Canvas2D does the kerning for whole strings). Returns its width. */
export function txt(c: CanvasRenderingContext2D, s: string, family: string, size: number, x: number, y: number, o: TxtOpts = {}) {
  c.save();
  c.font = font(family, size);
  c.letterSpacing = `${o.tracking ?? 0}px`;
  c.textAlign = o.align ?? 'left';
  c.textBaseline = o.baseline ?? 'alphabetic';
  c.fillStyle = rgba(o.color ?? 'bone', o.alpha ?? 1);
  c.fillText(s, x, y);
  const w = c.measureText(s).width;
  c.restore();
  return w;
}

/** Tiny mono annotation. */
export function mono(c: CanvasRenderingContext2D, s: string, x: number, y: number, o: TxtOpts & { size?: number; weight?: number } = {}) {
  return txt(c, s, F.mono(o.weight ?? 400), o.size ?? 15, x, y, { tracking: 0.5, ...o });
}

/** A round dot (zero-length capsule) in a 2D LineBatch. */
export function dot(lb: LineBatch, x: number, y: number, d: number, rgb: [number, number, number], a = 1) {
  lb.seg(x, y, 0, x + 0.001, y, 0, d, rgb[0], rgb[1], rgb[2], a);
}

export function mul(c: [number, number, number], k: number): [number, number, number] {
  return [c[0] * k, c[1] * k, c[2] * k];
}
export function mix3(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Sung-progress wipe of a word drawn as two pieces (unsung dim, sung bright), kerned via layout. */
export function wipeWord(c: CanvasRenderingContext2D, s: string, family: string, size: number, x: number, y: number, p: number, dim: string, dimA: number, lit: string, litA = 1) {
  const lay = layout(s, family, size);
  const cut = x + lay.width * clamp(p);
  c.save();
  c.font = font(family, size);
  c.textBaseline = 'alphabetic';
  c.textAlign = 'left';
  c.fillStyle = rgba(dim, dimA);
  c.fillText(s, x, y);
  c.beginPath(); c.rect(x - size, y - size * 1.5, cut - x + size, size * 3); c.clip();
  c.fillStyle = rgba(lit, litA);
  c.fillText(s, x, y);
  c.restore();
  return lay.width;
}

/** Sample points filling an arbitrary drawing (callback draws white on a canvas of size w×h). */
export function drawingPoints(w: number, h: number, step: number, draw: (c: CanvasRenderingContext2D) => void, seed = 7) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = '#fff'; c.strokeStyle = '#fff';
  draw(c);
  const data = c.getImageData(0, 0, w, h).data;
  const out: { x: number; y: number }[] = [];
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    const jx = x + (rnd() - 0.5) * step * 0.9, jy = y + (rnd() - 0.5) * step * 0.9;
    const ix = Math.max(0, Math.min(w - 1, Math.round(jx))), iy = Math.max(0, Math.min(h - 1, Math.round(jy)));
    if (data[(iy * w + ix) * 4 + 3]! > 128) out.push({ x: jx, y: jy });
  }
  return out;
}

/** Deterministic shuffle. */
export function shuffle<T>(a: T[], seed: number): T[] {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; }
  return b;
}

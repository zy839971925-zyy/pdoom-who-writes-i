// Paperclip wire geometry (a Gem clip: two nested hairpins + an outer loop), shared by clips / killswitch / nowhere.
// Unit space: length 1 along x (centred on 0), width ≈ 0.29, y down. Resampled at equal arc length so a straight
// line (a word's baseline) can bend into the clip point-for-point.
import { rgba, HEX } from '../engine/palette';
import type { LineBatch } from '../engine/lines';

type P = { x: number; y: number };

function build(): P[] {
  const pts: P[] = [];
  const line = (x0: number, x1: number, y: number) => { const n = 12; for (let i = 0; i <= n; i++) pts.push({ x: x0 + (x1 - x0) * i / n, y }); };
  // half turn from (cx, cy - r*dir) around to (cx, cy + r*dir), bulging toward side (+1 right, -1 left)
  const turn = (cx: number, ya: number, yb: number, side: number) => {
    const cy = (ya + yb) / 2, r = Math.abs(yb - ya) / 2, n = 16;
    for (let i = 1; i < n; i++) {
      const k = i / n;
      const ang = Math.PI * k;
      const sy = ya < yb ? 1 : -1;
      pts.push({ x: cx + side * Math.sin(ang) * r, y: cy - sy * Math.cos(ang) * r });
    }
  };
  line(0.95, 2.55, 0.18);
  turn(2.55, 0.18, -0.32, 1);
  line(2.55, 0.45, -0.32);
  turn(0.45, -0.32, 0.5, -1);
  line(0.45, 3.0, 0.5);
  turn(3.0, 0.5, -0.5, 1);
  line(3.0, 1.35, -0.5);
  return pts;
}

function resample(src: P[], n: number): P[] {
  const L = [0];
  for (let i = 1; i < src.length; i++) L.push(L[i - 1]! + Math.hypot(src[i]!.x - src[i - 1]!.x, src[i]!.y - src[i - 1]!.y));
  const tot = L[L.length - 1]!;
  const out: P[] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = tot * i / (n - 1);
    while (j < src.length - 2 && L[j + 1]! < s) j++;
    const k = (s - L[j]!) / Math.max(1e-9, L[j + 1]! - L[j]!);
    out.push({ x: src[j]!.x + (src[j + 1]!.x - src[j]!.x) * k, y: src[j]!.y + (src[j + 1]!.y - src[j]!.y) * k });
  }
  return out;
}

const RAW = build();
const minX = Math.min(...RAW.map((p) => p.x)), maxX = Math.max(...RAW.map((p) => p.x));
const SPAN = maxX - minX;
/** The clip, unit length, centred. */
export const CLIP: P[] = resample(RAW, 96).map((p) => ({ x: (p.x - minX) / SPAN - 0.5, y: p.y / SPAN }));
/** Total wire length in unit-clip lengths. */
export const CLIP_WIRE = (() => { let s = 0; for (let i = 1; i < CLIP.length; i++) s += Math.hypot(CLIP[i]!.x - CLIP[i - 1]!.x, CLIP[i]!.y - CLIP[i - 1]!.y); return s; })();

export interface ClipStyle {
  alpha?: number;
  /** wire thickness in px */
  lw?: number;
  /** 0 = straight wire (a baseline of length `len`), 1 = paperclip */
  bend?: number;
  /** draw only the first fraction of the wire */
  reveal?: number;
  tint?: 'steel' | 'signal' | 'dim' | 'red';
  /** 0..1 light on the wire (spotlight) */
  light?: number;
  /** v3 perf (clipSegs only): skip the dark separation stroke (on a bare background it is invisible) */
  noShadow?: boolean;
  /** v3 perf (clipSegs only): cap the resampling (points) for wires in motion */
  maxPts?: number;
}

/**
 * Draw a clip centred at (x, y), `len` px long, rotated `rot`. When bending, the straight state is a horizontal
 * line of the same wire length centred on the same point (so the word's underline curls up into the clip).
 */
export function drawClip(c: CanvasRenderingContext2D, x: number, y: number, len: number, rot: number, s: ClipStyle = {}) {
  const a = s.alpha ?? 1;
  if (a <= 0.003) return;
  const bend = s.bend ?? 1, rev = s.reveal ?? 1;
  const n = Math.max(2, Math.round(CLIP.length * rev));
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const wireLen = CLIP_WIRE * len * 0.42; // straight state is shorter than the full wire (reads as an underline)
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const p = CLIP[i]!;
    const u = i / (CLIP.length - 1);
    const sx = (u - 0.5) * wireLen, sy = 0;
    const px = (sx + (p.x * len - sx) * bend), py = (sy + (p.y * len - sy) * bend);
    const X = x + px * cs - py * sn, Y = y + px * sn + py * cs;
    if (i === 0) c.moveTo(X, Y); else c.lineTo(X, Y);
  }
  const lw = s.lw ?? Math.max(1.2, len * 0.03);
  const L = s.light ?? 1;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  // shadow, body, specular
  c.lineWidth = lw * 1.9;
  c.strokeStyle = rgba('ink', 0.55 * a);
  c.stroke();
  const body = s.tint === 'signal' ? rgba('teal', a) : s.tint === 'red' ? rgba('red', a) : s.tint === 'dim' ? rgba('graphite', a) : rgba('ash', (0.35 + 0.55 * L) * a);
  c.lineWidth = lw;
  c.strokeStyle = body;
  c.stroke();
  c.lineWidth = Math.max(0.8, lw * 0.36);
  c.strokeStyle = s.tint === 'signal' ? rgba('ember', a) : s.tint === 'red' ? rgba('#FFD0C8', 0.9 * a) : s.tint === 'dim' ? rgba('ash', 0.5 * a) : rgba('bone', (0.25 + 0.75 * L) * a);
  c.stroke();
}

// ---------------------------------------------------------------------------------------------------------
// GPU path (perf): the same clip as capsule segments in a 2D LineBatch (blend 'normal'). Canvas2D strokes of
// hundreds of 96-point round-joined polylines cost seconds per frame on the CPU renderer; this costs ~100 ms.
// Body and specular are drawn opaque, premixed in sRGB over the ink background (what the alpha stroke gives
// over the background); the dark separation stroke keeps its alpha.

const toLin = (v: number) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
const rgbOf = (key: string): [number, number, number] => {
  const hex = (HEX as Record<string, string>)[key] ?? key;
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** sRGB "a over b" (as Canvas2D blends), returned linear. */
function over(top: [number, number, number], a: number, under: [number, number, number]): [number, number, number] {
  return [toLin(top[0] * a + under[0] * (1 - a)), toLin(top[1] * a + under[1] * (1 - a)), toLin(top[2] * a + under[2] * (1 - a))];
}
const INK = rgbOf('ink'), INK_LIN: [number, number, number] = [toLin(INK[0]), toLin(INK[1]), toLin(INK[2])];
const ptsX = new Float32Array(CLIP.length), ptsY = new Float32Array(CLIP.length);
// coarser resamplings of the same wire for small clips (GPU cost is per segment; a 150 px clip needs ~32 points)
const LODS = [40, 56, 72].map((n) => resample(RAW, n).map((p) => ({ x: (p.x - minX) / SPAN - 0.5, y: p.y / SPAN })));
const lodFor = (px: number) => (px < 130 ? LODS[0]! : px < 220 ? LODS[1]! : px < 340 ? LODS[2]! : CLIP);

/** A camera for clipSegs: screen = (world - c) * z + (W/2, H/2). */
export type ClipCam = { z: number; cx: number; cy: number; w: number; h: number };

/** drawClip, into a 2D LineBatch ('normal' blend). Same parameters; `cam` maps world → screen. */
export function clipSegs(lb: LineBatch, x: number, y: number, len: number, rot: number, s: ClipStyle = {}, cam?: ClipCam) {
  const a = s.alpha ?? 1;
  if (a <= 0.003) return;
  const bend = s.bend ?? 1, rev = s.reveal ?? 1;
  const z = cam ? cam.z : 1;
  let SRC = lodFor(len * z);
  if (s.maxPts && SRC.length > s.maxPts) SRC = LODS.filter((l) => l.length <= s.maxPts!).pop() ?? LODS[0]!;
  const n = Math.max(2, Math.round(SRC.length * rev));
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const wireLen = CLIP_WIRE * len * 0.42;
  for (let i = 0; i < n; i++) {
    const p = SRC[i]!;
    const u = i / (SRC.length - 1);
    const sx = (u - 0.5) * wireLen;
    const px = sx + (p.x * len - sx) * bend, py = (p.y * len) * bend;
    let X = x + px * cs - py * sn, Y = y + px * sn + py * cs;
    if (cam) { X = (X - cam.cx) * z + cam.w / 2; Y = (Y - cam.cy) * z + cam.h / 2; }
    ptsX[i] = X; ptsY[i] = Y;
  }
  const lw = (s.lw ?? Math.max(1.2, len * 0.03)) * z;
  const L = s.light ?? 1;
  const bodyKey = s.tint === 'signal' ? 'teal' : s.tint === 'red' ? 'red' : s.tint === 'dim' ? 'graphite' : 'ash';
  const bodyA = s.tint === 'signal' || s.tint === 'red' || s.tint === 'dim' ? a : (0.35 + 0.55 * L) * a;
  const specKey = s.tint === 'signal' ? 'ember' : s.tint === 'red' ? '#FFD0C8' : s.tint === 'dim' ? 'ash' : 'bone';
  const specA = s.tint === 'signal' ? a : s.tint === 'red' ? 0.9 * a : s.tint === 'dim' ? 0.5 * a : (0.25 + 0.75 * L) * a;
  const bodySRGB = rgbOf(bodyKey);
  const bodyLin = over(bodySRGB, Math.min(1, bodyA), INK);
  const bodyMix: [number, number, number] = [
    bodySRGB[0] * bodyA + INK[0] * (1 - bodyA), bodySRGB[1] * bodyA + INK[1] * (1 - bodyA), bodySRGB[2] * bodyA + INK[2] * (1 - bodyA)];
  const specLin = over(rgbOf(specKey), Math.min(1, specA), bodyMix);
  const fade = Math.min(1, a * 4); // the premixed strokes are opaque: let a clip that is just arriving fade in
  if (!s.noShadow) for (let i = 1; i < n; i++) lb.seg2(ptsX[i - 1]!, ptsY[i - 1]!, ptsX[i]!, ptsY[i]!, lw * 1.9, INK_LIN, 0.55 * a);
  for (let i = 1; i < n; i++) lb.seg2(ptsX[i - 1]!, ptsY[i - 1]!, ptsX[i]!, ptsY[i]!, lw, bodyLin, fade);
  const sw = Math.max(0.8 * z, lw * 0.36);
  for (let i = 1; i < n; i++) lb.seg2(ptsX[i - 1]!, ptsY[i - 1]!, ptsX[i]!, ptsY[i]!, sw, specLin, fade);
}

/**
 * v3 ghost: the evicted I (token 40, gato) broken in two and mixed into the pile like a bent clip: the top
 * half snapped off at a jagged break and turned, the bottom half lying beside it. Steel, like the wire.
 */
export function drawBrokenI(c: CanvasRenderingContext2D, x: number, y: number, h: number, rot: number, a: number, draw: (c: CanvasRenderingContext2D, x: number, y: number, h: number, a: number) => void) {
  if (a <= 0.003) return;
  const half = (top: boolean, dx: number, dy: number, r: number) => {
    c.save();
    c.translate(x + dx, y + dy); c.rotate(rot + r);
    c.beginPath();
    // jagged break across the stem
    const yb = 0, jag = h * 0.05;
    if (top) { c.moveTo(-h, -h); c.lineTo(h, -h); c.lineTo(h, yb); c.lineTo(h * 0.03, yb + jag); c.lineTo(-h * 0.02, yb - jag); c.lineTo(-h, yb); }
    else { c.moveTo(-h, h); c.lineTo(h, h); c.lineTo(h, yb); c.lineTo(h * 0.03, yb + jag); c.lineTo(-h * 0.02, yb - jag); c.lineTo(-h, yb); }
    c.closePath(); c.clip();
    draw(c, 0, 0, h, a);
    c.restore();
  };
  half(true, -h * 0.08, -h * 0.1, 0.55);
  half(false, h * 0.06, h * 0.04, -0.12);
}

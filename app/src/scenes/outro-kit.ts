// Chapter G shared helpers (dense, gpus, askew, loom, masked, ilya, show, outro). Canvas2D only.
import { rgba } from '../engine/palette';
import { F, font } from '../engine/type';
import { W, H } from '../engine/gl';
import { clamp, ease, hash, prog } from '../engine/util';
import type { Lyrics, Word } from '../engine/lyrics';
import { stepsOf, type Step } from '../kit/decode';

/** Words of the first line containing q (display text, curly quotes). */
export function words(ly: Lyrics, q: string, nth = 0): Word[] {
  return ly.get(q, nth).words;
}

/** Ink backdrop: teal-black with a soft centre lift and an optional faint perspective-free grid. */
export function inkBG(c: CanvasRenderingContext2D, o: { lift?: number; grid?: number; gx?: number; cx?: number; cy?: number } = {}) {
  c.fillStyle = rgba('ink', 1);
  c.fillRect(0, 0, W, H);
  const cx = o.cx ?? W / 2, cy = o.cy ?? H / 2;
  const g = c.createRadialGradient(cx, cy, 80, cx, cy, 1150);
  g.addColorStop(0, rgba('ink3', 0.55 * (o.lift ?? 1)));
  g.addColorStop(1, rgba('ink', 0));
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  if (o.grid) {
    const s = o.gx ?? 60;
    c.fillStyle = rgba('graphite', 0.16 * o.grid);
    for (let x = (W / 2) % s; x < W; x += s) c.fillRect(Math.round(x), 0, 1, H);
    for (let y = (H / 2) % s; y < H; y += s) c.fillRect(0, Math.round(y), W, 1);
  }
}

/** 0 before t0, eased to 1 over dur. */
export const appear = (t: number, t0: number, dur = 0.22, fn = ease.outExpo) => prog(t, t0, t0 + dur, fn);

/** Slam scale: big (s0) → 1 with a tiny overshoot, over dur. */
export function slam(t: number, t0: number, s0 = 1.6, dur = 0.18) {
  if (t < t0) return 0;
  const u = clamp((t - t0) / dur);
  return 1 + (s0 - 1) * Math.pow(1 - u, 3) - 0.04 * Math.sin(u * Math.PI) * (u < 1 ? 1 : 0);
}

/** Text with a mint glow (no outline: glow via shadow, then a crisp fill on top). */
export function glowText(c: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, glow = 24, glowColor = 'signal', ga = 0.75) {
  c.save();
  c.fillStyle = color;
  c.shadowColor = rgba(glowColor, ga);
  c.shadowBlur = glow;
  c.fillText(s, x, y);
  c.shadowBlur = 0;
  c.fillText(s, x, y);
  c.restore();
}

/** Tiny mono annotation. */
export function mono(c: CanvasRenderingContext2D, s: string, x: number, y: number, size = 15, color = rgba('ash', 0.85), align: CanvasTextAlign = 'left', wt = 400) {
  c.save();
  c.font = font(F.mono(wt), size);
  c.textAlign = align;
  c.textBaseline = 'alphabetic';
  c.fillStyle = color;
  c.fillText(s, x, y);
  c.restore();
}

/** The decode step for a sung word (first match at/after `after`). */
export function stepFor(w: string, after = 0): Step | null {
  return stepsOf(w).find((s) => s.start >= after - 0.05) ?? null;
}

/**
 * Rivals of a sampled word, listed under it in mono: they shimmer before the word lands and are
 * struck out and fade after. (x, y) = left of the first line's baseline.
 */
export function rivals(c: CanvasRenderingContext2D, st: Step | null, t: number, x: number, y: number, o: { size?: number; paper?: boolean; align?: CanvasTextAlign; life?: number; max?: number } = {}) {
  if (!st) return;
  const size = o.size ?? 15, life = o.life ?? 0.7;
  const dt = t - st.start;
  if (dt < -0.12 || dt > life) return;
  const a = clamp((dt + 0.12) / 0.1) * (1 - clamp((dt - life * 0.55) / (life * 0.45)));
  const rv = st.rivals.slice(0, o.max ?? 3);
  c.save();
  c.font = font(F.mono(400), size);
  c.textAlign = o.align ?? 'left';
  c.textBaseline = 'alphabetic';
  const col = o.paper ? 'graphite' : 'violet';
  rv.forEach((r, i) => {
    const yy = y + i * size * 1.35;
    const s = `${r.w}  ${r.p.toFixed(2)}`;
    c.fillStyle = rgba(col, a * (0.75 - i * 0.15));
    c.fillText(s, x, yy);
    if (dt > 0) {
      const wv = c.measureText(s).width;
      const x0 = (o.align ?? 'left') === 'center' ? x - wv / 2 : (o.align === 'right' ? x - wv : x);
      c.fillStyle = rgba(o.paper ? 'red' : 'red', a * 0.8);
      c.fillRect(x0, yy - size * 0.32, wv * clamp(dt / 0.12), 1.4);
    }
  });
  c.restore();
}

/** Hand-drawn thumbs icon (up, or down when dir = -1), stroke-only, centred at (x, y), size s. */
export function thumb(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, dir = 1, lw = 2.4) {
  c.save();
  c.translate(x, y);
  c.scale(s / 40, (dir * s) / 40);
  c.lineWidth = (lw * 40) / s;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.strokeStyle = color;
  c.beginPath();
  // cuff
  c.roundRect(-18, -2, 8, 20, 2);
  // hand: palm + thumb up
  c.moveTo(-8, 16);
  c.lineTo(10, 16);
  c.quadraticCurveTo(16, 16, 16.5, 10);
  c.lineTo(18, -1);
  c.quadraticCurveTo(18.5, -6, 13, -6);
  c.lineTo(3, -6);
  c.lineTo(4.5, -14);
  c.quadraticCurveTo(5, -20, 0, -20);
  c.quadraticCurveTo(-2, -20, -3, -16);
  c.lineTo(-8, -3);
  c.closePath();
  c.stroke();
  c.restore();
}

/** The smiley mask (RLHF persona): a pale disc with two eyes and a smile; rot in radians. */
export function smiley(c: CanvasRenderingContext2D, x: number, y: number, R: number, rot = 0, o: { alpha?: number; frown?: number; shade?: number } = {}) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.globalAlpha *= o.alpha ?? 1;
  // drop shadow
  c.shadowColor = 'rgba(0,0,0,0.55)';
  c.shadowBlur = R * 0.35;
  c.shadowOffsetY = R * 0.12;
  const g = c.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R * 1.05);
  g.addColorStop(0, '#FBFAF6');
  g.addColorStop(0.7, '#E6E3DA');
  g.addColorStop(1, '#BDBAB0');
  c.fillStyle = g;
  c.beginPath();
  c.ellipse(0, 0, R, R * 1.04, 0, 0, Math.PI * 2);
  c.fill();
  c.shadowColor = 'rgba(0,0,0,0)';
  // eyes
  c.fillStyle = '#1A1F1E';
  c.beginPath();
  c.ellipse(-R * 0.33, -R * 0.2, R * 0.075, R * 0.11, 0, 0, Math.PI * 2);
  c.ellipse(R * 0.33, -R * 0.2, R * 0.075, R * 0.11, 0, 0, Math.PI * 2);
  c.fill();
  // mouth (smile → frown)
  const fr = o.frown ?? 0;
  c.strokeStyle = '#1A1F1E';
  c.lineWidth = R * 0.06;
  c.lineCap = 'round';
  c.beginPath();
  const my = R * 0.3, k = R * 0.32 * (1 - 2 * fr);
  c.moveTo(-R * 0.38, my - k * 0.25);
  c.quadraticCurveTo(0, my + k, R * 0.38, my - k * 0.25);
  c.stroke();
  // strap holes
  c.fillStyle = 'rgba(30,36,35,0.35)';
  c.beginPath();
  c.arc(-R * 0.92, 0, R * 0.035, 0, Math.PI * 2);
  c.arc(R * 0.92, 0, R * 0.035, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** Deterministic shard burst: n quads flying from (x, y) after t0. */
export function shards(c: CanvasRenderingContext2D, t: number, t0: number, x: number, y: number, n: number, seed: number, color: string, spread = 1, size = 14) {
  const dt = t - t0;
  if (dt < 0 || dt > 1.4) return;
  c.save();
  for (let i = 0; i < n; i++) {
    const a = (hash(seed, i, 1) - 0.5) * Math.PI * 1.3 * spread;
    const v = 500 + 900 * hash(seed, i, 2);
    const px = x + Math.cos(a) * v * dt + (hash(seed, i, 5) - 0.5) * 30;
    const py = y + Math.sin(a) * v * dt * 0.8 + 900 * dt * dt + (hash(seed, i, 6) - 0.5) * 200;
    const r = (hash(seed, i, 3) - 0.5) * 12 * dt;
    const s = size * (0.4 + hash(seed, i, 4));
    c.save();
    c.globalAlpha *= clamp(1 - dt / 1.2);
    c.translate(px, py);
    c.rotate(r);
    c.fillStyle = color;
    c.fillRect(-s / 2, -s * 0.15, s, s * 0.3);
    c.restore();
  }
  c.restore();
}

/** The last fence explodes toward the camera: lattice pieces and sparks scale up as they fly out of frame. */
export function lensBurst(c: CanvasRenderingContext2D, t: number, t0: number, x: number, y: number) {
  const dt = t - t0;
  if (dt < 0 || dt > 0.5) return;
  c.save();
  for (let i = 0; i < 26; i++) {
    const a = hash(i, 4, 77) * Math.PI * 2;
    const v = 900 + 2600 * hash(i, 5, 77);
    const z = 1 + 14 * dt * (0.5 + hash(i, 6, 77)); // toward the lens
    const px = x + Math.cos(a) * v * dt * z * 0.5, py = y + Math.sin(a) * v * dt * z * 0.42;
    const sz = (30 + 70 * hash(i, 7, 77)) * z;
    c.save();
    c.translate(px, py);
    c.rotate((hash(i, 8, 77) - 0.5) * 14 * dt + a);
    c.globalAlpha = clamp(1.2 - dt / 0.4);
    if (i % 3 === 0) {
      c.fillStyle = rgba('red', 0.95);
      c.fillRect(-sz * 0.08, -sz * 0.7, sz * 0.16, sz * 1.4); // a post
    } else {
      c.strokeStyle = rgba('red', 0.85);
      c.lineWidth = 2 + 2 * z;
      c.beginPath(); c.moveTo(-sz / 2, -sz / 2); c.lineTo(sz / 2, sz / 2); c.moveTo(-sz / 2, sz / 2); c.lineTo(sz / 2, -sz / 2); c.stroke();
    }
    c.restore();
  }
  // the flash at the breach (HDR core, not a white flash): a red-hot ring opening past the frame
  const R = 80 + 4200 * dt;
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, R * 0.2, x, y, R);
  g.addColorStop(0, rgba('ember', 0.0));
  g.addColorStop(0.75, rgba('red', 0.35 * clamp(1 - dt / 0.3)));
  g.addColorStop(1, rgba('red', 0));
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.restore();
  shards(c, t, t0, x, y, 40, 99, rgba('ember', 0.95), 2.2, 18);
}

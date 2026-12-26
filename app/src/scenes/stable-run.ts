// The training run shared by `stable` (calm) and the first half second of `singular` (explosion).
// A power-law loss curve L(s) = E + A·(1 + s/s0)^-α on a log axis, 18 sibling seeds, the raw noisy
// loss and its EMA, and a grad-norm trace with a clip line. The camera starts wide on the whole run
// and settles on the head; the head ends at (HX, HY) on screen (the hand-off point to `singular`).
import { kicksIn } from '../kit/camera';
import { LineBatch } from '../engine/lines';
import { LIN } from '../engine/palette';
import { clamp, ease, lerp, noise1, prog, smoothstep } from '../engine/util';
import { mix3, mul, W, H, land, txt, wipeWord } from './stable-kit';
import { rgba } from '../engine/palette';
import { F, font } from '../engine/type';
import type { Word } from '../engine/lyrics';

export const T0 = 38.961; // scene start (stable)
export const HX = 960, HY = 560; // head on screen once the camera has settled
export const SPIKE_T = 41.70; // grad-norm blows up (singular)

type RGB = [number, number, number];

// seeds: k = 0 is the main run
const SEEDS = Array.from({ length: 19 }, (_, k) => k === 0
  ? { E: 1.75, A: 2.9, s0: 600, a: 0.55, ph: 0 }
  : { E: 1.75 + 0.07 * Math.sin(k * 12.9898) , A: 2.9 + 0.3 * Math.sin(k * 4.1), s0: 600 + 160 * Math.sin(k * 7.7), a: 0.55 + 0.035 * Math.sin(k * 2.3), ph: k * 17.3 });

export const lossMean = (s: number, k = 0) => { const q = SEEDS[k]!; return q.E + q.A * Math.pow(1 + Math.max(0, s) / q.s0, -q.a); };
/** raw minibatch loss: noisy (noise anchored in step units so it does not crawl with the camera) */
export const lossRaw = (s: number, k = 0) => lossMean(s, k) * (1 + 0.014 * noise1(s / 37 + SEEDS[k]!.ph, k) + 0.008 * noise1(s / 9 + 3.1, k + 40));
export const lossEma = (s: number, k = 0) => lossMean(s, k) * (1 + 0.006 * noise1(s / 420 + SEEDS[k]!.ph, k + 80));
export const gnorm = (s: number) => 0.36 + 0.07 * noise1(s / 23, 5) + 0.05 * noise1(s / 6, 9) + 0.05 * Math.max(0, noise1(s / 300, 13));

export const headS = (t: number) => 38200 + (t - T0) * 1100;
const headT = (s: number) => T0 + (s - 38200) / 1100;

// world px at zoom 1: the whole run fits the frame
export const wx = (s: number) => 160 + s * 0.036;
const LN_TOP = Math.log(4.7), LN_BOT = Math.log(2.0);
export const wy = (L: number) => 190 + ((LN_TOP - Math.log(L)) / (LN_TOP - LN_BOT)) * 560;
export const wyInv = (y: number) => Math.exp(LN_TOP - ((y - 190) / 560) * (LN_TOP - LN_BOT));

export interface Cam { z: number; fx: number; fy: number; sx: number; sy: number }
/** camera: wide on the whole run, then settling on the head (which then sits at HX, HY). */
export function camAt(t: number): Cam {
  const k = prog(t, T0 + 0.05, T0 + 1.05, ease.inOutCubic);
  const s = headS(t);
  const hx = wx(s), hy = wy(lossEma(s));
  const z = Math.exp(lerp(0, Math.log(3.3), k));
  return { z, fx: lerp(W / 2, hx, k), fy: lerp(H / 2, hy, k), sx: lerp(W / 2, HX, k), sy: lerp(H / 2, HY, k) };
}
export const toScreen = (cam: Cam, x: number, y: number) => ({ x: cam.sx + (x - cam.fx) * cam.z, y: cam.sy + (y - cam.fy) * cam.z });

export interface ChartOpts {
  /** extra loss multiplier for steps after the spike step (singular) */
  blow?: (s: number) => number;
  /** screen-space warp applied to every vertex (lensing) */
  warp?: (x: number, y: number) => [number, number];
  alpha?: number;
  /** grad-norm band opacity */
  band?: number;
  /** how far up the grad-norm explodes after the spike (0..1) */
  gExplode?: number;
  /** dashed scaling-law forecast ahead of the head */
  forecast?: number;
  /** opacity of the blown-up (red) part of the curve */
  hotAlpha?: number;
}

/** Draw the chart (grid, seeds, raw + EMA loss, grad-norm band) into a 2D LineBatch. Returns the head's screen point. */
export function drawChart(lb: LineBatch, t: number, cam: Cam, o: ChartOpts = {}) {
  const A = o.alpha ?? 1;
  const W2 = o.warp ?? ((x: number, y: number) => [x, y] as [number, number]);
  const sH = headS(t);
  const sAt = (x: number) => (x - cam.sx) / cam.z + cam.fx; // world x at screen x
  const s0 = Math.max(0, (sAt(-40) - 160) / 0.036);
  const pxPerStep = 0.036 * cam.z;
  const blow = o.blow ?? (() => 1);
  const seg = (ax: number, ay: number, bx: number, by: number, w: number, c: RGB, a: number) => {
    const p = W2(ax, ay), q = W2(bx, by);
    lb.seg2(p[0], p[1], q[0], q[1], w, c, a * A);
  };
  const P = (s: number, L: number) => toScreen(cam, wx(s), wy(L));

  // ---- grid: log loss levels and step ticks
  const g = LIN.graphite, tl = LIN.teal;
  for (const L of [2.0, 2.25, 2.5, 3.0, 3.5, 4.0, 4.5]) {
    const y = toScreen(cam, 0, wy(L)).y;
    if (y < -20 || y > H + 20) continue;
    for (let x = 0; x < W; x += 60) seg(x, y, x + 60, y, 1, g, 0.32);
  }
  const zk = smoothstep(1.6, 2.6, cam.z);
  for (const [step, a] of [[5000, 1 - zk], [1000, zk]] as const) {
    if (a < 0.02) continue;
    const first = Math.ceil(s0 / step) * step;
    for (let s = first; s <= sH + 20000; s += step) {
      const x = toScreen(cam, wx(s), 0).x;
      if (x > W + 10) break;
      for (let y = 100; y < H - 120; y += 60) seg(x, y, x, y + 60, 1, g, 0.22 * a);
    }
  }

  // ---- sibling seeds (faint), then raw, then EMA
  const ds = Math.max(4, 5 / pxPerStep);
  const seedA = 0.55;
  for (let k = 1; k < 19; k++) {
    let prev: { x: number; y: number } | null = null;
    const col = mix3(LIN.blood, LIN.teal, (k % 5) / 5);
    for (let s = s0; s <= sH; s += ds * 1.5) {
      const p = P(s, lossEma(s, k));
      if (prev) seg(prev.x, prev.y, p.x, p.y, 1.1, col, seedA * (0.4 + 0.6 * ((k * 7) % 5) / 5));
      prev = p;
    }
  }
  // raw
  {
    let prev: { x: number; y: number } | null = null;
    const d = Math.max(2, 3.5 / pxPerStep);
    for (let s = s0; s <= sH; s += d) {
      const p = P(s, lossRaw(s) * blow(s));
      if (prev) seg(prev.x, prev.y, p.x, p.y, 1.2, LIN.teal, 0.55);
      prev = p;
    }
  }
  // EMA (bright mint), with a hot tail near the head
  let head = P(sH, lossEma(sH) * blow(sH));
  {
    let prev: { x: number; y: number } | null = null;
    const d = Math.max(2, 4 / pxPerStep);
    const sig = LIN.signal;
    for (let s = s0; s <= sH + 0.5 * d; s += d) {
      const ss = Math.min(s, sH);
      const p = P(ss, lossEma(ss) * blow(ss));
      if (prev) {
        const near = Math.exp(-(sH - ss) * pxPerStep / 260);
        const hot = clamp((blow(ss) - 1) * 4);
        seg(prev.x, prev.y, p.x, p.y, 2.6 + 1.6 * near + 2 * hot, mix3(mul(sig, 0.9 + 1.6 * near), mul(LIN.red, 2.2), hot), hot > 0 ? (o.hotAlpha ?? 1) : 1);
      }
      prev = p;
    }
    if (prev) head = prev;
  }

  // ---- forecast: the fitted power law extrapolated ahead of the head (dashed)
  const fc = o.forecast ?? 0;
  if (fc > 0.01) {
    const d = 14 / pxPerStep;
    for (let s = sH + d * 0.6, i = 0; i < 160; s += d, i++) {
      const p = P(s, lossMean(s)), q = P(s + d * 0.5, lossMean(s + d * 0.5));
      if (p.x > W + 20) break;
      seg(p.x, p.y, q.x, q.y, 1.6, LIN.signal, 0.35 * fc * (1 - i / 160));
    }
  }

  // ---- grad-norm band (screen space, synchronised with the main chart's step scale)
  const band = o.band ?? 0;
  if (band > 0.01) {
    const yb = 945, ys = 58; // baseline, px per unit
    const clipY = yb - ys * 1.0;
    for (let x = 0; x < W; x += 14) seg(x, clipY, x + 7, clipY, 1, LIN.red, 0.45 * band);
    seg(0, yb, W, yb, 1, g, 0.5 * band);
    let prev: { x: number; y: number } | null = null;
    const d = Math.max(2, 3 / pxPerStep);
    const ge = o.gExplode ?? 0;
    const KS = kicksIn(T0, Math.min(SPIKE_T, headT(sH)), 0.5).map((k) => [headS(k[0]), k[1]] as const);
    for (let s = Math.max(s0, sH - (head.x + 40) / pxPerStep); s <= sH; s += d) {
      const x = head.x + (s - sH) * pxPerStep;
      let v = gnorm(s);
      for (const ks of KS) v += 0.16 * ks[1] * Math.exp(-(((s - ks[0]) / (6 / Math.max(0.2, pxPerStep * 0.2))) ** 2)); // v2: a tick on every kick
      if (ge > 0 && s > headS(SPIKE_T)) v += Math.pow((s - headS(SPIKE_T)) / 60, 3) * ge;
      const y = Math.max(-200, yb - ys * Math.min(v, 30));
      if (prev) seg(prev.x, prev.y, x, y, v > 1 ? 2.2 : 1.4, v > 1 ? mul(LIN.red, 1.6) : mix3(LIN.teal, LIN.signal, 0.4), 0.9 * band);
      prev = { x, y };
    }
  }
  return { head, sH, pxPerStep };
}

/** The lyric of `stable` (shared so `singular` can carry its tail across the cut). */
export function drawStableWords(c: CanvasRenderingContext2D, t: number, w: Record<string, Word>) {
    // ---- lyrics. drift left very slowly with the chart
    const drift = -(t - T0) * 16;
    // We had a
    const sz1 = 72, f1 = F.archivo(100, 700);
    let x = 470 + drift, y = 372;
    for (const k of ['We', 'had', 'a'] as const) {
      const wd = w[k]!;
      const a = land(t, wd.start, 0.2);
      if (a > 0) {
        const ww = txt(c, wd.w, f1, sz1, x, y + 26 * (1 - a), { color: 'bone', alpha: a * 0.95 });
        x += ww + sz1 * 0.26;
      } else {
        c.save(); c.font = `${sz1}px "${f1}"`; x += c.measureText(wd.w).width + sz1 * 0.26; c.restore();
      }
    }
    // stable: Cormorant italic, written left->right with the sung progress
    {
      const wd = w.stable!, a = land(t, wd.start, 0.35, ease.outCubic);
      if (a > 0) {
        const p = clamp((t - wd.start) / (wd.end - wd.start));
        const fam = F.serif(600, true), sz = 236;
        c.save();
        c.globalAlpha = a;
        c.shadowColor = rgba('signal', 0.45); c.shadowBlur = 26;
        // reveal with a soft wipe (ink being laid down)
        const wpx = 610 * prog(t, wd.start, wd.start + 0.42, ease.outCubic);
        c.beginPath(); c.rect(870 + drift - 40, 120, wpx + 60, 360); c.clip();
        wipeWord(c, 'stable', fam, sz, 870 + drift, 398, 0.25 + 0.75 * p, 'signal', 0.55, 'signal', 1);
        c.restore();
      }
    }
    // training run
    {
      const fam = F.archivo(112, 800), sz = 132;
      const wt = w.training!, wr = w.run!;
      const a1 = land(t, wt.start, 0.24), a2 = land(t, wr.start, 0.2);
      c.save(); c.font = `${sz}px "${fam}"`;
      const wT = c.measureText('training ').width, wR = c.measureText('run').width; c.restore();
      const x0 = W / 2 - (wT + wR) / 2 + drift * 0.6 + 40, y0 = 790;
      if (a1 > 0) {
        c.save(); c.beginPath(); c.rect(0, y0 - sz, W, sz * 1.35); c.clip();
        txt(c, 'training', fam, sz, x0, y0 + sz * 0.9 * (1 - a1), { color: 'bone', alpha: 0.96 });
        c.restore();
      }
      if (a2 > 0) {
        c.save(); c.beginPath(); c.rect(0, y0 - sz, W, sz * 1.35); c.clip();
        c.shadowColor = rgba('signal', 0.6); c.shadowBlur = 24 * a2;
        txt(c, 'run', fam, sz, x0 + wT, y0 + sz * 0.9 * (1 - a2), { color: 'signal' });
        c.restore();
      }
    }
}

// ---------------------------------------------------------------- v3 (WP-3)
/** The plate's step numbers on the HUD's scale: the chart's world step s maps to the real run (the whole
 *  curve is steps 0 … 143k; the spike at s 41 213 is step 143 213, rewound to ckpt 143 000 in `optim`). */
export const DS = 3.475;
export const dispStep = (s: number) => Math.round(s * DS);
export const fmtStep = (n: number) => n.toLocaleString('en-US').replace(/,/g, ' ');
/** singular's log, step by step (the HUD reads the same table) */
export const SPIKE_LOG: [number, number, number, number][] = [
  // dt after SPIKE_T, step, loss, ‖g‖
  [-0.02, 143_210, 2.026, 0.41], [0.03, 143_211, 2.031, 0.44], [0.07, 143_212, 2.114, 3.82], [0.11, 143_213, 4.97, 117.6],
  [0.15, 143_214, 38.2, 2.1e4], [0.19, 143_215, Infinity, Infinity], [0.23, 143_216, NaN, NaN],
];
export function runAt(t: number): { step: number; loss: number } {
  if (t < SPIKE_T - 0.02) { const s = headS(t); return { step: dispStep(s), loss: lossEma(s) }; }
  let r = SPIKE_LOG[0]!;
  for (const x of SPIKE_LOG) if (t >= SPIKE_T + x[0]) r = x;
  return { step: r[1], loss: r[2] };
}

/**
 * v3 zh medium for the calm run: a train.log tail in the lower right whose newest line is the subtitle as a
 * comment. Entropy is low, so nothing in it moves (no jitter, no scanline shear): the calm before the spike.
 */
export function drawRunLog(c: CanvasRenderingContext2D, t: number, alpha: number, draw: (x: number, y: number) => void) {
  if (alpha <= 0.01) return;
  const x = 1250, y = 930;
  c.save(); c.globalAlpha *= alpha;
  c.font = font(F.mono(400), 14); c.textBaseline = 'alphabetic';
  // two log lines, updated every 0.25 s (a step every ~870 at this scale)
  const tq = Math.floor((t - T0) / 0.25) * 0.25 + T0;
  for (let k = 0; k < 2; k++) {
    const s = headS(tq - (1 - k) * 0.25);
    c.fillStyle = rgba('ash', k ? 0.72 : 0.42);
    c.fillText(`[${fmtStep(dispStep(s)).padStart(7, ' ')}]  loss ${lossEma(s).toFixed(4)}  lr ${(3e-4 * (0.5 + 0.5 * Math.cos(Math.PI * dispStep(s) / 600_000))).toExponential(2)}  ‖g‖ ${gnorm(s).toFixed(2)}`, x, y + k * 22);
  }
  c.restore();
  draw(x, y + 62);
}

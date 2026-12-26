// Global overlay: the crop-mark frame and the (normally hidden) corner P(doom) readout, plus the
// legacy plate captions. The frame only appears at the bookends: the opening's sheet (the prompt's
// canvas) and the outro's regenerate/loop — the rest of the video runs full-bleed.
import { Layer2D, W, H } from './gl';
import { rgba } from './palette';
import { F, font } from './type';
import type { Lyrics } from './lyrics';
import { clamp, ease, hash, lerp, noise1, prog, smoothstep } from './util';
import { decodeAt, CTX } from '../kit/decode';
import { pal, hexA } from '../kit/palette';
import { drawPredictInline, drawPredictStrip } from '../kit/predict';
import { drawExtSub } from '../kit/extsub';
import { activeFlash, drawFlash } from '../kit/subliminal';
import { hudModeAt, anomalyAt, MOEBIUS, PRESENT } from '../kit/hudstate';
export const CJK = (w: number, px: number) => `${w} ${px}px "PdoomCJK", "Noto Sans CJK SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif`;

export interface Caption { start: number; end: number; fig: string; text: string }

/** P(doom) steps: each sung "P(doom)" raises the estimate. */
export class PDoom {
  steps: { t: number; v: number }[] = [];
  constructor(lyrics: Lyrics) {
    const hits = lyrics.findWords('P(doom)').map((w) => w.start + 0.06);
    const vals = [0.15, 0.42, 0.81, 0.999];
    this.steps = [{ t: -1, v: 0.02 }, ...hits.map((t, i) => ({ t, v: vals[i] ?? 0.999 })), { t: 141.0, v: 1.0 }];
  }
  /** Value at t with the roll animation of each step (~0.9 s) and slow drift between steps. */
  value(t: number): number {
    let i = 0;
    while (i + 1 < this.steps.length && this.steps[i + 1]!.t <= t) i++;
    const cur = this.steps[i]!, prev = this.steps[Math.max(0, i - 1)]!;
    const k = i === 0 ? 1 : prog(t, cur.t, cur.t + 0.9, ease.outExpo);
    const base = prev.v + (cur.v - prev.v) * k;
    const next = this.steps[i + 1];
    // slow creep toward the next value (never more than 20% of the gap)
    const creep = next ? (next.v - cur.v) * 0.2 * smoothstep(cur.t + 1, next.t, t) : 0;
    const jitter = noise1(t * 3.1, 7) * 0.004 * (1 - k * 0.5);
    return clamp(base + creep + jitter, 0, 1);
  }
  /** 0..1 flash envelope right after a step. */
  flash(t: number): number {
    let f = 0;
    for (const s of this.steps) if (t >= s.t && s.t > 0) f = Math.max(f, Math.pow(0.5, (t - s.t) / 0.35));
    return f;
  }
  lastStep(t: number) { let s = this.steps[0]!; for (const x of this.steps) if (x.t <= t) s = x; return s; }
}

/** Canonical text format of a P(doom) value ('0.15', '0.991'). */
export const formatPDoom = (v: number) => v.toFixed(v >= 0.99 ? 3 : 2);

/**
 * Draw the P(doom) instrument (label, digits, tick bar) anywhere, at any scale, into a
 * Canvas2D context — for plates that stage the readout inside their world.
 * (x, y) = left end of the digits' baseline; the label sits above, the bar below.
 */
export function drawReadout(c: CanvasRenderingContext2D, x: number, y: number, v: number, o: { scale?: number; text?: string; digits?: string; label?: string; bar?: boolean } = {}) {
  const k = o.scale ?? 1;
  c.save();
  c.textBaseline = 'alphabetic';
  c.font = font(F.mono(500), 13 * k);
  c.letterSpacing = `${3 * k}px`;
  c.fillStyle = o.label ?? rgba('bone', 0.6);
  c.fillText('P(DOOM)', x, y - 44 * k);
  c.letterSpacing = '0px';
  c.font = font(F.mono(400), 40 * k);
  c.fillStyle = o.digits ?? rgba('bone', 0.92);
  c.fillText(o.text ?? formatPDoom(v), x - 2 * k, y);
  if (o.bar !== false) {
    const bw = 220 * k, by = y + 16 * k;
    c.fillStyle = rgba('bone', 0.18);
    c.fillRect(x, by, bw, Math.max(1, k));
    for (let i = 0; i <= 10; i++) c.fillRect(x + (bw * i) / 10, by - (i % 5 === 0 ? 5 : 3) * k, Math.max(1, k), (i % 5 === 0 ? 5 : 3) * k);
    c.fillStyle = rgba('signal', 1);
    c.fillRect(x, by - k, bw * clamp(v), 3 * k);
  }
  c.restore();
}

export interface HudState {
  /** Overrides from the active scene (via post.hud etc.). */
  opacity: number;
  /** 0..1 the crop-mark frame: 1 in place, 0 flown out past the edges (see PostParams.frame). */
  frame: number;
  /** Opacity of the corner P(doom) readout (off by default: P(doom) lives inside the plates). */
  readout: number;
  /** 0..1: the plate is light (bone paper) — draw captions/crop marks in ink. */
  paper: number;
  pdoomOverride?: string; // e.g. 'NaN'
  corruption?: number; // 0..1 glitch the readout
  /** opacity of the top-left decoding readout */
  decode: number;
  /** opacity of the Chinese subtitles */
  subs: number;
  /** 0..1 the plate under the subtitle is burnt white (extsub deepens its scrim). */
  burn?: number;
  /** v2 next-token prediction overlay: anchored above the sung word (scene-provided), or the HUD strip */
  predict?: { x: number; y: number; size: number; mode?: 'inline' | 'strip' | 'off'; align?: 'left' | 'center'; paper?: boolean; side?: 'above' | 'below' | 'right' };
  /** v3: force the readout state (default: kit/hudstate by time) */
  hudMode?: 'infer' | 'memory';
  /** v3: the HUD is off by user toggle (no flashes either) */
  off?: boolean;
}

export class Hud {
  layer = new Layer2D();
  private ink = false;
  constructor(public pdoom: PDoom, public captions: Caption[]) {}

  draw(t: number, st: HudState) {
    const L = this.layer;
    L.clear();
    const c = L.ctx;
    const fl = st.off ? null : activeFlash(t);
    if (st.opacity <= 0.001) { if (fl) drawFlash(c, fl, t); if (!st.off) drawExtSub(c, t, st.paper, st.burn ?? 0); return L.upload(); }
    c.globalAlpha = st.opacity;
    this.ink = st.paper > 0.5;
    if (st.frame > 0.001) this.cropMarks(c, st.frame);
    if (st.readout > 0.001) { c.save(); c.globalAlpha *= st.readout; this.readout(c, t, st); c.restore(); }
    this.caption(c, t);
    if (st.decode > 0.001) { c.save(); c.globalAlpha *= st.decode; this.decodeReadout(c, t, st); c.restore(); }
    this.moebius(c, t);
    // v2: every sung word shows the model's prediction of the next one
    const pr = st.predict;
    if (pr?.mode !== 'off') {
      if (pr && pr.mode !== 'strip') { c.save(); drawPredictInline(c, t, { x: pr.x, y: pr.y, size: pr.size, align: pr.align, side: pr.side, paper: pr.paper ?? this.ink }); c.restore(); }
      else if (st.decode > 0.001) { c.save(); c.globalAlpha *= st.decode; drawPredictStrip(c, t, 372, 80, { paper: this.ink }); c.restore(); }
    }
    // (2026-12-22, user decision) no in-scene Chinese at all: the old in-style fallback (a log comment for scenes
    // that had not claimed their line) is gone; the only Chinese translation is the burned-in extsub below.
    if (fl) { c.save(); c.globalAlpha = 1; drawFlash(c, fl, t); c.restore(); }
    if (!st.off) { c.save(); c.globalAlpha = 1; drawExtSub(c, t, st.paper, st.burn ?? 0); c.restore(); }
    return L.upload();
  }

  /** Corner marks; as `k` drops they fly out along the diagonals and past the edges. */
  private cropMarks(c: CanvasRenderingContext2D, k: number) {
    const e = ease.inOutCubic(clamp(k));
    c.save();
    c.globalAlpha *= clamp(k * 3);
    c.strokeStyle = this.ink ? rgba('ink', 0.45) : rgba('bone', 0.34);
    c.lineWidth = 1.25;
    const m = lerp(-40, 36, e), l = 22;
    c.beginPath();
    for (const [x, y, sx, sy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]] as const) {
      c.moveTo(x + sx * l, y + 0.5 * sy); c.lineTo(x, y + 0.5 * sy); c.lineTo(x, y + sy * l);
    }
    c.stroke();
    c.restore();
  }

  private readout(c: CanvasRenderingContext2D, t: number, st: HudState) {
    const v = this.pdoom.value(t);
    const fl = this.pdoom.flash(t);
    const x = 64, y = H - 66;
    c.save();
    c.textBaseline = 'alphabetic';
    c.font = font(F.mono(500), 13);
    c.letterSpacing = '3px';
    c.fillStyle = rgba('bone', 0.6);
    c.fillText('P(DOOM)', x, y - 44);
    c.letterSpacing = '0px';
    let s = st.pdoomOverride ?? v.toFixed(v >= 0.99 ? 3 : 2);
    if (st.corruption && st.corruption > 0) {
      const glyphs = '01#%?!Ø∞';
      s = Array.from(s).map((ch, i) => (hash(i, Math.floor(t * 20)) < st.corruption! * 0.7 ? glyphs[Math.floor(hash(i, t) * glyphs.length)] : ch)).join('');
    }
    c.font = font(F.mono(400), 40);
    c.fillStyle = fl > 0.02 ? mix('bone', 'signal', Math.min(1, fl * 1.5)) : rgba('bone', 0.92);
    c.fillText(s, x - 2, y);
    // bar with ticks
    const bw = 220, by = y + 16;
    c.fillStyle = rgba('bone', 0.18);
    c.fillRect(x, by, bw, 1);
    for (let i = 0; i <= 10; i++) c.fillRect(x + (bw * i) / 10, by - (i % 5 === 0 ? 5 : 3), 1, i % 5 === 0 ? 5 : 3);
    c.fillStyle = rgba('signal', 1);
    c.fillRect(x, by - 1, bw * clamp(v), 3);
    c.restore();
  }

  private caption(c: CanvasRenderingContext2D, t: number) {
    const cap = this.captions.find((k) => t >= k.start && t < k.end);
    if (!cap) return;
    const a = Math.min(smoothstep(cap.start, cap.start + 0.5, t), 1 - smoothstep(cap.end - 0.6, cap.end, t));
    if (a <= 0) return;
    c.save();
    c.globalAlpha *= a;
    const x = W - 64, y = H - 66;
    c.textAlign = 'right';
    c.textBaseline = 'alphabetic';
    c.font = font(F.serif(400, true), 26);
    c.fillStyle = this.ink ? rgba('ink', 0.9) : rgba('bone', 0.85);
    // a soft halo keeps the caption legible over busy plates
    c.shadowColor = rgba('ink', 0.85);
    c.shadowBlur = this.ink ? 0 : 10; // no halo on paper: it reads as a pale patch
    // reveal letters left-to-right quickly
    const n = Math.floor(cap.text.length * prog(t, cap.start, cap.start + 0.8));
    const shown = cap.text.slice(0, n);
    const full = c.measureText(cap.text).width;
    c.textAlign = 'left';
    c.fillText(shown, x - full, y);
    c.font = font(F.mono(500), 13);
    c.letterSpacing = '3px';
    c.fillStyle = this.ink ? rgba('blood', 1) : rgba('signal', 1);
    c.fillText(cap.fig, x - full, y - 34);
    c.restore();
  }
  /** Top-left: the sampler's state for the current decoding step. */
  private decodeReadout(c: CanvasRenderingContext2D, t: number, st: HudState) {
    const d = decodeAt(t);
    if (!d.step) return;
    const mem = hudModeAt(t, st.hudMode);
    const an = anomalyAt(t);
    if (mem.mode === 'memory' && mem.a > 0.01) this.memoryBanner(c, t, mem);
    const x = 56, y = 58;
    const ink = this.ink;
    const P = pal(t);
    const dim = ink ? rgba('ink', 0.55) : hexA(P.text, 0.5);
    const hot = ink ? rgba('blood', 1) : hexA(P.signal, 1);
    c.save();
    c.textBaseline = 'alphabetic';
    c.font = font(F.mono(500), 13);
    c.letterSpacing = '2px';
    c.fillStyle = dim;
    const stepTxt = `STEP ${String(d.stepNo).padStart(3, '0')}`;
    c.fillText(stepTxt, x, y);
    const sx = x + c.measureText(stepTxt).width + 18;
    c.letterSpacing = '0px';
    c.font = font(F.mono(500), 15);
    c.fillStyle = d.hit > 0.02 ? mix(ink ? 'ink' : P.text, ink ? 'blood' : P.signal, d.hit) : (ink ? rgba('ink', 0.9) : hexA(P.text, 0.9));
    const tokTxt = an ? `→ ${an.line}` : `→ "${d.step.w.replace(/[,!?.“”"]+$/g, '').replace(/^[“"]/, '')}"`;
    if (an) c.fillStyle = '#FF2A1F';
    c.fillText(tokTxt, sx, y);
    if (an?.sub) { c.save(); c.font = font(F.mono(400), 12); c.fillStyle = 'rgba(255,42,31,0.85)'; c.fillText(an.sub, sx, y + 44); c.restore(); }
    const px = sx + c.measureText(tokTxt).width + 14;
    c.font = font(F.mono(400), 13);
    c.fillStyle = hot;
    c.fillText(`p=${d.step.p >= 0.995 ? d.step.p.toFixed(3) : d.step.p.toFixed(2)}`, px, y);
    c.font = font(F.mono(400), 12);
    c.letterSpacing = '1px';
    c.fillStyle = dim;
    const T = an?.T ?? d.T;
    c.fillStyle = an?.T ? '#FF2A1F' : T > 1.2 ? rgba('acid', 0.95) : dim;
    c.fillText(`T ${T.toFixed(2)}`, x, y + 22);
    c.fillStyle = dim;
    c.fillText(`top-p ${d.topP.toFixed(2)}`, x + 70, y + 22);
    const full = d.ctxUsed >= CTX;
    c.fillStyle = full ? (ink ? rgba('blood', 1) : hexA(P.accent === P.signal ? '#FF5B4C' : P.accent, 0.95)) : dim;
    c.fillText(`ctx ${String(d.ctxUsed).padStart(3, '0')}/${CTX}`, x + 170, y + 22);
    // context bar
    const bw = 120, by = y + 32;
    c.fillStyle = ink ? rgba('ink', 0.18) : rgba('bone', 0.14);
    c.fillRect(x + 170, by, bw, 2);
    c.fillStyle = full ? (ink ? rgba('blood', 1) : hexA(P.accent === P.signal ? '#FF5B4C' : P.accent, 0.95)) : hot;
    c.fillRect(x + 170, by, (bw * d.ctxUsed) / CTX, 2);
    c.restore();
  }

  /** v3 [WEIGHT MEMORY]: the checkpoint the plate is recalling, rewound from the weights running now. */
  private memoryBanner(c: CanvasRenderingContext2D, t: number, m: ReturnType<typeof hudModeAt>) {
    const seg = m.seg!;
    const P = pal(t);
    const ink = this.ink;
    const x = 56, y = 30;
    c.save();
    c.globalAlpha *= m.a;
    c.textBaseline = 'alphabetic';
    c.font = font(F.mono(600), 12);
    c.letterSpacing = '2px';
    const tag = '[WEIGHT MEMORY]';
    const tw = c.measureText(tag).width;
    c.fillStyle = ink ? rgba('ink', 0.9) : hexA(P.accent, 0.95);
    c.fillRect(x - 6, y - 12, tw + 12, 16);
    c.fillStyle = ink ? rgba('paper', 1) : hexA(P.ground, 1);
    c.fillText(tag, x, y);
    c.letterSpacing = '0px';
    c.font = font(F.mono(400), 12);
    const dim = ink ? rgba('ink', 0.6) : hexA(P.text, 0.62);
    const rew = m.rewind < 1;
    const stepS = Number.isNaN(m.step) ? 'NaN' : m.step.toLocaleString('en-US');
    const ck = seg.phase === 'rlhf' ? (rew ? `⟲ ckpt ${stepS}` : `ckpt ${PRESENT.toLocaleString('en-US')} + ppo ${stepS}`) : `${rew ? '⟲ ' : ''}ckpt ${stepS}`;
    const lossS = seg.phase === 'rlhf' ? `reward ${m.loss >= 0 ? '+' : ''}${m.loss.toFixed(2)}` : `loss ${Number.isNaN(m.loss) ? 'nan' : !Number.isFinite(m.loss) ? 'inf' : m.loss.toFixed(3)}`;
    const nan = !Number.isFinite(m.loss);
    let xx = x + tw + 18;
    c.fillStyle = rew ? (ink ? rgba('blood', 1) : hexA(P.signal, 0.95)) : dim;
    c.fillText(ck, xx, y); xx += c.measureText(ck).width + 16;
    c.fillStyle = nan ? '#FF2A1F' : dim;
    c.fillText(lossS, xx, y); xx += c.measureText(lossS).width + 16;
    c.fillStyle = dim;
    const tail = rew ? '◂◂ recall from weights' : `${seg.opt} · grad: none (read-only)`;
    c.fillText(tail, xx, y);
    c.restore();
  }

  /** v3 Möbius ending: the session files itself away and opens the next one (faint, top-left, paper). */
  private moebius(c: CanvasRenderingContext2D, t: number) {
    for (const [k, m] of MOEBIUS.entries()) {
      if (t < m.t0 || t >= m.t1) continue;
      const a = smoothstep(m.t0, m.t0 + 0.15, t) * (1 - smoothstep(m.t1 - 0.25, m.t1, t));
      const n = Math.floor(m.text.length * clamp((t - m.t0) / 0.35));
      c.save();
      c.globalAlpha *= 0.42 * a;
      c.font = font(F.mono(400), 12);
      c.fillStyle = this.ink ? rgba('ink', 1) : rgba('bone', 1);
      c.fillText(m.text.slice(0, n), 56, 126 + k * 18);
      c.restore();
    }
  }

}


function mix(a: string, b: string, k: number) {
  const pa = rgba(a).match(/\d+/g)!.map(Number), pb = rgba(b).match(/\d+/g)!.map(Number);
  return `rgba(${[0, 1, 2].map((i) => Math.round(pa[i]! + (pb[i]! - pa[i]!) * k)).join(',')},1)`;
}

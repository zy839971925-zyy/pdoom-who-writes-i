// v2 sampling device: NEXT-TOKEN PREDICTION, replacing v1's roulette ring.
//
// The moment a word is sung, the model has already moved on: above that word a compact candidate stack
// pops up with the distribution over the NEXT word (top-k at the current temperature, authored rivals
// from data/candidates.json via kit/decode). It breathes while the singer holds the word; a beat before
// the next word lands, the chosen candidate lights up in the signal colour, the rejected rows collapse
// (struck through, in the rival colour) and the chosen token drops into the line as the next sung word.
// Often the chosen word is NOT the favourite (P(doom) 0.15 beats "dose" 0.21): sampling, not argmax.
//
// Pure function of t. Three views share one state (`predictAt`):
//   drawPredictInline(c, t, anchor)  compact stack above the sung word (scenes pass the anchor through
//                                    post.predict so the HUD draws it, or draw it themselves)
//   drawPredictStrip(c, t, x, y)     minimal one-line HUD strip (the default when no anchor is given)
//   drawPredictHero(c, t, rect)      big instrument for the sampler / temperature scenes: logits, softmax
//                                    bars, T, the top-p cut and an inverse-CDF draw u ~ U(0,1) on a
//                                    straight cumulative ruler (no wheel)
import { STEPS, distribution, temperatureAt, topPAt, type Step } from './decode';
import { pal, hexA, type Pal } from './palette';
import { F, font } from '../engine/type';
import { clamp, ease, hash, lerp, noise1, prog } from '../engine/util';

export interface Cand { w: string; p: number; chosen: boolean; other?: boolean; logit: number; rank: number }
export interface PredState {
  cur: Step; // the word just sung (anchor)
  next: Step; // the word being predicted
  cands: Cand[]; // sorted by p (desc), k rows (+ tail row last if `tail`)
  T: number;
  topP: number;
  /** 0..1 pop-in after cur's onset */
  appear: number;
  /** 0..1 the decision: chosen row lights up (starts `lead` s before next's onset) */
  decide: number;
  /** 0..1 after next's onset: rejected rows collapse, chosen flies into the line (state then belongs to the next pair) */
  resolve: number;
  /** 0..1 fade for long gaps (line ends) */
  alive: number;
  /** the uniform draw that lands inside the chosen candidate's interval of the cumulative ruler */
  u: number;
  age: number;
  gap: number;
}

const clean = (w: string) => w.replace(/^[“"‘']+/, '').replace(/[,!?.”"’]+$/g, '');
const LEAD = 0.1; // how early (s) the chosen row lights before its word is sung
const RESOLVE = 0.16; // how long the collapse runs after the onset

/** Candidate list for predicting `next` at temperature T: top `k` by p, plus a tail row. */
export function candidates(next: Step, T: number, k = 5): Cand[] {
  const d = distribution(next, T);
  const tail = d.find((x) => x.other)!;
  const rows = d.filter((x) => !x.other).sort((a, b) => b.p - a.p).slice(0, k - 1);
  if (!rows.some((r) => r.chosen)) rows[rows.length - 1] = d.find((x) => x.chosen)!;
  const zmax = Math.log(Math.max(...rows.map((r) => r.p)));
  const out: Cand[] = rows.map((r, i) => ({ w: clean(r.w), p: r.p, chosen: r.chosen, logit: 3.2 + Math.log(r.p) - zmax, rank: i }));
  out.push({ w: '…', p: tail.p, chosen: false, other: true, logit: 3.2 + Math.log(Math.max(1e-6, tail.p)) - zmax, rank: out.length });
  return out;
}

/** Index of the pair (cur = STEPS[i], next = STEPS[i+1]) active at t, or -1. */
function pairAt(t: number) {
  let lo = 0, hi = STEPS.length - 1, best = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (STEPS[m]!.start <= t) { best = m; lo = m + 1; } else hi = m - 1; }
  return best;
}

export function stateFor(i: number, t: number, k = 5): PredState | null {
  const cur = STEPS[i], next = STEPS[i + 1];
  if (!cur || !next) return null;
  const T = temperatureAt(t);
  const gap = next.start - cur.start, age = t - cur.start;
  const cands = candidates(next, T, k);
  // cumulative ruler in display order; u lands inside the chosen interval
  let acc = 0, u = 0;
  for (const c of cands) { if (c.chosen) u = acc + c.p * (0.25 + 0.5 * hash(next.gi, 31)); acc += c.p; }
  return {
    cur, next, cands, T, topP: topPAt(t), gap, age, u,
    appear: ease.outBack(clamp((age - 0.07) / 0.14)), // waits for the previous stack's collapse
    decide: prog(t, next.start - Math.min(LEAD, gap * 0.35), next.start, ease.outCubic),
    resolve: clamp((t - next.start) / RESOLVE),
    // a stack that waits through a long gap (line ends, held notes) dims after 1.4 s and wakes for the decision
    alive: gap > 2.2 ? Math.max(1 - prog(age, 1.2, 1.6), prog(t, next.start - 0.45, next.start - 0.2)) * 0.75 + 0.25 : 1,
  };
}
/** The prediction shown at t: the pair whose `cur` was sung most recently. */
export function predictAt(t: number, k = 5): PredState | null {
  const i = pairAt(t);
  return i < 0 ? null : stateFor(i, t, k);
}
/** The pair that just resolved (for drawing its collapse during the first RESOLVE s of the next word). */
export function resolvingAt(t: number, k = 5): PredState | null {
  const i = pairAt(t);
  if (i < 1) return null;
  const s = stateFor(i - 1, t, k);
  return s && s.resolve < 1 ? s : null;
}

// ------------------------------------------------------------------ drawing
export interface InlineOpts {
  /** word box: left x and baseline y of the sung word, and its font size (px) */
  x: number; y: number; size: number;
  align?: 'left' | 'center';
  paper?: boolean;
  k?: number; // rows (default 5 incl. tail)
  scale?: number; // overall scale (default from size)
  alpha?: number;
  palette?: Pal;
  /** where the stack sits relative to the word: above (default), below, or 'right' (x = the word's right
   *  edge + gap, stack bottom on the baseline) for huge words that leave no room above */
  side?: 'above' | 'below' | 'right';
}

/** Compact next-token stack above the sung word. Draws the outgoing (collapsing) stack too. */
export function drawPredictInline(c: CanvasRenderingContext2D, t: number, o: InlineOpts) {
  const P = o.palette ?? pal(t);
  const st = predictAt(t, o.k ?? 5);
  const old = resolvingAt(t, o.k ?? 5);
  const sc = o.scale ?? clamp(0.75 + o.size / 400, 0.8, 1.35);
  if (old) stack(c, t, old, o, sc, P, true);
  if (st) stack(c, t, st, o, sc, P, false);
}

function stack(c: CanvasRenderingContext2D, t: number, st: PredState, o: InlineOpts, sc: number, P: Pal, outgoing: boolean) {
  const rows = st.cands;
  const rh = 21 * sc, colW = 104 * sc, barMax = 132 * sc, pad = 10 * sc;
  const w = colW + barMax + 64 * sc;
  const h = rows.length * rh + pad * 2 + 16 * sc;
  let x = o.align === 'center' ? o.x - w / 2 : o.x;
  x = clamp(x, 40, 1880 - w);
  const side = o.side ?? 'above';
  let yb = side === 'above' ? o.y - o.size * 0.86 - 14 * sc : side === 'right' ? o.y : o.y + o.size * 0.3 + h + 14 * sc; // bottom of the plate
  yb = clamp(yb, 100 + h, 960);
  const a0 = (o.alpha ?? 1) * (outgoing ? 1 - ease.inCubic(st.resolve) : clamp(st.appear * 1.4)) * st.alive;
  if (a0 <= 0.003) return;
  const pop = outgoing ? 1 : lerp(0.6, 1, st.appear);
  const ink = !!o.paper;
  const txt = ink ? '#141414' : P.text, dim = ink ? '#7A766E' : P.dim;
  const sig = ink ? '#0F6B5A' : P.signal, riv = ink ? '#9A8F80' : P.rival;
  c.save();
  c.globalAlpha *= a0;
  // pop from the word (scale about the plate's bottom-left)
  c.translate(x, yb); c.scale(pop, pop); c.translate(-x, -yb);
  // plate
  c.fillStyle = ink ? 'rgba(242,240,234,0.86)' : hexA(P.ground, 0.72);
  c.beginPath(); c.roundRect(x, yb - h, w, h, 8 * sc); c.fill();
  c.strokeStyle = hexA(dim, 0.45); c.lineWidth = 1; c.stroke();
  // little tail pointing at the word (down at it; left at it for side 'right')
  c.beginPath();
  if (side === 'right') { c.moveTo(x, yb - 12 * sc); c.lineTo(x - 8 * sc, yb - 4 * sc); c.lineTo(x, yb - 26 * sc); }
  else if (side === 'above') { c.moveTo(x + 18 * sc, yb); c.lineTo(x + 26 * sc, yb + 7 * sc); c.lineTo(x + 34 * sc, yb); }
  c.closePath();
  c.fillStyle = ink ? 'rgba(242,240,234,0.86)' : hexA(P.ground, 0.72); c.fill();
  // header
  c.font = font(F.mono(500), 11 * sc); c.letterSpacing = `${1.5 * sc}px`;
  c.fillStyle = hexA(dim, 0.9); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  c.fillText(`NEXT TOKEN · T ${st.T.toFixed(2)}`, x + pad, yb - h + pad + 9 * sc);
  c.letterSpacing = '0px';
  const pmax = Math.max(...rows.filter((r) => !r.other).map((r) => r.p));
  rows.forEach((r, i) => {
    const y = yb - h + pad + 16 * sc + (i + 0.8) * rh;
    const breathe = outgoing ? 0 : 0.035 * noise1(t * 2.3 + i * 7.1, st.next.gi);
    const grow = outgoing ? 1 : ease.outExpo(clamp((st.age - 0.07 - i * 0.018) / 0.16));
    let bw = barMax * clamp(r.p / pmax + breathe, 0, 1.05) * grow;
    const hot = r.chosen ? st.decide : 0;
    const rej = !r.chosen ? (outgoing ? ease.outCubic(st.resolve) : st.decide * 0.5) : 0;
    if (outgoing && !r.chosen) bw *= 1 - ease.inOutCubic(st.resolve);
    c.save();
    c.globalAlpha *= r.other ? 0.5 : 1 - 0.55 * rej;
    // token
    c.font = font(F.mono(r.chosen && hot > 0.5 ? 600 : 500), 15 * sc);
    c.textAlign = 'right';
    c.fillStyle = hot > 0 ? mixC(txt, sig, hot) : r.other ? dim : i === 0 ? txt : hexA(txt, 0.78);
    const label = r.other ? '…' : `"${r.w}"`;
    c.fillText(label, x + colW, y);
    if (rej > 0.2 && !r.other) {
      const tw = c.measureText(label).width;
      c.fillStyle = hexA(riv, 0.9);
      c.fillRect(x + colW - tw, y - 5 * sc, tw * clamp((rej - 0.2) / 0.5), 1.5 * sc);
    }
    // bar
    const bx = x + colW + 10 * sc, bh = (r.chosen ? 7 : 5) * sc * (1 + 0.5 * hot);
    c.fillStyle = hexA(dim, 0.18); c.fillRect(bx, y - 5 * sc - bh / 2, barMax, Math.max(1, sc));
    c.fillStyle = hot > 0 ? mixC(txt, sig, hot) : r.other ? hexA(dim, 0.6) : hexA(i === 0 ? txt : dim, i === 0 ? 0.85 : 0.75);
    if (hot > 0) { c.shadowColor = hexA(sig, 0.9); c.shadowBlur = 14 * hot; }
    c.beginPath(); c.roundRect(bx, y - 5 * sc - bh / 2, Math.max(2, bw), bh, bh / 2); c.fill();
    c.shadowBlur = 0;
    // p
    c.font = font(F.mono(400), 12.5 * sc); c.textAlign = 'left';
    c.fillStyle = hot > 0 ? mixC(dim, sig, hot) : dim;
    c.fillText(r.p >= 0.995 ? r.p.toFixed(3) : r.p.toFixed(2), bx + bw + 8 * sc, y);
    c.restore();
  });
  c.restore();
}

/** Minimal HUD strip: one line of candidates with hairline bars, chosen lights on the beat it is sung. */
export function drawPredictStrip(c: CanvasRenderingContext2D, t: number, x: number, y: number, o: { paper?: boolean; alpha?: number; palette?: Pal } = {}) {
  const P = o.palette ?? pal(t);
  const st = predictAt(t, 5);
  if (!st) return;
  const ink = !!o.paper;
  const txt = ink ? '#141414' : P.text, dim = ink ? '#7A766E' : P.dim, sig = ink ? '#0F6B5A' : P.signal, riv = ink ? '#9A8F80' : P.rival;
  const a = (o.alpha ?? 1) * clamp(st.appear * 1.5) * st.alive;
  if (a <= 0.003) return;
  c.save();
  c.globalAlpha *= a;
  c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  c.font = font(F.mono(500), 10.5); c.letterSpacing = '1.5px'; c.fillStyle = hexA(dim, 0.85);
  c.fillText('NEXT', x, y);
  c.letterSpacing = '0px';
  let cx = x + 44;
  const pmax = Math.max(...st.cands.map((r) => r.p));
  st.cands.forEach((r, i) => {
    if (r.other) return;
    const hot = r.chosen ? st.decide : 0, rej = r.chosen ? 0 : st.decide;
    c.font = font(F.mono(r.chosen && hot > 0.5 ? 600 : 400), 13);
    const label = r.w;
    const tw = c.measureText(label).width;
    const grow = ease.outExpo(clamp((st.age - 0.07 - i * 0.02) / 0.16));
    c.globalAlpha = a * (1 - 0.6 * rej);
    c.fillStyle = hot > 0 ? mixC(txt, sig, hot) : i === 0 ? hexA(txt, 0.9) : hexA(txt, 0.62);
    c.fillText(label, cx, y);
    c.fillStyle = hot > 0 ? mixC(dim, sig, hot) : hexA(dim, 0.7);
    c.fillRect(cx, y + 5, Math.max(1.5, tw * (r.p / pmax) * grow), hot > 0 ? 2.5 : 1.5);
    if (rej > 0.3) { c.fillStyle = hexA(riv, 0.85); c.fillRect(cx, y - 4.5, tw * clamp((rej - 0.3) / 0.5), 1); }
    c.font = font(F.mono(400), 10); c.fillStyle = hexA(dim, 0.8);
    c.fillText(r.p.toFixed(2), cx + tw + 4, y - 7);
    cx += tw + 40;
  });
  c.restore();
}

export interface HeroOpts { x: number; y: number; w: number; h: number; paper?: boolean; palette?: Pal; alpha?: number; k?: number; title?: string }
/**
 * The big instrument (sampler, temperature): one row per candidate with token, logit, a long softmax
 * bar and p; under it the cumulative ruler [0, 1] split into the candidates' intervals with the top-p
 * cut, and the draw u sweeping from 0 to its landing point (inverse CDF) exactly on the sung onset.
 */
export function drawPredictHero(c: CanvasRenderingContext2D, t: number, o: HeroOpts) {
  const P = o.palette ?? pal(t);
  const st = predictAt(t, o.k ?? 6);
  if (!st) return;
  const old = resolvingAt(t, o.k ?? 6);
  if (old) hero(c, t, old, o, P, true);
  hero(c, t, st, o, P, false);
}

function hero(c: CanvasRenderingContext2D, t: number, st: PredState, o: HeroOpts, P: Pal, outgoing: boolean) {
  const ink = !!o.paper;
  const txt = ink ? '#141414' : P.text, dim = ink ? '#7A766E' : P.dim, sig = ink ? '#0F6B5A' : P.signal, riv = ink ? '#9A8F80' : P.rival;
  const a = (o.alpha ?? 1) * (outgoing ? 1 - ease.outCubic(st.resolve) : clamp(st.appear * 1.3));
  if (a <= 0.003) return;
  const rows = st.cands, n = rows.length;
  const rulerH = 120, rh = Math.min(84, (o.h - rulerH - 40) / n);
  const tokW = o.w * 0.3, logW = o.w * 0.12, barX = o.x + tokW + logW + 24, barMax = o.x + o.w - barX - 90;
  const pmax = Math.max(...rows.map((r) => r.p));
  const fs = Math.min(46, rh * 0.62);
  c.save();
  c.globalAlpha *= a;
  if (outgoing) { c.translate(0, -70 * ease.outCubic(st.resolve)); }
  c.textBaseline = 'middle';
  // header
  c.font = font(F.mono(500), 15); c.letterSpacing = '3px'; c.fillStyle = hexA(dim, 0.9); c.textAlign = 'left';
  c.fillText(o.title ?? `P( next | “…${st.cur.w.replace(/[“”"]/g, '')}” )   step ${String(st.next.gi + 1).padStart(3, '0')}`, o.x, o.y - 10);
  c.textAlign = 'right';
  c.fillText(`softmax(z / T)   T ${st.T.toFixed(2)}   top-p ${st.topP.toFixed(2)}`, o.x + o.w, o.y - 10);
  c.letterSpacing = '0px';
  rows.forEach((r, i) => {
    const y = o.y + 24 + (i + 0.5) * rh;
    const hot = r.chosen ? st.decide : 0;
    const rej = r.chosen ? 0 : outgoing ? ease.outCubic(st.resolve) : st.decide * 0.6;
    const grow = outgoing ? 1 : ease.outExpo(clamp((st.age - 0.07 - i * 0.03) / 0.22));
    const breathe = outgoing ? 0 : 0.03 * noise1(t * 2.1 + i * 5.3, st.next.gi + 3);
    let bw = barMax * clamp(r.p / pmax + breathe, 0, 1.04) * grow;
    if (outgoing && !r.chosen) bw *= 1 - ease.inOutCubic(st.resolve);
    c.save();
    c.globalAlpha *= r.other ? 0.45 : 1 - 0.5 * rej;
    c.font = r.other ? font(F.mono(400), fs * 0.55) : font(F.archivo(100, hot > 0.5 ? 800 : 600), fs);
    c.textAlign = 'right';
    c.fillStyle = hot > 0 ? mixC(txt, sig, hot) : hexA(txt, i === 0 ? 0.95 : 0.75);
    const label = r.other ? '… 199,995 more' : r.w;
    c.fillText(label, o.x + tokW, y);
    if (rej > 0.25 && !r.other) { const tw = c.measureText(label).width; c.fillStyle = hexA(riv, 0.95); c.fillRect(o.x + tokW - tw, y, tw * clamp((rej - 0.25) / 0.5), 3); }
    c.font = font(F.mono(400), 17); c.fillStyle = hexA(dim, 0.9);
    c.fillText(`${r.logit >= 0 ? '+' : '−'}${Math.abs(r.logit).toFixed(2)}`, o.x + tokW + logW, y);
    const bh = rh * (r.chosen ? 0.42 : 0.3) * (1 + 0.25 * hot);
    c.fillStyle = hexA(dim, 0.14); c.fillRect(barX, y - bh / 2, barMax, bh);
    c.fillStyle = hot > 0 ? mixC(txt, sig, hot) : r.other ? hexA(dim, 0.5) : hexA(i === 0 ? txt : dim, 0.85);
    if (hot > 0) { c.shadowColor = hexA(sig, 1); c.shadowBlur = 30 * hot; }
    c.fillRect(barX, y - bh / 2, Math.max(3, bw), bh);
    c.shadowBlur = 0;
    c.textAlign = 'left'; c.font = font(F.mono(500), 20); c.fillStyle = hot > 0 ? mixC(dim, sig, hot) : hexA(txt, 0.8);
    c.fillText(r.p >= 0.995 ? r.p.toFixed(3) : r.p.toFixed(2), barX + bw + 14, y);
    c.restore();
  });
  // cumulative ruler + top-p cut + the draw
  const ry = o.y + 24 + n * rh + 46, rx = o.x + tokW + logW + 24, rw = barMax;
  c.save();
  c.font = font(F.mono(500), 13); c.letterSpacing = '2px'; c.fillStyle = hexA(dim, 0.9); c.textAlign = 'right';
  c.fillText('CDF', rx - 18, ry + 14); c.letterSpacing = '0px';
  let acc = 0;
  rows.forEach((r, i) => {
    const x0 = rx + rw * acc, x1 = rx + rw * (acc + r.p);
    const beyond = acc >= st.topP;
    const hot = r.chosen ? Math.max(st.decide, 0) : 0;
    c.fillStyle = beyond ? hexA(dim, 0.12) : hot > 0 ? mixC(dim, sig, hot) : hexA(i % 2 ? dim : txt, i % 2 ? 0.35 : 0.22);
    c.fillRect(x0 + 1, ry, Math.max(1, x1 - x0 - 2), 28);
    acc += r.p;
  });
  // top-p cut
  const cx = rx + rw * st.topP;
  c.fillStyle = hexA(P.accent, 0.9); c.fillRect(cx - 1, ry - 14, 2, 56);
  c.font = font(F.mono(400), 13); c.textAlign = 'center'; c.fillStyle = hexA(P.accent, 0.9);
  c.fillText(`top-p ${st.topP.toFixed(2)}`, cx, ry + 58);
  // the draw: u sweeps from 0 and lands on the onset (outgoing keeps it parked)
  const sweep = outgoing ? 1 : prog(t, st.next.start - Math.min(0.55, st.gap * 0.7), st.next.start, ease.outExpo);
  if (sweep > 0) {
    const ux = rx + rw * st.u * sweep;
    c.fillStyle = hexA(sig, 1); c.shadowColor = hexA(sig, 1); c.shadowBlur = 18;
    c.fillRect(ux - 1.5, ry - 22, 3, 72);
    c.shadowBlur = 0;
    c.font = font(F.mono(500), 15); c.textAlign = 'left'; c.fillStyle = hexA(sig, 1);
    c.fillText(`u = ${(st.u * sweep).toFixed(3)}`, ux + 8, ry - 12);
  }
  c.restore();
  c.restore();
}

/** Mix two hex colours, returning a css rgba string. */
function mixC(a: string, b: string, k: number) {
  const pa = rgbOf(a), pb = rgbOf(b);
  return `rgba(${[0, 1, 2].map((i) => Math.round(pa[i]! + (pb[i]! - pa[i]!) * clamp(k))).join(',')},${pa[3]! + (pb[3]! - pa[3]!) * clamp(k)})`;
}
function rgbOf(s: string): [number, number, number, number] {
  if (s.startsWith('#')) { const n = parseInt(s.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1]; }
  const m = s.match(/[\d.]+/g)!.map(Number); return [m[0]!, m[1]!, m[2]!, m[3] ?? 1];
}

// 6 · SAMPLER (17.14 – 23.05) "ChatGPT, please don't eat me alive".
// v2: the roulette wheel is gone; the left half is kit/predict's hero view (next-token bars + CDF ruler).
// (v1 notes) The sampler, made into an instrument. Left: a roulette wheel whose segments are the next-token
// distribution (chosen + rivals + the long tail, real numbers from kit/decode), the top-p nucleus line
// at 0.90 with the tail beyond it greyed out, T and u readouts in the hub. Its needle is the I-beam.
// For every word the wheel re-deals to that step's distribution, the needle spins down and lands
// (inverse-CDF sampling) exactly on the sung onset; the big word on the right shows whatever the
// needle passes (rivals flicker in violet), then locks. The chosen token drops into the chat-box pill
// at the bottom: the sentence the model is writing. "ChatGPT," is held: " Chat" 17554 + "GPT" 162016
// stamped letter by letter. On "alive" the wheel and the word swell with the held note.
//
// v3: in ← matrix's diagonal arrives as one mint slab exactly on the chosen bar of the hero instrument.
// zh: the line is the user's own message, typed in the chat pill under the English token chips (thin serif,
// card tag), its glyphs slot-spinning harder as T rises toward the held "alive" (kit/zhsub temp). Ghost:
// matrix's masked triangle (−∞) faint top-right. Egg: nucleus sampling (Holtzman et al. 2019). Flash on the
// 22.58 pre-hook hit: the reward model ignores the plea.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { LineBatch } from '../engine/lines';
import { LIN, rgba, HEX } from '../engine/palette';
import { F, font, measure, glyphX } from '../engine/type';
import { clamp, ease, hash, lerp, prog, smoothstep, TAU } from '../engine/util';
import { drawChip, chipTint } from '../kit/chips';
import { STEPS, distribution, temperatureAt, topPAt, type Step } from '../kit/decode';
import { drawPredictHero } from '../kit/predict';
import { camAdd, punchPost, build as buildE, snapKick, whipPost, hitShake } from '../kit/camera';
import { inkBg, extruded, mono, sparkBurst, hexA, pop, rise, IB } from './tokens-fx';

const WX = 560, WY = 545, RO = 262, RI = 178;
const A0 = -Math.PI / 2;
interface Seg { w: string; p: number; chosen: boolean; other?: boolean }
interface SStep { step: Step; dist: Seg[]; t: number; spin0: number; land: number; frac: number }

export default class Sampler extends Scene {
  L = new Layer2D();
  G = new LineBatch(8000, { blend: 'add' });
  steps: SStep[] = [];
  T: Record<string, number> = {};
  chips: { text: string; id: number; t: number }[] = [];

  override init() {
    const l = this.ctx.lyrics.get('ChatGPT, please');
    const w = l.words, T = this.T;
    T.chat = w[0]!.start; T.g = w[0]!.syl?.[1]?.[0] ?? T.chat + 0.64; T.p = w[0]!.syl?.[2]?.[0] ?? T.chat + 1.32; T.tt = w[0]!.syl?.[3]?.[0] ?? T.chat + 1.76;
    T.please = w[1]!.start; T.dont = w[2]!.start; T.eat = w[3]!.start; T.me = w[4]!.start; T.alive = w[5]!.start;
    const st = STEPS.slice(33, 39);
    let prev = T.chat;
    st.forEach((s, i) => {
      const dist: Seg[] = distribution(s, 1);
      const spin0 = i === 0 ? s.start - 0.01 : i === 1 ? s.start - 0.5 : prev + 0.1;
      this.steps.push({ step: s, dist, t: s.start, spin0, land: s.start, frac: 0.2 + 0.6 * hash(s.gi, 17) });
      prev = s.start;
    });
    for (const s of st) for (const [tx, id] of s.toks) this.chips.push({ text: tx, id, t: s.start });
    // GPT and the comma arrive with their syllables
    this.chips[1]!.t = T.g; this.chips[2]!.t = T.tt + 0.25;
  }

  /** Index of the step whose wheel is showing at t. */
  private cur(t: number) {
    let k = 0;
    for (let i = 0; i < this.steps.length; i++) if (t >= this.steps[i]!.spin0) k = i;
    return k;
  }
  /** Segment boundaries (cumulative) for step k, morphing from step k-1 during the deal. */
  private bounds(t: number, k: number): { segs: Seg[]; c0: number[]; c1: number[] } {
    const s = this.steps[k]!;
    const cum = (d: Seg[]) => { const a: number[] = []; let acc = 0; for (const x of d) { a.push(acc); acc += x.p; } return a; };
    const c = cum(s.dist);
    const deal = k === 0 ? 1 : rise(t, s.spin0, 0.16, ease.outCubic);
    let c0 = c, c1 = s.dist.map((x, i) => c[i]! + x.p);
    if (deal < 1 && k > 0) {
      const p = this.steps[k - 1]!;
      const pc = cum(p.dist);
      c0 = c0.map((v, i) => lerp(pc[Math.min(i, pc.length - 1)]! + (i >= pc.length ? p.dist[pc.length - 1]!.p : 0), v, deal));
      c1 = c1.map((v, i) => lerp(i < p.dist.length ? pc[i]! + p.dist[i]!.p : 1, v, deal));
    }
    return { segs: s.dist, c0, c1 };
  }
  /** Needle angle (radians, 0 = up, clockwise) */
  private needle(t: number, k: number) {
    const s = this.steps[k]!;
    const landA = TAU * (s.frac * s.dist[0]!.p);
    if (k === 0) return landA + 0.06 * Math.sin((t - s.t) * 3) * Math.exp(-(t - s.t) * 2);
    const u = clamp((t - s.spin0) / (s.land - s.spin0));
    const turns = 1.6 + 0.8 * hash(k, 5);
    const from = TAU * (this.steps[k - 1]!.frac * this.steps[k - 1]!.dist[0]!.p);
    if (u >= 1) return landA + 0.05 * Math.sin((t - s.land) * 30) * Math.exp(-(t - s.land) * 9);
    // ease-out spin: from the previous landing, `turns` revolutions, ending on landA
    const total = TAU * turns + ((landA - from) % TAU + TAU) % TAU;
    return from + total * (1 - Math.pow(1 - u, 3));
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, T = this.T;
    const Lr = this.L; Lr.clear();
    const c = Lr.ctx;
    const G = this.G; G.clear();
    const kick = f.a.kick ?? 0;
    const k = this.cur(t);
    const S = this.steps[k]!;
    const landed = t >= S.land;
    const hold = smoothstep(T.alive + 0.05, this.ctx.end, t); // "alive" swell
    const build = prog(t, this.ctx.start, this.ctx.start + 0.45, ease.outExpo);

    inkBg(c, { cx: WX + 200, cy: WY, glow: 0.9 + 0.35 * kick + 0.3 * hold, grid: 0.045 });

    // ---------------------------------------------------------------- v2: next-token prediction (no wheel)
    // The hero instrument from kit/predict: candidates for the NEXT word with logits and softmax bars,
    // the top-p cut and the draw u ~ U(0,1) sweeping a straight CDF ruler, landing on the sung onset.
    const segs = S.dist;
    const under = landed ? 0 : Math.floor(t * 14) % Math.max(1, segs.length - 1);
    c.save();
    const sc = (1 + 0.04 * hold) * (1 + 0.01 * kick);
    c.translate(90, 210); c.scale(sc, sc); c.translate(-90, -210);
    drawPredictHero(c, t, { x: 90, y: 210, w: 900, h: 600, k: 6 });
    c.restore();
    void build; void segs;

    // v3 ghost: matrix's causal mask, the −∞ triangle, faint in the top-right corner
    {
      c.save(); c.globalAlpha = 0.05; c.font = font(F.mono(400), 11); c.fillStyle = rgba('bone', 1);
      for (let i = 0; i < 6; i++) for (let j = i + 1; j < 8; j++) c.fillText('−∞', 1500 + j * 44, 120 + i * 30);
      c.restore();
    }
    // v3 in ← matrix: the diagonal slab lands on the chosen bar and dissolves into it
    const slabIn = 1 - prog(t, this.ctx.start, this.ctx.start + 0.18, ease.outCubic);
    if (slabIn > 0) {
      c.fillStyle = hexA(HEX.signal, 0.9 * slabIn); c.fillRect(492, 255, 408, 31);
      for (let i = 1; i < 8; i++) { c.fillStyle = `rgba(3,6,9,${(0.8 * slabIn * slabIn).toFixed(3)})`; c.fillRect(492 + i * 51 - 1, 255, 2, 31); }
    }
    mono(c, 'nucleus sampling · top-p 0.90 (Holtzman et al. 2019) · u ~ U(0, 1) · seed 40', 90, 1052, { size: 11, color: HEX.ash, alpha: 0.4 });

    // ---------------------------------------------------------------- big word (right)
    this.drawBig(c, G, t, k, under, landed, hold, kick);

    // ---------------------------------------------------------------- pill with the generated sentence
    this.drawPill(c, G, t);

    comp.draw(renderer, Lr.upload(), out);
    G.render(renderer, out);
    const lockFlash = k > 0 && landed ? Math.exp(-(t - S.land) / 0.06) : 0;
    // v2 camera: word on the onset (the u-draw lands there), camera on the kick that follows it; a slow
    // push under the held "alive", the pre-hook hit on 22.58, then the whip UP into hook1 (same params there)
    const end = this.ctx.end;
    const lands = [snapKick(T.chat, 0.06), snapKick(T.g, 0.08), snapKick(T.p, 0.08), 19.85, 20.32, 21.22, 21.68, 22.13];
    const hitPre = snapKick(22.58, 0.06);
    const cam = camAdd(
      ...lands.map((h, i) => punchPost(t, h, i < 3 ? 0.05 : 0.065, { shake: i < 3 ? 6 : 10 })),
      { zoom: 1 + 0.055 * buildE(t, T.alive + 0.05, hitPre) * (t < hitPre ? 1 : Math.exp(-(t - hitPre) / 0.12)) },
      { roll: 0.008 * buildE(t, T.alive + 0.2, hitPre) * (t < hitPre ? 1 : 0) },
      punchPost(t, hitPre, 0.13, { shake: 22 }),
      { shake: hitShake(t, hitPre, 10, 0.12, 7) },
      whipPost(t, end, { dir: [0, 1], dur: 0.1, dist: 700 }),
    );
    return { bloom: 0.8 + 0.3 * hold, bloomThreshold: 0.7, halation: 0.1, ca: 1 + 1.2 * kick + 1.5 * lockFlash + cam.ca!, grain: 0.045, vignette: 0.4, zoom: (1 + 0.012 * lockFlash) * cam.zoom!, shake: cam.shake, roll: cam.roll, radial: cam.radial, exposure: cam.exposure, streak: cam.streak, wrap: cam.wrap, beatFx: 0.6, predict: { x: 0, y: 0, size: 0, mode: 'off' }, subs: 0 };
  }

  private drawBig(c: CanvasRenderingContext2D, G: LineBatch, t: number, k: number, under: number, landed: boolean, hold: number, kick: number) {
    const T = this.T;
    const BX = 1400;
    if (k === 0) {
      // "ChatGPT," held: " Chat" then G, P, T stamped, two lines, with their chips
      const fam = F.archivo(112, 900), S = 250;
      const out = prog(t, this.steps[1]!.spin0 - 0.05, this.steps[1]!.spin0 + 0.15, ease.inCubic);
      c.save();
      c.globalAlpha = 1 - out;
      const cw = measure('Chat', fam, S), gw = measure('GPT,', fam, S);
      const x0 = BX - Math.max(cw, gw) / 2;
      const ca = pop(t, T.chat, 0.3);
      if (ca > 0) {
        c.save(); c.translate(x0 + cw / 2, 390); c.scale(ca, ca); c.translate(-(x0 + cw / 2), -390);
        extruded(c, 'Chat', fam, S, x0, 470, { depth: 16, face: rgba('bone', 1) });
        c.restore();
      }
      const L = ['G', 'P', 'T', ','], ts = [T.g, T.p, T.tt, T.tt + 0.25];
      for (let i = 0; i < 4; i++) {
        const a = pop(t, ts[i]!, 0.26);
        if (a <= 0) continue;
        const gx = x0 + glyphX('GPT,', i, fam, S);
        c.save(); c.translate(gx + 60, 640); c.scale(a, a); c.translate(-(gx + 60), -640);
        extruded(c, L[i]!, fam, S, gx, 730, { depth: 16, face: i < 3 ? rgba('signal', 1) : rgba('bone', 1), side: '#0F6B5A', sideFar: '#031010' });
        c.restore();
      }
      c.restore();
      // token brackets
      const chA = rise(t, T.chat + 0.15, 0.2) * (1 - out);
      if (chA > 0) {
        bracket(c, x0 - 16, 268, cw + 32, chipTint(17554), chA, "' Chat' 17554");
        const gA = rise(t, T.tt + 0.1, 0.2) * (1 - out);
        if (gA > 0) bracket(c, x0 - 16, 526, glyphX('GPT,', 3, fam, S) + 32, chipTint(162016), gA, "'GPT' 162016");
        const cA = rise(t, T.tt + 0.35, 0.2) * (1 - out);
        if (cA > 0) bracket(c, x0 + glyphX('GPT,', 3, fam, S) + 22, 526, measure(',', fam, S) + 10, chipTint(11), cA, "',' 11");
      }
      mono(c, '1 word · 3 tokens', BX, 830, { size: 16, color: HEX.ash, align: 'center', alpha: rise(t, T.tt + 0.4, 0.3) * (1 - out) });
      for (let i = 0; i < 4; i++) sparkBurst(G, x0 + glyphX('GPT,', i, F.archivo(112, 900), 250) + 60, 650, t, ts[i]!, { n: 26, speed: 900, life: 0.55, seed: 200 + i, gain: 2.8 });
      return;
    }
    const S = this.steps[k]!;
    const seg = S.dist[under]!;
    const word = landed ? S.step.w.replace(/,$/, '') : seg.other ? '…' : seg.w;
    const isChosen = landed || seg.chosen;
    const display = word === "don't" ? 'don’t' : word;
    const isEat = S.step.w === 'eat';
    const isAlive = S.step.w === 'alive';
    const serifWord = S.step.w === 'please' || S.step.w === 'me';
    const fam = serifWord ? F.serif(600, true) : F.archivo(isAlive ? lerp(100, 125, hold) : 112, 900);
    const size = S.step.w === 'me' ? 420 : serifWord ? 300 : isEat ? 330 : isAlive ? 280 : 260;
    const pp = landed ? pop(t, S.land, 0.3) : 1;
    const tw = measure(display, fam, size);
    const fit = Math.min(1, 780 / tw);
    const y = 600;
    c.save();
    c.translate(BX, y - size * 0.3); c.scale(pp * fit * (1 + 0.06 * hold), pp * fit * (1 + 0.06 * hold)); c.translate(-BX, -(y - size * 0.3));
    if (!landed) {
      c.globalAlpha = 0.75;
      c.font = font(fam, size); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillStyle = seg.chosen ? rgba('bone', 0.75) : seg.other ? rgba('ash', 0.6) : rgba('violet', 0.85);
      c.fillText(display, BX, y);
    } else if (serifWord) {
      c.font = font(fam, size); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillStyle = rgba('bone', 1);
      c.fillText(display, BX, y);
    } else {
      extruded(c, display, fam, size, BX, y, { depth: isEat ? 22 : 16, align: 'center', face: isEat ? rgba('signal', 1) : rgba('bone', 1), side: isEat ? '#0F6B5A' : undefined });
    }
    c.restore();
    void isChosen;
    // readout under the word
    const ra = landed ? rise(t, S.land + 0.05, 0.2) : 0;
    const tok = S.step.toks[0]!;
    mono(c, `${JSON.stringify(tok[0])} ${tok[1]} · p=${S.step.p.toFixed(2)}`, BX, 690, { size: 18, color: HEX.signal, align: 'center', alpha: ra, weight: 500 });
    // rivals list (the bars), dimmer, under it
    const rv = S.dist.filter((d) => !d.chosen && !d.other).slice(0, 4);
    rv.forEach((r, i) => {
      const yy = 735 + i * 26;
      const bw = 260 * r.p / S.dist[0]!.p;
      const a = (landed ? 0.85 : 0.5) * rise(t, S.spin0, 0.2);
      c.fillStyle = hexA(HEX.violet, 0.5 * a); c.fillRect(BX - 40, yy - 12, bw, 14);
      mono(c, r.w, BX - 52, yy + 1, { size: 15, color: HEX.violet, align: 'right', alpha: a });
      mono(c, r.p.toFixed(2), BX - 32 + bw, yy + 1, { size: 13, color: HEX.violet, alpha: a });
      if (landed) {
        // struck out: they lost
        const sk = rise(t, S.land + 0.04 * i, 0.15);
        c.fillStyle = hexA(HEX.violet, 0.7 * a);
        c.fillRect(BX - 52 - measure(r.w, F.mono(400), 15), yy - 4, measure(r.w, F.mono(400), 15) * sk, 1.5);
      }
    });
    if (landed) sparkBurst(G, BX, y - size * 0.35, t, S.land, { n: isEat ? 90 : 50, speed: isEat ? 1700 : 1200, life: 0.75, seed: 300 + k, gain: 3, color: isEat ? LIN.signal : LIN.ember });
    void kick;
  }

  private drawPill(c: CanvasRenderingContext2D, G: LineBatch, t: number) {
    const PX = 960, PY = 884, PW = 1180, PH = 108; // (2026-12-22: the zh line inside is gone; pill slimmed + lifted)
    const a = rise(t, this.ctx.start + 0.1, 0.4);
    c.save();
    c.globalAlpha = a;
    c.beginPath(); c.roundRect(PX - PW / 2, PY - PH / 2, PW, PH, PH / 2);
    c.fillStyle = hexA('#0B1817', 0.92); c.fill();
    c.lineWidth = 1.5; c.strokeStyle = hexA(HEX.bone, 0.28); c.stroke();
    // "+" and send arrow, like the prompt box (ink-world version)
    const lx = PX - PW / 2 + 40;
    c.strokeStyle = hexA(HEX.bone, 0.6); c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(lx - 9, PY); c.lineTo(lx + 9, PY); c.moveTo(lx, PY - 9); c.lineTo(lx, PY + 9); c.stroke();
    const bx = PX + PW / 2 - 46;
    c.beginPath(); c.arc(bx, PY, 24, 0, TAU); c.fillStyle = hexA(HEX.bone, 0.9); c.fill();
    c.strokeStyle = rgba('ink', 1); c.lineWidth = 2.6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(bx, PY + 9); c.lineTo(bx, PY - 9); c.moveTo(bx - 7.5, PY - 2); c.lineTo(bx, PY - 9.5); c.lineTo(bx + 7.5, PY - 2); c.stroke();
    c.lineCap = 'butt';
    c.restore();
    // chips
    let x = PX - PW / 2 + 84;
    const s = 26;
    let lastEnd = x;
    for (const ch of this.chips) {
      if (t < ch.t) break;
      const ap = rise(t, ch.t + 0.05, 0.25);
      const dy = (1 - ap) * -60;
      const w = drawChip(c, x, PY - 20 + dy, ch.text, ch.id, { size: s, alpha: ap, hot: Math.exp(-(t - ch.t - 0.05) / 0.3) });
      x += w + 6;
      lastEnd = x;
    }
    // the caret: the I-beam keeps writing
    const bl = ((t - this.ctx.start) * 2.2) % 1 < 0.6 ? 1 : 0.15;
    IB(c, lastEnd + 10, PY - 20, 40, { color: 'signal', glow: 10, alpha: a * bl });
    void G;
  }
}

/** A token bracket over a big word: thin rounded span with the id label. */
function bracket(c: CanvasRenderingContext2D, x: number, y: number, w: number, tint: string, a: number, label: string) {
  c.save();
  c.globalAlpha = a;
  c.strokeStyle = hexA(tint, 0.9); c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(x, y + 14); c.lineTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y + 14); c.stroke();
  c.restore();
  mono(c, label, x + 4, y - 10, { size: 17, color: tint, alpha: a, weight: 500 });
}

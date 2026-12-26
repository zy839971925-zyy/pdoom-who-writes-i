// TEMP — "(room,) with a bag of shrooms". Temperature → 2.0: p_i ∝ p_i^(1/T), so the softmax flattens
// (the bars melt toward equal height), the sampler starts picking rivals (parallel draws at T=2 go
// "brooms / spoons / tombs"), and mushrooms grow out of the flattened bars, their gills a softmax.
// " shrooms" = " sh" + "rooms": the room of the last line is literally inside the word. Acid only here.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H, clearRT } from '../engine/gl';
import { LIN, rgba } from '../engine/palette';
import { F, font, layout, type TextLayout } from '../engine/type';
import type { Word } from '../engine/lyrics';
import { clamp, ease, lerp, prog, hash, mulberry32, noise1, frameIdx } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { stepAt, temperatureAt, type Step } from '../kit/decode';
import { inkBg, slam, mono, sampleFlicker } from './hook-kit';
import { camAdd, punchPost, snapKick, beatIdx, kickClock } from '../kit/camera';

// v3: the zh line is the purest slot machine of the film: 手里一袋迷幻蘑菇 spins through high-entropy candidates
// at T(t) (reel ghosts above/below each glyph) until the 29.84 kick, collapses, then keeps a residual entropy
// flicker (T stays 2.0). The previous line (room's, spilling 0.43 s) sits in the same slot, still. In ← room:
// the answer slip lands as the chosen bar (its paper fades into the bar). Out → shoggoth: the mushroom caps
// stretch up into tentacle tips. Eggs: Ackley 1985 Boltzmann temperature; Gumbel-max. Flash 29.838.
const K_SHROOMS = 29.84; // the kick after the sung "shrooms" (29.67): palette flips to acid, the softmax goes flat

const NB = 14;
const FILL = ['the', 'my', 'it', 'and', 'of', 'room', 'you', 'is', 'a', 'to', 'so', 'in', 'light', 'free', 'all', 'time'];
const DRAWS = [
  ['with a bag of brooms', 'with a box of spoons', 'and a cup of tombs', 'with my book of rooms', 'with a field of blooms'],
];

interface Mush { bar: number; h: number; r: number; t0: number; tilt: number }

export default class Temp extends Scene {
  L = new Layer2D();
  G = new Layer2D();
  words: Word[] = [];
  wRoom!: Word;
  fBig = F.archivo(62, 900);
  layS!: TextLayout;
  mush: Mush[] = [];
  fill: number[][] = [];

  override init() {
    const ly = this.ctx.lyrics;
    this.words = ly.get('with a bag of shrooms').words;
    this.wRoom = ly.get('Trapped in the Chinese').words[4]!;
    this.layS = layout('SHROOMS', this.fBig, 300, 4);
    const r = mulberry32(31);
    for (let k = 0; k < 8; k++) this.fill.push(Array.from({ length: NB }, () => 0.002 + r() * 0.012));
    const t0 = K_SHROOMS;
    const bars = [1, 4, 6, 9, 11, 13, 2];
    this.mush = bars.map((b, i) => ({ bar: b, h: 60 + r() * 80, r: 60 + r() * 45, t0: t0 + i * 0.035 + r() * 0.02, tilt: (r() - 0.5) * 0.3 }));
  }

  /** Candidates for the step being decided at time t (the next word), with the chosen one first. */
  private cands(t: number): { w: string; p: number; chosen: boolean }[] {
    const all = [this.wRoom, ...this.words];
    let nxt = all.find((w) => w.start > t) ?? all[all.length - 1]!;
    // just after a word lands, keep showing the distribution it came from
    const last = [...all].reverse().find((w) => w.start <= t);
    if (last && t - last.start < 0.12) nxt = last;
    const st = stepAt(nxt.start + 0.005) as Step;
    const k = all.indexOf(nxt);
    const items = [{ w: st.w.replace(/[,]/g, ''), p: st.p, chosen: true }, ...st.rivals.map((x) => ({ w: x.w.replace(/[,]/g, ''), p: x.p, chosen: false }))];
    const fill = this.fill[k % this.fill.length]!;
    let fi = 0;
    while (items.length < NB) {
      const w = FILL[(k * 5 + fi) % FILL.length]!;
      if (!items.some((x) => x.w === w)) items.push({ w, p: fill[fi]!, chosen: false });
      fi++;
    }
    // shuffle positions deterministically per step so the chosen bar isn't always first
    const order = items.map((_, i) => i).sort((a, b) => hash(a, k, 9) - hash(b, k, 9));
    const T = temperatureAt(t);
    const z = items.reduce((a, b) => a + Math.pow(b.p, 1 / T), 0);
    return order.map((i) => ({ ...items[i]!, p: Math.pow(items[i]!.p, 1 / T) / z }));
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp, start, end } = this.ctx;
    const t = f.t;
    const L = this.L, G = this.G; L.clear(); G.clear();
    const c = L.ctx, g = G.ctx;
    const [ww, wa, wb, wo, ws] = this.words as [Word, Word, Word, Word, Word];
    const T = temperatureAt(t);
    const heat = clamp((T - 0.7) / 1.3);
    const fi = frameIdx(t);
    const acid = t >= K_SHROOMS; // the palette flip, on the kick

    inkBg(c, { cx: W * 0.5, cy: H * 0.7 });
    // acid haze rising with T
    if (acid) {
      const gr = c.createRadialGradient(W * 0.5, H * 0.85, 50, W * 0.5, H * 0.85, 1100);
      gr.addColorStop(0, rgba('acid', 0.14 * heat)); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr; c.fillRect(0, 0, W, H);
    }

    // ------------------------------------------------------------ distribution chart
    const bx0 = 250, pitch = 102, bw = 64, yb = 865, hMax = 330 /* 2026-12-22: lifted 50 px, clear of the burned-in subtitle */, pMax = 0.6;
    const cs = this.cands(t);
    c.fillStyle = rgba('bone', 0.3); c.fillRect(bx0 - 30, yb, NB * pitch + 20, 1.5);
    for (const pv of [0.2, 0.4, 0.6]) {
      const y = yb - (pv / pMax) * hMax;
      c.fillStyle = rgba('bone', 0.07); c.fillRect(bx0 - 30, y, NB * pitch + 20, 1);
      mono(c, pv.toFixed(1), bx0 - 40, y + 4, 12, rgba('bone', 0.4), 'right');
    }
    mono(c, `p_i ∝ p_i^(1/T)`, bx0 - 30, yb - hMax - 26, 15, acid ? rgba('acid', 0.9) : rgba('bone', 0.6), 'left', 500);
    const wob = (i: number) => (acid ? 12 : 3 * heat) * Math.sin(t * 9 + i * 1.7);
    cs.forEach((cd, i) => {
      const x = bx0 + i * pitch;
      const hh = Math.min(hMax + 12, (cd.p / pMax) * hMax);
      // melting bars: the tops wobble at high T
      const top = yb - hh;
      const col = cd.chosen ? rgba(acid ? 'acid' : 'signal', 0.95) : rgba(acid ? 'violet' : 'teal', 0.75);
      const tgt = cd.chosen ? g : c;
      tgt.fillStyle = col;
      tgt.beginPath();
      tgt.moveTo(x, yb);
      tgt.lineTo(x, top + wob(i));
      tgt.quadraticCurveTo(x + bw / 2, top - wob(i) * 1.5, x + bw, top + wob(i + 3));
      tgt.lineTo(x + bw, yb);
      tgt.closePath(); tgt.fill();
      // drips below at high heat
      if (heat > 0.15) { const mk = kickClock(t, 28.4, { minS: 0.7, dur: 0.12, to: 30.2 }); tgt.fillRect(x + bw * (0.25 + 0.4 * hash(i, 3)), yb, 4, 8 + 10 * mk * (0.5 + 0.5 * hash(i, 7))); }
      c.save();
      c.font = font(F.mono(500), 15); c.textAlign = 'center';
      c.fillStyle = cd.chosen ? rgba(acid ? 'acid' : 'signal', 1) : rgba('bone', 0.6);
      c.fillText(cd.w, x + bw / 2, yb + 26);
      c.font = font(F.mono(400), 12); c.fillStyle = rgba('bone', 0.45);
      c.fillText(cd.p.toFixed(2), x + bw / 2, top - 10 + wob(i));
      c.restore();
    });

    // ------------------------------------------------------------ mushrooms from the bars
    // v3 in ← room: the answer slip (paper) is the chosen bar for a moment, then the bar
    {
      const k = 1 - prog(t, start, start + 0.16, ease.outCubic);
      const ci = cs.findIndex((x) => x.chosen);
      if (k > 0 && ci >= 0) {
        const x = bx0 + ci * pitch, hh = Math.min(hMax + 12, (cs[ci]!.p / pMax) * hMax);
        c.fillStyle = rgba('paper', 0.95 * k); c.fillRect(x, yb - hh, bw, hh);
      }
    }
    // v3 out → shoggoth: the caps stretch up into tentacle tips
    const tent = prog(t, end - 0.2, end, ease.inCubic);
    for (const m of this.mush) {
      const gk = prog(t, m.t0, m.t0 + 0.45, (x) => ease.outBack(x, 1.4));
      if (gk <= 0) continue;
      const cd = cs[m.bar]!;
      const x = bx0 + m.bar * pitch + bw / 2;
      const top = yb - Math.min(hMax, (cd.p / pMax) * hMax);
      drawMush(g, x, top, m.h * gk * (1 + 5 * tent), m.r * clamp(gk) * (1 - 0.75 * tent), m.tilt + 0.05 * Math.sin(t * 3 + m.bar) + 0.5 * tent * Math.sin(m.bar * 2.3 + t * 9), t, m.bar);
    }

    // ------------------------------------------------------------ T instrument (top right)
    {
      const x = 1360, y = 150;
      mono(c, 'TEMPERATURE', x, y - 28, 14, rgba('bone', 0.6), 'left', 500, 3);
      const tg = heat > 0.2 ? g : c;
      tg.save();
      tg.font = font(F.mono(500), 92);
      tg.fillStyle = acid ? rgba('acid', 1) : rgba('bone', 0.9);
      tg.textBaseline = 'alphabetic';
      const jit = heat > 0.5 ? (hash(fi, 4) - 0.5) * 6 * heat : 0;
      tg.fillText(`T ${T.toFixed(2)}`, x - 4 + jit, y + 70);
      tg.restore();
      const bw2 = 420, by = y + 100;
      c.fillStyle = rgba('bone', 0.18); c.fillRect(x, by, bw2, 2);
      for (let k = 0; k <= 4; k++) { c.fillRect(x + (bw2 * k) / 4, by - 6, 1, 6); mono(c, (k * 0.5).toFixed(1), x + (bw2 * k) / 4, by + 20, 11, rgba('bone', 0.4), 'center'); }
      g.fillStyle = rgba(acid ? 'acid' : 'signal', 1);
      g.fillRect(x, by - 2, (bw2 * T) / 2, 5);
      mono(c, `top-p ${heat > 0.5 ? '1.00' : '0.90'} · entropy ${entropy(cs).toFixed(2)} nats`, x, by + 46, 14, rgba('bone', 0.6));
      // parallel draws at this temperature
      if (heat > 0.3) {
        const draws = DRAWS[0]!;
        const x = 1500; // right of SHROOMS and its caret
        const n = Math.min(draws.length, Math.floor(prog(t, wb.start - 0.1, ws.start) * (draws.length + 0.99)));
        for (let k = 0; k < n; k++) {
          const s = draws[k]!;
          mono(c, `sample ${k + 2}`, x, by + 92 + k * 28, 13, rgba('bone', 0.4));
          mono(c, s, x + 92, by + 92 + k * 28, 17, rgba(k % 2 ? 'violet' : 'acid', 0.85));
        }
      }
    }

    // ------------------------------------------------------------ words
    c.textBaseline = 'alphabetic';
    // "room," carried over from the last line, then pushed up and out
    {
      const out = prog(t, ww.start - 0.05, ww.start + 0.2, ease.inOutCubic);
      if (out < 1 && t >= this.wRoom.start) {
        const sc = slam(t, this.wRoom.start, 0.2, 0.2) * lerp(1, 0.5, out);
        c.save(); c.globalAlpha = 1 - out;
        c.translate(140, lerp(530, 760, out)); c.scale(sc, sc);
        c.font = font(this.fBig, 250); c.fillStyle = rgba('bone', 1); // clear of the chart (bar tops ≥ 573)
        c.fillText(this.wRoom.w, 0, 0);
        c.restore();
        mono(c, '·room 3435  ·,  11', 150, lerp(572, 802, out), 16, rgba('bone', 0.5 * (1 - out)));
      }
    }
    // with a bag of
    let caretX = 140, caretY = 300;
    {
      c.font = font(F.archivo(100, 700), 110);
      let x = 140;
      const y = 300;
      for (const w of [ww, wa, wb, wo]) {
        const s = w.w;
        const wd = c.measureText(s + ' ').width;
        if (t >= w.start) {
          const sc = slam(t, w.start, 0.2, 0.2);
          const dy = heat * 8 * Math.sin(t * 7 + x * 0.01);
          c.save(); c.translate(x, y + dy); c.scale(sc, sc);
          c.fillStyle = rgba('bone', w === wb ? 1 : 0.92);
          c.fillText(s, 0, 0);
          c.restore();
          caretX = x + c.measureText(s).width + 18;
        } else if (w === wb) {
          // rivals for "bag" at T≈2
          const fl = sampleFlicker(t, w.start, s, ['box', 'cup', 'book', 'field'], 0.16, 26, 5);
          if (fl.rival) { c.save(); c.fillStyle = rgba('violet', 0.8); c.fillText(fl.s, x, y); c.restore(); }
        }
        if (t >= w.start) x += wd;
      }
      caretY = y - 38;
    }
    // SHROOMS
    if (t >= ws.start) {
      const lay = this.layS;
      const sc = slam(t, ws.start, 0.25, 0.25);
      const x0 = 140, y0 = 640;
      g.save();
      g.translate(x0 + lay.width / 2, y0 - 120); g.scale(sc, sc); g.translate(-(x0 + lay.width / 2), -(y0 - 120));
      g.font = font(this.fBig, 300); g.textBaseline = 'alphabetic'; g.letterSpacing = '4px';
      for (let i = 0; i < lay.glyphs.length; i++) {
        const gl = lay.glyphs[i]!;
        const dy = Math.sin(t * 8 + i * 0.9) * 16, rot = Math.sin(t * 5 + i * 1.3) * 0.06;
        g.save(); g.translate(x0 + gl.x + gl.w / 2, y0 + dy); g.rotate(rot);
        g.fillStyle = rgba(acid ? 'acid' : 'signal', 1);
        g.fillText(gl.ch, -gl.w / 2, 0);
        g.restore();
      }
      g.restore();
      // the token split: " sh" + "rooms"
      const xs = x0 + lay.glyphs[2]!.x;
      c.fillStyle = rgba('violet', 0.9); c.fillRect(x0 + 4, y0 - 250, xs - x0 - 12, 3);
      c.fillStyle = rgba('signal', 0.9); c.fillRect(xs + 4, y0 - 250, x0 + lay.width - xs - 8, 3);
      mono(c, '·sh 641', x0 + 4, y0 - 262, 16, rgba('violet', 0.95), 'left', 500);
      mono(c, 'rooms 10240   ← the room is inside the word', xs + 4, y0 - 262, 16, rgba('signal', 0.9), 'left', 500);
      caretX = x0 + lay.width + 30; caretY = y0 - 115;
    } else if (t >= ws.start - 0.36) {
      const fl = sampleFlicker(t, ws.start, 'shrooms', ['brooms', 'spoons', 'rooms', 'tombs', 'blooms'], 0.36, 20, 11);
      if (fl.rival) {
        c.save(); c.font = font(this.fBig, 300); c.fillStyle = rgba('violet', 0.75); c.textBaseline = 'alphabetic';
        c.fillText(fl.s.toUpperCase(), 140, 640); c.restore();
      }
    }
    // the I-beam, a cursor melting at high T
    // v3 zh: the slot machine (spins at T until the kick, then collapses; residual entropy after)
    {
      mono(c, 'p_i = exp(z_i / T) / Σ exp(z_j / T) · Ackley, Hinton & Sejnowski 1985 · Gumbel-max', bx0 - 30, yb + 56, 11, rgba('bone', 0.3));
    }
    {
      const on = t >= ws.start ? 1 : (f.beatPhase < 0.55 ? 1 : 0.25);
      g.save(); g.translate(caretX, caretY); g.rotate(heat * 0.12 * Math.sin(t * 6));
      drawIBeam(g, 0, 0, t >= ws.start ? 260 : 100, { color: acid ? 'acid' : 'signal', alpha: on, weight: 0.1 });
      g.restore();
    }

    clearRT(renderer, out, LIN.ink);
    comp.draw(renderer, L.upload(), out);
    comp.draw(renderer, G.upload(), out, { mode: 'add', tint: [1.35, 1.35, 1.35] });
    // camera: a small punch on each T step (the kicks of "with a bag of"), the big one on the shrooms kick,
    // then the frame wobbles ±3° in steps on the beats of the bar (rolls snap on the beat, hold between)
    const kS = snapKick(K_SHROOMS, 0.04);
    const bi = Math.floor(beatIdx(t)), bph = beatIdx(t) - bi;
    const rollStep = (i: number) => (i % 2 ? 1 : -1) * 0.05;
    const roll = acid && t >= kS ? lerp(t - kS < 0.45 ? 0 : rollStep(bi - 1), rollStep(bi), ease.outBack(clamp(bph / 0.18))) * clamp((30.3 - t) / 0.1) : 0;
    const cp = camAdd(
      punchPost(t, 28.48, 0.05, { shake: 8 }), punchPost(t, 28.93, 0.06, { shake: 10 }), punchPost(t, 29.39, 0.07, { shake: 12 }),
      punchPost(t, kS, 0.17, { shake: 28 }),
    );
    let predict: PostOverrides['predict'] = { x: 0, y: 0, size: 0, mode: 'off' };
    if (t >= ww.start && t < ws.start - 0.36) predict = { x: caretX0(this, t, ww, wa, wb, wo), y: 300, size: 110, side: 'below' };
    return {
      bloom: 0.7 + 0.35 * (acid ? 1 : 0), bloomThreshold: 0.88, ca: 1 + (acid ? 4 * (0.6 + 0.4 * Math.sin(t * 5)) : 1.2 * heat) + (cp.ca ?? 0), halation: 0.2 + 0.1 * heat,
      zoom: cp.zoom, roll, radial: cp.radial, exposure: cp.exposure,
      shake: [cp.shake![0] + (acid ? Math.round(4 * noise1(t * 20, 1)) : 0), cp.shake![1] + (acid ? Math.round(4 * noise1(t * 20, 2)) : 0)],
      palette: acid ? 'acid' : 'cyanotype', beatFx: 0.6, predict, subs: 0,
    };
    void start; void end; void wa;
  }
}

/** Left x of the word being sung in "with a bag of" (for the prediction anchor). */
function caretX0(sc: Temp, t: number, ...ws: Word[]) {
  const c = sc.L.ctx; c.save(); c.font = font(F.archivo(100, 700), 110);
  let x = 140, cur = 140;
  for (const w of ws) { if (t >= w.start) cur = x; x += c.measureText(w.w + ' ').width; }
  c.restore(); return cur;
}

function entropy(cs: { p: number }[]) { return -cs.reduce((a, b) => a + (b.p > 0 ? b.p * Math.log(b.p) : 0), 0); }

/** A wireframe mushroom: stem from the bar top, a domed cap; its gills underneath are a softmax. */
function drawMush(g: CanvasRenderingContext2D, x: number, yBase: number, h: number, r: number, tilt: number, t: number, seed: number) {
  if (h < 2) return;
  g.save();
  g.translate(x, yBase); g.rotate(tilt);
  const sw = Math.max(6, r * 0.18);
  // stem
  g.strokeStyle = rgba('bone', 0.75); g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(-sw / 2, 0); g.quadraticCurveTo(-sw * 0.8, -h / 2, -sw / 2, -h); g.moveTo(sw / 2, 0); g.quadraticCurveTo(sw * 0.8, -h / 2, sw / 2, -h); g.stroke();
  for (let k = 1; k < 5; k++) { const y = -(h * k) / 5; g.beginPath(); g.ellipse(0, y, sw * 0.6, sw * 0.18, 0, 0, Math.PI); g.stroke(); }
  const cy = -h, ry = r * 0.62;
  // gills: a softmax hanging under the cap
  const ng = 15;
  for (let i = 0; i < ng; i++) {
    const u = (i + 0.5) / ng * 2 - 1;
    const p = Math.exp(-u * u * 3) * (0.6 + 0.4 * hash(i, seed));
    g.fillStyle = rgba('violet', 0.8);
    g.fillRect(u * r * 0.92 - 1.5, cy, 3, r * 0.35 * p);
  }
  // cap: dome outline + meridians + latitudes
  g.strokeStyle = rgba('acid', 0.95); g.lineWidth = 2;
  g.beginPath(); g.ellipse(0, cy, r, ry, 0, Math.PI, Math.PI * 2); g.stroke();
  g.beginPath(); g.ellipse(0, cy, r, r * 0.16, 0, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 1.1; g.strokeStyle = rgba('acid', 0.55);
  const spin = t * 1.5;
  for (let k = 0; k < 6; k++) {
    const a = ((k / 6) * Math.PI + spin) % Math.PI;
    const rx = Math.abs(Math.cos(a)) * r;
    g.beginPath(); g.ellipse(0, cy, Math.max(0.5, rx), ry, 0, Math.PI, Math.PI * 2); g.stroke();
  }
  for (const k of [0.35, 0.7]) { g.beginPath(); g.ellipse(0, cy - ry * k, r * Math.sqrt(1 - k * k), r * 0.16 * Math.sqrt(1 - k * k), 0, 0, Math.PI * 2); g.stroke(); }
  g.restore();
}

// 20 · SCALING — "NVDA to the moon".
// A log–log scaling plot drawn as a stock ticker: x = training compute (FLOP, 1e20 … 1e30), y = the
// ticker. A power law is a straight line on log–log axes, so the "price" runs dead straight, up
// and to the right, with ticker noise and candles on it. Its head is the I-beam (the cursor writes the
// chart). N · V · D · A land on the line on their syllables like a staircase; the camera chases the
// head up the line; at 1e30 FLOP waits the moon, which is a GPU die (SM grid, HBM stacks).
// The moon ends centred, r ≈ 230: omega opens on an ink disc in the same place (match cut).
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font, layout } from '../engine/type';
import { clamp, ease, lerp, mulberry32, prog, pulse, TAU, noise1 } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { punch, hitShake, snapKick, burstPost, camAdd } from '../kit/camera';

const DX = 150; // world px per decade of compute
const DY = 230; // world px per decade of price
const X0 = 20, X1 = 30; // log10 FLOP range
const slope = 0.6; // decades of price per decade of compute
export const MOON_R = 230;

export default class Scaling extends Scene {
  L = new Layer2D();
  G = new Layer2D(W, H, 0.5);
  T = { nvda: [0, 0, 0, 0], to: 0, the: 0, moon: 0, end: 0 };
  noise: number[] = [];
  die: { x: number; y: number; w: number; h: number; k: number }[] = [];
  letters = ['N', 'V', 'D', 'A'];

  override init() {
    const l = this.ctx.lyrics.get('NVDA');
    const nv = l.words[0]!;
    const syl = nv.syl && nv.syl.length === 4 ? nv.syl.map((s) => s[0]) : [0, 1, 2, 3].map((i) => nv.start + i * (nv.end - nv.start) / 4);
    const w = (s: string) => l.words.find((x) => x.w.toLowerCase() === s)!;
    this.T = { nvda: syl, to: w('to').start, the: w('the').start, moon: w('moon').start, end: this.ctx.end };
    this.hit = Math.min(snapKick(this.T.moon, 0.06), this.ctx.end - 0.02);
    // ticker noise (deterministic random walk around the power law), sampled every 0.02 decade
    const rnd = mulberry32(4242);
    let v = 0;
    for (let i = 0; i <= 800; i++) { v = v * 0.93 + (rnd() - 0.5) * 0.09; this.noise.push(v); }
    // die layout (in moon units, -1..1)
    const r2 = mulberry32(77);
    const cols = 12, rows = 10;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = -0.78 + (i / cols) * 1.56, y = -0.62 + (j / rows) * 1.24;
      this.die.push({ x, y, w: 1.56 / cols - 0.018, h: 1.24 / rows - 0.02, k: r2() });
    }
  }

  /** log price at log compute x (power law + ticker noise, noise fades so the line lands on the moon) */
  yAt(x: number) {
    const i = clamp((x - 15) / 0.02, 0, 799);
    const i0 = Math.floor(i), fr = i - i0;
    const n = lerp(this.noise[i0]!, this.noise[i0 + 1]!, fr);
    const fade = 1 - clamp((x - 28.6) / 1.2);
    return slope * (x - X0) + n * fade;
  }
  /** v2: on "to the" the price leaves the power law and goes vertical (world px above the line) */
  launch(t: number) { const T = this.T; return 2600 * ease.inCubic(prog(t, T.to - 0.05, T.moon)); }
  wx(x: number) { return (x - X0) * DX; }
  wy(y: number) { return -y * DY; }
  /** head position (log compute) at time t: accelerating, reaches 1e30 on "moon" */
  headX(t: number) {
    const T = this.T, S = this.ctx.start;
    const u = clamp((Math.min(t, T.to) - S) / (T.moon - S));
    return lerp(21.3, X1, 0.55 * u + 0.45 * u * u);
  }
  moonW() { return { x: this.wx(X1) + 40, y: this.wy(slope * (X1 - X0)) - 170 }; }

  /** where the head sits on screen: lower-left of centre, sliding to dead centre on "moon" */
  headScreen(t: number) {
    // v2: on "to" the head bursts out through the top of the frame (the camera can't keep up), then on
    // "the" the camera whips up after it and slams onto the moon on "moon"
    const T = this.T;
    const k = prog(t, T.to - 0.35, T.to, ease.inOutCubic);
    const out = ease.inExpo(prog(t, T.to, T.the + 0.06));
    const back = ease.outExpo(prog(t, T.the + 0.06, T.moon - 0.02));
    const y = lerp(700, 640, k) - out * 900 + back * (900 + 640 - H / 2 - 40);
    return { x: lerp(760, W / 2, Math.max(k * 0.3, back)), y };
  }
  cam(t: number) {
    const S = this.ctx.start;
    const hx = this.headX(t);
    const head = { x: this.wx(hx), y: this.wy(this.yAt(hx)) - this.launch(t) };
    const hs = this.headScreen(t);
    const zoom = 1 + 0.04 * prog(t, S, this.T.moon);
    return { cx: head.x - (hs.x - W / 2) / zoom, cy: head.y - (hs.y - H / 2) / zoom, zoom, rot: 0 };
  }
  /** the moon is far away (parallax): screen position from the top-right corner to the centre */
  moonScreen(t: number) {
    const S = this.ctx.start, T = this.T;
    const k = ease.inOutCubic(clamp((t - S) / (T.to - S))) * 0.25;
    const back = ease.outExpo(prog(t, T.the + 0.06, T.moon - 0.02));
    const out = ease.inExpo(prog(t, T.to, T.the + 0.06));
    // drifts in, ducks down while the camera lags behind the head, then the camera arrives on it
    const kk = Math.max(k, back);
    const slamR = 1 + 0.18 * Math.max(0, punch(t, this.hit, { pre: 0, half: 0.06 }));
    return { x: lerp(1640, W / 2, kk), y: lerp(250, H / 2, kk) + out * (1 - back) * 120, r: lerp(170, MOON_R, kk) * slamR };
  }
  hit = 0;

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, T = this.T, S = this.ctx.start;
    const L = this.L; L.clear(); const c = L.ctx;
    const G = this.G; G.clear(); const g = G.ctx;
    const cam = this.cam(t);
    let slamP = 0;
    for (const ts of T.nvda) slamP = Math.max(slamP, pulse(t, ts, 0.07));

    c.fillStyle = rgba('ink', 1); c.fillRect(0, 0, W, H);
    const bgG = c.createLinearGradient(0, 0, 0, H);
    bgG.addColorStop(0, rgba('ink2', 0.9)); bgG.addColorStop(1, rgba('ink', 0));
    c.fillStyle = bgG; c.fillRect(0, 0, W, H);

    const toScreen = (cc: CanvasRenderingContext2D) => {
      cc.translate(W / 2 + 4 * slamP * Math.sin(t * 97), H / 2 + 6 * slamP);
      cc.rotate(cam.rot); cc.scale(cam.zoom, cam.zoom); cc.translate(-cam.cx, -cam.cy);
    };
    this.drawMoon(c, g, t);
    c.save(); toScreen(c);
    g.save(); toScreen(g);
    this.drawGrid(c, t);
    this.drawLine(c, g, t);
    this.drawLetters(c, g, t);
    c.restore(); g.restore();
    this.drawToMoon(c, t);
    this.drawTicker(c, t);
    this.drawTape(c, t);
    // v3 in ← basilisk: the collapsed pupil arrives as a black ball on the moon's place; the die lights through it
    {
      const k = 1 - prog(t, S, S + 0.22, ease.inCubic);
      if (k > 0.01) {
        const ms = this.moonScreen(t);
        c.save(); c.globalAlpha = k;
        c.fillStyle = '#000'; c.beginPath(); c.arc(ms.x, ms.y, ms.r, 0, TAU); c.fill();
        c.strokeStyle = rgba('signal', 0.9); c.lineWidth = 4; c.stroke();
        c.restore();
      }
    }

    comp.draw(renderer, L.upload(), out, { mode: 'replace' });
    comp.draw(renderer, G.upload(), out, { mode: 'add', tint: [1.3, 1.3, 1.3] });
    // v2 frame camera: vertical streak at the speed the world moves past, punch + shake on the moon
    const c0 = this.cam(t - 1 / 60), c1 = this.cam(t);
    const vx = (c1.cx - c0.cx) * c1.zoom * 60, vy = (c1.cy - c0.cy) * c1.zoom * 60;
    const pk = punch(t, this.hit, { pre: 0.2, half: 0.08 });
    const cp = camAdd(burstPost(-vx, -vy, 0.8), { zoom: 1 + 0.14 * pk, shake: hitShake(t, this.hit, 30, 0.07), ca: 5 * Math.max(0, pk), radial: 0.015 * Math.max(0, pk) });
    const wi = [...T.nvda.slice(0, 1), T.to, T.the].filter((x) => x <= t).length;
    const predict = wi >= 1 && t < T.to ? { x: 1180, y: 860, size: 100, side: 'right' as const } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return { bloom: 0.45, halation: 0.04, ca: 0.5 + 2 * slamP + (cp.ca ?? 0), grain: 0.05, vignette: 0.32, flash: 0, zoom: cp.zoom!, shake: cp.shake!, streak: cp.streak!, radial: cp.radial!, predict, subs: 0 };
  }

  drawGrid(c: CanvasRenderingContext2D, t: number) {
    const S = this.ctx.start;
    const a = prog(t, S, S + 0.2);
    const yTop = this.wy(7.5), yBot = this.wy(-3.2);
    c.lineWidth = 1;
    for (let d = 16; d <= X1 + 1; d++) {
      const x = this.wx(d);
      c.strokeStyle = rgba('graphite', 0.32 * a); c.beginPath(); c.moveTo(x, yTop); c.lineTo(x, yBot); c.stroke();
      // minor log ticks
      for (let m = 2; m < 10; m++) {
        const xm = this.wx(d + Math.log10(m));
        c.strokeStyle = rgba('ink3', 0.45 * a); 
      }
      c.font = font(F.mono(400), 15); c.fillStyle = rgba('ash', 0.8 * a); c.textAlign = 'center';
      c.fillText(`1e${d}`, x, this.wy(slope * (d - X0)) + 150);
    }
    for (let d = -3; d <= 7; d++) {
      const y = this.wy(d);
      c.strokeStyle = rgba('graphite', 0.32 * a); c.beginPath(); c.moveTo(this.wx(15), y); c.lineTo(this.wx(X1 + 2), y); c.stroke();
    }
    c.font = font(F.mono(400), 14); c.fillStyle = rgba('ash', 0.7 * a); c.textAlign = 'left';
    c.fillText('training compute  (FLOP, log)  →', this.wx(19.1), this.wy(-0.9) + 60);
    c.fillText('power law ⇒ straight line on log–log', this.wx(23.2), this.wy(1.2) + 80);
    c.fillText('slope 0.60 · R² 0.98', this.wx(26.4), this.wy(3.6) + 80);
  }

  drawLine(c: CanvasRenderingContext2D, g: CanvasRenderingContext2D, t: number) {
    const hx = this.headX(t);
    const x0 = 16.0;
    // candles every 0.1 decade (body from previous close to close)
    for (let x = x0 + 0.1; x <= hx; x += 0.1) {
      const y0 = this.yAt(x - 0.1), y1 = this.yAt(x);
      const up = y1 >= y0;
      const px = this.wx(x - 0.05);
      const hi = Math.max(y0, y1) + 0.04, lo = Math.min(y0, y1) - 0.04;
      c.strokeStyle = up ? rgba('teal', 0.7) : rgba('red', 0.7); c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(px, this.wy(hi)); c.lineTo(px, this.wy(lo)); c.stroke();
      c.fillStyle = up ? rgba('teal', 0.35) : rgba('red', 0.45);
      const top = this.wy(Math.max(y0, y1)), bot = this.wy(Math.min(y0, y1));
      c.fillRect(px - 9, top, 18, Math.max(2, bot - top));
    }
    // the fit (dashed, faint): the power law itself
    c.setLineDash([6, 8]); c.strokeStyle = rgba('ash', 0.35); c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(this.wx(X0), this.wy(0)); c.lineTo(this.wx(X1), this.wy(slope * (X1 - X0))); c.stroke();
    c.setLineDash([]);
    // the ticker line
    const pts: [number, number][] = [];
    for (let x = x0; x <= hx; x += 0.02) pts.push([this.wx(x), this.wy(this.yAt(x))]);
    pts.push([this.wx(hx), this.wy(this.yAt(hx))]);
    const lv = this.launch(t);
    if (lv > 0) for (let k = 1; k <= 24; k++) { const kk = k / 24; pts.push([this.wx(hx) + 60 * kk * kk, this.wy(this.yAt(hx)) - lv * Math.pow(kk, 1.6)]); }
    for (const [cc, lw, col, a] of [[g, 10, 'signal', 0.55], [c, 3.2, 'signal', 1]] as const) {
      cc.strokeStyle = rgba(col, a); cc.lineWidth = lw; cc.lineJoin = 'round'; cc.lineCap = 'round';
      cc.beginPath(); pts.forEach(([x, y], i) => (i ? cc.lineTo(x, y) : cc.moveTo(x, y))); cc.stroke();
    }
    // area fill under the line
    const grad = c.createLinearGradient(0, this.wy(4.5), 0, this.wy(-1));
    grad.addColorStop(0, rgba('signal', 0.10)); grad.addColorStop(1, rgba('signal', 0));
    c.fillStyle = grad; c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.lineTo(pts[pts.length - 1]![0], this.wy(-3.2)); c.lineTo(pts[0]![0], this.wy(-3.2)); c.closePath(); c.fill();
    // head = the I-beam
    const [hxp, hyp] = pts[pts.length - 1]!;
    const T = this.T;
    const hideAtMoon = 1 - prog(t, T.moon, T.moon + 0.08);
    drawIBeam(c, hxp, hyp - 4, 64, { color: 'ember', alpha: hideAtMoon, glow: 22 });
    g.fillStyle = rgba('signal', 0.8 * hideAtMoon); g.beginPath(); g.arc(hxp, hyp, 26, 0, TAU); g.fill();
    // price tag at the head
    c.font = font(F.mono(500), 16); c.textAlign = 'left'; c.fillStyle = rgba('signal', 0.9 * hideAtMoon);
    c.fillText(`${(Math.pow(10, hx - 25) * 1).toExponential(1).replace('e+', 'e')} × GPT-4`, hxp + 26, hyp + 30);
  }

  drawLetters(c: CanvasRenderingContext2D, g: CanvasRenderingContext2D, t: number) {
    const T = this.T;
    const fam = F.archivo(112, 900), size = 230;
    c.font = font(fam, size); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    this.letters.forEach((ch, i) => {
      const ts = T.nvda[i]!;
      if (t < ts) return;
      const hx = this.headX(ts);
      const x = this.wx(hx), y = this.wy(this.yAt(hx));
      const k = prog(t, ts, ts + 0.12, ease.outExpo);
      const sc = lerp(1.6, 1, k);
      c.save(); c.translate(x - 30, y - 22); c.rotate(-0.07); c.scale(sc, sc);
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillText(ch, 7, 9);
      c.fillStyle = rgba('bone', k); c.fillText(ch, 0, 0);
      c.restore();
      // the point it sits on
      c.fillStyle = rgba('ember', k); c.beginPath(); c.arc(x, y, 6, 0, TAU); c.fill();
      g.fillStyle = rgba('signal', 0.7 * pulse(t, ts, 0.15)); g.beginPath(); g.arc(x, y, 40, 0, TAU); g.fill();
    });
  }

  drawToMoon(c: CanvasRenderingContext2D, t: number) {
    const T = this.T;
    // "to the moon", Cormorant italic, beside the moon
    const fam2 = F.serif(400, true), s2 = 104;
    const line = 'to the moon';
    const lay = layout(line, fam2, s2);
    const ms = this.moonScreen(t);
    const lx = ms.x - ms.r - 50 - lay.width, ly = ms.y + 40;
    c.font = font(fam2, s2); c.textAlign = 'left';
    const words: [string, number, number][] = [['to', T.to, 0], ['the', T.the, 3], ['moon', T.moon, 7]];
    for (const [w, tw, gi] of words) {
      const k = prog(t, tw, tw + 0.12, ease.outCubic);
      if (k <= 0) continue;
      c.fillStyle = w === 'moon' ? rgba('signal', k) : rgba('bone', 0.92 * k);
      c.fillText(w, lx + lay.glyphs[gi]!.x, ly + 18 * (1 - k));
    }
  }

  drawMoon(c: CanvasRenderingContext2D, g: CanvasRenderingContext2D, t: number) {
    const T = this.T, S = this.ctx.start;
    const ms = this.moonScreen(t);
    const m = { x: ms.x, y: ms.y };
    const R = ms.r;
    const appear = prog(t, S, S + 0.2);
    const lit = prog(t, T.moon - 0.05, T.moon + 0.1, ease.outCubic);
    c.save();
    c.globalAlpha = appear;
    // thin rim light (no fog: the moon stays crisp)
    g.strokeStyle = rgba('signal', 0.25 + 0.5 * lit); g.lineWidth = 5;
    g.beginPath(); g.arc(m.x, m.y, R + 2, 0, TAU); g.stroke();
    // disc: silicon
    c.beginPath(); c.arc(m.x, m.y, R, 0, TAU);
    const dg = c.createRadialGradient(m.x - R * 0.35, m.y - R * 0.35, R * 0.1, m.x, m.y, R);
    dg.addColorStop(0, '#9AA8A4'); dg.addColorStop(0.55, '#4A5856'); dg.addColorStop(1, '#141C1B');
    c.fillStyle = dg; c.fill();
    c.save(); c.clip();
    // die: SM grid; tiles light up when the line arrives
    for (const d of this.die) {
      const x = m.x + d.x * R, y = m.y + d.y * R;
      const on = lit * (0.35 + 0.65 * d.k) * (0.7 + 0.3 * Math.sin(t * 30 + d.k * 40));
      c.fillStyle = `rgba(20,30,29,${0.30 + 0.25 * d.k})`;
      c.fillRect(x, y, d.w * R, d.h * R);
      if (on > 0.01 && d.k > 0.45) { c.fillStyle = rgba('signal', 0.55 * on); c.fillRect(x, y, d.w * R, d.h * R); }
      c.strokeStyle = 'rgba(190,210,205,0.35)'; c.lineWidth = 1; c.strokeRect(x, y, d.w * R, d.h * R);
    }
    // HBM stacks on both sides + an L2 spine
    c.fillStyle = 'rgba(200,220,214,0.20)';
    for (let j = 0; j < 4; j++) { c.fillRect(m.x - R * 0.98, m.y + (-0.6 + j * 0.31) * R, R * 0.16, R * 0.27); c.fillRect(m.x + R * 0.82, m.y + (-0.6 + j * 0.31) * R, R * 0.16, R * 0.27); }
    c.fillStyle = 'rgba(5,10,10,0.55)'; c.fillRect(m.x - R * 0.78, m.y - R * 0.02, R * 1.56, R * 0.04);
    // limb darkening (makes it a moon)
    const lg = c.createRadialGradient(m.x - R * 0.3, m.y - R * 0.3, R * 0.2, m.x, m.y, R * 1.05);
    lg.addColorStop(0, 'rgba(255,255,255,0.10)'); lg.addColorStop(0.7, 'rgba(0,0,0,0.1)'); lg.addColorStop(1, 'rgba(0,0,0,0.85)');
    c.fillStyle = lg; c.fillRect(m.x - R, m.y - R, R * 2, R * 2);
    c.restore();
    c.strokeStyle = rgba('ash', 0.6); c.lineWidth = 1.5; c.beginPath(); c.arc(m.x, m.y, R, 0, TAU); c.stroke();
    c.restore();
    // label
    c.font = font(F.mono(400), 14); c.fillStyle = rgba('ash', 0.85 * appear); c.textAlign = 'left';
    c.fillText('1e30 FLOP', m.x + R + 24, m.y - 8);
    c.fillText('die · 208 B transistors', m.x + R + 24, m.y + 14);
  }

  /**
   * v3: a stock-ticker crawl along the bottom edge of the frame (symbols, prices, compute). It crawls faster as
   * the line launches. (Its zh entry was removed 2026-12-22.)
   */
  drawTape(c: CanvasRenderingContext2D, t: number) {
    const S = this.ctx.start, T = this.T;
    const a = prog(t, S, S + 0.1);
    const y = 1058, h = 34; // (moved down 2026-12-22: the burned-in subtitle sits above it)
    const ra = T.to - 0.05, rb = T.moon;
    // crawl position: 260 px/s, plus up to 900 px/s more as the line launches (closed-form integral of inCubic)
    const sc = (tt: number) => { const r = prog(tt, ra, rb); return 260 * (tt - S) + 900 * ((rb - ra) * r ** 4 / 4 + Math.max(0, tt - rb)); };
    const off = sc(t);
    c.save(); c.globalAlpha = a;
    c.fillStyle = 'rgba(4,8,7,0.72)'; c.fillRect(0, y - h / 2, W, h);
    c.fillStyle = rgba('graphite', 0.8); c.fillRect(0, y - h / 2, W, 1); c.fillRect(0, y + h / 2, W, 1);
    const quotes = ['TSM ▲ 3.1%', 'ASML ▲ 2.4%', 'HBM3e 8-Hi · sold out 2026', 'CoWoS cap ×2', 'MSFT capex $80B', 'H100 rent $2.10/h ▼', 'B200 1 000 W TDP', 'KAPLAN 2020  L ∝ C^−0.050', 'GOOG ▲ 1.2%', 'SMCI ▲ 9.7%', '1e26 FLOP: report to Commerce (EO 14110)'];
    c.font = font(F.mono(500), 15); c.textBaseline = 'middle'; c.textAlign = 'left';
    let x = W - (off % 2600) - 200;
    for (let rep = 0; rep < 3; rep++) for (const q of quotes) {
      const w = c.measureText(q).width;
      if (x > -w && x < W) { c.fillStyle = q.includes('▼') ? rgba('red', 0.8) : q.includes('▲') ? rgba('signal', 0.85) : rgba('ash', 0.75); c.fillText(q, x, y + 1); }
      x += w + 70;
    }
    c.restore();
  }

  drawTicker(c: CanvasRenderingContext2D, t: number) {
    const T = this.T, S = this.ctx.start;
    const hx = this.headX(t);
    const price = 48 * Math.pow(10, this.yAt(hx));
    const chg = (price / 48 - 1) * 100;
    const a = prog(t, S, S + 0.12);
    const x = W - 64, y = 92;
    c.textAlign = 'right'; c.textBaseline = 'alphabetic';
    c.font = font(F.mono(600), 30); c.fillStyle = rgba('bone', a);
    const ps = price >= 1e6 ? price.toExponential(2).replace('e+', 'e') : price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    c.fillText(`NVDA  $${ps}`, x, y);
    c.font = font(F.mono(500), 20); c.fillStyle = rgba('signal', a);
    c.fillText(`▲ +${chg >= 1e4 ? chg.toExponential(1).replace('e+', 'e') : chg.toFixed(1)}%`, x, y + 30);
    void noise1; void T;
  }
}

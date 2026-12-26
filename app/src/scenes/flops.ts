// 22 · FLOPS — "One E thirty FLOPs a second".
// A split-flap board. Four big flaps land 1 · E · 3 0 on "One" · "E" · "thirty" (the exponent
// counts up 25 → 30 on the way: frontier training runs today are ~1e25–1e26 FLOP in total; this is
// 1e30 every second). On "a second" the notation expands: a row of 31 small flaps unrolls, the
// I-beam cursor typing the thirty zeros one by one, grouped in threes. Behind, a wall of GPU tiles
// heats from teal-black to amber as the exponent grows. When the last zero lands (downbeat) the
// row burns amber and a tiny footnote does the arithmetic: 1e30 FLOP/s ≈ 1e15 H100s ≈ 7e17 W,
// about four times all the sunlight that hits the Earth.
// v2 (stop-start): the GPU wall heats one step per kick; "FLOPs" → kick 67.56 (#27) punches and the number
// explodes into a full-size row of 31 flaps that runs off the right edge: the zeros land in threes on every
// 8th note and the camera hops right with each group (a small whip per hop), the I-beam typing; the last group
// lands on the 69.83 kick, the camera pulls out until the whole 10^30 fits the frame, and it burns amber.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font, layout } from '../engine/type';
import { clamp, ease, lerp, prog, pulse, hash, noise2, smoothstep } from '../engine/util';
import { drawIBeam, blink } from '../kit/ibeam';
import { PERIOD, snapKick, kickClock, punch, hitShake, burstPost } from '../kit/camera';

const FLIP = 0.085; // seconds per flip
const CHARS = '0123456789E';
type Ev = [number, string];

const TCOLS = 48, TROWS = 27, TS = 40; // GPU tile wall

export default class Flops extends Scene {
  L = new Layer2D();
  G = new Layer2D(W, H, 0.5);
  T = { one: 0, e: 0, thirty: 0, flops: 0, a: 0, second: 0, expand: 0, done: 0 };
  big: Ev[][] = [];
  row: Ev[][] = []; // 31 small flaps
  rowX: number[] = [];

  override init() {
    const l = this.ctx.lyrics.get('One E thirty');
    const w = (s: string) => l.words.find((x) => x.w.toLowerCase().startsWith(s))!;
    const au = this.ctx.audio;
    void au;
    const expand = snapKick(w('flops').start, 0.1, 0.6); // 67.56
    const done = expand + 10 * (PERIOD / 2); // the 10th group of zeros: the 69.83 kick
    this.T = { one: w('one').start, e: w('e').start, thirty: w('thirty').start, flops: w('flops').start, a: w('a').start, second: w('second').start, expand, done };
    const T = this.T, S = this.ctx.start;
    // spin a flap through pseudo-random chars until it lands
    const spin = (i: number, t0: number, t1: number, land: string): Ev[] => {
      const ev: Ev[] = [];
      let k = 0;
      for (let t = t0; t < t1 - FLIP * 0.9; t += FLIP) ev.push([t, CHARS[Math.floor(hash(i, k++) * 10)]!]);
      ev.push([t1, land]);
      return ev;
    };
    this.big = [
      spin(0, S, T.one, '1'),
      spin(1, S + 0.02, T.e, 'E'),
      // exponent counts 25 → 30, landing on "thirty"
      (() => { const ev: Ev[] = spin(2, S + 0.04, T.one + 0.02, '2'); return ev; })(),
      (() => {
        const ev: Ev[] = spin(3, S + 0.06, T.one + 0.06, '5');
        const steps = ['6', '7', '8', '9'];
        const t0 = T.one + 0.06, t1 = T.thirty;
        steps.forEach((d, j) => ev.push([lerp(t0, t1, (j + 1) / 5), d]));
        ev.push([T.thirty, '0']);
        return ev;
      })(),
    ];
    this.big[2]!.push([T.thirty, '3']);
    // the row: '1' then thirty zeros, typed by the cursor between expand and done
    const n = 31;
    for (let i = 0; i < n; i++) {
      if (i === 0) { this.row.push([[T.expand, '1']]); continue; }
      const g = Math.floor((i - 1) / 3), j = (i - 1) % 3;
      const ti = T.expand + (g + 1) * (PERIOD / 2) + 0.022 * j;
      this.row.push([[ti - FLIP * 2, '9'], [ti - FLIP, '5'], [ti, '0']]);
    }
    // world x of each flap (full size; the row is ~2.5 frames wide)
    let x = 0;
    for (let i = 0; i < n; i++) {
      this.rowX.push(x);
      x += Flops.FW + 6 + (i % 3 === 0 ? 30 : 0);
    }
    this.rowW = x - 6;
  }
  static FW = 66; static FH = 104;
  rowW = 0;
  /** the row's camera: world x at screen centre and zoom (hops right per group, then pulls out to fit) */
  rowCam(t: number) {
    const T = this.T, E8 = PERIOD / 2;
    // groups landed (eased hop per group)
    let g = 0;
    for (let k = 0; k < 10; k++) g += ease.outExpo(clamp((t - (T.expand + (k + 1) * E8 - 0.03)) / 0.13));
    const ng = Math.min(30, Math.round(g * 3));
    void ng;
    const cursorW = this.rowX[0]! + Flops.FW + g * (3 * (Flops.FW + 6) + 30);
    const cxRun = Math.max(960 - 160, cursorW - 1350 + 960);
    const fit = 1780 / this.rowW;
    const k = ease.inOutCubic(clamp((t - T.done) / 0.3));
    return { cx: lerp(cxRun, this.rowW / 2, k), z: lerp(1, fit, k), cursorW };
  }

  /** state of a flap: current char, previous char, flip phase 0..1 (1 = settled) */
  flapState(ev: Ev[], t: number) {
    let cur = ' ', prev = ' ', t0 = -1e9;
    for (const [te, ch] of ev) { if (te <= t) { prev = cur; cur = ch; t0 = te; } else break; }
    return { cur, prev, ph: clamp((t - t0) / FLIP) };
  }

  drawFlap(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, st: { cur: string; prev: string; ph: number }, o: { size: number; color: string; heat?: number; fam?: string }) {
    const r = Math.min(10, w * 0.12);
    const fam = o.fam ?? F.archivo(87.5, 700);
    const half = (ch: string, top: boolean, sy = 1) => {
      // draw one half of a card showing ch; sy = vertical squash toward the hinge
      c.save();
      c.beginPath();
      if (top) c.rect(x, y - h / 2, w, h / 2); else c.rect(x, y, w, h / 2);
      c.clip();
      c.translate(0, y); c.scale(1, sy); c.translate(0, -y);
      c.beginPath(); c.roundRect(x, y - h / 2, w, h, r);
      const gr = c.createLinearGradient(0, y - h / 2, 0, y + h / 2);
      gr.addColorStop(0, '#1A2928'); gr.addColorStop(0.5, '#0E1817'); gr.addColorStop(0.5001, '#0B1413'); gr.addColorStop(1, '#152221');
      c.fillStyle = gr; c.fill();
      if (ch !== ' ') {
        c.font = font(fam, o.size); c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = o.color;
        c.fillText(ch, x + w / 2, y + o.size * 0.04);
      }
      // shade while folding
      if (sy < 1) { c.fillStyle = `rgba(0,0,0,${0.6 * (1 - sy)})`; c.fillRect(x, y - h / 2, w, h); }
      c.restore();
    };
    const { cur, prev, ph } = st;
    // static: top shows the new char, bottom still the old one until the flap falls past the hinge
    half(cur, true);
    half(ph < 0.5 ? prev : cur, false);
    if (ph < 1) {
      if (ph < 0.5) half(prev, true, Math.cos(ph * Math.PI)); // old top falls
      else half(cur, false, -Math.cos(ph * Math.PI)); // new bottom lands
    }
    // hinge line + frame
    c.fillStyle = 'rgba(0,0,0,0.85)'; c.fillRect(x, y - 1.5, w, 3);
    c.strokeStyle = o.heat ? `rgba(255,181,71,${0.25 + 0.6 * o.heat})` : 'rgba(111,243,201,0.22)';
    c.lineWidth = 1.5; c.beginPath(); c.roundRect(x, y - h / 2, w, h, r); c.stroke();
    // hinge pins
    c.fillStyle = 'rgba(140,160,156,0.5)'; c.fillRect(x - 4, y - 5, 4, 10); c.fillRect(x + w, y - 5, 4, 10);
  }

  heat(t: number) {
    const T = this.T, S = this.ctx.start;
    // grows with the exponent: a little during 1E30, then with every zero typed
    void T;
    return clamp(0.05 + 0.1 * kickClock(t, S - 0.06, { minS: 0.5, dur: 0.12 }));
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, T = this.T, S = this.ctx.start, End = this.ctx.end;
    const L = this.L; L.clear(); const c = L.ctx;
    const G = this.G; G.clear(); const g = G.ctx;
    const heat = this.heat(t);
    const doneP = pulse(t, T.done, 0.25);
    const kick = this.ctx.audio.hit('kick', t, 0.09);

    c.fillStyle = rgba('ink', 1); c.fillRect(0, 0, W, H);
    this.drawTiles(c, g, t, heat);

    // ---- big flaps: centred, then lift and shrink to the top on the expand
    const lift = prog(t, T.expand, T.expand + 0.14, ease.outExpo);
    const bw = 210, bh = 300, bg = 26;
    const tot = 4 * bw + 3 * bg;
    const sc = lerp(1, 0.42, lift);
    const cy = lerp(420, 236, lift);
    const enter = prog(t, S - 0.01, S + 0.05, ease.outCubic);
    c.save();
    c.translate(W / 2, cy); c.scale(sc * lerp(0.9, 1, enter), sc * lerp(0.9, 1, enter)); c.translate(-W / 2, -cy);
    c.globalAlpha = enter;
    // plate behind the flaps
    c.fillStyle = 'rgba(3,8,8,0.85)';
    c.beginPath(); c.roundRect(W / 2 - tot / 2 - 40, cy - bh / 2 - 40, tot + 80, bh + 80, 18); c.fill();
    c.strokeStyle = rgba('graphite', 0.7); c.lineWidth = 1.5; c.stroke();
    for (let i = 0; i < 4; i++) {
      const x = W / 2 - tot / 2 + i * (bw + bg);
      const st = this.flapState(this.big[i]!, t);
      const landed = (i === 0 && t >= T.one) || (i === 1 && t >= T.e) || (i >= 2 && t >= T.thirty);
      const col = landed ? (i === 1 ? rgba('signal', 1) : rgba('bone', 1)) : rgba('ash', 0.75);
      this.drawFlap(c, x, cy, bw, bh, st, { size: 250, color: col, heat: heat * 0.8 });
      // landing glow
      const tl = i === 0 ? T.one : i === 1 ? T.e : T.thirty;
      const lp = pulse(t, tl, 0.15);
      if (lp > 0.02) {
        g.save(); g.translate(W / 2, cy); g.scale(sc, sc); g.translate(-W / 2, -cy);
        g.strokeStyle = rgba('signal', 0.8 * lp); g.lineWidth = 6; g.strokeRect(x, cy - bh / 2, bw, bh); g.restore();
      }
    }
    c.restore();
    // labels under the big flaps (phase A)
    {
      const a = (1 - lift) * prog(t, T.one, T.one + 0.1);
      c.font = font(F.mono(400), 15); c.textAlign = 'center'; c.fillStyle = rgba('ash', 0.8 * a);
      c.fillText('frontier runs today: ~1e25–1e26 FLOP, in total', W / 2, 420 + bh / 2 + 36);
    }

    // ---- "FLOPs a second"
    this.drawUnit(c, t, lift);

    // ---- the expanded row (thirty zeros)
    if (t >= T.expand) this.drawRow(c, g, t, heat, doneP);

    comp.draw(renderer, L.upload(), out, { mode: 'replace' });
    comp.draw(renderer, G.upload(), out, { mode: 'add', tint: [1.3, 1.3, 1.3] });
    void End; void kick;
    // frame camera: punch on the FLOPs kick, a little whip-streak on every hop, the pull-out hit on the last group
    const pF = Math.max(0, punch(t, T.expand, { pre: 0.2, half: 0.1 })), pD = Math.max(0, punch(t, T.done, { pre: 0.2, half: 0.12 }));
    const r0 = this.rowCam(t - 1 / 60), r1 = this.rowCam(t);
    const bp = t > T.expand && t < T.done ? burstPost(-(r1.cx - r0.cx) * 60, 0, 1, 60) : {};
    const s1 = hitShake(t, T.expand, 24, 0.07), s2 = hitShake(t, T.done, 26, 0.08, 4);
    const predict = t >= T.one && t < T.flops - 0.02 ? { x: W / 2 - 470, y: 300, size: 120, side: 'above' as const }
      : t >= T.flops && t < T.second - 0.02 ? { x: W / 2 - 420, y: 830, size: 128, side: 'above' as const } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return { bloom: 0.7 + 0.3 * heat, halation: 0.1 + 0.1 * heat, ca: 0.5 + 1.2 * doneP + 4 * pF + 3 * pD + (bp.ca ?? 0), grain: 0.05, vignette: 0.35, flash: 0,
      zoom: 1 + 0.14 * pF + 0.12 * pD, shake: [s1[0] + s2[0], s1[1] + s2[1]], streak: bp.streak, exposure: 1 + 0.12 * pF + 0.18 * pD, radial: 0.02 * pF, predict, subs: 0 };
  }

  drawTiles(c: CanvasRenderingContext2D, g: CanvasRenderingContext2D, t: number, heat: number) {
    const par = t >= this.T.expand ? -(this.rowCam(t).cx - 800) * 0.18 : 0;
    const ox = (W - TCOLS * TS) / 2 + (((par % TS) + TS) % TS) - TS, oy = (H - TROWS * TS) / 2;
    for (let j = 0; j < TROWS; j++) for (let i = 0; i <= TCOLS + 1; i++) {
      const x = ox + i * TS, y = oy + j * TS;
      const cx = x + TS / 2 - W / 2, cy = y + TS / 2 - H / 2;
      const d = Math.hypot(cx, cy * 1.6) / 1000;
      // heat front spreads out from the centre; each tile has its own load
      const n = noise2((i - Math.floor(par / TS)) * 0.31, j * 0.31 + Math.floor(t / (PERIOD / 2)) * 0.37, 5); // load pattern re-rolls per 8th
      const load = clamp(heat * 1.25 - d * 0.55 + (n - 0.5) * 0.35);
      // keep the middle band calm so the flaps read
      const yy = y + TS / 2;
      const calm = 1 - 0.7 * Math.max(Math.exp(-Math.pow((yy - 500) / 200, 2)), Math.exp(-Math.pow((yy - 800) / 110, 2)) * (1 - Math.abs(cx) / 1100));
      const k = load * calm;
      // tile: dark package, a die core whose colour is its load (teal idle → amber hot)
      c.fillStyle = `rgba(12,22,22,${0.55 + 0.3 * calm})`;
      c.fillRect(x + 3, y + 3, TS - 6, TS - 6);
      let r: number, gg: number, b: number;
      if (k < 0.55) { const u = k / 0.55; r = lerp(16, 20, u); gg = lerp(40, 120, u); b = lerp(38, 100, u); }
      else { const u = (k - 0.55) / 0.45; r = lerp(20, 255, u); gg = lerp(120, 170, u); b = lerp(100, 60, u); }
      c.fillStyle = `rgba(${r | 0},${gg | 0},${b | 0},${(0.25 + 0.6 * k) * calm})`;
      c.fillRect(x + 10, y + 10, TS - 20, TS - 20);
      if (k > 0.7) { g.fillStyle = `rgba(255,160,50,${(k - 0.7) * 1.4 * calm})`; g.fillRect(x + 8, y + 8, TS - 16, TS - 16); }
    }
    // v3 ghost ← omega: one tile still carries Ω (the irreducible loss), very faint
    c.font = font(F.serif(600), 26); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(255,176,0,0.12)';
    c.fillText('Ω', ox + 7 * TS + TS / 2, oy + 4 * TS + TS / 2);
    c.font = font(F.mono(400), 9); c.fillText('1.69', ox + 7 * TS + TS / 2, oy + 4 * TS + TS - 4);
    c.textBaseline = 'alphabetic';
    // tiny legend
    c.font = font(F.mono(400), 13); c.textAlign = 'right'; c.fillStyle = rgba('ash', 0.7);
    c.fillText(`each tile = 1 GPU · load ${(heat * 100).toFixed(0)}%`, W - 64, 120);
    void smoothstep;
  }

  drawUnit(c: CanvasRenderingContext2D, t: number, lift: number) {
    const T = this.T;
    const famA = F.archivo(100, 900), sA = 128;
    const famB = F.serif(500, true), sB = 128;
    c.font = font(famA, sA); const wA = c.measureText('FLOPs').width;
    c.font = font(famB, sB); const wSp = c.measureText(' a ').width, wSec = c.measureText('second').width;
    const totW = wA + wSp + wSec;
    const y = lerp(760, 830, lift);
    const x0 = W / 2 - totW / 2;
    const kF = prog(t, T.flops, T.flops + 0.12, ease.outExpo);
    if (kF > 0) {
      c.save(); c.translate(x0 + wA / 2, y); c.scale(lerp(1.35, 1, kF), lerp(1.35, 1, kF));
      c.font = font(famA, sA); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillStyle = rgba('bone', kF); c.fillText('FLOPs', 0, 0); c.restore();
    }
    c.font = font(famB, sB); c.textAlign = 'left';
    const ka = prog(t, T.a, T.a + 0.1);
    if (ka > 0) { c.fillStyle = rgba('bone', 0.9 * ka); c.fillText('a', x0 + wA + c.measureText(' ').width, y); }
    const ks = prog(t, T.second, T.second + 0.14, ease.outCubic);
    if (ks > 0) { c.fillStyle = rgba('signal', ks); c.fillText('second', x0 + wA + wSp, y + 16 * (1 - ks)); }
    void layout;
  }

  drawRow(c: CanvasRenderingContext2D, g: CanvasRenderingContext2D, t: number, heat: number, doneP: number) {
    const T = this.T, FW = Flops.FW, FH = Flops.FH, y = 540;
    const cam = this.rowCam(t);
    const burn = prog(t, T.done, T.done + 0.25);
    const unroll = prog(t, T.expand, T.expand + 0.12, ease.outExpo);
    const tr = (cc: CanvasRenderingContext2D) => { cc.translate(960, y); cc.scale(cam.z, cam.z); cc.translate(-cam.cx, -y); };
    c.save(); tr(c);
    g.save(); tr(g);
    const x0 = this.rowX[0]! - 26, x1 = this.rowW + 26;
    const visR = cam.cx + 960 / cam.z + 40;
    c.fillStyle = 'rgba(5,4,2,0.9)';
    c.beginPath(); c.roundRect(x0, y - FH / 2 - 26, Math.min(x1, Math.max(x0 + 120, cam.cursorW + 60)) - x0, FH + 52, 14); c.fill();
    c.strokeStyle = rgba('graphite', 0.7); c.lineWidth = 1.5 / cam.z; c.stroke();
    for (let i = 0; i < 31; i++) {
      const x = this.rowX[i]!;
      if (x > visR) break;
      const st = this.flapState(this.row[i]!, t);
      if (st.cur === ' ') continue;
      const col = burn > 0 ? `rgba(255,${lerp(235, 181, burn) | 0},${lerp(227, 71, burn) | 0},1)` : i === 0 ? rgba('bone', 1) : rgba('ember', 0.95);
      this.drawFlap(c, x, y, FW, FH, st, { size: 82, color: col, heat: burn, fam: F.mono(600) });
      const tl = this.row[i]![this.row[i]!.length - 1]![0];
      const lp = pulse(t, tl, 0.1);
      if (lp > 0.03) { g.fillStyle = rgba('signal', 0.5 * lp); g.fillRect(x, y - FH / 2, FW, FH); }
    }
    if (burn > 0) { g.fillStyle = `rgba(255,170,60,${0.3 * burn + 0.5 * doneP})`; g.fillRect(x0, y - FH / 2 - 12, x1 - x0, FH + 24); }
    // the cursor typing the zeros
    const bl = t >= T.done ? blink(this.ctx.audio.beatAt(t) % 1) : 1;
    drawIBeam(c, Math.min(cam.cursorW + 10, x1 - 10), y, 128, { color: 'signal', alpha: bl * unroll, glow: 18 });
    c.restore(); g.restore();
    // readouts (screen space)
    const typed = this.row.filter((r) => r[r.length - 1]![0] <= t).length - 1;
    const yb = y + FH / 2 * cam.z + 48;
    c.font = font(F.mono(500), 18); c.textAlign = 'left'; c.fillStyle = rgba('ash', 0.9 * unroll);
    c.fillText(`zeros: ${Math.max(0, typed).toString().padStart(2, '0')} / 30`, 96, yb);
    c.textAlign = 'right';
    c.fillStyle = burn > 0 ? rgba('amber', 0.95) : rgba('ash', 0.6 * unroll);
    c.fillText('= 10³⁰ FLOP / s', W - 96, yb);
    if (burn > 0) {
      c.font = font(F.mono(400), 16); c.textAlign = 'center'; c.fillStyle = rgba('amber', 0.85 * burn);
      c.fillText('≈ 10¹⁵ H100s  ·  ≈ 7×10¹⁷ W ≈ 4× all the sunlight that hits the Earth  ·  ≈ 50,000 GPT-4 training runs (~2e25 FLOP), every second', W / 2, 912);
      c.font = font(F.mono(400), 13); c.fillStyle = rgba('ash', 0.7 * burn);
      c.fillText('Landauer floor at 300 K: 10³⁰ bit erasures/s × kT ln 2 ≈ 2.9×10⁹ W just to forget', W / 2, 934);
    }
    void heat;
  }
}

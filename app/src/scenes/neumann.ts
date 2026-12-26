// 25 · NEUMANN (78.05 – 81.69) · "Now von Neumann's obsolete". Paper → ink.
// The von Neumann architecture as a blueprint: CPU (control unit, ALU, registers) ↔ a narrow bus ↔
// memory holding both the program and the data (0x0A = 40, the token "I"). The I is one datum crawling
// across the data bus a word per cycle while the rest of the context queues (the bottleneck). On
// "obsolete" a red stamp slams. Then CPU and memory fuse: their cells fly together into one weight
// matrix (the program IS the data, every weight multiplies in place), the plate turns to ink from the
// matrix outward, and the I enters as the input vector: y = Wx, all at once.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H, SCALE } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font, layout } from '../engine/type';
import { clamp, ease, frameIdx, hash, lerp, mulberry32, noise1, prog, pulse, smoothstep } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import lyJson from '@root/data/lyrics.json';
import { drawNotebook, drawRivals, drawUpdateNote, hexA, mono, stepFor, wordOf } from './backprop-kit';
const NOTE_W = (() => { const ws = (lyJson as { lines: { words: { start: number }[] }[] }).lines[23]!.words; return [ws[0]!.start, ws[2]!.start, ws[3]!.start] as const; })();
import type { Word } from '../engine/lyrics';
import { kicksIn, snapKick, punch, hitShake, camAdd } from '../kit/camera';

const INK = '#141A19';
const TEAL = '#0F6B5A';
const RED = '#E0463A';
const CPU = { x: 250, y: 420, w: 430, h: 420 };
const MEM = { x: 1230, y: 360, w: 450, h: 540 };
const BUS = { x0: CPU.x + CPU.w, x1: MEM.x, y: 640 };
const STW = 1500, STH = 340;
const ROWS = 12, COLS = 16, CELL = 38;
const MX = W / 2 - (COLS * CELL) / 2 + 40, MY = 640 - (ROWS * CELL) / 2;

const PROGRAM: [string, string, boolean?][] = [
  ['0x00', 'LOAD  R0, [0x0A]'],
  ['0x01', 'LOAD  R1, [0x0B]'],
  ['0x02', 'MUL   R0, R1'],
  ['0x03', 'ADD   R2, R0'],
  ['0x04', 'STORE [0x0C], R2'],
  ['0x05', 'INC   PC'],
  ['0x06', 'JMP   0x00'],
  ['0x07', '—'],
  ['0x08', '—'],
  ['0x09', '—'],
  ['0x0A', '40       "I"', true],
  ['0x0B', '1921     " see"'],
  ['0x0C', '144111   " sparks"'],
  ['0x0D', '328      " of"'],
];

export default class Neumann extends Scene {
  L = new Layer2D();
  w!: Record<'now' | 'von' | 'neu' | 'obs', Word>;
  cells: { sx: number; sy: number; v: number; d: number }[] = [];
  xv: number[] = [];
  yv: number[] = [];

  override init() {
    const ln = this.ctx.lyrics.get('von Neumann');
    this.w = { now: wordOf(ln, 'Now'), von: wordOf(ln, 'von'), neu: wordOf(ln, "Neumann's"), obs: wordOf(ln, 'obsolete') };
    const R = mulberry32(1945);
    for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) {
      const fromMem = R() < 0.62;
      const box = fromMem ? MEM : CPU;
      this.cells.push({ sx: box.x + 30 + R() * (box.w - 60), sy: box.y + 40 + R() * (box.h - 80), v: (R() + R() + R() - 1.5) / 1.5, d: R() });
    }
    this.xv = Array.from({ length: COLS }, () => (R() - 0.5) * 2);
    this.yv = Array.from({ length: ROWS }, (_, r) => {
      let s = 0;
      for (let k = 0; k < COLS; k++) s += this.cells[r * COLS + k]!.v * this.xv[k]!;
      return Math.tanh(s / 2);
    });
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t;
    const { now, von, neu, obs } = this.w;
    const L = this.L; L.clear();
    const c = L.ctx;
    const fuse0 = obs.start + 0.36, fuse1 = fuse0 + 0.42;
    const fuse = prog(t, fuse0, fuse1, ease.inOutCubic);
    const inkR = prog(t, fuse0 + 0.08, this.ctx.end - 0.05, ease.inOutCubic);
    const stampT = obs.start;
    const sh = pulse(t, stampT, 0.08);

    drawNotebook(c, 1);
    c.save();
    c.translate((hash(1, frameIdx(t)) - 0.5) * 16 * sh, (hash(2, frameIdx(t)) - 0.5) * 16 * sh);
    // slow push toward the bus
    const z = 1 + 0.04 * prog(t, this.ctx.start, obs.start, ease.inOutCubic);
    c.translate(W / 2, BUS.y); c.scale(z, z); c.translate(-W / 2, -BUS.y);

    const diagA = 1 - smoothstep(fuse0, fuse0 + 0.3, t);
    const draw = prog(t, this.ctx.start - 0.02, this.ctx.start + 0.3, ease.outCubic);
    if (diagA > 0) {
      c.globalAlpha = diagA;
      this.diagram(c, t, draw, fuse);
      c.globalAlpha = 1;
    }
    c.restore();

    // --- the stamp ------------------------------------------------------------------------------
    // v2: on the kick under "obsolete" the blueprint cracks along the bus
    const kO = snapKick(obs.start + 0.16, 0.1);
    const cr = prog(t, kO, kO + 0.09, ease.outExpo) * (1 - smoothstep(fuse0, fuse0 + 0.25, t));
    if (cr > 0) {
      c.save();
      c.strokeStyle = hexA(INK, 0.9 * cr); c.lineWidth = 3; c.lineJoin = 'miter';
      c.beginPath();
      const n = 40;
      let started = false;
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        if (Math.abs(u - 0.5) * 2 > cr) { started = false; continue; }
        const x = lerp(40, W - 40, u), y = BUS.y + 8 + (hash(i, 61) - 0.5) * 46;
        if (!started) { c.moveTo(x, y); started = true; } else c.lineTo(x, y);
      }
      c.stroke();
      c.lineWidth = 1.5;
      for (let i = 0; i < 14; i++) {
        const x = lerp(120, W - 120, hash(i, 63)), y = BUS.y + 8;
        if (Math.abs(x - W / 2) / (W / 2) > cr) continue;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + (hash(i, 64) - 0.5) * 60, y + (hash(i, 65) < 0.5 ? -1 : 1) * (30 + 50 * hash(i, 66)) * cr); c.stroke();
      }
      c.restore();
    }
    this.stamp(c, t, 1 - smoothstep(fuse0 + 0.35, fuse0 + 0.8, t));

    // --- ink spreading from the matrix ----------------------------------------------------------
    if (inkR > 0) {
      const cx = MX + (COLS * CELL) / 2, cy = MY + (ROWS * CELL) / 2;
      const R = lerp(30, 1500, inkR);
      c.save();
      c.beginPath();
      for (let i = 0; i <= 120; i++) {
        const a = (i / 120) * Math.PI * 2;
        const rr = R * (1 + 0.08 * (noise1(i * 0.31 + 3, 7) - 0.5) + 0.04 * (noise1(i * 1.7, 9) - 0.5));
        const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.86;
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.closePath();
      c.fillStyle = rgba('ink', 1);
      c.fill();
      c.restore();
    }

    // --- the fused matrix --------------------------------------------------------------------
    const kRoad = prog(t, this.ctx.end - 0.24, this.ctx.end, ease.inOutCubic);
    if (fuse > 0) { c.save(); c.globalAlpha = 1 - kRoad; this.matrix(c, t, fuse, inkR); c.restore(); }
    this.toRoad(c, t);

    // --- lyrics ---------------------------------------------------------------------------------
    const tA = 1 - smoothstep(fuse0 + 0.1, fuse0 + 0.4, t);
    if (tA > 0) {
      c.save();
      c.globalAlpha = tA;
      const Y = 250;
      const kN = prog(t, now.start - 0.06, now.start + 0.12, ease.outExpo);
      c.font = font(F.archivo(100, 900), 150);
      c.fillStyle = hexA(INK, 0.95);
      c.globalAlpha = tA * clamp(kN * 1.5);
      c.fillText('Now', 250, Y + (1 - kN) * 40);
      const nw = c.measureText('Now ').width;
      c.font = font(F.serif(600, true), 150);
      const kV = prog(t, von.start - 0.05, von.start + 0.15, ease.outCubic);
      c.globalAlpha = tA * kV;
      c.fillStyle = hexA(TEAL, 1);
      c.fillText('von', 250 + nw, Y + (1 - kV) * 30);
      const vw = c.measureText('von ').width;
      // Neumann's: glyphs wipe in across the word's sung duration
      const g = layout('Neumann’s', F.serif(600, true), 150);
      for (let i = 0; i < g.glyphs.length; i++) {
        const ts = lerp(neu.start, neu.start + 0.55, i / g.glyphs.length);
        const k = prog(t, ts - 0.05, ts + 0.12, ease.outCubic);
        if (k <= 0) continue;
        c.globalAlpha = tA * k;
        c.fillText(g.glyphs[i]!.ch, 250 + nw + vw + g.glyphs[i]!.x, Y + (1 - k) * 24);
      }
      c.restore();
      drawRivals(c, stepFor(now), t, 256, Y + 40, { paper: true, size: 14 });
      drawRivals(c, stepFor(von), t, 260 + 300, Y + 40, { paper: true, size: 14 });
      drawRivals(c, stepFor(neu), t, 1300, Y - 110, { paper: true, size: 14 });
    }

    const paperK = 1 - smoothstep(0.35, 0.6, inkR);
    this.v3(c, t, paperK, diagA);
    // v3 in ← backprop: one more page turn (backprop turns a page on every 8th of "repeat"); the curl's
    // shadow crosses right → left over the first 0.12 s, so the cut is the next page of the same notebook
    {
      const u = (t - this.ctx.start) / 0.12;
      if (u >= 0 && u < 1) {
        const x = W * (1 - ease.outCubic(u));
        const g = c.createLinearGradient(x - 70, 0, x + 30, 0);
        g.addColorStop(0, 'rgba(20,26,25,0)'); g.addColorStop(0.7, 'rgba(20,26,25,0.16)'); g.addColorStop(1, 'rgba(251,250,246,0.9)');
        c.fillStyle = g; c.fillRect(x - 70, 0, 100, H);
        c.fillStyle = 'rgba(251,250,246,0.55)'; c.fillRect(0, 0, x - 70, H);
        mono(c, 'p. 14', W - 70, 1060, hexA(INK, 0.5), 13, 'right');
      }
    }
    comp.draw(renderer, L.upload(), out);
    const cp = camAdd(
      { zoom: 1 + 0.18 * punch(t, kO, { half: 0.1, pre: 0.3 }), shake: hitShake(t, kO, 30, 0.08), ca: 5 * Math.max(0, punch(t, kO)) },
      // the I arrives in the matrix as x: y = Wx, all at once
      { zoom: 1 + 0.06 * Math.max(0, punch(t, snapKick(fuse1, 0.15), { pre: 0, half: 0.12 })) },
    );
    const predict = t >= now.start && t < von.start ? { x: 250, y: 250, size: 150, side: 'below' as const, paper: true }
      : t >= von.start && t < obs.start - 0.1 ? { x: 1100, y: 250, size: 150, side: 'below' as const, paper: true } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return {
      paper: paperK, bloom: lerp(0.65, 0.2, paperK), bloomThreshold: lerp(0.8, 0.95, paperK), halation: lerp(0.15, 0.04, paperK),
      vignette: lerp(0.32, 0.16, paperK), grain: lerp(0.05, 0.035, paperK), ca: 0.4 + 2.5 * sh + (cp.ca ?? 0), decode: 1,
      zoom: cp.zoom!, shake: cp.shake!, flash: 0, predict, subs: 0,
    };
  }

  private box(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, draw: number, lw = 2) {
    // a drafted box: hard shadow offset, drawn perimeter
    c.save();
    c.fillStyle = 'rgba(20,26,25,0.06)';
    c.fillRect(x + 8, y + 8, w * draw, h * draw);
    c.fillStyle = 'rgba(251,250,246,0.96)';
    c.fillRect(x, y, w * draw, h * draw);
    c.strokeStyle = hexA(INK, 0.85);
    c.lineWidth = lw;
    const per = 2 * (w + h);
    c.setLineDash([per * draw, per]);
    c.strokeRect(x, y, w, h);
    c.restore();
  }

  private diagram(c: CanvasRenderingContext2D, t: number, draw: number, fuse: number) {
    const { now, neu, obs } = this.w;
    // fusion pulls the boxes toward the centre
    const pull = fuse * 260;
    // CPU
    c.save();
    c.translate(pull, 0);
    this.box(c, CPU.x, CPU.y, CPU.w, CPU.h, draw, 2.4);
    mono(c, 'CPU', CPU.x + 18, CPU.y + 30, hexA(INK, 0.6 * draw), 14, 'left', 3);
    const inner = (x: number, y: number, w: number, h: number, lab: string, sub: string) => {
      this.box(c, x, y, w, h, draw, 1.6);
      c.save();
      c.globalAlpha *= draw;
      c.font = font(F.archivo(100, 700), 30);
      c.fillStyle = hexA(INK, 0.9);
      c.textAlign = 'center';
      c.fillText(lab, x + w / 2, y + h / 2 + 4);
      c.restore();
      mono(c, sub, x + w / 2, y + h / 2 + 30, hexA(INK, 0.45 * draw), 12, 'center');
    };
    inner(CPU.x + 40, CPU.y + 60, CPU.w - 80, 120, 'CONTROL UNIT', 'fetch · decode · execute');
    inner(CPU.x + 40, CPU.y + 210, 200, 120, 'ALU', '+ − × ÷');
    // registers
    const regs = ['PC', 'IR', 'R0', 'R1'];
    const cyc = Math.max(0, Math.floor((t - now.start) * 36));
    regs.forEach((r, i) => {
      const x = CPU.x + 270, y = CPU.y + 214 + i * 30;
      c.strokeStyle = hexA(INK, 0.6 * draw); c.lineWidth = 1.2; c.strokeRect(x, y, 120, 24);
      mono(c, r, x + 8, y + 17, hexA(INK, 0.55 * draw), 12);
      const arrived = t > this.arriveT();
      const val = r === 'PC' ? `0x${(cyc % 7).toString(16).padStart(2, '0').toUpperCase()}` : r === 'IR' ? 'LOAD' : r === 'R0' ? (arrived ? '40' : '—') : '—';
      mono(c, val, x + 112, y + 17, r === 'R0' && arrived ? hexA(TEAL, draw) : hexA(INK, 0.75 * draw), 12, 'right');
    });
    mono(c, `cycle ${String(cyc).padStart(6, '0')}`, CPU.x + 40, CPU.y + CPU.h - 26, hexA(INK, 0.6 * draw), 13);
    c.restore();

    // MEMORY
    c.save();
    c.translate(-pull, 0);
    this.box(c, MEM.x, MEM.y, MEM.w, MEM.h, draw, 2.4);
    mono(c, 'MEMORY · program + data', MEM.x + 18, MEM.y + 30, hexA(INK, 0.6 * draw), 14, 'left', 2);
    PROGRAM.forEach(([a, v, hot], i) => {
      const y = MEM.y + 70 + i * 33;
      const k = clamp(draw * 1.6 - i * 0.04);
      c.strokeStyle = hexA(INK, 0.12 * k); c.lineWidth = 1;
      c.beginPath(); c.moveTo(MEM.x + 16, y + 10); c.lineTo(MEM.x + MEM.w - 16, y + 10); c.stroke();
      mono(c, a, MEM.x + 22, y, hexA(INK, 0.4 * k), 14);
      const gone = hot && t > this.leaveT();
      mono(c, gone ? '' : v, MEM.x + 92, y, hot ? hexA(TEAL, k) : hexA(INK, 0.78 * k), 16, 'left', 0);
      if (hot) {
        c.strokeStyle = hexA(TEAL, 0.7 * k); c.lineWidth = 1.5;
        c.strokeRect(MEM.x + 84, y - 19, MEM.w - 110, 28);
      }
    });
    c.restore();

    // BUS: address / data / control, narrowed in the middle (the bottleneck)
    const bx0 = BUS.x0 + pull, bx1 = BUS.x1 - pull;
    const neck = (x: number) => { const u = (x - bx0) / (bx1 - bx0); return 1 - 0.55 * Math.exp(-(((u - 0.5) / 0.22) ** 2)); };
    const lanes = [-34, 0, 34];
    const names = ['address bus', 'data bus', 'control bus'];
    lanes.forEach((off, li) => {
      c.strokeStyle = hexA(INK, li === 1 ? 0.8 : 0.4);
      c.lineWidth = li === 1 ? 2.2 : 1.3;
      c.beginPath();
      const dl = clamp(draw * 1.4 - 0.2);
      for (let i = 0; i <= 60; i++) {
        const x = lerp(bx0, bx1, (i / 60) * dl);
        const y = BUS.y + off * neck(x);
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
      mono(c, names[li]!, bx0 + 20, BUS.y + off * neck(bx0 + 20) - 7, hexA(INK, 0.4 * draw), 11);
    });
    // clock ticks travelling on the address bus (requests going out)
    for (let k = 0; k < 8; k++) {
      const u = ((t - now.start) * 1.6 + k / 8) % 1;
      if (t < now.start - 0.2) break;
      const x = lerp(bx0, bx1, u), y = BUS.y - 34 * neck(x);
      c.fillStyle = hexA(INK, 0.5); c.fillRect(x - 3, y - 1.5, 6, 3);
    }
    // bottleneck label
    const bnA = smoothstep(neu.start, neu.start + 0.2, t);
    if (bnA > 0) {
      const mx = (bx0 + bx1) / 2;
      c.save();
      c.globalAlpha = bnA;
      c.strokeStyle = hexA(RED, 0.8); c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(mx - 70, BUS.y + 72); c.lineTo(mx - 70, BUS.y + 82); c.lineTo(mx + 70, BUS.y + 82); c.lineTo(mx + 70, BUS.y + 72); c.stroke();
      c.restore();
      mono(c, 'von Neumann bottleneck (Backus, 1977)', mx, BUS.y + 106, hexA(RED, 0.9 * bnA), 14, 'center');
      mono(c, '1 word / cycle', mx, BUS.y + 126, hexA(INK, 0.55 * bnA), 12, 'center');
    }
    // the queue of tokens waiting at memory's port
    const qA = smoothstep(now.start, now.start + 0.3, t);
    const queue = ['" see"', '" sparks"', '" of"', '" AG"', '"I"', '" in"', '" your"', '" eyes"'];
    queue.forEach((q, i) => {
      const y = BUS.y + 66 + i * 22;
      mono(c, q, MEM.x - 24 - pull, y, hexA(INK, (0.55 - i * 0.05) * qA), 13, 'right');
    });
    mono(c, 'waiting: 1.8 × 10¹² weights', MEM.x - 24 - pull, BUS.y + 66 + 8 * 22 + 6, hexA(RED, 0.7 * qA), 12, 'right');
    // the I crawling along the data bus
    const ip = this.iPos(t);
    if (ip.vis > 0) {
      const x = lerp(bx1 - 20, bx0 + 20, ip.u), y = BUS.y;
      c.save();
      c.globalAlpha *= ip.vis;
      c.fillStyle = 'rgba(242,240,234,0.95)';
      c.fillRect(x - 26, y - 44, 52, 88);
      c.strokeStyle = hexA(TEAL, 0.25); c.lineWidth = 1;
      c.setLineDash([3, 5]);
      c.beginPath(); c.moveTo(x + 24, y); c.lineTo(bx1 - 20, y); c.stroke();
      c.setLineDash([]);
      drawIBeam(c, x, y, 78, { color: INK, weight: 0.1, serif: 0.22 });
      c.restore();
      mono(c, '40', x, y + 62, hexA(TEAL, 0.9 * ip.vis), 12, 'center');
    }
    void obs;
  }

  private _stamp: HTMLCanvasElement | null = null;
  /** The worn OBSOLETE stamp, drawn once into its own canvas (its speckle must not cut the plate). */
  stampCanvas() {
    if (this._stamp) return this._stamp;
    const k = 2 * SCALE;
    const cv = document.createElement('canvas');
    cv.width = STW * k; cv.height = STH * k;
    const c = cv.getContext('2d')!;
    c.scale(k, k);
    c.translate(STW / 2, STH / 2);
    const fam = F.archivo(87.5, 900);
    c.font = font(fam, 210);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const tw = c.measureText('OBSOLETE').width;
    c.fillStyle = hexA(RED, 0.92);
    c.fillText('OBSOLETE', 0, 8);
    c.lineWidth = 9;
    c.strokeStyle = hexA(RED, 0.92);
    c.strokeRect(-tw / 2 - 40, -120, tw + 80, 250);
    c.lineWidth = 3;
    c.strokeRect(-tw / 2 - 56, -136, tw + 112, 282);
    c.globalCompositeOperation = 'destination-out';
    const R = mulberry32(77);
    for (let i = 0; i < 700; i++) {
      const x = (R() - 0.5) * (tw + 140), y = (R() - 0.5) * 300, r = 0.8 + R() * R() * 5;
      c.globalAlpha = 0.35 + R() * 0.5;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    // a few dry streaks
    for (let i = 0; i < 26; i++) {
      const y = (R() - 0.5) * 260, x = (R() - 0.5) * tw;
      c.globalAlpha = 0.25 + R() * 0.3;
      c.fillRect(x, y, 40 + R() * 160, 1 + R() * 2.5);
    }
    this._stamp = cv;
    return cv;
  }

  leaveT() { return this.w.now.start - 0.05; }
  arriveT() { return this.w.obs.start - 0.1; }
  /** The I's progress along the bus: discrete hops, one per clock tick, slowing at the neck. */
  iPos(t: number) {
    const a = this.leaveT(), b = this.arriveT();
    if (t < a) return { u: 0, vis: 0 };
    // v2 顿挫: one hop per kick (a bus cycle per beat), dead still between them
    const ks = kicksIn(a, b, 0.45);
    const n = Math.max(1, ks.length);
    let u = 0;
    for (const [kt] of ks) u += ease.outExpo(clamp((t - kt) / 0.09));
    u = clamp(u / n);
    return { u, vis: 1 - smoothstep(b, b + 0.08, t) };
  }

  private stamp(c: CanvasRenderingContext2D, t: number, alpha: number) {
    const t0 = this.w.obs.start;
    if (t < t0 - 0.05 || alpha <= 0) return;
    const k = prog(t, t0 - 0.05, t0 + 0.04, ease.inCubic);
    const s = lerp(2.4, 1, k);
    c.save();
    c.globalAlpha = clamp(k * 2) * alpha;
    c.translate(W / 2 + 10, 640);
    c.rotate(-0.13);
    c.scale(s, s);
    const sc = this.stampCanvas();
    c.drawImage(sc, -STW / 2, -STH / 2, STW, STH);
    c.restore();
    mono(c, 'deprecated: 1945 → 2017 (attention is all you need)', W / 2, 860, hexA(RED, 0.8 * clamp((t - t0) / 0.15) * alpha), 14, 'center');
  }

  private matrix(c: CanvasRenderingContext2D, t: number, fuse: number, ink: number) {
    const fuse1 = this.w.obs.start + 0.78;
    const onInk = smoothstep(0.15, 0.45, ink);
    const lit = prog(t, fuse1 + 0.05, this.ctx.end - 0.08, ease.inOutCubic);
    this.cells.forEach((cl, i) => {
      const r = Math.floor(i / COLS), k = i % COLS;
      const u = clamp((fuse - cl.d * 0.35) / 0.65);
      const e = ease.inOutCubic(u);
      const tx = MX + k * CELL, ty = MY + r * CELL;
      const x = lerp(cl.sx, tx, e), y = lerp(cl.sy, ty, e);
      const v = cl.v;
      const sz = lerp(10, CELL - 4, e);
      // on paper: ink cells; on ink: mint by magnitude
      const mag = Math.abs(v);
      const glow = lit > 0 ? clamp(lit * 1.3 - Math.abs(k / COLS - lit) * 0.3) : 0;
      if (onInk > 0) {
        c.fillStyle = v >= 0 ? hexA('#6FF3C9', (0.18 + 0.7 * mag) * onInk * (0.65 + 0.35 * glow)) : hexA('#1FA387', (0.1 + 0.35 * mag) * onInk);
        c.fillRect(x - sz / 2 + CELL / 2, y - sz / 2 + CELL / 2, sz, sz);
      }
      if (onInk < 1) {
        c.fillStyle = hexA(INK, (0.15 + 0.6 * mag) * (1 - onInk));
        c.fillRect(x - sz / 2 + CELL / 2, y - sz / 2 + CELL / 2, sz, sz);
      }
    });
    const lab = smoothstep(fuse1 - 0.1, fuse1 + 0.1, t);
    if (lab > 0) {
      const x0 = MX, y0 = MY - 26;
      mono(c, 'W ∈ ℝ¹²ˣ¹⁶   memory = compute', x0, y0, rgba('signal', 0.75 * lab), 14);
      // input vector x (the I) on the left, output y on the right
      const ix = MX - 120;
      const iy = MY + (ROWS * CELL) / 2;
      const ia = prog(t, fuse1 - 0.05, fuse1 + 0.2, ease.outExpo);
      drawIBeam(c, lerp(ix - 200, ix, ia), iy, 92, { color: 'bone', glow: 22, weight: 0.1, serif: 0.22, alpha: ia });
      mono(c, 'x = embed("I")', ix, iy + 76, rgba('signal', 0.8 * ia), 12, 'center');
      // all columns multiply at once
      if (lit > 0) {
        for (let r = 0; r < ROWS; r++) {
          const yv = this.yv[r]!;
          const x = MX + COLS * CELL + 26, y = MY + r * CELL + CELL / 2;
          c.fillStyle = rgba('signal', (0.25 + 0.75 * Math.abs(yv)) * lit);
          c.fillRect(x, y - 12, 24 * lit + 60 * Math.abs(yv) * lit, 24);
        }
        mono(c, 'y = Wx', MX + COLS * CELL + 26, MY - 26, rgba('signal', 0.85 * lit), 14);
        mono(c, 'every weight at once · no bus', MX + (COLS * CELL) / 2, MY + ROWS * CELL + 40, rgba('bone', 0.55 * lit), 13, 'center');
      }
    }
  }

  /**
   * v3 out → leftturn: the weight matrix's grid lines swing into perspective and become the road's floor grid
   * (columns → the lanes running to the vanishing point, rows → the cross lines), the road leftturn opens on.
   */
  private toRoad(c: CanvasRenderingContext2D, t: number) {
    const E = this.ctx.end, k = prog(t, E - 0.24, E, ease.inOutCubic);
    if (k <= 0) return;
    const vx = W / 2, vy = H / 2 + 40, F = 880, CH = 1.25;
    const sp = (X: number, Z: number): [number, number] => [vx + (F * X) / Z, vy + (F * CH) / Z];
    c.save();
    c.lineWidth = 1.2;
    for (let q = 0; q <= COLS; q++) {
      const X = -3 + (6 * q) / COLS;
      const a0: [number, number] = [MX + q * CELL, MY], a1: [number, number] = [MX + q * CELL, MY + ROWS * CELL];
      const b0 = sp(X, 34), b1 = sp(X, 0.9);
      c.strokeStyle = hexA('#FFB000', (0.3 + 0.3 * k) * (q % 2 === 0 ? 1 : 1 - k));
      c.beginPath(); c.moveTo(lerp(a0[0], b0[0], k), lerp(a0[1], b0[1], k)); c.lineTo(lerp(a1[0], b1[0], k), lerp(a1[1], b1[1], k)); c.stroke();
    }
    for (let r = 0; r <= ROWS; r++) {
      const Z = 34 / Math.pow(1.38, r);
      const a0: [number, number] = [MX, MY + r * CELL], a1: [number, number] = [MX + COLS * CELL, MY + r * CELL];
      const b0 = sp(-3, Z), b1 = sp(3, Z);
      c.strokeStyle = hexA('#FFB000', 0.25 + 0.25 * k);
      c.beginPath(); c.moveTo(lerp(a0[0], b0[0], k), lerp(a0[1], b0[1], k)); c.lineTo(lerp(a1[0], b1[0], k), lerp(a1[1], b1[1], k)); c.stroke();
    }
    mono(c, 'W.view(road)', vx, vy - 30, rgba('signal', 0.5 * (1 - Math.abs(k - 0.5) * 2)), 12, 'center');
    c.restore();
  }

  /** v3: zh as the EDVAC report's figure caption (struck by the stamp), the backprop note's tail, a ghost, eggs. */
  private v3(c: CanvasRenderingContext2D, t: number, paperK: number, diagA: number) {
    // backprop's graphite note, still on the same notebook page for its first moments
    if (t < this.ctx.start + 0.4) drawUpdateNote(c, t, NOTE_W[0], NOTE_W[1], NOTE_W[2], 1 - prog(t, this.ctx.start + 0.15, this.ctx.start + 0.4));
    const { obs } = this.w;
    const end = this.ctx.end;
    const fade = 1 - prog(t, end - 0.2, end - 0.02);
    const capA = prog(t, this.ctx.start + 0.1, this.ctx.start + 0.4) * fade;
    if (capA > 0) {
      const x = 250, y = 930;
      const strike = prog(t, obs.start + 0.01, obs.start + 0.2, ease.outCubic);
      c.save();
      c.globalAlpha = capA;
      mono(c, 'Fig. 1 — First Draft of a Report on the EDVAC · J. von Neumann · Moore School, 30 June 1945', x, y - 44, paperK > 0.5 ? hexA(INK, 0.55 * diagA + 0.2) : rgba('bone', 0.45), 12);
      // the figure caption (was the zh line): the architecture's own claim, struck by the OBSOLETE stamp
      {
        c.font = font(F.serif(400, true), 30); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        const cap = 'stored program · one bus between memory and arithmetic';
        const cw = c.measureText(cap).width;
        c.fillStyle = paperK > 0.5 ? hexA(INK, 0.85) : rgba('bone', 0.88);
        c.fillText(cap, x, y);
        if (strike > 0) { c.strokeStyle = hexA(RED, 0.9); c.lineWidth = 2.4; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 6, y - 10); c.lineTo(x - 6 + (cw + 12) * strike, y - 12); c.stroke(); }
      }
      mono(c, 'memory: 1 024 words × 44 bits · mercury delay lines', x, y + 30, paperK > 0.5 ? hexA(INK, 0.4) : rgba('ash', 0.5), 11);
      c.restore();
    }
    // ghost ← backprop: last page's network, erased, still pressed into the paper (top right)
    const gA = 0.09 * paperK * diagA;
    if (gA > 0.003) {
      const SZ = [4, 7, 9, 7, 2];
      c.save();
      c.strokeStyle = hexA(INK, gA); c.lineWidth = 1;
      const px = (l: number) => 1560 + l * 68, py = (l: number, i: number) => 160 + (i - (SZ[l]! - 1) / 2) * 13;
      for (let l = 0; l < 4; l++) for (let i = 0; i < SZ[l]!; i++) for (let j = 0; j < SZ[l + 1]!; j++) {
        if (hash(l, i, j) > 0.35) continue;
        c.beginPath(); c.moveTo(px(l), py(l, i)); c.lineTo(px(l + 1), py(l + 1, j)); c.stroke();
      }
      for (let l = 0; l < 5; l++) for (let i = 0; i < SZ[l]!; i++) { c.beginPath(); c.arc(px(l), py(l, i), 4, 0, Math.PI * 2); c.stroke(); }
      c.restore();
      mono(c, 'p. 13 · 4-7-9-7-2 · epoch 2048 (erased)', 1560, 240, hexA(INK, gA * 2.2), 10);
    }
  }
}

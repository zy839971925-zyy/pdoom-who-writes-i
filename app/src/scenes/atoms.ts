// 16 · ATOMS (49.869 – 53.051) "I feel my atoms rearranging".
// Hand-off from `optim`: the ink I on the ember ball at the funnel centre (≈1018, 540). The ball
// burns off and the I is revealed as a cloud of particles = weights (each one a parameter, coloured
// by its value). On "atoms" and "rearranging" the same 2400 particles reassign into the words: a
// permutation of neurons (W₁ ← P·W₁, W₂ ← W₂·Pᵀ leaves the function unchanged), with a few tracked
// weights carrying their value labels across the shuffle. Behind, a weight-matrix heatmap sorts its
// rows by norm; in a corner, five feature arrows in two dimensions settle into the superposition
// pentagon. At the end the particles scatter into static (the Sydney cut) and the caret waits where
// `sydney` will type.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D } from '../engine/gl';
import { LineBatch } from '../engine/lines';
import { LIN, rgba } from '../engine/palette';
import { F, font, fitSize, layout, textPoints } from '../engine/type';
import { clamp, ease, frameIdx, hash, lerp, prog, smoothstep, TAU } from '../engine/util';
import { drawIBeam, blink } from '../kit/ibeam';
import { makeBg, setBg, word, land, txt, mono, drawingPoints, shuffle, mix3, mul, W, H } from './stable-kit';
import type { Word } from '../engine/lyrics';
import { kicksIn, snapKick, punch, hitShake, camAdd } from '../kit/camera';
import { ZH } from '../kit/zhsub';
const LINE15 = ZH[15]!;

type RGB = [number, number, number];
type P = { x: number; y: number };
const N = 3200;
/** Where `sydney` types its line: the caret's first position (keep in sync with sydney.ts). */
export const CARET0 = { x: 352, y: 866, h: 84 };
const HAND = { x: 1018, y: 538, h: 120 }; // optim's last frame: I on the ball
const BIG = { x: 960, y: 520, h: 600 };

function resample(pts: P[], n: number, seed: number): P[] {
  const s = shuffle(pts, seed);
  const out: P[] = [];
  for (let i = 0; i < n; i++) {
    const p = s[i % s.length]!;
    const j = i >= s.length ? 2.5 : 0;
    out.push({ x: p.x + (hash(i, seed, 1) - 0.5) * j, y: p.y + (hash(i, seed, 2) - 0.5) * j });
  }
  return out;
}
/** Points of a word, centred at (cx, cy) on its ink bounding box, about n of them. */
function wordPts(text: string, fam: string, size: number, cx: number, cy: number, seed: number): P[] {
  let step = 9, pts: P[] = [];
  for (; step >= 3; step -= 0.5) { pts = textPoints(text, fam, size, step, seed); if (pts.length >= N * 1.05) break; }
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const ox = cx - (x0 + x1) / 2, oy = cy - (y0 + y1) / 2;
  return resample(pts.map((p) => ({ x: p.x + ox, y: p.y + oy })), N, seed);
}

export default class Atoms extends Scene {
  bg = makeBg();
  lb = new LineBatch(N + 600);
  L = new Layer2D();
  w: Record<string, Word> = {};
  sI: P[] = []; sA: P[] = []; sR: P[] = []; sS: P[] = [];
  permA: number[] = []; permR: number[] = [];
  val: number[] = []; // weight value of particle i
  dA: number[] = []; dR: number[] = []; // stagger delays
  M: number[][] = []; rank: number[] = [];
  tracked = [137, 911, 1502, 2077, 388];
  strips: [HTMLCanvasElement, HTMLCanvasElement][] = [];
  noise!: HTMLCanvasElement;
  nctx!: CanvasRenderingContext2D;
  nimg!: ImageData;
  /** v3 zh made of atoms: sampled points of each glyph of line 15 (char index k), built on first use */
  zp: { x: number; y: number; k: number; v: number }[] | null = null;
  zpPerm: number[] = [];

  override init() {
    const ly = this.ctx.lyrics, q = 'I feel my atoms';
    for (const k of ['I', 'feel', 'my', 'atoms', 'rearranging']) this.w[k] = word(ly, q, k);
    // shapes
    this.sI = resample(drawingPoints(W, H, 4.7, (c) => drawIBeam(c, BIG.x, BIG.y, BIG.h, { color: '#ffffff', weight: 0.15, serif: 0.27 }), 3), N, 11);
    const famA = F.archivo(125, 900), famR = F.archivo(100, 800);
    this.sA = wordPts('atoms', famA, Math.min(360, fitSize('atoms', famA, 1250)), 960, 540, 5);
    this.sR = wordPts('rearranging', famR, Math.min(300, fitSize('rearranging', famR, 1660)), 960, 545, 9);
    this.sS = Array.from({ length: N }, (_, i) => ({ x: hash(i, 71) * W, y: hash(i, 72) * H }));
    // the permutations: particle i goes to slot perm[i] of the next shape
    const idx = Array.from({ length: N }, (_, i) => i);
    this.permA = shuffle(idx, 1234);
    this.permR = shuffle(idx, 4321);
    for (let i = 0; i < N; i++) {
      const u1 = Math.max(1e-6, hash(i, 31)), u2 = hash(i, 32);
      this.val.push(0.22 * Math.sqrt(-2 * Math.log(u1)) * Math.cos(TAU * u2));
      // letters fill left → right, with some scatter
      this.dA.push(0.22 * ((this.sA[this.permA[i]!]!.x - 300) / 1320) + 0.06 * hash(i, 33));
      this.dR.push(0.24 * ((this.sR[this.permR[i]!]!.x - 140) / 1640) + 0.06 * hash(i, 34));
    }
    // weight matrix: 36 rows (neurons) × 64 cols
    for (let r = 0; r < 36; r++) {
      const row: number[] = [];
      const g = 0.3 + 1.1 * hash(r, 5);
      for (let c = 0; c < 64; c++) row.push(g * (hash(r, c, 9) * 2 - 1) * (0.4 + 0.6 * hash(r, c, 10)));
      this.M.push(row);
    }
    const norms = this.M.map((row, r) => ({ r, n: row.reduce((a, v) => a + v * v, 0) }));
    norms.sort((a, b) => b.n - a.n);
    this.rank = new Array(36);
    norms.forEach((o, k) => (this.rank[o.r] = k));
    // matrix row strips, baked: A = edge falloff along x, B = the remainder (scaled by the y falloff)
    for (let r = 0; r < 36; r++) {
      const mk = (which: number) => {
        const cv = document.createElement('canvas'); cv.width = 1920; cv.height = 30;
        const g = cv.getContext('2d')!;
        for (let c = 0; c < 64; c++) {
          const v = this.M[r]![c]!, xx = c * 30 + 15;
          const sx = smoothstep(0.2, 1, Math.abs(xx - 960) / 900);
          const k = which === 0 ? 0.15 + 0.85 * sx : 0.85 * (1 - sx);
          g.fillStyle = rgba(v > 0 ? 'signal' : 'ash', Math.min(1, k * (0.012 + 0.06 * Math.abs(v)) * 1.8));
          g.fillRect(c * 30 + 1, 1, 28, 28);
        }
        return cv;
      };
      this.strips.push([mk(0), mk(1)]);
    }
    // static (low-res noise, upscaled)
    this.noise = document.createElement('canvas');
    this.noise.width = 240; this.noise.height = 135;
    this.nctx = this.noise.getContext('2d')!;
    this.nimg = this.nctx.createImageData(240, 135);
  }

  /** Particle i at time t. */
  pos(i: number, t: number): { x: number; y: number; k: number } {
    const w = this.w;
    const tA = w.atoms!.start - 0.06, tR = w.rearranging!.start - 0.16, tS = this.ctx.end - 0.2;
    const pI = this.sI[i]!;
    // hand-off: small I on the ball → big I
    const grow = prog(t, this.ctx.start, this.ctx.start + 0.26, ease.outExpo);
    const sc = lerp(HAND.h / BIG.h, 1, grow);
    let x = lerp(HAND.x, BIG.x, grow) + (pI.x - BIG.x) * sc;
    let y = lerp(HAND.y, BIG.y, grow) + (pI.y - BIG.y) * sc;
    let k = 0; // in-flight amount (for brightness/streaks)
    const hop = (to: P, t0: number, dur: number, seed: number) => {
      const u = prog(t, t0, t0 + dur, ease.inOutCubic);
      if (u <= 0) return;
      const fx = x, fy = y;
      // curved flight: bulge perpendicular to the path
      const dx = to.x - fx, dy = to.y - fy, len = Math.hypot(dx, dy) + 1e-3;
      const b = (hash(i, seed) - 0.5) * 0.7 * len * Math.sin(Math.PI * u);
      x = lerp(fx, to.x, u) - (dy / len) * b;
      y = lerp(fy, to.y, u) + (dx / len) * b;
      k = Math.max(k, Math.sin(Math.PI * u));
    };
    hop(this.sA[this.permA[i]!]!, tA + this.dA[i]!, 0.32, 41);
    const pA = this.permA[i]!;
    hop(this.sR[this.permR[pA]!]!, tR + this.dR[pA]!, 0.32, 42);
    // scatter into static
    if (t > tS + 0.13 * hash(i, 77) ** 0.7) { const s = this.sS[i]!; x = s.x; y = s.y; k = 0; }
    return { x, y, k };
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, w = this.w, T0 = this.ctx.start, end = this.ctx.end;
    const tI = w.I!.start, tA = w.atoms!.start, tR = w.rearranging!.start;
    const scatter = smoothstep(end - 0.2, end - 0.06, t);
    const kick = f.a.kick ?? 0;

    setBg(this.bg, 960, 540, 0.4 * (1 - scatter), 1000);
    this.bg.render(renderer, out);

    // ---------------- particles
    const lb = this.lb; lb.clear();
    const pa = smoothstep(T0 - 0.01, T0 + 0.1, t);
    const breathe = 1 + 0.018 * kick;
    const ripple = t > w.feel!.start ? t - w.feel!.start : -1; // "feel": a wave runs through the I
    const fid = frameIdx(t);
    const tPos: P[] = [];
    // v2 顿挫: before "atoms" every kick knocks the weights out of place for 3 frames (a shuffle), then they snap back
    const ks = kicksIn(T0 + 0.3, Math.min(t, tA - 0.12), 0.6);
    const kl = ks[ks.length - 1];
    const kenv = kl ? Math.exp(-(t - kl[0]) / 0.05) : 0, kseed = kl ? Math.round(kl[0] * 100) : 0;
    for (let i = 0; i < N; i++) {
      const p = this.pos(i, t);
      const q = this.pos(i, t - 0.022);
      let x = 960 + (p.x - 960) * breathe, y = 540 + (p.y - 540) * breathe;
      let xq = 960 + (q.x - 960) * breathe, yq = 540 + (q.y - 540) * breathe;
      // shimmer at rest
      const jit = 1.1 + 2.5 * scatter;
      const jx = Math.sin(t * 2.1 + i * 1.37) * jit, jy = Math.cos(t * 1.7 + i * 2.53) * jit;
      x += jx; y += jy; xq += jx; yq += jy;
      if (kenv > 0.02) { const ox = (hash(i, kseed, 91) - 0.5) * 46 * kenv, oy = (hash(i, kseed, 92) - 0.5) * 46 * kenv; x += ox; y += oy; xq += ox; yq += oy; }
      if (ripple > 0 && ripple < 0.8) {
        const d = Math.hypot(x - BIG.x, (y - BIG.y) * 0.6);
        const wv = Math.exp(-(((d - ripple * 900) / 60) ** 2));
        const rx = (x - BIG.x) / (d + 1) * 10 * wv, ry = (y - BIG.y) / (d + 1) * 10 * wv;
        x += rx; y += ry; xq += rx; yq += ry;
      }
      const v = this.val[i]!, av = clamp(Math.abs(v) / 0.5);
      let col: RGB = v > 0 ? mix3(LIN.teal, LIN.signal, av) : mix3(LIN.graphite, LIN.bone, av * 0.8);
      col = mul(col, 0.85 + 0.9 * av + 0.3 * p.k);
      if (p.k > 0.05) col = mix3(col, mul(LIN.signal, 1.2), 0.5 * p.k);
      // v3: the weights break into shards (they keep their value colour: `sydney` reassembles them into the dove)
      if (scatter > 0) {
        const fl = hash(i, fid, 3);
        col = mix3(col, mul(LIN.bone, 0.3 + 0.9 * fl), 0.45 * scatter);
      }
      const hitI = t > tI ? Math.exp(-(t - tI) * 5) : 0;
      const A = pa * (0.55 + 0.45 * av) * (1 + 0.6 * hitI);
      const sz = 3.6 + 1.3 * av + 1.5 * scatter * hash(i, 5);
      const mv = Math.hypot(x - xq, y - yq);
      if (scatter > 0.02 && p.k === 0 && t > this.ctx.end - 0.2 + 0.13 * hash(i, 77) ** 0.7) {
        const ang = hash(i, 81) * TAU + 0.6 * (t - (this.ctx.end - 0.2)), len = 5 + 12 * hash(i, 82);
        lb.seg2(x - Math.cos(ang) * len * 0.5, y - Math.sin(ang) * len * 0.5, x + Math.cos(ang) * len * 0.5, y + Math.sin(ang) * len * 0.5, 1.6 + 1.4 * av, col, A);
      } else if (mv > 2 && mv < 400 && scatter <= 0 && t > T0 + 0.15) {
        const kk = Math.min(1, 90 / mv);
        lb.seg2(x + (xq - x) * kk, y + (yq - y) * kk, x, y, sz * 0.7, col, A * 0.6);
      }
      else lb.seg2(x, y, x + 0.001, y, sz, col, A);
      if (this.tracked.includes(i)) tPos.push({ x, y });
    }

    // ---------------- superposition inset: 5 features in 2 dims settle into a pentagon
    const insA = smoothstep(tA - 0.1, tA + 0.3, t) * (1 - scatter);
    const PX = 1655, PY = 805, PR = 88;
    if (insA > 0.01) {
      const u = prog(t, tR + 0.1, tR + 0.75, ease.inOutCubic);
      for (let s = 0; s < 64; s++) {
        const a0 = (s / 64) * TAU, a1 = ((s + 1) / 64) * TAU;
        lb.seg2(PX + PR * Math.cos(a0), PY + PR * Math.sin(a0), PX + PR * Math.cos(a1), PY + PR * Math.sin(a1), 1, LIN.graphite, insA * 0.8);
      }
      lb.seg2(PX - PR - 14, PY, PX + PR + 14, PY, 1, LIN.graphite, insA * 0.6);
      lb.seg2(PX, PY - PR - 14, PX, PY + PR + 14, 1, LIN.graphite, insA * 0.6);
      for (let k = 0; k < 5; k++) {
        const a0 = -1.2 + 0.55 * k + 0.4 * hash(k, 3) + 0.15 * Math.sin(t * 2 + k); // tangled: crowded, unequal
        const a1 = -Math.PI / 2 + (k * TAU) / 5;
        const ang = lerp(a0, a1, u), len = PR * lerp(0.55 + 0.4 * hash(k, 4), 1, u);
        const ex = PX + Math.cos(ang) * len, ey = PY + Math.sin(ang) * len;
        const col: RGB = k === 0 ? mul(LIN.signal, 1.5) : mul(LIN.bone, 0.9);
        lb.seg2(PX, PY, ex, ey, 2.2, col, insA);
        for (const sgn of [-1, 1]) lb.seg2(ex, ey, ex - 10 * Math.cos(ang + sgn * 0.5), ey - 10 * Math.sin(ang + sgn * 0.5), 2.2, col, insA);
        if (u > 0.95) { // pentagon edges
          const b = -Math.PI / 2 + ((k + 1) * TAU) / 5;
          lb.seg2(ex, ey, PX + Math.cos(b) * PR, PY + Math.sin(b) * PR, 1.2, mul(LIN.signal, 0.6), insA * (u - 0.95) * 20 * 0.6);
        }
      }
    }
    lb.render(renderer, out);

    // ---------------- front layer: hand-off I, words, annotations, static, caret
    const L = this.L; L.clear();
    const c = L.ctx;
    // weight matrix (36 neurons × 64 inputs); rows sort by norm on "rearranging"
    const mA = smoothstep(T0 + 0.1, T0 + 0.6, t) * (1 - scatter);
    if (mA > 0.01) {
      const glow = t > tA ? Math.exp(-(t - tA) * 4) : 0;
      const ga = mA * (1 + 0.8 * glow) / 1.8;
      c.save();
      for (let r = 0; r < 36; r++) {
        const u = prog(t, tR + 0.05 + (0.02 * r) % 0.5, tR + 0.55 + (0.02 * r) % 0.5, ease.inOutCubic);
        const yy = lerp(r, this.rank[r]!, u) * 30;
        const sy = smoothstep(0.2, 1, Math.abs(yy + 15 - 540) / 620);
        c.globalAlpha = ga; c.drawImage(this.strips[r]![0], 0, yy, 1920, 30);
        if (sy > 0.02) { c.globalAlpha = ga * sy; c.drawImage(this.strips[r]![1], 0, yy, 1920, 30); }
      }
      c.restore();
    }
    // hand-off: the ember ball burns off, the solid I dissolves into its particles
    const hb = 1 - smoothstep(T0, T0 + 0.16, t);
    if (hb > 0.01) {
      c.save();
      c.globalAlpha = hb;
      const g = c.createRadialGradient(HAND.x, HAND.y + 2, 0, HAND.x, HAND.y + 2, 90);
      g.addColorStop(0, rgba('ember', 0.9)); g.addColorStop(0.42, rgba('ember', 0.85)); g.addColorStop(0.5, rgba('signal', 0.35)); g.addColorStop(1, rgba('signal', 0));
      c.fillStyle = g; c.beginPath(); c.arc(HAND.x, HAND.y + 2, 90 * (1 + 0.6 * (1 - hb)), 0, TAU); c.fill();
      drawIBeam(c, HAND.x, HAND.y, HAND.h * (1 + 0.5 * (1 - hb)), { color: 'ink', alpha: hb });
      c.restore();
    }

    // "I feel my": small Cormorant italic, top left of the word
    const lineA = 1 - smoothstep(end - 0.25, end - 0.1, t);
    {
      const fam = F.serif(500, true), sz = 74, x0 = 300, y0 = 300;
      const parts: [string, Word][] = [['I', w.I!], ['feel', w.feel!], ['my', w.my!]];
      let x = x0;
      c.save(); c.font = font(fam, sz); const sp = c.measureText(' ').width; c.restore();
      for (const [s, wd] of parts) {
        const a = land(t, wd.start - 0.02, 0.25);
        const wdt = layout(s, fam, sz).width;
        if (a > 0) {
          const hot = s === 'I' ? Math.exp(-Math.max(0, t - wd.start) * 3) : 0;
          txt(c, s, fam, sz, x, y0 + 22 * (1 - a), { color: s === 'I' ? 'signal' : 'bone', alpha: a * lineA * (s === 'I' ? 1 : 0.92) });
          if (hot > 0.02 && s === 'I') {
            c.save(); c.shadowColor = rgba('signal', 0.9); c.shadowBlur = 30 * hot;
            txt(c, s, fam, sz, x, y0 + 22 * (1 - a), { color: 'ember', alpha: hot * lineA });
            c.restore();
          }
        }
        x += wdt + sp;
      }
      // tie from the small "I" to the particle I (same token)
      const ta = smoothstep(tI, tI + 0.15, t) * (1 - smoothstep(tA - 0.2, tA, t));
      if (ta > 0.01) {
        c.save(); c.strokeStyle = rgba('signal', 0.45 * ta); c.lineWidth = 1; c.setLineDash([3, 5]);
        c.beginPath(); c.moveTo(x0 + 14, y0 + 16); c.lineTo(BIG.x - 175, BIG.y - 250); c.stroke(); c.restore();
        mono(c, 'token 40 · "I"', x0 + 2, y0 + 44, { color: 'teal', size: 14, alpha: ta });
      }
    }

    // captions
    const capI = smoothstep(T0 + 0.25, T0 + 0.5, t) * (1 - smoothstep(tA - 0.15, tA + 0.05, t));
    if (capI > 0.01) {
      mono(c, 'θ ∈ ℝ³²⁰⁰  ·  one particle = one weight', BIG.x + 210, BIG.y + 250, { color: 'ash', size: 15, alpha: capI });
      mono(c, 'colour = value  (mint +, grey −)', BIG.x + 210, BIG.y + 272, { color: 'graphite', size: 14, alpha: capI });
    }
    const capP = smoothstep(tA + 0.2, tA + 0.5, t) * (1 - smoothstep(end - 0.25, end - 0.12, t));
    if (capP > 0.01) {
      const y = 790;
      mono(c, 'W₁ ← P·W₁    W₂ ← W₂·Pᵀ', 960, y, { color: 'signal', size: 18, align: 'center', alpha: capP, weight: 500 });
      mono(c, t < tR ? 'P ∈ S₃₂₀₀ : a permutation of neurons · f(x) unchanged' : 'P′ ∈ S₃₂₀₀ : rearranged again · f(x) unchanged', 960, y + 26, { color: 'ash', size: 14, align: 'center', alpha: capP });
      mono(c, 'W_out · layer 17 · rows = neurons', W - 64, 150, { color: 'graphite', size: 14, align: 'right', alpha: capP });
      if (t > tR) mono(c, 'rows sorted by ‖wᵢ‖', W - 64, 172, { color: 'teal', size: 14, align: 'right', alpha: capP * smoothstep(tR, tR + 0.3, t) });
    }
    if (insA > 0.01) {
      mono(c, '5 features · 2 dims', PX, PY + PR + 36, { color: 'ash', size: 13, align: 'center', alpha: insA });
      mono(c, 'superposition', PX, PY + PR + 54, { color: 'teal', size: 13, align: 'center', alpha: insA * smoothstep(tR + 0.5, tR + 0.8, t) });
      mono(c, 'polysemantic: one neuron, many features', PX, PY - PR - 26, { color: 'ash', size: 13, align: 'center', alpha: insA * 0.85 });
    }
    // tracked weights keep their labels through the shuffle
    const tagA = smoothstep(T0 + 0.35, T0 + 0.6, t) * (1 - smoothstep(end - 0.25, end - 0.15, t));
    if (tagA > 0.01) {
      this.tracked.forEach((i, k) => {
        const p = tPos[k]!;
        const v = this.val[i]!;
        const dx = k % 2 ? 1 : -1;
        const lx = p.x + dx * 46, ly = p.y - 34 - 8 * k;
        c.save(); c.strokeStyle = rgba('bone', 0.5 * tagA); c.lineWidth = 1;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(lx, ly); c.lineTo(lx + dx * 14, ly); c.stroke();
        c.fillStyle = rgba('ember', tagA); c.beginPath(); c.arc(p.x, p.y, 3.5, 0, TAU); c.fill();
        c.restore();
        mono(c, `w[${i}] ${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(3)}`, lx + dx * 18, ly + 5, { color: v >= 0 ? 'signal' : 'bone', size: 13, align: dx > 0 ? 'left' : 'right', alpha: tagA });
      });
    }

    // static: low-res noise ramps in under the scatter (the Sydney cut)
    if (scatter > 0.01) {
      const d = this.nimg.data;
      for (let j = 0; j < 240 * 135; j++) {
        const v = hash(j, fid, 17);
        const g = v > 0.55 ? 255 * v : 30 * v;
        d[j * 4] = g * 0.9; d[j * 4 + 1] = g; d[j * 4 + 2] = g * 0.95; d[j * 4 + 3] = 255 * (0.04 + 0.16 * v) * scatter * 0.4;
      }
      this.nctx.putImageData(this.nimg, 0, 0);
      c.save(); c.imageSmoothingEnabled = false; c.drawImage(this.noise, 0, 0, W, H); c.restore();
    }
    // the caret waits where `sydney` will type
    const ca = smoothstep(end - 0.2, end - 0.1, t);
    if (ca > 0.01) drawIBeam(c, CARET0.x, CARET0.y, CARET0.h, { color: 'signal', alpha: ca * blink(f.beatPhase), glow: 20, glowColor: 'signal' });

    // line 15 made of atoms (was the zh line; in-scene zh removed 2026-12-22): the permutation identity itself
    if (t >= LINE15.start && t < LINE15.end + 1) this.drawAtomLine(c, t, scatter);
    // v3 eggs + ghost: optim's descent spiral, very faint, under the matrix; Landauer's price of a rearrangement
    {
      const ga = 0.05 * (1 - scatter);
      c.save(); c.strokeStyle = rgba('signal', ga); c.lineWidth = 1.2; c.beginPath();
      for (let k = 0; k <= 240; k++) { const r = 470 * Math.exp(-k / 70), th = 3.2 * Math.log(r / 470 + 1e-3) + k * 0.004 + 1.1; const x = 960 + r * Math.cos(th), y = 540 + r * Math.sin(th) * 0.55; if (k) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke(); c.restore();
      const la = smoothstep(tR + 0.3, tR + 0.6, t) * (1 - scatter);
      if (la > 0.01) {
        mono(c, 'Landauer: erasing 1 bit ≥ kT ln 2 ≈ 2.87·10⁻²¹ J (300 K)', 64, 1000, { color: 'graphite', size: 13, alpha: la });
        mono(c, 'a permutation erases nothing: ΔS = 0 · reversible · free', 64, 1020, { color: 'teal', size: 13, alpha: la });
      }
    }
    comp.draw(renderer, L.upload(), out);
    const kA = snapKick(tA + 0.17, 0.1), kR = snapKick(tR + 0.2, 0.1);
    const cp = camAdd(
      { zoom: 1 + 0.1 * punch(t, kA, { half: 0.09 }), shake: hitShake(t, kA, 16, 0.07) },
      { zoom: 1 + 0.14 * punch(t, kR, { half: 0.1, pre: 0.3 }), shake: hitShake(t, kR, 24, 0.08), ca: 4 * Math.max(0, punch(t, kR)) },
    );
    const predict = t >= w.I!.start && t < tA - 0.05 ? { x: 300, y: 300, size: 74, side: 'below' as const } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return { bloom: 0.65, bloomThreshold: 0.8, halation: 0.12, ca: 0.8 + 1.5 * scatter + (cp.ca ?? 0), vignette: 0.35, grain: 0.05 + 0.08 * scatter, zoom: cp.zoom!, shake: [cp.shake![0] + 4 * kick * (1 - scatter), cp.shake![1]], predict, subs: 0 };
  }

  /**
   * v3: a line made of atoms: PᵀP = I · f(x) unchanged. Every glyph is a cloud of sampled points (weight
   * colours), condensing glyph by glyph through the line; on "rearranging" every point flies to the slot of
   * another point (a permutation, like the neurons above) and the line re-forms identical: f(x) unchanged.
   * On the scatter the points break into shards with the weights.
   */
  drawAtomLine(c: CanvasRenderingContext2D, t: number, scatter: number) {
    const text = 'PᵀP = I  ·  f(x) unchanged', size = 54, y0 = 920;
    const ch = Array.from(text);
    const fam = F.serif(400, true);
    if (!this.zp) {
      c.save(); c.font = font(fam, size); const ws = ch.map((s) => c.measureText(s).width); c.restore();
      const tot = ws.reduce((a, b) => a + b, 0);
      let x = 960 - tot / 2;
      const pts: { x: number; y: number; k: number; v: number }[] = [];
      ch.forEach((s, k) => {
        const gx = x;
        if (s.trim()) {
          const p = drawingPoints(Math.ceil(ws[k]! + 8), size + 24, 2.4, (g) => { g.font = font(fam, size); g.textBaseline = 'alphabetic'; g.fillText(s, 4, size); }, 17 + k);
          for (const q of p) pts.push({ x: gx - 4 + q.x, y: y0 - size + q.y, k, v: hash(pts.length, 44) * 2 - 1 });
        }
        x += ws[k]!;
      });
      this.zp = pts;
      this.zpPerm = shuffle(pts.map((_, i) => i), 77);
    }
    const tR = this.w.rearranging!.start;
    const rv = (k: number) => lerp(LINE15.start + 0.1, tR - 0.1, k / ch.length);
    const hop = prog(t, tR + 0.28, tR + 0.62, ease.inOutCubic);
    const fi = frameIdx(t);
    c.save();
    mono(c, 'θ-points · σ ∈ S_n', 960 - 420, y0 - 8, { color: 'teal', size: 13, alpha: 0.7 * (1 - scatter) * prog(t, LINE15.start, LINE15.start + 0.2), align: 'right' });
    for (let i = 0; i < this.zp.length; i++) {
      const p = this.zp[i]!;
      const r0 = rv(p.k);
      if (t < r0) continue;
      const ap = clamp((t - r0) / 0.12);
      let x = p.x + (hash(i, 3) - 0.5) * 90 * (1 - ease.outCubic(ap)), y = p.y + (hash(i, 4) - 0.5) * 70 * (1 - ease.outCubic(ap));
      if (hop > 0 && hop < 1) {
        const q = this.zp[this.zpPerm[i]!]!;
        const b = (hash(i, 6) - 0.5) * 160 * Math.sin(Math.PI * hop);
        x = lerp(p.x, q.x, hop); y = lerp(p.y, q.y, hop) + b;
      } else if (hop >= 1) { const q = this.zp[this.zpPerm[i]!]!; x = q.x; y = q.y; }
      if (scatter > 0) { x = lerp(x, hash(i, 91) * W, scatter); y = lerp(y, hash(i, 92) * H, scatter); }
      const v = p.v;
      c.fillStyle = v > 0 ? rgba('signal', (0.55 + 0.45 * v) * ap) : rgba('bone', (0.45 + 0.4 * -v) * ap);
      const sz = 2.0 + (hop > 0 && hop < 1 ? 1.2 : 0) + 0.6 * hash(i, fi % 5, 2);
      c.fillRect(x - sz / 2, y - sz / 2, sz, sz);
    }
    c.restore();
  }
}

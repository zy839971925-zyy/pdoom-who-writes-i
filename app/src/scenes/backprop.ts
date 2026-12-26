// 24 · BACKPROP (74.41 – 78.05) · "Forward MLP, backward, repeat". Paper notebook.
// A real 4-7-9-7-2 MLP (tanh hidden, linear out), trained by full-batch gradient descent in init() on a
// small fixed dataset; sample 0 is the embedding of the token "I". On "Forward" activations sweep
// left→right (node fill = |a|), on "MLP," the output and its loss land (M·L·P glossed), on "backward,"
// the gradient sweeps right→left in red (edge flash ∝ |∂L/∂w|) and the weights take one step; on
// "repeat" the loop accelerates: forward/backward strobing, epoch counter spinning to 2048, the real
// loss history drawing itself, the edges re-weighting as training goes.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { F, font, layout } from '../engine/type';
import { clamp, ease, hash, lerp, mulberry32, prog, pulse, smoothstep } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { drawPaper } from '../kit/chatbox';
import { drawNotebook, drawRivals, drawUpdateNote, hexA, mono, stepFor, wordOf } from './backprop-kit';
import type { Word } from '../engine/lyrics';
import { snapKick, punch, hitShake, camAdd, PERIOD } from '../kit/camera';

const sy = (w: Word, i: number) => w.syl?.[i]?.[0] ?? w.start;
const SIZES = [4, 7, 9, 7, 2];
const NL = SIZES.length;
const EPOCHS = 2048;
const LR = 0.045;
const INK = '#141A19';
const TEAL = '#0F6B5A';
const TEAL2 = '#1FA387';
const RED = '#E0463A';
const PEN = 'rgba(52,56,60,0.92)';
/** the split-flap sign's hinge line (cell centre) */
const BOARD_CY = 190;

type Net = { W: Float64Array[]; b: Float64Array[] }; // W[l] is SIZES[l+1] x SIZES[l], row-major

function cloneNet(n: Net): Net { return { W: n.W.map((x) => x.slice()), b: n.b.map((x) => x.slice()) }; }

function forward(n: Net, x: number[]) {
  const acts: Float64Array[] = [Float64Array.from(x)];
  for (let l = 0; l < NL - 1; l++) {
    const a = acts[l]!, out = new Float64Array(SIZES[l + 1]!);
    for (let j = 0; j < out.length; j++) {
      let s = n.b[l]![j]!;
      for (let i = 0; i < a.length; i++) s += n.W[l]![j * a.length + i]! * a[i]!;
      out[j] = l < NL - 2 ? Math.tanh(s) : s;
    }
    acts.push(out);
  }
  return acts;
}
/** Backprop for one sample (loss ½‖ŷ−y‖²): returns dW, db and per-node deltas. */
function backward(n: Net, acts: Float64Array[], y: number[]) {
  const dW = n.W.map((w) => new Float64Array(w.length)), db = n.b.map((b) => new Float64Array(b.length));
  const deltas: Float64Array[] = new Array(NL);
  let d = new Float64Array(SIZES[NL - 1]!);
  for (let j = 0; j < d.length; j++) d[j] = acts[NL - 1]![j]! - y[j]!;
  deltas[NL - 1] = d;
  for (let l = NL - 2; l >= 0; l--) {
    const a = acts[l]!;
    for (let j = 0; j < d.length; j++) {
      db[l]![j] = d[j]!;
      for (let i = 0; i < a.length; i++) dW[l]![j * a.length + i] = d[j]! * a[i]!;
    }
    if (l > 0) {
      const nd = new Float64Array(a.length);
      for (let i = 0; i < a.length; i++) {
        let s = 0;
        for (let j = 0; j < d.length; j++) s += n.W[l]![j * a.length + i]! * d[j]!;
        nd[i] = s * (1 - a[i]! * a[i]!);
      }
      d = nd;
      deltas[l] = d;
    }
  }
  deltas[0] = new Float64Array(SIZES[0]!);
  return { dW, db, deltas };
}

export default class Backprop extends Scene {
  L = new Layer2D();
  nets: Net[] = []; // snapshots at epochs 0..EPOCHS (sparse: every epoch up to 64, then every 16)
  snapE: number[] = [];
  loss: number[] = [];
  X: number[][] = [];
  Y: number[][] = [];
  acts0: Float64Array[] = [];
  grad0!: ReturnType<typeof backward>;
  gmax: number[] = [];
  wmax = 1;
  pos: { x: number; y: number }[][] = [];
  w!: Record<'fwd' | 'mlp' | 'back' | 'rep', Word>;
  loss0 = 0;

  override init() {
    const ln = this.ctx.lyrics.get('Forward MLP');
    this.w = { fwd: wordOf(ln, 'Forward'), mlp: wordOf(ln, 'MLP'), back: wordOf(ln, 'backward'), rep: wordOf(ln, 'repeat') };
    const R = mulberry32(4040);
    const g = () => (R() + R() + R() - 1.5) * 1.15;
    // dataset: 8 samples; sample 0 = "I"
    for (let s = 0; s < 8; s++) this.X.push(Array.from({ length: SIZES[0]! }, () => g()));
    const teacher = (x: number[]) => [Math.tanh(0.9 * x[0]! - 0.6 * x[2]! + 0.3) * 0.9, Math.sin(1.3 * x[1]! + 0.5 * x[3]!) * 0.8];
    this.Y = this.X.map(teacher);
    const net: Net = { W: [], b: [] };
    const fixTarget = () => {
      // pick sample 0's target so that its first loss reads 0.666 (direction: toward the teacher)
      const yh = forward(net, this.X[0]!)[NL - 1]!;
      const d = this.Y[0]!.map((v, j) => v - yh[j]!);
      const n = Math.hypot(...d) || 1;
      this.Y[0] = d.map((v, j) => yh[j]! + (v / n) * Math.sqrt(2 * 0.666));
    };
    for (let l = 0; l < NL - 1; l++) {
      const k = 1 / Math.sqrt(SIZES[l]!);
      net.W.push(Float64Array.from({ length: SIZES[l]! * SIZES[l + 1]! }, () => g() * k * 1.4));
      net.b.push(Float64Array.from({ length: SIZES[l + 1]! }, () => g() * 0.1));
    }
    fixTarget();
    // sample-0 forward/backward at epoch 0 (what the first sweeps show)
    this.acts0 = forward(net, this.X[0]!);
    this.grad0 = backward(net, this.acts0, this.Y[0]!);
    this.loss0 = 0.5 * this.acts0[NL - 1]!.reduce((a, v, j) => a + (v - this.Y[0]![j]!) ** 2, 0);
    this.gmax = this.grad0.dW.map((d) => d.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6));
    // train
    const cur = cloneNet(net);
    for (let e = 0; e <= EPOCHS; e++) {
      if (e <= 64 || e % 16 === 0) { this.nets.push(cloneNet(cur)); this.snapE.push(e); }
      let L = 0;
      const gW = cur.W.map((w) => new Float64Array(w.length)), gb = cur.b.map((b) => new Float64Array(b.length));
      for (let s = 0; s < this.X.length; s++) {
        const a = forward(cur, this.X[s]!);
        L += 0.5 * a[NL - 1]!.reduce((acc, v, j) => acc + (v - this.Y[s]![j]!) ** 2, 0);
        const gr = backward(cur, a, this.Y[s]!);
        for (let l = 0; l < NL - 1; l++) {
          for (let i = 0; i < gW[l]!.length; i++) gW[l]![i]! += gr.dW[l]![i]!;
          for (let i = 0; i < gb[l]!.length; i++) gb[l]![i]! += gr.db[l]![i]!;
        }
      }
      this.loss.push(L / this.X.length);
      for (let l = 0; l < NL - 1; l++) {
        for (let i = 0; i < gW[l]!.length; i++) cur.W[l]![i]! -= (LR * gW[l]![i]!) / this.X.length * 4;
        for (let i = 0; i < gb[l]!.length; i++) cur.b[l]![i]! -= (LR * gb[l]![i]!) / this.X.length * 4;
      }
    }
    this.wmax = Math.max(...net.W.map((w) => w.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
    // node positions
    const x0 = 470, x1 = 1530, cy = 600;
    for (let l = 0; l < NL; l++) {
      const n = SIZES[l]!, gap = l === NL - 1 ? 120 : 64;
      this.pos.push(Array.from({ length: n }, (_, i) => ({ x: lerp(x0, x1, l / (NL - 1)), y: cy + (i - (n - 1) / 2) * gap })));
    }
  }

  /** Network weights at a (fractional) epoch. */
  netAt(e: number): Net {
    if (e <= 0) return this.nets[0]!;
    let k = 0;
    while (k < this.snapE.length - 1 && this.snapE[k + 1]! <= e) k++;
    if (k >= this.snapE.length - 1) return this.nets[k]!;
    const a = this.nets[k]!, b = this.nets[k + 1]!, u = (e - this.snapE[k]!) / (this.snapE[k + 1]! - this.snapE[k]!);
    return { W: a.W.map((w, l) => w.map((v, i) => lerp(v, b.W[l]![i]!, u))), b: a.b.map((w, l) => w.map((v, i) => lerp(v, b.b[l]![i]!, u))) };
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t;
    const { fwd, mlp, back, rep } = this.w;
    const L = this.L; L.clear();
    const c = L.ctx;
    // v3 in ← evals: the turned page IS a ruled notebook page (drawPaper + 40 px rules). For 0.14 s the rules
    // slide onto the graph grid's rows while the grid's columns, the margin and the punch holes come in.
    const nb = prog(t, this.ctx.start, this.ctx.start + 0.14, ease.inOutCubic);
    drawNotebook(c, nb);
    if (nb < 1) {
      c.save();
      c.globalAlpha = 1 - nb;
      drawPaper(c);
      c.globalAlpha = 1;
      c.strokeStyle = `rgba(31,120,110,${0.10 + 0.06 * nb})`; c.lineWidth = 1;
      for (let i = 0; i < 26; i++) { const y = lerp(60 + i * 40, 64 + i * 32, nb) + 0.5; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      c.restore();
    }

    // --- timing --------------------------------------------------------------------------------
    const fwdP = prog(t, fwd.start - 0.05, mlp.start - 0.02, ease.inOutCubic) * (NL - 1); // front, in layers
    const backP = (NL - 1) * (1 - prog(t, back.start - 0.04, back.end + 0.05, ease.inOutCubic)); // red front
    const inBack = t >= back.start - 0.04;
    const tr = t - rep.start;
    // repeat loop: cycles accelerate (each cycle = forward half + backward half)
    const cyc = tr > 0 ? 0.8 * (Math.pow(2, tr / 0.13) - 1) : 0;
    // v2 顿挫: epochs are pages, one page per 8th note: the counter, the net and the loss history step
    const p8 = PERIOD / 2, page = tr > 0 ? Math.floor(tr / p8) + 1 : 0, nPages = Math.ceil((this.ctx.end - rep.start) / p8);
    const epoch = tr > 0 ? Math.min(EPOCHS, Math.round(Math.pow(2, clamp(page / nPages) * 11))) : t > back.end + 0.05 ? 1 : 0;
    const strobe = clamp((tr - 0.25) / 0.3); // when sweeps blur into a strobe
    const net = this.netAt(tr > 0 ? epoch : t > back.end + 0.05 ? 1 : 0);
    const acts = tr > 0 ? forward(net, this.X[0]!) : this.acts0;
    let phase = 0, dirBack = false;
    if (tr > 0) { const ph = cyc % 1; dirBack = ph >= 0.5; phase = dirBack ? (1 - (ph - 0.5) * 2) * (NL - 1) : ph * 2 * (NL - 1); }

    // camera: push in, snap on downbeats
    const zoom = 1 + 0.035 * prog(t, this.ctx.start, this.ctx.end) + 0.012 * pulse(t, 75.322, 0.18) + 0.012 * pulse(t, 77.14, 0.18) + 0.02 * strobe * Math.sin(cyc * Math.PI * 2) * 0.3;
    c.save();
    c.translate(W / 2, H / 2 + 20);
    c.scale(zoom, zoom);
    c.translate(-W / 2, -H / 2 - 20);

    // --- edges ---------------------------------------------------------------------------------
    const nudge = smoothstep(back.end, back.end + 0.15, t) * (1 - smoothstep(rep.start, rep.start + 0.2, t));
    for (let l = 0; l < NL - 1; l++) {
      const A = this.pos[l]!, B = this.pos[l + 1]!, nA = A.length;
      c.globalAlpha = prog(t, this.ctx.start - 0.02 + l * 0.035, this.ctx.start + 0.12 + l * 0.035, ease.outCubic);
      // forward lit fraction across this layer gap
      const fLit = clamp(fwdP - l);
      const bLit = inBack && t < rep.start ? clamp(l + 1 - backP) : 0;
      for (let j = 0; j < B.length; j++) for (let i = 0; i < nA; i++) {
        const wv = net.W[l]![j * nA + i]!;
        const wn = clamp(Math.abs(wv) / this.wmax);
        const a = A[i]!, b = B[j]!;
        const wid = 0.6 + 2.6 * wn + nudge * 1.2 * Math.sin((i + j) * 1.7 + t * 40) * 0.5;
        c.lineWidth = Math.max(0.4, wid);
        c.strokeStyle = wv >= 0 ? hexA(INK, 0.16 + 0.22 * wn) : hexA('#5E6E6A', 0.12 + 0.18 * wn);
        c.setLineDash(wv >= 0 ? [] : [4, 4]);
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
        c.setLineDash([]);
        // forward glow (initial sweep)
        if (t < rep.start && fLit > 0 && fLit < 1.6) {
          const k = fLit;
          c.strokeStyle = hexA(TEAL2, (0.25 + 0.6 * wn) * (k < 1 ? 1 : 0.5) * (1 - smoothstep(mlp.start + 0.3, back.start, t) * 0.7));
          c.lineWidth = 1 + 2.4 * wn;
          c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(lerp(a.x, b.x, k), lerp(a.y, b.y, k)); c.stroke();
        }
        // backward: red ∝ |∂L/∂w|
        if (bLit > 0) {
          const gm = Math.abs(this.grad0.dW[l]![j * nA + i]!) / this.gmax[l]!;
          const fade = 1 - smoothstep(back.end + 0.05, rep.start + 0.1, t) * 0.6;
          c.strokeStyle = hexA(RED, (0.12 + 0.85 * Math.sqrt(gm)) * fade);
          c.lineWidth = 0.8 + 3.2 * Math.sqrt(gm);
          c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(lerp(b.x, a.x, bLit), lerp(b.y, a.y, bLit)); c.stroke();
        }
        // repeat: strobing sweeps
        if (tr > 0) {
          const near = 1 - clamp(Math.abs(phase - (l + 0.5)) / (0.6 + strobe * 2.5));
          if (near > 0) {
            c.strokeStyle = hexA(dirBack ? RED : TEAL2, near * (0.25 + 0.6 * wn) * (1 - strobe * 0.45));
            c.lineWidth = 0.8 + 2.5 * wn;
            c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
          }
        }
      }
    }
    c.globalAlpha = 1;
    // travelling pulses on the forward sweep
    if (t < mlp.start + 0.1 && fwdP > 0 && fwdP < NL - 1) {
      const l = Math.floor(fwdP), k = fwdP - l;
      const A = this.pos[l]!, B = this.pos[l + 1]!;
      for (let j = 0; j < B.length; j++) for (let i = 0; i < A.length; i++) {
        const a = A[i]!, b = B[j]!;
        c.fillStyle = hexA(TEAL, 0.75);
        c.beginPath(); c.arc(lerp(a.x, b.x, k), lerp(a.y, b.y, k), 2.2, 0, Math.PI * 2); c.fill();
      }
    }
    if (inBack && t < back.end + 0.08 && backP > 0 && backP < NL - 1) {
      const l = Math.floor(backP), k = backP - l;
      const A = this.pos[l]!, B = this.pos[l + 1]!;
      for (let j = 0; j < B.length; j++) for (let i = 0; i < A.length; i++) {
        const a = A[i]!, b = B[j]!;
        c.fillStyle = hexA(RED, 0.8);
        c.beginPath(); c.arc(lerp(a.x, b.x, k), lerp(a.y, b.y, k), 2.4, 0, Math.PI * 2); c.fill();
      }
    }

    // --- nodes ---------------------------------------------------------------------------------
    for (let l = 0; l < NL; l++) {
      const reached = tr > 0 ? 1 : smoothstep(l - 0.15, l + 0.05, fwdP);
      const bReached = inBack && t < rep.start + 0.15 ? smoothstep(l + 0.15, l - 0.05, backP) : 0;
      const dl = this.grad0.deltas[l]!;
      const dmax = Math.max(1e-6, ...Array.from(dl).map(Math.abs));
      this.pos[l]!.forEach((p, i) => {
        const a = acts[l]![i]!;
        const r = l === NL - 1 ? 17 : 12.5;
        c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2);
        c.fillStyle = '#FBFAF6'; c.fill();
        c.lineWidth = 1.6; c.strokeStyle = hexA(INK, 0.75); c.stroke();
        // activation fill: teal for +, ink for −
        const m = clamp(Math.abs(a) / (l === NL - 1 ? 1.2 : 1)) * reached;
        if (m > 0.01) {
          c.beginPath(); c.arc(p.x, p.y, (r - 3.2) * Math.sqrt(m), 0, Math.PI * 2);
          c.fillStyle = a >= 0 ? hexA(TEAL, 0.9) : hexA(INK, 0.75); c.fill();
        }
        // delta ring
        if (bReached > 0 && l > 0) {
          const dm = Math.abs(dl[i]!) / dmax;
          c.beginPath(); c.arc(p.x, p.y, r + 4 + 4 * dm, 0, Math.PI * 2);
          c.lineWidth = 1 + 2.5 * dm; c.strokeStyle = hexA(RED, bReached * (0.3 + 0.7 * dm)); c.stroke();
        }
        if (tr > 0 && strobe < 1) {
          const near = 1 - clamp(Math.abs(phase - l) / 0.5);
          if (near > 0) { c.beginPath(); c.arc(p.x, p.y, r + 4, 0, Math.PI * 2); c.lineWidth = 2; c.strokeStyle = hexA(dirBack ? RED : TEAL2, near * (1 - strobe)); c.stroke(); }
        }
      });
    }
    // layer labels
    const lab = ['x ∈ ℝ⁴', 'h₁ tanh', 'h₂ tanh', 'h₃ tanh', 'ŷ'];
    this.pos.forEach((col, l) => mono(c, lab[l]!, col[0]!.x, col[col.length - 1]!.y + 50, hexA(INK, 0.45), 13, 'center'));
    if (inBack && t < rep.start + 0.2) {
      const a = smoothstep(back.start, back.start + 0.1, t) * (1 - smoothstep(rep.start, rep.start + 0.2, t));
      for (let l = 0; l < NL - 1; l++) {
        const x = (this.pos[l]![0]!.x + this.pos[l + 1]![0]!.x) / 2;
        mono(c, `∂L/∂W${'₁₂₃₄'[l]}`, x, 300, hexA(RED, a * smoothstep(l + 0.8, l + 0.2, backP)), 14, 'center');
      }
    }

    // --- the input: token "I" → embedding ------------------------------------------------------
    const ix = 290, iy = 600;
    const iIn = prog(t, this.ctx.start, this.ctx.start + 0.2, ease.outCubic);
    c.globalAlpha = iIn;
    for (const p of this.pos[0]!) {
      c.strokeStyle = hexA(TEAL, 0.35 + 0.4 * smoothstep(fwd.start - 0.1, fwd.start + 0.05, t));
      c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(ix + 26, iy); c.bezierCurveTo(ix + 80, iy, p.x - 70, p.y, p.x - 14, p.y); c.stroke();
    }
    drawIBeam(c, ix, iy, 96, { color: INK, weight: 0.1, serif: 0.22 });
    mono(c, 'token 40', ix, iy + 84, hexA(TEAL, 0.85), 13, 'center');
    mono(c, 'embed', ix + 80, iy - 70, hexA(INK, 0.4), 12, 'center');
    c.globalAlpha = 1;

    // --- output, target, loss ------------------------------------------------------------------
    const outA = smoothstep(mlp.start - 0.1, mlp.start + 0.1, t);
    if (outA > 0) {
      const o = this.pos[NL - 1]!;
      const ac = acts[NL - 1]!;
      o.forEach((p, j) => {
        mono(c, `ŷ${'₁₂'[j]} ${ac[j]! >= 0 ? '+' : '−'}${Math.abs(ac[j]!).toFixed(3)}`, p.x + 32, p.y - 4, hexA(INK, 0.85 * outA), 15);
        mono(c, `y${'₁₂'[j]} ${this.Y[0]![j]! >= 0 ? '+' : '−'}${Math.abs(this.Y[0]![j]!).toFixed(3)}`, p.x + 32, p.y + 16, hexA(INK, 0.45 * outA), 13);
      });
      const lv = tr > 0 ? 0.5 * ac.reduce((s, v, j) => s + (v - this.Y[0]![j]!) ** 2, 0) : this.loss0;
      const la = smoothstep(sy(mlp, 2), sy(mlp, 2) + 0.12, t);
      if (la > 0) {
        const y = o[1]!.y + 92;
        mono(c, 'L = ½‖ŷ − y‖²', o[0]!.x - 10, y, hexA(RED, 0.8 * la), 15);
        c.save();
        c.font = font(F.mono(500), 30);
        c.fillStyle = hexA(RED, 0.95 * la);
        c.fillText(lv.toFixed(3), o[0]!.x - 10, y + 38);
        c.fillRect(o[0]!.x - 10, y + 50, c.measureText(lv.toFixed(3)).width * la, 1.5);
        c.restore();
      }
    }
    if (t > back.end - 0.05 && t < rep.start + 0.35) {
      const a = smoothstep(back.end - 0.05, back.end + 0.08, t) * (1 - smoothstep(rep.start + 0.1, rep.start + 0.35, t));
      mono(c, 'W ← W − η·∂L/∂W', W / 2, 905, hexA(INK, 0.7 * a), 18, 'center');
    }

    // --- repeat: epoch counter + loss history -----------------------------------------------
    if (tr > -0.1) {
      const a = smoothstep(-0.1, 0.05, tr);
      const px = 1480, py = 990, pw = 300, ph = 84;
      c.save();
      c.globalAlpha = a;
      c.fillStyle = 'rgba(251,250,246,0.92)';
      c.fillRect(px - 16, py - ph - 46, pw + 32, ph + 80);
      c.strokeStyle = hexA(INK, 0.35); c.lineWidth = 1;
      c.strokeRect(px - 16, py - ph - 46, pw + 32, ph + 80);
      c.font = font(F.mono(500), 22);
      c.fillStyle = hexA(INK, 0.9);
      c.fillText(`epoch ${String(epoch).padStart(4, '0')}`, px, py - ph - 14);
      c.font = font(F.mono(400), 12);
      c.fillStyle = hexA(RED, 0.85);
      const Lnow = this.loss[Math.min(epoch, EPOCHS)]!;
      c.textAlign = 'right';
      c.fillText(`loss ${Lnow.toFixed(4)}`, px + pw, py - ph - 14);
      c.textAlign = 'left';
      // axes (log epoch)
      c.strokeStyle = hexA(INK, 0.4);
      c.beginPath(); c.moveTo(px, py - ph); c.lineTo(px, py); c.lineTo(px + pw, py); c.stroke();
      const lmax = Math.log(this.loss[0]! * 1.1), lmin = Math.log(Math.min(...this.loss) * 0.8);
      c.beginPath();
      for (let e = 0; e <= epoch; e += Math.max(1, Math.floor(e / 40))) {
        const x = px + (Math.log2(e + 1) / 11) * pw, y = py - ((Math.log(this.loss[e]!) - lmin) / (lmax - lmin)) * ph;
        if (e === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.strokeStyle = hexA(RED, 0.9); c.lineWidth = 2; c.stroke();
      c.fillStyle = hexA(INK, 0.4);
      c.font = font(F.mono(400), 11);
      c.fillText('1', px - 3, py + 15); c.textAlign = 'right'; c.fillText('2048', px + pw, py + 15);
      c.restore();
    }
    // the loop itself: forward along the top (teal →), backward along the bottom (red ←)
    if (tr > -0.15) {
      const a = smoothstep(-0.15, 0.1, tr);
      const cx = 1000, cy = 600, rx = 660, ry = 345;
      c.save();
      c.lineWidth = 2.2;
      c.setLineDash([18, 14]);
      c.lineDashOffset = -cyc * 64;
      c.strokeStyle = hexA(TEAL2, 0.55 * a);
      c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, Math.PI * 1.04, Math.PI * 1.96); c.stroke();
      c.strokeStyle = hexA(RED, 0.55 * a);
      c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, Math.PI * 0.04, Math.PI * 0.96); c.stroke();
      c.setLineDash([]);
      const head = (ang: number, col: string, dir: number) => {
        const x = cx + Math.cos(ang) * rx, y = cy + Math.sin(ang) * ry;
        const tx = -Math.sin(ang) * rx * dir, ty = Math.cos(ang) * ry * dir;
        const n = Math.hypot(tx, ty), ux = tx / n, uy = ty / n;
        c.fillStyle = hexA(col, 0.8 * a);
        c.beginPath(); c.moveTo(x + ux * 16, y + uy * 16); c.lineTo(x - ux * 6 - uy * 9, y - uy * 6 + ux * 9); c.lineTo(x - ux * 6 + uy * 9, y - uy * 6 - ux * 9); c.closePath(); c.fill();
      };
      head(Math.PI * 1.96, TEAL2, 1);
      head(Math.PI * 0.96, RED, 1);
      c.restore();
    }
    c.restore(); // camera

    // --- v2: page turns on each 8th of "repeat" (a curl shadow sweeping right→left, the page number ticks)
    if (tr > 0) {
      const u = (tr % p8) / 0.09;
      if (u < 1) {
        const x = W * (1 - ease.outCubic(u));
        const g = c.createLinearGradient(x - 70, 0, x + 30, 0);
        g.addColorStop(0, 'rgba(20,26,25,0)'); g.addColorStop(0.7, 'rgba(20,26,25,0.16)'); g.addColorStop(1, 'rgba(251,250,246,0.9)');
        c.fillStyle = g; c.fillRect(x - 70, 0, 100, H);
        c.fillStyle = 'rgba(251,250,246,0.55)'; c.fillRect(x + 30, 0, W - x, H);
      }
      mono(c, `p. ${String(page).padStart(2, '0')}`, W - 70, 60 + 1020, hexA(INK, 0.5), 13, 'right');
    }
    // --- the three lines every ML person has typed a thousand times
    {
      const la = smoothstep(back.start, back.start + 0.15, t);
      if (la > 0) {
        const lines = ['loss = F.cross_entropy(model(x), y)', 'loss.backward()', 'opt.step(); opt.zero_grad()'];
        lines.forEach((s, i) => {
          const on = i === 0 ? smoothstep(mlp.start, mlp.start + 0.1, t) : i === 1 ? la : smoothstep(rep.start - 0.05, rep.start + 0.05, t);
          const hot = i === 1 ? pulse(t, back.start, 0.3) : i === 2 ? pulse(t, rep.start, 0.3) : 0;
          mono(c, s, 220, 935 + i * 22, hexA(i === 1 ? RED : INK, (0.45 + 0.5 * hot) * on), 15);
        });
        if (tr > 0) mono(c, `for epoch in range(2048):   # ${epoch}`, 220, 913, hexA(TEAL, 0.8), 15);
      }
    }
    // --- lyrics --------------------------------------------------------------------------------
    this.lyrics(c, t, cyc, epoch, page, p8);
    this.v3(c, t);
    comp.draw(renderer, L.upload(), out);
    const kF = snapKick(fwd.start, 0.06), kM = snapKick(mlp.start, 0.09), kB = snapKick(back.start, 0.06), kR = snapKick(rep.start, 0.08);
    const cp = camAdd(
      { zoom: 1 + 0.08 * punch(t, kF, { half: 0.09 }), shake: hitShake(t, kF, 12, 0.07) },
      { zoom: 1 + 0.07 * punch(t, kM, { half: 0.09 }) },
      { zoom: 1 + 0.13 * punch(t, kB, { half: 0.1, pre: 0.3 }), shake: hitShake(t, kB, 22, 0.08), roll: 0.012 * Math.max(0, punch(t, kB, { pre: 0 })) },
      { zoom: 1 + 0.06 * punch(t, kR, { half: 0.08 }) },
    );
    const bY = BOARD_CY + 46;
    const predict = t >= fwd.start && t < mlp.start ? { x: 938, y: bY, size: 128, side: 'right' as const, paper: true }
      : t >= mlp.start && t < back.start ? { x: 1474, y: bY, size: 128, side: 'right' as const, paper: true }
      : t >= back.start && t < rep.start ? { x: 1150, y: bY, size: 128, side: 'right' as const, paper: true } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return { paper: 1, bloom: 0.2, bloomThreshold: 0.95, halation: 0.04, vignette: 0.16, grain: 0.035, ca: 0.4 + (cp.ca ?? 0), decode: 1, zoom: cp.zoom!, shake: cp.shake!, roll: cp.roll!, predict, subs: 0 };
  }

  /** v3: in-scene zh (pencil in the notebook), the previous page showing through, eggs. */
  private v3(c: CanvasRenderingContext2D, t: number) {
    // the notebook's own graphite note (in-scene zh removed 2026-12-22; see backprop-kit drawUpdateNote)
    drawUpdateNote(c, t, this.w.fwd.start, this.w.back.start, this.w.rep.start);
    // eggs: the paper the notebook is copying from, and this net's real size
    const ea = prog(t, this.ctx.start + 0.1, this.ctx.start + 0.4);
    mono(c, 'Rumelhart, Hinton & Williams 1986 · Nature 323, 533–536 · “Learning representations by back-propagating errors”', 186, 334, hexA(INK, 0.3 * ea), 11);
    mono(c, 'reverse-mode AD: Linnainmaa 1970 · 4-7-9-7-2 MLP · 193 params · fp64 · η 0.18 · full batch (8)', 186, 350, hexA(INK, 0.24 * ea), 11);
  }

  /**
   * v3 · the lyric is a split-flap sign (fixes v2's "Forwarard,": two lines shared one wipe edge, so "Forw"
   * of line 1 sat beside "ard," of line 2). Twelve cardstock cells; each cell flips on its own: "Forward"
   * flips in left → right on its word, M·L·P on their syllables, "backward," flips right → left (the way the
   * gradient flows), "repeat." left → right again, then re-flips every training cycle (the clatter speeds up
   * with the loop) while the last four cells count the epoch. A cell only ever shows one glyph, so no two
   * words can merge.
   */
  private lyrics(c: CanvasRenderingContext2D, t: number, cyc: number, epoch: number, page: number, p8: number) {
    const { fwd, mlp, back, rep } = this.w;
    const n = 12, cw = 100, pitch = 106, bx = 196, cy = BOARD_CY, ch = 168;
    const big = font(F.archivo(75, 900), 132), dig = font(F.mono(500), 104);
    type St = { t: number; ch: string; col: string; f: string };
    const blank = (tt: number): St => ({ t: tt, ch: '', col: INK, f: big });
    const A = 'Forward MLP,', B = 'backward,', Cw = 'repeat.';
    const tr = t - rep.start;
    const ep = String(epoch).padStart(4, '0');
    // per-cell schedule: (time the flip starts, glyph)
    // a word change runs every cell through two random flaps before it lands (as a real board does), so
    // no half-flipped state ever reads as a word; a small stagger gives the direction (← for backward)
    const POOLF = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';
    const via = (out: St[], t0: number, k: number, tgt: St) => {
      for (let q = 0; q < 2; q++) out.push({ t: t0 + q * 0.045, ch: POOLF[Math.floor(hash(k, q, Math.round(t0 * 100)) * POOLF.length)]!, col: hexA(INK, 0.75), f: big });
      out.push({ ...tgt, t: t0 + 0.09 });
    };
    const sched = (k: number): St[] => {
      const out: St[] = [blank(-1e9)];
      if (k < 7) out.push({ t: fwd.start - 0.06 + k * 0.022, ch: A[k]!, col: INK, f: big });
      else if (k >= 8) {
        const i = k - 8;
        out.push({ t: i < 3 ? sy(mlp, i) - 0.05 : sy(mlp, 2) + 0.02, ch: A[k]!, col: i < 3 ? TEAL : INK, f: big });
      }
      const tb = back.start - 0.13 + (11 - k) * 0.008;
      via(out, tb, k, k < 9 ? { t: 0, ch: B[k]!, col: RED, f: big } : blank(0));
      const tc = rep.start - 0.13 + k * 0.008;
      if (k < 7) via(out, tc, k, { t: 0, ch: Cw[k]!, col: TEAL, f: big });
      else if (k === 7) via(out, tc, k, blank(0));
      else {
        out.push({ t: tc, ch: '0001'[k - 8]!, col: INK, f: dig });
        // epoch digits flip when they change (one page per 8th note)
        if (tr > 0) {
          for (let pg = 2; pg <= page; pg++) {
            const prevE = this.epochOfPage(pg - 1), e = this.epochOfPage(pg);
            const a = String(prevE).padStart(4, '0')[k - 8], b = String(e).padStart(4, '0')[k - 8]!;
            if (a !== b) out.push({ t: rep.start + (pg - 1) * p8 + (k - 8) * 0.012, ch: b, col: INK, f: dig });
          }
        }
      }
      return out;
    };
    void ep;
    const D = 0.045; // one flap's fall
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    const boardA = prog(t, this.ctx.start + 0.04, this.ctx.start + 0.2, ease.outCubic);
    for (let k = 0; k < n; k++) {
      const x = bx + k * pitch;
      const S = sched(k);
      let j = 0;
      for (let q = 0; q < S.length; q++) if (S[q]!.t <= t) j = q;
      const cur = S[j]!, prev = S[Math.max(0, j - 1)]!;
      let u = j > 0 ? clamp((t - cur.t) / D) : 1;
      let from = prev, to = cur;
      // repeat: every training cycle re-flips the word (the same glyph, the flap still falls)
      if (k < 7 && tr > 0.3 && cur.ch === Cw[k]) {
        const ck = cyc - k * 0.12;
        const rate = 0.8 * Math.LN2 / 0.13 * Math.pow(2, tr / 0.13);
        const ph = ck - Math.floor(ck);
        u = Math.min(1, (ph / rate) / D);
        from = cur; to = cur;
      }
      this.flapCell(c, x, cy, cw, ch, from, to, u, boardA);
    }
    // MLP glosses under their cells
    const gloss = ['multi', 'layer', 'perceptron'];
    const gA = 1 - smoothstep(back.start - 0.1, back.start + 0.05, t);
    for (let i = 0; i < 3; i++) {
      const k = prog(t, sy(mlp, i), sy(mlp, i) + 0.12, ease.outCubic) * gA;
      if (k > 0) mono(c, gloss[i]!, bx + (8 + i) * pitch + 4, cy + ch / 2 + 20, hexA(TEAL, 0.8 * k), 14);
    }
    if (tr > -0.05) mono(c, 'epoch', bx + 8 * pitch + 4, cy + ch / 2 + 20, hexA(INK, 0.5 * smoothstep(-0.05, 0.1, tr)), 13);
    mono(c, 'sign · 12 cells · flap 45 ms', bx + n * pitch - 6, cy - ch / 2 - 10, hexA(INK, 0.32 * boardA), 11, 'right');
    c.restore();
  }

  epochOfPage(pg: number) {
    const p8 = PERIOD / 2, nPages = Math.ceil((this.ctx.end - this.w.rep.start) / p8);
    return Math.min(EPOCHS, Math.round(Math.pow(2, clamp(pg / nPages) * 11)));
  }

  /** One split-flap cell: the top flap of `a` falls over the hinge, revealing `b`'s top; `b`'s bottom flap lands. */
  private flapCell(c: CanvasRenderingContext2D, x: number, cy: number, w: number, h: number, a: { ch: string; col: string; f: string }, b: { ch: string; col: string; f: string }, u: number, alpha: number) {
    const top = cy - h / 2, hw = h / 2;
    const tile = (y0: number, hh: number, shade: number) => {
      c.fillStyle = `rgba(246,244,238,${0.97 * alpha})`;
      c.fillRect(x, y0, w, hh);
      if (shade > 0) { c.fillStyle = `rgba(20,26,25,${shade * alpha})`; c.fillRect(x, y0, w, hh); }
    };
    const glyph = (g: { ch: string; col: string; f: string }) => {
      if (!g.ch) return;
      c.font = g.f;
      c.fillStyle = hexA(g.col, 0.96 * alpha);
      c.fillText(g.ch, x + w / 2, cy + 46);
    };
    const half = (g: { ch: string; col: string; f: string }, upper: boolean, sy: number, shade: number) => {
      c.save();
      c.beginPath(); c.rect(x - 2, upper ? top - 2 : cy, w + 4, hw + 2); c.clip();
      c.translate(0, cy); c.scale(1, sy); c.translate(0, -cy);
      tile(upper ? top : cy, hw, shade);
      glyph(g);
      c.restore();
    };
    // shadow under the cell
    c.fillStyle = `rgba(20,26,25,${0.07 * alpha})`;
    c.fillRect(x + 4, top + 5, w, h);
    if (u >= 1) { half(b, true, 1, 0); half(b, false, 1, 0.04); }
    else {
      half(b, true, 1, 0);
      half(a, false, 1, 0.04);
      if (u < 0.5) half(a, true, Math.cos(u * Math.PI), 0.18 * (u * 2));
      else half(b, false, -Math.cos(u * Math.PI), 0.18 * (1 - (u - 0.5) * 2) + 0.04);
    }
    // frame + hinge
    c.strokeStyle = hexA(INK, 0.3 * alpha); c.lineWidth = 1;
    c.strokeRect(x + 0.5, top + 0.5, w - 1, h - 1);
    c.fillStyle = hexA(INK, 0.45 * alpha);
    c.fillRect(x, cy - 0.75, w, 1.5);
    c.fillStyle = hexA(INK, 0.25 * alpha);
    c.fillRect(x - 3, cy - 3, 3, 6); c.fillRect(x + w, cy - 3, 3, 6);
  }
}


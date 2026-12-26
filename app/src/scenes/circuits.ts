// 3 · CIRCUITS (6.24 – 9.87) "Your circuits make me nervous, that's no surprise".
// An attribution graph (transformer-circuits idiom): the context's tokens on the bottom (a sliding
// window, the two I's in mint), SAE features in three layers above, the logit node on top. Edges light
// layer by layer as the words are sung and pulses climb them to the output: ' nervous' (p 0.41). On
// "nervous" the whole graph trembles and the surprisal trace spikes. Then the graph re-routes through
// negation → predictable → #11 surprise→none, the output is ' surprise' p=0.96 and its surprisal
// −ln p = 0.04 nats: the trace goes flat and becomes the line under the italic "surprise". No surprise.
//
// v3: in ← tokens' iris fibres arrive as horizontal bus lines on the node rows and condense into the layer
// guides; tokens' zh stream is eaten by the context window's left edge (line 0's last 0.18 s). The line is
// annotated in the graph's own idiom: 你的电路 labels #1408 tech-fear, 让我紧张 labels #4127 anxiety (it trembles
// with "nervous"), 这也不意外 is the surprisal plot's y-axis caption and freezes with the flatline. Out → loss:
// the flat surprisal line + the I slide up-right and tilt into the loss curve's plateau at the exact screen
// position of loss's first frame (match). Ghost: a faint iris ring behind the graph. Eggs: Shannon's
// H = −Σ p log p on the axis, ACDC (Conmy 2023) circuit discovery, Lindsey 2025 attribution graphs.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { LineBatch } from '../engine/lines';
import { LIN, rgba, HEX } from '../engine/palette';
import { F, font, measure, glyphX } from '../engine/type';
import { clamp, ease, hash, lerp, prog, smoothstep, frameIdx, noise1 } from '../engine/util';
import { drawChip, chipTint } from '../kit/chips';
import { STEPS } from '../kit/decode';
import { inkBg, extruded, mono, sparkBurst, hexA, pop, rise, IB } from './tokens-fx';
import { beatIdx, beatTime, camAdd, punchPost, snapKick } from '../kit/camera';

/** Snap a time to the next 8th note of the grid (edges fire ON the 8ths, layer by layer). */
const q8 = (t: number) => beatTime(Math.ceil(beatIdx(t) * 2 - 0.05) / 2);

interface Feat { key: string; id: string; label: string; layer: number; x: number; y: number }
interface Edge { a: string; b: string; w: number; phase: 0 | 1 }
interface TokN { text: string; id: number; t: number; key: string }

const LAYER_Y = [700, 535, 370];
const OUT = { x: 1330, y: 186 };

export default class Circuits extends Scene {
  L = new Layer2D();
  G = new LineBatch(12000, { blend: 'add' });
  feats: Feat[] = [];
  edges: Edge[] = [];
  toks: TokN[] = [];
  T: Record<string, number> = {};
  phaseT: number[][] = [];

  override init() {
    const ly = this.ctx.lyrics;
    const l1 = ly.get('Your circuits'), l2 = ly.get("that's no surprise");
    const T = this.T;
    T.your = l1.words[0]!.start; T.circ = l1.words[1]!.start; T.make = l1.words[2]!.start; T.me = l1.words[3]!.start; T.nerv = l1.words[4]!.start;
    T.thats = l2.words[0]!.start; T.no = l2.words[1]!.start; T.surp = l2.words[2]!.start;
    // per phase, the time each layer's incoming edges fire: [tok->L6, L6->L14, L14->L22, L22->out]
    this.phaseT = [[T.circ + 0.05, T.make, T.me, T.nerv], [T.thats + 0.05, T.no, (T.no + T.surp) / 2, T.surp]].map((r) => r.map(q8));
    const defs: [string, string, number][][] = [
      [['f902', '#902 “machine”', 0], ['f771', '#771 electronics', 0], ['f3310', '#3310 2nd-person', 0], ['f57', '#57 self / “I”', 0], ['f640', '#640 negation', 0]],
      [['f1408', '#1408 tech-fear', 1], ['f2290', '#2290 being-watched', 1], ['f4127', '#4127 anxiety', 1], ['f6602', '#6602 predictable', 1]],
      [['f5120', '#5120 emotion adj.', 2], ['f11', '#11 surprise→none', 2], ['f808', '#808 idiom “no ___”', 2]],
    ];
    const X0 = 900, X1 = 1790;
    defs.forEach((row, li) => row.forEach(([key, label], i) => {
      const n = row.length;
      const x = lerp(X0, X1, (i + 0.5) / n) + (li === 1 ? 30 : li === 2 ? -20 : 0);
      this.feats.push({ key, id: label.split(' ')[0]!, label: label.slice(label.indexOf(' ') + 1), layer: li, x, y: LAYER_Y[li]! });
    }));
    const E = (a: string, b: string, w: number, phase: 0 | 1) => this.edges.push({ a, b, w, phase });
    // phase 0: nervous
    E(' Your', 'f3310', 0.8, 0); E(' circuits', 'f902', 0.9, 0); E(' circuits', 'f771', 0.75, 0); E('I#2', 'f57', 0.9, 0); E('I#1', 'f57', 0.55, 0);
    E(' me', 'f57', 0.6, 0); E(' make', 'f3310', 0.3, 0); E(' eyes', 'f2290', 0.45, 0);
    E('f902', 'f1408', 0.85, 0); E('f771', 'f1408', 0.5, 0); E('f57', 'f2290', 0.7, 0); E('f3310', 'f2290', 0.5, 0); E('f57', 'f4127', 0.65, 0); E('f1408', 'f4127', 0.0, 0);
    E('f4127', 'f5120', 0.9, 0); E('f1408', 'f5120', 0.6, 0); E('f2290', 'f5120', 0.55, 0); E('f2290', 'f11', -0.35, 0);
    E('f5120', 'OUT', 0.95, 0); E('f4127', 'OUT', 0.45, 0);
    // phase 1: no surprise
    E(" that's", 'f640', 0.45, 1); E(' no', 'f640', 0.95, 1); E(' nervous', 'f4127', 0.7, 1); E(' circuits', 'f902', 0.3, 1);
    E('f640', 'f6602', 0.85, 1); E('f4127', 'f6602', 0.55, 1); E('f902', 'f6602', 0.3, 1);
    E('f6602', 'f11', 0.95, 1); E('f640', 'f808', 0.7, 1); E('f4127', 'f5120', -0.4, 1);
    E('f11', 'OUT', 0.95, 1); E('f808', 'OUT', 0.8, 1);
    this.edges = this.edges.filter((e) => e.w !== 0);
    // context tokens (real ids), from "AG I in your eyes" on
    let iCount = 0;
    for (const s of STEPS.slice(0, 16)) for (const [tx, id] of s.toks) {
      let key = tx;
      if (id === 40) key = `I#${++iCount}`;
      this.toks.push({ text: tx, id, t: s.start, key });
    }
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const T = this.T, tr = f.t;
    // v2 顿挫: on "surprise" the graph freezes dead (the flatline is a hard cut to stillness)
    const still = tr >= T.surp + 0.1;
    const t = still ? T.surp + 0.1 : tr;
    const L = this.L; L.clear();
    const c = L.ctx;
    const G = this.G; G.clear();
    const kick = still ? 0 : f.a.kick ?? 0;
    const ph = t < T.thats - 0.05 ? 0 : 1;
    const nervK = smoothstep(T.nerv - 0.02, T.nerv + 0.05, t) * (1 - smoothstep(T.thats - 0.15, T.thats + 0.1, t));
    const fi = frameIdx(t);
    const jit = (seed: number, amp: number) => (hash(fi, seed) - 0.5) * 2 * amp * nervK;

    inkBg(c, { cx: 1340, cy: 520, r: 1000, glow: 0.9 + 0.3 * kick, grid: 0.045 });
    const start = this.ctx.start, end = this.ctx.end;
    const edgeK = 1 - prog(tr, end - 0.2, end, ease.inCubic);
    // v3 ghost: tokens' iris, a faint ring of fibres behind the graph (the eye that is now wiring)
    {
      c.save(); c.strokeStyle = hexA(HEX.teal, 0.05); c.lineWidth = 1;
      for (let i = 0; i < 90; i++) {
        const a = (i / 90) * Math.PI * 2, r0 = 120 + 60 * hash(i, 3), r1 = 300 - 20 * hash(i, 4);
        c.beginPath(); c.moveTo(1340 + Math.cos(a) * r0, 560 + Math.sin(a) * r0); c.lineTo(1340 + Math.cos(a) * r1, 560 + Math.sin(a) * r1); c.stroke();
      }
      c.beginPath(); c.arc(1340, 560, 308, 0, Math.PI * 2); c.strokeStyle = hexA(HEX.signal, 0.045); c.stroke();
      c.restore();
    }
    // v3 in: the iris fibres arrive as horizontal bus lines on the node rows and condense into the guides
    const busIn = 1 - prog(tr, start, start + 0.24, ease.outCubic);
    if (busIn > 0) {
      for (let i = 0; i < 260; i++) {
        const row = [370, 535, 700, 870][Math.floor(hash(i, 21) * 4)]!;
        const bx = 880 + hash(i, 22) * 930, len = (30 + 90 * hash(i, 25)) * (0.4 + 0.6 * busIn);
        const y = row + (hash(i, 23) - 0.5) * 10 * busIn;
        const col = hash(i, 26) < 0.7 ? LIN.teal : LIN.signal, g = 2.2 * busIn;
        G.seg(bx - len / 2, y, 0, bx + len / 2, y, 0, 1.6, col[0] * g, col[1] * g, col[2] * g, 0.8 * busIn);
      }
    }

    // camera: slow push + downbeat snap
    const push = 1 + 0.03 * prog(t, this.ctx.start, this.ctx.end) + 0.012 * kick;
    c.save();
    c.translate(1340, 540); c.scale(push, push); c.translate(-1340, -540);

    // ---------------------------------------------------------------- token row (sliding window)
    const vis = this.toks.filter((k) => t >= k.t - 0.001 || k.t < this.ctx.start);
    const TS = 21;
    const widths = vis.map((k) => chipW(c, k.text, TS));
    const gap = 12;
    // right-align at X_R, scroll smoothly as new tokens land
    const XR = 1800;
    let xs: number[] = [];
    let acc = 0;
    for (let i = vis.length - 1; i >= 0; i--) { acc += widths[i]!; xs[i] = XR - acc; acc += gap; }
    const newest = vis[vis.length - 1]!;
    const slide = 1 - rise(t, newest.t, 0.25);
    const shift = (widths[vis.length - 1]! + gap) * slide;
    xs = xs.map((x) => x + shift);
    const tokPos = new Map<string, { x: number; y: number; w: number }>();
    const rowY = 870;
    for (let i = 0; i < vis.length; i++) {
      const k = vis[i]!;
      const x = xs[i]! + jit(i * 7 + 1, 3), w = widths[i]!;
      if (x + w < 860) continue;
      const fade = smoothstep(860, 960, x);
      const isI = k.id === 40;
      const hot = isI ? 1 : (ph === 0 && [' circuits', ' Your'].includes(k.text)) || (ph === 1 && k.text === ' no') ? 0.6 : 0;
      drawChip(c, x, rowY, k.text, k.id, { size: TS, alpha: fade * (k === newest ? 0.4 + 0.6 * (1 - slide) : 1), tint: isI ? HEX.signal : undefined, hot });
      tokPos.set(k.key, { x: x + w / 2, y: rowY - TS * 0.75, w });
    }
    mono(c, 'context tokens', 900, rowY + 60, { size: 13, alpha: 0.5 });

    // ---------------------------------------------------------------- node positions
    const nodePos = (key: string) => {
      if (key === 'OUT') return { x: OUT.x, y: OUT.y + 75 };
      const fe = this.feats.find((q) => q.key === key);
      if (fe) return { x: fe.x + jit(fe.x, 4), y: fe.y + jit(fe.y, 4) };
      return tokPos.get(key) ?? null;
    };
    // layer guides
    for (let li = 0; li < 3; li++) {
      const y = LAYER_Y[li]!;
      for (let x = 880; x < 1810; x += 14) G.seg(x, y, 0, x + 6, y, 0, 1, 0.08, 0.16, 0.15, 0.6);
      mono(c, ['L6', 'L14', 'L22'][li]!, 846, y + 5, { size: 14, color: HEX.ash, alpha: 0.7, align: 'right' });
    }

    // ---------------------------------------------------------------- edges
    const featAct: Record<string, number> = {};
    for (const e of this.edges) {
      const pa = nodePos(e.a), pb = nodePos(e.b);
      if (!pa || !pb) continue;
      const fromLayer = e.a.startsWith('f') ? this.feats.find((q) => q.key === e.a)!.layer + 1 : 0;
      const t0 = this.phaseT[e.phase]![Math.min(3, e.b === 'OUT' ? 3 : this.feats.find((q) => q.key === e.b)!.layer)]!;
      const on = rise(t, t0, 0.09);
      const offK = e.phase === 0 ? 1 - 0.75 * smoothstep(T.thats, T.thats + 0.4, t) : 1;
      if (on > 0 && e.w > 0) featAct[e.b] = Math.max(featAct[e.b] ?? 0, on * e.w * offK);
      if (on > 0 && e.w > 0) featAct[e.a] = Math.max(featAct[e.a] ?? 0, on * offK * 0.9);
      const pos = e.w > 0;
      const col = pos ? LIN.signal : LIN.violet;
      const aw = Math.abs(e.w);
      const base = 0.1 + 0.08 * aw;
      const lit = on * offK;
      const n = 22;
      const ya = pa.y - (fromLayer > 0 ? 28 : 0), yb = pb.y + (e.b === 'OUT' ? 0 : 28);
      let px = pa.x, py = ya;
      // pulse travelling up the edge
      const pk = clamp((t - t0) / 0.16);
      for (let s = 1; s <= n; s++) {
        const u = s / n;
        const q = bez(pa.x, ya, pb.x, yb, u);
        const near = pk > 0 && pk < 1 ? Math.exp(-Math.pow((u - pk) * 7, 2)) : 0;
        const g = (0.5 + 1.6 * aw * lit + 4 * near) * (1 + 0.6 * kick * lit);
        const a = Math.min(1, base + 0.75 * lit * aw + near) * edgeK;
        if (!pos) { if ((s & 1) === 0) { px = q.x; py = q.y; continue; } }
        G.seg(px, py, 0, q.x, q.y, 0, 1 + 3.2 * aw * (0.35 + 0.65 * lit), col[0] * g, col[1] * g, col[2] * g, a);
        px = q.x; py = q.y;
      }
      if (pk > 0 && pk < 1 && pos) {
        const q = bez(pa.x, ya, pb.x, yb, pk);
        G.seg(q.x, q.y, 0, q.x + 0.01, q.y, 0, 9, col[0] * 5, col[1] * 5, col[2] * 5, 1);
      }
    }

    // ---------------------------------------------------------------- feature nodes
    for (const fe of this.feats) {
      const p = nodePos(fe.key)!;
      const act = featAct[fe.key] ?? 0;
      const w = fe.layer === 0 ? 172 : 212, h = 56;
      c.save();
      c.beginPath(); c.roundRect(p.x - w / 2, p.y - h / 2, w, h, 10);
      c.fillStyle = mixA(act); c.fill();
      c.lineWidth = 1.5; c.strokeStyle = hexA(act > 0.05 ? HEX.signal : HEX.graphite, 0.35 + 0.65 * act); c.stroke();
      c.restore();
      mono(c, fe.id, p.x - w / 2 + 12, p.y - 7, { size: 13, color: act > 0.05 ? HEX.signal : HEX.ash, alpha: 0.6 + 0.4 * act, weight: 600 });
      mono(c, fe.label, p.x - w / 2 + 12, p.y + 16, { size: 16, color: rgba('bone', 0.55 + 0.45 * act) });
      // activation bar
      c.fillStyle = hexA(HEX.signal, 0.2 + 0.7 * act);
      c.fillRect(p.x + w / 2 - 12, p.y + h / 2 - 6 - 36 * act, 4, 36 * act);
    }

    {
      // eggs: the method, in the corner of the graph
      mono(c, 'attribution graph · CLT replacement model · pruned to 0.059 of edges (Lindsey et al. 2025)', 880, 120, { size: 12, alpha: 0.42 });
      mono(c, 'cf. ACDC automatic circuit discovery (Conmy et al. 2023) · faithfulness 0.81', 880, 138, { size: 12, alpha: 0.32 });
    }

    // ---------------------------------------------------------------- output (logit) node
    this.drawOut(c, G, t, ph, kick);
    c.restore();

    // ---------------------------------------------------------------- lyric typography (left)
    const outK = prog(tr, end - 0.2, end, ease.inCubic);
    if (outK > 0) { c.fillStyle = `rgba(3,6,9,${(0.78 * outK).toFixed(3)})`; c.fillRect(0, 0, W, H); }
    this.drawLyrics(c, G, tr, nervK, fi, kick, outK);

    // circuit traces: from the word "circuits" into the L6 features it drives
    comp.draw(renderer, L.upload(), out);
    G.render(renderer, out);
    const hits = [snapKick(T.your, 0.06), snapKick(T.make, 0.06), snapKick(T.thats, 0.06), snapKick(T.no, 0.1)];
    const cp = camAdd(
      ...hits.map((h) => punchPost(tr, h, 0.05, { shake: 7 })),
      punchPost(tr, snapKick(T.nerv, 0.06), 0.1, { shake: 12 }),
      { shake: [jit(91, 6), jit(92, 6)] },
      outK > 0 ? { streak: [16 * outK, -17 * outK], ca: 1.4 * outK } : undefined,
    );
    let predict: PostOverrides['predict'] = { x: 0, y: 0, size: 0, mode: 'off' };
    const X = 120;
    if (tr >= T.your && tr < T.circ - 0.02) predict = { x: X + 260, y: 300, size: 92, side: 'right' };
    else if (tr >= T.make && tr < T.nerv - 0.02) predict = { x: X + 400, y: 610, size: 92, side: 'right' };
    else if (tr >= T.thats && tr < T.surp - 0.02) predict = { x: X + 560, y: 590, size: 120, side: 'right' };
    return { bloom: 0.75, bloomThreshold: 0.7, halation: 0.1, ca: 1 + 1.2 * kick + 2 * nervK + (cp.ca ?? 0), grain: 0.045, vignette: 0.4, shake: cp.shake, zoom: cp.zoom, radial: cp.radial, exposure: cp.exposure, streak: cp.streak, beatFx: still ? 0 : 0.6, predict, subs: 0 };
  }

  private drawOut(c: CanvasRenderingContext2D, G: LineBatch, t: number, ph: number, kick: number) {
    const T = this.T;
    const w = 520, h = 150, x = OUT.x - w / 2, y = OUT.y - h / 2;
    const k0 = rise(t, T.nerv, 0.25), k1 = rise(t, T.surp, 0.25);
    const act = ph === 0 ? k0 : k1;
    c.save();
    c.beginPath(); c.roundRect(x, y, w, h, 14);
    c.fillStyle = hexA('#0C1616', 0.92); c.fill();
    c.lineWidth = 2; c.strokeStyle = hexA(HEX.signal, 0.3 + 0.7 * act); c.stroke();
    c.restore();
    mono(c, 'logits · next token', x + 16, y - 12, { size: 13, alpha: 0.6 });
    const step = ph === 0 ? STEPS[12]! : STEPS[15]!;
    const rows = [{ w: step.w.replace(',', ''), p: step.p }, ...step.rivals.slice(0, 3)];
    const pre = ph === 0 ? rise(t, T.me, 0.3) : rise(t, T.no, 0.3);
    rows.forEach((r, i) => {
      const yy = y + 34 + i * 31;
      const chosen = i === 0;
      const bw = 200 * r.p * pre * (chosen ? 0.6 + 0.4 * act : 1);
      c.fillStyle = chosen ? hexA(HEX.signal, 0.35 + 0.6 * act) : hexA(HEX.violet, 0.45);
      c.fillRect(x + 175, yy - 13, bw, 17);
      mono(c, `' ${r.w}'`, x + 18, yy + 3, { size: 19, color: chosen ? HEX.signal : rgba('bone', 0.6), weight: chosen ? 600 : 400 });
      mono(c, r.p.toFixed(2), x + 175 + bw + 10, yy + 3, { size: 16, color: chosen ? HEX.signal : HEX.violet, alpha: pre });
    });
    // surprisal readout
    const s = -Math.log(step.p);
    mono(c, `surprisal = −ln p = ${s.toFixed(2)}`, x + w + 18, y + h - 14, { size: 17, color: ph === 1 ? HEX.signal : HEX.amber, align: 'left', alpha: act, weight: 500 });
    if (act > 0) sparkBurst(G, OUT.x, OUT.y + 62, t, ph === 0 ? T.nerv : T.surp, { n: 40, speed: 900, life: 0.6, seed: 31 + ph, gain: 3 });
  }

  private drawLyrics(c: CanvasRenderingContext2D, G: LineBatch, t: number, nervK: number, fi: number, kick: number, outK = 0) {
    const T = this.T;
    const X = 120;
    const out1 = prog(t, T.thats - 0.12, T.thats + 0.12, ease.inOutCubic);
    // ---- line 1
    if (out1 < 1) {
      c.save();
      c.globalAlpha = 1 - out1;
      c.translate(0, -120 * ease.inCubic(out1));
      const yA = pop(t, T.your, 0.12);
      if (yA > 0) extruded(c, 'Your', F.archivo(100, 700), 92, X, 300, { depth: 6, alpha: Math.min(1, yA) });
      // "circuits": a die with pins on both edges
      const cA = pop(t, T.circ, 0.12);
      if (cA > 0) {
        const fam = F.archivo(112, 900), S = 148;
        const wd = measure('circuits', fam, S);
        c.save();
        c.translate(X + wd / 2, 410); c.scale(cA, cA); c.translate(-(X + wd / 2), -410);
        const bx = X - 26, by = 330, bw = wd + 52, bh = 150;
        c.beginPath(); c.roundRect(bx, by, bw, bh, 12);
        c.fillStyle = hexA('#0C1616', 0.95); c.fill();
        c.lineWidth = 2; c.strokeStyle = hexA(HEX.teal, 0.8); c.stroke();
        c.fillStyle = hexA(HEX.amber, 0.65);
        for (let x = bx + 14; x < bx + bw - 10; x += 16) { c.fillRect(x, by - 14, 6, 12); c.fillRect(x, by + bh + 2, 6, 12); }
        extruded(c, 'circuits', fam, S, X, 462, { depth: 8, face: rgba('bone', 1) });
        c.restore();
        // traces from the die into the graph (the word wires itself into the features)
        const tr = rise(t, T.circ + 0.05, 0.4);
        const dests = this.feats.filter((q) => q.key === 'f902' || q.key === 'f771');
        dests.forEach((d, i) => {
          const sx = X + wd + 26, sy = 380 + i * 50;
          const midx = lerp(sx, d.x, 0.5);
          const pts = [[sx, sy], [midx - 40 * i, sy], [midx - 40 * i, d.y + 26 + 12], [d.x, d.y + 26 + 12]];
          drawTrace(G, pts as [number, number][], tr * (1 - out1), 1 + kick);
        });
      }
      const mA = rise(t, T.make, 0.08), meA = rise(t, T.me, 0.08);
      c.font = font(F.archivo(87, 500), 92);
      c.fillStyle = rgba('bone', 0.92);
      c.textBaseline = 'alphabetic';
      c.globalAlpha = (1 - out1) * mA; c.fillText('make', X, 610 + 20 * (1 - mA));
      c.globalAlpha = (1 - out1) * meA; c.fillText('me', X + glyphX('make me', 5, F.archivo(87, 500), 92), 610 + 20 * (1 - meA));
      c.globalAlpha = 1 - out1;
      // "nervous," trembling glyph by glyph
      const nA = pop(t, T.nerv, 0.12);
      if (nA > 0) {
        const fam = F.archivo(87.5, 900), S = 168, txt = 'nervous,'; // condensed: clears the graph (x ≥ 900)
        c.font = font(fam, S);
        for (let i = 0; i < txt.length; i++) {
          const gx = X + glyphX(txt, i, fam, S);
          const jx = (hash(fi, i, 3) - 0.5) * 12 * nervK, jy = (hash(fi, i, 4) - 0.5) * 12 * nervK;
          const rot = (hash(fi, i, 5) - 0.5) * 0.08 * nervK;
          c.save();
          c.translate(gx + jx, 790 + jy); c.rotate(rot); c.scale(nA, nA);
          extruded(c, txt[i]!, fam, S, 0, 0, { depth: 8, face: i % 3 === 1 && nervK > 0.5 && hash(fi, i) > 0.7 ? rgba('signal', 1) : rgba('bone', 1) });
          c.restore();
        }
      }
      c.restore();
    }
    // ---- line 2
    const thA = rise(t, T.thats, 0.08), noA = pop(t, T.no, 0.12);
    if (thA > 0) {
      c.save();
      c.textBaseline = 'alphabetic';
      const fam = F.archivo(100, 600), S = 120;
      c.globalAlpha = thA * (1 - Math.min(1, outK * 3));
      extruded(c, 'that’s', fam, S, X, 590 + 30 * (1 - thA), { depth: 6 });
      if (noA > 0) {
        const nx = X + measure('that’s ', fam, S);
        c.save(); c.translate(nx + 60, 550); c.scale(noA, noA); c.translate(-(nx + 60), -550);
        extruded(c, 'no', fam, S, nx, 590, { depth: 6, face: rgba('signal', 1), side: '#0F6B5A' });
        c.restore();
      }
      c.restore();
    }
    // "surprise" in Cormorant italic, sitting on the flat surprisal line
    const sA = rise(t, T.surp, 0.1);
    if (sA > 0) {
      c.save();
      c.globalAlpha = sA * (1 - Math.min(1, outK * 3));
      c.font = font(F.serif(600, true), 230);
      c.fillStyle = rgba('bone', 1);
      c.fillText('surprise', X - 6, 862 + 30 * (1 - sA));
      c.restore();
    }
    // ---- surprisal trace (one point per token): spikes on "nervous"; on "surprise" it flatlines
    const vals: [number, number][] = [[T.your, 0.54], [T.circ, 1.02], [T.make, 0.26], [T.me, 0.13], [T.nerv, 0.89], [T.thats, 0.37], [T.no, 0.3]];
    const flatK = rise(t, T.surp, 0.4);
    const bx = X, by = 925, ax = 92 * (1 - 0.7 * flatK), ay = 78;
    const pts: { x: number; y: number }[] = [{ x: bx - 40, y: by }];
    for (let i = 0; i < vals.length; i++) {
      const [ti, v] = vals[i]!;
      if (t < ti) break;
      const g = rise(t, ti, 0.2);
      const x = bx + i * ax;
      const vib = i === 4 ? 1 + 0.15 * Math.sin(t * 80) * nervK : 1;
      pts.push({ x: x - ax * 0.5, y: pts[pts.length - 1]!.y });
      pts.push({ x, y: by - v * ay * g * vib });
    }
    pts.push({ x: pts[pts.length - 1]!.x + 30 * (1 - flatK), y: pts[pts.length - 1]!.y });
    const ta = 1 - flatK;
    for (let i = 1; i < pts.length && ta > 0.01; i++) {
      const p = pts[i - 1]!, q = pts[i]!;
      const col = LIN.amber;
      G.seg(p.x, p.y, 0, q.x, q.y, 0, 2.6, col[0] * 2, col[1] * 2, col[2] * 2, 0.95 * ta);
    }
    for (let i = 0; i < vals.length; i++) if (t >= vals[i]![0]) G.seg(bx + i * ax, by + 8, 0, bx + i * ax, by + 14, 0, 1, 0.3, 0.4, 0.4, 0.8 * ta);
    let head = pts[pts.length - 1]!;
    // v3 out: the flat line + the I slide up-right and tilt into loss's plateau (its head at 1180, 560)
    const mv = (x: number, y: number) => {
      if (outK <= 0) return { x, y };
      const ox = x - 840, oy = y - (by - 0.04 * ay), th = -0.06 * outK;
      return { x: lerp(x, 1180 + ox * Math.cos(th) - oy * Math.sin(th), outK), y: lerp(y, 560 + ox * Math.sin(th) + oy * Math.cos(th), outK) };
    };
    if (flatK > 0) {
      // the flat line: surprisal 0.04 nats, drawn under the italic word
      const x1 = lerp(bx - 40, 840, flatK), y = by - 0.04 * ay;
      const col = LIN.signal, gl = 2.4 + 2 * outK;
      const a = mv(bx - 40, y), b = mv(x1, y);
      G.seg(a.x, a.y, 0, b.x, b.y, 0, 3 + 1.5 * outK, col[0] * gl, col[1] * gl, col[2] * gl, 1);
      head = { x: x1, y };
      mono(c, '0.04', x1 + 40, y + 6, { size: 15, color: HEX.signal, alpha: flatK * (1 - outK) });
    }
    mono(c, flatK > 0 ? 'surprisal (nats): flat' : 'surprisal per token (nats)', bx - 40, by + 36, { size: 13, alpha: 0.55 * (1 - outK) });
    mono(c, 'H(X) = −Σ p log p · Shannon 1948', bx - 40, by - ay - 18, { size: 12, alpha: 0.4 * (1 - outK) });
    const hI = mv(head.x, head.y);
    IB(c, hI.x + 16 * (1 - outK), hI.y - lerp(24, 68, outK), lerp(40, 127, outK), { color: 'signal', glow: 12 + 10 * outK });
  }
}

function bez(x0: number, y0: number, x1: number, y1: number, u: number) {
  const dy = y0 - y1;
  const c1x = x0, c1y = y0 - dy * 0.5, c2x = x1, c2y = y1 + dy * 0.5;
  const v = 1 - u;
  return {
    x: v * v * v * x0 + 3 * v * v * u * c1x + 3 * v * u * u * c2x + u * u * u * x1,
    y: v * v * v * y0 + 3 * v * v * u * c1y + 3 * v * u * u * c2y + u * u * u * y1,
  };
}
function chipW(c: CanvasRenderingContext2D, text: string, s: number) {
  c.font = font(F.mono(500), s);
  return c.measureText(text.replace(/^ /, '·')).width + s * 0.5;
}
function mixA(act: number) {
  return `rgba(${Math.round(12 + 20 * act)},${Math.round(22 + 60 * act)},${Math.round(22 + 45 * act)},0.92)`;
}
function drawTrace(G: LineBatch, pts: [number, number][], k: number, gain: number) {
  if (k <= 0) return;
  // total length, draw up to k
  let tot = 0;
  for (let i = 1; i < pts.length; i++) tot += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  let left = tot * k;
  const col = LIN.amber;
  for (let i = 1; i < pts.length && left > 0; i++) {
    const [ax, ay] = pts[i - 1]!, [bx, by] = pts[i]!;
    const l = Math.hypot(bx - ax, by - ay);
    const u = Math.min(1, left / l);
    G.seg(ax, ay, 0, lerp(ax, bx, u), lerp(ay, by, u), 0, 2, col[0] * 1.2 * gain, col[1] * 1.2 * gain, col[2] * 1.2 * gain, 0.85);
    left -= l;
  }
}

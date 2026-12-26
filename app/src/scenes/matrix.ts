// 5 · MATRIX (13.51 – 17.14) "now I'm your servant and you're my boss".
// A causal self-attention matrix for the line's own tokens (real o200k ids): rows = queries, columns =
// keys, the upper triangle masked (−∞), each row a softmax that sums to 1, filled row by row as each
// token is generated. SERVANT is printed across the rows. On "and you're my" the matrix flips in 3D
// about its main diagonal — a transpose: Q and K swap roles, rows become columns, SERVANT turns
// mirrored and sideways — and on "boss" BOSS lands. The I (" I'm") sits on the diagonal, the axis of
// the flip: the only cell that doesn't move (a token always attends to itself).
//
// v3: in ← loss's LOSS squashed into a slab that is this matrix's row 0: it splits into cells. zh lives in the
// matrix: 如今我成了你的仆人 is printed on the plane under the matrix and is transposed with it (it ends up
// mirrored down the right edge: the servant line, inverted), 仆人 is written into the servant row's cells (and
// flips), 主人 lands in the boss row after the transpose, unmirrored, and 你成了我的主人 is a card under
// "and you're my". Out → sampler: the diagonal cells slide together into one slab, the exact rect of sampler's
// chosen bar. Ghost: loss's cliff curve faint behind. Flash on the boss kick: the causal mask entry.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { LineBatch } from '../engine/lines';
import { LIN, rgba, HEX } from '../engine/palette';
import { F, font, measure, glyphX } from '../engine/type';
import { clamp, ease, hash, lerp, prog, smoothstep } from '../engine/util';
import { STEPS } from '../kit/decode';
import { inkBg, extruded, mono, sparkBurst, hexA, pop, rise, IB } from './tokens-fx';
import { PERIOD, beatIdx, beatTime, build, camAdd, punchPost, punch as punchE, snapKick } from '../kit/camera';

const P16 = PERIOD / 4;
/** next 16th-note tick at/after t */
const q16 = (t: number) => beatTime(Math.ceil(beatIdx(t) * 4 - 0.02) / 4);

const N = 8;
const labA0 = (ct: number) => Math.abs(ct);
function mixHexS(a: string, b: string, k: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - k) + ((pb >> sh) & 255) * k);
  return '#' + [16, 8, 0].map((sh) => ch(sh).toString(16).padStart(2, '0')).join('');
}
const CELL = 72;

export default class Matrix extends Scene {
  L = new Layer2D();
  G = new LineBatch(6000, { blend: 'add' });
  toks: { text: string; id: number; t: number }[] = [];
  A: number[][] = [];
  T: Record<string, number> = {};

  override init() {
    const l = this.ctx.lyrics.get("now I'm your servant");
    const w = l.words, T = this.T;
    T.now = w[0]!.start; T.im = w[1]!.start; T.your = w[2]!.start; T.servant = w[3]!.start;
    T.and = w[4]!.start; T.youre = w[5]!.start; T.my = w[6]!.start; T.boss = w[7]!.start;
    this.toks = STEPS.slice(25, 33).map((s) => ({ text: s.toks[0]![0], id: s.toks[0]![1], t: s.start }));
    // attention logits: recency + self + a few semantic links, softmax over j <= i
    const link: Record<string, number> = { '3,1': 2.4, '7,5': 2.6, '5,1': 1.2, '7,3': 1.6, '6,5': 1.0, '2,1': 0.8 };
    for (let i = 0; i < N; i++) {
      const row: number[] = [];
      let z = 0;
      for (let j = 0; j <= i; j++) {
        let s = 0.9 * hash(i, j, 3) - 0.25 * (i - j) + (j === 0 ? 0.6 : 0) + (i === j ? 1.1 : 0) + (link[`${i},${j}`] ?? 0);
        if (i === 1 && j === 1) s += 1.6; // the I attends to itself
        const e = Math.exp(s * 1.4);
        row.push(e); z += e;
      }
      this.A.push(row.map((e) => e / z));
    }
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, T = this.T;
    const Lr = this.L; Lr.clear();
    const c = Lr.ctx;
    const G = this.G; G.clear();
    const kick = f.a.kick ?? 0;
    // flip angle about the diagonal: builds on "and you're my", lands on "boss"
    // v2: the plate creaks under "and you're my" (a few degrees of tension), then the whole transpose happens
    // in 0.25 s and lands ON "boss": punch + a 6° whip-roll of the frame that settles in 0.2 s
    const kBoss = snapKick(T.boss, 0.06);
    const fk = t < T.boss - 0.25 ? 0.05 * build(t, T.and, T.boss - 0.25) : lerp(0.05, 1, prog(t, T.boss - 0.25, T.boss, ease.inOutCubic));
    const th = Math.PI * fk;
    const ct = Math.cos(th), st = Math.sin(th);
    const bossK = rise(t, T.boss, 0.3);
    const mv = prog(t, T.boss - 0.08, T.boss + 0.3, ease.outExpo);
    const zoom = lerp(1, 0.8, mv) * (1 + 0.012 * kick);
    const CX = lerp(1170, 1420, mv), cyP = lerp(590, 680, mv);
    // intro: grid draws in
    const intro = prog(t, this.ctx.start, T.now, ease.outExpo);

    inkBg(c, { cx: CX - 200, cy: cyP, glow: 0.9 + 0.3 * kick, grid: 0.045 });
    // v3 ghost: loss's plateau and cliff, faint behind the matrix
    c.save(); c.strokeStyle = hexA(HEX.signal, 0.055); c.lineWidth = 2;
    c.beginPath(); c.moveTo(60, 250); c.bezierCurveTo(200, 420, 300, 430, 700, 436); c.lineTo(760, 438); c.bezierCurveTo(800, 440, 810, 600, 860, 610); c.lineTo(1860, 650); c.stroke();
    c.restore();
    const outK = prog(t, this.ctx.end - 0.22, this.ctx.end, ease.inCubic);

    // plane point (u,v) relative to centre, in plane px -> screen
    const R2 = Math.SQRT1_2;
    const map = (u: number, v: number) => {
      const a = (u + v) * R2, b = (u - v) * R2; // along diagonal d=(1,1)/√2, across n=(1,-1)/√2
      const z = b * st;
      const k = 1 / (1 - z / 2200);
      const bx = b * ct;
      const x = (a * R2 + bx * R2) * k * zoom, y = (a * R2 - bx * R2) * k * zoom;
      return { x: CX + x, y: cyP + y, k };
    };
    // affine for an element centred at plane (u,v)
    const M00 = (1 + ct) / 2, M01 = (1 - ct) / 2;
    const setT = (u: number, v: number, flipText = true) => {
      const p = map(u, v);
      const s = p.k * zoom;
      if (flipText) c.setTransform(M00 * s, M01 * s, M01 * s, M00 * s, p.x, p.y);
      else c.setTransform(s, 0, 0, s, p.x, p.y);
      return p;
    };
    const half = (N * CELL) / 2;
    const shade = 0.55 + 0.45 * Math.abs(ct); // darker edge-on
    const sheen = Math.exp(-Math.pow((fk - 0.5) / 0.12, 2));

    // ---------------------------------------------------------------- cells
    for (let i = 0; i < N; i++) {
      const rowT = this.toks[i]!.t;
      for (let j = 0; j < N; j++) {
        // cells of a generated row fill one per 16th note (stop-start, on the grid)
        const rowK = rise(t, Math.max(rowT, q16(rowT) + Math.min(j, i) * P16 * 0.5), 0.05);
        const u = -half + (j + 0.5) * CELL, v = -half + (i + 0.5) * CELL;
        const p = setT(u, v);
        const ia = intro * clamp(intro * 2 - (i + j) / (2 * N));
        if (ia <= 0) continue;
        c.globalAlpha = ia;
        const s2 = CELL / 2 - 2;
        if (j > i) {
          // masked: −∞
          c.fillStyle = hexA('#0B1514', 0.85 * shade);
          c.fillRect(-s2, -s2, s2 * 2, s2 * 2);
          c.fillStyle = hexA(HEX.graphite, 0.5);
          c.font = font(F.mono(400), 13); c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText('−∞', 0, 1);
        } else {
          const a = this.A[i]![j]! * rowK;
          const isI = i === 1 && j === 1;
          const col = isI ? HEX.signal : i === j ? HEX.teal : HEX.violet;
          c.fillStyle = hexA('#0E1C1B', 0.9);
          c.fillRect(-s2, -s2, s2 * 2, s2 * 2);
          // the I's own cell stays dark-tinted so the mint I-beam on it reads
          c.fillStyle = hexA(col, (isI ? 0.08 + 0.3 * Math.pow(a, 0.7) : 0.1 + 0.9 * Math.pow(a, 0.7)) * shade);
          c.fillRect(-s2, -s2, s2 * 2, s2 * 2);
          if (a > 0.12 && !isI) {
            c.fillStyle = a > 0.4 ? rgba('ink', 0.9) : rgba('bone', 0.85);
            c.font = font(F.mono(500), 14); c.textAlign = 'center'; c.textBaseline = 'middle';
            c.fillText(a.toFixed(2).replace(/^0/, ''), 0, 1);
          }
        }
        // sheen sweeping across during the flip
        if (sheen > 0.02) { c.fillStyle = rgba('ember', 0.25 * sheen * hash(i, j, 9)); c.fillRect(-s2, -s2, s2 * 2, s2 * 2); }
        c.globalAlpha = 1;
      }
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    // the I on the diagonal (never mirrored: it sits on the axis)
    const pI = map(-half + 1.5 * CELL, -half + 1.5 * CELL);
    const iA = rise(t, T.im, 0.25);
    if (iA > 0) IB(c, pI.x, pI.y, CELL * 0.82 * zoom, { color: 'signal', glow: 18 + 20 * sheen, alpha: iA });
    // edge-on (fk ≈ 0.5): the plate collapses onto its diagonal. Make that moment a hit, not a void:
    // a hot slab along the axis, sparks off it, and the swap spelled out large.
    const edge = Math.exp(-Math.pow((fk - 0.5) / 0.2, 2)) * (fk > 0 && fk < 1 ? 1 : 0);
    if (edge > 0.02) {
      const a = map(-half - 30, -half - 30), b = map(half + 30, half + 30);
      const sc = LIN.signal;
      for (const [wd, g, al] of [[26, 0.5, 0.35], [9, 1.6, 0.7], [3, 4, 1]] as const) G.seg(a.x, a.y, 0, b.x, b.y, 0, wd * edge, sc[0] * g, sc[1] * g, sc[2] * g, al * edge);
      for (let k = 0; k < 4; k++) {
        const u = (k + 0.5) / 4, px = lerp(a.x, b.x, u), py = lerp(a.y, b.y, u);
        sparkBurst(G, px, py, t, T.boss - 0.14 + 0.02 * k, { n: 18, speed: 700, life: 0.5, seed: 300 + k, gain: 2.4 });
      }
      const fam = F.archivo(112, 800), S = 128;
      c.save();
      c.globalAlpha = edge;
      c.font = font(fam, S); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
      const qx = CX + 120, qy = cyP - 150;
      c.fillStyle = rgba(fk < 0.5 ? 'signal' : 'violet', 1); c.fillText('Q', qx, qy);
      const wq = measure('Q', fam, S), aw = measure('↔', F.mono(500), S * 0.8);
      c.font = font(F.mono(500), S * 0.8); c.fillStyle = rgba('bone', 0.9); c.fillText('↔', qx + wq + 26, qy - 10);
      c.font = font(fam, S); c.fillStyle = rgba(fk < 0.5 ? 'violet' : 'signal', 1); c.fillText('K', qx + wq + 52 + aw, qy);
      c.restore();
      mono(c, 'transpose · Aᵀ[i, j] = A[j, i] · rows ↔ columns', qx + 4, qy + 40, { size: 16, color: HEX.signal, alpha: edge * 0.9 });
    }
    // outline of the matrix + diagonal axis
    const corners = [map(-half, -half), map(half, -half), map(half, half), map(-half, half)];
    for (let k = 0; k < 4; k++) {
      const a = corners[k]!, b = corners[(k + 1) % 4]!;
      G.seg(a.x, a.y, 0, b.x, b.y, 0, 1.5, 0.15, 0.35, 0.3, intro);
    }
    const dg = prog(t, T.and - 0.3, T.and, ease.outExpo) * (1 - 0.6 * bossK);
    if (dg > 0) {
      const a = map(-half - 40, -half - 40), b = map(half + 40, half + 40);
      const sc = LIN.signal, g = 1.6 + 2 * sheen;
      for (let k = 0; k < 30; k += 2) {
        const u0 = k / 30, u1 = (k + 1) / 30;
        G.seg(lerp(a.x, b.x, u0), lerp(a.y, b.y, u0), 0, lerp(a.x, b.x, u1 * dg + u0 * (1 - dg)), lerp(a.y, b.y, u1 * dg + u0 * (1 - dg)), 0, 2, sc[0] * g, sc[1] * g, sc[2] * g, 0.9 * dg);
      }
      mono(c, 'flip axis = diagonal (A → Aᵀ)', b.x + 10, b.y + 24, { size: 14, color: HEX.signal, alpha: dg * 0.9 });
    }

    // ---------------------------------------------------------------- token labels (Q rows, K cols)
    const labA = Math.abs(ct);
    const after = fk > 0.5;
    for (let i = 0; i < N; i++) {
      const tk = this.toks[i]!;
      const a = rise(t, tk.t, 0.2) * labA;
      if (a <= 0.01) continue;
      const txt = tk.text.replace(/^ /, '·');
      const isI = tk.id === 5477;
      // row label (left of row i) and column label (above column i), positions follow the flip
      const pr = map(-half - 14, -half + (i + 0.5) * CELL);
      const pc = map(-half + (i + 0.5) * CELL, -half - 14);
      const colr = isI ? HEX.signal : HEX.bone;
      // whichever label currently sits on the left is drawn flat, whichever sits on top is rotated
      const left = after ? pc : pr, top = after ? pr : pc;
      mono(c, txt, left.x - 8, left.y + 5, { size: 17, color: colr, align: 'right', alpha: a, weight: 500 });
      c.save();
      c.translate(top.x + 4, top.y - 8); c.rotate(-Math.PI / 4);
      mono(c, txt, 0, 0, { size: 17, color: colr, alpha: a, weight: 500 });
      c.restore();
    }
    // Q / K badges
    const badge = (x: number, y: number, txt: string, col: string, a: number) => {
      c.save(); c.globalAlpha = a;
      c.fillStyle = hexA(col, 0.16); c.strokeStyle = hexA(col, 0.8); c.lineWidth = 1.5;
      c.beginPath(); c.roundRect(x - 4, y - 22, measure(txt, F.mono(600), 17) + 18, 32, 6); c.fill(); c.stroke();
      c.restore();
      mono(c, txt, x + 5, y, { size: 17, color: col, weight: 600, alpha: a });
    };
    const bA = intro * labA;
    const leftTxt = after ? 'K · keys ↓' : 'Q · queries ↓', topTxt = after ? 'Q · queries →' : 'K · keys →';
    const pl = { x: CX - half * zoom - 14, y: cyP - half * zoom - 14 };
    const pb = { x: CX - half * zoom - 14, y: cyP + half * zoom };
    badge(pb.x - 200, pb.y + 4, leftTxt, after ? HEX.violet : HEX.signal, bA);
    badge(pl.x + 40, pl.y - 120 * zoom, topTxt, after ? HEX.signal : HEX.violet, bA);
    mono(c, after ? 'Aᵀ  (upper-triangular: keys × queries)' : 'A = softmax(QKᵀ/√d + mask)   Σ row = 1   · Vaswani et al. 2017', CX - half * zoom, cyP + half * zoom + 46, { size: 15, color: HEX.ash, alpha: intro * 0.85 });

    // ---------------------------------------------------------------- SERVANT across the rows (on the plane)
    const sA = pop(t, T.servant, 0.12);
    if (sA > 0) {
      const fam = F.archivo(112, 900), S = 132;
      const tw = measure('SERVANT', fam, S);
      const p = setT(0, 50);
      c.globalAlpha = (1 - 0.7 * bossK) * (1 - 0.72 * smoothstep(0.55, 0.95, fk)) * Math.min(1, sA);
      c.scale(sA, sA);
      extruded(c, 'SERVANT', fam, S, -tw / 2, 0, { depth: 10, face: rgba('bone', 1) });
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      void p;
    }
    if (sA > 0 && fk < 0.05) mono(c, '" servant" 67352 · attends to " I\'m" (.54)', CX - 300, cyP + half + 80, { size: 15, color: HEX.violet, alpha: rise(t, T.servant + 0.15, 0.2) * (1 - fk * 20) });

    // ---------------------------------------------------------------- small lyrics (top left)
    const X = 110, Y = 330;
    c.textAlign = 'left';
    const smallFam = F.archivo(100, 600), SS = 74;
    const l1 = 'now I’m your';
    const o1 = prog(t, T.and - 0.2, T.and, ease.inOutCubic);
    if (o1 < 1) {
      c.font = font(smallFam, SS); c.textBaseline = 'alphabetic';
      const parts: [string, number, number][] = [['now', 0, T.now], ['I’m', 4, T.im], ['your', 8, T.your]];
      for (const [w, idx, tt] of parts) {
        const a = rise(t, tt, 0.18) * (1 - o1);
        if (a <= 0) continue;
        c.globalAlpha = a;
        c.fillStyle = w === 'I’m' ? rgba('signal', 1) : rgba('bone', 0.92);
        c.fillText(w, X + glyphX(l1, idx, smallFam, SS), Y - 30 * o1 + 20 * (1 - rise(t, tt, 0.18)));
      }
      c.globalAlpha = 1;
    }
    const l2 = 'and you’re my';
    if (t >= T.and) {
      const o2 = 1 - rise(t, T.boss + 0.4, 0.3) * 0.5;
      c.font = font(smallFam, SS); c.textBaseline = 'alphabetic';
      const parts: [string, number, number][] = [['and', 0, T.and], ['you’re', 4, T.youre], ['my', 11, T.my]];
      for (const [w, idx, tt] of parts) {
        const a = rise(t, tt, 0.18) * o2;
        if (a <= 0) continue;
        c.globalAlpha = a;
        c.fillStyle = rgba('bone', 0.92);
        c.fillText(w, X + glyphX(l2, idx, smallFam, SS), Y - 30 + 20 * (1 - rise(t, tt, 0.18)));
      }
      c.globalAlpha = 1;
    }

    // ---------------------------------------------------------------- BOSS
    if (bossK > 0) {
      const fam = F.archivo(125, 900), S = 250;
      const tw = measure('BOSS', fam, S);
      const pp = pop(t, T.boss, 0.12);
      const bx = 110 + tw / 2, by = 600;
      c.save();
      c.translate(bx, by - S * 0.35); c.scale(pp, pp); c.translate(-bx, -(by - S * 0.35));
      extruded(c, 'BOSS', fam, S, bx - tw / 2, by, { depth: 22, dx: 1.1, dy: 1.5, face: rgba('signal', 1), side: '#0F6B5A', sideFar: '#031010' });
      c.restore();
      mono(c, '" boss" 23377 · p=0.52 · attends to " you\'re" (.61)', bx - tw / 2 + 10, by + 70, { size: 17, color: HEX.signal, alpha: rise(t, T.boss + 0.2, 0.2) });
      sparkBurst(G, bx, by - 120, t, T.boss + 0.02, { n: 80, speed: 1600, life: 0.9, seed: 61, gain: 3 });
    }

    // v3 in ← loss: the squashed LOSS slab on row 0 splits into its cells
    const slabIn = 1 - prog(t, this.ctx.start, this.ctx.start + 0.2, ease.outCubic);
    if (slabIn > 0) {
      for (let j = 0; j < N; j++) {
        const gap = 4 * (1 - slabIn);
        c.fillStyle = hexA(HEX.signal, 0.8 * slabIn);
        c.fillRect(882 + j * CELL + gap / 2, 302 + gap / 2, CELL - gap, CELL - gap);
      }
    }
    // v3 out → sampler: the diagonal (each token attending to itself) slides together into one slab, the rect
    // of sampler's chosen bar (492–900 × 255–286)
    if (outK > 0) {
      c.fillStyle = `rgba(3,6,9,${(0.82 * outK).toFixed(3)})`; c.fillRect(0, 0, W, H);
      for (let i = 0; i < N; i++) {
        const pc = map(-half + (i + 0.5) * CELL, -half + (i + 0.5) * CELL);
        const u = ease.inOutCubic(clamp(outK * 1.25 - i * 0.03));
        const tx = 492 + (i + 0.5) * 51, ty = 270.5;
        const x = lerp(pc.x, tx, u), y = lerp(pc.y, ty, u);
        const w = lerp(CELL * zoom - 4, 51, u), h = lerp(CELL * zoom - 4, 31, u);
        c.fillStyle = hexA(i === 1 ? HEX.signal : mixHexS(HEX.teal, HEX.signal, u), 0.9);
        c.fillRect(x - w / 2, y - h / 2, w + u * 0.6, h);
      }
    }
    comp.draw(renderer, Lr.upload(), out);
    G.render(renderer, out);
    const cp = camAdd(
      punchPost(t, snapKick(T.now, 0.06), 0.04, { shake: 6 }),
      punchPost(t, T.servant, 0.07, { shake: 10 }),
      punchPost(t, kBoss, 0.14, { shake: 24 }),
      { roll: 0.105 * Math.max(0, punchE(t, kBoss, { pre: 0, half: 0.07, wobble: 0.3 })), streak: [0, 0] },
    );
    let predict: PostOverrides['predict'] = { x: 0, y: 0, size: 0, mode: 'off' };
    const pw = (s: string) => 110 + measure(s, F.archivo(100, 600), 74);
    if (t >= T.now && t < T.servant - 0.02) predict = { x: t >= T.your ? pw('now I’m ') : t >= T.im ? pw('now ') : 110, y: 330, size: 74, side: 'below' };
    else if (t >= T.and && t < T.boss - 0.3) predict = { x: t >= T.my ? pw('and you’re ') : t >= T.youre ? pw('and ') : 110, y: 300, size: 74, side: 'below' };
    return { bloom: 0.75, bloomThreshold: 0.72, halation: 0.1, ca: 1 + 1.2 * kick + 2 * sheen + (cp.ca ?? 0), grain: 0.045, vignette: 0.4, zoom: cp.zoom, shake: cp.shake, roll: cp.roll, radial: cp.radial, exposure: cp.exposure, beatFx: 0.6, predict, subs: 0 };
  }
}

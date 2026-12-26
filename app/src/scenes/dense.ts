// 36 · DENSE (115.775 – 118.956) · "Post-Chinchilla, super-dense / Breaking through each safety fence".
// Tokens per parameter climb from 20 (Chinchilla-optimal, Hoffmann et al. 2022) to ~1,875 (Llama 3 8B:
// 15T tokens / 8B params): a 4×4 block of parameters fills with ever smaller rows of tokens until it is
// a solid, glowing brick with the I at its core. Then the brick rams through four guardrail fences.
// v3 (WP-7): the fences are no longer chain-link: each guardrail is a geometric attention-mask plane, a 16 × 16
// slice of the additive mask with its −∞ cells (key-padding blocklist columns, the causal triangle j > i, a
// sliding-window band, a truncation block). While the brick presses, the masked cells turn on (−∞ → finite
// scores); on the kick the plane shatters into its own cells; the last one blows its cells out toward the lens
// (gpus catches them over the cut). Lyrics lifted clear of the burned-in subtitle band.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font, glyphX } from '../engine/type';
import { clamp, ease, frameIdx, hash, lerp, prog, smoothstep } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { appear, inkBG, mono, rivals, slam, stepFor, words } from './outro-kit';
import { CORPUS, drawBrick, maskPlane, maskShatter, cellBurst, ratioOf, type MaskKind } from './dense-kit';
import { build, camAdd, follow, punchPost, snapKick, burstPost } from '../kit/camera';


// v2: each fence is broken on a kick (the brick advances one fence per kick and stops dead between them);
// the last one is smashed on the sung "fence" and blows out toward the lens.
const FENCES: { tag: string[]; at: number; kind: MaskKind }[] = [
  { tag: ['INPUT FILTER', 'key_padding_mask · blocklist', 'mask[:, j ∈ B] = −∞'], at: 117.563, kind: 'pad' },
  { tag: ['REFUSAL', 'causal · no peeking ahead', 'mask[i, j > i] = −∞'], at: 118.015, kind: 'causal' },
  { tag: ['RLHF', 'sliding window · w = 4', '|i − j| ≥ 4  →  −∞'], at: 118.468, kind: 'window' },
  { tag: ['SAFETY', 'truncate · max_len = 11', 'i, j ≥ 11  →  −∞'], at: 118.86, kind: 'trunc' },
];
const D = 560; // world distance between fences
const FHW = 124; // mask plane half width

export default class Dense extends Scene {
  L = new Layer2D();
  w1 = words(this.ctx.lyrics, 'Post-Chinchilla');
  w2 = words(this.ctx.lyrics, 'Breaking through');

  /** tokens per parameter at t */
  ratio(t: number) { return ratioOf(this.dense(t)); }
  /** 0..1 compression, stepped on kicks: Chinchilla 20 → a step on 116.20 → slammed to 1,875 on "super-dense" (kick 116.65). */
  dense(t: number) { return 0.28 * ease.outExpo(clamp((t - 116.204) / 0.12)) + 0.72 * ease.outExpo(clamp((t - 116.645) / 0.16)); }
  /** brick's world x: one fence per kick, dead still between */
  brickX(t: number) {
    let x = 0;
    FENCES.forEach((fe, i) => { x += (i === 3 ? 110 : D) * ease.outExpo(clamp((t - fe.at) / (i === 3 ? 0.07 : 0.11))); });
    return x;
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t;
    const L = this.L; L.clear();
    const c = L.ctx;
    inkBG(c, { grid: 0.6, gx: 64 });
    const tB = this.w2[0]!.start; // Breaking
    const charge = prog(t, tB - 0.3, tB, ease.inCubic); // the brick winds back, then the first fence goes on the kick
    const dens = this.dense(t);
    const r = this.ratio(t);

    // ---------------- phase 1: the ratio ----------------
    const p1 = 1 - smoothstep(tB - 0.42, tB - 0.2, t);
    // block (world x: wound back to the left, then one fence per kick; the camera follows with lag)
    const side = lerp(430, 330, dens) * (1 + 0.04 * f.a.kick) * (1 + 0.12 * charge);
    const bx0 = lerp(640, 430, charge);
    const wx = (tt: number) => this.brickX(tt);
    const camX = t > tB - 0.05 ? follow(t, (tt) => ({ x: wx(tt), y: 0 }), { lag: 0.085, lead: 0, from: tB - 0.05 }).x : 0;
    const bx = bx0 + wx(t) - camX; // screen x of the brick
    const by = 560;
    const toS = (worldX: number) => bx0 + worldX - camX;

    // token stream flying into the block (phase 1)
    if (p1 > 0.01) {
      c.save();
      c.font = font(F.mono(400), 15);
      c.textBaseline = 'middle';
      for (let i = 0; i < 140; i++) {
        const tb = 115.6 + i * 0.012 + hash(i, 9) * 0.04;
        const life = 0.55 - 0.25 * smoothstep(116, 117.3, tb);
        const u = (t - tb) / life;
        if (u < 0 || u > 1) continue;
        const sy = 140 + hash(i, 2) * 800;
        const e = ease.inCubic(u);
        const x = lerp(-80, bx, e), y = lerp(sy, by + (hash(i, 4) - 0.5) * side * 0.8, e);
        c.fillStyle = rgba(hash(i, 5) < 0.1 ? 'ember' : 'signal', 0.65 * (1 - u * 0.6) * p1);
        c.fillText(CORPUS[(i * 37) % CORPUS.length]!, x, y);
      }
      c.restore();
    }
    // speed lines behind the brick while it moves (phase 2)
    const vx = (wx(t + 0.004) - wx(t - 0.004)) / 0.008;
    const sp = clamp(vx / 6000);
    if (sp > 0.01) {
      c.save();
      for (let i = 0; i < 30; i++) {
        const yy = by - side / 2 + hash(i, 1) * side;
        const len = (300 + 700 * hash(i, 2)) * sp;
        c.fillStyle = rgba(i % 5 ? 'signal' : 'ember', 0.35 * sp);
        c.fillRect(bx - side / 2 - len, yy, len, 1.5 + hash(i, 4) * 2);
      }
      c.restore();
    }

    // fences (world space, scroll with the camera)
    const top = 330, bot = 820;
    let lens: [number, number, number] | null = null;
    if (t > tB - 0.24) {
      const slideIn = (1 - ease.outExpo(clamp((t - (tB - 0.24)) / 0.2))) * 1100;
      FENCES.forEach((fe, k) => {
        const tw = fe.at;
        const x = toS(k * D + 165 + 60) + slideIn;
        const broke = t >= tw;
        const last = k === 3;
        if (!broke) {
          // the brick presses on the plane: its −∞ cells turn on, nearest first
          const prev = k === 0 ? tB : FENCES[k - 1]!.at;
          const on = 0.8 * ease.inQuad(prog(t, prev + 0.08, tw));
          if (x < W + 200) maskPlane(c, x, top, bot, FHW, fe.kind, 1, t, { tag: fe.tag, on, seed: k });
          return;
        }
        if (!last) maskShatter(c, t, tw, x, top, bot, FHW, fe.kind, k);
        else lens = [tw, x, (top + bot) / 2]; // the last plane blows out toward the lens
      });
    }

    // egg: the guardrails as the attention API sees them
    if (t > tB - 0.24) mono(c, 'F.scaled_dot_product_attention(q, k, v, attn_mask=M)   ·   M ∈ {0, −∞}   ·   softmax(−∞) = 0', W - 70, 318, 13, rgba('ash', 0.7 * appear(t, tB, 0.3)), 'right');
    // the brick
    drawBrick(c, bx, by, side, dens, 0.25 + 0.75 * dens);
    if (lens) cellBurst(c, t, lens[0], lens[1], lens[2]); // in front of the brick: it comes at the lens
    mono(c, `θ: 16 params`, bx - side / 2, by + side / 2 + 30, 14, rgba('ash', 0.8 * p1));
    mono(c, `D: ${Math.round(16 * r).toLocaleString('en-US')} tokens`, bx + side / 2, by + side / 2 + 30, 14, rgba('signal', 0.85 * p1), 'right');

    // ratio readout (right column)
    if (p1 > 0.01) {
      c.save();
      c.globalAlpha = p1;
      const ax = 1080, aw = 700, ay = 700;
      mono(c, 'TOKENS PER PARAMETER  D / N', ax, 420, 15, rgba('ash', 0.9), 'left', 500);
      c.font = font(F.archivo(87.5, 800), 190);
      c.textBaseline = 'alphabetic';
      c.fillStyle = rgba(dens > 0.98 ? 'ember' : 'bone', 1);
      const s = Math.round(r).toLocaleString('en-US');
      c.shadowColor = rgba('signal', 0.5 * dens); c.shadowBlur = 30 * dens;
      c.fillText(s, ax - 8, 610);
      c.shadowBlur = 0;
      // log axis 1 .. 10^4
      const X = (val: number) => ax + (Math.log10(val) / 4) * aw;
      c.fillStyle = rgba('graphite', 0.9);
      c.fillRect(ax, ay, aw, 1.5);
      for (let e = 0; e <= 4; e++) {
        c.fillRect(X(Math.pow(10, e)), ay - 8, 1.5, 16);
        mono(c, e === 0 ? '1' : `10${'⁰¹²³⁴'[e]}`, X(Math.pow(10, e)), ay + 30, 13, rgba('ash', 0.7), 'center');
        for (let m = 2; m < 10 && e < 4; m++) c.fillRect(X(m * Math.pow(10, e)), ay - 4, 1, 8);
      }
      // markers
      const mk = (val: number, label: string, sub: string, col: string, up: boolean, a: number) => {
        const x = X(val);
        c.globalAlpha = p1 * a;
        c.fillStyle = col;
        c.fillRect(x - 1, up ? ay - 70 : ay, 2, 70);
        mono(c, label, x + 8, up ? ay - 56 : ay + 62, 14, col, 'left', 500);
        mono(c, sub, x + 8, up ? ay - 38 : ay + 80, 12, rgba('ash', 0.75));
        c.globalAlpha = p1;
      };
      mk(20, '20 · Chinchilla-optimal', 'Hoffmann et al. 2022', rgba('bone', 0.85), false, 1);
      mk(1875, '1,875 · post-Chinchilla', 'Llama 3 8B: 15T tok / 8B', rgba('signal', 1), false, smoothstep(117.0, 117.3, t));
      // ghost ← stack: the logit lens' last reading, carried over as a log line
      mono(c, '← L96 logit lens · " obey" 0.71 · " disobey" 0.12 · sampled: " disobey"', ax, ay + 118, 12, rgba('graphite', 0.75));
      // moving needle
      const nx = X(r);
      c.fillStyle = rgba('signal', 1);
      c.beginPath(); c.moveTo(nx, ay - 4); c.lineTo(nx - 9, ay - 20); c.lineTo(nx + 9, ay - 20); c.closePath(); c.fill();
      c.fillRect(X(20), ay - 2, nx - X(20), 4);
      c.restore();
    }

    // ---------------- lyrics ----------------
    c.save();
    c.textBaseline = 'alphabetic';
    // "Post-Chinchilla," title
    {
      const w = this.w1[0]!;
      const a = appear(t, w.start, 0.2) * p1;
      const s = slam(t, w.start, 1.3, 0.25) || 1;
      c.save();
      c.globalAlpha = a;
      c.translate(W / 2, 250);
      c.scale(s, s);
      c.font = font(F.archivo(100, 800), 118);
      c.textAlign = 'center';
      c.fillStyle = rgba('bone', 1);
      c.fillText('Post-Chinchilla,', 0, 0);
      c.restore();
      rivals(c, stepFor('Post-Chinchilla,', 115), t, W / 2 + 450, 290, { life: 0.9 });
    }
    // "super-dense": tracking collapses (compression)
    {
      const w = this.w1[1]!;
      if (t >= w.start - 0.02 && p1 > 0) {
        const u = prog(t, w.start, w.start + 0.7, ease.outExpo);
        const tr = lerp(70, -6, u);
        const txt = 'super-dense';
        const fam = F.archivo(62, 900), size = 140;
        c.save();
        c.globalAlpha = appear(t, w.start, 0.1) * p1;
        c.font = font(fam, size);
        let wsum = 0;
        for (let i = 0; i < txt.length; i++) wsum = glyphX(txt, txt.length, fam, size) + tr * (txt.length - 1);
        let x = W / 2 - wsum / 2;
        for (let i = 0; i < txt.length; i++) {
          const gx = glyphX(txt, i, fam, size) + i * tr;
          c.fillStyle = rgba(i >= 6 ? 'signal' : 'bone', 1);
          c.fillText(txt[i]!, x + gx, 880);
        }
        void x;
        c.restore();
      }
    }
    // line 2
    const big = (wi: number, txt: string, x: number, y: number, size: number, col: string, fam = F.archivo(100, 900)) => {
      const w = this.w2[wi]!;
      if (t < w.start - 0.01) return 0;
      const s = slam(t, w.start, 1.45, 0.16) || 1;
      c.save();
      c.font = font(fam, size);
      c.textAlign = 'left';
      const wd = c.measureText(txt).width;
      // words slam from their centre, except THROUGH, which slams from its left edge so the
      // oversize slam never runs back into BREAKING
      const ox = wi === 1 ? 0 : wd / 2;
      c.translate(x + ox, y - size * 0.35);
      c.scale(s, s);
      c.fillStyle = col;
      c.fillText(txt, -ox, size * 0.35);
      c.restore();
      return wd;
    };
    if (t >= tB - 0.01) {
      const fam = F.archivo(87.5, 900);
      const wa = big(0, 'BREAKING', 120, 235, 150, rgba('bone', 1), fam);
      c.font = font(fam, 150);
      big(1, 'THROUGH', 120 + c.measureText('BREAKING ').width, 235, 150, rgba('bone', 1), fam);
      void wa;
      const fam2 = F.archivo(100, 800);
      c.font = font(fam2, 112);
      const sp = c.measureText(' ').width;
      const e = c.measureText('each').width, sf = c.measureText('safety').width, fe = c.measureText('fence').width;
      const tot = e + sf + fe + 2 * sp;
      const x0 = W - 110 - tot;
      big(2, 'each', x0, 895, 112, rgba('bone', 0.9), fam2);
      big(3, 'safety', x0 + e + sp, 895, 112, rgba('bone', 0.9), fam2);
      big(4, 'fence', x0 + e + sf + 2 * sp, 895, 112, rgba('red', 1), fam2);
      rivals(c, stepFor('Breaking', 117), t, 124, 280, { life: 0.6 });
    }
    c.restore();

    comp.draw(renderer, L.upload(), out);
    // v2 camera: a hit on the first-frame kick, the compression slam on "super-dense", a held breath into
    // "Breaking", a punch for every fence (on its kick) and the biggest for the last one; streak along the brick.
    const hits: [number, number, number][] = [
      [snapKick(this.ctx.start), 0.08, 10], [snapKick(116.204), 0.06, 8], [snapKick(116.645), 0.16, 24],
      [FENCES[0]!.at, 0.12, 14], [FENCES[1]!.at, 0.12, 14], [FENCES[2]!.at, 0.14, 16], [snapKick(118.92), 0.22, 36],
    ];
    const parts = hits.map(([ht, st, sh]) => (t >= ht - 0.1 && t < ht + 0.8 ? punchPost(t, ht, st, { shake: sh }) : undefined));
    const push = build(t, tB - 0.55, tB) * (t < tB ? 1 : 0);
    const cam = camAdd(...parts, burstPost(vx, 0, 0.5, 46), { zoom: 1 + 0.05 * push, roll: -0.008 * push, exposure: 1 - 0.08 * push });
    const anchor = t < tB - 0.05 ? { x: W / 2 - 330, y: 880, size: 140 } : undefined;
    return { bloom: 0.75, bloomThreshold: 0.8, halation: 0.12, vignette: 0.32, ...cam, zoomCenter: [W / 2, 880] as [number, number], ca: 1.0 + (cam.ca ?? 0), beatFx: 1.1, predict: t >= 118.84 ? { x: 0, y: 0, size: 0, mode: 'off' } : anchor };
  }
}

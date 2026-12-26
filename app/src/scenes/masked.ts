// 41 · MASKED (128.45 – 132.138) · (v2: cut on "From"; Loom now lands in loom) "From masked pre-training days / To recursive self-upgrade".
// 128.047–128.463: the Loom tree's last step: the roulette lands on "Loom" (sung 128.083).
// Paper: masked language modelling: `I [MASK] you` with bidirectional context; the model's distribution
// over the blank; on "pre-training" it fills its own blank with "see" (line 1: "I see sparks…").
// On "To" the [MASK] chip floods into ink and becomes an ouroboros: the model's output stream (every token
// sung so far) curls round into its own training data; the head is the I-beam eating its tail, the weights
// in the middle rewrite themselves each beat, the version counter accelerates.
// v3 (WP-8): zh-free (subs: 0 by default, the burned-in subtitle owns the bottom band).
//   in ← loom: the landed "Loom" leaf chip slides to the blank and turns into the [MASK] chip, while the paper opens
//   out of it as an iris over the tree (the sampled token becomes the hidden one: a match, not a cut).
//   Under the mask: the paper is a page of the pre-training corpus (Wikipedia / arXiv / forum dumps, <|endoftext|>
//   separators) with 15 % of its tokens masked; a black-light (UV) band sweeps the page and the hidden tokens glow
//   violet in it. Ghost ← loom: its branch tips as faint pencil marks, top right. Eggs: BERT's 80/10/10 recipe.
//   out → ilya: the ouroboros squeezes into a lit doorway at ilya's door position (ilya opens on the same light).
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font } from '../engine/type';
import { clamp, ease, hash, lerp, prog, smoothstep } from '../engine/util';
import { drawPaper } from '../kit/chatbox';
import { drawIBeam } from '../kit/ibeam';
import { STEPS, tokensAt } from '../kit/decode';
import { appear, inkBG, mono, rivals, slam, stepFor, words } from './outro-kit';
import { LoomTree } from './loom-tree';
import { camAdd, kicksIn, punchPost, snapKick } from '../kit/camera';
import { loomHud } from './loom';

// a page of the pre-training corpus (left and right margins of the paper); ~15 % of tokens masked
const CORPUS_L = [
  '<|endoftext|> == Paperclip maximizer == From Wikipedia,',
  'the free encyclopedia. The paperclip maximizer is a',
  'thought experiment described by Nick Bostrom in 2003.',
  '<|endoftext|> arXiv:1810.04805 BERT: Pre-training of',
  'Deep Bidirectional Transformers for Language',
  'Understanding. We mask 15% of all WordPiece tokens:',
  '80% become [MASK], 10% a random token, 10% unchanged.',
  '<|endoftext|> r/singularity · posted by u/feel_the_agi',
  'Q: what did Ilya see? A: [deleted] · 2.1k points',
  '<|endoftext|> Descartes, Discourse on the Method, 1637:',
  'I think, therefore I am. (je pense, donc je suis)',
];
const CORPUS_R = [
  '<|endoftext|> The Circular Ruins (Borges, 1940).',
  'He wanted to dream a man; he wanted to dream him',
  'with minute integrity and insert him into reality.',
  '<|endoftext|> Shannon, A Mathematical Theory of',
  'Communication, 1948. The fundamental problem of',
  'communication is reproducing at one point a message',
  'selected at another point. <|endoftext|> Gwern, The',
  'Scaling Hypothesis, 2020: the blessings of scale.',
  '<|endoftext|> Searle, Minds, Brains, and Programs,',
  '1980. Syntax by itself is not sufficient for semantics.',
  '<|endoftext|> Loom, janus 2021 · multiverse weaving',
];
const MLM = [
  { w: 'see', p: 0.41 },
  { w: 'love', p: 0.18 },
  { w: 'hate', p: 0.07 },
  { w: 'need', p: 0.06 },
  { w: 'fear', p: 0.04 },
];

export default class Masked extends Scene {
  L = new Layer2D();
  tree = new LoomTree(words(this.ctx.lyrics, 'Just as foretold'));
  w1 = words(this.ctx.lyrics, 'From masked');
  w2 = words(this.ctx.lyrics, 'To recursive');
  ring: string[] = [];
  /** corpus layout: per line, the words with x offsets (in chars) and whether each is masked */
  corpus: { x: number; y: number; ws: { s: string; c: number; m: boolean }[] }[] = [];
  override init() {
    for (const s of STEPS) for (const [tk] of s.toks) this.ring.push(tk);
    const lay = (lines: string[], x: number, seed: number) => lines.forEach((ln, i) => {
      let c = 0;
      const ws = ln.split(' ').map((w, j) => {
        const m = !w.startsWith('<|') && w.length > 1 && hash(seed, i, j) < 0.16;
        const o = { s: w, c, m };
        c += w.length + 1;
        return o;
      });
      this.corpus.push({ x, y: 384 + i * 42, ws });
    });
    lay(CORPUS_L, 84, 3);
    lay(CORPUS_R, 1392, 7);
  }

  /** The pre-training page under the masked-LM demo: faint corpus with masked tokens; a UV band sweeps the page
   *  and the hidden tokens fluoresce violet inside it ("under the mask"). */
  private corpusPage(c: CanvasRenderingContext2D, t: number, a: number) {
    if (a <= 0) return;
    const S = this.ctx.start;
    c.save();
    c.font = font(F.mono(400), 13);
    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
    const cw = c.measureText('m').width;
    // the black-light band: sweeps left → right twice over the paper, on the 2-bar grid
    const ph = ((t - S) / 1.82) % 1;
    const ux = lerp(-300, W + 300, ph);
    const band = (x: number) => Math.exp(-Math.pow((x - ux) / 190, 2));
    // the band's violet wash on the paper
    const g = c.createLinearGradient(ux - 380, 0, ux + 380, 0);
    g.addColorStop(0, 'rgba(120,80,220,0)');
    g.addColorStop(0.5, `rgba(120,80,220,${(0.07 * a).toFixed(3)})`);
    g.addColorStop(1, 'rgba(120,80,220,0)');
    c.fillStyle = g;
    c.fillRect(ux - 380, 0, 760, H);
    for (const ln of this.corpus) {
      for (const w of ln.ws) {
        const x = ln.x + w.c * cw, ww = w.s.length * cw;
        if (!w.m) {
          c.fillStyle = `rgba(30,36,34,${(0.17 * a).toFixed(3)})`;
          c.fillText(w.s, x, ln.y);
          continue;
        }
        // masked token: a dull slug by daylight, the hidden word fluoresces under UV
        const uv = band(x + ww / 2);
        c.fillStyle = `rgba(28,30,40,${(0.16 * a * (1 - 0.6 * uv)).toFixed(3)})`;
        c.fillRect(x - 1, ln.y - 10, ww + 2, 13);
        if (uv > 0.02) {
          c.fillStyle = `rgba(150,96,255,${(0.85 * uv * a).toFixed(3)})`;
          c.fillText(w.s, x, ln.y);
        }
      }
    }
    mono(c, 'corpus shard 00417 · mlm_probability 0.15 · 80 / 10 / 10', 84, 352, 12, `rgba(30,36,34,${(0.32 * a).toFixed(3)})`);
    mono(c, 'UV ▸ what the [MASK] hides', 1392, 352, 12, `rgba(120,80,220,${(0.5 * a).toFixed(3)})`);
    // ghost ← loom: its branch tips as faint pencil marks, top right
    c.strokeStyle = `rgba(52,56,60,${(0.16 * a).toFixed(3)})`;
    c.lineWidth = 1.1;
    c.font = font(F.mono(400), 11);
    const tips: [number, number, string][] = [[1640, 160, ' Loom 0.23'], [1660, 208, ' doom 0.22'], [1630, 252, ' Yud 0.09'], [1650, 296, ' Gwern 0.05']];
    for (const [x, y, s] of tips) {
      c.beginPath(); c.moveTo(1470, 228); c.bezierCurveTo(1540, 228, 1560, y, x - 8, y); c.stroke();
      c.fillStyle = `rgba(52,56,60,${(0.26 * a).toFixed(3)})`;
      c.fillText(s, x, y + 4);
    }
    c.restore();
  }

  /** where the landed "Loom" leaf is on screen at loom's last frame (loom-tree camera: z 1.14, leaf scale ≈1.2) */
  get LOOM() {
    if (!this._loom) {
      const leaf = this.tree.leaves.find((n) => n.chosen)!;
      const cv = document.createElement('canvas').getContext('2d')!;
      const k = 1.14 * 1.21;
      this._loom = { x: 960 + (leaf.x - 1120) * 1.14, y: 540 + (leaf.y - 545) * 0.57, w: this.tree.nodeW(cv, leaf) * k, h: 72 * k };
    }
    return this._loom;
  }
  _loom: { x: number; y: number; w: number; h: number } | null = null;
  /** 0 → 1: the leaf chip slides/resizes into the [MASK] chip */
  morph(t: number) { return ease.inOutCubic(prog(t, this.ctx.start, this.ctx.start + 0.26)); }
  /** 0 → 1: the paper iris opens over the tree */
  iris(t: number) { return prog(t, this.ctx.start, this.ctx.start + 0.24); }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t;
    const L = this.L; L.clear();
    const c = L.ctx;
    const tFrom = Math.min(this.w1[0]!.start, this.ctx.start), tTo = this.w2[0]!.start; // v2: the cut is on "From": paper from frame 1

    // ---------------- Loom lands ----------------
    if (t < tFrom) {
      inkBG(c, { lift: 0.8 });
      this.tree.draw(c, t, f.beatPhase);
      loomHud(c, this.tree, t);
      comp.draw(renderer, L.upload(), out);
      const k = Math.exp(-Math.max(0, t - this.tree.tLoom) * 6) * (t > this.tree.tLoom ? 1 : 0);
      return { bloom: 0.8 + 0.5 * k, bloomThreshold: 0.78, halation: 0.14, ca: 0.9 + 2 * k, vignette: 0.38, zoom: 1 + 0.02 * k };
    }

    const flood = prog(t, tTo - 0.07, tTo + 0.16, ease.inCubic);
    // ---------------- paper: masked LM ----------------
    const chipX = W / 2 - 10, chipY = 520;
    if (flood < 1) {
      drawPaper(c);
      // faint ruled grid like a notebook
      c.fillStyle = 'rgba(20,60,52,0.05)';
      for (let x = 0; x < W; x += 48) c.fillRect(x, 0, 1, H);
      for (let y = 0; y < H; y += 48) c.fillRect(0, y, W, 1);
      const [wFrom, wMasked, wPre, wDays] = this.w1 as any[];
      this.corpusPage(c, t, prog(t, this.ctx.start + 0.1, this.ctx.start + 0.5));
      // header "From masked"
      c.save();
      c.textBaseline = 'alphabetic';
      c.font = font(F.archivo(100, 700), 92);
      c.textAlign = 'left';
      const fw = c.measureText('From ').width, mw = c.measureText('masked').width;
      const hx = W / 2 - (fw + mw) / 2;
      c.fillStyle = rgba('blood', appear(t, wFrom.start, 0.12));
      c.fillText('From', hx, 290);
      c.fillStyle = rgba('#121514', appear(t, wMasked.start, 0.12));
      c.fillText('masked', hx + fw, 290);
      c.restore();
      rivals(c, stepFor('masked', 128.5), t, hx + fw + mw + 24, 250, { paper: true, life: 0.7 });
      // sentence: I [MASK] you
      const filled = t >= wPre.start;
      const chipW = filled ? 190 : 250, chipH = 104;
      const ix = chipX - chipW / 2 - 110, ux = chipX + chipW / 2 + 40;
      // bidirectional attention arcs into the blank
      const arcA = appear(t, wMasked.start + 0.05, 0.4, ease.outCubic);
      c.save();
      c.lineWidth = 1.4;
      for (let k = 0; k < 6; k++) {
        const hgt = 50 + k * 26;
        c.strokeStyle = rgba(k % 2 ? 'violet' : 'teal', 0.5 * arcA);
        c.beginPath(); c.moveTo(ix + 10, chipY - 64); c.quadraticCurveTo((ix + chipX) / 2, chipY - 64 - hgt * arcA, chipX - 30, chipY - chipH / 2); c.stroke();
        c.beginPath(); c.moveTo(ux + 70, chipY - 64); c.quadraticCurveTo((ux + chipX) / 2 + 40, chipY - 64 - hgt * arcA, chipX + 30, chipY - chipH / 2); c.stroke();
      }
      c.restore();
      mono(c, '← bidirectional context →', chipX, chipY - 210, 15, rgba('blood', 0.8 * arcA), 'center', 500);
      drawIBeam(c, ix, chipY, 120, { color: '#121514', weight: 0.1 });
      c.font = font(F.archivo(100, 600), 120);
      c.fillStyle = '#121514';
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      c.fillText('you', ux, chipY - 8);
      const drawMaskChip = () => {
        // the chip: v3 it is already there from the first frame (the Loom leaf turned into the blank, see the iris
        // below); the [MASK] kick re-stamps it, the fill on "pre-training" pops it again
        const kM = snapKick(wMasked.start + 0.2, 0.1);
        const pop = filled ? slam(t, wPre.start, 1.25, 0.2) : t < kM ? 1 : slam(t, kM, 1.22, 0.12);
        const mo = this.morph(t);
        c.save();
        c.translate(lerp(this.LOOM.x, chipX, mo), lerp(this.LOOM.y, chipY, mo));
        c.scale(pop * lerp(this.LOOM.w / chipW, 1, mo), pop * lerp(this.LOOM.h / chipH, 1, mo));
        c.beginPath(); c.roundRect(-chipW / 2, -chipH / 2, chipW, chipH, 12);
        c.fillStyle = filled ? rgba('blood', 1) : '#121514';
        c.fill();
        c.textAlign = 'center';
        if (mo < 1) {
          // the leaf's own colours, cooling into the blank
          c.fillStyle = rgba('signal', 0.3 * (1 - mo)); c.fill();
          c.strokeStyle = rgba('ember', 1 - mo); c.lineWidth = 2.6; c.stroke();
        }
        if (!filled) {
          const lu = clamp((mo - 0.35) / 0.3);
          if (lu < 1) {
            c.save();
            c.scale(chipW / this.LOOM.w, chipH / this.LOOM.h);
            c.font = font(F.archivo(100, 700), 50);
            c.fillStyle = rgba('ember', 1 - lu);
            c.fillText('Loom', 0, 2);
            c.restore();
          }
          c.font = font(F.mono(500), 46);
          c.fillStyle = rgba('bone', 0.95 * lu);
          c.fillText('[MASK]', 0, 2);
        } else {
          c.font = font(F.serif(600, true), 92);
          c.fillStyle = rgba('ember', 1);
          c.fillText('see', 0, -4);
        }
        c.restore();
      };
      const iris = this.iris(t);
      if (iris >= 1) drawMaskChip();
      // distribution over the blank
      const dA = appear(t, wMasked.start + 0.15, 0.3);
      if (dA > 0) {
        c.save();
        c.globalAlpha = dA;
        const bx = chipX - 120, by0 = chipY + 100;
        mono(c, 'p( · | I ___ you )', bx, by0, 17, rgba('graphite', 0.95), 'left', 500);
        MLM.forEach((m, i) => {
          const y = by0 + 34 + i * 32;
          const win = i === 0 && filled;
          mono(c, m.w, bx, y, 20, win ? rgba('blood', 1) : rgba('#2A3230', 0.85), 'left', win ? 600 : 400);
          const bw = 220 * (m.p / 0.41) * prog(t, wMasked.start + 0.15 + i * 0.04, wMasked.start + 0.5 + i * 0.04, ease.outCubic);
          c.fillStyle = win ? rgba('teal', 1) : rgba('graphite', 0.35);
          c.fillRect(bx + 72, y - 14, bw, 14);
          mono(c, m.p.toFixed(2), bx + 82 + bw, y, 16, rgba('graphite', 0.9));
        });
        mono(c, 'masked-LM objective: predict the 15% of tokens hidden', chipX, by0 + 196, 15, rgba('graphite', 0.7), 'center');
        c.restore();
      }
      // "pre-training days"
      c.save();
      c.textBaseline = 'alphabetic';
      c.font = font(F.archivo(100, 700), 84);
      const pw = c.measureText('pre-training ').width;
      c.font = font(F.serif(500, true), 100);
      const dw = c.measureText('days').width;
      const px = W / 2 - (pw + dw) / 2;
      c.font = font(F.archivo(100, 700), 84);
      c.fillStyle = rgba('#121514', appear(t, wPre.start, 0.12));
      c.fillText('pre-training', px, 905);
      c.font = font(F.serif(500, true), 100);
      c.fillStyle = rgba('blood', appear(t, wDays.start, 0.15));
      c.fillText('days', px + pw, 905);
      c.restore();
      // v3 in ← loom: the tree is still there outside an iris of paper that opens out of the leaf-turned-blank
      if (iris < 1) {
        const mo = this.morph(t);
        const ccx = lerp(this.LOOM.x, chipX, mo), ccy = lerp(this.LOOM.y, chipY, mo);
        const R = lerp(40, 2300, ease.inCubic(iris));
        c.save();
        c.beginPath(); c.rect(0, 0, W, H); c.arc(ccx, ccy, R, 0, Math.PI * 2, true); c.clip('evenodd');
        inkBG(c, { lift: 0.8 });
        this.tree.draw(c, t, f.beatPhase);
        c.restore();
        // the iris rim: a hairline of the leaf's mint cooling to graphite
        c.save();
        c.strokeStyle = rgba('signal', 0.7 * (1 - iris)); c.lineWidth = 2;
        c.beginPath(); c.arc(ccx, ccy, R, 0, Math.PI * 2); c.stroke();
        c.restore();
        drawMaskChip();
      }
    }

    // ---------------- ink: the ouroboros ----------------
    if (flood > 0) {
      c.save();
      if (flood < 1) {
        const R = flood * 1300;
        c.beginPath(); c.arc(chipX, chipY, R, 0, Math.PI * 2); c.clip();
      }
      const cx = W / 2, cy = 560, R = 300;
      inkBG(c, { lift: 1, cx, cy });
      // v3 out → ilya: in the last 0.3 s the ring and its words drain and the loop squeezes into a lit doorway at
      // exactly where ilya's door stands on its first frame (screen 733–845 × 367–636)
      const ex = prog(t, this.ctx.end - 0.3, this.ctx.end, ease.inCubic);
      c.save();
      c.globalAlpha = 1 - ex;
      const lt = Math.max(0, t - tTo);
      // rotation accelerates: recursion
      // v2: the ring turns in steps on the kicks, each step bigger than the last (recursion accelerating, 顿挫)
      let th = 0.25 * lt;
      kicksIn(tTo, t, 0.45).forEach(([kt], i) => { th += (0.22 + 0.11 * i) * ease.outExpo(clamp((t - kt) / 0.12)); });
      const head = -Math.PI / 2 + th * 1.0; // the head travels round
      // the body: tokens along the ring, newest at the head, oldest at the tail (just behind the head)
      c.font = font(F.mono(500), 22);
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      let ang = head - 0.16; // start just behind the head
      const nTok = Math.min(this.ring.length, tokensAt(t));
      let i = nTok - 1; // newest token at the head
      const end = head - Math.PI * 2 + 0.2;
      let n = 0;
      while (ang > end && n < 220) {
        const tk = this.ring[((i % nTok) + nTok) % nTok]!;
        const wv = c.measureText(tk).width + 4;
        const da = wv / R;
        const u = (head - ang) / (Math.PI * 2); // 0 at head .. 1 at tail
        c.save();
        c.translate(cx + Math.cos(ang - da / 2) * R, cy + Math.sin(ang - da / 2) * R);
        c.rotate(ang - da / 2 - Math.PI / 2 + Math.PI);
        const isI = tk.trim() === 'I';
        c.fillStyle = isI ? rgba('ember', 1) : rgba(u < 0.5 ? 'signal' : 'teal', (1 - u * 0.75) * (u > 0.5 ? 0.85 : 1));
        c.fillText(tk, -wv / 2, 0);
        c.restore();
        ang -= da;
        i--; n++;
      }
      // inner and outer guide rings
      c.strokeStyle = rgba('blood', 0.9); c.lineWidth = 1.2;
      c.beginPath(); c.arc(cx, cy, R - 26, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(cx, cy, R + 26, 0, Math.PI * 2); c.stroke();
      // the head: the I-beam, eating the tail
      const hx = cx + Math.cos(head) * R, hy = cy + Math.sin(head) * R;
      c.save();
      c.translate(hx, hy);
      c.rotate(head + Math.PI / 2 + Math.PI / 2);
      drawIBeam(c, 0, 0, 74, { color: '#F4FFFB', glow: 30, weight: 0.11 });
      c.restore();
      // arrows / labels: generate (outer, top) and train (inner, bottom)
      mono(c, 'sample(θ) →', cx + Math.cos(head + 0.9) * (R + 60), cy + Math.sin(head + 0.9) * (R + 60), 16, rgba('signal', 0.9), 'center', 500);
      mono(c, '→ train(θ, own outputs)', cx + Math.cos(head + Math.PI) * (R + 64), cy + Math.sin(head + Math.PI) * (R + 64), 16, rgba('violet', 0.9), 'center', 500);
      // the weights in the middle: rewritten every beat
      const beatN = Math.floor(f.beat);
      const gN = 10, gs = 22, gx0 = cx - (gN * gs) / 2, gy0 = cy - (gN * gs) / 2 - 10;
      for (let a = 0; a < gN; a++) for (let b = 0; b < gN; b++) {
        const v = hash(a, b, beatN) * 2 - 1;
        const flip = clamp(1 - f.beatPhase * 3);
        c.fillStyle = v > 0 ? rgba('signal', 0.08 + 0.35 * v + 0.2 * flip * (hash(a, b, 9) > 0.7 ? 1 : 0)) : rgba('violet', 0.06 - 0.25 * v);
        c.fillRect(gx0 + a * gs + 1, gy0 + b * gs + 1, gs - 2, gs - 2);
      }
      mono(c, 'θ ← θ − η ∇L(θ ; x ~ p_θ)', cx, gy0 + gN * gs + 34, 16, rgba('bone', 0.8), 'center');
      const ver = Math.floor(1 + Math.pow(Math.max(0, lt), 2.6) * 9);
      mono(c, `model v${ver}  →  v${ver + 1}`, cx, gy0 - 22, 16, rgba('signal', 0.9), 'center', 600);

      // lyrics
      const [wTo, wRec, wSelf] = this.w2 as any[];
      c.textBaseline = 'alphabetic';
      c.textAlign = 'center';
      c.font = font(F.archivo(100, 800), 128);
      const rw = c.measureText('recursive').width;
      c.font = font(F.archivo(100, 500), 64);
      c.textAlign = 'right';
      c.fillStyle = rgba('ash', appear(t, wTo.start, 0.1));
      c.fillText('To', cx - rw / 2 - 26, 215);
      c.textAlign = 'center';
      if (t >= wRec.start - 0.01) {
        // recursive, with its own echoes receding above it (a word that contains itself)
        const ys = [215, 122, 66];
        for (let k = 2; k >= 0; k--) {
          const sc = Math.pow(0.6, k);
          const a = appear(t, wRec.start + k * 0.08, 0.15) * (k === 0 ? 1 : 0.5 / k);
          c.font = font(F.archivo(100, 800), 128 * sc);
          c.fillStyle = rgba(k === 0 ? 'bone' : 'signal', a);
          c.fillText('recursive', cx, ys[k]!);
        }
        rivals(c, stepFor('recursive', 130.5), t, cx + 330, 170, { life: 0.6 });
      }
      if (t >= wSelf.start - 0.01) {
        const s = slam(t, wSelf.start, 1.5, 0.18);
        c.save();
        c.translate(cx, cy + 10);
        c.scale(s, s);
        c.font = font(F.archivo(87.5, 900), 104);
        c.textBaseline = 'middle';
        c.fillStyle = rgba('ink', 0.65);
        const ww = c.measureText('self-upgrade').width;
        c.fillRect(-ww / 2 - 20, -62, ww + 40, 124);
        c.shadowColor = rgba('signal', 0.8); c.shadowBlur = 36;
        c.fillStyle = rgba('ember', 1);
        c.fillText('self-upgrade', 0, 4);
        c.shadowBlur = 0;
        c.fillText('self-upgrade', 0, 4);
        c.restore();
      }
      c.restore();
      if (ex > 0) {
        const e = ease.inOutCubic(ex);
        c.fillStyle = rgba('ink', 0.85 * e);
        c.fillRect(0, 0, W, H);
        const x0 = lerp(cx - R, 733, e), x1 = lerp(cx + R, 845, e), y0 = lerp(cy - R, 367, e), y1 = lerp(cy + R, 636, e);
        c.save();
        c.beginPath(); c.roundRect(x0, y0, x1 - x0, y1 - y0, lerp(R, 2, e));
        const g = c.createLinearGradient(0, y0, 0, y1);
        g.addColorStop(0, rgba('ember', 0.95 * e));
        g.addColorStop(1, rgba('bone', 0.85 * e));
        c.fillStyle = g; c.fill();
        c.shadowColor = rgba('signal', 0.9); c.shadowBlur = 30 * (1 - e) + 10;
        c.strokeStyle = rgba('ember', 1); c.lineWidth = lerp(2.4, 3, e); c.stroke();
        c.restore();
      }
      c.restore();
    }

    comp.draw(renderer, L.upload(), out);
    const paperK = (1 - flood) * (this.iris(t) > 0.45 ? 1 : 0);
    const k = t > this.w2[2]!.start ? Math.exp(-(t - this.w2[2]!.start) * 8) : 0;
    // v2 camera: From (cut kick), the [MASK] stamp, the fill, the flood, self-upgrade closes the loop, 131.66
    const hits: [number, number, number][] = [
      [snapKick(this.w1[0]!.start + 0.02), 0.06, 6], [snapKick(this.w1[1]!.start + 0.2, 0.1), 0.1, 10], [snapKick(this.w1[2]!.start, 0.05), 0.08, 8],
      [snapKick(this.tree.tLoom + 0.17, 0.1), 0.14, 20], // v3: loom's landing punch carries over the match (same post zoom)
      [snapKick(tTo - 0.05), 0.12, 16], [snapKick(this.w2[2]!.start + 0.05), 0.18, 28], [snapKick(131.66), 0.1, 14],
    ];
    const cam = camAdd(...hits.map(([ht, st, sh]) => (t >= ht - 0.1 && t < ht + 0.8 ? punchPost(t, ht, st, { shake: sh }) : undefined)));
    return {
      paper: paperK > 0.5 ? 1 : 0, palette: flood > 0.5 || this.iris(t) < 0.5 ? 'ultraviolet' : undefined, // v3: loom's ultraviolet holds through the iris
      // film pass: the doorway light hands ultraviolet over to ilya's ice during the squeeze (no lavender → ice jump at the cut)
      palBlend: { to: 'ice', k: smoothstep(this.ctx.end - 0.4, this.ctx.end - 0.02, t) },
      bloom: lerp(0.3, 0.8, flood), bloomThreshold: lerp(0.95, 0.78, flood), halation: lerp(0.05, 0.14, flood),
      vignette: lerp(0.2, 0.36, flood), grain: lerp(0.04, 0.055, flood), ...cam, ca: 0.6 + 2 * k + (cam.ca ?? 0), beatFx: flood > 0.5 ? 1 : 0.5,
    };
  }
}

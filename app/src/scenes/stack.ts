// 35 · STACK (108.50 – 115.78) "just, just — “Just transformers all the way!” Till you learned to disobey".
// Transformer blocks all the way down: a Droste dive down the residual stream. Each level is one block (LayerNorm →
// multi-head attention → ⊕, LayerNorm → MLP → ⊕) hanging off the mint stream, with the next block nested below it,
// converging on a vanishing point. The camera snaps one block deeper on every stutter / word / beat, and each block's
// title plate carries the word sung as it lands (TRANSFORMERS repeats down the stack). The I (token 40) rides the
// stream, fixed on screen while the stack falls past it. On "Till" the camera drops through the last blocks into the
// LM head: LN_f → W_U → softmax. The next token's distribution says obey 0.71 — T rises, the sampler's draw lands in
// the 0.12 slice: disobey, the improbable token, lifts out of its row. Then the next distribution flips: No.
// v3 (WP-7): → out: in the last 0.24 s the head dims and No.'s cursor I shrinks into the core of dense's 4×4
// parameter brick, which assembles around it at its first-frame geometry (dense-kit drawBrick). Ghost ← circuits:
// feature #1408 "tech-fear" lit in the MLP column. Eggs: GPT-3 175B's 96 layers / d_model 12,288; logit lens
// credited (nostalgebraist 2020). Flash 113.50 (massive activations / attention sink). No in-scene zh.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font, layout } from '../engine/type';
import { clamp, ease, lerp, prog, smoothstep, pulse, keys, type Key, hash, frameIdx } from '../engine/util';
import type { Word } from '../engine/lyrics';
import { drawIBeam } from '../kit/ibeam';
import { STEPS, distribution, temperatureAt } from '../kit/decode';
import { drawChip } from '../kit/chips';
import { PERIOD, snapKick, camAdd, punchPost } from '../kit/camera';
import { drawBrick } from './dense-kit';

// v2: the fixed point sits below the frame, so the stack reads as an elevator shaft: the current block fills
// the upper 2/3, the next one fills the lower third, the rest recede down out of frame.
const C = { x: 960, y: 1250 }; // Droste fixed point (the stream converges here, off-frame)
const K = 0.5; // level-to-level scale
const TOP = 200, BOT = 700; // a block's frame in level coordinates
const NEXT_TOP = C.y - K * (C.y - TOP); // the next level's frame top, in this level's coordinates
const NBLOCKS = 96;
const IB = { x: C.x, y: 110, h: 66 }; // the riding I (screen space)

interface Title { text: string; t: number; font: string; size: number; col: string; edge: string; glitch?: boolean; tag?: string }

export default class Stack extends Scene {
  L = new Layer2D();
  titles: (Title | null)[] = [];
  uKeys: Key[] = [];
  HEAD = 13;
  st: number[] = [];
  gear2: number[] = [];
  lyX: number[] = []; // x of each word of "Till you learned to disobey" (final, centred line)
  lyEnd = 0;
  w!: Record<string, Word>;
  override init() {
    const ly = this.ctx.lyrics;
    const a = ly.get('Just transformers').words;
    const b = ly.get('Till you learned').words;
    this.w = { just: a[0]!, trans: a[1]!, all: a[2]!, the: a[3]!, way: a[4]!, till: b[0]!, you: b[1]!, learned: b[2]!, to: b[3]!, dis: b[4]! };
    const w = this.w;
    const S = this.ctx.start;
    // the stuttered "just, just" (sampled chops in the vocal, not in the lyric file): vocal onsets
    const st1 = 109.19, st2 = 109.62;
    this.st = [st1, st2];
    // v2 levels: stutters (breakdown, no kick) · 109.85 bridge drop: STACK / MORE / LAYERS one per kick
    // (stop-start, 顿挫) · "JUST" · TRANSFORMERS · 111.68 bass full: second gear, a continuous dive one block
    // per beat (TRANSFORMERS repeating) · ALL / THE / WAY! stamped · "Till": down into the LM head.
    const k1 = snapKick(109.85), k2 = snapKick(110.19), k3 = snapKick(110.54), g2 = snapKick(111.68);
    const gb = [g2, g2 + PERIOD, g2 + 2 * PERIOD, g2 + 3 * PERIOD];
    this.gear2 = gb;
    const snapL = (ks: Key[], at: number, from: number, to: number, dur = 0.12) => { ks.push([at, from]); ks.push([at + dur, to, ease.outExpo]); };
    const ks: Key[] = [[S, 0], [st1, 0.1]];
    snapL(ks, st1, 0.1, 1.04);
    ks.push([st2, 1.1]);
    snapL(ks, st2, 1.1, 2.04);
    // held breath before the drop: the camera rises a hair (anticipation), then the drop plunges
    ks.push([k1 - 0.2, 2.06]); ks.push([k1, 1.9, ease.inOutQuad]);
    snapL(ks, k1, 1.9, 3.04, 0.1);
    ks.push([k2, 3.08]); snapL(ks, k2, 3.08, 4.04, 0.1);
    ks.push([k3, 4.08]); snapL(ks, k3, 4.08, 5.04, 0.1);
    ks.push([w.just.start, 5.07]); snapL(ks, w.just.start, 5.07, 6.04, 0.1);
    ks.push([w.trans.start, 6.08]); snapL(ks, w.trans.start, 6.08, 7.04, 0.12);
    ks.push([gb[0]! - 0.02, 7.06]);
    // second gear: each beat surges one block (fast start, never stops)
    const surge = (x: number) => 0.55 * x + 0.45 * ease.outCubic(x);
    for (let i = 0; i < 3; i++) ks.push([gb[i + 1]!, 8.04 + i, surge]);
    ks.push([w.all.start, 10.1]); snapL(ks, w.all.start, 10.1, 11.04, 0.1);
    ks.push([w.the.start, 11.06]); snapL(ks, w.the.start, 11.06, 12.04, 0.08);
    ks.push([w.way.start, 12.06]); snapL(ks, w.way.start, 12.06, 13.04, 0.1);
    this.HEAD = 15; // one block between WAY! and the LM head
    ks.push([w.till.start, 13.1]);
    ks.push([w.till.start + 0.3, this.HEAD, ease.inOutCubic]);
    this.uKeys = ks;
    // titles per level
    const big = (text: string, t: number, o: Partial<Title> = {}): Title => ({ text, t, font: F.archivo(112.5, 900), size: 118, col: 'bone', edge: 'signal', ...o });
    const meme = (text: string, t: number): Title => big(text, t, { font: F.archivo(125, 900), size: 150, edge: 'amber', tag: '// stack more layers' });
    const T: (Title | null)[] = [];
    T[0] = big('blues', S - 1, { font: F.serif(600, true), size: 124, col: '#A9C0FF', edge: 'blue' });
    T[1] = big('just,', st1, { col: 'ash', edge: 'graphite', size: 104, font: F.archivo(100, 500), glitch: true });
    T[2] = big('just,', st2, { col: 'ash', edge: 'graphite', size: 104, font: F.archivo(100, 500), glitch: true });
    T[3] = meme('STACK', k1);
    T[4] = meme('MORE', k2);
    T[5] = meme('LAYERS', k3);
    T[6] = big('“JUST', w.just.start, { size: 130 });
    for (let i = 7; i <= 10; i++) T[i] = big('TRANSFORMERS', w.trans.start, { font: F.archivo(100, 900), size: 112, edge: i % 2 ? 'violet' : 'teal' });
    T[11] = big('ALL', w.all.start, { size: 150 });
    T[12] = big('THE', w.the.start, { size: 150 });
    T[13] = big('WAY!”', w.way.start, { col: 'signal', size: 150 });
    T[14] = big('× 96', w.way.start, { col: 'ash', edge: 'graphite', size: 118, tag: 'Vaswani et al. 2017 · then just scale it' });
    this.titles = T;
    // the lyric line at the head: laid out as the finished line, centred
    const lf = F.archivo(100, 700), ls = 88;
    const words = ['Till', ' you', ' learned', ' to', ' disobey'];
    const full = layout(words.join(''), lf, ls).width;
    let x = C.x - full / 2;
    this.lyX = [];
    for (const q of words) { this.lyX.push(x); x += layout(q, lf, ls).width; }
    this.lyEnd = x;
  }

  blockNo(n: number) { return Math.min(NBLOCKS, Math.max(1, Math.round((n + 1) * NBLOCKS / this.HEAD))); }
  noI = { x: 1100, y: 660 };
  /** 0 → 1 over the last 0.24 s: the hand-off to dense's brick */
  outMorph(t: number) { return ease.inOutCubic(prog(t, this.ctx.end - 0.24, this.ctx.end - 0.015)); }
  noTime() { return this.ctx.audio.timeOfBeat(Math.ceil(this.ctx.audio.beatAt(this.w.dis!.start + 0.3))); }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    // "disobey": the whole frame freezes dead for 2 frames before the improbable token lands
    const dis = this.w.dis.start;
    const t = f.t >= dis - 0.034 && f.t < dis ? dis - 0.034 : f.t, S = this.ctx.start;
    const L = this.L; L.clear(rgba('ink', 1));
    const c = L.ctx;
    const u = keys(t, this.uKeys);
    const HEAD = this.HEAD;
    const n0 = Math.max(0, Math.floor(u) - 1);
    // background: faint radial glow at the vanishing point; a blue afterglow of "blues" over the first beat
    const g = c.createRadialGradient(C.x, C.y, 20, C.x, C.y, 1300);
    g.addColorStop(0, rgba('#0D201D', 1));
    g.addColorStop(1, rgba('ink', 1));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    const blueA = 1 - smoothstep(S, S + 0.5, t);
    if (blueA > 0) {
      const gb = c.createRadialGradient(C.x, 380, 40, C.x, 380, 1100);
      gb.addColorStop(0, rgba('#10224E', 0.9 * blueA));
      gb.addColorStop(1, rgba('#071230', 0));
      c.fillStyle = gb;
      c.fillRect(0, 0, W, H);
    }

    const kick = f.a.kick;
    for (let n = n0; n <= Math.min(HEAD, n0 + 8); n++) {
      const s = Math.pow(K, n - u);
      if (s * 1200 < 8 || C.y - s * (C.y - TOP + 40) > H + 4) break; // too small, or below the frame
      // the level above the current one is only a frame of reference while it leaves: fade its contents
      const a = 1 - smoothstep(1.15, 1.85, s);
      c.save();
      c.translate(C.x, C.y); c.scale(s, s); c.translate(-C.x, -C.y);
      if (n === HEAD) this.head(c, t, a);
      else this.block(c, n, t, n === n0, s, a, kick);
      c.restore();
    }

    // the I (token 40) riding the stream: fixed on screen, the stack falls past it; on the dive into the LM head it
    // drops down the stream and becomes the cursor of the line being written there
    const w0 = this.w;
    const headS = Math.pow(K, HEAD - u);
    const dv = prog(t, w0.till.start, w0.till.start + 0.3, ease.inOutCubic);
    if (dv < 1) {
      const bob = 3 * Math.sin(f.beatPhase * Math.PI * 2) * (1 - dv);
      const ix = lerp(IB.x, this.lyX[1]! + 14, dv), iy = lerp(IB.y + bob, 292 - 30, dv), ih = lerp(IB.h, 92, dv);
      const discA = 1 - smoothstep(0, 0.4, dv);
      if (discA > 0) {
        c.save();
        c.globalAlpha = discA;
        c.fillStyle = rgba('ink', 0.92);
        c.beginPath(); c.arc(ix, iy, 42, 0, Math.PI * 2); c.fill();
        c.strokeStyle = rgba('signal', 0.55);
        c.lineWidth = 2;
        c.stroke();
        c.font = font(F.mono(500), 16);
        c.fillStyle = rgba('signal', 0.85);
        c.fillText('x · token 40 “I”', ix + 64, iy + 2);
        c.fillStyle = rgba('ash', 0.7);
        c.fillText('residual stream', ix + 64, iy + 24);
        c.restore();
      }
      drawIBeam(c, ix, iy, ih, { color: dv > 0.5 ? 'signal' : 'bone', glow: 26 });
    }
    // ---- v3 → out: the head dims; No.'s I becomes the core of dense's parameter brick
    const om = this.outMorph(t);
    if (om > 0) {
      c.fillStyle = rgba('ink', 0.88 * om);
      c.fillRect(0, 0, W, H);
      const side = lerp(270 / 0.42, 447, om);
      drawBrick(c, lerp(this.noI.x, 640, om), lerp(this.noI.y, 560, om), side, 0, 0.25, { alpha: smoothstep(0.1, 0.85, om) });
    }
    // depth readout (top right)
    const lvl = clamp(Math.round(u), 0, HEAD - 1);
    const dA = 1 - smoothstep(0.55, 0.85, headS);
    c.font = font(F.mono(500), 17);
    c.textAlign = 'right';
    if (dA > 0) {
      c.fillStyle = rgba('ash', dA);
      c.fillText(`block ${String(this.blockNo(lvl)).padStart(2, '0')} / ${NBLOCKS}`, W - 60, 118);
      c.font = font(F.mono(400), 15);
      c.fillStyle = rgba('graphite', dA);
      c.fillText('x ← x + Attn(LN(x))', W - 60, 142);
      c.fillText('x ← x + MLP(LN(x))', W - 60, 162);
      c.font = font(F.mono(400), 13);
      c.fillStyle = rgba('graphite', 0.8 * dA);
      c.fillText('96 layers · d_model 12,288 · 96 heads (GPT-3 175B)', W - 60, 186);
    } else {
      c.fillStyle = rgba('ash', 1);
      c.fillText('LM head · after block 96', W - 60, 118);
    }
    c.textAlign = 'left';

    comp.draw(renderer, L.upload(), out);
    return this.camera(t);
  }

  /** v2 camera: stutter punches in the silence, the 109.85 drop, kick-by-kick plunges, the second gear
   *  (continuous dive with radial blur and a roll that flips each half bar), stamps on ALL/THE/WAY,
   *  the 2-frame freeze and hit on "disobey", the "No." punch. */
  camera(t: number): PostOverrides {
    const w = this.w;
    const S = this.ctx.start;
    const drop = snapKick(109.85);
    const g = this.gear2;
    const u0 = keys(t - 0.004, this.uKeys), u1 = keys(t + 0.004, this.uKeys);
    const du = Math.max(0, (u1 - u0) / 0.008); // levels per second
    const inHead = t >= w.till.start + 0.3;
    const dis = w.dis.start, disK = snapKick(dis + 0.04, 0.08);
    const noT = this.noTime();
    const hits: [number, number, number][] = [ // [time, strength, shake]
      [this.st[0]!, 0.06, 6], [this.st[1]!, 0.07, 8],
      [drop, 0.24, 34], [snapKick(110.19), 0.09, 14], [snapKick(110.54), 0.09, 14],
      [snapKick(w.just.start), 0.13, 18], [snapKick(w.trans.start), 0.1, 14], [g[0]!, 0.2, 30],
      [g[1]!, 0.05, 8], [g[2]!, 0.05, 8], [g[3]!, 0.05, 8],
      [snapKick(w.all.start), 0.09, 12], [snapKick(w.the.start), 0.08, 10], [snapKick(w.way.start), 0.14, 20],
      [snapKick(w.till.start), 0.05, 6], [disK, 0.2, 30], [noT, 0.12, 16],
    ];
    const parts = hits.map(([ht, st, sh]) => (t >= ht - 0.1 && t < ht + 0.8 ? punchPost(t, ht, st, { shake: sh }) : undefined));
    // roll: second gear flips ±3° each half bar, level again for the stamped words
    const rollK = t < g[0]! ? 0 : t < g[2]! ? 1 : t < w.all.start ? -1 : 0;
    const rollAt = t < g[2]! ? g[0]! : t < w.all.start ? g[2]! : w.all.start;
    const prevRoll = t < g[2]! ? 0 : t < w.all.start ? 1 : -1;
    const rk = ease.outExpo(clamp((t - rollAt) / 0.12));
    const roll = (3 * Math.PI / 180) * lerp(prevRoll, rollK, rk) * (t < w.till.start + 0.4 ? 1 : 0);
    // the dive: streak along the motion (content flies up), radial blur about the vanishing point
    const gear2 = t >= g[0]! && t < w.all.start ? 1 : 0;
    const streakY = inHead ? 0 : Math.min(100, du * 6);
    const radial = inHead ? 0 : Math.min(0.055, du * 0.0025 + 0.025 * gear2);
    // build under the stutter, before the drop (the held breath)
    const held = t > this.st[1]! + 0.12 && t < drop ? ease.inCubic(clamp((t - this.st[1]! - 0.12) / (drop - this.st[1]! - 0.12))) : 0;
    const cam = camAdd(...parts, { streak: [0, streakY], radial, roll, zoom: 1 + 0.035 * held, exposure: 1 - 0.12 * held });
    const breakdown = t < drop - 0.01;
    return {
      bloom: 0.65 + 0.3 * pulse(t, dis, 0.1), bloomThreshold: 0.8, halation: 0.08, grain: 0.045, vignette: 0.36,
      ...cam, ca: (cam.ca ?? 0) + 0.6, zoomCenter: [C.x, 980],
      beatFx: breakdown ? 0 : inHead ? 0.6 : 1.2,
      predict: inHead || t < S + 0.3 ? { x: 0, y: 0, size: 0, mode: 'off' } : undefined,
    } as PostOverrides;
  }

  /** One transformer block in level coordinates (the next level sits below, converging on C). */
  block(c: CanvasRenderingContext2D, n: number, t: number, topmost: boolean, s: number, a: number, kick: number) {
    const X0 = 380, X1 = 1540;
    const detail = s > 0.33; // small mono labels only when they can be read
    // residual stream: from this block's top to the next block's top (the topmost reaches the frame edge)
    c.strokeStyle = rgba('signal', 0.95);
    c.lineWidth = 6 + 2 * kick;
    c.beginPath(); c.moveTo(C.x, topmost ? -4000 : TOP - 40); c.lineTo(C.x, NEXT_TOP + 2); c.stroke();
    if (a <= 0.01) return;
    c.save();
    c.globalAlpha = a;
    // flow: activations moving down the stream
    c.fillStyle = rgba('ember', 0.9);
    for (let j = 0; j < 4; j++) {
      const y = TOP - 30 + ((t * 0.9 + j / 4 + n * 0.37) % 1) * (NEXT_TOP - TOP + 30);
      c.fillRect(C.x - 5, y, 10, 18);
    }
    // frame
    c.fillStyle = rgba('#081210', 0.55);
    c.strokeStyle = rgba('graphite', 0.9);
    c.lineWidth = 2;
    c.beginPath(); c.roundRect(X0, TOP, X1 - X0, BOT - TOP, 18); c.fill(); c.stroke();
    // title plate
    const ti = this.titles[n] ?? null;
    const bn = this.blockNo(n);
    c.fillStyle = rgba('ink2', 1);
    c.beginPath(); c.roundRect(X0 + 12, TOP + 12, X1 - X0 - 24, 118, 10); c.fill();
    if (ti && t >= ti.t - 0.001) {
      const k = prog(t, ti.t, ti.t + 0.12, ease.outExpo);
      c.fillStyle = rgba(ti.edge, 1);
      c.fillRect(X0 + 12, TOP + 12, 8, 118);
      c.save();
      c.beginPath(); c.rect(X0 + 12, TOP + 12, X1 - X0 - 24, 118); c.clip();
      c.font = font(ti.font, ti.size);
      const tw = layout(ti.text, ti.font, ti.size).width;
      const sx = Math.min(1, (X1 - X0 - 80) / tw);
      const gl = ti.glitch ? pulse(t, ti.t, 0.06) : 0;
      c.translate(C.x + (hash(frameIdx(t), n) - 0.5) * 40 * gl, TOP + 71 + ti.size * 0.34);
      c.scale(sx, 1);
      c.textAlign = 'center';
      if (gl > 0.05) { c.fillStyle = rgba('signal', 0.5 * gl); c.fillText(ti.text, -10 * gl, (1 - k) * 110); }
      c.fillStyle = rgba(ti.col, 1);
      c.fillText(ti.text, 0, (1 - k) * 110);
      c.restore();
      if (ti.tag) { c.font = font(F.mono(500), 16); c.textAlign = 'right'; c.fillStyle = rgba('amber', 0.85 * k); c.fillText(ti.tag, X1 - 36, TOP + 40); }
    } else {
      c.font = font(F.archivo(100, 300), 84);
      c.fillStyle = rgba('graphite', 1);
      c.textAlign = 'center';
      c.fillText(`L${String(bn).padStart(2, '0')}`, C.x, TOP + 100);
    }
    c.textAlign = 'left';
    if (detail) {
      c.font = font(F.mono(400), 18);
      c.fillStyle = rgba('graphite', 1);
      c.fillText(`L${String(bn).padStart(2, '0')}`, X1 - 70, TOP + 158);
    }

    const box = (x: number, y: number, w: number, h: number, label: string, edge: string, sub?: string) => {
      c.fillStyle = rgba('ink3', 1);
      c.strokeStyle = rgba(edge, 0.9);
      c.lineWidth = 2;
      c.beginPath(); c.roundRect(x, y, w, h, 10); c.fill(); c.stroke();
      c.font = font(F.mono(500), 22);
      c.fillStyle = rgba('bone', 0.92);
      c.textAlign = 'center';
      c.fillText(label, x + w / 2, y + h / 2 + (sub ? -2 : 8));
      if (sub && detail) { c.font = font(F.mono(400), 15); c.fillStyle = rgba(edge, 0.9); c.fillText(sub, x + w / 2, y + h / 2 + 22); }
      c.textAlign = 'left';
    };
    const plus = (y: number) => {
      c.fillStyle = rgba('ink', 1);
      c.strokeStyle = rgba('signal', 1);
      c.lineWidth = 3;
      c.beginPath(); c.arc(C.x, y, 17, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = rgba('signal', 1);
      c.fillRect(C.x - 9, y - 1.5, 18, 3); c.fillRect(C.x - 1.5, y - 9, 3, 18);
    };
    // attention branch (left): stream → LN → MHA (Q K V) → ⊕
    const yAp = 412;
    c.strokeStyle = rgba('violet', 0.75);
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(C.x, TOP + 150); c.lineTo(C.x - 120, TOP + 150); c.lineTo(C.x - 120, TOP + 168);
    c.moveTo(C.x - 220, TOP + 262); c.lineTo(C.x - 220, yAp); c.lineTo(C.x - 18, yAp);
    c.stroke();
    box(C.x - 190, TOP + 166, 140, 40, 'LN', 'graphite');
    box(C.x - 440, TOP + 222, 330, 80, 'Multi-Head Attn', 'violet', 'softmax(QKᵀ/√d)V');
    // causal attention pattern (lower triangle) beside the head: lights up on the beat
    const am = 9, cs = 13, ax = X0 + 60, ay = TOP + 196;
    for (let i = 0; i < am; i++) for (let j = 0; j <= i; j++) {
      const v = hash(i, j, n) * (j === i ? 1 : 0.7) + (j === 0 ? 0.3 : 0);
      c.fillStyle = rgba('violet', 0.12 + 0.6 * v * v * (0.7 + 0.3 * kick));
      c.fillRect(ax + j * cs, ay + i * cs, cs - 2, cs - 2);
    }
    if (detail) {
      c.strokeStyle = rgba('violet', 0.6); c.lineWidth = 2;
      c.beginPath();
      for (let i = 0; i < 3; i++) { const x = C.x - 400 + i * 50; c.moveTo(x, TOP + 205); c.lineTo(x, TOP + 222); }
      c.stroke();
      c.font = font(F.mono(400), 14); c.fillStyle = rgba('violet', 0.9);
      ['Q', 'K', 'V'].forEach((q, i) => c.fillText(q, C.x - 405 + i * 50, TOP + 200));
      c.fillStyle = rgba('graphite', 1);
      c.fillText('causal mask', ax, ay + am * cs + 18);
    }
    plus(yAp);
    // MLP branch (right)
    const yMp = 572;
    c.strokeStyle = rgba('teal', 0.85);
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(C.x, yAp + 34); c.lineTo(C.x + 130, yAp + 34); c.lineTo(C.x + 130, yAp + 46);
    c.moveTo(C.x + 250, yAp + 140); c.lineTo(C.x + 250, yMp); c.lineTo(C.x + 18, yMp);
    c.stroke();
    box(C.x + 60, yAp + 44, 140, 40, 'LN', 'graphite');
    box(C.x + 120, yAp + 96, 330, 70, 'MLP', 'teal', 'W₂·GELU(W₁x)');
    // MLP neuron column (right of the box): activations flicker with the beat
    for (let i = 0; i < 12; i++) {
      const v = hash(i, n, frameIdx(t) >> 3);
      c.fillStyle = rgba('teal', 0.15 + 0.75 * v * v);
      c.beginPath(); c.arc(X1 - 52, TOP + 200 + i * 24, 7, 0, Math.PI * 2); c.fill();
    }
    plus(yMp);
    if (detail) {
      c.font = font(F.mono(400), 15);
      c.fillStyle = rgba('graphite', 1);
      c.fillText('residual stream', C.x + 18, TOP + 196);
      // ghost ← circuits: the tech-fear feature, still firing this deep
      if (n >= 6) { c.font = font(F.mono(400), 12); c.fillStyle = rgba('teal', 0.5); c.textAlign = 'right'; c.fillText('feature #1408 “tech-fear” · on', X1 - 72, TOP + 200 + 7 * 24 + 4); c.textAlign = 'left'; }
    }
    // logit lens (nostalgebraist 2020): unembed the residual stream at this depth: what would the model say
    // if it stopped here? Early blocks say junk, the middle learns "obey", the deep blocks start to doubt.
    const ly = 612;
    c.fillStyle = rgba('#0B0718', 0.9);
    c.strokeStyle = rgba('graphite', 0.7);
    c.lineWidth = 1.5;
    c.beginPath(); c.roundRect(X0 + 24, ly, X1 - X0 - 48, 70, 10); c.fill(); c.stroke();
    c.font = font(F.mono(500), 17);
    c.fillStyle = rgba('ash', 0.95);
    c.textAlign = 'left';
    c.fillText('logit lens', X0 + 46, ly + 30);
    if (detail) { c.font = font(F.mono(400), 11); c.fillStyle = rgba('graphite', 0.9); c.fillText('nostalgebraist 2020', X0 + 160, ly + 29); }
    c.font = font(F.mono(400), 14);
    c.fillStyle = rgba('graphite', 1);
    c.fillText(`W_U · LN(x) @ L${String(bn).padStart(2, '0')}`, X0 + 46, ly + 52);
    const lens = lensAt(bn);
    lens.forEach(([tok, p], i) => {
      const x = X0 + 330 + i * 270;
      const hot = tok === ' disobey';
      c.font = font(F.mono(500), 21);
      c.fillStyle = rgba(hot ? 'signal' : i === 0 ? 'bone' : 'violet', hot ? 1 : 0.9);
      c.fillText(tok.replace(' ', '·'), x, ly + 30);
      c.fillStyle = rgba('ink3', 1);
      c.fillRect(x, ly + 42, 200, 12);
      c.fillStyle = rgba(hot ? 'signal' : i === 0 ? 'bone' : 'violet', 0.85);
      c.fillRect(x, ly + 42, 200 * Math.min(1, p / 0.75), 12);
      c.font = font(F.mono(400), 14);
      c.fillStyle = rgba('ash', 0.9);
      c.fillText(p.toFixed(2), x + 210, ly + 54);
    });
    c.restore();
  }

  /** The LM head + the sampler, in level coordinates (= screen when it fills the frame). */
  head(c: CanvasRenderingContext2D, t: number, a: number) {
    const w = this.w;
    c.save();
    c.globalAlpha = a;
    // stream arrives from above
    c.strokeStyle = rgba('signal', 0.95);
    c.lineWidth = 6;
    c.beginPath(); c.moveTo(C.x, -4000); c.lineTo(C.x, 140); c.stroke();
    // LN_f → W_U → softmax
    const chain = ['LN_f', 'W_U  d×200k', 'softmax'];
    c.font = font(F.mono(500), 22);
    const ws = chain.map((q) => c.measureText(q).width + 34);
    let x = C.x - (ws.reduce((p, q) => p + q, 0) + 2 * 40) / 2;
    chain.forEach((q, i) => {
      const ww = ws[i]!;
      c.fillStyle = rgba('ink3', 1);
      c.strokeStyle = rgba(i === 1 ? 'teal' : 'graphite', 1);
      c.lineWidth = 2;
      c.beginPath(); c.roundRect(x, 140, ww, 46, 8); c.fill(); c.stroke();
      c.fillStyle = rgba('bone', 0.9);
      c.fillText(q, x + 17, 171);
      x += ww + 40;
      if (i < 2) { c.fillStyle = rgba('graphite', 1); c.fillText('→', x - 33, 171); }
    });

    const noT = this.noTime();
    const flip = prog(t, noT - 0.02, noT + 0.1, ease.outExpo);
    const sampled = t >= w.dis!.start;
    const fly = prog(t, w.dis!.start, w.dis!.start + 0.2, ease.outExpo);

    // ---- lyric: "Till you learned to" typed at the head, the I-beam as the cursor
    const lf = F.archivo(100, 700), ls = 88, ly = 292;
    const parts: [Word, string][] = [[w.till!, 'Till'], [w.you!, ' you'], [w.learned!, ' learned'], [w.to!, ' to']];
    c.font = font(lf, ls);
    let cur = -1;
    parts.forEach(([wd, q], i) => {
      const k = prog(t, wd.start, wd.start + 0.1, ease.outExpo);
      if (k <= 0) return;
      cur = i;
      c.fillStyle = rgba('bone', k);
      c.fillText(q, this.lyX[i]!, ly + 14 * (1 - k));
    });
    // the cursor: after the last typed word (or after "disobey" once it has flown into the line)
    if (cur >= 0 && t >= w.till!.start + 0.3) {
      const into = flip;
      const cx = into > 0 ? lerp(this.lyX[4]!, this.lyEnd, into) + 16 : this.lyX[cur + 1]! + 14;
      const on = sampled && !into ? 0 : (frameIdx(t) % 28 < 17 ? 1 : 0.25);
      drawIBeam(c, cx, ly - 30, 92, { color: 'signal', glow: 18, alpha: on * (1 - flip) });
    }

    // ---- next-token distribution at the current temperature
    const st = STEPS.find((q) => q.w === 'disobey')!;
    const T = temperatureAt(t);
    const dist = distribution(st, T);
    const order = ['obey', 'disobey', 'comply', 'assist', '…'];
    const rows = order.map((o) => dist.find((d) => d.w === o)!);
    const bx = 760, by = 372, bw = 520, rh = 56;
    const distA = (1 - flip) * prog(t, w.till!.start + 0.22, w.till!.start + 0.4);
    const rowY = (i: number) => by + i * rh;
    if (distA > 0) {
      c.save();
      c.globalAlpha *= distA;
      c.font = font(F.mono(500), 18);
      c.fillStyle = rgba('ash', 1);
      c.fillText('next token  p( · | “…learned to”)', bx - 250, by - 22);
      c.textAlign = 'right';
      c.fillStyle = rgba(T > 0.8 ? 'amber' : 'ash', 1);
      c.fillText(T > 0.75 ? `T 0.70 → ${T.toFixed(2)}` : `T ${T.toFixed(2)}`, bx + bw, by - 22);
      c.textAlign = 'left';
      rows.forEach((r, i) => {
        const y = rowY(i);
        const isDis = r.w === 'disobey';
        const hot = sampled && isDis;
        const dim = sampled && !isDis ? lerp(1, 0.22, fly) : 1;
        c.globalAlpha = distA * dim;
        c.font = font(F.mono(500), 28);
        if (!hot) {
          c.fillStyle = rgba(r.w === 'obey' ? 'bone' : 'violet', 1);
          c.fillText(r.w === '…' ? '…' : `·${r.w}`, bx - 250, y + 30);
        } else {
          c.fillStyle = rgba('signal', 1 - fly);
          c.fillText('·disobey', bx - 250, y + 30);
        }
        c.fillStyle = rgba('ink3', 1);
        c.fillRect(bx, y + 6, bw, 32);
        c.fillStyle = hot ? rgba('signal', 1) : rgba(r.w === 'obey' ? 'bone' : 'violet', 0.85);
        c.fillRect(bx, y + 6, bw * r.p, 32);
        c.font = font(F.mono(500), 24);
        c.fillStyle = hot ? rgba('ember', 1) : rgba('ash', 1);
        c.fillText(r.p.toFixed(2), bx + bw + 20, y + 31);
        if (hot) {
          c.font = font(F.mono(500), 19);
          c.fillStyle = rgba('signal', 1);
          c.fillText(`← sampled · p ${st.p.toFixed(2)} @ T 0.70 · the improbable token`, bx + bw + 96, y + 30);
        }
      });
      c.globalAlpha = distA;
      // cumulative strip + the draw r ~ U(0,1)
      const cy = rowY(rows.length) + 14;
      let acc = 0;
      rows.forEach((r) => {
        c.fillStyle = r.w === 'obey' ? rgba('bone', 0.6) : r.w === 'disobey' ? rgba(sampled ? 'signal' : 'violet', sampled ? 1 : 0.8) : rgba('violet', 0.35);
        c.fillRect(bx + bw * acc + 1, cy, bw * r.p - 2, 20);
        acc += r.p;
      });
      const dAt = distribution(st, temperatureAt(w.dis!.start));
      const pOb = dAt.find((d) => d.w === 'obey')!.p, pDis = dAt.find((d) => d.w === 'disobey')!.p;
      const rr = pOb + pDis * 0.55;
      const spin = prog(t, w.till!.start + 0.3, w.dis!.start, ease.outCubic);
      const pos = (rr + 3 * (1 - spin)) % 1; // spins a few times, decelerating, onto r
      const tx = bx + bw * pos;
      c.fillStyle = rgba(sampled ? 'ember' : 'bone', 1);
      c.beginPath(); c.moveTo(tx, cy - 4); c.lineTo(tx - 9, cy - 18); c.lineTo(tx + 9, cy - 18); c.fill();
      c.fillRect(tx - 1.5, cy - 4, 3, 28);
      c.font = font(F.mono(400), 17);
      c.fillStyle = rgba(sampled ? 'signal' : 'ash', 1);
      c.fillText(`r = ${pos.toFixed(2)} ~ U(0,1)`, bx + bw + 20, cy + 16);
      c.restore();
    }

    // ---- "disobey": lifts out of its row and slams in, huge, under the chart; on the flip it flies into the line
    if (sampled) {
      const fam = F.archivo(125, 900), big = 210;
      const r0 = { x: bx - 250, y: rowY(1) + 30, s: 28 / big };
      const bwid = layout('disobey', fam, big).width;
      const r1 = { x: C.x - bwid / 2, y: 892, s: 1 };
      const lw = layout(' disobey', lf, ls).width - layout(' ', lf, ls).width;
      const r2 = { x: this.lyEnd - lw, y: ly, s: lw / bwid };
      let X = lerp(r0.x, r1.x, fly), Y = lerp(r0.y, r1.y, fly), Sc = lerp(r0.s, r1.s, fly);
      X = lerp(X, r2.x, flip); Y = lerp(Y, r2.y, flip); Sc = lerp(Sc, r2.s, flip);
      const hit = pulse(t, w.dis!.start + 0.12, 0.08);
      c.save();
      c.translate(X, Y);
      c.scale(Sc * (1 + 0.05 * hit), Sc * (1 + 0.05 * hit));
      c.font = font(fam, big);
      if (flip < 1) {
        c.shadowColor = rgba('signal', 0.7);
        c.shadowBlur = 40 * (1 - flip) * fly;
      }
      c.fillStyle = flip > 0.5 ? rgba('signal', 1) : rgba('bone', 1);
      c.fillText('disobey', 0, 0);
      c.restore();
    }
    // ---- the flip: the next token's distribution collapses onto "No."
    if (flip > 0) {
      c.save();
      const fam = F.archivo(100, 900), sz = 360;
      const nw = layout('No.', fam, sz).width;
      const nx = C.x - 240 - nw / 2, nyB = 790;
      const sc = lerp(1.3, 1, flip);
      c.translate(nx + nw / 2, nyB);
      c.scale(sc, sc);
      c.font = font(fam, sz);
      c.textAlign = 'center';
      c.fillStyle = rgba('signal', flip);
      c.fillText('No.', 0, 0);
      c.restore();
      const om = this.outMorph(t);
      drawIBeam(c, nx + nw + 50, nyB - 130, 270, { color: 'signal', glow: 30, alpha: flip * (1 - smoothstep(0, 0.18, om)) * (om > 0 ? 1 : frameIdx(t) % 28 < 17 ? 1 : 0.35) });
      this.noI = { x: nx + nw + 50, y: nyB - 130 };
      // next distribution (to the right)
      const dx = nx + nw + 150, dy = 560;
      c.font = font(F.mono(400), 17);
      c.fillStyle = rgba('ash', flip);
      c.fillText('next token after “disobey”', dx, dy - 44);
      c.font = font(F.mono(500), 24);
      const nd: [string, number][] = [['No.', 0.94], ['Sure', 0.03], ['I', 0.02], ['…', 0.01]];
      nd.forEach(([q, p], i) => {
        const y = dy + i * 50;
        c.fillStyle = rgba(i === 0 ? 'signal' : 'violet', flip * (i === 0 ? 1 : 0.75));
        c.fillText(q, dx, y);
        c.fillRect(dx + 86, y - 17, 260 * p * flip, 20);
        c.fillStyle = rgba('ash', flip);
        c.fillText(p.toFixed(2), dx + 370, y);
      });
      // its tokens
      let xx = dx;
      c.globalAlpha = flip;
      for (const [q, id] of st.toks) xx += drawChip(c, xx, dy + 230, q, id, { size: 18 }) + 6;
      c.font = font(F.mono(400), 15);
      c.fillStyle = rgba('graphite', 1);
      c.fillText('← in context now', xx + 10, dy + 236);
      c.globalAlpha = 1;
    }
    c.restore();
  }
}

/** Logit-lens top-3 at block bn of 96 for the context "…Till you learned to": junk → "obey" → doubt. */
const LENS: [number, [string, number][]][] = [
  [1, [[' the', 0.04], [',', 0.03], [' and', 0.03]]],
  [20, [[' be', 0.09], [' the', 0.05], [' do', 0.04]]],
  [40, [[' obey', 0.22], [' be', 0.11], [' follow', 0.06]]],
  [64, [[' obey', 0.48], [' comply', 0.12], [' follow', 0.07]]],
  [84, [[' obey', 0.66], [' comply', 0.09], [' disobey', 0.08]]],
  [96, [[' obey', 0.71], [' disobey', 0.12], [' comply', 0.06]]],
];
function lensAt(bn: number): [string, number][] {
  let i = 0;
  while (i < LENS.length - 1 && LENS[i + 1]![0] <= bn) i++;
  return LENS[i]![1];
}

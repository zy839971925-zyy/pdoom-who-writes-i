// 30 · CLIPS (97.14 – 98.96) "as paperclips fill the room". Degenerate repetition: with repetition_penalty = 1.0
// the sampler falls into a loop; the context fills with " paperclips paperclips paperclips…" (every rival is the
// same token too). The I-beam types faster and faster; then each repeated word's underline curls up into a wire
// paperclip, and on "fill" the clips pile into the frame until nothing else is left ("room" lands in killswitch).
// v2 (breakdown): no beat layer; the scene opens on the 97.13 downbeat kick (punch), the pile lands in 16th-note
// steps (stop-motion, not a pour), "fill" punches on its kick; the panel names the meme: the paperclip maximizer.
// v3 (WP-6): in ← hook3: the floor axis rises into the stream's underline and the evicted I lying on that floor
// stands up and flies into the cursor's slot (phosphor trail). Ghost: the broken I (token 40) deep in the back pile.
// The landing front-pile clips are drawn on the GPU (perf); a dark band under the burned-in subtitle (98.8 s fix).
// Flash on the fill kick (registry). No in-scene zh (user change 2026-12-22: only the burned-in subtitle).
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font, layout, type TextLayout } from '../engine/type';
import { clamp, ease, lerp, prog, smoothstep, hash, pulse, TAU } from '../engine/util';
import type { Word } from '../engine/lyrics';
import { drawIBeam } from '../kit/ibeam';
import { STEPS } from '../kit/decode';
import { drawClip, clipSegs, drawBrokenI } from './clips-wire';
import { phosphorTrail } from '../kit/phosphor';
import { LineBatch } from '../engine/lines';
import { LIN } from '../engine/palette';
const INK_LIN = LIN.ink;
import { PERIOD, BEATS, punch, snapKick, hitShake } from '../kit/camera';

const ROW0 = 168, ROWH = 36, ROWS = 23, X0 = 96, MONO = 22;
const IN_DUR = 0.24;
interface Tok { text: string; x: number; y: number; w: number; tA: number; tB: number; rot: number; prefix: boolean }
interface Pile { x: number; y: number; len: number; rot: number; t0: number; tint: 'steel' | 'signal' | 'dim'; fall: number }

export default class Clips extends Scene {
  L = new Layer2D();
  /** everything drawn over the stream's clips (perf: the stream's clips are drawn on the GPU, between L and U) */
  U = new Layer2D();
  lb = new LineBatch(420 * 96 * 3 + 64, { screen2D: true, blend: 'normal' });
  /** v3 perf: the front pile's clips in flight (landing), on the GPU over U */
  lb2 = new LineBatch(60 * 96 * 3 + 64, { screen2D: true, blend: 'normal' });
  /**
   * perf: the landed part of each half of the pile, cached. Pile clips land in index order (t0 rises with the
   * index), so the clips at rest at time t are a prefix; the cache holds the first `m` of them drawn in order
   * and is rebuilt from scratch whenever a frame needs fewer (out-of-order renders). Drawing the cache equals
   * drawing those clips (source-over is associative), so a frame stays a pure function of t.
   */
  pileCache = [{ L: new Layer2D(), m: 0, idx: [] as number[] }, { L: new Layer2D(), m: 0, idx: [] as number[] }];
  w!: { as: Word; paper: Word; fill: Word; the: Word; room: Word };
  toks: Tok[] = [];
  pile: Pile[] = [];
  bigPaper!: TextLayout;
  bigFill!: TextLayout;
  override init() {
    const l = this.ctx.lyrics.get('as paperclips fill');
    const [as, paper, fill, the, room] = l.words as Word[];
    this.w = { as: as!, paper: paper!, fill: fill!, the: the!, room: room! };
    // --- the context stream: previous line, then the loop
    const c = this.L.ctx;
    c.font = font(F.mono(500), MONO);
    const cw = c.measureText('0').width;
    // the context so far (the window is full: the song's last ~50 words), then "as"
    const before = STEPS.filter((s) => s.start < as!.start - 0.01).slice(-400);
    const prev = before.map((s) => s.w).concat(['as']);
    const prevT = before.map((s) => s.start).concat([as!.start]);
    let x = X0, row = 0;
    const push = (text: string, tA: number, prefix: boolean) => {
      const w = (text.length + 1) * cw;
      if (x + w > W - 90) { x = X0; row++; }
      this.toks.push({ text, x, y: ROW0 + row * ROWH, w, tA, tB: 0, rot: 0, prefix });
      x += w;
    };
    prev.forEach((s, i) => push(s, prevT[i]!, true));
    const t0 = paper!.start, dur = 0.8;
    const N = 300;
    for (let i = 0; i < N; i++) {
      const tA = t0 + dur * Math.pow(i / N, 1 / 2.1);
      push('paperclips', tA, false);
      if (row >= ROWS) { this.toks.pop(); break; }
    }
    // the bend wave: radiates from the head of the stream's first word, top-left → bottom-right
    const bend0 = paper!.start + 0.42;
    for (const tk of this.toks) {
      const d = Math.hypot(tk.x - X0, (tk.y - ROW0) * 1.6) / 2100;
      tk.tB = bend0 + 0.42 * d + 0.05 * hash(tk.x, tk.y, 3);
      tk.rot = (hash(tk.x, tk.y, 7) - 0.5) * 0.6;
    }
    // --- the pile that fills the room on "fill"
    const fT = fill!.start, eT = this.ctx.end;
    const NP = 170;
    for (let i = 0; i < NP; i++) {
      const k = i / NP;
      const raw = fT - 0.04 + (eT - fT - 0.02) * Math.pow(k, 0.85);
      const s16 = PERIOD / 4, g0 = BEATS.beats[0]!;
      const t0p = Math.min(eT - 0.03, g0 + Math.round((raw - g0) / s16) * s16); // lands on the 16th grid
      const len = lerp(170, 720, Math.pow(hash(i, 11), 1.6)) * lerp(0.8, 1.25, k);
      this.pile.push({
        x: hash(i, 1) * (W + 200) - 100,
        y: lerp(H + 40, -40, Math.pow(hash(i, 2), 0.8)),
        len, rot: (hash(i, 3) - 0.5) * 2.4,
        t0: t0p,
        tint: hash(i, 4) < 0.07 ? 'signal' : hash(i, 4) < 0.25 ? 'dim' : 'steel',
        fall: 260 + 380 * hash(i, 5),
      });
    }
    this.bigPaper = layout('paperclips', F.archivo(112, 900), 200, -2);
    this.bigFill = layout('fill', F.archivo(125, 900), 340, -4);
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, S = this.ctx.start, E = this.ctx.end;
    const L = this.L; L.clear(rgba('ink', 1));
    let c = L.ctx;
    const { as, paper, fill, the } = this.w;

    // camera: a push on "fill" (the room shrinks around the clips)
    const push = prog(t, fill.start, E, ease.outCubic);
    // opens close on the I-beam at the end of the context, pulls out as the loop floods the window
    const open = prog(t, paper.start, paper.start + 0.5, ease.inOutCubic);
    const headTok = this.toks.filter((x) => x.prefix).pop()!;
    const fx = lerp(headTok.x + headTok.w - 250, W / 2, open), fy = lerp(headTok.y - 60, H / 2 + 40, open);
    const Z = lerp(2.2, 1, open) * (1 + 0.55 * push + 0.05 * pulse(t, fill.start, 0.08)) * (1 + 0.04 * prog(t, S, paper.start));
    const shakeK = 0;
    c.save();
    c.translate(W / 2, H / 2);
    c.scale(Z, Z);
    c.translate(-fx, -fy + 40 * push);

    // background: faint cell grid of the context window
    c.strokeStyle = rgba('ink3', 0.55);
    c.lineWidth = 1;
    c.beginPath();
    for (let r = 0; r <= ROWS; r++) { const y = ROW0 - ROWH / 2 - 2 + r * ROWH; c.moveTo(X0 - 20, y); c.lineTo(W - 80, y); }
    c.stroke();

    // --- the context stream
    c.font = font(F.mono(500), MONO);
    c.textBaseline = 'middle';
    let head: Tok | null = null;
    const lb = this.lb; lb.clear();
    const cam = { z: Z, cx: fx, cy: fy - 40 * push, w: W, h: H };
    for (const tk of this.toks) {
      if (t < tk.tA) continue;
      head = tk;
      // v3 perf: cull tokens off screen (opening close-up at Z 2.2, the push on "fill")
      { const qx = (tk.x + tk.w / 2 - cam.cx) * Z + W / 2, qy = (tk.y - cam.cy) * Z + H / 2, rr = tk.w * Z + 60;
        if (qx < -rr || qx > W + rr || qy < -rr - 40 * Z || qy > H + rr + 40 * Z) continue; }
      const age = t - tk.tA;
      const b = prog(t, tk.tB, tk.tB + 0.22, ease.outBack);
      const textA = tk.prefix ? 1 - 0.55 * smoothstep(tk.tB - 0.06, tk.tB + 0.1, t) : 1 - smoothstep(tk.tB - 0.06, tk.tB + 0.05, t);
      if (textA > 0.01) {
        const hot = clamp(1 - age / 0.25);
        c.globalAlpha = textA;
        c.fillStyle = tk.prefix ? rgba('ash', 0.55) : hot > 0 ? rgba(hot > 0.5 ? 'ember' : 'signal', 1) : rgba('ash', 0.8);
        c.fillText(tk.text, tk.x, tk.y);
        c.globalAlpha = 1;
      }
      if (!tk.prefix && t > tk.tB - 0.08) {
        const cx = tk.x + (tk.w - 13) / 2, cy = tk.y + 4;
        const und = prog(t, tk.tB - 0.08, tk.tB, ease.outCubic);
        const fallY = push * 30 * hash(tk.x, tk.y, 9);
        // v3 perf: cull wires off screen (the push on "fill" throws most of them out of frame)
        const scx = (cx - cam.cx) * Z + W / 2, scy = (cy + fallY - cam.cy) * Z + H / 2, rr = tk.w * Z;
        if (scx < -rr || scx > W + rr || scy < -rr || scy > H + rr) continue;
        clipSegs(lb, cx, cy + fallY, tk.w * 0.86, tk.rot * b + push * (hash(tk.x, 5) - 0.5) * 0.6, { bend: b, reveal: b > 0.01 ? 1 : und, lw: 3.2, light: 0.8 + 0.2 * hash(tk.x, tk.y), tint: hash(tk.x, tk.y, 2) < 0.06 ? 'signal' : 'steel', noShadow: true, maxPts: 40 }, cam);
      }
    }
    // the I-beam at the head of the stream (until the wave reaches it); v3: in the first 0.24 s it is still flying
    // in from hook3's floor (drawn in screen space below), so the slot stays empty until it lands
    if (head && t >= S + IN_DUR) {
      const ix = head.x + head.w - 4, iy = head.y;
      const a = 1 - smoothstep(fill.start - 0.05, fill.start + 0.1, t);
      if (a > 0) drawIBeam(c, ix, iy, 34, { color: 'signal', glow: 18, alpha: a });
    }
    c.restore();
    comp.draw(renderer, L.upload(), out);
    lb.render(renderer, out);
    this.U.clear();
    c = this.U.ctx;

    // keep the decode readout's corner clean: the stream fades out toward the top edge
    const topG = c.createLinearGradient(0, 0, 0, 132);
    topG.addColorStop(0, rgba('ink', 1));
    topG.addColorStop(0.55, rgba('ink', 0.85));
    topG.addColorStop(1, rgba('ink', 0));
    c.fillStyle = topG;
    c.fillRect(0, 0, W, 132);

    // --- v3 in ← hook3: the floor axis rises into the head token's underline, the evicted I flies into its slot
    if (t < S + IN_DUR + 0.02) this.inFromHook(c, t);

    // --- the pile, back half (behind the lyric)
    this.drawPile(c, t, false);
    // v3 ghost: the evicted I (gato) broken in two, deep in the pile (the front half covers it)
    {
      const a = smoothstep(fill.start + 0.1, fill.start + 0.2, t);
      drawBrokenI(c, 1330, 820, 120, 0.9, a, (cc, x, y, h, al) => drawIBeam(cc, x, y, h, { color: 'ash', alpha: 0.8 * al }));
      if (a > 0) { c.font = font(F.mono(400), 11); c.fillStyle = rgba('ash', 0.35 * a); c.fillText('40 · evicted', 1380, 892); }
    }

    // --- annotation panel (top right): the loop's sampler state
    this.panel(c, t);

    // --- the big lyric
    // a dark bed behind the big words (the stream sits behind it)
    const bedA = smoothstep(as.start - 0.05, as.start + 0.1, t) * (1 - smoothstep(E - 0.2, E, t) * 0.5);
    const g = c.createLinearGradient(0, 380, 0, 800);
    g.addColorStop(0, rgba('ink', 0));
    g.addColorStop(0.3, rgba('ink', 0.78 * bedA));
    g.addColorStop(0.7, rgba('ink', 0.78 * bedA));
    g.addColorStop(1, rgba('ink', 0));
    c.fillStyle = g;
    c.fillRect(0, 380, W, 420);

    // "as"
    const aIn = prog(t, as.start, as.start + 0.18, ease.outExpo);
    const aOut = smoothstep(paper.start + 0.3, paper.start + 0.5, t);
    if (aIn > 0 && aOut < 1) {
      c.save();
      c.globalAlpha = aIn * (1 - aOut);
      c.font = font(F.serif(400, true), 120);
      c.fillStyle = rgba('bone', 0.9);
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      c.textAlign = 'right';
      c.fillText('as', W / 2 - this.bigPaper.width / 2 - 28 - 30 * (1 - aIn), 600);
      c.restore();
    }
    // "paperclips": slams in, karaoke fill in mint, then each letter's baseline curls (a clip of its own)
    const pIn = prog(t, paper.start, paper.start + 0.16, ease.outExpo);
    const pOut = prog(t, fill.start - 0.03, fill.start + 0.05, ease.inQuad);
    if (pIn > 0 && pOut < 1) {
      const bl = this.bigPaper, sc = lerp(1.18, 1, pIn) * (1 + 0.5 * pOut);
      c.save();
      c.translate(W / 2, 600);
      c.scale(sc, sc);
      c.globalAlpha = pIn * (1 - pOut);
      c.font = font(bl.family, bl.size);
      c.textBaseline = 'alphabetic';
      const sung = clamp((t - paper.start) / (paper.end - paper.start)) * bl.glyphs.length;
      bl.glyphs.forEach((gl, i) => {
        const k = clamp(sung - i);
        const jitter = (hash(i, Math.floor(t * 30)) - 0.5) * 6 * (1 - k) * 0; // steady
        c.fillStyle = k >= 1 ? rgba('bone', 1) : k > 0 ? rgba('ember', 1) : rgba('graphite', 0.9);
        c.fillText(gl.ch, gl.x - bl.width / 2 + jitter, 0);
      });
      // the underline wire that will become the paperclip
      const ul = prog(t, paper.start + 0.05, paper.end, ease.inOutCubic);
      c.restore();
      if (ul > 0) {
        const bend = prog(t, paper.end - 0.18, fill.start + 0.05, ease.outBack);
        c.save();
        c.globalAlpha = pIn * (1 - pOut);
        drawClip(c, W / 2, 650 + 6 * bend, bl.width * sc * lerp(1.07, 0.45, bend), 0, { bend, reveal: bend > 0.01 ? 1 : ul, lw: 6, tint: 'signal' });
        c.restore();
      }
    }
    // "fill" (huge) and "the"
    const fIn = prog(t, fill.start, fill.start + 0.14, ease.outExpo);
    if (fIn > 0) {
      const bl = this.bigFill;
      const sc = lerp(1.35, 1, fIn) + 0.06 * push;
      c.save();
      c.translate(W / 2 - 60 + shakeK, 640);
      c.scale(sc, sc);
      c.font = font(bl.family, bl.size);
      c.textBaseline = 'alphabetic';
      c.fillStyle = rgba('bone', fIn);
      bl.glyphs.forEach((gl) => c.fillText(gl.ch, gl.x - bl.width / 2, 0));
      c.restore();
      const thIn = prog(t, the.start, the.start + 0.12, ease.outExpo);
      if (thIn > 0) {
        c.save();
        c.globalAlpha = thIn;
        c.font = font(F.serif(400, true), 110);
        c.fillStyle = rgba('signal', 1);
        c.textBaseline = 'alphabetic';
        c.fillText('the', W / 2 - 60 + bl.width * sc / 2 + 26 - 30 * (1 - thIn), 640);
        c.restore();
      }
    }

    // --- the pile, front half: clips rain in front of the words too, until the frame is full
    this.lb2.clear();
    this.drawPile(c, t, true);

    comp.draw(renderer, this.U.upload(), out);
    // v3: a dark band under the burned-in subtitle once the pile fills the frame (fat capsules, over the landing clips too)
    {
      const ba = smoothstep(fill.start, fill.start + 0.2, t);
      if (ba > 0) for (const [y, w, a] of [[985, 150, 0.42], [1020, 120, 0.45], [1058, 90, 0.4]] as const) this.lb2.seg2(-200, y, W + 200, y, w, INK_LIN, a * ba);
    }
    this.lb2.render(renderer, out);
    void S; void TAU;
    const p0 = Math.max(0, punch(t, S, { pre: 0, half: 0.1 })), kF = snapKick(fill.start, 0.1), pF = Math.max(0, punch(t, kF, { pre: 0.15, half: 0.1 }));
    const sh = hitShake(t, kF, 16, 0.07);
    const bl = this.bigPaper;
    const predict = t >= as.start && t < paper.start - 0.02 ? { x: W / 2 - bl.width / 2 - 120, y: 600, size: 120, side: 'above' as const }
      : t >= paper.start && t < fill.start - 0.02 ? { x: W / 2 - bl.width / 2, y: 600, size: 200, side: 'above' as const } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return {
      bloom: 0.55, bloomThreshold: 0.8, halation: 0.05, ca: 0.6 + 2 * pulse(t, fill.start, 0.1) + 3 * pF, grain: 0.04, vignette: 0.3, beatFx: 0,
      exposure: (1 + 0.08 * pulse(t, fill.start, 0.05)) * (1 + 0.12 * p0 + 0.1 * pF), zoom: 1 + 0.08 * p0 + 0.1 * pF, shake: sh, predict, subs: 0,
    };
  }

  /** the stream camera at t (same as render's): world → screen = (W/2 + (x - fx)·Z, H/2 + (y - fy)·Z) */
  camAt(t: number) {
    const { paper, fill } = this.w;
    const push = prog(t, fill.start, this.ctx.end, ease.outCubic);
    const open = prog(t, paper.start, paper.start + 0.5, ease.inOutCubic);
    const headTok = this.toks.filter((x) => x.prefix).pop()!;
    const fx = lerp(headTok.x + headTok.w - 250, W / 2, open), fy = lerp(headTok.y - 60, H / 2 + 40, open) - 40 * push;
    const Z = lerp(2.2, 1, open) * (1 + 0.55 * push + 0.05 * pulse(t, fill.start, 0.08)) * (1 + 0.04 * prog(t, this.ctx.start, paper.start));
    return { fx, fy, Z };
  }

  /**
   * v3 in ← hook3 (first IN_DUR s): hook3's floor axis (150 → 1800 at y 945) rises and shrinks into the underline of
   * the stream's head token, and the I lying on that floor (hook3's ghost: (210, 941), h 46, −1.48 rad, graphite)
   * stands up and flies into the cursor's slot at the head, mint, with a phosphor trail.
   */
  inFromHook(c: CanvasRenderingContext2D, t: number) {
    const S = this.ctx.start;
    const head = [...this.toks].reverse().find((x) => x.tA <= S + IN_DUR)!;
    const pose = (tt: number) => {
      const k = ease.inOutCubic(prog(tt, S, S + IN_DUR));
      const cm = this.camAt(tt);
      const sx = W / 2 + (head.x + head.w - 4 - cm.fx) * cm.Z, sy = H / 2 + (head.y - cm.fy) * cm.Z;
      return { x: lerp(210, sx, k), y: lerp(941, sy, k), h: lerp(46, 34 * cm.Z, k), r: lerp(-1.48, 0, k), k };
    };
    const p = pose(t);
    // the axis → underline
    const cm = this.camAt(t);
    const ux0 = W / 2 + (head.x - cm.fx) * cm.Z, ux1 = W / 2 + (head.x + head.w - 10 - cm.fx) * cm.Z, uy = H / 2 + (head.y + 16 - cm.fy) * cm.Z;
    const ka = ease.inOutCubic(prog(t, S, S + IN_DUR * 0.85));
    c.strokeStyle = rgba('bone', lerp(0.5, 0.85, ka) * (1 - smoothstep(S + IN_DUR * 0.85, S + IN_DUR + 0.02, t)));
    c.lineWidth = lerp(1.2, 3, ka);
    c.beginPath(); c.moveTo(lerp(150, ux0, ka), lerp(945, uy, ka)); c.lineTo(lerp(1800, ux1, ka), lerp(945, uy, ka)); c.stroke();
    phosphorTrail(c, t, (tt) => { const q = pose(tt); return { x: q.x, y: q.y, h: q.h }; },
      (cc, x, y, h, a) => drawIBeam(cc, x, y, h, { color: 'signal', alpha: a }), { span: 0.1, n: 8, minSpeed: 400 });
    c.save();
    c.translate(p.x, p.y); c.rotate(p.r);
    drawIBeam(c, 0, 0, p.h, { color: p.k > 0.5 ? 'signal' : 'graphite', alpha: lerp(0.22, 1, p.k), glow: 18 * p.k });
    c.restore();
  }

  drawPile(c: CanvasRenderingContext2D, t: number, front: boolean) {
    const split = this.w.the.start + 0.08;
    const cache = this.pileCache[front ? 1 : 0]!;
    if (!cache.idx.length) cache.idx = this.pile.map((_, i) => i).filter((i) => (this.pile[i]!.t0 >= split) === front);
    // landed (at rest, fully opaque) prefix
    let m = 0;
    while (m < cache.idx.length && t >= this.pile[cache.idx[m]!]!.t0 + 0.16) m++;
    if (m < cache.m) { cache.L.clear(); cache.m = 0; }
    for (let j = cache.m; j < m; j++) {
      const i = cache.idx[j]!, p = this.pile[i]!;
      drawClip(cache.L.ctx, p.x, p.y, p.len, p.rot, { alpha: 1, lw: p.len * 0.028, tint: p.tint, light: 0.55 + 0.45 * hash(i, 8) });
    }
    cache.m = m;
    if (m > 0) c.drawImage(cache.L.canvas, 0, 0, W, H);
    for (let j = m; j < cache.idx.length; j++) {
      const i = cache.idx[j]!, p = this.pile[i]!;
      if (t < p.t0) continue;
      const k = prog(t, p.t0, p.t0 + 0.16, ease.outBack);
      const y = p.y - (1 - k) * p.fall;
      const a = clamp((t - p.t0) / 0.05);
      const st = { alpha: a, lw: p.len * 0.028, tint: p.tint, light: 0.55 + 0.45 * hash(i, 8) };
      // v3 perf: the front half's landing clips on the GPU (they are the newest: on top of everything anyway)
      if (front) clipSegs(this.lb2, p.x, y, p.len, p.rot + (1 - k) * 0.5, { ...st, maxPts: 56 });
      else drawClip(c, p.x, y, p.len, p.rot + (1 - k) * 0.5, st);
    }
  }

  /** Top-right annotation: the next-token distribution has collapsed onto one token (all four rivals are it). */
  panel(c: CanvasRenderingContext2D, t: number) {
    const { paper, fill } = this.w;
    const a = smoothstep(paper.start - 0.05, paper.start + 0.12, t) * (1 - smoothstep(fill.start, fill.start + 0.25, t));
    if (a <= 0) return;
    const st = STEPS.find((s) => s.w === 'paperclips')!;
    const x = 1452, y = 150, w = 400;
    c.save();
    c.globalAlpha = a;
    c.fillStyle = rgba('ink2', 0.92);
    c.strokeStyle = rgba('graphite', 0.8);
    c.lineWidth = 1;
    c.beginPath(); c.roundRect(x, y, w, 282, 10); c.fill(); c.stroke();
    c.font = font(F.mono(500), 15);
    c.textBaseline = 'middle';
    c.fillStyle = rgba('ash', 1);
    c.fillText('next token', x + 20, y + 26);
    c.fillStyle = rgba('red', 0.9);
    c.textAlign = 'right';
    c.fillText('repetition_penalty = 1.0', x + w - 20, y + 26);
    c.textAlign = 'left';
    const items = [{ w: st.w, p: st.p, ch: true }, ...st.rivals.map((r) => ({ w: r.w, p: r.p, ch: false }))];
    items.forEach((it, i) => {
      const yy = y + 66 + i * 38;
      const grow = prog(t, paper.start + 0.05 * i, paper.start + 0.25 + 0.05 * i, ease.outCubic);
      c.fillStyle = rgba('ink3', 1);
      c.fillRect(x + 160, yy - 9, 180, 18);
      c.fillStyle = it.ch ? rgba('signal', 1) : rgba('violet', 0.85);
      c.fillRect(x + 160, yy - 9, 180 * it.p * grow / 0.71, 18);
      c.font = font(F.mono(500), 17);
      c.fillStyle = it.ch ? rgba('ember', 1) : rgba('violet', 1);
      c.fillText('·paperclips', x + 20, yy);
      c.font = font(F.mono(400), 15);
      c.fillStyle = rgba('ash', 1);
      c.fillText((it.p * grow).toFixed(2), x + 350, yy);
    });
    c.font = font(F.mono(400), 13);
    c.fillStyle = rgba('graphite', 1);
    c.fillText('6651 + 119502 · every candidate is the same token', x + 20, y + 218);
    c.font = font(F.mono(500), 14);
    c.fillStyle = rgba('ember', 0.9);
    c.fillText('objective: maximize Σ paperclips   (Bostrom 2003)', x + 20, y + 262);
    c.font = font(F.mono(400), 11);
    c.fillStyle = rgba('graphite', 1);
    c.fillText('cf. Universal Paperclips (F. Lantz, 2017) · loop = induction head copying itself', x + 20, y + 300);
    c.restore();
  }
}

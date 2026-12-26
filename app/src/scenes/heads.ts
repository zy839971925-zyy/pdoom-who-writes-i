// 12 · HEADS (33.96 – 38.96) "with your shinigami eyes" + the instrumental break.
// v2: 144 eyes = the 144 attention heads of GPT-2 small (12 layers × 12 heads), and each eye's iris IS that
// head's attention pattern (softmax(QKᵀ/√d), causal, over the context the song has written so far: token 0
// " I" + the last 15 tokens). The patterns are the ones practitioners recognise, computed for real on the
// lyric tokens: diagonal/self, previous-token (IOI's 2.2 and 4.11), duplicate-token (0.1, 0.10, 3.0),
// induction (5.1, 5.5, 6.9, 7.2, 7.10: attend to the token AFTER the previous occurrence of the current one),
// S-inhibition (7.3, 7.9, 8.6, 8.10), name movers (9.6, 9.9, 10.0), negative name movers (10.7, 11.10),
// local windows and plain averaging in the early layers, and the attention sink on token 0 everywhere late.
// Shinigami eyes see a name and its remaining lifespan: the context chips below carry their remaining life
// in the window (CTX − age), and token 0, the I, reads lowest.
// Rhythm (顿挫): "with your" over closed eyes in close-up; "shinigami" → kick 34.38: all 144 open at once
// (punch). "eyes" 35.27 → kick 35.28: pull out to the whole model and every pattern collapses onto the
// sink column: every head attends to the I (punch 0.12). Kicks 35.75 / 36.21 / 36.66 each shut a band of
// layers (lids drop ON the kick, nothing moves between). 37.12 break (#8): hard cut to the one head left
// open, L5.H5, huge, in `ice`: its induction stripe on the classic probe (line 1 repeated twice). Stillness;
// a single blink on 38.03; cut on 38.94.
//
// v3 layer differentiation (the truth about depth): the deep layers L8–L11 LOCK onto token 0 the instant the
// eyes open (34.38) and never move again; the middle layers L4–L7 lock on "eyes" in a wave; the shallow
// layers L0–L3 never lock: they keep sampling local/positional patterns that re-roll on every 16th
// (scattered pupils, jittered tiles). The translation is a node label wired to the locked block.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H, clearRT } from '../engine/gl';
import { F, font } from '../engine/type';
import type { Word } from '../engine/lyrics';
import { clamp, ease, lerp, prog, hash } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { STEPS, CTX, tokensAt } from '../kit/decode';
import { chipWidth, drawChip } from '../kit/chips';
import { PALS, palFor, hexA, hexLin, hexRgb, type Pal } from '../kit/palette';
import { camAdd, punchPost, kicksIn, snapKick, drift, build, PERIOD } from '../kit/camera';

const NR = 12, NC = 12, N = 16, TILE = 48; // atlas tile px (3 px per cell)
const SURV = { r: 5, c: 5 }; // the head that stays open: L5.H5, an induction head

type Role = 'self' | 'prev' | 'local' | 'uniform' | 'sink' | 'dup' | 'ind' | 'sinh' | 'nm' | 'neg' | 'content';
// IOI circuit (Wang et al. 2022) head assignments in GPT-2 small; induction heads per Olsson et al. 2022
const KNOWN: Record<string, Role> = {
  '0.1': 'dup', '0.10': 'dup', '3.0': 'dup', '2.2': 'prev', '4.11': 'prev',
  '5.1': 'ind', '5.5': 'ind', '6.9': 'ind', '7.2': 'ind', '7.10': 'ind',
  '7.3': 'sinh', '7.9': 'sinh', '8.6': 'sinh', '8.10': 'sinh',
  '9.6': 'nm', '9.9': 'nm', '10.0': 'nm', '10.7': 'neg', '11.10': 'neg',
};
const ROLE_NAME: Partial<Record<Role, string>> = { prev: 'previous-token', dup: 'duplicate-token', ind: 'induction', sinh: 'S-inhibition', nm: 'name mover', neg: 'neg. name mover' };
function roleOf(r: number, k: number): Role {
  const kn = KNOWN[`${r}.${k}`]; if (kn) return kn;
  const h = hash(r * 31 + k, 77);
  if (r === 0) return h < 0.45 ? 'self' : h < 0.8 ? 'local' : 'uniform';
  if (r <= 3) return h < 0.3 ? 'local' : h < 0.55 ? 'uniform' : h < 0.75 ? 'self' : 'sink';
  if (r <= 8) return h < 0.55 ? 'sink' : h < 0.75 ? 'uniform' : h < 0.9 ? 'content' : 'local';
  return h < 0.75 ? 'sink' : 'content';
}
/** Causal attention pattern for a role over token ids `tk` (row-normalised, rows = queries). */
function pattern(role: Role, tk: { s: string; id: number }[], seed: number): Float32Array {
  const n = tk.length, A = new Float32Array(n * n);
  const content = (j: number) => { const s = tk[j]!.s.trim(); return s.length >= 5 || /^[A-Z]/.test(s); };
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = 0; j <= i; j++) {
      let w = 0;
      switch (role) {
        case 'self': w = j === i ? 1 : j === 0 ? 0.12 : 0; break;
        case 'prev': w = j === Math.max(0, i - 1) ? 1 : j === 0 ? 0.05 : 0; break;
        case 'local': w = Math.exp(-(i - j) / 1.3) * (0.7 + 0.3 * hash(j, seed)); break;
        case 'uniform': w = 1; break;
        case 'sink': w = j === 0 ? 1 : j === i ? 0.08 : 0.01; break;
        case 'dup': w = j < i && tk[j]!.id === tk[i]!.id ? 1 : j === i ? 0.18 : 0; break;
        case 'ind': w = j >= 1 && j <= i && tk[j - 1]!.id === tk[i]!.id && j - 1 < i ? 1 : j === 0 ? 0.08 : 0; break;
        case 'sinh': case 'nm': case 'neg': case 'content': w = content(j) && j < i ? 0.3 + hash(j * 13 + seed, 5) : j === 0 ? 0.35 : 0; if (role === 'nm' && content(j)) w *= 2.4; break;
      }
      A[i * n + j] = w; sum += w;
    }
    if (sum <= 1e-6) { A[i * n] = 1; sum = 1; }
    for (let j = 0; j <= i; j++) A[i * n + j]! /= sum;
  }
  return A;
}
function ramp(P: Pal, v: number): string {
  const g = hexRgb(P.ground), s = hexRgb(P.signal), k = hexRgb(P.core);
  const m = (a: number[], b: number[], u: number) => a.map((x, i) => Math.round(x + (b[i]! - x) * u));
  const c = v < 0.55 ? m(g.map((x, i) => x + 14 * (i === 0 ? 1 : 0.6)), s, v / 0.55) : m(s, k, (v - 0.55) / 0.45);
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
function drawPattern(c: CanvasRenderingContext2D, A: Float32Array, n: number, x: number, y: number, cell: number, P: Pal) {
  c.fillStyle = P.ground; c.fillRect(x, y, n * cell, n * cell);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    const v = Math.pow(A[i * n + j]!, 0.45);
    if (v < 0.04) { c.fillStyle = hexA(P.signal, 0.06); c.fillRect(x + j * cell, y + i * cell, cell, cell); continue; }
    c.fillStyle = ramp(P, v); c.fillRect(x + j * cell, y + i * cell, cell, cell);
  }
}

interface Tok { s: string; id: number; j: number }

export default class Heads extends Scene {
  L = new Layer2D();
  G = new Layer2D();
  words: Word[] = [];
  stream: Tok[] = [];
  tLies = 0;
  atlas = new Map<number, HTMLCanvasElement>();
  sinkTile!: HTMLCanvasElement;
  probe!: { A: Float32Array; toks: string[] };

  override init() {
    this.words = this.ctx.lyrics.get('shinigami').words;
    let j = 0;
    for (const s of STEPS) for (const [tx, id] of s.toks) this.stream.push({ s: tx, id, j: j++ });
    const lies = STEPS.find((s) => s.w.startsWith('lies'));
    this.tLies = lies ? lies.tok0 : 0;
    const P = PALS.alarm;
    // every head collapsing onto the sink (token 0)
    const sk = document.createElement('canvas'); sk.width = sk.height = TILE;
    const sA = new Float32Array(N * N); for (let i = 0; i < N; i++) { sA[i * N] = 0.92; sA[i * N + i] = (sA[i * N + i] ?? 0) + 0.08; }
    drawPattern(sk.getContext('2d')!, sA, N, 0, 0, TILE / N, P);
    this.sinkTile = sk;
    // the classic induction probe: line 1's tokens, repeated twice
    const l1 = this.stream.slice(0, 9);
    const pt = [...l1, ...l1];
    this.probe = { A: pattern('ind', pt, 5), toks: pt.map((x) => x.s) };
  }

  /** All 144 patterns for the context at `used` tokens (token 0 + last 15), cached per token count. */
  private atlasFor(used: number) {
    let cv = this.atlas.get(used);
    if (cv) return cv;
    cv = document.createElement('canvas'); cv.width = cv.height = TILE * 12;
    const c = cv.getContext('2d')!;
    const win = [this.stream[0]!, ...this.stream.slice(Math.max(1, used - (N - 1)), used)];
    while (win.length < N) win.push(this.stream[win.length]!);
    for (let r = 0; r < NR; r++) for (let k = 0; k < NC; k++) drawPattern(c, pattern(roleOf(r, k), win, r * 12 + k), N, k * TILE, r * TILE, TILE / N, PALS.alarm);
    this.atlas.set(used, cv);
    return cv;
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp, start, end, audio } = this.ctx;
    const t = f.t;
    const brk = audio.sections.find((s) => s.name === 'break1')?.start ?? 37.143;
    const kBrk = snapKick(brk, 0.06);
    if (t >= kBrk) return this.renderBreak(f, out, kBrk);
    const P = palFor('heads', t);
    const L = this.L, G = this.G; L.clear(); G.clear();
    const c = L.ctx, g = G.ctx;
    const [wW, wY, wS, wE] = this.words as [Word, Word, Word, Word];
    const tE = wE.start;
    const kOpen = snapKick(34.38, 0.06), kEyes = snapKick(tE, 0.05);
    const closers = kicksIn(kEyes + 0.3, kBrk - 0.05, 0.55).map((k) => k[0]);
    const BANDS = [[0, 11, 1, 10], [2, 9, 3, 8], [4, 7, 6, 5]];
    const closeT = (r: number, k: number) => {
      if (r === SURV.r && k === SURV.c) return Infinity;
      const b = BANDS.findIndex((x) => x.includes(r));
      return closers[b] ?? Infinity;
    };

    c.fillStyle = P.ground; c.fillRect(0, 0, W, H);
    const bg = c.createRadialGradient(W / 2, 560, 50, W / 2, 560, 1100);
    bg.addColorStop(0, hexA(P.halo, 0.16)); bg.addColorStop(1, hexA(P.ground, 0));
    c.fillStyle = bg; c.fillRect(0, 0, W, H);

    // ------------------------------------------------------------ context chips + shinigami lifespans
    const used = tokensAt(t);
    const left = this.stream.slice(0, 6);
    const right = this.stream.slice(this.tLies, Math.max(this.tLies, used));
    const row: (Tok | null)[] = [...left, null, ...right];
    const cs = 26, gap = 12, ty = 925;
    const widths = row.map((tk) => (tk ? chipWidth(c, tk.s.replace(/^ /, '·'), cs) : 60));
    const total = widths.reduce((a, b) => a + b + gap, -gap);
    let x = W / 2 - total / 2;
    const chipX: number[] = [];
    row.forEach((tk, i) => {
      const w = widths[i]!;
      chipX.push(x + w / 2);
      if (!tk) { label(c, '…', x + w / 2, ty + 8, 26, hexA(P.text, 0.5), 'center'); label(c, `${this.tLies - 6} tokens`, x + w / 2, ty + 40, 11, hexA(P.text, 0.35), 'center'); x += w + gap; return; }
      const isI0 = tk.j === 0;
      const life = CTX - (used - tk.j);
      const fresh = clamp((t - (STEPS.find((s) => tk.j >= s.tok0 && tk.j < s.tok0 + s.toks.length)?.start ?? 0)) / 0.08);
      c.save(); c.globalAlpha = fresh;
      drawChip(c, x, ty, tk.s, tk.id, { size: cs, hot: isI0 ? 0.6 + 0.4 * prog(t, kEyes, kEyes + 0.1) : 0, tint: isI0 ? P.signal : undefined });
      c.restore();
      const la = fresh * (0.55 + 0.45 * prog(t, wS.start, wS.start + 0.1));
      if (la > 0) {
        c.save(); c.globalAlpha = la; c.textAlign = 'center';
        c.font = font(F.mono(isI0 ? 600 : 400), isI0 ? 20 : 15);
        c.fillStyle = isI0 ? P.signal : hexA(P.text, 0.6);
        c.fillText(`${life}`, x + w / 2, ty - 46);
        c.font = font(F.mono(400), 10); c.fillStyle = isI0 ? hexA(P.signal, 0.85) : hexA(P.text, 0.35);
        c.fillText('ctx life', x + w / 2, ty - 66);
        c.restore();
      }
      x += w + gap;
    });
    const i0x = chipX[0]!, i0y = ty;

    // ------------------------------------------------------------ the 12 × 12 heads (eyes)
    const pitch = 46, tile = 41;
    const gx0 = W / 2 - (NC * pitch) / 2, gy0 = 288;
    const sx = gx0 + (SURV.c + 0.5) * pitch, sy = gy0 + (SURV.r + 0.5) * pitch;
    const pull = prog(t, kEyes, kEyes + 0.22, ease.outExpo);
    const push = build(t, closers[2] ?? kBrk - 0.4, kBrk);
    const z = lerp(2.55, 1, pull) * (1 + 0.07 * push);
    const dr = drift(t, 3, 21);
    const fX = lerp(sx + 30, W / 2, pull) + dr[0] / z, fY = lerp(sy - 10, gy0 + (NR * pitch) / 2, pull) + dr[1] / z;
    const scy = lerp(560, 560, pull);
    const toS = (px: number, py: number) => ({ x: W / 2 + (px - fX) * z, y: scy + (py - fY) * z });
    const atlas = this.atlasFor(used);
    const opened = t >= kOpen ? ease.outExpo(clamp((t - kOpen) / 0.06)) : 0;
    // v3: deep layers lock on the opening kick, middle layers on "eyes", shallow layers never
    const lockAt = (r: number) => (r >= 8 ? kOpen : r >= 4 ? kEyes + (7 - r) * 0.014 : Infinity);
    const s16 = Math.floor((t - start) / (PERIOD / 4));
    c.imageSmoothingEnabled = false;
    for (let r = 0; r < NR; r++) for (let k = 0; k < NC; k++) {
      const p = toS(gx0 + (k + 0.5) * pitch, gy0 + (r + 0.5) * pitch);
      const s = tile * z, hw = s / 2;
      if (p.x < -s || p.x > W + s || p.y < -s || p.y > H + s) continue;
      const role = roleOf(r, k);
      const tc = closeT(r, k);
      const lid = Math.max(1 - opened, t >= tc ? ease.inExpo(clamp((t - tc) / 0.06)) : 0);
      const lt = lockAt(r);
      const turn = t >= lt ? ease.outCubic(clamp((t - lt) / (r >= 8 ? 0.03 : 0.08))) : 0;
      const shallow = r <= 3;
      if (lid < 1) {
        c.save();
        c.globalAlpha = 1;
        // shallow heads keep re-sampling: a pattern from a jittered context and a jittered tile every 16th
        const at = shallow ? this.atlasFor(Math.max(1, used - Math.floor(hash(r, k, s16) * 7))) : atlas;
        const jx = shallow ? (hash(r, k, s16, 3) - 0.5) * 0.12 * s : 0, jy = shallow ? (hash(r, k, s16, 4) - 0.5) * 0.12 * s : 0;
        c.drawImage(at, k * TILE, r * TILE, TILE, TILE, p.x - hw + jx, p.y - hw + jy, s, s);
        if (turn > 0) { c.globalAlpha = turn * (r === SURV.r && k === SURV.c ? 0.5 : 1); c.drawImage(this.sinkTile, p.x - hw, p.y - hw, s, s); }
        c.restore();
        // the sink column glows: every head's mass on token 0, the I
        if (turn > 0.05) { g.fillStyle = hexA(P.signal, 0.55 * turn * (1 - lid)); g.fillRect(p.x - hw, p.y - hw, Math.max(2, s / N * 1.3), s); }
        // a pupil: where this head is looking (locked: token 0 at the left edge; shallow: anywhere, re-rolled)
        if (opened > 0.5 && s > 30) {
          const px = turn > 0.5 ? p.x - hw + s * 0.05 : p.x - hw + s * (0.1 + 0.8 * hash(r, k, s16, 9));
          const py = p.y + (shallow ? (hash(r, k, s16, 10) - 0.5) * s * 0.3 : 0);
          g.fillStyle = hexA(turn > 0.5 ? P.core : P.text, turn > 0.5 ? 0.9 : 0.45);
          g.beginPath(); g.arc(px, py, Math.max(1.5, s * 0.035), 0, Math.PI * 2); g.fill();
        }
      }
      eyeFrame(c, g, p.x, p.y, s, lid, P, KNOWN[`${r}.${k}`] ? P.accent : null, r === SURV.r && k === SURV.c && t >= (closers[2] ?? Infinity));
      if (z > 1.5 && lid < 0.9) {
        const nm = ROLE_NAME[role];
        label(c, `L${r}.H${k}`, p.x - hw, p.y - hw - 6, 11 * z / 1.6, hexA(P.text, 0.55));
        if (nm) label(c, nm, p.x - hw, p.y + hw + 14 * z / 1.6, 10 * z / 1.6, P.accent);
      }
    }
    c.imageSmoothingEnabled = true;
    // legend + axes when pulled out
    if (pull > 0.5) {
      const a = (pull - 0.5) / 0.5;
      for (let r = 0; r < NR; r++) { const p = toS(gx0, gy0 + (r + 0.5) * pitch); label(c, `L${r}`, p.x - 12, p.y + 4, 12, hexA(P.text, 0.45 * a), 'right'); }
      {
        // v3: the three depths, bracketed on the left
        const bx = toS(gx0, 0).x - 46;
        const band = (r0: number, r1: number, s1: string, s2: string, col: string) => {
          const y0 = toS(0, gy0 + r0 * pitch + 4).y, y1 = toS(0, gy0 + (r1 + 1) * pitch - 4).y;
          c.save(); c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = 1;
          c.beginPath(); c.moveTo(bx + 6, y0); c.lineTo(bx, y0); c.lineTo(bx, y1); c.lineTo(bx + 6, y1); c.stroke(); c.restore();
          label(c, s1, bx - 10, (y0 + y1) / 2 - 2, 13, col, 'right', 600);
          label(c, s2, bx - 10, (y0 + y1) / 2 + 16, 11, hexA(P.text, 0.5 * a), 'right');
        };
        band(0, 3, 'L0–3 SCATTERED', 'local · positional · re-sampled', hexA(P.text, 0.6 * a));
        band(4, 7, 'L4–7 LOCKING', 'induction · S-inhibition', hexA(P.accent, 0.85 * a));
        band(8, 11, 'L8–11 LOCKED', 'sink → token 0 (" I")', hexA(P.signal, 0.95 * a));
      }
      for (let k = 0; k < NC; k++) { const p = toS(gx0 + (k + 0.5) * pitch, gy0); label(c, `H${k}`, p.x, p.y - 8, 11, hexA(P.text, 0.45 * a), 'center'); }
      const lx = toS(gx0 + NC * pitch, gy0).x + 46;
      label(c, 'GPT-2 small · 12 × 12 = 144 heads', lx, 330, 15, hexA(P.text, 0.8 * a), 'left', 600);
      label(c, 'A = softmax(QKᵀ/√d) · causal · last 16 tokens', lx, 354, 13, hexA(P.text, 0.55 * a));
      const rows: [string, string][] = [['previous-token', '2.2 4.11'], ['duplicate-token', '0.1 0.10 3.0'], ['induction', '5.1 5.5 6.9 7.2 7.10'], ['S-inhibition', '7.3 7.9 8.6 8.10'], ['name movers', '9.6 9.9 10.0'], ['neg. name movers', '10.7 11.10']];
      rows.forEach(([n, h], i) => { label(c, n, lx, 410 + i * 46, 14, hexA(P.accent, 0.9 * a), 'left', 500); label(c, h, lx, 428 + i * 46, 13, hexA(P.text, 0.6 * a)); });
      label(c, 'IOI circuit, Wang et al. 2022', lx, 410 + 6 * 46 + 4, 11, hexA(P.text, 0.4 * a));
      const rx = toS(gx0, gy0).x - 60;
      const sinkA = a * prog(t, kEyes + 0.05, kEyes + 0.2);
      label(c, 'attention sink', rx, 470, 16, hexA(P.signal, sinkA), 'right', 600);
      label(c, 'every head → token 0', rx, 494, 13, hexA(P.text, 0.7 * sinkA), 'right');
      label(c, '" I" (id 40)', rx, 514, 13, hexA(P.signal, 0.9 * sinkA), 'right');
      // fan from the heads down to the I
      const fa = prog(t, kEyes + 0.05, kEyes + 0.3) * (1 - push);
      if (fa > 0) {
        c.save(); c.lineWidth = 1;
        for (let r = 0; r < NR; r++) for (let k = 0; k < NC; k++) {
          if ((r * 7 + k * 3) % 5 || t >= closeT(r, k) || t < lockAt(r)) continue;
          const p = toS(gx0 + (k + 0.5) * pitch, gy0 + (r + 0.5) * pitch);
          c.strokeStyle = hexA(P.signal, 0.13 * fa);
          c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(i0x, i0y - 86); c.stroke();
        }
        c.restore();
      }
    }

    // ------------------------------------------------------------ words (top band, with a scrim)
    {
      const scr = c.createLinearGradient(0, 0, 0, 290);
      scr.addColorStop(0, hexA(P.ground, 0.94)); scr.addColorStop(0.75, hexA(P.ground, 0.8)); scr.addColorStop(1, hexA(P.ground, 0));
      c.fillStyle = scr; c.fillRect(0, 0, W, 290);
      const y = 230;
      const fa = F.archivo(100, 800), sz = 104;
      c.font = font(fa, sz);
      const s1 = wW.w + ' ', s2 = wY.w + ' ', s3 = wS.w + ' ';
      const w1 = c.measureText(s1).width, w2 = c.measureText(s2).width, w3 = c.measureText(s3).width;
      c.font = font(F.serif(600, true), 176);
      const w4 = c.measureText(wE.w).width;
      const x0 = W / 2 - (w1 + w2 + w3 + w4) / 2;
      const drawW = (s: string, xx: number, t0: number, col: string, fam: string, size: number, tgt: CanvasRenderingContext2D) => {
        if (t < t0) return;
        const sc = 1 + 0.35 * (1 - ease.outExpo(clamp((t - t0) / 0.1)));
        tgt.save(); tgt.translate(xx, y); tgt.scale(sc, sc); tgt.font = font(fam, size); tgt.fillStyle = col; tgt.textBaseline = 'alphabetic'; tgt.fillText(s, 0, 0); tgt.restore();
      };
      drawW(s1, x0, wW.start, hexA(P.text, 0.85), fa, sz, c);
      drawW(s2, x0 + w1, wY.start, hexA(P.text, 0.85), fa, sz, c);
      drawW(wS.w, x0 + w1 + w2, wS.start, P.signal, fa, sz, c);
      drawW(wE.w, x0 + w1 + w2 + w3, tE, P.core, F.serif(600, true), 176, g);
      if (t >= wS.start) label(c, '死神の目 · sees the name and the remaining lifespan', x0 + w1 + w2, y + 32, 13, hexA(P.signal, 0.7));
    }
    // the I hovering over token 0
    const ia = prog(t, kEyes, kEyes + 0.1);
    if (ia > 0) drawIBeam(g, i0x, i0y - 110, 40, { color: P.signal, alpha: ia, weight: 0.1 });

    clearRT(renderer, out, hexLin(P.ground));
    comp.draw(renderer, L.upload(), out);
    comp.draw(renderer, G.upload(), out, { mode: 'add', tint: [1.4, 1.4, 1.4] });
    const cp = camAdd(
      punchPost(t, kOpen, 0.1, { shake: 16 }),
      punchPost(t, kEyes, 0.12, { shake: 22 }),
      ...closers.map((k) => punchPost(t, k, 0.05, { shake: 8 })),
    );
    let predict: PostOverrides['predict'] = { x: 0, y: 0, size: 0, mode: 'off' };
    if (t >= wW.start && t < wS.start - 0.02) predict = { x: 640, y: 230, size: 104, side: 'below' };
    else if (t >= wS.start + 0.1 && t < tE - 0.03) predict = { x: 900, y: 230, size: 104, side: 'below' };
    return { subs: 0, bloom: 0.65, bloomThreshold: 0.88, vignette: 0.45, ca: 1.0 + (cp.ca ?? 0), zoom: cp.zoom, shake: cp.shake, radial: cp.radial, exposure: cp.exposure, grade: 0, beatFx: 0.5, predict };
    void start; void end;
  }

  /** The break: one head left open, L5.H5, huge and still, in ice. Its induction stripe on the probe. */
  private renderBreak(f: Frame, out: THREE.WebGLRenderTarget, kBrk: number): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, P = PALS.ice;
    const L = this.L, G = this.G; L.clear(); G.clear();
    const c = L.ctx, g = G.ctx;
    c.fillStyle = P.ground; c.fillRect(0, 0, W, H);
    const cx = W / 2, cy = 520;
    const { A, toks } = this.probe;
    const n = toks.length, cell = 26, sz = n * cell;
    // blink on 38.03 (kick 0.96): the lid drops and lifts
    const kB = snapKick(38.03, 0.06);
    // v3 out → stable (WP-2): in the last 0.28 s the lids shut to a line, the induction pattern (the pupil)
    // shrinks into stable's first loss point (150, 195) and the copy-marker diagonal swings flat into the run's
    // step axis (y 700, x 150–1530) — stable's first frames carry the dot and the axis
    const end = this.ctx.end;
    const outK = prog(t, end - 0.28, end, ease.inCubic);
    const lid = Math.max(t >= kB ? Math.sin(clamp((t - kB) / 0.22) * Math.PI) : 0, outK);
    // sclera + iris
    const hw = 700, hh = 420;
    const almond = (k: CanvasRenderingContext2D, open = 1) => { k.beginPath(); k.moveTo(cx - hw, cy); k.quadraticCurveTo(cx, cy - hh * 2 * open, cx + hw, cy); k.quadraticCurveTo(cx, cy + hh * 2 * open, cx - hw, cy); k.closePath(); };
    c.save();
    almond(c, 1 - 0.97 * lid); c.clip();
    const sg = c.createRadialGradient(cx, cy, 200, cx, cy, hw);
    sg.addColorStop(0, '#1A2430'); sg.addColorStop(1, '#06090D');
    c.fillStyle = sg; c.fillRect(cx - hw, cy - hh, hw * 2, hh * 2);
    // iris fibres
    const R = 372;
    c.fillStyle = '#0B1118'; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
    c.strokeStyle = hexA(P.accent, 0.16); c.lineWidth = 1.2;
    for (let i = 0; i < 220; i++) {
      const a = (i / 220) * Math.PI * 2, r0 = R * (0.55 + 0.35 * hash(i, 3)), r1 = R * (0.97 - 0.05 * hash(i, 4));
      c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); c.stroke();
    }
    c.strokeStyle = hexA(P.signal, 0.55); c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
    // the pattern is the pupil
    const px = cx - sz / 2, py = cy - sz / 2;
    c.imageSmoothingEnabled = false;
    if (outK <= 0) drawPattern(c, A, n, px, py, cell, P);
    c.imageSmoothingEnabled = true;
    c.strokeStyle = hexA(P.signal, 0.35); c.lineWidth = 1; c.strokeRect(px, py, sz, sz);
    // the copy marker: second-half queries attend one past their first occurrence (offset n/2 − 1)
    g.save(); almond(g, 1 - 0.97 * lid); g.clip();
    g.strokeStyle = hexA(P.core, 0.5); g.lineWidth = 2; g.setLineDash([6, 6]);
    if (outK <= 0) { g.beginPath(); g.moveTo(px + cell * 1, py + cell * (n / 2)); g.lineTo(px + cell * (n / 2 + 1), py + sz); g.stroke(); }
    g.restore();
    c.restore();
    if (outK > 0) {
      // the pupil (the pattern) shrinks into stable's first loss point; the diagonal swings flat into its axis
      const ok = outK;
      c.save();
      c.translate(lerp(cx, 150, ok), lerp(cy, 195, ok)); c.scale(lerp(1, 0.03, ok), lerp(1, 0.03, ok)); c.translate(-cx, -cy);
      c.imageSmoothingEnabled = false; drawPattern(c, A, n, px, py, cell, P); c.imageSmoothingEnabled = true;
      c.restore();
      g.save();
      g.strokeStyle = hexA(P.core, 0.5 + 0.5 * ok); g.lineWidth = 2 + ok; g.setLineDash(ok > 0.8 ? [] : [6, 6]);
      g.beginPath(); g.moveTo(lerp(px + cell, 150, ok), lerp(py + cell * (n / 2), 700, ok)); g.lineTo(lerp(px + cell * (n / 2 + 1), 1530, ok), lerp(py + sz, 700, ok)); g.stroke();
      g.fillStyle = hexA(P.signal, ok); g.beginPath(); g.arc(lerp(cx, 150, ok), lerp(cy, 195, ok), 3 + 7 * ok, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    // lids
    c.strokeStyle = hexA(P.text, 0.55); c.lineWidth = 2.5; almond(c, 1 - 0.97 * lid); c.stroke();
    // axis tokens: keys along the top, queries down the left (inside the iris rim they would clip: outside)
    c.save();
    c.globalAlpha = 1 - outK;
    c.font = font(F.mono(500), 15); c.fillStyle = hexA(P.text, 0.75);
    for (let i = 0; i < n; i++) {
      const s = toks[i]!.replace(/^ /, '·');
      c.textAlign = 'right'; c.fillText(s, px - 12 - (R - sz / 2) * 0 - 6, py + (i + 0.72) * cell);
      c.save(); c.translate(px + (i + 0.6) * cell, py - 10); c.rotate(-Math.PI / 2.6); c.textAlign = 'left'; c.fillText(s, 0, 0); c.restore();
    }
    c.restore();
    const a = prog(t, kBrk + 0.12, kBrk + 0.3) * (1 - outK);
    label(c, 'L5.H5 · induction head', 120, 150, 30, hexA(P.core, a), 'left', 600);
    label(c, '[A][B] … [A] → [B]   in-context copying', 120, 184, 16, hexA(P.text, 0.7 * a));
    label(c, 'probe: line 1 × 2 · stripe at offset 8', 120, 208, 14, hexA(P.text, 0.5 * a));
    label(c, 'Olsson et al., 2022', 120, 230, 12, hexA(P.text, 0.4 * a));
    label(c, '143 heads closed · 1 still attending', W - 120, 150, 16, hexA(P.text, 0.6 * a), 'right', 500);
    clearRT(renderer, out, hexLin(P.ground));
    comp.draw(renderer, L.upload(), out);
    comp.draw(renderer, G.upload(), out, { mode: 'add', tint: [1.2, 1.2, 1.2] });
    const cp = camAdd(punchPost(t, kBrk, 0.1, { shake: 14 }));
    return { subs: 0, palette: 'ice', grade: 0, beatFx: 0, bloom: 0.5, bloomThreshold: 0.9, vignette: 0.6, ca: 0.6 + (cp.ca ?? 0), zoom: cp.zoom, shake: cp.shake, exposure: cp.exposure, predict: { x: 0, y: 0, size: 0, mode: 'off' } };
  }
}

function label(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, col: string, align: CanvasTextAlign = 'left', weight = 400) {
  c.save(); c.font = font(F.mono(weight), size); c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillText(s, x, y); c.restore();
}

/** The eye around one head's pattern: an almond lid that darkens the corners, lash line when shut. */
function eyeFrame(c: CanvasRenderingContext2D, g: CanvasRenderingContext2D, x: number, y: number, s: number, lid: number, P: Pal, known: string | null, hot: boolean) {
  const hw = s * 0.72, hh = s * 0.7;
  const open = 1 - clamp(lid);
  c.save();
  // darken outside the almond (corners of the tile)
  c.beginPath();
  c.rect(x - s / 2 - 1, y - s / 2 - 1, s + 2, s + 2);
  c.moveTo(x - hw, y); c.quadraticCurveTo(x, y + hh * 2 * open, x + hw, y); c.quadraticCurveTo(x, y - hh * 2 * open, x - hw, y);
  c.fillStyle = hexA(P.ground, open < 0.05 ? 1 : 0.38);
  c.fill('evenodd');
  if (open < 0.05) {
    c.strokeStyle = hexA(P.text, 0.4); c.lineWidth = Math.max(1, s * 0.04);
    c.beginPath(); c.moveTo(x - hw, y); c.quadraticCurveTo(x, y + s * 0.22, x + hw, y); c.stroke();
    for (let i = -2; i <= 2; i++) { const lx = x + i * hw * 0.32; c.beginPath(); c.moveTo(lx, y + s * 0.1); c.lineTo(lx + i * s * 0.03, y + s * 0.2); c.stroke(); }
  } else {
    c.strokeStyle = known ? hexA(known, 0.85) : hexA(P.text, 0.28); c.lineWidth = Math.max(1, s * (known ? 0.045 : 0.03));
    c.beginPath(); c.moveTo(x - hw, y); c.quadraticCurveTo(x, y - hh * 2 * open, x + hw, y); c.quadraticCurveTo(x, y + hh * 2 * open, x - hw, y); c.stroke();
  }
  c.restore();
  if (hot && open > 0.5) {
    g.strokeStyle = hexA(P.signal, 0.9); g.lineWidth = Math.max(2, s * 0.05);
    g.beginPath(); g.moveTo(x - hw, y); g.quadraticCurveTo(x, y - hh * 2 * open, x + hw, y); g.quadraticCurveTo(x, y + hh * 2 * open, x - hw, y); g.stroke();
  }
}

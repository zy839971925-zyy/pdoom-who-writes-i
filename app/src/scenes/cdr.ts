// 27 · CDR (85.32 – 89.41) · "Without a single CDR". Ink, red accents.
// Symbolic AI's linked list: (I . (see . (sparks . nil))) as box-and-pointer cons cells, car arrows down
// to the atoms, cdr arrows chaining right. "a single" lights the one pointer that holds the list
// together; on each syllable of C·D·R a tile slams over a cell and that cell's cdr pointer is cut in red,
// the rest of the list falling away. The tiles are struck through; the atoms collapse into a dense
// matrix (no pointers, just weights). A REPL evaluates (cdr '(I)) → NIL, and the I is left with nothing
// after it, sliding to where the next scene (gato) picks it up.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font, layout } from '../engine/type';
import { clamp, ease, frameIdx, hash, lerp, mulberry32, prog, pulse, smoothstep } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { phosphorTrail } from '../kit/phosphor';
import { drawInk, drawRivals, hexA, mono, stepFor, wordOf } from './backprop-kit';
import type { Word } from '../engine/lyrics';
import { kicksIn, snapKick, punch, hitShake, camAdd } from '../kit/camera';

const RED = '#FF5B4C';
const CELL_W = 270, CELL_H = 108, CY = 580;
const CX = [320, 830, 1340]; // cell left edges
const ATOM_Y = 810;
const ATOMS = ['I', 'see', 'sparks'];
const SEXPR = "(I . (see . (sparks . nil)))";
/** Where gato picks the I up (keep in sync with gato.ts). */
export const GATO_I = { x: 430, y: 560, h: 120 };
/** v3 in ← leftturn: the I where leftturn's fly-in leaves it, and how long it takes to drop into its car slot */
const LT_I = { x: 912, y: 585, h: 340 }, IN_T = 0.26;

export default class Cdr extends Scene {
  L = new Layer2D();
  w!: Record<'without' | 'a' | 'single' | 'cdr', Word>;
  syl: number[] = [];
  blob: { x: number; y: number; v: number; s: number; d: number; row: number }[] = [];

  override init() {
    const ln = this.ctx.lyrics.get('Without a single');
    this.w = { without: wordOf(ln, 'Without'), a: wordOf(ln, 'a'), single: wordOf(ln, 'single'), cdr: wordOf(ln, 'CDR') };
    this.syl = (this.w.cdr.syl ?? [[this.w.cdr.start, 0], [this.w.cdr.start + 0.85, 0], [this.w.cdr.start + 1.2, 0]]).map((s) => s[0]);
    // the dense matrix: 3 labelled embedding rows + a cloud of weights around them
    const R = mulberry32(1958);
    const cols = 26, cs = 22;
    const x0 = W / 2 - (cols * cs) / 2 + 60, y0 = 520;
    for (let r = 0; r < 3; r++) for (let k = 0; k < cols; k++) this.blob.push({ x: x0 + k * cs, y: y0 + r * cs, v: (R() - 0.5) * 2, s: cs - 3, d: R(), row: r });
    for (let i = 0; i < 520; i++) {
      const a = R() * Math.PI * 2, rr = Math.sqrt(R());
      const gx = Math.round((Math.cos(a) * rr * 470) / cs), gy = Math.round((Math.sin(a) * rr * 190) / cs);
      const x = x0 + (cols / 2) * cs + gx * cs - cs / 2, y = y0 + cs + gy * cs;
      if (y >= y0 - 2 && y <= y0 + 3 * cs && x >= x0 - 2 && x < x0 + cols * cs) continue;
      this.blob.push({ x, y, v: (R() - 0.5) * 2 * (1 - rr * 0.7), s: cs - 3, d: R(), row: -1 });
    }
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t;
    const { without, a, single, cdr } = this.w;
    const S = this.syl;
    const L = this.L; L.clear();
    const c = L.ctx;
    const t0 = this.ctx.start, end = this.ctx.end;
    const collapse0 = S[2]! + 0.32;
    const collapse = prog(t, collapse0, collapse0 + 0.35, ease.inOutCubic);
    const fin = prog(t, end - 0.42, end - 0.04, ease.inOutCubic); // hand-off
    const hit = Math.max(pulse(t, S[0]!, 0.09), pulse(t, S[1]!, 0.09), pulse(t, S[2]!, 0.09));
    drawInk(c, 1 - fin * 0.6, W / 2, 520);
    c.save();
    const sh = hit * 12;
    c.translate((hash(3, frameIdx(t)) - 0.5) * sh, (hash(4, frameIdx(t)) - 0.5) * sh);

    // --- S-expression ----------------------------------------------------------------------
    const sxA = prog(t, t0 + 0.01, t0 + 0.2) * (1 - smoothstep(S[0]! - 0.1, S[0]! + 0.15, t));
    if (sxA > 0) {
      const n = Math.round(SEXPR.length * prog(t, t0, without.start + 0.05));
      c.save();
      c.font = font(F.mono(500), 40);
      c.textAlign = 'left';
      const full = c.measureText(SEXPR).width;
      const x = W / 2 - full / 2, y = 380;
      c.fillStyle = rgba('bone', 0.82 * sxA);
      c.fillText(SEXPR.slice(0, n), x, y);
      // the I in mint
      if (n > 1) { c.fillStyle = rgba('signal', sxA); c.fillText('(I', x, y); c.fillStyle = rgba('bone', 0.82 * sxA); c.fillText('(', x, y); }
      if (n < SEXPR.length && Math.floor(t * 8) % 2 === 0) { c.fillStyle = rgba('signal', sxA); c.fillRect(x + c.measureText(SEXPR.slice(0, n)).width + 2, y - 30, 3, 38); }
      c.restore();
      mono(c, '; a cons list: car = the atom, cdr = the rest', W / 2, 420, rgba('ash', 0.55 * sxA), 14, 'center');
    }

    // --- cons cells --------------------------------------------------------------------------
    const cellsA = (1 - collapse) * prog(t, t0, t0 + 0.22, ease.outCubic);
    if (cellsA > 0) this.cells(c, t, cellsA);

    // --- CDR tiles ---------------------------------------------------------------------------
    this.tiles(c, t);

    // --- dense matrix ---------------------------------------------------------------------
    if (collapse > 0) this.matrix(c, t, collapse, fin);
    c.restore();

    // --- lyric: Without a single ------------------------------------------------------------
    const lyrUp = prog(t, S[0]! - 0.12, S[0]! + 0.1, ease.inOutCubic);
    const lyrA = 1 - smoothstep(collapse0 - 0.05, collapse0 + 0.25, t);
    if (lyrA > 0 && t > without.start - 0.08) {
      const fam = F.archivo(100, 900), Sz = lerp(150, 84, lyrUp);
      const txt = 'Without a single';
      const lay = layout(txt, fam, Sz);
      const x0 = W / 2 - lay.width / 2, y = lerp(250, 175, lyrUp);
      c.save();
      c.font = font(fam, Sz);
      for (let i = 0; i < txt.length; i++) {
        const wd = i < 7 ? without : i < 9 ? a : single;
        const k = prog(t, wd.start - 0.05 + (i < 7 ? i * 0.012 : 0), wd.start + 0.1 + (i < 7 ? i * 0.012 : 0), ease.outExpo);
        if (k <= 0) continue;
        c.globalAlpha = clamp(k * 1.5) * lyrA;
        c.fillStyle = i >= 10 ? rgba('signal', 1) : rgba('bone', 1);
        c.fillText(lay.glyphs[i]!.ch, x0 + lay.glyphs[i]!.x, y + (1 - k) * 50);
      }
      c.restore();
      if (lyrUp < 0.5) {
        drawRivals(c, stepFor(without), t, x0, y + 46, { size: 15 });
        drawRivals(c, stepFor(single), t, x0 + lay.width - 140, y + 46, { size: 15 });
      }
    }

    // --- REPL -----------------------------------------------------------------------------
    this.repl(c, t, fin);
    this.v3(c, t, fin);

    comp.draw(renderer, L.upload(), out);
    // v2: the cons cells click on each kick of "Without a single" (small dry punches, a held frame between);
    // C on its kick, D and R on their syllables, the dense matrix lands on the 88.93 kick (heaviest)
    const pre = kicksIn(t0 + 0.2, single.start + 0.5, 0.6).map((k) => k[0]);
    const kC = snapKick(S[0]!, 0.16), kBlob = kicksIn(collapse0 + 0.2, collapse0 + 0.6, 0.8)[0]?.[0] ?? collapse0 + 0.35;
    const cp = camAdd(
      ...pre.map((k) => ({ zoom: 1 + 0.035 * Math.max(0, punch(t, k, { pre: 0, half: 0.06 })) })),
      { zoom: 1 + 0.12 * punch(t, kC, { half: 0.09 }), shake: hitShake(t, kC, 20, 0.07) },
      { zoom: 1 + 0.09 * punch(t, S[1]!, { half: 0.09 }), shake: hitShake(t, S[1]!, 14, 0.07) },
      { zoom: 1 + 0.12 * punch(t, S[2]!, { half: 0.09 }), shake: hitShake(t, S[2]!, 18, 0.07) },
      { zoom: 1 + 0.16 * punch(t, kBlob, { half: 0.1, pre: 0.3 }), shake: hitShake(t, kBlob, 26, 0.08), ca: 5 * Math.max(0, punch(t, kBlob)) },
    );
    const predict = t >= without.start && t < cdr.start - 0.08 ? { x: 1440, y: 250, size: 150, side: 'below' as const } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return { bloom: 0.7, bloomThreshold: 0.78, halation: 0.16, vignette: 0.4, grain: 0.05, ca: 1 + 2 * hit + (cp.ca ?? 0), zoom: cp.zoom!, shake: cp.shake!, decode: 1, predict, subs: 0 };
  }

  /** Has cell k's cdr been cut, and how long ago. */
  cutAge(k: number, t: number) { return t - this.syl[k]!; }

  private cells(c: CanvasRenderingContext2D, t: number, A: number) {
    const { single } = this.w;
    const draw = prog(t, this.ctx.start, this.ctx.start + 0.3, ease.outCubic);
    // how far each cell has fallen: everything right of a cut pointer drops
    const fall = (k: number) => {
      let y = 0, rot = 0, al = 1;
      for (let j = 0; j < k; j++) {
        const age = this.cutAge(j, t);
        if (age > 0) { const e = ease.outBack(clamp(age / 0.35)); y += 45 * e; rot += 0.07 * e * (j % 2 ? -1 : 1); al *= 1 - 0.3 * clamp(age / 0.3); }
      }
      return { y, rot, al };
    };
    for (let k = 0; k < 3; k++) {
      const fl = fall(k);
      const x = CX[k]!, y = CY + fl.y;
      const a = A * fl.al * clamp(draw * 3 - k * 0.5);
      if (a <= 0.01) continue;
      c.save();
      c.globalAlpha = a;
      c.translate(x + CELL_W / 2, y + CELL_H / 2);
      c.rotate(fl.rot);
      c.translate(-x - CELL_W / 2, -y - CELL_H / 2);
      // box: car | cdr
      c.fillStyle = rgba('ink2', 0.95);
      c.fillRect(x, y, CELL_W, CELL_H);
      c.strokeStyle = rgba('bone', 0.85); c.lineWidth = 2.5;
      c.strokeRect(x, y, CELL_W, CELL_H);
      c.beginPath(); c.moveTo(x + CELL_W / 2, y); c.lineTo(x + CELL_W / 2, y + CELL_H); c.stroke();
      mono(c, 'car', x + CELL_W / 4, y - 12, rgba('ash', 0.7), 13, 'center');
      mono(c, 'cdr', x + (3 * CELL_W) / 4, y - 12, rgba('ash', 0.7), 13, 'center');
      // car pointer: dot + arrow down to the atom
      const ax = x + CELL_W / 4, ay = y + CELL_H / 2;
      c.fillStyle = rgba('bone', 0.95);
      c.beginPath(); c.arc(ax, ay, 7, 0, Math.PI * 2); c.fill();
      const atomY = ATOM_Y + fl.y; // the atom hangs from its cell and falls with it
      this.arrow(c, ax, ay, ax, atomY - 84, rgba('bone', 0.85), 2.5);
      // atom
      if (k === 0) { if (t >= this.ctx.start + IN_T) drawIBeam(c, ax, atomY, 116, { color: 'signal', glow: 18 + 30 * pulse(t, this.ctx.start + IN_T, 0.2), weight: 0.1, serif: 0.22 }); }
      else {
        c.font = font(F.archivo(100, 700), 68);
        c.textAlign = 'center';
        c.fillStyle = rgba('bone', 0.95);
        c.fillText(ATOMS[k]!, ax, atomY + 20);
      }
      // cdr pointer (or nil)
      const dx = x + (3 * CELL_W) / 4, dy = y + CELL_H / 2;
      const age = this.cutAge(k, t);
      const singleHot = k === 0 ? smoothstep(single.start, single.start + 0.1, t) * (1 - smoothstep(this.syl[0]! - 0.05, this.syl[0]!, t)) : 0;
      if (k < 2) {
        const nx = CX[k + 1]! - 6;
        const ny = CY + fall(k + 1).y + CELL_H / 2;
        c.fillStyle = rgba('bone', 0.95);
        c.beginPath(); c.arc(dx, dy, 7, 0, Math.PI * 2); c.fill();
        if (age < 0) {
          this.arrow(c, dx, dy, nx, ny, singleHot > 0 ? hexA('#6FF3C9', 0.6 + 0.4 * singleHot) : rgba('bone', 0.85), 2.5 + 2 * singleHot);
          if (singleHot > 0) mono(c, '1 pointer', (dx + nx) / 2, dy - 18, rgba('signal', singleHot), 13, 'center');
        } else {
          // the cut: the pointer splits, the far half goes with the falling cell
          const mx = (dx + nx) / 2;
          this.arrow(c, dx, dy, mx - 14, dy, hexA(RED, 0.9), 2.5, false);
        }
      } else {
        // nil: the classic diagonal slash
        c.strokeStyle = rgba('bone', 0.85); c.lineWidth = 2.5;
        c.beginPath(); c.moveTo(x + CELL_W / 2 + 8, y + CELL_H - 8); c.lineTo(x + CELL_W - 8, y + 8); c.stroke();
        mono(c, 'nil', x + CELL_W + 26, y + CELL_H / 2 + 5, rgba('ash', 0.8), 14, 'left');
      }
      // red X over a cut cdr
      if (age > -0.02) {
        const k2 = prog(age, -0.02, 0.08, ease.outCubic);
        const cx = dx, cy = dy, r = 30;
        c.strokeStyle = hexA(RED, 1); c.lineWidth = 6; c.lineCap = 'round';
        c.beginPath(); c.moveTo(cx - r, cy - r); c.lineTo(cx - r + 2 * r * k2, cy - r + 2 * r * k2); c.stroke();
        const k3 = prog(age, 0.04, 0.12, ease.outCubic);
        if (k3 > 0) { c.beginPath(); c.moveTo(cx + r, cy - r); c.lineTo(cx + r - 2 * r * k3, cy - r + 2 * r * k3); c.stroke(); }
        c.lineCap = 'butt';
      }
      c.restore();
    }
  }

  private arrow(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, col: string, lw: number, head = true) {
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = lw;
    const a = Math.atan2(y1 - y0, x1 - x0);
    const hx = x1 - Math.cos(a) * (head ? 14 : 0), hy = y1 - Math.sin(a) * (head ? 14 : 0);
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(hx, hy); c.stroke();
    if (head) {
      c.beginPath(); c.moveTo(x1, y1);
      c.lineTo(x1 - Math.cos(a - 0.4) * 18, y1 - Math.sin(a - 0.4) * 18);
      c.lineTo(x1 - Math.cos(a + 0.4) * 18, y1 - Math.sin(a + 0.4) * 18);
      c.closePath(); c.fill();
    }
  }

  private tiles(c: CanvasRenderingContext2D, t: number) {
    const S = this.syl;
    const strike = prog(t, S[2]! + 0.16, S[2]! + 0.34, ease.inOutCubic);
    const out = smoothstep(S[2]! + 0.38, S[2]! + 0.6, t);
    if (t < S[0]! - 0.06 || out >= 1) return;
    const TW = 230, TH = 270, TY = 240;
    let x1 = 0, y1 = 0, x0 = 0, y0 = 0;
    for (let k = 0; k < 3; k++) {
      const k1 = prog(t, S[k]! - 0.06, S[k]! + 0.02, ease.inCubic);
      if (k1 <= 0) continue;
      const settle = prog(t, S[k]! + 0.02, S[k]! + 0.25, ease.outCubic);
      const sc = lerp(2.6, 1, k1) * (1 + 0.06 * (1 - settle) * (k1 >= 1 ? 1 : 0));
      const cx = CX[k]! + CELL_W / 2 + (k - 1) * 10, cy = TY + TH / 2;
      const rot = [-0.08, 0.05, -0.04][k]!;
      c.save();
      c.globalAlpha = clamp(k1 * 2) * (1 - out);
      c.translate(cx, cy + out * 60);
      c.rotate(rot);
      c.scale(sc, sc);
      c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 30; c.shadowOffsetY = 12;
      c.beginPath(); c.roundRect(-TW / 2, -TH / 2, TW, TH, 22);
      c.fillStyle = '#2A1512'; c.fill();
      c.shadowColor = 'rgba(0,0,0,0)';
      c.lineWidth = 3; c.strokeStyle = hexA(RED, 0.85); c.stroke();
      c.font = font(F.archivo(112.5, 900), 220);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = rgba('bone', 1);
      c.fillText('CDR'[k]!, 0, 10);
      c.restore();
      if (k === 0) { x0 = cx - TW / 2 - 40; y0 = cy + 70; }
      if (k === 2) { x1 = cx + TW / 2 + 40; y1 = cy - 60; }
    }
    if (strike > 0 && x1 > 0) {
      c.save();
      c.globalAlpha = 1 - out;
      c.strokeStyle = hexA(RED, 1); c.lineWidth = 7; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(lerp(x0, x1, strike), lerp(y0, y1, strike)); c.stroke();
      c.beginPath(); c.moveTo(x0, y1 - 10); c.lineTo(lerp(x0, x1, strike), lerp(y1 - 10, y0 + 20, strike)); c.stroke();
      c.restore();
    }
    // the sampling moment of "CDR": p = 0.26, a close call
    drawRivals(c, stepFor(this.w.cdr), t, CX[2]! + CELL_W + 60, TY + 40, { size: 17, life: 0.9 });
  }

  private matrix(c: CanvasRenderingContext2D, t: number, k: number, fin: number) {
    const labA = smoothstep(0.6, 1, k) * (1 - fin);
    // origins: each embedding row comes from its atom; the cloud from the cells
    for (const b of this.blob) {
      const u = clamp((k - b.d * 0.4) / 0.6);
      const e = ease.inOutCubic(u);
      let sx: number, sy: number;
      if (b.row >= 0) { sx = CX[b.row]! + CELL_W / 4; sy = ATOM_Y; }
      else { const kk = Math.floor(b.d * 3); sx = CX[kk]! + b.d * CELL_W; sy = CY + CELL_H / 2; }
      const x = lerp(sx, b.x, e), y = lerp(sy, b.y, e);
      const keep = b.row === 0 ? 1 - fin * 0.85 : 1 - fin;
      const mag = Math.abs(b.v);
      c.fillStyle = b.v >= 0 ? hexA('#6FF3C9', (0.12 + 0.75 * mag) * keep * e) : hexA('#1FA387', (0.08 + 0.35 * mag) * keep * e);
      const s = lerp(4, b.s, e);
      c.fillRect(x, y, s, s);
    }
    if (labA > 0) {
      const x0 = this.blob[0]!.x - 18;
      ['"I"', '" see"', '" sparks"'].forEach((l, r) => mono(c, l, x0, this.blob[0]!.y + r * 22 + 16, r === 0 ? rgba('signal', labA) : rgba('bone', 0.7 * labA), 14, 'right'));
      mono(c, 'no pointers · just weights', W / 2 + 60, this.blob[0]!.y + 290, rgba('ash', 0.8 * labA), 14, 'center');
    }
  }

  private repl(c: CanvasRenderingContext2D, t: number, fin: number) {
    const t1 = this.syl[2]! + 0.5;
    if (t < t1) return;
    const cmd = "(cdr '(I))";
    const n = Math.round(cmd.length * prog(t, t1, t1 + 0.22));
    const ev = t1 + 0.34;
    const x = 430 + 70, y = 920;
    const a = 1 - smoothstep(this.ctx.end - 0.12, this.ctx.end, t) * 0;
    c.save();
    c.globalAlpha = a;
    c.font = font(F.mono(500), 34);
    c.fillStyle = rgba('ash', 0.8);
    c.fillText('*', x - 40, y);
    c.fillStyle = rgba('bone', 0.92);
    c.fillText(cmd.slice(0, n), x, y);
    c.restore();
    // the result: NIL, next to the I (which arrives from the matrix)
    if (t > ev) {
      const k = prog(t, ev, ev + 0.1, ease.outBack);
      const gx = lerp(W / 2 - 200, GATO_I.x, fin), gy = lerp(this.blob[0]!.y + 10, GATO_I.y, fin);
      void gy; void gx;
      c.save();
      c.font = font(F.mono(600), 64);
      c.fillStyle = hexA(RED, 0.95 * clamp(k));
      c.fillText('NIL', x + 290, y + 4 - (1 - k) * 20);
      c.restore();
      mono(c, '; nothing after the I', x + 430, y, rgba('ash', 0.6 * clamp(k)), 14);
    }
    // the I itself: lifted out of the matrix's first row toward gato's position
    if (fin > 0) {
      const r0 = this.blob[0]!;
      const x0 = r0.x - 60, y0 = r0.y + 10;
      drawIBeam(c, lerp(x0, GATO_I.x, fin), lerp(y0, GATO_I.y, fin), lerp(30, GATO_I.h, fin), { color: 'bone', glow: 20, weight: 0.1, serif: 0.22, alpha: clamp(fin * 3) });
    }
  }

  /** v3 in ← leftturn: the I the camera flew into drops (shrinking, phosphor trail) into the first car. */
  iDrop(t: number) {
    const u = (t - this.ctx.start) / IN_T;
    if (u < 0 || u >= 1) return null;
    const e = ease.inOutCubic(u);
    const ax = CX[0]! + CELL_W / 4;
    return { x: lerp(LT_I.x, ax, e), y: lerp(LT_I.y, ATOM_Y, e) - 60 * Math.sin(Math.PI * e), h: lerp(LT_I.h, 116, e) };
  }

  /**
   * v3: the zh line is the REPL's own comment (`;;` = a Lisp line comment) above the prompt, whatever line is
   * showing (leftturn's tail, then 连一个 cdr 都没用上 phrase by phrase); a history line keeps the I's last
   * whereabouts (ghost ← leftturn); the I drops in from leftturn's fly-in; egg: what CAR/CDR stood for.
   */
  private v3(c: CanvasRenderingContext2D, t: number, fin: number) {
    const d = this.iDrop(t);
    if (d) {
      phosphorTrail(c, t, (tt) => this.iDrop(tt), (cc, x, y, h, a) => drawIBeam(cc, x, y, h, { color: 'signal', alpha: a, weight: 0.1, serif: 0.22 }), { span: 0.1, n: 7, minSpeed: 600 });
      drawIBeam(c, d.x, d.y, d.h, { color: 'bone', glow: 24, weight: 0.1, serif: 0.22 });
    }
    const a = 1 - fin * 0.4;
    mono(c, '; prev ⇒ token 40 · off-distribution (left turn)', 460, 842, rgba('ash', 0.3 * a), 12);
    const ea = prog(t, this.ctx.start + 0.2, this.ctx.start + 0.5);
    mono(c, 'CAR / CDR = Contents of the Address / Decrement part of Register · IBM 704 · McCarthy 1958', W - 60, 1062, rgba('graphite', 0.9 * ea), 11, 'right');
  }
}

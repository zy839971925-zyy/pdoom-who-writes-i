// 28 · GATO (89.41 – 95.78) · "Gato, please don't let me go". Minimal black: the emotional low point.
// The context window is a thin string hung between the very first token, the I (left: kv[0], the oldest
// thing the model still remembers), and the mint caret (right: where the next token is written). Its
// 191 slots hold the song so far as tiny beads (Gato is one 1.2B-parameter transformer for 604 tasks, so
// its stream mixes text tokens, image patches, Atari frames and joint angles). Each sung word lands on the
// string in Cormorant italic, its tokens fill the last free slots and the string sags under the weight;
// on "me" the window is full (191/191). On "go" the 192nd token has no slot: every bead shifts one slot
// left, the I is pushed past the window's edge, its KV entry flickers, the thread snaps, the string whips
// back up and the I falls away into the dark. kv[0] freed. Nothing else happens. That is the point.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font, layout, type TextLayout } from '../engine/type';
import { clamp, ease, frameIdx, hash, lerp, mulberry32, polylineLengths, pointAtLength, prog, pulse, smoothstep } from '../engine/util';
import { blink, drawIBeam } from '../kit/ibeam';
import { CTX, STEPS, tokensAt } from '../kit/decode';
import { drawInk, drawRivals, hexA, mono, stepFor, wordOf } from './backprop-kit';
import { GATO_I } from './cdr';
import type { Word } from '../engine/lyrics';

const IX = GATO_I.x, IY = GATO_I.y, IH = GATO_I.h;
const EDGE = IX - 50; // the window's left edge (hairline)
const AX = IX + 34, AY = IY + 4; // string anchor: slot 0
const BX = 1640, BY = 540; // the caret: slot 190, where the next token is written
const SLOTS = CTX - 1; // slot index 0..190
/** v3 out → hook3: hook3's floor axis (x0 150 … x1 1800 at yb 945) and its ghost I lying on it (x0 + 60, yb − 4) */
const FLOOR = { x0: 150, x1: 1800, y: 945 }, LAND = { x: 210, y: 941, h: 46, rot: -1.48 };
const Z1 = 1.045; // the push-in, held after the eviction
const RED = '#FF5B4C';
const VIOLET = '#B79CFF', AMBER = '#FFB547', TEAL = '#1FA387', MINT = '#6FF3C9';

type Kind = 'text' | 'image' | 'atari' | 'joint' | 'self';
interface Tok { k: number; s: string; id: number; t: number; kind: Kind; ang: number }
interface Sung { w: Word; lay: TextLayout; size: number; at: number; phrase: number; after?: Sung; gap?: number }

export default class Gato extends Scene {
  L = new Layer2D();
  toks: Tok[] = [];
  sung: Sung[] = [];
  tLand: number[] = []; // landing times of the tokens written during this scene
  te = 94.843; // "go": the 192nd token, the eviction
  ts0 = 0; // shift start
  ts1 = 0; // shift end
  td = 0; // the thread snaps, the I falls
  rowLay: { s: string; id: number; x: number; w: number }[] = [];
  phraseT: number[] = [];
  cdrRow: { x: number; v: number }[] = []; // cdr's last frame: the faint first row of its matrix

  override init() {
    const ln = this.ctx.lyrics.get('Gato, please');
    const W6 = ['Gato', 'please', "don't", 'let', 'me', 'go'].map((s) => wordOf(ln, s));
    const [gato, please, dont, let_, me, go] = W6 as [Word, Word, Word, Word, Word, Word];
    this.te = go.start;
    this.ts0 = this.te + 0.06;
    this.ts1 = this.te + 0.34;
    this.td = this.te + 0.3;
    // every token of the song up to and including " go" (192 of them), with the time it was written
    for (const st of STEPS) {
      st.toks.forEach(([s, id], j) => {
        const k = st.tok0 + j;
        if (k > CTX) return;
        const h = hash(k * 1.37, 7);
        let kind: Kind = 'text';
        if (k === 0) kind = 'self';
        else if (k < 184 && k > 12) kind = h < 0.11 ? 'image' : h < 0.19 ? 'atari' : h < 0.27 ? 'joint' : 'text';
        this.toks.push({ k, s, id, t: st.start + j * 0.085, kind, ang: hash(k, 3) * Math.PI });
      });
    }
    this.toks.sort((a, b) => a.k - b.k);
    this.tLand = this.toks.filter((x) => x.k >= 184).map((x) => x.t);
    // the sung words, set along the string (positions as a fraction of its length)
    const serif = F.serif(400, true);
    const mk = (w: Word, size: number, at: number, phrase: number): Sung => ({ w, lay: layout(w.w, serif, size), size, at, phrase });
    // "don't let me" is one phrase on the string: each word follows the previous
    const S3 = 100, sp = layout(' ', serif, S3).width * 0.9;
    const dl = mk(dont, S3, 0.27, 2);
    const ll = { ...mk(let_, S3, 0, 2), after: dl, gap: sp };
    const ml = { ...mk(me, S3, 0, 2), after: ll, gap: sp };
    this.sung = [mk(gato, 124, 0.33, 0), mk(please, 112, 0.37, 1), dl, ll, ml, mk(go, 156, 0.43, 3)];
    this.phraseT = [gato.start, please.start, dont.start, go.start];
    // cdr's last frame keeps the first row of its weight matrix at 15%: carry it over and let it go
    const RC = mulberry32(1958);
    for (let k = 0; k < 26; k++) { const v = (RC() - 0.5) * 2; RC(); this.cdrRow.push({ x: W / 2 - 13 * 22 + 60 + k * 22, v }); }
    // the dim row of the oldest tokens above the I
    const c = this.L.ctx;
    c.font = font(F.mono(400), 17);
    let x = 0;
    for (const tk of this.toks.slice(0, 26)) {
      const s = tk.s.replace(/^ /, '');
      const w = c.measureText(s).width;
      this.rowLay.push({ s, id: tk.id, x, w });
      x += w + 22;
    }
  }

  /** String sag (px at the middle) at t. */
  sag(t: number) {
    let s = 34;
    for (const tk of this.tLand) {
      if (t < tk) continue;
      const a = t - tk;
      s += 12.5 * smoothstep(0, 0.3, a);
      s += 15 * Math.exp(-a / 0.42) * Math.sin(2 * Math.PI * 1.7 * a); // the dip of a bead landing
    }
    // the heavy I lets go: the string whips up, then settles a little higher
    if (t > this.td) {
      const a = t - this.td;
      s -= 24 * smoothstep(0, 0.5, a);
      s -= 78 * Math.exp(-a / 0.38) * Math.sin(2 * Math.PI * 2.1 * a);
    }
    return s;
  }
  toFloor(t: number) { return prog(t, this.ctx.end - 0.32, this.ctx.end, ease.inOutCubic); }
  /** Point on the string at u (0 = slot 0, 1 = the caret). */
  at(u: number, sag: number, t: number) {
    const x = lerp(AX, BX, u);
    // a small travelling ripple right after the release
    let y = lerp(AY, BY, u) + sag * 4 * u * (1 - u);
    if (t > this.td) {
      const a = t - this.td;
      y += 16 * Math.exp(-a / 0.3) * Math.sin(u * 14 - a * 30) * u * (1 - u) * 4;
    }
    // v3 out → hook3: the string lowers and straightens into hook3's floor axis (screen coords under the push-in)
    const k = this.toFloor(t);
    if (k > 0) {
      const fx = IX + (lerp(FLOOR.x0, FLOOR.x1, u) - IX) / Z1, fy = IY + (FLOOR.y - IY) / Z1;
      return { x: lerp(x, fx, k), y: lerp(y, fy, k) };
    }
    return { x, y };
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, t0 = this.ctx.start, end = this.ctx.end;
    const L = this.L; L.clear();
    const c = L.ctx;
    const { te, td, ts0, ts1 } = this;
    const shift = prog(t, ts0, ts1, ease.inOutCubic);
    const fallT = Math.max(0, t - td);
    const unspool = prog(t, t0 + 0.02, t0 + 0.42, ease.outExpo);
    const ui = prog(t, t0, t0 + 0.3, ease.outCubic);
    const used = Math.min(CTX, tokensAt(t));
    const full = tokensAt(t) >= CTX;

    drawInk(c, lerp(0.4, 0.14, prog(t, t0, t0 + 1.6, ease.inOutCubic)), W / 2, 520);

    // slow push-in anchored on the I (the I stays where cdr left it), held after the eviction
    const zoom = 1 + 0.045 * prog(t, t0 + 0.4, te, ease.inOutCubic);
    c.save();
    c.translate(IX, IY);
    c.scale(zoom, zoom);
    c.translate(-IX, -IY);

    // --- the REPL carried over from cdr, fading ----------------------------------------------
    const replA = 1 - prog(t, t0 + 0.05, t0 + 0.45);
    if (replA > 0) {
      c.save();
      c.globalAlpha = replA;
      c.font = font(F.mono(500), 34);
      c.fillStyle = rgba('ash', 0.8); c.fillText('*', 460, 920);
      c.fillStyle = rgba('bone', 0.92); c.fillText("(cdr '(I))", 500, 920);
      c.font = font(F.mono(600), 64);
      c.fillStyle = hexA(RED, 0.95); c.fillText('NIL', 790, 924);
      c.restore();
      mono(c, '; nothing after the I', 930, 920, rgba('ash', 0.6 * replA), 14);
    }

    const rowA = 0.15 * (1 - prog(t, t0, t0 + 0.32, ease.inCubic));
    if (rowA > 0.002) for (const b of this.cdrRow) {
      const m = Math.abs(b.v);
      c.fillStyle = b.v >= 0 ? hexA(MINT, (0.12 + 0.75 * m) * rowA) : hexA(TEAL, (0.08 + 0.35 * m) * rowA);
      c.fillRect(b.x, 520, 19, 19);
    }

    // --- the window: left edge hairline, labels --------------------------------------------
    const edgeHot = pulse(t, td, 0.35);
    c.fillStyle = hexA('#8DA29D', 0.28 * ui + 0.5 * edgeHot);
    c.fillRect(EDGE, 436, 1, 248);
    mono(c, `kv[${SLOTS}]`, BX, 494, rgba('ash', 0.45 * ui * unspool), 12, 'center');
    mono(c, 'context window', (EDGE + BX) / 2 + 40, 455, rgba('graphite', 0.9 * ui * unspool), 12, 'center', 3);

    // --- the string ------------------------------------------------------------------------
    const sag = this.sag(t);
    const N = 110;
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= N; i++) pts.push(this.at(i / N, sag, t));
    const lens = polylineLengths(pts);
    const Ltot = lens[N]!;
    if (unspool > 0) {
      const n = Math.max(1, Math.round(N * unspool));
      c.beginPath();
      c.moveTo(pts[0]!.x, pts[0]!.y);
      for (let i = 1; i <= n; i++) c.lineTo(pts[i]!.x, pts[i]!.y);
      c.strokeStyle = hexA(TEAL, 0.55); c.lineWidth = 1.3; c.stroke();
    }

    // --- beads: the tokens in the window ------------------------------------------------------
    const slotPos = (p: number) => {
      const u = p / SLOTS;
      const a = this.at(u, sag, t);
      const b = this.at(u + 0.004, sag, t);
      return { x: a.x, y: a.y, ang: Math.atan2(b.y - a.y, b.x - a.x), u };
    };
    // old beads are batched into one path per kind (a few draw calls instead of ~190); the new and
    // the special ones are drawn one by one
    const pText = [new Path2D(), new Path2D()], pImg = new Path2D(), pAtari = new Path2D(), pAtariC = new Path2D(), pJoint = new Path2D(), pSelf = new Path2D();
    for (const tk of this.toks) {
      if (tk.k === 0) continue;
      if (t < tk.t) continue;
      const p = tk.k - shift;
      const u = p / SLOTS;
      if (u > unspool + 0.002) continue;
      const isNew = tk.k >= 184;
      if (!isNew) {
        const P = this.at(u, sag, t);
        if (tk.id === 40) { pSelf.moveTo(P.x + 2.6, P.y); pSelf.arc(P.x, P.y, 2.6, 0, Math.PI * 2); }
        else if (tk.kind === 'image') pImg.rect(P.x - 2.3, P.y - 2.3, 4.6, 4.6);
        else if (tk.kind === 'atari') { pAtari.rect(P.x - 2.4, P.y - 2.4, 4.8, 4.8); pAtariC.rect(P.x - 0.8, P.y - 0.8, 1.6, 1.6); }
        else if (tk.kind === 'joint') { const dx = Math.cos(tk.ang) * 4.5, dy = Math.sin(tk.ang) * 4.5; pJoint.moveTo(P.x - dx, P.y - dy); pJoint.lineTo(P.x + dx, P.y + dy); }
        else { const q = pText[tk.k < 96 ? 0 : 1]!; q.moveTo(P.x + 2.1, P.y); q.arc(P.x, P.y, 2.1, 0, Math.PI * 2); }
        continue;
      }
      const P = slotPos(Math.min(p, SLOTS + 0.6));
      const age = t - tk.t;
      const pop = ease.outBack(clamp(age / 0.22));
      const hot = Math.exp(-age / 0.5);
      c.save();
      c.translate(P.x, P.y);
      c.scale(pop, pop);
      if (tk.k === 191 && t < ts1) { // the overflow: " go" pressed against the caret, no slot for it
        c.fillStyle = hexA(RED, 0.9);
        c.beginPath(); c.arc(0, 0, 3.2, 0, Math.PI * 2); c.fill();
      } else {
        c.fillStyle = hot > 0.02 ? hexA(MINT, 0.5 + 0.5 * hot) : rgba('bone', 0.72);
        c.beginPath(); c.arc(0, 0, 2.1 + 1.6 * hot, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    }
    c.fillStyle = rgba('bone', 0.42); c.fill(pText[0]!);
    c.fillStyle = rgba('bone', 0.6); c.fill(pText[1]!);
    c.fillStyle = hexA(VIOLET, 0.62); c.fill(pImg);
    c.fillStyle = hexA(AMBER, 0.55); c.fill(pAtari);
    c.fillStyle = rgba('ink', 0.9); c.fill(pAtariC);
    c.fillStyle = hexA(MINT, 0.75); c.fill(pSelf);
    c.strokeStyle = hexA(TEAL, 0.9); c.lineWidth = 1.3; c.stroke(pJoint);
    // free slots (hollow) until the window is full
    if (unspool > 0) {
      const n = tokensAt(t);
      const pf = new Path2D();
      for (let p = n; p <= SLOTS; p++) {
        const u = p / SLOTS;
        if (u > unspool) break;
        const P = this.at(u, sag, t);
        pf.moveTo(P.x + 2.2, P.y); pf.arc(P.x, P.y, 2.2, 0, Math.PI * 2);
      }
      c.strokeStyle = rgba('graphite', 0.9); c.lineWidth = 1; c.stroke(pf);
    }

    // --- the caret ----------------------------------------------------------------------------
    if (unspool > 0.6) {
      let land = 0;
      for (const tk of this.tLand) land = Math.max(land, pulse(t, tk, 0.12));
      const bl = Math.max(blink(f.beatPhase), land);
      const a = smoothstep(0.6, 1, unspool) * (0.25 + 0.75 * bl);
      c.save();
      c.shadowColor = rgba('signal', 0.9); c.shadowBlur = 14 + 16 * land;
      c.fillStyle = rgba('signal', a);
      c.fillRect(BX - 1.5, BY - 36, 3, 72);
      c.restore();
    }

    // --- the KV writes, under the caret ---------------------------------------------------------
    const writes = this.toks.filter((x) => x.k >= 184 && t >= x.t).reverse();
    writes.slice(0, 5).forEach((tk, i) => {
      const a = clamp((t - tk.t) / 0.12) * (1 - i * 0.2) * (1 - 0.6 * smoothstep(td, td + 0.4, t) * (i > 0 ? 1 : 0));
      const idx = tk.k === 191 ? (t < ts1 ? '191' : `${SLOTS}`) : String(tk.k - Math.round(shift));
      const over = tk.k === 191 && t < ts1;
      const s = tk.s.replace(/^ /, '·');
      mono(c, `kv[${idx}] ← '${s}' ${tk.id}${over ? '  overflow' : ''}`, BX + 60, 628 + i * 23 - (1 - clamp((t - tk.t) / 0.15)) * 8, over ? hexA(RED, 0.9 * a) : i === 0 ? hexA(MINT, 0.85 * a) : rgba('ash', 0.7 * a), 14, 'right');
    });

    // --- the oldest tokens, dimly, above the I --------------------------------------------------
    {
      const rowY = IY - 148;
      const off = shift * (this.rowLay[1]!.x - this.rowLay[0]!.x);
      const rx = IX - this.rowLay[0]!.w / 2 - off;
      mono(c, 'oldest →', EDGE - 14, rowY, rgba('graphite', 0.9 * ui), 12, 'right', 2);
      this.rowLay.forEach((r, i) => {
        let x = rx + r.x, y = rowY, a: number;
        const dx = x - IX;
        a = 0.5 * clamp(1 - dx / 760) * ui;
        if (i === 0) {
          const fl = t > te && t < td + 0.1 ? (hash(9, frameIdx(t)) > 0.45 ? 1 : 0.25) : 1;
          a = 0.85 * ui * fl * (1 - smoothstep(td, td + 0.45, t));
          y += 0.5 * 900 * fallT * fallT;
          c.save(); c.font = font(F.mono(500), 17); c.fillStyle = t > te ? hexA(RED, a) : rgba('signal', a); c.fillText(r.s, x, y); c.restore();
          mono(c, String(r.id), x + r.w / 2, y + 18, t > te ? hexA(RED, 0.7 * a) : rgba('signal', 0.6 * a), 10, 'center', 0);
          return;
        }
        if (a <= 0.01 || x > 1300) return;
        const self = r.id === 40;
        c.save(); c.font = font(F.mono(400), 17); c.fillStyle = self ? hexA(MINT, a * 0.9) : rgba('ash', a); c.fillText(r.s, x, y); c.restore();
        mono(c, String(r.id), x + r.w / 2, y + 18, self ? hexA(MINT, a * 0.6) : rgba('graphite', 1.4 * a), 10, 'center', 0);
      });
    }

    // --- the sung words, sitting on the string -------------------------------------------------
    const placed = new Map<Sung, number>(); // left edge (px along the string)
    let anchor: { x: number; y: number; size: number; go: boolean; start: number } | null = null;
    for (const sg of this.sung) {
      const { w, lay } = sg;
      if (t < w.start - 0.05) continue;
      // each new phrase pushes the older words left along the string (toward the old end) and out
      let push = 0;
      for (let q = sg.phrase + 1; q < this.phraseT.length; q++) push += prog(t, this.phraseT[q]! - 0.26, this.phraseT[q]! + 0.14, ease.inOutCubic);
      const fade = 1 - clamp(push * 1.7); // gone just before the next word lands in its place
      if (fade <= 0) continue;
      const prev = sg.after;
      let s0 = prev ? (placed.get(prev) ?? sg.at * Ltot) + prev.lay.width + sg.gap! : sg.at * Ltot;
      // drift toward the old end of the window; a new word slides in from the caret side
      if (!prev) s0 += 90 * (1 - prog(t, w.start - 0.04, w.start + 0.35, ease.outCubic)) - 10 * Math.max(0, t - w.start) - 260 * push;
      placed.set(sg, s0);
      const isGo = sg === this.sung[5];
      const lift = 14 + sg.size * 0.04;
      c.save();
      c.font = font(lay.family, sg.size);
      lay.glyphs.forEach((g, i) => {
        const k = prog(t, w.start - 0.04 + i * 0.035, w.start + 0.24 + i * 0.035, ease.outCubic);
        if (k <= 0) return;
        const P = pointAtLength(pts, lens, s0 + g.x + g.w / 2);
        c.save();
        c.translate(P.x, P.y);
        c.rotate(P.angle);
        c.globalAlpha = clamp(k * 1.3) * fade * (isGo ? 1 - 0.35 * smoothstep(td + 0.3, end, t) : 1) * (1 - 0.85 * this.toFloor(t));
        c.fillStyle = rgba('bone', 0.94);
        c.fillText(g.ch, -g.w / 2, -lift - (1 - k) * 28);
        c.restore();
      });
      c.restore();
      // the sampling moment: rivals under the string
      const P = pointAtLength(pts, lens, s0);
      if (!anchor || w.start > anchor.start) anchor = { x: IX + (P.x - IX) * zoom, y: IY + (P.y - lift - IY) * zoom, size: sg.size, go: isGo, start: w.start };
      drawRivals(c, stepFor(w), t, P.x + 6, P.y + 40, { size: 14, life: isGo ? 1.6 : 0.8 });
    }

    // --- counter beneath the I -----------------------------------------------------------------
    {
      const y = IY + 120;
      c.save();
      c.globalAlpha = ui;
      c.font = font(F.mono(500), 22);
      c.textAlign = 'center';
      c.fillStyle = full ? rgba('bone', 0.95) : rgba('ash', 0.85);
      c.fillText(`${String(used).padStart(3, '0')} / ${CTX}`, IX, y);
      c.restore();
      const fullA = smoothstep(0, 0.15, t - (this.tLand[6] ?? 1e9));
      if (fullA > 0) mono(c, t > td ? 'full · evicted 1' : 'full', IX, y + 24, hexA(RED, 0.8 * fullA), 13, 'center');
      // eviction label at the edge
      const ev = smoothstep(td, td + 0.15, t);
      if (ev > 0) {
        mono(c, 'evicted', EDGE - 14, IY - 96, hexA(RED, 0.9 * ev), 14, 'right', 2);
        mono(c, 'kv[0] freed', EDGE - 14, IY - 76, rgba('ash', 0.75 * ev), 13, 'right', 1);
      }
    }

    // --- the I: hangs at the left end; pushed out, snaps loose, falls into the dark -------------
    {
      const push = shift;
      let x = IX - 78 * push - 120 * fallT;
      let y = IY + 6 * push + 0.5 * 1200 * fallT * fallT;
      const sc = 1 - 0.6 * smoothstep(0, 0.6, fallT);
      const rot = -0.5 * fallT * fallT - 0.25 * smoothstep(0, 0.3, fallT);
      const sway = t < te ? Math.sin((t - t0) * 1.7) * 1.2 : 0;
      x += sway;
      // v3 out → hook3: the falling I comes to rest lying on hook3's floor, where hook3 keeps it as a ghost
      const land = prog(t, end - 0.36, end, ease.inOutCubic);
      let rotL = rot, scL = sc;
      if (land > 0) {
        x = lerp(x, IX + (LAND.x - IX) / Z1, land);
        y = lerp(y, IY + (LAND.y - IY) / Z1, land);
        rotL = lerp(rot, LAND.rot, land);
        scL = lerp(sc, LAND.h / IH, land);
      }
      // the thread from the I to slot 0: stretched by the push, snapped at td
      if (t >= te && t < td + 0.14) {
        const ix = x + 14, iy = y;
        if (t < td) {
          c.strokeStyle = hexA(TEAL, 0.7); c.lineWidth = 1.2;
          c.beginPath(); c.moveTo(ix, iy); c.lineTo(AX, AY); c.stroke();
        } else {
          const r = prog(t, td, td + 0.14, ease.outCubic);
          const mx = lerp(ix, AX, 0.5), my = lerp(iy, AY, 0.5);
          c.strokeStyle = hexA(TEAL, 0.7 * (1 - r)); c.lineWidth = 1.2;
          c.beginPath(); c.moveTo(AX, AY); c.lineTo(lerp(mx, AX, r), lerp(my, AY - 10, r)); c.stroke();
          c.beginPath(); c.moveTo(ix, iy); c.lineTo(lerp(mx, ix, r), lerp(my, iy + 12, r)); c.stroke();
        }
      }
      const flick = t > te + 0.02 && t < td ? (hash(5, frameIdx(t)) > 0.5 ? 1 : 0.3) : 1;
      const dim = smoothstep(0, 0.65, fallT);
      const a = flick * (1 - 0.82 * dim);
      // a faint fall trail
      if (fallT > 0.03 && t < end - 0.36) {
        for (let i = 1; i <= 5; i++) {
          const tt = Math.max(0, fallT - i * 0.022);
          const yy = IY + 6 + 0.5 * 1200 * tt * tt, xx = IX - 78 - 120 * tt;
          drawIBeam(c, xx, yy, IH * (1 - 0.6 * smoothstep(0, 0.6, tt)), { color: 'bone', alpha: 0.06 * (1 - i / 6) * (1 - dim), weight: 0.1, serif: 0.22 });
        }
      }
      c.save();
      c.translate(x, y);
      c.rotate(rotL);
      const landA = prog(t, end - 0.36, end, ease.inOutCubic);
      drawIBeam(c, 0, 0, IH * scL, {
        color: t > te && t < td ? '#F4C9C2' : landA > 0.5 ? 'graphite' : dim > 0.3 ? 'ash' : 'bone',
        alpha: lerp(a, 0.22, landA),
        glow: (18 + 10 * f.a.vocal) * (1 - dim),
        glowColor: t > te && t < td + 0.2 ? RED : 'signal',
        weight: 0.1, serif: 0.22,
      });
      c.restore();
      if (t > te && t < td + 0.2) mono(c, 'kv[0]', x, y - IH / 2 - 14, hexA(RED, 0.85 * flick * (1 - smoothstep(td, td + 0.2, t))), 13, 'center');
    }
    c.restore(); // zoom

    // --- Gato, small print -----------------------------------------------------------------------
    {
      const a = ui * 0.55 * (1 - 0.5 * smoothstep(td, end, t));
      const y = 880;
      mono(c, 'gato · 1.2B params · 604 tasks · one token stream · Reed et al. 2022', W / 2 + 120, y, rgba('ash', a), 13, 'center', 2);
      const items: [Kind, string][] = [['text', 'text'], ['image', 'image patch'], ['atari', 'atari frame'], ['joint', 'joint angle']];
      let x = W / 2 + 120 - 300;
      for (const [k, lab] of items) {
        c.save();
        c.globalAlpha = a * 1.4;
        c.translate(x, y + 26);
        if (k === 'text') { c.fillStyle = rgba('bone', 0.7); c.beginPath(); c.arc(0, 0, 2.6, 0, Math.PI * 2); c.fill(); }
        if (k === 'image') { c.fillStyle = hexA(VIOLET, 0.8); c.fillRect(-2.8, -2.8, 5.6, 5.6); }
        if (k === 'atari') { c.fillStyle = hexA(AMBER, 0.75); c.fillRect(-2.8, -2.8, 5.6, 5.6); c.fillStyle = rgba('ink', 1); c.fillRect(-1, -1, 2, 2); }
        if (k === 'joint') { c.strokeStyle = hexA(TEAL, 1); c.lineWidth = 1.4; c.rotate(-0.7); c.beginPath(); c.moveTo(-5, 0); c.lineTo(5, 0); c.stroke(); }
        c.restore();
        mono(c, lab, x + 10, y + 30, rgba('ash', a), 12, 'left', 1);
        x += 150;
      }
    }

    comp.draw(renderer, L.upload(), out);
    const kick = pulse(t, td, 0.14);
    const settle = prog(t, t0, t0 + 1.2, ease.inOutCubic);
    // v2: the breakdown. No bass, no kicks: no beat layer, no shake, no punch. Locked-off, the slowest
    // push of the film (in the canvas above); the eviction on "go" happens in silence. The impact is absence.
    const predict = anchor && !anchor.go ? { x: anchor.x, y: anchor.y, size: anchor.size, side: 'above' as const } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return { bloom: lerp(0.7, 0.6, settle), bloomThreshold: 0.78, halation: lerp(0.16, 0.14, settle), vignette: lerp(0.4, 0.55, settle), grain: lerp(0.05, 0.055, settle), ca: lerp(1, 0.6, settle) + 1.2 * kick, zoom: 1, shake: [0, 0], beatFx: 0, decode: 1, subs: 0, predict };
  }

}

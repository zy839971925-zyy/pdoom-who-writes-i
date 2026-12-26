// 2 · TOKENS (2.6 – 6.24) "I see sparks of AGI in your eyes".
// Hard cut from the prompt's ink door: the I-beam stands huge in the dark and settles into the first
// slot of a sentence that types itself. Every word is tokenized as it lands (BPE chips, real o200k ids)
// and lifted into a 3D embedding cloud (a vector from the origin per token). On "sparks" the vectors
// spark. On "AGI" the chip splits into ' AG' 19215 + 'I' 40: the I-beam was inside AGI (same id, same
// embedding as step 1). On "eyes" the cloud swirls into an iris whose fibres are the embedding points
// and whose attention lines run from every token to the pupil: the I.
//
// v3: the giant I leaves a phosphor persistence trail as it drops into its slot (kit/phosphor); the
// translation runs underneath as a second token stream: the Chinese line as the same tokenizer sees it
// (real o200k ids, kit/zhsub drawZhTokens), each phrase landing on its sung word: 我 · 7522 is not 40.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H, clearRT } from '../engine/gl';
import { LineBatch } from '../engine/lines';
import { LIN, rgba, HEX } from '../engine/palette';
import { F, font, measure, glyphX } from '../engine/type';
import { clamp, ease, hash, lerp, mulberry32, prog, smoothstep, frameIdx } from '../engine/util';
import { IB as drawIBeam } from './tokens-fx';
import { chipTint } from '../kit/chips';
import { STEPS } from '../kit/decode';
import { inkBg, extruded, bigChip, mono, sparkBurst, glowDot, hexA, pop, rise } from './tokens-fx';
import { camAdd, punchPost, punch as punchE, whipPost, kickClock } from '../kit/camera';
import { phosphorTrail } from '../kit/phosphor';

/** v2 slam-in: the chip arrives 40% oversize and slams down to rest in 0.1 s (no slow pop). */
const slamIn = (t: number, t0: number) => (t < t0 ? 0 : 1 + 0.4 * (1 - ease.outExpo(clamp((t - t0) / 0.1))));

type V3 = [number, number, number];
interface Tok { text: string; id: number; t: number; emb: V3; w: number; x: number; isI: boolean }

/** circuits' node rows (its graph is where the fibres land) */
const BUS_Y = [370, 535, 700, 870];
const ROW_S = 104; // row chip text size at scale 1
const ROW_FAM = F.archivo(100, 600);

export default class Tokens extends Scene {
  L = new Layer2D();
  G = new LineBatch(9000, { blend: 'add' });
  pts: V3[] = [];
  iris: { r: number; a: number; len: number; hue: number }[] = [];
  toks: Tok[] = [];
  T: Record<string, number> = {};
  rowW = 0;

  override init() {
    const line = this.ctx.lyrics.get('I see sparks');
    const ws = line.words;
    const T = this.T;
    T.I = ws[0]!.start; T.see = ws[1]!.start; T.sparks = ws[2]!.start; T.of = ws[3]!.start;
    T.agi = ws[4]!.start; T.ag2 = ws[4]!.syl?.[1]?.[0] ?? T.agi + 0.38; T.ag3 = ws[4]!.syl?.[2]?.[0] ?? T.agi + 0.68;
    T.in = ws[5]!.start; T.your = ws[6]!.start; T.eyes = ws[7]!.start;
    // point cloud: clustered "vocabulary" in 3D
    const rnd = mulberry32(4040);
    const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += rnd(); return (s - 2) / 0.58; };
    const centers: V3[] = [];
    for (let k = 0; k < 11; k++) centers.push([gauss() * 0.75, gauss() * 0.45, gauss() * 0.75]);
    for (let i = 0; i < 2600; i++) {
      if (i < 2000) {
        const c = centers[i % centers.length]!;
        const sc = 0.12 + 0.18 * hash(i % 11, 7);
        this.pts.push([c[0] + gauss() * sc, c[1] + gauss() * sc, c[2] + gauss() * sc]);
      } else this.pts.push([gauss() * 0.9, gauss() * 0.6, gauss() * 0.9]);
      // iris target: radius biased toward the collarette and the rim
      const u = rnd();
      const r = 0.3 + 0.7 * Math.pow(u, 0.8);
      this.iris.push({ r, a: rnd() * Math.PI * 2, len: 0.02 + 0.1 * rnd() * (1.2 - r), hue: rnd() });
    }
    // sentence tokens (real o200k ids from kit/decode)
    const steps = STEPS.slice(0, 8);
    const list: { text: string; id: number; t: number }[] = [];
    for (const s of steps) {
      for (let j = 0; j < s.toks.length; j++) {
        const [tx, id] = s.toks[j]!;
        let t = s.start;
        if (s.w === 'AGI') t = j === 0 ? T.agi : T.ag3;
        list.push({ text: tx, id, t: Math.max(t, s.gi === 0 ? T.I : t) });
      }
    }
    const embOf = (id: number, k: number): V3 => {
      if (id === 40) return [0.15, 0.62, -0.25];
      const a = k * 2.399 + 0.6, r = 0.75 + 0.35 * hash(id, 3);
      return [Math.cos(a) * r, (hash(id, 5) - 0.5) * 0.9, Math.sin(a) * r];
    };
    const c = this.L.ctx;
    c.font = font(ROW_FAM, ROW_S);
    let x = 0;
    this.toks = list.map((o, k) => {
      const isI = o.id === 40;
      const w = isI ? ROW_S * 0.62 : bigChip(c, 0, 0, o.text, o.id, { size: ROW_S, fam: ROW_FAM, measureOnly: true });
      const tk: Tok = { ...o, emb: embOf(o.id, k), w, x, isI };
      x += w + ROW_S * 0.16;
      return tk;
    });
    this.rowW = x - ROW_S * 0.16;
  }

  /** Projected point of the cloud for the current camera. */
  private proj(p: V3, cam: { yaw: number; pitch: number; cx: number; cy: number; s: number; d: number }) {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const x1 = p[0] * cy + p[2] * sy, z1 = -p[0] * sy + p[2] * cy;
    const y2 = p[1] * cp - z1 * sp, z2 = p[1] * sp + z1 * cp;
    const k = cam.d / (cam.d + z2);
    return { x: cam.cx + x1 * cam.s * k, y: cam.cy - y2 * cam.s * k, k, z: z2 };
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, T = this.T, end = this.ctx.end;
    const L = this.L; L.clear();
    const c = L.ctx;
    const G = this.G; G.clear();
    const kick = f.a.kick ?? 0;

    // ---------------------------------------------------------------- phases
    const shrink = prog(t, this.ctx.start, this.ctx.start + 0.16, ease.outExpo); // giant stem -> hero I-beam
    const settle = prog(t, T.see - 0.09, T.see + 0.03, ease.inOutCubic); // hero I-beam -> row slot
    const agiK = prog(t, T.agi - 0.12, T.agi + 0.1, ease.inOutCubic); // row goes up, AGI takes stage
    const backK = prog(t, T.in - 0.2, T.in + 0.12, ease.inOutCubic); // AG + I fly back into the row
    const irisK = prog(t, T.in - 0.18, T.eyes + 0.12, ease.inOutCubic); // cloud -> iris
    const busK = prog(t, end - 0.25, end, ease.inCubic); // v3: iris fibres → circuits' bus lines
    const kEyes = 5.99; // the kick after the sung "eyes" (5.81): the iris snaps fully open on it
    const lidK = 0.32 * prog(t, T.eyes - 0.04, T.eyes + 0.08, ease.outExpo) + 0.68 * prog(t, kEyes, kEyes + 0.06, ease.outExpo);

    inkBg(c, { cy: lerp(620, 590, irisK), glow: 0.9 + 0.3 * kick, grid: 0.05, gx: -t * 8 });

    // ---------------------------------------------------------------- embedding cloud
    const beat = f.beat;
    const snap = Math.floor(beat) + ease.outExpo(clamp((beat % 1) * 3));
    const cam = {
      yaw: -0.6 + 0.12 * (t - this.ctx.start) + 0.16 * snap,
      pitch: 0.32,
      cx: 960,
      cy: lerp(640, 600, agiK),
      s: lerp(300, 340, agiK) * (1 + 0.025 * kick),
      d: 3.4,
    };
    const cloudA = smoothstep(this.ctx.start, this.ctx.start + 0.12, t) * (1 - 0.45 * agiK * (1 - irisK));
    const ICX = 960, ICY = 590, IR = 300, PR = 92;
    const swirl = (1 - irisK) * 3.2;
    const ink = LIN.signal, tl = LIN.teal, vi = LIN.violet, bo = LIN.bone;
    // v2 metaphor: meaning is position. Each token, as it lands, pulls its nearest neighbours in the
    // cloud toward its embedding (gravity), so the vocabulary visibly re-clusters around the sentence.
    const wells: { e: V3; g: number }[] = [];
    for (const k of this.toks) { const g = rise(t, k.t + 0.04, 0.32); if (g > 0) wells.push({ e: k.emb, g }); }
    const q: V3 = [0, 0, 0];
    for (let i = 0; i < this.pts.length; i++) {
      const p0 = this.pts[i]!;
      q[0] = p0[0]; q[1] = p0[1]; q[2] = p0[2];
      let pulled = 0;
      for (const wl of wells) {
        const dx = wl.e[0] - p0[0], dy = wl.e[1] - p0[1], dz = wl.e[2] - p0[2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > 0.5) continue;
        const pull = 0.8 * wl.g * Math.exp(-d2 / 0.1);
        q[0] += dx * pull; q[1] += dy * pull; q[2] += dz * pull; pulled += pull;
      }
      const p = this.proj(q, cam);
      const ir = this.iris[i]!;
      const bk = ease.outExpo(clamp((t - this.ctx.start - 0.03 * hash(i, 11)) / 0.45));
      let x = lerp(W / 2, p.x, bk), y = lerp(H / 2, p.y, bk);
      let a = (0.35 + 0.65 * clamp((p.k - 0.75) * 1.8)) * cloudA * (0.55 + 0.45 * hash(i, 9));
      if (irisK > 0) {
        const ang = ir.a + swirl + 0.04 * (t - T.eyes);
        const rr = PR + (IR - PR) * ir.r;
        const ix = ICX + Math.cos(ang) * rr, iy = ICY + Math.sin(ang) * rr;
        x = lerp(x, ix, irisK); y = lerp(y, iy, irisK);
        a = lerp(a, 0.5 + 0.5 * hash(i, 4), irisK);
      }
      if (a < 0.01) continue;
      if (irisK > 0.02) {
        // fibre: radial stroke growing with irisK
        let ang = ir.a + swirl;
        let len = (3 + ir.len * IR) * irisK;
        // v3 out → circuits: in the last 0.25 s every fibre straightens into a horizontal bus line at one of
        // circuits' node rows (L22 370 · L14 535 · L6 700 · context 870), spread over its graph (x 880–1810)
        if (busK > 0) {
          const row = BUS_Y[Math.floor(hash(i, 21) * 4)]!;
          const bx = 880 + hash(i, 22) * 930, by = row + (hash(i, 23) - 0.5) * 10 * (1 - busK);
          const u = ease.inOutCubic(clamp(busK * (1.15 - 0.3 * hash(i, 24))));
          x = lerp(x, bx, u); y = lerp(y, by, u);
          { const a0 = Math.atan2(Math.sin(ang), Math.cos(ang)); ang = lerp(a0, Math.cos(a0) >= 0 ? 0 : a0 > 0 ? Math.PI : -Math.PI, u); }
          len = lerp(len, 30 + 90 * hash(i, 25), u);
        }
        const dx = Math.cos(ang) * len, dy = Math.sin(ang) * len;
        const col = busK > 0.6 ? (hash(i, 26) < 0.7 ? tl : ink) : ir.hue < 0.16 ? vi : ir.r < 0.25 ? bo : ir.hue < 0.6 ? ink : tl;
        const g = (ir.r < 0.22 ? 1.6 : 0.75) * (1 + 0.5 * kick) * (1 + 1.2 * busK);
        G.seg(x - dx * 0.5, y - dy * 0.5, 0, x + dx * 0.5, y + dy * 0.5, 0, 1.6, col[0] * g, col[1] * g, col[2] * g, a * 0.8);
      } else {
        const col = hash(i, 2) < 0.1 ? vi : pulled > 0.3 ? ink : tl;
        const pg = 1.3 * (1 + 2.2 * Math.min(1, pulled));
        G.seg(x, y, 0, x + 0.01, y, 0, 3.2 * p.k, col[0] * pg, col[1] * pg, col[2] * pg, Math.min(1, a * (1 + 1.2 * pulled)));
      }
    }
    // origin + axes (faint)
    const o0 = this.proj([0, 0, 0], cam);
    const axA = cloudA * (1 - irisK) * 0.5;
    if (axA > 0.01) {
      for (const ax of [[1.2, 0, 0], [0, 0.9, 0], [0, 0, 1.2]] as V3[]) {
        const q = this.proj(ax, cam), q2 = this.proj([-ax[0], -ax[1], -ax[2]], cam);
        G.seg(q2.x, q2.y, 0, q.x, q.y, 0, 1, 0.12, 0.22, 0.2, axA);
      }
    }

    // ---------------------------------------------------------------- row of chips
    // visible tokens so far; the row scrolls so they stay centred; it lifts to the top on AGI
    const shown = this.toks.filter((k) => t >= k.t);
    const lastX = (n: Tok[]) => (n.length ? n[n.length - 1]!.x + n[n.length - 1]!.w : 0);
    // smooth centre: interpolate between the centre before and after the newest token
    let cxRow = 0;
    if (shown.length) {
      const prev = shown.slice(0, -1), nk = shown[shown.length - 1]!;
      const a0 = prev.length ? lastX(prev) / 2 : nk.w / 2, a1 = lastX(shown) / 2;
      cxRow = lerp(a0, a1, rise(t, nk.t, 0.3));
    }
    const rowS = lerp(1, 0.52, agiK);
    const rowY = lerp(300, 196, agiK);
    // the big I-beam's flight into slot 0
    const slot0 = { x: W / 2 + (this.toks[0]!.x + this.toks[0]!.w / 2 - cxRow) * rowS, y: rowY - ROW_S * 0.3 * rowS };
    const rowTok = (k: Tok) => ({ x: W / 2 + (k.x - cxRow) * rowS, y: rowY, s: ROW_S * rowS });
    // hide AG/I in the row while they are on stage, until they fly back
    const onStage = (k: Tok) => k.t >= T.agi - 0.01 && k.t <= T.ag3 + 0.01 && t < T.in + 0.12;

    // vectors from origin to each token's embedding (behind the row)
    if (irisK < 1) {
      for (const k of shown) {
        if (onStage(k) && t < T.ag3) continue;
        const e = this.proj(k.emb, cam);
        const g = rise(t, k.t + 0.08, 0.35);
        if (g <= 0) continue;
        const ex = lerp(o0.x, e.x, g), ey = lerp(o0.y, e.y, g);
        const hot = k.isI ? 1 : 0;
        const sparkle = smoothstep(T.sparks, T.sparks + 0.05, t) * (1 - smoothstep(T.sparks + 0.4, T.sparks + 0.9, t));
        const gain = (k.isI ? 2.6 : 1.3) + 2.5 * sparkle + 1.5 * kick;
        const col = k.isI ? LIN.signal : hexLin(chipTint(k.id));
        const va = (1 - irisK) * (0.9 - 0.3 * agiK);
        G.seg(o0.x, o0.y, 0, ex, ey, 0, k.isI ? 3 : 2, col[0] * gain, col[1] * gain, col[2] * gain, va);
        // tip dot
        G.seg(ex, ey, 0, ex + 0.01, ey, 0, k.isI ? 11 : 8, col[0] * gain, col[1] * gain, col[2] * gain, va);
        // dashed tether from the chip to its vector tip ("lifted into embedding space")
        const rt = rowTok(k);
        if (!onStage(k) && agiK < 0.98) {
          const cx0 = rt.x + k.w * rowS * 0.5, cy0 = rt.y + ROW_S * rowS * 0.62;
          const n = 14;
          for (let j = 0; j < n; j += 2) {
            const a0 = j / n, a1 = (j + 1) / n;
            const ta = va * 0.45 * g * (1 - agiK);
            G.seg(lerp(cx0, ex, a0), lerp(cy0, ey, a0), 0, lerp(cx0, ex, a1), lerp(cy0, ey, a1), 0, 1, col[0] * 0.8, col[1] * 0.8, col[2] * 0.8, ta);
          }
        }
        // sparks: each vector's tip throws sparks on "sparks"
        sparkBurst(G, e.x, e.y, t, T.sparks + 0.02 * (k.x % 3), { n: 22, speed: 700, life: 0.75, seed: k.id % 997 + 3, gain: 3.2, color: col });
      }
    }
    // tip labels
    if (irisK < 0.6) {
      for (const k of shown) {
        if (onStage(k) && t < T.in) continue;
        const e = this.proj(k.emb, cam);
        const g = rise(t, k.t + 0.25, 0.25) * (1 - irisK / 0.6);
        if (g <= 0) continue;
        mono(c, `${JSON.stringify(k.text)} ${k.id}`, e.x + 12, e.y - 10, { size: 14, color: k.isI ? HEX.signal : hexA(chipTint(k.id), 0.9), alpha: g * 0.9 });
      }
      if (shown.length > 0) mono(c, 'embedding space · d_model=4096 (3 of 4096 axes shown)', o0.x - 210, o0.y + 210 * (1 - agiK) + 60, { size: 13, alpha: (1 - irisK) * 0.45 * smoothstep(T.see, T.see + 0.3, t) * (1 - agiK) });
    }

    // the row
    const rowA = 1 - 0.0 * irisK;
    for (const k of shown) {
      if (k === this.toks[0] && settle < 1) continue;
      if (onStage(k)) continue;
      const rt = rowTok(k);
      const pp = k.t <= T.I + 0.01 ? 1 : slamIn(t, k.t);
      // chip boundary snaps on ~0.1 s after the word (tokenization)
      const chipA = rise(t, k.t + 0.08, 0.18);
      c.save();
      c.translate(rt.x + k.w * rowS * 0.5, rt.y);
      c.scale(pp, pp);
      c.translate(-(rt.x + k.w * rowS * 0.5), -rt.y);
      if (k.isI) this.iChip(c, rt.x, rt.y, rt.s, chipA, rowA, 1);
      else bigChip(c, rt.x, rt.y, k.text, k.id, { size: rt.s, fam: ROW_FAM, alpha: rowA, boxAlpha: chipA, idAlpha: chipA, hot: 0.15 * smoothstep(T.sparks, T.sparks + 0.1, t) * (1 - smoothstep(T.sparks + 0.3, T.sparks + 0.8, t)) });
      c.restore();
    }
    // "sparks" itself: sparks off the word
    const sp = this.toks.find((k) => k.id === 144111)!;
    const sr = rowTok(sp);
    sparkBurst(G, sr.x + sp.w * rowS * 0.5, sr.y - ROW_S * 0.4, t, T.sparks + 0.03, { n: 60, speed: 1300, life: 0.9, seed: 77, gain: 3.5 });
    sparkBurst(G, sr.x + sp.w * rowS * 0.9, sr.y - ROW_S * 0.6, t, T.sparks + 0.18, { n: 30, speed: 900, life: 0.7, seed: 78, gain: 2.5, color: LIN.amber });

    // ---------------------------------------------------------------- the opening I-beam
    if (settle < 1) {
      // v3 phosphor persistence while the I drops into its slot (same path maths, sampled back in time)
      const st0 = this.ctx.start;
      phosphorTrail(c, t, (tt) => {
        const se = prog(tt, T.see - 0.09, T.see + 0.03, ease.inOutCubic), sh = prog(tt, st0, st0 + 0.16, ease.outExpo);
        return { x: lerp(W / 2, slot0.x, se), y: lerp(H / 2, slot0.y, se), h: lerp(lerp(H * 1.3, 430, sh), ROW_S, se) };
      }, (cc, x, y, h, a, k) => drawIBeam(cc, x, y, h, { color: k < 0.25 ? '#E8FFF6' : 'signal', alpha: a, weight: 0.085 }), { span: 0.11, n: 10, minSpeed: 900 });
      const h = lerp(lerp(H * 1.3, 430, shrink) * (1 + 0.04 * kick), ROW_S * 1.0, settle);
      const x = lerp(W / 2, slot0.x, settle), y = lerp(H / 2, slot0.y, settle);
      drawIBeam(c, x, y, h, { color: 'signal', glow: 30 + 40 * (1 - settle), weight: lerp(0.11, 0.085, settle) });
      const la = smoothstep(this.ctx.start + 0.1, this.ctx.start + 0.2, t) * (1 - settle);
      mono(c, 'step 001', W / 2 + 110, H / 2 - 150, { size: 18, color: HEX.signal, alpha: la, weight: 600 });
      mono(c, 'token 40 · "I"', W / 2 + 110, H / 2 - 124, { size: 18, color: HEX.signal, alpha: la });
      mono(c, 'p = 0.31   (You 0.22 · We 0.12 · They 0.07)', W / 2 + 110, H / 2 - 98, { size: 15, color: HEX.violet, alpha: la * 0.8 });
      if (settle > 0.6) glowDot(c, x, y, h * 0.9, HEX.signal, 0.25 * (1 - settle));
    }

    // ---------------------------------------------------------------- AGI on stage
    if (agiK > 0 && backK < 1) this.drawAGI(c, G, t, rowTok, backK);

    // ---------------------------------------------------------------- iris: pupil, lids, attention
    if (irisK > 0) {
      // attention: every token (row) -> pupil
      const weights = [0.34, 0.04, 0.12, 0.02, 0.09, 0.27, 0.03, 0.05, 0.04];
      for (let j = 0; j < this.toks.length; j++) {
        const k = this.toks[j]!;
        if (t < k.t) continue;
        const rt = rowTok(k);
        const x0 = rt.x + k.w * rowS * 0.5, y0 = rt.y + ROW_S * rowS * 0.5;
        const wgt = weights[j] ?? 0.05;
        const a = irisK * (0.25 + 1.6 * wgt);
        const col = k.isI ? LIN.signal : LIN.violet;
        const g = (k.isI ? 2.4 : 1.1) * (1 + kick);
        const n = 18;
        let px = x0, py = y0;
        const ex = ICX + (x0 - ICX) * 0.06, ey = ICY - PR * 0.2;
        for (let s = 1; s <= n; s++) {
          const u = s / n * irisK;
          const bx = lerp(lerp(x0, x0, u), lerp(x0, ex, u), u), by = lerp(lerp(y0, (y0 + ey) * 0.5 - 40, u), lerp((y0 + ey) * 0.5 - 40, ey, u), u);
          G.seg(px, py, 0, bx, by, 0, 1 + 6 * wgt, col[0] * g, col[1] * g, col[2] * g, a);
          px = bx; py = by;
        }
        if (wgt > 0.08) mono(c, `a=${wgt.toFixed(2)}`, x0 + 6, y0 + 40, { size: 12, color: k.isI ? HEX.signal : HEX.violet, alpha: irisK * 0.8 });
      }
      // limbal ring + pupil
      c.save();
      c.globalAlpha = irisK;
      c.beginPath(); c.arc(ICX, ICY, IR + 8, 0, Math.PI * 2);
      c.lineWidth = 3; c.strokeStyle = hexA(HEX.teal, 0.55); c.stroke();
      const pr = PR * (1 - 0.12 * kick - 0.3 * Math.max(0, punchE(t, kEyes, { pre: 0, half: 0.12 })));
      const g2 = c.createRadialGradient(ICX, ICY, pr * 0.6, ICX, ICY, pr * 1.35);
      g2.addColorStop(0, 'rgba(2,5,5,1)'); g2.addColorStop(0.7, 'rgba(2,5,5,0.95)'); g2.addColorStop(1, 'rgba(2,5,5,0)');
      c.fillStyle = g2; c.beginPath(); c.arc(ICX, ICY, pr * 1.35, 0, Math.PI * 2); c.fill();
      c.restore();
      // the pupil is the I
      drawIBeam(c, ICX, ICY, 118 * (0.6 + 0.4 * irisK), { color: 'signal', glow: 28 + 20 * kick, alpha: irisK });
      // highlight
      c.save(); c.globalAlpha = irisK * 0.8; c.fillStyle = rgba('ember', 0.85);
      c.beginPath(); c.ellipse(ICX + 58, ICY - 62, 13, 9, -0.6, 0, Math.PI * 2); c.fill(); c.restore();
      // lids (almond)
      if (lidK > 0) {
        const lw = lerp(380, 640, lidK), lh = lerp(40, 330, lidK);
        c.save();
        c.globalAlpha = lidK;
        c.lineWidth = 2;
        c.strokeStyle = hexA(HEX.bone, 0.7);
        for (const s of [-1, 1]) {
          c.beginPath();
          c.moveTo(ICX - lw, ICY + 10);
          c.bezierCurveTo(ICX - lw * 0.45, ICY + s * lh * 1.05, ICX + lw * 0.45, ICY + s * lh * 1.05, ICX + lw, ICY - 10);
          c.stroke();
        }
        c.strokeStyle = hexA(HEX.ash, 0.3);
        c.lineWidth = 1;
        for (const s of [-1, 1]) {
          c.beginPath();
          c.moveTo(ICX - lw * 0.96, ICY + 10 + s * 12);
          c.bezierCurveTo(ICX - lw * 0.45, ICY + s * lh * 1.22, ICX + lw * 0.45, ICY + s * lh * 1.22, ICX + lw * 0.96, ICY - 10 + s * 12);
          c.stroke();
        }
        c.restore();
        mono(c, 'L14·H7  attention: query = "eyes"', ICX - IR, ICY + IR + 62, { size: 14, color: HEX.violet, alpha: lidK * 0.8 });
        mono(c, 'pupil → token 40 "I"', ICX + IR - 170, ICY + IR + 62, { size: 14, color: HEX.signal, alpha: lidK * 0.8 });
      }
      // lyric: "in your" left, "eyes" right
      const inA = rise(t, T.in, 0.2), yourA = rise(t, T.your, 0.2);
      c.save();
      c.textBaseline = 'alphabetic';
      const sf = F.serif(400, true), ss = 132;
      c.font = font(sf, ss);
      c.fillStyle = rgba('bone', 0.92);
      c.textAlign = 'left';
      const iyw = measure('in your', sf, ss);
      // right-anchored next to the iris: "in" alone sits close to the eye, then slides left for "your"
      const lx = ICX - IR - 110 - lerp(measure('in', sf, ss), iyw, ease.outExpo(yourA));
      const yx = lx + glyphX('in your', 3, sf, ss);
      c.globalAlpha = inA; c.fillText('in', lx, 640 - 26 * (1 - inA));
      c.globalAlpha = yourA; c.fillText('your', yx, 640 - 26 * (1 - yourA));
      c.restore();
      const ey = slamIn(t, T.eyes);
      if (ey > 0) {
        c.save();
        c.translate(ICX + IR + 120, 640);
        c.scale(ey, ey);
        c.font = font(F.serif(600, true), 230);
        c.fillStyle = rgba('bone', 1);
        c.textBaseline = 'alphabetic';
        c.fillText('eyes', 0, 0);
        c.restore();
        mono(c, '" eyes" 9623 · p=0.62', ICX + IR + 130, 700, { size: 15, color: hexA(chipTint(9623), 0.9), alpha: rise(t, T.eyes + 0.1, 0.2) });
      }
    }

    // v3 out: the plate dims under the straightening fibres (the iris is becoming wiring)
    if (busK > 0) { c.fillStyle = `rgba(3,6,9,${(0.8 * busK).toFixed(3)})`; c.fillRect(0, 0, W, H); }
    comp.draw(renderer, L.upload(), out);
    G.render(renderer, out);
    // zoom punches on the AGI split and on eyes (no flash: it greys the ink)
    // v2 camera: type on the sung onset, camera on the kick; hold still between hits
    const hits: [number, number, number][] = [[3.03, 0.05, 8], [T.sparks + 0.02, 0.08, 14], [T.of, 0.035, 5], [T.agi, 0.06, 8], [4.62, 0.06, 8], [T.ag3, 0.1, 18], [T.in, 0.04, 5], [kEyes, 0.12, 20]];
    const cp = camAdd(
      ...hits.map(([h, s, sh]) => punchPost(t, h, s, { shake: sh })),
      whipPost(t, this.ctx.start, { dir: [-1, 0], dur: 0.08, dist: 900 }),
    );
    // predictions above the word being sung (the newest chip; the big lyric in the iris phase)
    const pred = this.predAnchor(t, shown, rowTok, rowS, agiK, irisK);
    return { bloom: 0.8, bloomThreshold: 0.7, halation: 0.1, ca: 1.0 + 1.2 * kick + (cp.ca ?? 0), grain: 0.045, vignette: 0.4, zoom: cp.zoom, shake: cp.shake, streak: cp.streak, wrap: cp.wrap, radial: cp.radial, exposure: cp.exposure, beatFx: 0.6, subs: 0, decode: 1, predict: pred };
  }

  private predAnchor(t: number, shown: Tok[], rowTok: (k: Tok) => { x: number; y: number; s: number }, rowS: number, agiK: number, irisK: number): PostOverrides['predict'] {
    const T = this.T;
    if (t < T.see - 0.02 || (t >= T.ag3 - 0.05 && t < T.in) || (t >= T.eyes - 0.03 && t < T.eyes + 0.12)) return { x: 0, y: 0, size: 0, mode: 'off' };
    if (irisK > 0.3) {
      const sf = F.serif(400, true);
      if (t >= T.eyes) return { x: 960 + 300 + 120, y: 640, size: 230, side: 'above' };
      return { x: 960 - 300 - 110 - measure(t >= T.your ? 'in your' : 'in', sf, 132), y: 640, size: 132, side: 'above' };
    }
    const k = shown[shown.length - 1];
    if (!k) return { x: 0, y: 0, size: 0, mode: 'off' };
    const r = rowTok(k);
    return agiK > 0.5 ? { x: r.x, y: r.y, size: ROW_S * rowS, side: 'below' } : { x: r.x, y: r.y, size: ROW_S * rowS, side: 'above' };
  }

  /** The I token's chip: a mint chip whose glyph is the serif I-beam. */
  private iChip(c: CanvasRenderingContext2D, x: number, y: number, s: number, chipA: number, a: number, hot: number) {
    const w = s * 0.62, top = y - s * 0.86, h = s * 1.12;
    c.save();
    c.globalAlpha *= a;
    c.beginPath(); c.roundRect(x, top, w, h, s * 0.14);
    c.fillStyle = hexA(HEX.signal, (0.14 + 0.2 * hot) * chipA); c.fill();
    c.lineWidth = Math.max(1.5, s * 0.02); c.strokeStyle = hexA(HEX.signal, (0.6 + 0.4 * hot) * chipA); c.stroke();
    c.restore();
    drawIBeam(c, x + w / 2, y - s * 0.3, s * 0.95, { color: 'signal', glow: 14 * hot, alpha: a });
    if (chipA > 0) mono(c, '40', x + w / 2, top + h + Math.max(16, s * 0.26), { size: Math.max(13, s * 0.2), color: HEX.signal, align: 'center', alpha: chipA * a, weight: 500 });
  }

  private drawAGI(c: CanvasRenderingContext2D, G: LineBatch, t: number, rowTok: (k: Tok) => { x: number; y: number; s: number }, backK: number) {
    const T = this.T;
    const S = 330, fam = F.archivo(112, 900);
    const wA = measure('A', fam, S), wAG = measure('AG', fam, S), wI = measure('I', fam, S);
    const split = prog(t, T.ag3, T.ag3 + 0.22, ease.outExpo);
    const gap = 70 * split;
    const total = wAG + wI + gap;
    const x0 = W / 2 - total / 2, by = 690;
    const xI = x0 + wAG + gap;
    const tAG = this.toks.find((k) => k.id === 19215)!, tI2 = this.toks.filter((k) => k.id === 40)[1]!;
    // fly back to the row
    const fb = backK;
    const ra = rowTok(tAG), ri = rowTok(tI2);
    const sc = lerp(1, ra.s / S, fb);
    c.save();
    // AG
    const aA = pop(t, T.agi, 0.3), gA = pop(t, T.ag2, 0.3);
    const agX = lerp(x0, ra.x + ra.s * 0.16 + ra.s * 0.28, fb), agY = lerp(by, ra.y, fb);
    c.save();
    c.translate(agX, agY); c.scale(sc, sc);
    if (aA > 0) { c.save(); c.translate(wA / 2, -S * 0.35); c.scale(aA, aA); c.translate(-wA / 2, S * 0.35); extruded(c, 'A', fam, S, 0, 0, { depth: 18, dx: 1.1, dy: 1.3, face: rgba('bone', 1) }); c.restore(); }
    if (gA > 0) { const wG = wAG - wA; c.save(); c.translate(wA + wG / 2, -S * 0.35); c.scale(gA, gA); c.translate(-(wA + wG / 2), S * 0.35); extruded(c, 'G', fam, S, wA, 0, { depth: 18, dx: 1.1, dy: 1.3, face: rgba('bone', 1) }); c.restore(); }
    c.restore();
    // the I: first a letter, then (on the split) the I-beam
    const iA = pop(t, T.ag3, 0.28);
    const iX = lerp(xI + wI / 2, ri.x + ri.s * 0.31, fb), iY = lerp(by - S * 0.36, ri.y - ri.s * 0.3, fb);
    if (iA > 0) {
      const hI = lerp(S * 0.74, ri.s * 0.95, fb) * iA;
      drawIBeam(c, iX, iY, hI, { color: 'signal', glow: 40 * (1 - fb), weight: 0.13 * (1 - fb) + 0.085 * fb, serif: 0.3 * (1 - fb) + 0.19 * fb });
      if (fb < 0.5) sparkBurst(G, iX, iY, t, T.ag3, { n: 70, speed: 1500, life: 0.8, seed: 404, gain: 3.5 });
    }
    // chips: one span for "AGI" while unsplit, then two
    const chipK = rise(t, T.agi + 0.15, 0.25) * (1 - fb);
    if (chipK > 0) {
      const top = by - S * 0.86, h = S * 1.1;
      c.lineWidth = 3;
      if (split < 0.02) {
        c.beginPath(); c.roundRect(x0 - 30, top, (t >= T.ag3 ? wAG + wI : wAG) + 60, h, 36);
        c.strokeStyle = hexA(chipTint(19215), 0.6 * chipK); c.fillStyle = hexA(chipTint(19215), 0.08 * chipK); c.fill(); c.stroke();
      } else {
        c.beginPath(); c.roundRect(x0 - 30, top, wAG + 50, h, 36);
        c.strokeStyle = hexA(chipTint(19215), 0.6 * chipK); c.fillStyle = hexA(chipTint(19215), 0.08 * chipK); c.fill(); c.stroke();
        c.beginPath(); c.roundRect(xI - 26, top, wI + 52, h, 36);
        c.strokeStyle = hexA(HEX.signal, 0.95 * chipK * split); c.fillStyle = hexA(HEX.signal, 0.16 * chipK * split); c.fill(); c.stroke();
        mono(c, "' AG' · 19215", x0 + wAG / 2, top + h + 44, { size: 24, color: chipTint(19215), align: 'center', alpha: split * chipK, weight: 500 });
        mono(c, "'I' · 40", xI + wI / 2, top + h + 44, { size: 24, color: HEX.signal, align: 'center', alpha: split * chipK, weight: 600 });
        mono(c, 'same id · same embedding as step 001', xI + wI / 2, top + h + 74, { size: 15, color: HEX.signal, align: 'center', alpha: split * chipK * 0.75 });
        mono(c, 'tokenizer: o200k_base', x0 - 26, top - 18, { size: 15, alpha: split * chipK * 0.6 });
      }
    }
    c.restore();
  }
}

function hexLin(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  const f = (v: number) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
}

// 21 · OMEGA — "The Omega Point's coming soon". Paper plate.
// The Chinchilla loss law L(N, D) = E + A/N^α + B/D^β (Hoffmann et al. 2022: E 1.69, A 406.4,
// B 410.7, α 0.34, β 0.28), drawn honestly: its iso-loss contours on the (log N, log D) plane,
// laid out as a floor seen in perspective. Infinity in perspective is a point: every line of
// constant tokens-per-parameter (D = r·N) runs parallel to the diagonal and converges on the
// central vanishing point, and the contours crowd toward the horizon as L → E. That vanishing
// point is the irreducible loss E = 1.69, which becomes Ω: the asymptote you never reach.
// The I-beam walks the compute-optimal ray (D ≈ 20 N) toward it, shrinking, never arriving.
// Opens on an ink disc at the centre (match cut from the moon), closes by diving into Ω (black).
// v2: sodium night (grade 0): warm lines on near-black, a gold Ω. Stop-start: the formula is set in four slams on
// the 8th grid (L(N,D) = · E · + A/N^α · + B/D^β), the floor dollies one step per kick (the iso-loss contours
// crowd toward the horizon in jumps, the I hops along the 20:1 ray), "soon" → kick 66.20 stamps Ω (punch), then
// the rush and the dive into Ω's dark face for the cut to flops.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font, layout } from '../engine/type';
import { clamp, ease, lerp, prog, pulse, TAU } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { kickClock, punch, punchPost, snapKick, PERIOD } from '../kit/camera';

const E = 1.69, A = 406.4, B = 410.7, AL = 0.34, BE = 0.28;
const VX = 960, VY = 540; // vanishing point (Ω)
const FOC = 820, HC = 0.62; // focal (px) and camera height (decades)
const XF = -Math.log10(20) / Math.SQRT2 + (1 / Math.SQRT2); // lateral of the D = 20·N ray (a = log N − 9, b = log D − 10)
const LEVELS = [3.2, 2.8, 2.5, 2.3, 2.15, 2.05, 2.0, 1.95, 1.9, 1.86, 1.83, 1.8, 1.78, 1.76, 1.745, 1.73, 1.72, 1.712, 1.706, 1.701, 1.698, 1.696, 1.694, 1.693, 1.692, 1.6915, 1.691, 1.6905];
const INK = '#E9D3A6'; // warm line ink on the sodium ground
const GOLD = '#FFB000', GROUND = '#0B0703', CORE = '#FFF0C8';

export const lossAt = (N: number, D: number) => E + A / Math.pow(N, AL) + B / Math.pow(D, BE);

export default class Omega extends Scene {
  L = new Layer2D();
  T = { moon: 0, the: 0, omega: 0, point: 0, coming: 0, soon: 0, soonEnd: 0 };
  contours: { L: number; pts: { a: number; b: number }[] }[] = [];

  override init() {
    const l = this.ctx.lyrics.get('Omega');
    const w = (s: string) => l.words.find((x) => x.w.toLowerCase().startsWith(s))!;
    const moon = this.ctx.lyrics.get('to the moon').words.find((x) => x.w === 'moon')!;
    this.T = { moon: moon.end, the: w('the').start, omega: w('omega').start, point: w('point').start, coming: w('coming').start, soon: w('soon').start, soonEnd: w('soon').end };
    for (const Lv of LEVELS) {
      const r = Lv - E, pts: { a: number; b: number }[] = [];
      for (let i = -90; i <= 90; i++) {
        const s = 1 / (1 + Math.exp(-i / 9));
        const u = s * r, v = (1 - s) * r;
        const a = Math.log10(Math.pow(A / u, 1 / AL)) - 9;
        const b = Math.log10(Math.pow(B / v, 1 / BE)) - 10;
        pts.push({ a, b });
      }
      this.contours.push({ L: Lv, pts });
    }
  }

  /** camera depth along the diagonal (decades): a slow dolly, then a rush on "coming soon" */
  zc(t: number) {
    const S = this.ctx.start, T = this.T;
    return -1.6 + 0.36 * kickClock(t, S + 0.05, { minS: 0.55, dur: 0.16, to: T.soon + 0.2 }) + 2.0 * prog(t, this.kSoon(), this.ctx.end, ease.inCubic);
  }
  kSoon() { return snapKick(this.T.soon, 0.12, 0.6); }
  proj(a: number, b: number, zc: number) {
    const z = (a + b) / Math.SQRT2 - zc, x = (a - b) / Math.SQRT2 - XF;
    if (z < 0.06) return null;
    return { x: VX + (FOC * x) / z, y: VY + (FOC * HC) / z, s: 1 / z };
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, T = this.T, S = this.ctx.start, End = this.ctx.end;
    void S;
    const L = this.L; L.clear(); const c = L.ctx;
    const zc = this.zc(t);
    c.fillStyle = GROUND; c.fillRect(0, 0, W, H);
    const glow = c.createRadialGradient(VX, VY, 20, VX, VY, 1100);
    glow.addColorStop(0, rgba(GOLD, 0.16)); glow.addColorStop(0.35, rgba('#FF5A1F', 0.05)); glow.addColorStop(1, rgba(GROUND, 0));
    c.fillStyle = glow; c.fillRect(0, 0, W, H);

    // dive into Ω at the end (fills the frame with ink for the cut to flops)
    const dive = prog(t, End - 0.4, End, ease.inCubic);
    const dz = Math.pow(26, dive);
    c.save();
    c.translate(VX, VY); c.scale(dz, dz); c.translate(-VX, -VY);
    const floorIn = prog(t, S, S + 0.26, ease.outExpo);
    c.globalAlpha = floorIn;
    this.drawFloor(c, t, zc);
    c.globalAlpha = 1;
    this.drawWalker(c, t, zc);
    this.drawDisc(c, t);
    this.drawArcText(c, t);
    this.drawRimZh(c, t);
    c.restore();
    // v3 eggs (paper-thin, bottom left; gone before the dive)
    if (dive < 0.3) {
      c.save(); c.globalAlpha = (1 - dive / 0.3) * prog(t, S + 0.2, S + 0.5);
      c.font = font(F.mono(400), 13); c.textAlign = 'left'; c.fillStyle = rgba(INK, 0.55);
      c.fillText('Teilhard de Chardin 1955 · Tipler 1994 · the Omega Point: complexity → ∞ at a finite end', 70, 1000);
      c.fillText('Ω = the loss you never reach: L(∞, ∞) = E · compute-optimal ≈ 20 tokens / parameter', 70, 1020);
      c.restore();
    }
    if (dive < 0.6) {
      c.globalAlpha = 1 - prog(dive, 0, 0.22); // clear the formula before the arc text grows into it
      this.drawFormula(c, t);
      this.drawComing(c, t);
      this.drawReadout(c, t, zc);
      c.globalAlpha = 1;
    }
    comp.draw(renderer, L.upload(), out, { mode: 'replace' });
    const pk = punchPost(t, this.kSoon(), 0.12, { shake: 22 });
    const pM = Math.max(0, punch(t, this.ctx.start + 0.005, { pre: 0, half: 0.1 })); // the moon's hit carries through the match cut
    const predict = t >= T.the && t < T.coming - 0.02 ? { x: VX + 300, y: VY - 230, size: 50, side: 'right' as const }
      : t >= T.coming && t < T.soon - 0.02 ? { x: VX - 300, y: 905, size: 124, side: 'above' as const } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return { paper: 0, grade: 0, bloom: 0.55, bloomThreshold: 0.8, halation: 0.1, grain: 0.045, vignette: 0.3 + 0.3 * dive, ca: 0.4 + 1.5 * dive + (pk.ca ?? 0),
      zoom: pk.zoom! * (1 + 0.06 * pM), shake: pk.shake, radial: pk.radial, exposure: pk.exposure! * (1 + 0.1 * pM), predict, subs: 0 };
  }

  drawFloor(c: CanvasRenderingContext2D, t: number, zc: number) {
    c.lineJoin = 'round'; c.lineCap = 'round';
    // horizon
    c.strokeStyle = rgba(INK, 0.35); c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, VY); c.lineTo(W, VY); c.stroke();
    c.font = font(F.mono(400), 13); c.fillStyle = rgba(INK, 0.5); c.textAlign = 'left';
    c.fillText('N, D → ∞', 70, VY - 10);
    c.textAlign = 'right'; c.fillText('horizon:  L → E', W - 70, VY - 10);
    // decade grid: lines of constant N (a = k) and constant D (b = k)
    const poly = (fn: (s: number) => [number, number], s0: number, s1: number, n: number) => {
      let started = false;
      c.beginPath();
      for (let i = 0; i <= n; i++) {
        const s = lerp(s0, s1, Math.pow(i / n, 2));
        const [a, b] = fn(s);
        const p = this.proj(a, b, zc);
        if (!p) { started = false; continue; }
        if (!started) { c.moveTo(p.x, p.y); started = true; } else c.lineTo(p.x, p.y);
      }
      c.stroke();
    };
    c.lineWidth = 1;
    for (let k = -3; k <= 14; k++) {
      c.strokeStyle = rgba(INK, 0.13);
      poly((s) => [k, s], -6, 60, 40);
      poly((s) => [s, k], -6, 60, 40);
    }
    // grid labels near the viewer: params along a = k at b = zc-ish
    c.font = font(F.mono(400), 12); c.fillStyle = rgba(INK, 0.5); c.textAlign = 'center';
    for (let k = -2; k <= 12; k++) {
      // where the N = 10^(k+9) line crosses the lower frame edge region
      for (let bb = -6; bb < 30; bb += 0.25) {
        const p = this.proj(k, bb, zc);
        if (p && p.y < 990 && p.y > 940 && p.x > 120 && p.x < 760) { c.fillText(`N 1e${k + 9}`, p.x, p.y - 6); break; }
      }
      for (let aa = -6; aa < 30; aa += 0.25) {
        const p = this.proj(aa, k, zc);
        if (p && p.y < 990 && p.y > 940 && p.x > 1160 && p.x < 1800) { c.fillText(`D 1e${k + 10}`, p.x, p.y - 6); break; }
      }
    }
    // rays of constant tokens-per-parameter: parallel to the diagonal → all converge on Ω
    const ratios = [0.5, 2, 5, 20, 100, 1000, 10000];
    for (const r of ratios) {
      const off = Math.log10(r) - 1; // b = a + off
      const bold = r === 20;
      c.strokeStyle = bold ? rgba(GOLD, 0.9) : rgba(INK, 0.16);
      c.lineWidth = bold ? 2.4 : 1;
      poly((s) => [s, s + off], -8, 80, 60);
      if (bold) {
        const p = this.proj(1.4 + zc / Math.SQRT2, 1.4 + zc / Math.SQRT2 + off, zc);
        const la = 1 - prog(t, this.T.coming - 0.15, this.T.coming + 0.05);
        if (p && la > 0 && p.y < 860) {
          c.save(); c.globalAlpha *= la; c.font = font(F.mono(500), 14); c.fillStyle = rgba(GOLD, 0.95); c.textAlign = 'left';
          c.fillText('D ≈ 20·N  compute-optimal', p.x + 16, p.y + 4); c.restore();
        }
      }
    }
    // iso-loss contours
    let lastLabelY = 1e9, lastCornerY = 1e9;
    for (const ct of this.contours) {
      // the contour's crossing with the D = 20N ray tells how far away it is; skip ones that crowd the horizon
      {
        const off0 = Math.log10(20) - 1;
        let lo0 = -6, hi0 = 40;
        for (let i = 0; i < 30; i++) { const m = (lo0 + hi0) / 2; if (lossAt(Math.pow(10, m + 9), Math.pow(10, m + off0 + 10)) > ct.L) lo0 = m; else hi0 = m; }
        const pc = this.proj(lo0, lo0 + off0, zc);
        if (!pc) continue;
        if (lastCornerY - pc.y < 8) continue; // thin the contours where they pile up at the horizon
        lastCornerY = pc.y;
      }
      const near = clamp((ct.L - E) / 0.4);
      c.strokeStyle = ct.L < 1.75 ? rgba(GOLD, 0.35 + 0.3 * near) : rgba(INK, 0.55);
      c.lineWidth = ct.L < 1.75 ? 1.1 : 1.5;
      let started = false;
      c.beginPath();
      for (const q of ct.pts) {
        const p = this.proj(q.a, q.b, zc);
        if (!p || p.y > 1200) { started = false; continue; }
        if (!started) { c.moveTo(p.x, p.y); started = true; } else c.lineTo(p.x, p.y);
      }
      c.stroke();
      // label where the contour crosses the D = 20N ray (on the walker's path)
      const off = Math.log10(20) - 1;
      // solve L(a, a+off) = Lv by bisection on a
      let lo = -6, hi = 40;
      for (let i = 0; i < 40; i++) {
        const m = (lo + hi) / 2;
        const Lm = lossAt(Math.pow(10, m + 9), Math.pow(10, m + off + 10));
        if (Lm > ct.L) lo = m; else hi = m;
      }
      const p = this.proj(lo, lo + off, zc);
      // labels only below the disc and well spaced (they used to stack into a column under Ω)
      if (p && p.y < 830 && p.y > VY + 170 && lastLabelY - p.y > 52) {
        lastLabelY = p.y;
        const sz = clamp(11 + 30 * p.s, 11, 22);
        c.font = font(F.mono(500), sz); c.textAlign = 'right'; c.fillStyle = ct.L < 1.75 ? rgba(GOLD, 0.95) : rgba(INK, 0.75);
        c.fillText(ct.L.toFixed(ct.L < 1.7 ? 4 : ct.L < 1.75 ? 3 : 2), p.x - 10, p.y - 4);
      }
    }
  }

  /** the walker's depth: one hop per 8th note (stop-motion), accelerating into the dive */
  walkD(t: number) {
    const S = this.ctx.start, E8 = PERIOD / 2;
    const n = Math.floor((t - S) / E8), f = ease.outExpo(clamp(((t - S) - n * E8) / 0.09));
    const q = S + (n + f) * E8;
    return lerp(1.45, 9.0, Math.pow(prog(q, S, this.ctx.end), 1.4));
  }

  /** the I-beam walking the compute-optimal ray away from us */
  drawWalker(c: CanvasRenderingContext2D, t: number, zc: number) {
    const S = this.ctx.start;
    const d = this.walkD(t); // depth from the camera
    const off = Math.log10(20) - 1;
    const zAbs = zc + d; // z of the walker
    const a = zAbs * Math.SQRT2 / 2 - off / 2, b = a + off;
    const p = this.proj(a, b, zc);
    if (!p) return;
    const h = 150 * p.s * 1.45;
    const appear = prog(t, S + 0.08, S + 0.2);
    c.fillStyle = 'rgba(255,176,0,0.14)';
    c.beginPath(); c.ellipse(p.x, p.y, h * 0.32, h * 0.06, 0, 0, TAU); c.fill();
    drawIBeam(c, p.x, p.y - h / 2, h, { color: CORE, alpha: appear, glow: 14, glowColor: GOLD });
  }

  discState(t: number) {
    const S = this.ctx.start, T = this.T;
    const k = prog(t, S + 0.02, T.the + 0.05, ease.inOutCubic);
    const r = lerp(230, 96, k) * (1 + 0.06 * pulse(t, T.point, 0.12) + 0.22 * Math.max(0, punch(t, this.kSoon(), { pre: 0.3, half: 0.1 })));
    return { r, k };
  }

  drawDisc(c: CanvasRenderingContext2D, t: number) {
    const T = this.T;
    const { r } = this.discState(t);
    // ticks around (like rays converging)
    const tk = prog(t, T.the, T.the + 0.3, ease.outCubic);
    c.save(); c.translate(VX, VY);
    for (let i = 0; i < 120; i++) {
      const an = (i / 120) * TAU;
      const big = i % 10 === 0;
      const r0 = r + 10, r1 = r + 10 + (big ? 22 : 10) * tk;
      c.strokeStyle = rgba(INK, big ? 0.7 : 0.35); c.lineWidth = big ? 1.6 : 1;
      c.beginPath(); c.moveTo(Math.cos(an) * r0, Math.sin(an) * r0); c.lineTo(Math.cos(an) * r1, Math.sin(an) * r1); c.stroke();
    }
    const face = c.createRadialGradient(-r * 0.3, -r * 0.35, 4, 0, 0, r);
    face.addColorStop(0, '#2A1A04'); face.addColorStop(1, '#070401');
    c.fillStyle = face;
    c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    const stampK = clamp(1 - (t - this.kSoon()) / 0.5) * (t >= this.kSoon() ? 1 : 0);
    c.shadowColor = rgba(GOLD, 0.9); c.shadowBlur = 18 + 40 * stampK;
    c.strokeStyle = rgba(GOLD, 0.95); c.lineWidth = 3 + 3 * stampK; c.beginPath(); c.arc(0, 0, r - 4, 0, TAU); c.stroke();
    c.shadowBlur = 0;
    // glyph: E (the irreducible loss) → Ω on "Omega"
    const m = prog(t, T.omega, T.omega + 0.14, ease.outCubic);
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    if (m < 1) {
      c.globalAlpha = 1 - m;
      c.font = font(F.serif(600, true), r * 1.15); c.fillStyle = rgba(INK, 1);
      c.fillText('E', 0, r * 0.36);
    }
    if (m > 0) {
      c.globalAlpha = m;
      const sc = lerp(1.4, 1, m);
      c.save(); c.scale(sc, sc);
      c.font = font(F.serif(600), r * 1.3); c.fillStyle = rgba(GOLD, 1);
      c.shadowColor = rgba(GOLD, 1); c.shadowBlur = 24;
      c.fillText('Ω', 0, r * 0.42);
      c.shadowBlur = 0; c.fillStyle = rgba(CORE, 0.85); c.fillText('Ω', 0, r * 0.42);
      c.restore();
    }
    c.globalAlpha = 1;
    c.restore();
  }

  /**
   * v3 zh: engraved round Ω's rim on the lower arc (glyphs upright, their feet on the rim, reading left → right),
   * shrinking with the disc and carried into the dive. scaling's tail line is engraved there first.
   */
  drawRimZh(c: CanvasRenderingContext2D, t: number) {
    const { r } = this.discState(t);
    const Rr = r + 72;
    c.save();
    c.shadowColor = rgba(GOLD, 0.6); c.shadowBlur = 8;
    // rim engraving (was the zh line; in-scene zh removed 2026-12-22): Teilhard / Tipler, small caps round the lower arc
    {
      const txt = 'Ω · TEILHARD DE CHARDIN · LE PHÉNOMÈNE HUMAIN 1955 · TIPLER 1994 · dS/dt → 0 ·';
      const sz = lerp(17, 14, clamp((230 - r) / 134));
      c.font = font(F.mono(400), sz); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = rgba(CORE, 0.55);
      const ws = Array.from(txt).map((ch) => c.measureText(ch).width + sz * 0.18);
      const tot = ws.reduce((a, b) => a + b, 0);
      let u = tot / 2;
      for (const [k, ch] of Array.from(txt).entries()) {
        const w = ws[k]!; const an = Math.PI / 2 + (u - w / 2) / Rr; u -= w;
        c.save(); c.translate(VX + Rr * Math.cos(an), VY + Rr * Math.sin(an)); c.rotate(an - Math.PI / 2); c.fillText(ch, 0, 0); c.restore();
      }
    }
    c.restore();
    // v3 ghost ← scaling: the moon's SM grid still faintly inside the disc
    c.save(); c.beginPath(); c.arc(VX, VY, r - 6, 0, TAU); c.clip();
    c.strokeStyle = rgba(INK, 0.06); c.lineWidth = 1;
    for (let i = -6; i <= 6; i++) { c.beginPath(); c.moveTo(VX + i * r / 6.5, VY - r); c.lineTo(VX + i * r / 6.5, VY + r); c.stroke(); c.beginPath(); c.moveTo(VX - r, VY + i * r / 6.5); c.lineTo(VX + r, VY + i * r / 6.5); c.stroke(); }
    c.restore();
  }

  /** "The Omega Point's" on an arc over the disc, word by word */
  drawArcText(c: CanvasRenderingContext2D, t: number) {
    const T = this.T;
    const fam = F.archivo(112, 900), size = 50, R = 262;
    const text = 'THE OMEGA POINT’S';
    const lay = layout(text, fam, size, 7);
    const wordT = [T.the, T.the, T.the, T.the, T.omega, T.omega, T.omega, T.omega, T.omega, T.omega, T.point, T.point, T.point, T.point, T.point, T.point, T.point];
    const span = lay.width / R;
    c.save(); c.translate(VX, VY);
    c.font = font(fam, size); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    lay.glyphs.forEach((g, i) => {
      const tw = wordT[i] ?? T.point;
      const k = prog(t, tw, tw + 0.14, ease.outBack);
      if (k <= 0 || g.ch === ' ') return;
      const an = -Math.PI / 2 - span / 2 + (g.x + g.w / 2) / R;
      c.save(); c.rotate(an + Math.PI / 2);
      c.fillStyle = rgba(INK, clamp(k));
      c.fillText(g.ch, 0, -R - 22 * (1 - k));
      c.restore();
    });
    c.restore();
  }

  drawFormula(c: CanvasRenderingContext2D, t: number) {
    const T = this.T, S = this.ctx.start;
    const a = 1;
    if (t < S) return;
    // four slams on the 8th grid: [L(N, D) =] [E] [+ A/N^α] [+ B/D^β]
    const E8 = PERIOD / 2;
    const groupOf = (i: number) => (i <= 5 ? 0 : i <= 6 ? 1 : i <= 12 ? 2 : 3);
    const fam = F.serif(500, true), famR = F.serif(500), sz = 66, y = 176;
    // pieces: [text, family, size, dy, highlight?]
    const pcs: [string, string, number, number, boolean][] = [
      ['L', fam, sz, 0, false], ['(', famR, sz, 0, false], ['N', fam, sz, 0, false], [', ', famR, sz, 0, false], ['D', fam, sz, 0, false], [')  =  ', famR, sz, 0, false],
      ['E', fam, sz, 0, true], ['  +  ', famR, sz, 0, false],
      ['A', fam, sz, 0, false], [' / ', famR, sz, 0, false], ['N', fam, sz, 0, false], ['α', fam, sz * 0.62, -28, false], ['  +  ', famR, sz, 0, false],
      ['B', fam, sz, 0, false], [' / ', famR, sz, 0, false], ['D', fam, sz, 0, false], ['β', fam, sz * 0.62, -28, false],
    ];
    let wsum = 0;
    const ws = pcs.map(([s, fm, z]) => { c.font = font(fm, z); const w = c.measureText(s).width + (s === 'α' || s === 'β' ? 4 : 0); wsum += w; return w; });
    let x = VX - wsum / 2;
    const hi = prog(t, T.omega, T.omega + 0.15);
    let ex = 0;
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    pcs.forEach(([s, fm, z, dy, h], i) => {
      c.font = font(fm, z);
      const tg = S + groupOf(i) * E8;
      const kk = prog(t, tg, tg + 0.08, ease.outExpo);
      if (kk > 0) {
        c.fillStyle = h ? rgba(hi > 0 ? GOLD : INK, kk * a) : rgba(INK, 0.92 * kk * a);
        c.fillText(s, x, y + dy - 18 * (1 - kk));
      }
      if (h) ex = x + ws[i]! / 2;
      x += ws[i]!;
    });
    c.font = font(F.mono(400), 15); c.textAlign = 'center'; c.fillStyle = rgba(INK, 0.6 * prog(t, S + 3 * E8, S + 3 * E8 + 0.1));
    c.fillText('E = 1.69   A = 406.4   B = 410.7   α = 0.34   β = 0.28        Hoffmann et al. 2022 (Chinchilla)', VX, y + 38);
    // leader from E down to the disc
    if (hi > 0) {
      const { r } = this.discState(t);
      const y0 = y + 14, y1 = VY - r - 40;
      c.setLineDash([3, 5]); c.strokeStyle = rgba(GOLD, 0.8 * hi * a); c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(ex, y0); c.quadraticCurveTo(ex, (y0 + y1) / 2, lerp(ex, VX, 0.5), (y0 + y1) / 2); c.quadraticCurveTo(VX, (y0 + y1) / 2, VX, lerp(y0, y1, hi)); c.stroke();
      c.setLineDash([]);
      c.font = font(F.mono(500), 14); c.fillStyle = rgba(GOLD, hi * a); c.textAlign = 'left';
      c.textAlign = 'center'; c.fillText('irreducible loss', ex, y - 72); c.textAlign = 'left';
    }
  }

  drawComing(c: CanvasRenderingContext2D, t: number) {
    const T = this.T;
    const fam = F.serif(500, true), size = 124;
    const line = 'coming soon';
    const lay = layout(line, fam, size);
    const x0 = VX - lay.width / 2, y = 905;
    c.font = font(fam, size); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    for (const [w, tw, gi] of [['coming', T.coming, 0], ['soon', T.soon, 7]] as [string, number, number][]) {
      const k = prog(t, tw, tw + 0.16, ease.outCubic);
      if (k <= 0) continue;
      // paper knock-out behind the word so the floor lines don't cross it
      const gx = x0 + lay.glyphs[gi]!.x;
      const ww = c.measureText(w).width;
      c.save(); c.globalAlpha *= k; c.fillStyle = rgba(GROUND, 0.9);
      c.beginPath(); c.roundRect(gx - 18, y - size * 0.78 + 20 * (1 - k), ww + 36, size * 1.02, 18); c.fill(); c.restore();
      c.fillStyle = w === 'soon' ? rgba(GOLD, k) : rgba(INK, k);
      c.fillText(w, gx, y + 20 * (1 - k));
    }
  }

  drawReadout(c: CanvasRenderingContext2D, t: number, zc: number) {
    const S = this.ctx.start;
    const d = this.walkD(t);
    const off = Math.log10(20) - 1;
    const zAbs = zc + d;
    const a = zAbs * Math.SQRT2 / 2 - off / 2, b = a + off;
    const N = Math.pow(10, a + 9), D = Math.pow(10, b + 10);
    const Lv = lossAt(N, D);
    const al = prog(t, S + 0.1, S + 0.3);
    c.font = font(F.mono(500), 18); c.textAlign = 'right'; c.fillStyle = rgba(INK, 0.8 * al);
    c.fillText(`N ${N.toExponential(1).replace('e+', 'e')}   D ${D.toExponential(1).replace('e+', 'e')}`, W - 70, 610);
    c.font = font(F.mono(600), 28); c.fillStyle = rgba(GOLD, al);
    c.fillText(`L = ${Lv.toFixed(4)}  →  1.69`, W - 70, 648);
  }
}

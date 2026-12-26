// 15 · OPTIM (45.324 – 49.869) "And you're optimizing, accelerating".
// A wireframe loss landscape (a 2D slice: a funnel scored by a spiral valley, the gravity well of
// `singular` turned into a loss surface). A real Adam run (β₁ 0.9, β₂ 0.999, lr warmup over 60 steps,
// then a jolt to 2× on "accelerating") is integrated in init(); the ball (carrying the I) follows it
// with its momentum trail, the update vector m̂/√v̂ drawn at the ball. Steps per second grow
// exponentially, the spiral tightens, so the ball accelerates by itself. The sung words trail the
// ball like a banner and stretch (wider Archivo cuts, looser tracking) with its screen speed.
// The camera dives into the minimum at the end (hand-off to `atoms`: the I at screen centre).
import * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D } from '../engine/gl';
import { LineBatch } from '../engine/lines';
import { LIN, rgba } from '../engine/palette';
import { F, font, layout, type TextLayout } from '../engine/type';
import { clamp, ease, lerp, prog, smoothstep, TAU } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { makeBg, setBg, word, land, txt, mono, mul, mix3, W, H } from './stable-kit';
import type { Word } from '../engine/lyrics';
import { kicksIn, punch, hitShake, camAdd, burstPost } from '../kit/camera';
import { setMemFn } from '../kit/hudstate';
import { ANOMALY } from '../kit/subliminal';
import { phosphorTrail } from '../kit/phosphor';
import { hash } from '../engine/util';

type RGB = [number, number, number];
const K = 3.2; // spiral pitch
function fLoss(x: number, y: number) {
  const r = Math.hypot(x, y) + 1e-6, th = Math.atan2(y, x);
  const g = Math.min(1, r / 0.8) * Math.exp(-(Math.max(0, r - 3.4) ** 2) * 0.8);
  const bumps = 0.07 * Math.sin(1.7 * x + 0.4) * Math.cos(1.3 * y - 0.2) + 0.04 * Math.sin(3.1 * x - 2.3 * y);
  return -0.5 / Math.sqrt(r * r + 0.25) + 1.8 * (1 - Math.cos(th - K * Math.log(r))) * g * 0.5 + 0.25 * bumps * smoothstep(0.6, 2.0, r);
}
const ZS = 0.62; // visual height scale

export default class Optim extends Scene {
  bg = makeBg();
  lb = new LineBatch(30000);
  L = new Layer2D();
  cam = new THREE.PerspectiveCamera(38, W / H, 0.05, 100);
  w: Record<string, Word> = {};
  grid: Float32Array[] = []; // polylines of world xyz
  gridCol: Float32Array[] = []; // per-vertex brightness
  path: { x: number; y: number; m: [number, number]; s: [number, number]; lr: number; loss: number }[] = [];
  t0 = 45.324;
  kJolt = 0;
  lays: Record<string, TextLayout[]> = {};
  widths = [62, 75, 87.5, 100, 112.5, 125];
  /** v2 顿挫: optimizer steps land on the kicks. Between kicks the run holds still; on a kick it jumps
   *  (outExpo, 0.15 s) to where the continuous run would be at the next kick. */
  kq: number[] = [];
  warp(t: number) {
    const K = this.kq;
    let i = 0; while (i + 1 < K.length && K[i + 1]! <= t) i++;
    const a = K[i]!, b = K[i + 1] ?? a + 0.4545;
    return a + (b - a) * ease.outExpo(clamp((t - a) / 0.15));
  }

  // steps as a function of time: rate grows exponentially
  stepAt = (t: number) => { const r0 = 14, tau = 2.0; return r0 * tau * (Math.exp(Math.max(0, t - this.t0 - 0.15) / tau) - 1); };

  override init() {
    const ly = this.ctx.lyrics;
    for (const k of ['And', "you're", 'optimizing', 'accelerating']) this.w[k] = word(ly, "And you're optimizing", k);
    this.kJolt = this.stepAt(this.w.accelerating!.start);
    this.kq = [this.t0, ...kicksIn(this.t0 + 0.1, this.ctx.end + 1, 0.5).map((k) => k[0])];
    // ---- Adam
    const r0 = 3.0, th0 = K * Math.log(r0);
    let x = r0 * Math.cos(th0), y = r0 * Math.sin(th0);
    let m = [0, 0], v = [0, 0];
    const b1 = 0.9, b2 = 0.999, eps = 1e-8, h = 1e-4;
    this.path.push({ x, y, m: [0, 0], s: [0, 0], lr: 0, loss: fLoss(x, y) });
    for (let k = 1; k <= 420; k++) {
      const g = [(fLoss(x + h, y) - fLoss(x - h, y)) / (2 * h), (fLoss(x, y + h) - fLoss(x, y - h)) / (2 * h)];
      m = [b1 * m[0]! + (1 - b1) * g[0]!, b1 * m[1]! + (1 - b1) * g[1]!];
      v = [b2 * v[0]! + (1 - b2) * g[0]! ** 2, b2 * v[1]! + (1 - b2) * g[1]! ** 2];
      const mh = [m[0]! / (1 - b1 ** k), m[1]! / (1 - b1 ** k)], vh = [v[0]! / (1 - b2 ** k), v[1]! / (1 - b2 ** k)];
      const lr = 0.03 * Math.min(1, k / 60) * (k >= this.kJolt ? 1.8 : 1);
      const s: [number, number] = [mh[0]! / (Math.sqrt(vh[0]!) + eps), mh[1]! / (Math.sqrt(vh[1]!) + eps)];
      x -= lr * s[0]; y -= lr * s[1];
      this.path.push({ x, y, m: [mh[0]!, mh[1]!], s, lr, loss: fLoss(x, y) });
    }
    // ---- wireframe grid (x lines and y lines), world: X = x, Y = height, Z = y
    const N = 56, S = 96, E = 4.4; // v3: 96 samples per line (was 150): same look, ~35 % fewer segments (perf)
    for (let dir = 0; dir < 2; dir++) for (let i = 0; i <= N; i++) {
      const u = -E + (2 * E * i) / N;
      const pts = new Float32Array((S + 1) * 3), col = new Float32Array(S + 1);
      for (let j = 0; j <= S; j++) {
        const vv = -E + (2 * E * j) / S;
        const px = dir ? vv : u, py = dir ? u : vv;
        const fz = fLoss(px, py);
        pts[j * 3] = px; pts[j * 3 + 1] = fz * ZS; pts[j * 3 + 2] = py;
        col[j] = clamp(1 - (fz + 0.75) / 1.6);
      }
      this.grid.push(pts); this.gridCol.push(col);
    }
    for (const k of ['optimizing,', 'accelerating,']) this.lays[k] = this.widths.map((wd) => layout(k, F.archivo(wd, 800), 104));
    // v3: the plate's step/loss on the real run's scale (resumed from ckpt 143 000 after singular's NaN); the HUD
    // banner reads the same numbers. Loss shown = the slice height mapped onto the run's loss (2.45 → ~2.13).
    let lo = Infinity; for (const p of this.path) lo = Math.min(lo, p.loss);
    this.lossLo = lo; this.lossHi = this.path[0]!.loss;
    setMemFn('optim', (t) => { const kb = this.stepAt(this.warp(t)); const i = Math.min(this.path.length - 1, Math.max(1, Math.round(kb))); return { step: 143_000 + Math.floor(kb), loss: this.showLoss(this.path[i]!.loss) }; });
  }
  lossLo = 0; lossHi = 1;
  showLoss(l: number) { return 2.13 + 0.32 * clamp((l - this.lossLo) / Math.max(1e-6, this.lossHi - this.lossLo)); }

  ballAt(k: number) {
    const P = this.path, i = Math.max(0, Math.min(P.length - 2, Math.floor(k))), f = clamp(k - i);
    const a = P[i]!, b = P[i + 1]!;
    // smooth (quadratic blend with neighbours)
    const x = lerp(a.x, b.x, f), y = lerp(a.y, b.y, f);
    return { x, y, z: fLoss(x, y) * ZS + 0.07, i, a, b, f };
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, w = this.w, end = this.ctx.end;
    const kb = this.stepAt(this.warp(t));
    const ball = this.ballAt(kb);
    const tAcc = w.accelerating!.start;

    // ---- camera: orbit + follow, dive into the minimum at the end
    const dive = prog(t, end - 0.5, end, ease.inCubic);
    const intro = prog(t, this.t0, this.t0 + 1.0, ease.outCubic);
    // azimuth locked to the ball's polar angle: its tangential motion always runs screen-right
    // (the landscape spins under it instead, faster and faster)
    const thB = Math.atan2(ball.y, ball.x);
    const az = thB + lerp(-0.7, -0.12, intro);
    const el = lerp(lerp(1.15, 0.78, intro), 1.45, dive);
    const dist = lerp(lerp(12, 6.4, intro), 1.7, dive) * lerp(1, 0.8, smoothstep(tAcc, end - 0.5, t));
    const follow = lerp(0.8, 1, dive);
    const side = lerp(1.1, 0, dive);
    const tx = ball.x * follow - Math.sin(az) * side, tz = ball.y * follow + Math.cos(az) * side, ty = lerp(-0.2, ball.z, dive);
    const cam = this.cam;
    cam.position.set(tx + dist * Math.cos(el) * Math.cos(az), ty + dist * Math.sin(el), tz + dist * Math.cos(el) * Math.sin(az));
    cam.up.set(Math.sin(dive * 2.2), 1, 0).normalize();
    cam.lookAt(tx, ty, tz);
    cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const pm = cam.projectionMatrix.elements, vm = cam.matrixWorldInverse.elements;
    const proj = (x: number, y: number, z: number) => {
      const cx = vm[0]! * x + vm[4]! * y + vm[8]! * z + vm[12]!;
      const cy = vm[1]! * x + vm[5]! * y + vm[9]! * z + vm[13]!;
      const cz = vm[2]! * x + vm[6]! * y + vm[10]! * z + vm[14]!;
      const X = pm[0]! * cx + pm[4]! * cy + pm[8]! * cz + pm[12]!;
      const Y = pm[1]! * cx + pm[5]! * cy + pm[9]! * cz + pm[13]!;
      const Wc = pm[3]! * cx + pm[7]! * cy + pm[11]! * cz + pm[15]!;
      return { x: (X / Wc * 0.5 + 0.5) * W, y: (0.5 - Y / Wc * 0.5) * H, d: -cz, ok: Wc > 0.05 };
    };

    setBg(this.bg, W / 2, H * 0.55, 0.3, 1100);
    this.bg.render(renderer, out);
    const lb = this.lb; lb.clear();
    const fadeIn = smoothstep(this.t0 - 0.05, this.t0 + 0.22, t);

    // ---- wireframe
    const pulse = Math.exp(-((f.beatPhase) * 5));
    for (let li = 0; li < this.grid.length; li++) {
      const pts = this.grid[li]!, col = this.gridCol[li]!;
      let prev: ReturnType<typeof proj> | null = null;
      for (let j = 0; j < col.length; j++) {
        const p = proj(pts[j * 3]!, pts[j * 3 + 1]!, pts[j * 3 + 2]!);
        if (prev && prev.ok && p.ok) {
          const d = (p.d + prev.d) / 2;
          const fog = Math.exp(-Math.max(0, d - 4) * 0.12) * smoothstep(0.15, 0.9, d);
          const b = col[j]!;
          const c: RGB = b > 0.55 ? mix3(LIN.teal, LIN.signal, (b - 0.55) / 0.45) : mix3(LIN.graphite, LIN.teal, b / 0.55);
          const A = fadeIn * fog * (0.22 + 0.6 * b * b) * (1 + 0.25 * pulse * b);
          if (A > 0.01 && Math.abs(p.x - prev.x) < 900) lb.seg2(prev.x, prev.y, p.x, p.y, 1 + 0.6 * b, mul(c, 0.8 + 0.7 * b * b), A);
        }
        prev = p;
      }
    }

    // ---- trail: full history faint, last ~50 steps bright (momentum)
    const kStart = 0;
    let prevP: ReturnType<typeof proj> | null = null;
    const trail: { x: number; y: number }[] = [];
    for (let k = kStart; k <= kb; k += kb - k > 40 ? 1 : 0.5) { // v3 perf: the cold history at 1 step
      const b = this.ballAt(Math.min(k, kb));
      const p = proj(b.x, b.z, b.y);
      if (prevP && prevP.ok && p.ok) {
        const age = kb - k;
        const hot = Math.exp(-age / 22);
        lb.seg2(prevP.x, prevP.y, p.x, p.y, 1.5 + 6 * hot, mul(LIN.signal, 0.6 + 1.8 * hot), 0.25 + 0.75 * hot);
      }
      if (p.ok) trail.push({ x: p.x, y: p.y });
      prevP = p;
    }
    const bp = proj(ball.x, ball.z, ball.y);
    trail.push({ x: bp.x, y: bp.y });
    // update vector at the ball: -lr·m̂/√v̂ (mint) and -∇L (bone)
    const cur = this.path[Math.min(this.path.length - 1, Math.max(1, Math.round(kb)))]!;
    const arrow = (dx: number, dy: number, scale: number, col: RGB, a: number) => {
      const ex = ball.x + dx * scale, ey = ball.y + dy * scale;
      const q = proj(ex, fLoss(ex, ey) * ZS + 0.07, ey);
      if (!q.ok || !bp.ok) return;
      lb.seg2(bp.x, bp.y, q.x, q.y, 2.2, col, a);
      const ang = Math.atan2(q.y - bp.y, q.x - bp.x);
      for (const s of [-1, 1]) lb.seg2(q.x, q.y, q.x - 13 * Math.cos(ang + s * 0.45), q.y - 13 * Math.sin(ang + s * 0.45), 2.2, col, a);
    };
    const va = fadeIn * (1 - dive);
    arrow(-cur.s[0], -cur.s[1], 0.55, mul(LIN.signal, 1.6), va);
    arrow(-cur.m[0], -cur.m[1], 0.9 / (Math.hypot(cur.m[0], cur.m[1]) + 0.3), mul(LIN.bone, 0.9), 0.55 * va);
    lb.render(renderer, out);

    // ---- canvas
    const L = this.L; L.clear();
    const c = L.ctx;
    // ball + I
    if (bp.ok) {
      const g = c.createRadialGradient(bp.x, bp.y, 0, bp.x, bp.y, 60);
      g.addColorStop(0, rgba('ember', 0.9)); g.addColorStop(0.25, rgba('signal', 0.5)); g.addColorStop(1, rgba('signal', 0));
      c.fillStyle = g; c.beginPath(); c.arc(bp.x, bp.y, 60, 0, TAU); c.fill();
      c.fillStyle = rgba('ember', 1); c.beginPath(); c.arc(bp.x, bp.y, lerp(12, 40, dive), 0, TAU); c.fill();
      const vk = trail.length > 3 ? trail[trail.length - 3]! : bp;
      const tilt = clamp((bp.x - vk.x) / 60, -0.5, 0.5);
      c.save(); c.translate(bp.x, bp.y - lerp(48, 0, dive)); c.rotate(tilt * 0.6);
      drawIBeam(c, 0, 0, lerp(56, 120, dive), { color: dive > 0.5 ? 'ink' : 'bone', glow: 18, glowColor: 'signal' });
      c.restore();
    }

    // screen speed of the ball (px/s), for the stretch
    const b2 = this.ballAt(this.stepAt(this.warp(t - 0.05)));
    const p2 = proj(b2.x, b2.z, b2.y);
    const speed = bp.ok && p2.ok ? Math.hypot(bp.x - p2.x, bp.y - p2.y) / 0.05 : 0;

    // ticker along the trail: the ball emits each sung letter; older letters slide back along the
    // path. Reads tail -> ball, flips when the trail runs right -> left. "accelerating," stretches.
    const wo = w.optimizing!, wa = w.accelerating!;
    const sk = clamp(speed / 2000 + 0.2 * smoothstep(wa.start, wa.start + 0.6, t));
    const wiAcc = Math.min(5, Math.floor(sk * 6));
    const glyphs: { ch: string; adv: number; tw: number; word: number; fam: string; size: number }[] = [];
    {
      const parts: [string, Word, number, number][] = [['optimizing,', wo, 1, 0.04], ['accelerating,', wa, wiAcc, 0.04 + sk * 0.42]];
      parts.forEach(([key, wd, wi, trk], k) => {
        const lay = this.lays[key]![wi]!;
        const n = lay.glyphs.length;
        const dur = Math.max(0.3, (wd.end - wd.start) * (k ? 0.6 : 0.75));
        lay.glyphs.forEach((g, i) => glyphs.push({ ch: g.ch, adv: g.w + trk * lay.size + (i === n - 1 ? lay.size * 0.5 : 0), tw: wd.start + (i / n) * dur, word: k, fam: lay.family, size: lay.size }));
      });
    }
    let FR = 0;
    const cum: number[] = [];
    for (const g of glyphs) { cum.push(FR); const k = clamp((t - g.tw) / 0.07); FR += g.adv * ease.outCubic(k); }
    const pts = trail.slice().reverse();
    const acc: number[] = [0];
    for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y));
    const at = (s: number) => {
      if (pts.length < 2) return { x: bp.x - s, y: bp.y, a: 0 };
      const last = acc[acc.length - 1]!;
      if (s > last) {
        const q = pts[pts.length - 1]!, p = pts[Math.max(0, pts.length - 6)]!;
        const ang = Math.atan2(q.y - p.y, q.x - p.x), d = s - last;
        return { x: q.x + Math.cos(ang) * d, y: q.y + Math.sin(ang) * d, a: ang + Math.PI };
      }
      let lo = 1, hi = acc.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (acc[m]! < s) lo = m + 1; else hi = m; }
      const i = lo, a0 = acc[i - 1]!, a1 = acc[i]!;
      const u = a1 > a0 ? clamp((s - a0) / (a1 - a0)) : 0;
      const p = pts[i - 1]!, q = pts[i]!;
      // tangent averaged over a few samples (smooth letter rotation)
      const p2 = pts[Math.max(0, i - 4)]!, q2 = pts[Math.min(pts.length - 1, i + 3)]!;
      return { x: lerp(p.x, q.x, u), y: lerp(p.y, q.y, u), a: Math.atan2(p2.y - q2.y, p2.x - q2.x) };
    };
    const gap = 95;
    const A0 = at(gap), A1 = at(gap + Math.min(Math.max(FR, 200), 900));
    const flip = false && A0.x < A1.x;
    const tickA = 1 - smoothstep(end - 0.5, end - 0.25, t);
    if (tickA > 0.01) {
      for (let i = 0; i < glyphs.length; i++) {
        const g = glyphs[i]!;
        const appear = clamp((t - g.tw) / 0.12);
        if (appear <= 0) continue;
        const sArc = gap + FR - (cum[i]! + g.adv / 2);
        if (sArc > 2200) continue;
        const P = at(sArc);
        const far = 1 - smoothstep(1200, 2000, sArc);
        c.save();
        c.translate(P.x, P.y);
        c.rotate(flip ? P.a + Math.PI : P.a);
        const k = ease.outBack(appear);
        c.scale(k, k);
        c.globalAlpha = tickA * far * clamp(appear * 2) * (g.word === 0 ? 1 - 0.45 * smoothstep(wa.start, wa.start + 0.5, t) : 1);
        c.font = font(g.fam, g.size);
        c.textBaseline = 'middle';
        c.fillStyle = rgba(g.word === 1 && g.ch === ',' ? 'signal' : g.word === 1 ? 'ember' : 'bone', 1);
        c.shadowColor = rgba('signal', 0.55); c.shadowBlur = 10 + (g.word ? 30 * sk : 0);
        c.fillText(g.ch, -c.measureText(g.ch).width / 2, -g.size * 0.42 * (flip ? 1 : 1));
        c.restore();
      }
    }

    // And you're (soft, screen-fixed)
    {
      const fa = 1 - smoothstep(wo.start - 0.1, wo.start + 0.3, t);
      const a1 = land(t, w.And!.start, 0.3), a2 = land(t, w["you're"]!.start, 0.3);
      const fam = F.serif(600, true), sz = 110;
      c.save(); c.font = font(fam, sz); const wAnd = c.measureText('And ').width; c.restore();
      const x0 = 150, y0 = 250;
      if (a1 > 0) txt(c, 'And', fam, sz, x0, y0 + 20 * (1 - a1), { color: 'bone', alpha: a1 * fa });
      if (a2 > 0) txt(c, 'you’re', fam, sz, x0 + wAnd, y0 + 20 * (1 - a2), { color: 'signal', alpha: a2 * fa });
    }

    // Adam panel
    const pa = fadeIn * (1 - smoothstep(end - 0.45, end - 0.2, t));
    if (pa > 0.01) {
      const x = 72, y = 800;
      c.save(); c.globalAlpha = pa;
      c.fillStyle = rgba('ink', 0.55); c.fillRect(x - 16, y - 34, 500, 196);
      c.strokeStyle = rgba('graphite', 0.8); c.lineWidth = 1; c.strokeRect(x - 16, y - 34, 500, 196);
      mono(c, 'ADAM   β₁ 0.9 · β₂ 0.999 · ε 1e−8   (Kingma & Ba 2014)', x, y - 8, { color: 'ash', size: 15 });
      mono(c, 'θ ← θ − η · m̂ ⁄ (√v̂ + ε)', x, y + 22, { color: 'signal', size: 19, weight: 500 });
      const lrNow = cur.lr, jolt = kb >= this.kJolt;
      const jk = jolt ? Math.exp(-(t - tAcc) * 5) : 0;
      mono(c, 'lr η', x, y + 58, { color: 'ash', size: 15 });
      c.strokeStyle = rgba('graphite', 1); c.strokeRect(x + 60, y + 46, 220, 14);
      c.fillStyle = rgba(jolt ? 'amber' : 'signal', 0.85 + 0.15 * jk);
      c.fillRect(x + 60, y + 46, 220 * clamp(lrNow / 0.055), 14);
      mono(c, `${lrNow.toExponential(1).replace('e-', 'e−')}${jolt ? '  ×1.8' : kb < 60 ? '  warmup' : ''}`, x + 296, y + 58, { color: jolt ? 'amber' : 'ash', size: 15 });
      mono(c, `step ${(143_000 + Math.floor(kb)).toLocaleString('en-US').replace(/,/g, ' ')}   loss ${this.showLoss(cur.loss).toFixed(3)}`, x, y + 92, { color: 'bone', size: 15 });
      mono(c, 'resumed · ckpt 143 000 · skipped 64 batches (NaN @ 143 216)', x, y + 138, { color: 'red', size: 12, alpha: 0.75 });
      mono(c, `‖m̂/√v̂‖ ${Math.hypot(cur.s[0], cur.s[1]).toFixed(2)}   steps/s ${Math.round(14 * Math.exp(Math.max(0, t - this.t0 - 0.15) / 2.0))}`, x, y + 116, { color: 'ash', size: 15 });
      c.restore();
      mono(c, 'loss landscape · 2-D slice of θ', W - 70, 150, { color: 'graphite', size: 14, align: 'right', alpha: pa });
      // legend for the arrows
      if (bp.ok && va > 0.1) mono(c, '−η·m̂/√v̂', bp.x + 30, bp.y + 40, { color: 'signal', size: 14, alpha: va * 0.9 });
    }
    {
      const kJ = kicksIn(tAcc, tAcc + 0.3, 0.9)[0]?.[0] ?? tAcc;
      const ja = land(t, kJ, 0.06) * (1 - smoothstep(kJ + 0.6, kJ + 0.9, t));
      if (ja > 0) { c.save(); c.shadowColor = rgba('amber', 0.8); c.shadowBlur = 20; txt(c, 'lr ×1.8', F.mono(600), 54 * (1 + 0.5 * (1 - ja)), W - 90, 260, { color: 'amber', align: 'right', alpha: ja }); c.restore();
        mono(c, 'no warmup left · Adam just keeps stepping', W - 90, 296, { color: 'ash', size: 14, align: 'right', alpha: ja * 0.8 }); }
    }
    // v3 in ← singular: the NaN storm settles onto the landscape. For 0.4 s every few mesh vertices still read
    // NaN (anomaly red) and go out one by one as the wireframe comes up under them: the same weights, recovered.
    {
      const k = 1 - prog(t, this.t0, this.t0 + 0.42, ease.inQuad);
      if (k > 0.01) {
        c.save(); c.font = font(F.mono(500), 13); c.textAlign = 'center'; c.fillStyle = ANOMALY;
        for (let li = 0; li < this.grid.length; li += 3) {
          const pts = this.grid[li]!;
          for (let j = 3; j < 96; j += 6) {
            const hv = hash(li, j, 5);
            if (hv > k) continue; // goes out at its own moment
            const p = proj(pts[j * 3]!, pts[j * 3 + 1]!, pts[j * 3 + 2]!);
            if (!p.ok || p.x < -40 || p.x > W + 40 || p.y < -20 || p.y > H + 20) continue;
            c.globalAlpha = 0.85 * Math.min(1, (k - hv) * 6);
            c.fillText(hash(li, j, 9) < 0.85 ? 'NaN' : 'inf', p.x, p.y);
          }
        }
        c.restore();
      }
    }
    // v3: the dive into the minimum leaves a phosphor trail of the I (machine material)
    phosphorTrail(c, t, (tt) => {
      if (tt < end - 0.5) return null;
      const bb = this.ballAt(this.stepAt(this.warp(tt)));
      const q = proj(bb.x, bb.z, bb.y);
      const dv = prog(tt, end - 0.5, end, ease.inCubic);
      return q.ok ? { x: q.x, y: q.y - lerp(48, 0, dv), h: lerp(56, 120, dv) } : null;
    }, (cc, x, y, h, a) => drawIBeam(cc, x, y, h, { color: 'signal', alpha: a }), { span: 0.1, n: 7, minSpeed: 300 });
    // dive flash into the minimum
    comp.draw(renderer, L.upload(), out);
    // v2: each kick is an optimizer step (the ball jumps, streak along its screen velocity, then holds);
    // the lr jolt on the kick under "accelerating" punches the frame
    const kJ = kicksIn(tAcc, tAcc + 0.3, 0.9)[0]?.[0] ?? tAcc;
    const vx = bp.ok && p2.ok ? (bp.x - p2.x) / 0.05 : 0, vy = bp.ok && p2.ok ? (bp.y - p2.y) / 0.05 : 0;
    const cp = camAdd(
      burstPost(vx, vy, 0.8 * (1 - dive), 40),
      { zoom: 1 + 0.15 * punch(t, kJ, { half: 0.1, pre: 0.3 }), shake: hitShake(t, kJ, 26, 0.08), ca: 5 * Math.max(0, punch(t, kJ)), radial: 0.03 * Math.max(0, punch(t, kJ, { pre: 0 })) },
      { radial: 0.05 * dive * dive },
    );
    const predict = t < wo.start - 0.1 && t >= w.And!.start ? { x: 150, y: 250, size: 110, side: 'below' as const } : { x: 0, y: 0, size: 0, mode: 'strip' as const };
    return { bloom: 0.7, bloomThreshold: 0.78, halation: 0.12, ca: 0.9 + 2.5 * dive + (cp.ca ?? 0), vignette: 0.38, grain: 0.05, zoom: (1 + 0.03 * Math.exp(-f.beatPhase * 6) * smoothstep(tAcc, tAcc + 0.5, t)) * cp.zoom!, shake: cp.shake!, streak: cp.streak!, radial: cp.radial!, predict, subs: 0 };
  }
}

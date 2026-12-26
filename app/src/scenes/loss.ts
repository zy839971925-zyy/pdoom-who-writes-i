// 4 · LOSS (9.87 – 13.51) "There was a sudden drop in your training loss".
// A training run, live: a mono terminal log scrolls (step, loss, lr, grad norm), the loss curve draws
// itself as a long plateau with the I riding its head like a skier (camera tight on it). On "drop"
// the curve falls off the phase-change cliff (the induction-head bump, Olsson et al. 2022), the camera
// falls with it and the letters of DROP fall down the cliff. Pull back: the callout shows what formed
// (an induction head: … A B … A → B). On "loss," LOSS in huge extruded type falls and lands.
//
// v3: in ← circuits' flat surprisal line arrives as the plateau under the I (its glow fades off the curve).
// zh lives in train.log: the newest line is a comment `# zh[003] 你的训练损失突然`; 断崖下跌 is printed under
// the four letters of DROP (断 d · 崖 r · 下 o · 跌 p) and falls with them, then re-appears in the log line
// once they have gone. HUD [WEIGHT MEMORY] (auto). Out → matrix: LOSS squashes into a slab that is exactly
// matrix's row 0 (882–1458 × 302–374), which matrix's first frames split into cells. Flash 11.215
// grad_norm spike (registry). Ghosts: circuits' feature #4127 in the log. Eggs: loss scale, Olsson 2022.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { LineBatch } from '../engine/lines';
import { LIN, rgba, HEX } from '../engine/palette';
import { F, font, measure, glyphX } from '../engine/type';
import { clamp, ease, hash, keys, lerp, noise1, prog, smoothstep, frameIdx } from '../engine/util';
import { inkBg, extruded, mono, sparkBurst, hexA, pop, rise, IB } from './tokens-fx';
import { build, punch, snapKick, hitShake, camAdd, nearestDownbeat } from '../kit/camera';

const S_MAX = 10000;
const CLIFF = 4700;
function lossAt(s: number) {
  let L = 2.98 + 1.15 * Math.exp(-s / 380);
  L += 0.07 * Math.exp(-Math.pow((s - 4420) / 170, 2)); // the bump before the phase change
  L -= 0.74 / (1 + Math.exp(-(s - CLIFF) / 55));
  if (s > CLIFF) L -= 0.32 * (1 - Math.exp(-(s - CLIFF) / 3200));
  L += 0.028 * noise1(s / 37, 3) + 0.012 * noise1(s / 9, 5);
  return L;
}
// plot frame (world px at camera zoom 1)
const PX0 = 640, PX1 = 1820, PY0 = 860, PY1 = 200, LMIN = 1.5, LMAX = 4.2;
const wx = (s: number) => PX0 + (s / S_MAX) * (PX1 - PX0);
const wy = (L: number) => PY0 - ((L - LMIN) / (LMAX - LMIN)) * (PY0 - PY1);

export default class Loss extends Scene {
  L = new Layer2D();
  G = new LineBatch(14000, { blend: 'add' });
  T: Record<string, number> = {};
  curve: { x: number; y: number; s: number }[] = [];
  /** v2: the downbeat after "drop" where the dive lands (11.71) */
  land = 0;
  hit = 0;

  override init() {
    const l = this.ctx.lyrics.get('There was a sudden drop');
    const w = l.words, T = this.T;
    T.there = w[0]!.start; T.was = w[1]!.start; T.a = w[2]!.start; T.sudden = w[3]!.start; T.drop = w[4]!.start;
    T.in = w[5]!.start; T.your = w[6]!.start; T.training = w[7]!.start; T.loss = w[8]!.start;
    this.hit = snapKick(T.drop, 0.06);
    this.land = nearestDownbeat(T.drop + 0.5);
    for (let s = 0; s <= S_MAX; s += 10) this.curve.push({ s, x: wx(s), y: wy(lossAt(s)) });
  }

  private stepAtT(t: number) {
    const T = this.T;
    return keys(t, [
      [this.ctx.start, 700],
      [T.drop - 0.06, 4560, ease.linear],
      [T.drop + 0.34, 5050, ease.inOutCubic],
      [this.ctx.end, 9850, ease.outQuad],
    ]);
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, T = this.T;
    const Lr = this.L; Lr.clear();
    const c = Lr.ctx;
    const G = this.G; G.clear();
    const kick = f.a.kick ?? 0;
    const s = this.stepAtT(t);
    const hx = wx(s), hy = wy(lossAt(s));
    const dropK = prog(t, T.drop - 0.05, T.drop + 0.4, ease.inOutCubic);
    const wideK = prog(t, T.in - 0.1, T.training + 0.15, ease.inOutCubic);

    // ---------------------------------------------------------------- camera
    const z = lerp(lerp(1.75, 1.45, dropK), 1.0, wideK) * (1 + 0.012 * kick);
    const ax = lerp(1180, 960, wideK), ay = lerp(lerp(560, 600, dropK), 540, wideK);
    const fx = lerp(hx, 1230, wideK), fy = lerp(hy, 540, wideK);
    const shakeK = Math.exp(-Math.max(0, t - T.drop - 0.12) / 0.12) * (t > T.drop + 0.1 ? 1 : 0) + Math.exp(-Math.max(0, t - T.loss - 0.3) / 0.14) * (t > T.loss + 0.28 ? 1 : 0);
    const fi = frameIdx(t);
    const shx = (hash(fi, 1) - 0.5) * 24 * shakeK, shy = (hash(fi, 2) - 0.5) * 24 * shakeK;
    const toS = (x: number, y: number) => ({ x: ax + (x - fx) * z + shx, y: ay + (y - fy) * z + shy });

    inkBg(c, { cx: 1100, cy: 560, glow: 0.85 + 0.3 * kick, grid: 0.05, gx: -fx * z * 0.3, gy: -fy * z * 0.3 });

    // ---------------------------------------------------------------- plot (world, through camera)
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.translate(ax + shx, ay + shy); c.scale(z, z); c.translate(-fx, -fy);
    // grid
    c.lineWidth = 1 / z;
    for (const Lg of [2, 2.5, 3, 3.5, 4]) {
      const y = wy(Lg);
      c.strokeStyle = hexA(HEX.graphite, 0.35);
      c.beginPath(); c.moveTo(PX0, y); c.lineTo(PX1, y); c.stroke();
      c.font = font(F.mono(400), 15); c.fillStyle = hexA(HEX.ash, 0.7); c.textAlign = 'right';
      c.fillText(Lg.toFixed(1), PX0 - 12, y + 5);
    }
    for (let k = 0; k <= 10; k += 2) {
      const x = wx(k * 1000);
      c.strokeStyle = hexA(HEX.graphite, 0.22);
      c.beginPath(); c.moveTo(x, PY1); c.lineTo(x, PY0); c.stroke();
      c.font = font(F.mono(400), 15); c.fillStyle = hexA(HEX.ash, 0.7); c.textAlign = 'center';
      c.fillText(k === 0 ? '0' : `${k}k`, x, PY0 + 26);
    }
    c.strokeStyle = hexA(HEX.ash, 0.7); c.lineWidth = 1.5 / z;
    c.beginPath(); c.moveTo(PX0, PY1); c.lineTo(PX0, PY0); c.lineTo(PX1, PY0); c.stroke();
    c.font = font(F.mono(500), 14); c.fillStyle = hexA(HEX.ash, 0.8); c.textAlign = 'left';
    c.fillText('train loss (nats/token)', PX0 + 8, PY1 - 12);
    c.textAlign = 'right'; c.fillText('step', PX1, PY0 + 50);
    // area under the drawn curve (faint)
    const n = Math.floor(s / 10);
    c.beginPath(); c.moveTo(this.curve[0]!.x, PY0);
    for (let i = 0; i <= n && i < this.curve.length; i++) c.lineTo(this.curve[i]!.x, this.curve[i]!.y);
    c.lineTo(hx, PY0); c.closePath();
    const ga = c.createLinearGradient(0, PY1, 0, PY0);
    ga.addColorStop(0, hexA(HEX.teal, 0.22)); ga.addColorStop(1, hexA(HEX.teal, 0));
    c.fillStyle = ga; c.fill();
    c.restore();

    // curve (LineBatch, screen space via toS) with a hot head
    for (let i = 1; i <= n && i < this.curve.length; i++) {
      const p = this.curve[i - 1]!, q = this.curve[i]!;
      const a = toS(p.x, p.y), b = toS(q.x, q.y);
      const age = (n - i) / 60;
      const hot = Math.exp(-age * 1.5);
      const cliff = Math.abs(q.s - CLIFF) < 220 ? 1 : 0;
      const col = cliff ? LIN.signal : LIN.signal;
      const g = 0.9 + 2.4 * hot + 0.8 * cliff;
      G.seg(a.x, a.y, 0, b.x, b.y, 0, 3.0 * Math.sqrt(z), col[0] * g, col[1] * g, col[2] * g, 0.95);
    }
    // v3 in: circuits' flat surprisal line lands on the plateau (its glow fades off the curve in 0.2 s)
    {
      const gk = 1 - prog(t, this.ctx.start, this.ctx.start + 0.2, ease.outCubic);
      if (gk > 0) { const sc = LIN.signal, g = 3.5 * gk; G.seg(420, 560 + 760 * Math.sin(0.06) * 0, 0, 1180, 560, 0, 4 * gk + 1, sc[0] * g, sc[1] * g, sc[2] * g, gk); }
    }
    // ghost of the future (dotted forecast) before the drop: the plateau that "should" continue
    if (dropK < 1) {
      const a0 = 1 - dropK;
      for (let ss = s + 120; ss < Math.min(S_MAX, s + 3000); ss += 160) {
        const a = toS(wx(ss), wy(2.96)), b = toS(wx(ss + 60), wy(2.96));
        G.seg(a.x, a.y, 0, b.x, b.y, 0, 1.5, 0.25, 0.4, 0.38, 0.5 * a0);
      }
    }

    // ---------------------------------------------------------------- the I rides the head
    const H0 = toS(hx, hy);
    const sm = (q: number) => { let a = 0; for (let j = -3; j <= 3; j++) a += lossAt(q + j * 60); return a / 7; };
    const Ha = toS(wx(s - 150), wy(sm(s - 150))), Hb = toS(wx(s + 150), wy(sm(s + 150)));
    let ang = Math.atan2(Hb.y - Ha.y, Hb.x - Ha.x);
    ang = clamp(ang, -1.2, 1.25);
    const fall = Math.exp(-Math.pow((t - (T.drop + 0.12)) / 0.16, 2));
    const ih = 96 * Math.sqrt(z);
    c.save();
    c.translate(H0.x, H0.y);
    c.rotate(ang * 0.45 + fall * 0.9);
    IB(c, 0, -ih / 2 - 4, ih, { color: 'signal', glow: 22 });
    // skis
    c.fillStyle = rgba('signal', 0.9);
    c.fillRect(-ih * 0.42, -3, ih * 0.84, 3);
    c.restore();
    // spray from the head
    for (let k = 0; k < 8; k++) {
      const age = ((t * 6 + k / 8) % 1);
      const seed = Math.floor(t * 6 + k / 8) * 13 + k;
      const dx = -(30 + 120 * age) * (0.6 + hash(seed, 1)), dy = -(20 + 60 * hash(seed, 2)) * age + 90 * age * age;
      G.seg(H0.x + dx, H0.y + dy, 0, H0.x + dx + 6, H0.y + dy - 3, 0, 2, LIN.signal[0] * 3, LIN.signal[1] * 3, LIN.signal[2] * 3, (1 - age) * 0.8);
    }
    sparkBurst(G, H0.x, H0.y, t, T.drop + 0.33, { n: 60, speed: 1200, life: 0.8, seed: 9, gain: 3.2, dir: -Math.PI / 2, spread: Math.PI * 1.4 });
    mono(c, `loss ${lossAt(s).toFixed(3)}`, H0.x + 28, H0.y + 30, { size: 17, color: HEX.signal, weight: 500, alpha: 1 - wideK * 0.3 });

    // ---------------------------------------------------------------- terminal log (lower left)
    this.drawLog(c, t, s);

    // ---------------------------------------------------------------- induction-head callout
    this.drawCallout(c, G, t, toS);

    // ---------------------------------------------------------------- lyrics
    this.drawLyrics(c, G, t, toS, kick);

    comp.draw(renderer, Lr.upload(), out);
    G.render(renderer, out);
    // v2 camera: push in through "sudden", punch on the drop kick, a diving tilt while DROP falls out of
    // frame (vertical streak: the world rushes up past us), a heavy landing on the downbeat
    const diveK = prog(t, this.hit + 0.1, this.land);
    const dive = Math.sin(Math.PI * diveK);
    const cam = camAdd(
      { zoom: 1 + 0.06 * build(t, T.sudden, T.drop) * (1 - diveK) },
      { zoom: 1 + 0.16 * punch(t, this.hit, { half: 0.09, pre: 0.3 }), radial: 0.05 * Math.max(0, punch(t, this.hit, { half: 0.07 })) },
      { streak: [0, -60 * dive * dive], roll: 0.035 * dive, zoom: 1 + 0.05 * dive },
      { zoom: 1 + 0.1 * Math.max(0, punch(t, this.land, { half: 0.1, pre: 0 })), shake: hitShake(t, this.land, 34, 0.08), ca: 6 * Math.max(0, punch(t, this.land, { pre: 0 })) },
    );
    // predictions: beside the lyric being sung (off while DROP falls)
    const ws = [T.there, T.was, T.a, T.sudden, T.drop, T.in, T.your, T.training, T.loss];
    const wi = ws.filter((x) => x <= t).length - 1;
    const predict = wi < 0 ? undefined : wi <= 3 ? { x: 560, y: 236, size: 70, side: 'right' as const } : wi === 4 ? { x: 0, y: 0, size: 0, mode: 'off' as const }
      : wi <= 7 ? { x: 560, y: 236, size: 90, side: 'right' as const } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return { bloom: 0.8, bloomThreshold: 0.7, halation: 0.1, ca: 1 + 2 * kick + 3 * shakeK + (cam.ca ?? 0), grain: 0.045, vignette: 0.42, zoom: (1 + 0.01 * kick) * cam.zoom!, shake: cam.shake!, streak: cam.streak!, roll: cam.roll!, radial: cam.radial!, predict, subs: 0 };
  }

  private drawLog(c: CanvasRenderingContext2D, t: number, s: number) {
    const X = 64, Y1 = 952, LH = 22, N = 15;
    const cur = Math.floor(s / 100);
    c.save();
    // panel
    c.fillStyle = hexA('#081312', 0.82);
    c.beginPath(); c.roundRect(X - 18, Y1 - LH * N - 34, 520, LH * N + 52, 10); c.fill();
    c.strokeStyle = hexA(HEX.graphite, 0.6); c.lineWidth = 1; c.stroke();
    mono(c, 'train.log — gpt-ish-1.3b  bs=512  ctx=2048  bf16  loss_scale 65536', X, Y1 - LH * N - 12, { size: 13, color: HEX.ash, alpha: 0.75 });
    // v3 ghost: the circuit from the previous plate is still a feature in this run
    mono(c, 'probe  feat#4127 "anxiety"  act 0.65 → 0.12', X + 250, Y1 - LH * N + 4, { size: 11, color: HEX.violet, alpha: 0.28 });
    const frac = (s / 100) % 1;
    for (let i = 0; i < N; i++) {
      const st = (cur - (N - 1 - i)) * 100;
      if (st < 0) continue;
      const L = lossAt(st);
      const y = Y1 - (N - 1 - i) * LH - frac * 0 ;
      const after = st >= CLIFF + 100;
      const fade = 0.35 + 0.65 * (i / (N - 1));
      const line = `step ${String(st).padStart(5, '0')}  loss ${L.toFixed(3)}  lr 3.0e-4  |g| ${(0.8 + 0.25 * noise1(st / 300, 2) + (Math.abs(st - CLIFF) < 300 ? 0.9 : 0)).toFixed(2)}`;
      mono(c, line, X, y, { size: 14.5, color: after ? HEX.signal : HEX.bone, alpha: fade * (after ? 0.95 : 0.7) });
      if (st === CLIFF + 200 || st === CLIFF + 300) {
        // event line
      }
    }
    if (s > CLIFF + 150) {
      const a = smoothstep(CLIFF + 150, CLIFF + 260, s);
      c.fillStyle = hexA(HEX.signal, 0.12 * a);
      c.fillRect(X - 10, Y1 - LH * N - 2 + 0, 0, 0);
    }
    c.restore();
    // blinking caret at the end
    const blinkOn = (t * 4) % 1 < 0.6 ? 1 : 0;
    c.fillStyle = rgba('signal', 0.8 * blinkOn);
    c.fillRect(X + 480, Y1 - 14, 9, 17);
  }

  private drawCallout(c: CanvasRenderingContext2D, G: LineBatch, t: number, toS: (x: number, y: number) => { x: number; y: number }) {
    const T = this.T;
    const k = rise(t, T.drop + 0.35, 0.3) * (1 - rise(t, T.loss - 0.1, 0.25));
    if (k <= 0) return;
    const cliff = toS(wx(CLIFF), wy(lossAt(CLIFF)));
    const bx = 1290, by = 236, bw = 520, bh = 196;
    // leader line
    const L = LIN.signal;
    const ex = bx + 30, ey = by + bh;
    const u = k;
    G.seg(cliff.x + 12, cliff.y - 8, 0, lerp(cliff.x + 12, ex, u), lerp(cliff.y - 8, ey, u), 0, 1.5, L[0] * 1.5, L[1] * 1.5, L[2] * 1.5, 0.9);
    G.seg(cliff.x + 12, cliff.y - 8, 0, cliff.x + 12.01, cliff.y - 8, 0, 10, L[0] * 3, L[1] * 3, L[2] * 3, k);
    c.save();
    c.globalAlpha = k;
    c.fillStyle = hexA('#0A1716', 0.9);
    c.beginPath(); c.roundRect(bx, by, bw, bh, 12); c.fill();
    c.strokeStyle = hexA(HEX.signal, 0.7); c.lineWidth = 1.5; c.stroke();
    c.restore();
    mono(c, 'PHASE CHANGE @ step 4.7k', bx + 20, by + 34, { size: 17, color: HEX.signal, weight: 600, alpha: k });
    mono(c, 'induction heads formed', bx + 20, by + 60, { size: 17, color: HEX.bone, alpha: k });
    // mini diagram: … A B … A → B
    const toks = ['the', 'A', 'B', '…', 'A', '→ B'];
    const xs = [bx + 24, bx + 96, bx + 150, bx + 206, bx + 270, bx + 330];
    const ty = by + 150;
    toks.forEach((tk, i) => {
      const hot = i === 1 || i === 4 ? HEX.violet : i === 2 || i === 5 ? HEX.signal : HEX.ash;
      c.save(); c.globalAlpha = k;
      if (tk !== '…') { c.fillStyle = hexA(hot, 0.14); c.strokeStyle = hexA(hot, 0.6); c.beginPath(); c.roundRect(xs[i]! - 6, ty - 22, tk.length * 12 + 16, 32, 6); c.fill(); c.stroke(); }
      c.restore();
      mono(c, tk, xs[i]! + 2, ty, { size: 18, color: hot, alpha: k, weight: 500 });
    });
    // attention arc: second A attends to the token after the first A (B), then copies it
    const ar = prog(t, T.drop + 0.5, T.drop + 0.9, ease.inOutCubic) * k;
    if (ar > 0) {
      const x0 = xs[4]! + 8, x1 = xs[2]! + 8, y0 = ty - 26;
      let px = x0, py = y0;
      for (let i = 1; i <= 20; i++) {
        const uu = (i / 20) * ar;
        const x = lerp(x0, x1, uu), y = y0 - Math.sin(uu * Math.PI) * 50;
        G.seg(px, py, 0, x, y, 0, 2, LIN.violet[0] * 2, LIN.violet[1] * 2, LIN.violet[2] * 2, 0.95);
        px = x; py = y;
      }
    }
    mono(c, 'prefix-match → copy  (Olsson et al. 2022)', bx + 20, by + bh - 14, { size: 12.5, color: HEX.ash, alpha: k * 0.8 });
  }

  private drawLyrics(c: CanvasRenderingContext2D, G: LineBatch, t: number, toS: (x: number, y: number) => { x: number; y: number }, kick: number) {
    const T = this.T;
    const X = 90;
    // ---- "There was a" / "sudden"
    const o1 = prog(t, T.in - 0.15, T.in + 0.1, ease.inOutCubic);
    if (o1 < 1) {
      c.save();
      c.globalAlpha = 1 - o1;
      const fam = F.archivo(100, 500), S = 70;
      const txt = 'There was a';
      const starts = [T.there, T.was, T.a];
      const idx = [0, 6, 10];
      c.font = font(fam, S); c.fillStyle = rgba('bone', 0.92); c.textBaseline = 'alphabetic';
      for (let i = 0; i < 3; i++) {
        const a = rise(t, starts[i]!, 0.18);
        if (a <= 0) continue;
        const part = txt.slice(idx[i]!, i < 2 ? idx[i + 1]! - 1 : undefined);
        c.globalAlpha = (1 - o1) * a;
        c.fillText(part, X + glyphX(txt, idx[i]!, fam, S), 250 + 20 * (1 - a));
      }
      c.globalAlpha = 1 - o1;
      const sp = pop(t, T.sudden, 0.25);
      if (sp > 0) {
        // "sudden" stretches in width as it lands (Archivo 62 -> 125)
        const wk = rise(t, T.sudden, 0.3);
        const fam2 = F.archivo(lerp(75, 125, wk), 900);
        c.save(); c.translate(X, 410); c.scale(1, sp);
        extruded(c, 'sudden', fam2, 170, 0, 0, { depth: 10 });
        c.restore();
      }
      c.restore();
    }
    // ---- "drop": letters fall down the cliff
    const dK = t - T.drop;
    if (dK > -0.02 && t < this.land + 0.1) {
      const fam = F.archivo(112, 900), S = 210;
      const txt = 'drop';
      const out = 1;
      for (let i = 0; i < 4; i++) {
        // v2: DROP slams in on the kick, hangs for a beat, then falls through the floor and out of the
        // frame with the camera diving after it; the camera lands on the next downbeat
        const ti = T.drop + i * 0.035;
        if (t < ti) continue;
        const land = this.land;
        const u = clamp((t - (T.drop + 0.12 + i * 0.03)) / (land - T.drop - 0.14));
        const gx = 1000 + glyphX(txt, i, fam, S) * 1.12;
        const yTop = 330 + i * 18;
        const slamIn = 1 - ease.outExpo(clamp((t - ti) / 0.09));
        const y = lerp(yTop, 1650 + i * 90, ease.inCubic(u)) - 240 * slamIn;
        const rot = (hash(i, 7) - 0.5) * 0.7 * ease.inQuad(u);
        const gsc = 1 + 0.55 * ease.inQuad(u) + 0.35 * slamIn;
        c.save();
        c.globalAlpha = out;
        c.translate(gx, y); c.rotate(rot); c.scale(gsc, gsc);
        extruded(c, txt[i]!, fam, S, 0, 0, { depth: 12, face: i === 2 ? rgba('signal', 1) : rgba('bone', 1) });
        c.restore();
        // speed streaks behind the falling letter
        if (u > 0 && u < 1) for (let k = 0; k < 3; k++) G.seg(gx + 30 + k * 40, y - S * 0.9 - 420 * u, 0, gx + 30 + k * 40, y - S * 0.9, 0, 2, 0.8, 1.6, 1.3, 0.35 * out);
      }
    }
    // ---- "in your" / "training"
    const iA = rise(t, T.in, 0.18), yA = rise(t, T.your, 0.18);
    // "in your training" gets knocked out to the left as LOSS starts falling (no overlap)
    const o2 = prog(t, T.loss - 0.08, T.loss + 0.1, ease.inCubic);
    if (iA > 0 && o2 < 1) {
      c.save();
      c.translate(-1000 * o2, 60 * o2);
      c.globalAlpha = 1 - o2;
      const sf = F.serif(400, true), ss = 96;
      c.font = font(sf, ss); c.fillStyle = rgba('bone', 0.9);
      c.globalAlpha = (1 - o2) * iA; c.fillText('in', X, 250);
      c.globalAlpha = (1 - o2) * yA; c.fillText('your', X + glyphX('in your', 3, sf, ss), 250);
      c.globalAlpha = 1 - o2;
      const tr = pop(t, T.training, 0.28);
      if (tr > 0) {
        const fam = F.archivo(62, 900), S = 230;
        c.save(); c.translate(X, 470); c.scale(tr, tr);
        extruded(c, 'training', fam, S, 0, 0, { depth: 12, face: rgba('bone', 1) });
        c.restore();
      }
      c.restore();
    }
    // ---- "LOSS" falls and lands
    const lK = t - T.loss;
    // v3 out → matrix: LOSS squashes into the slab that is matrix's row 0 (882–1458 × 302–374)
    const outK = prog(t, this.ctx.end - 0.2, this.ctx.end, ease.inCubic);
    if (outK > 0) { c.fillStyle = `rgba(3,6,9,${(0.8 * outK).toFixed(3)})`; c.fillRect(0, 0, W, H); }
    c.save();
    if (outK > 0) {
      const tw0 = measure('LOSS', F.archivo(125, 900), 360);
      const sx = 576 / tw0, sy = 72 / 262;
      c.setTransform(lerp(1, sx, outK), 0, 0, lerp(1, sy, outK), lerp(0, 1170 - 960 * sx, outK), lerp(0, 374 - 860 * sy, outK));
    }
    if (lK > -0.01) {
      const fam = F.archivo(125, 900), S = 360, txt = 'LOSS';
      const tw = measure(txt, fam, S);
      const x0 = 960 - tw / 2;
      for (let i = 0; i < 4; i++) {
        const ti = T.loss + i * 0.05;
        if (t < ti) continue;
        const DUR = 0.28;
        const u = clamp((t - ti) / DUR);
        const land = 860;
        const bounce = u >= 1 ? 40 * Math.exp(-(t - ti - DUR) * 9) * Math.abs(Math.cos((t - ti - DUR) * 22)) : 0;
        const y = lerp(170, land, ease.inQuad(u)) - bounce;
        const sq = u >= 1 ? 1 - 0.12 * Math.exp(-(t - ti - DUR) * 14) : 1 + 0.15 * (1 - u);
        if (u < 1) for (let k = 0; k < 4; k++) G.seg(x0 + glyphX(txt, i, fam, S) + 40 + k * 55, y - S * 0.8 - 200 * (1 - u), 0, x0 + glyphX(txt, i, fam, S) + 40 + k * 55, y - S * 0.75, 0, 2.5, 1.2, 1.2, 1.1, 0.4);
        const gx = x0 + glyphX(txt, i, fam, S);
        c.save();
        c.translate(gx, y); c.scale(2 - sq, sq);
        extruded(c, txt[i]!, fam, S, 0, 0, { depth: 22, dx: 1.0, dy: 1.4, face: rgba('bone', 1) });
        c.restore();
      }
      mono(c, '" loss" 6266 · p=0.83', 960, 930, { size: 17, color: HEX.signal, align: 'center', alpha: rise(t, T.loss + 0.45, 0.2) * (1 - outK) });
    }
    c.restore();
    if (outK > 0.55) {
      const a = (outK - 0.55) / 0.45;
      c.fillStyle = hexA(HEX.signal, 0.75 * a); c.fillRect(882, 302, 576, 72);
      for (let j = 1; j < 8; j++) { c.fillStyle = `rgba(3,6,9,${(0.9 * a).toFixed(3)})`; c.fillRect(882 + j * 72 - 2, 302, 4, 72); }
    }
  }
}

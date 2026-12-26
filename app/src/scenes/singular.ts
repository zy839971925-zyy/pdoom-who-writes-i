// 14 · SINGULAR (41.688 – 45.324) "But now the singularity's begun".
// The calm run from `stable` continues for a breath, then the grad norm explodes (0.4 → 117 → inf),
// the loss curve turns red and goes vertical, the log prints `loss nan`. The camera whips up the
// spike; its tip collapses into a black disk: the O of NOW is the event horizon. The training chart
// is lensed around it (point-lens mapping r' = r/2 + √(r²/4 + θE²)), an accretion disk forms with
// Keplerian shear and Doppler beaming, the song's earlier tokens spiral in, the I is frozen at the
// horizon. SINGULARITY'S orbits on an arc and is torn in; on "begun" the horizon swallows the frame.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D } from '../engine/gl';
import { LineBatch } from '../engine/lines';
import { LIN, rgba } from '../engine/palette';
import { F, font, layout, type TextLayout } from '../engine/type';
import { clamp, ease, frameIdx, hash, lerp, noise1, prog, smoothstep, TAU } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { STEPS } from '../kit/decode';
import { makeBg, setBg, word, land, txt, mono, dot, mul, mix3, W, H } from './stable-kit';
import { camAt, drawChart, headS, lossEma, lossMean, wx, wy, drawStableWords, SPIKE_T, HX, HY, type Cam, runAt, drawRunLog, SPIKE_LOG, fmtStep } from './stable-run';
import { zhAt } from '../kit/zhsub';
import { setMemFn } from '../kit/hudstate';
import type { Word } from '../engine/lyrics';
import { punch, hitShake, snapKick, kicksIn, kickClock, camAdd, holdTime, build } from '../kit/camera';

type RGB = [number, number, number];
const TILT = 0.2, DROT = -0.13; // accretion disk: vertical squash and roll

export default class Singular extends Scene {
  bg = makeBg();
  back = new LineBatch(30000);
  front = new LineBatch(12000);
  L = new Layer2D();
  w: Record<string, Word> = {};
  sw: Record<string, Word> = {};
  sSpike = headS(SPIKE_T);
  sNan = headS(SPIKE_T) + 250;
  nowLay!: TextLayout;
  sgLay!: TextLayout;
  toks: string[] = [];
  override init() {
    const ly = this.ctx.lyrics;
    for (const k of ['But', 'now', 'the', "singularity's", 'begun']) this.w[k] = word(ly, 'But now the singularity', k);
    for (const k of ['We', 'had', 'a', 'stable', 'training', 'run']) this.sw[k] = word(ly, 'We had a stable', k);
    this.nowLay = layout('NOW', F.archivo(125, 900), 360);
    this.sgLay = layout('SINGULARITY’S', F.archivo(87, 800), 104);
    // earlier sampled words (the context so far) feed the accretion disk
    this.toks = STEPS.filter((s) => s.start < this.ctx.start).map((s) => s.w.replace(/[",.!?]/g, '')).slice(-60);
    // v3 ghosts: earlier plates' token ids fall in with the words (o200k ids as they were sampled)
    this.toks.splice(7, 0, '40'); this.toks.splice(19, 0, '<|im_start|>'); this.toks.splice(31, 0, 'NaN'); this.toks.splice(43, 0, '114026');
    setMemFn('singular', runAt); // v3: the HUD banner reads this plate's log (NaN at step 143 216)
  }
  blow = (s: number) => (s <= this.sSpike ? 1 : Math.exp(2.4e-5 * (s - this.sSpike) ** 2));

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, w = this.w;
    const tNow = w.now!.start, tSg = w["singularity's"]!.start, tBeg = w.begun!.start, end = this.ctx.end;
    // v2 hits: NOW on its kick, the roll-whip on the downbeat kick under "singularity's", the horizon
    // bursts past the frame on the kick after "begun" (44.83), `loss: nan` stamps on the last kick (45.29)
    const kN = snapKick(tNow), kS = snapKick(tSg, 0.05), kB = kicksIn(tBeg, tBeg + 0.3, 0.8)[0]?.[0] ?? tBeg + 0.2;
    const kNan = kicksIn(kB + 0.3, end, 0.5)[0]?.[0] ?? end - 0.04;
    const burst = prog(t, kB, kB + 0.16, ease.outExpo);
    // 顿挫: the accretion disk only turns on kicks (≈ a quarter turn at the inner edge), dead still on the rests
    const tk = t < tNow ? t : tNow + 0.8 * kickClock(t, tNow - 0.02, { minS: 0.6, dur: 0.16 }) + 0.06 * (t - tNow);

    // ---------------- camera: continue stable, then whip up the spike to its tip
    const base = camAt(t);
    const tipS = this.sNan;
    const tipW = { x: wx(tipS), y: wy(lossMean(tipS) * this.blow(tipS)) };
    const wk = prog(t, SPIKE_T + 0.05, tNow - 0.03, ease.inOutCubic);
    const CX = 960, CY = 520; // where the singularity sits (the O of NOW)
    const cam: Cam = {
      z: Math.exp(lerp(Math.log(base.z), Math.log(1.25), wk)),
      fx: lerp(base.fx, tipW.x, wk), fy: lerp(base.fy, tipW.y, wk),
      sx: lerp(HX, CX, wk), sy: lerp(HY, CY, wk),
    };
    // ---------------- singularity geometry
    const born = prog(t, tNow - 0.04, tNow + 0.22, ease.outBack);
    const grow = prog(t, tSg, tSg + 0.6, ease.inOutCubic);
    const swallow = burst;
    let R = 132 * born + 70 * grow;
    R += swallow * 1700;
    const cx = CX, cy = lerp(CY, 590, grow);
    const disk = smoothstep(tNow, tNow + 0.9, t) * (1 - swallow);
    const thetaE = R * 0.92;
    const lens = (x: number, y: number): [number, number] => {
      if (R < 1) return [x, y];
      const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy) + 1e-3;
      const r2 = r / 2 + Math.sqrt((r * r) / 4 + thetaE * thetaE);
      return [cx + (dx / r) * r2, cy + (dy / r) * r2];
    };
    const shakeK = Math.exp(-Math.max(0, t - (SPIKE_T + 0.08)) * 6) * (t > SPIKE_T + 0.08 ? 1 : 0) + 0.8 * Math.exp(-Math.max(0, t - tNow) * 7) * (t > tNow ? 1 : 0);

    setBg(this.bg, cx, cy, 0.35 * (1 - swallow), 1000);
    this.bg.render(renderer, out);

    // ---------------- back line batch: lensed chart, back half of disk, lensed arcs
    const back = this.back, front = this.front;
    back.clear(); front.clear();
    const chartA = lerp(1, 0.42, smoothstep(tNow, tNow + 0.5, t)) * (1 - swallow);
    const { head } = drawChart(back, Math.min(t, SPIKE_T + (tipS - this.sSpike) / 1100), cam, {
      blow: this.blow, warp: R > 1 ? lens : undefined, alpha: chartA,
      band: 1 - smoothstep(SPIKE_T + 0.3, tNow, t), gExplode: 1, hotAlpha: 1 - smoothstep(tNow + 0.1, tNow + 0.6, t), forecast: 1 - smoothstep(SPIKE_T, SPIKE_T + 0.1, t),
    });

    // accretion rings (Keplerian: ω ∝ a^-1.5), Doppler-beamed (approaching side = left, brighter)
    if (disk > 0.01) {
      const rIn = 1.32 * R, rOut = lerp(1.4, 2.75, disk) * R;
      const nR = 18;
      const cr = Math.cos(DROT), sr = Math.sin(DROT);
      const P = (a: number, th: number, sq: number) => {
        const x = a * Math.cos(th), y = a * Math.sin(th) * sq;
        return [cx + x * cr - y * sr, cy + x * sr + y * cr];
      };
      for (let j = 0; j < nR; j++) {
        const u = j / (nR - 1);
        const a = lerp(rIn, rOut, Math.pow(u, 0.8));
        const om = 1.8 * Math.pow(rIn / a, 1.5);
        const heat = 1 - u;
        const col = heat > 0.8 ? mix3(LIN.signal, LIN.ember, (heat - 0.8) * 5) : mix3(LIN.blood, LIN.signal, heat / 0.8);
        const N = 120;
        for (let i = 0; i < N; i++) {
          const th0 = (i / N) * TAU, th1 = ((i + 1) / N) * TAU;
          const thm = (th0 + th1) / 2;
          const clump = 0.45 + 0.55 * (0.5 + 0.5 * noise1(thm * 3 + (tk * om) * 3 + j * 7.1, j));
          const dop = 1 + 0.75 * Math.cos(thm - Math.PI * 1.0);
          const A = disk * clump * dop * (0.3 + 0.7 * heat) * 0.55;
          const p = P(a, th0, TILT), q = P(a, th1, TILT);
          const lb = Math.sin(thm) > 0 ? front : back;
          lb.seg2(p[0]!, p[1]!, q[0]!, q[1]!, 1.6 + 1.6 * heat, mul(col, 1.0 + 0.8 * heat), A);
        }
        // lensed image of the far side: arcs over the top of the shadow (and a faint one below)
        const ry = R * 1.08 + (a - rIn) * 0.55;
        for (let i = 0; i < 60; i++) {
          const f0 = (i / 60) * Math.PI, f1 = ((i + 1) / 60) * Math.PI;
          const fm = (f0 + f1) / 2;
          const clump = 0.5 + 0.5 * (0.5 + 0.5 * noise1(fm * 3 - tk * om * 3 + j * 3.3, j + 50));
          const A = disk * clump * (0.25 + 0.75 * heat) * 0.42 * (1 + 0.6 * Math.cos(fm));
          const p = P(a * 0.98, Math.PI + f0, ry / a), q = P(a * 0.98, Math.PI + f1, ry / a);
          back.seg2(p[0]!, p[1]!, q[0]!, q[1]!, 1.3 + heat, mul(col, 0.9 + heat), A);
          const ry2 = R * 1.03 + (a - rIn) * 0.12;
          const p2 = P(a * 0.7, f0, ry2 / (a * 0.7)), q2 = P(a * 0.7, f1, ry2 / (a * 0.7));
          back.seg2(p2[0]!, p2[1]!, q2[0]!, q2[1]!, 1.0, mul(col, 0.8), A * 0.35);
        }
      }
      // infalling dust streaks
      for (let i = 0; i < 260; i++) {
        const per = 1.4 + 2.2 * hash(i, 3);
        const ph = ((tk - tNow) / per + hash(i, 4)) % 1;
        const a = lerp(rOut * 1.35, rIn * 0.95, Math.pow(ph, 1.6));
        const om = 2.2 * Math.pow(rIn / a, 1.5);
        const th = hash(i, 5) * TAU + (tk - tNow) * om;
        const p = P(a, th, TILT), q = P(a, th - 0.05 * om, TILT);
        const lb = Math.sin(th) > 0 ? front : back;
        const A = disk * smoothstep(0, 0.15, ph) * (1 - smoothstep(0.85, 1, ph));
        lb.seg2(p[0]!, p[1]!, q[0]!, q[1]!, 1.4, mul(LIN.signal, 1.3), A * 0.8);
      }
    }
    back.render(renderer, out);

    // ---------------- canvas: words, horizon, tokens, I
    const L = this.L; L.clear();
    const c = L.ctx;
    const [shx, shy] = [shakeK * 14 * Math.sin(frameIdx(t) * 2.1), shakeK * 10 * Math.cos(frameIdx(t) * 1.7)];
    c.save(); c.translate(shx, shy);

    // tail of the stable lyric, glitching out as the gradient explodes
    const tailA = 1 - smoothstep(SPIKE_T + 0.04, SPIKE_T + 0.19, t);
    if (tailA > 0.01) {
      c.save(); c.globalAlpha = tailA;
      const g = smoothstep(SPIKE_T, SPIKE_T + 0.2, t);
      c.translate(0, -g * 60);
      drawStableWords(c, t, this.sw);
      if (g > 0) {
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = tailA * 0.6 * g;
        c.translate(g * 18, 0);
        c.filter = 'sepia(1) saturate(6) hue-rotate(-40deg)';
        drawStableWords(c, t, this.sw);
      }
      c.restore();
    }

    // the I rides the spike (until the tip collapses)
    if (t < tNow + 0.02) {
      const up = smoothstep(SPIKE_T + 0.02, SPIKE_T + 0.18, t);
      c.save(); c.translate(head.x, head.y); c.rotate(-up * 1.2 + up * Math.sin(t * 40) * 0.3);
      drawIBeam(c, 0, -52, 86, { color: up > 0.5 ? 'red' : 'bone', glow: 22, glowColor: up > 0.5 ? 'red' : 'signal' });
      c.restore();
    }

    // terminal log (right column)
    // v3: the same steps the HUD banner shows (stable-run SPIKE_LOG); fp16 + dynamic loss scaling (the real failure)
    const gs = (g: number) => (Number.isNaN(g) ? 'nan' : !Number.isFinite(g) ? 'inf' : g >= 1000 ? g.toExponential(1).replace('e+', 'e') : g.toFixed(g < 10 ? 2 : 1));
    const logLines: [number, string, string][] = [
      ...SPIKE_LOG.map(([dt, st, lo, g]): [number, string, string] => [SPIKE_T + dt, `step ${fmtStep(st)}  loss ${(Number.isNaN(lo) ? 'nan' : !Number.isFinite(lo) ? 'inf' : lo.toFixed(3)).padEnd(6, ' ')}  ‖g‖ ${gs(g)}`, g < 1 ? 'ash' : g < 1e3 ? 'amber' : 'red']),
      [SPIKE_T + 0.30, 'fp16 overflow in attn logits · scale 65536 → 32768 → … → 1', 'red'],
      [SPIKE_T + 0.33, 'Adam v̂ ← inf · every weight touched by step 143 215', 'red'],
      [SPIKE_T + 0.36, 'auto-recover: rewind ckpt 143 000, skip 64 batches', 'amber'],
    ];
    const logA = (1 - smoothstep(tNow + 0.25, tNow + 0.6, t));
    if (t > SPIKE_T - 0.02 && logA > 0.01) {
      let y = 250;
      for (const [t0, s, col] of logLines) {
        if (t < t0) break;
        mono(c, s, 1380, y, { color: col, size: 19, alpha: logA * (col === 'ash' ? 0.7 : 1), weight: col === 'red' ? 600 : 400 });
        y += 30;
      }
    }

    // NaN stamp
    const nanT = SPIKE_T + 0.25;
    // grad-norm counter: blows up between the spike and the NaN (fills the whip)
    const gA = smoothstep(SPIKE_T + 0.03, SPIKE_T + 0.07, t) * (1 - smoothstep(nanT - 0.02, nanT + 0.03, t));
    if (gA > 0.01) {
      const th = holdTime(t, 0.05); // stop-motion: the counter jumps every 3 frames
      const gv = 0.41 * Math.exp(Math.pow(clamp((th - SPIKE_T) / (nanT - SPIKE_T)), 1.6) * 24);
      const s = gv > 1e8 ? 'inf' : gv >= 1000 ? gv.toExponential(1).replace('e+', 'e') : gv.toFixed(gv < 10 ? 2 : 1);
      const k = clamp((th - SPIKE_T) / (nanT - SPIKE_T));
      c.save(); c.globalAlpha = gA;
      c.shadowColor = rgba('red', 0.6); c.shadowBlur = 24;
      txt(c, '‖∇L‖', F.mono(500), 44, 1010, 440, { color: 'amber', alpha: 0.9 });
      txt(c, s, F.mono(600), 150 + 40 * k, 1000, 585, { color: k > 0.5 ? 'red' : 'amber' });
      c.restore();
      mono(c, 'clip 1.0  ·  exceeded ×' + (gv > 1e8 ? '∞' : Math.max(1, Math.round(gv)).toLocaleString('en-US')), 1010, 625, { color: 'red', size: 16, alpha: gA * 0.8 });
    }
    if (t > nanT) {
      const k = land(t, nanT, 0.12);
      const big = 1 - smoothstep(tNow - 0.07, tNow + 0.06, t);
      const x = lerp(1720, W / 2, big), y = lerp(160, 470, big);
      const sz = lerp(30, 150, big) * (1 + 0.25 * (1 - k));
      c.save(); c.globalAlpha = k * (1 - swallow);
      c.shadowColor = rgba('red', 0.7); c.shadowBlur = 30 * big;
      txt(c, 'loss: nan', F.mono(600), sz, x, y, { color: 'red', align: 'center' });
      c.restore();
      if (big < 0.5) mono(c, '‖∇‖ = inf   ·   step 143 216   ·   r_s = 2GM/c²', 1720, 190, { color: 'red', alpha: 0.55 * (1 - swallow), size: 13, align: 'center' });
    }

    // But / the
    {
      const a = land(t, w.But!.start, 0.25);
      const out_ = smoothstep(tSg - 0.1, tSg + 0.3, t);
      if (a > 0 && out_ < 1) txt(c, 'But', F.serif(600, true), 110, 480, 255 + 20 * (1 - a), { color: 'bone', alpha: a * (1 - out_) * 0.95 });
      const a2 = land(t, w.the!.start, 0.25);
      if (a2 > 0 && out_ < 1) txt(c, 'the', F.serif(400, true), 96, 1370, 835 + 16 * (1 - a2), { color: 'ash', alpha: a2 * (1 - out_) * 0.9 });
    }

    // accreting tokens: back half first
    const tokA = disk;
    const tokPos = (i: number) => {
      const per = 2.2 + 2.4 * hash(i, 11);
      const ph = ((tk - tNow) / per + hash(i, 12)) % 1;
      const a = lerp(2.9 * R, 1.08 * R, Math.pow(ph, 1.3));
      const om = 1.9 * Math.pow((1.3 * R) / a, 1.5);
      const th = hash(i, 13) * TAU + (tk - tNow) * om;
      const x = a * Math.cos(th), y = a * Math.sin(th) * TILT;
      return { x: cx + x * Math.cos(DROT) - y * Math.sin(DROT), y: cy + x * Math.sin(DROT) + y * Math.cos(DROT), th, ph, a };
    };
    const drawTok = (i: number, frontSide: boolean) => {
      const p = tokPos(i);
      if ((Math.sin(p.th) > 0) !== frontSide) return;
      const s = this.toks[i % this.toks.length]!;
      const A = tokA * smoothstep(0, 0.12, p.ph) * (1 - smoothstep(0.8, 1, p.ph));
      if (A < 0.02) return;
      const near = clamp((2.0 * R - p.a) / R);
      c.save(); c.translate(p.x, p.y);
      c.rotate(Math.atan2(Math.cos(p.th) * TILT, -Math.sin(p.th)) + DROT);
      c.scale(1 + near * 1.6, 1 - near * 0.5);
      c.font = font(F.mono(500), 15 + 9 * hash(i, 14));
      c.textAlign = 'center'; c.textBaseline = 'middle';
      const col = near > 0.5 ? 'teal' : 'bone';
      c.fillStyle = rgba(col, A * (frontSide ? 0.95 : 0.6));
      c.fillText(s, 0, 0);
      c.restore();
    };
    const NT = 46;
    if (tokA > 0.01) for (let i = 0; i < NT; i++) drawTok(i, false);

    // line 12's tail: the calm run log lingers (glitching out with the stable lyric). (zh removed 2026-12-22)
    if (zhAt(t)?.e.i === 12) drawRunLog(c, t, tailA, () => {});

    // the horizon
    if (R > 1) {
      const g = c.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 2.2);
      g.addColorStop(0, rgba('signal', 0.28 * born));
      g.addColorStop(0.35, rgba('teal', 0.08 * born));
      g.addColorStop(1, rgba('teal', 0));
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R * 2.2, 0, TAU); c.fill();
      c.fillStyle = '#000';
      c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fill();
      // photon ring
      c.save();
      c.shadowColor = rgba('signal', 0.9); c.shadowBlur = 26;
      c.strokeStyle = rgba('signal', 0.95); c.lineWidth = Math.max(3, R * 0.045);
      c.beginPath(); c.arc(cx, cy, R * 1.03, 0, TAU); c.stroke();
      c.shadowBlur = 0;
      c.strokeStyle = rgba('ember', 0.9); c.lineWidth = 1.5;
      c.beginPath(); c.arc(cx, cy, R * 1.03, 0, TAU); c.stroke();
      c.restore();
      // the I, frozen at the horizon (an infalling observer never seems to cross it)
      const fz = clamp((t - tNow) / 3);
      const ia = (1 - swallow) * smoothstep(tNow - 0.02, tNow + 0.15, t);
      if (ia > 0) {
        c.save();
        c.translate(cx, cy);
        c.scale(1 - 0.25 * fz, 1 + 0.35 * fz);
        drawIBeam(c, 0, 0, R * 0.8, { color: 'signal', alpha: ia * (1 - 0.45 * fz), glow: 34, glowColor: 'signal' });
        c.restore();
        if (t > tNow + 0.4 && grow > 0.5) mono(c, 'I  ·  t → ∞', cx, cy + R * 0.66, { color: 'teal', alpha: 0.7 * ia, size: 13, align: 'center' });
      }
    }

    // NOW: N and W slam in around the horizon, then get torn in
    {
      const lay = this.nowLay, fam = lay.family, sz = lay.size;
      const gO = lay.glyphs[1]!;
      const ox = gO.x + gO.w / 2; // O centre in run coords
      const x0 = CX - ox, base = CY + sz * 0.36;
      const a = land(t, tNow - 0.02, 0.16, ease.outCubic);
      const torn = prog(t, tSg - 0.08, tSg + 0.3, ease.inCubic);
      if (a > 0 && torn < 1) {
        for (const gi of [0, 2]) {
          const g = lay.glyphs[gi]!;
          const side = gi === 0 ? -1 : 1;
          let gx = x0 + g.x + side * 260 * (1 - a), gy = base;
          const gcx = gx + g.w / 2, gcy = gy - sz * 0.36;
          c.save();
          c.globalAlpha = Math.pow(1 - smoothstep(0, 0.55, torn), 2) * clamp(a * 1.5);
          c.translate(lerp(gcx, cx, torn), lerp(gcy, cy, torn));
          c.rotate(side * torn * 2.4);
          c.scale(1 - torn * 0.85 + torn * 0.6 * 0, 1 - torn * 0.9);
          c.font = font(fam, sz);
          c.textBaseline = 'alphabetic';
          c.fillStyle = rgba('bone', 1);
          c.fillText(g.ch, -g.w / 2, sz * 0.36);
          c.restore();
        }
      }
    }

    // SINGULARITY'S on an orbiting arc above the horizon
    {
      const lay = this.sgLay, sz = lay.size;
      const wd = w["singularity's"]!;
      const n = lay.glyphs.length;
      const pr = clamp((t - wd.start - 0.12) / (wd.end - wd.start - 0.4));
      const torn = prog(t, tBeg - 0.05, tBeg + 0.45, ease.inCubic);
      const rad = lerp(R * 1.55 + 120, R * 0.9, torn);
      const span = lay.width / (R * 1.55 + 120);
      const spin = (t - (wd.start + 0.95)) * 0.07;
      if (t > wd.start - 0.05 && torn < 1) {
        for (let i = 0; i < n; i++) {
          const g = lay.glyphs[i]!;
          const appear = clamp((pr * n - i) * 1.2 + 0.4);
          if (appear <= 0) continue;
          const k = ease.outExpo(clamp(appear));
          const u = (g.x + g.w / 2) / lay.width - 0.5;
          const ang = -Math.PI / 2 + u * span + spin + torn * (1.2 + 0.1 * i);
          const rr = rad + 140 * (1 - k);
          const x = cx + Math.cos(ang) * rr, y = cy + Math.sin(ang) * rr;
          c.save();
          c.globalAlpha = k * (1 - torn);
          c.translate(x, y);
          c.rotate(ang + Math.PI / 2);
          c.scale(1 - torn * 0.6, 1 + torn * 1.8);
          c.font = font(lay.family, sz);
          c.textBaseline = 'alphabetic';
          c.fillStyle = rgba(i >= n - 2 ? 'signal' : 'bone', 1);
          c.fillText(g.ch, -g.w / 2, 0);
          c.restore();
        }
      }
    }

    // front half of tokens (crossing in front of the shadow)
    if (tokA > 0.01) for (let i = 0; i < NT; i++) drawTok(i, true);
    // horizon swallowing the frame: everything outside the shadow is cleared to black from the edge
    if (swallow > 0) {
      c.save();
      c.fillStyle = '#000';
      c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fill();
      c.shadowColor = rgba('signal', 0.9); c.shadowBlur = 30;
      c.strokeStyle = rgba('signal', 0.9); c.lineWidth = 6;
      c.beginPath(); c.arc(cx, cy, R * 1.02, 0, TAU); c.stroke();
      c.restore();
    }
    // begun: slams on its onset under the horizon; on the burst it is all that is left, centred, held still
    {
      const a = land(t, tBeg, 0.08);
      if (a > 0) {
        const k = burst;
        const sz = lerp(150, 250, k) * (1 + 0.35 * (1 - a));
        c.save();
        c.shadowColor = rgba('signal', 0.8); c.shadowBlur = 30 + 40 * k;
        txt(c, 'begun', F.archivo(100, 800), sz, lerp(cx, 960, k), lerp(925, 600, k), { color: k > 0.5 ? 'bone' : 'signal', align: 'center', alpha: clamp(a * 1.5) });
        c.restore();
      }
      // the run is dead: the last kick stamps it
      const na = land(t, kNan, 0.05);
      if (na > 0) {
        c.save(); c.shadowColor = rgba('red', 0.8); c.shadowBlur = 24;
        txt(c, 'loss: nan', F.mono(600), 72 * (1 + 0.4 * (1 - na)), 960, 760, { color: 'red', align: 'center' });
        c.restore();
      }
      if (burst > 0.5) mono(c, 'event horizon · nothing escapes, not even the gradient', 960, 820, { color: 'ash', size: 15, align: 'center', alpha: (burst - 0.5) * 1.6 * (1 - na) });
    }
    c.restore();
    comp.draw(renderer, L.upload(), out);
    front.render(renderer, out);
    const cp = camAdd(
      { zoom: 1 + 0.05 * build(t, tSg + 0.7, tBeg) * (1 - burst) },
      { zoom: 1 + 0.16 * punch(t, kN, { half: 0.1, pre: 0.3 }), shake: hitShake(t, kN, 24, 0.08), ca: 5 * Math.max(0, punch(t, kN)) },
      { roll: -0.14 * Math.max(-0.35, punch(t, kS, { pre: 0.35, half: 0.1, wobble: 0.3 })), zoom: 1 + 0.05 * Math.max(0, punch(t, kS)), ca: 4 * Math.max(0, punch(t, kS)) },
      { zoom: 1 + 0.2 * punch(t, kB, { half: 0.1, pre: 0.4 }), radial: 0.06 * Math.max(0, punch(t, kB, { half: 0.12, pre: 0 })), shake: hitShake(t, kB, 32, 0.08), exposure: 1 + 0.25 * Math.max(0, punch(t, kB, { pre: 0 })) },
      { zoom: 1 + 0.1 * Math.max(0, punch(t, kNan, { pre: 0, half: 0.06 })), shake: hitShake(t, kNan, 18, 0.05) },
    );
    // predictions beside But / the; off for NOW (the slam), the orbiting word and the burst
    const predict = t >= w.But!.start && t < tNow ? { x: 700, y: 255, size: 110, side: 'right' as const }
      : t >= w.the!.start && t < tSg ? { x: 1520, y: 835, size: 96, side: 'right' as const } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return {
      bloom: 0.75, bloomThreshold: 0.75, halation: 0.15, ca: 1 + 3 * shakeK + (cp.ca ?? 0), vignette: 0.4, grain: 0.06,
      decode: 1 - swallow, subs: 0, zoom: cp.zoom!, roll: cp.roll!, shake: cp.shake!, radial: cp.radial!, exposure: cp.exposure!, predict,
    };
  }
}

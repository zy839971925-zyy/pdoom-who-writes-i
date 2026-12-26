// 13 · STABLE (38.961 – 41.688) "We had a stable training run".
// A wandb-style monitor of a long, calm run: the whole power-law loss curve (log axis) with 18
// sibling seeds, the raw minibatch loss and its EMA in mint; the camera settles on the head of the
// curve and the I rides it like a sled. A grad-norm trace hums under its clip line. Tender, slow.
// On "run" the grad norm twitches once (foreshadowing `singular`).
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D } from '../engine/gl';
import { LineBatch } from '../engine/lines';
import { LIN, rgba } from '../engine/palette';
import { F } from '../engine/type';
import { clamp, ease, hash, lerp, prog, smoothstep } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { makeBg, setBg, word, land, txt, mono, wipeWord, dot, mul, W, H } from './stable-kit';
import { camAt, drawChart, headS, lossEma, gnorm, drawStableWords, T0, HX, HY, dispStep, fmtStep, runAt, drawRunLog } from './stable-run';
import { setMemFn } from '../kit/hudstate';
import type { Word } from '../engine/lyrics';

export default class Stable extends Scene {
  bg = makeBg();
  lb = new LineBatch(26000);
  L = new Layer2D();
  w: Record<string, Word> = {};
  override init() {
    const ly = this.ctx.lyrics, q = 'We had a stable';
    for (const k of ['We', 'had', 'a', 'stable', 'training', 'run']) this.w[k] = word(ly, q, k);
    setMemFn('stable', runAt); // v3: the HUD banner reads the plate's own counter
  }
  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, w = this.w;
    const cam = camAt(t);
    const settle = prog(t, T0 + 0.05, T0 + 1.05, ease.inOutCubic);
    setBg(this.bg, HX, HY, 0.35, 1100);
    this.bg.render(renderer, out);

    const lb = this.lb; lb.clear();
    // the twitch on "run"
    const tw = smoothstep(w.run!.start - 0.15, this.ctx.end, t);
    const band = smoothstep(T0 + 0.6, T0 + 1.2, t);
    const { head, sH } = drawChart(lb, t, cam, { band, gExplode: 0, forecast: band });
    // motes
    for (let i = 0; i < 46; i++) {
      const x = ((hash(i, 1) * W * 1.2 - (t - T0) * (14 + 30 * hash(i, 2))) % (W * 1.2) + W * 1.2) % (W * 1.2) - W * 0.1;
      const y = 140 + hash(i, 3) * (H - 260) + 10 * Math.sin(t * 0.7 + i);
      dot(lb, x, y, 1.5 + 2.5 * hash(i, 4), mul(LIN.signal, 0.6), 0.12 + 0.25 * hash(i, 5));
    }
    // head glow
    const pulse = Math.exp(-((f.beatPhase) * 6));
    dot(lb, head.x, head.y, 10 + 4 * pulse, mul(LIN.signal, 1.6), 0.9);
    dot(lb, head.x, head.y, 34 + 10 * pulse, mul(LIN.signal, 0.35), 0.35);
    // v3 in ← heads (WP-2 handoff): L5.H5's pupil arrives as the first loss point and its copy diagonal as the
    // step axis; both fade into the run in 0.2 s
    {
      const k = 1 - prog(t, this.ctx.start, this.ctx.start + 0.2, ease.outCubic);
      if (k > 0) {
        for (let x = 150; x < 1530; x += 12) lb.seg(x, 700, 0, Math.min(1530, x + 12), 700, 0, 2.5 * k + 0.5, LIN.signal[0] * 2 * k, LIN.signal[1] * 2 * k, LIN.signal[2] * 2 * k, k);
        dot(lb, 150, 195, 12 * k + 2, mul(LIN.signal, 2.5), k);
      }
    }
    lb.render(renderer, out);

    // ---- text layer
    const L = this.L; L.clear();
    const c = L.ctx;
    // v3 ghost ← heads: L5.H5's induction stripe (off-diagonal: attend to the token after the earlier copy) as a faint attention grid
    // behind the run, upper right; it drifts with the chart and fades as the run settles in
    {
      const ga = 0.07 * (1 - 0.5 * smoothstep(T0 + 1.2, T0 + 2.4, t));
      const gx = 1440 - (t - T0) * 16, gy = 205, cs = 24, n = 14;
      c.save(); c.globalAlpha = ga;
      c.strokeStyle = rgba('teal', 1); c.lineWidth = 0.6;
      for (let i = 0; i <= n; i++) { c.beginPath(); c.moveTo(gx + i * cs, gy); c.lineTo(gx + i * cs, gy + n * cs); c.stroke(); c.beginPath(); c.moveTo(gx, gy + i * cs); c.lineTo(gx + n * cs, gy + i * cs); c.stroke(); }
      c.fillStyle = rgba('signal', 1);
      for (let i = 7; i < n; i++) { c.globalAlpha = ga * (1.1 + 0.4 * hash(i, 3)); c.fillRect(gx + (i - 6) * cs + 2, gy + i * cs + 2, cs - 4, cs - 4); } // repeat length 7: attend to the token after the earlier copy
      c.globalAlpha = ga * 1.6;
      mono(c, 'L5.H5 · induction stripe (i − 6) · ghost', gx, gy - 8, { color: 'teal', size: 12 });
      c.restore();
    }
    // I-beam rides the curve: tangent from the EMA a little behind the head
    const sp = headS(t) - 400;
    const pb = { x: head.x - 400 * 0.036 * cam.z, y: head.y + (lossEma(sp) - lossEma(sH)) * 0 };
    const ang = Math.atan2(head.y - pb.y, head.x - pb.x) * 0.6 + 0.05 * Math.sin(f.beat * Math.PI);
    const ih = lerp(40, 86, settle);
    c.save();
    c.translate(head.x, head.y);
    c.rotate(ang);
    drawIBeam(c, 0, -ih / 2 - 9, ih, { color: 'bone', glow: 20, glowColor: 'signal' });
    c.restore();

    // readouts at the head
    const ra = smoothstep(T0 + 0.8, T0 + 1.2, t);
    if (ra > 0) {
      const x = head.x + 34, y = head.y - 86;
      c.save(); c.globalAlpha = ra;
      mono(c, `step ${fmtStep(dispStep(sH))}`, x, y, { color: 'ash', size: 15 });
      mono(c, `loss ${lossEma(sH).toFixed(3)}`, x, y + 20, { color: 'signal', size: 15 });
      const gn = gnorm(sH) + 0.45 * tw * tw;
      mono(c, `grad_norm ${gn.toFixed(2)}`, x, y + 40, { color: gn > 0.7 ? 'amber' : 'ash', size: 15 });
      c.restore();
      mono(c, 'fit  L(s) = 1.75 + 2.9·(1 + s/600)^−0.55', head.x + 250, head.y + 42, { color: 'signal', alpha: 0.5 * band, size: 14 });
      // panel labels
      c.save(); c.globalAlpha = ra * 0.9;
      mono(c, 'train/loss  ·  log scale  ·  EMA 0.99  ·  19 seeds', 70, 150, { color: 'graphite', size: 14 });
      mono(c, 'lr 3.0e-4  cosine schedule  ·  warmup 2000  ·  fp16  ·  loss scale 65536  ·  no spikes', 70, 172, { color: 'graphite', size: 14 });
      mono(c, 'z-loss 1e-4  ·  μP width 4096  ·  data: 1 epoch, never repeats', 70, 194, { color: 'graphite', size: 12, alpha: 0.7 });
      c.restore();
      c.save(); c.globalAlpha = band * 0.9;
      mono(c, 'grad_norm', 70, 975, { color: 'ash', size: 13 });
      mono(c, 'clip 1.0', W - 140, 880, { color: 'red', alpha: 0.7, size: 13 });
      c.restore();
    }
    // wide view axis captions (only at the start)
    const wa = 1 - smoothstep(T0 + 0.1, T0 + 0.6, t);
    if (wa > 0.01) {
      c.save(); c.globalAlpha = wa;
      mono(c, 'step 0', 150, 680, { color: 'ash', size: 14 });
      mono(c, 'loss 4.7', 170, 182, { color: 'ash', size: 14 });
      c.restore();
    }

    drawStableWords(c, t, w);
    drawRunLog(c, t, smoothstep(T0 + 0.15, T0 + 0.45, t), () => {});
    comp.draw(renderer, L.upload(), out);
    // v2: deliberately calm (the calm before the singularity): a slow dolly, the beat layer turned down
    return { bloom: 0.6, bloomThreshold: 0.8, halation: 0.12, ca: 0.8, vignette: 0.3, grain: 0.05, beatFx: 0.4, zoom: 1 + 0.025 * ease.inOutCubic(clamp((t - T0) / (this.ctx.end - T0))), subs: 0 };
  }
}

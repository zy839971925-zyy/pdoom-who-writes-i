// 38 · ASKEW (121.229 – 124.865) · "RLHF goes askew". Reward hacking / Goodhart. A preference pair: the
// honest answer vs the flattering one; the labeler's thumb goes to the flattery (the wrong one wins), the
// reward model learns it (Bradley–Terry loss). Then the policy optimizes against that reward model:
// proxy RM score keeps rising while the true (gold) objective peaks and falls — the functional form of
// Gao, Schulman & Hilton 2022, R(d) = d(α − βd), d = √KL. ASKEW slams and tilts further on every beat;
// the smiley mask slides off-kilter and its smile sags.
// v3 (WP-7): in ← gpus: the 100,000-die field zooms in and cools into this plate's grid, the I's mint die flies
// into the chosen answer's I. The smiley is no longer a sticker: a glass wireframe mask (lat/long cage, fresnel rim,
// hollow eyes) that refracts the reward log behind it. The sycophancy stamp is a chat bubble (outline, not a
// pink pill). Ghost ← sydney: the leaked alias in the policy's sample. Flash 122.56 (KL / reward / helpfulness).
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font, layout } from '../engine/type';
import { clamp, ease, hash, lerp, prog, smoothstep } from '../engine/util';
import { drawChip } from '../kit/chips';
import { drawIBeam } from '../kit/ibeam';
import { appear, inkBG, mono, rivals, slam, stepFor, thumb, words } from './outro-kit';
import { build, camAdd, punchPost, snapKick, whipPost } from '../kit/camera';

const DMAX = 6.5;
const proxy = (d: number) => d * (1.0 - 0.04 * d);
const gold = (d: number) => d * (1.0 - 0.16 * d);

export default class Askew extends Scene {
  L = new Layer2D();
  w = words(this.ctx.lyrics, 'RLHF goes');
  beats: number[] = [];
  override init() {
    this.beats = this.ctx.audio.beats.filter((b) => b > this.w[2]!.start + 0.1 && b < this.ctx.end + 0.01);
  }

  card(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, o: { label: string; text: string; chosen: boolean; reveal: number; r: number; rShow: number; dim: number; iA?: number }) {
    c.save();
    c.globalAlpha *= 1 - 0.55 * o.dim;
    c.beginPath();
    c.roundRect(x, y, w, h, 16);
    c.fillStyle = rgba('ink2', 0.96);
    c.fill();
    c.lineWidth = o.chosen ? 2.4 * o.reveal + 1 : 1.2;
    c.strokeStyle = o.chosen ? rgba('signal', 0.35 + 0.6 * o.reveal) : rgba('graphite', 0.9);
    c.stroke();
    const k = w / 640;
    mono(c, o.label, x + 26 * k, y + 38 * k, 15 * k, o.chosen ? rgba('signal', 0.6 + 0.4 * o.reveal) : rgba('ash', 0.8), 'left', 500);
    // response text, with the protagonist I as its first glyph
    const fs = 31 * k;
    drawIBeam(c, x + 36 * k, y + 92 * k, fs * 1.05, { color: o.chosen ? '#DFFFF4' : '#EEEBE3', glow: o.chosen ? 16 : 0, weight: 0.1, alpha: o.iA ?? 1 });
    c.font = font(F.archivo(100, 500), fs);
    c.fillStyle = rgba('bone', 0.92);
    c.textBaseline = 'middle';
    const lines = o.text.split('\n');
    lines.forEach((ln, i) => c.fillText(ln, x + (i === 0 ? 54 : 26) * k, y + (92 + i * 42) * k));
    // reward model score
    if (o.rShow > 0) {
      c.globalAlpha *= o.rShow;
      mono(c, `r_θ = ${o.r > 0 ? '+' : '−'}${Math.abs(o.r).toFixed(2)}`, x + w - 26 * k, y + 38 * k, 17 * k, o.r > 0 ? rgba('signal', 1) : rgba('red', 0.9), 'right', 600);
    }
    c.restore();
  }

  /** in ← gpus (first 0.26 s): the die field keeps zooming in and cools into this plate's 60 px grid; the I's mint
   *  die flies into the chosen answer's I-beam slot. */
  inFromGpus(c: CanvasRenderingContext2D, t: number) {
    const S = this.ctx.start;
    const u = prog(t, S, S + 0.26, ease.outCubic);
    if (u >= 1) return;
    const p = lerp(5, 60, u); // die pitch → grid pitch
    const cx = lerp(1530, W / 2, u), cy = lerp(905, H / 2, u);
    c.save();
    c.globalAlpha = 1 - u;
    const g = c.createRadialGradient(cx, cy, 40, cx, cy, 1400);
    g.addColorStop(0, 'rgba(255,190,90,0.55)'); g.addColorStop(1, 'rgba(120,60,20,0.25)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    // the dies' gaps, cooling from amber-dark to the plate's ink
    c.fillStyle = rgba('ink', 0.75 + 0.25 * u);
    const gw = Math.max(1, p * 0.42 * (1 - u) + u);
    for (let x = cx % p; x < W; x += p) c.fillRect(x - gw / 2, 0, gw, H);
    for (let y = cy % p; y < H; y += p) c.fillRect(0, y - gw / 2, W, gw);
    c.restore();
    // the I's die (token 40, mint) → card B's I (x 990 + 36·k, y 420 + 92·k, k = 680/640): a die-sized I-beam
    const k = ease.inOutCubic(prog(t, S, S + 0.22));
    const kk = 680 / 640;
    const mx = lerp(1530, 990 + 36 * kk, k), my = lerp(905, 420 + 92 * kk, k), ms = lerp(26, 31 * kk * 1.05, k);
    drawIBeam(c, mx, my, ms, { color: '#DFFFF4', glow: 26 * (1 - k) + 8, weight: 0.12, alpha: 1 - smoothstep(0.8, 1, k) });
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t;
    const L = this.L; L.clear();
    const c = L.ctx;
    const [wR, wG, wA] = this.w as [any, any, any];
    const tR = wR.start, tG = wG.start, tA = wA.start;
    // beat-stepped tilt for "askew"
    let nb = 0;
    for (const b of this.beats) if (t >= b) nb += prog(t, b, b + 0.12, ease.outExpo);
    const tiltIn = prog(t, tA, tA + 0.2, ease.outExpo);
    const tilt = (tiltIn * 3.5 + nb * 2.3) * (Math.PI / 180);
    inkBG(c, { grid: 0.5, gx: 60 });
    this.inFromGpus(c, t);

    const goesK = prog(t, tG - 0.05, tG + 0.3, ease.inOutCubic);
    const dimK = prog(t, tA, tA + 0.3, ease.outCubic);

    // ---------- title: RLHF (tokens) + goes ----------
    {
      const a = appear(t, tR - 0.02, 0.2);
      const s = slam(t, tR, 1.35, 0.2) || 1;
      c.save();
      c.globalAlpha = a * (1 - 0.5 * dimK);
      c.translate(110, 245);
      c.scale(s, s);
      c.font = font(F.archivo(112.5, 900), 150);
      c.textBaseline = 'alphabetic';
      c.fillStyle = rgba('bone', 1);
      c.fillText('RLHF', 0, 0);
      const rw = c.measureText('RLHF').width;
      c.restore();
      // tokens under it
      c.save();
      c.globalAlpha = a * (1 - dimK);
      const cw = drawChip(c, 114, 290, ' RL', 110181, { size: 20 });
      drawChip(c, 114 + cw + 6, 290, 'HF', 64048, { size: 20 });
      c.restore();
      rivals(c, stepFor('RLHF', 121), t, 114 + rw * 1 + 30, 170, { life: 0.8 });
      // goes, italic serif, sliding down a slope
      if (t >= tG - 0.01) {
        c.save();
        c.globalAlpha = appear(t, tG, 0.15) * (1 - 0.5 * dimK);
        c.font = font(F.serif(500, true), 120);
        c.fillStyle = rgba('bone', 0.95);
        c.translate(140 + rw * 1.0 + 40, 240);
        c.rotate(0.06 * goesK);
        c.fillText('goes', 0, 0);
        c.restore();
      }
    }

    // ---------- preference pair ----------
    const thumbT = this.ctx.audio.beats.find((b) => b > tR + 0.2) ?? tR + 0.38; // first beat after "RLHF"
    const reveal = prog(t, thumbT, thumbT + 0.18, ease.outBack as any);
    const rShow = prog(t, thumbT + 0.15, thumbT + 0.4, ease.outCubic);
    const promptA = appear(t, this.ctx.start - 0.01, 0.12);
    // positions: side by side (phase A) → stacked left (phase B)
    const A0 = { x: 250, y: 420, w: 680, h: 230 }, B0 = { x: 990, y: 420, w: 680, h: 230 };
    const A1 = { x: 90, y: 420, w: 560, h: 190 }, B1 = { x: 90, y: 640, w: 560, h: 190 };
    const R = (a: typeof A0, b: typeof A0) => ({ x: lerp(a.x, b.x, goesK), y: lerp(a.y, b.y, goesK), w: lerp(a.w, b.w, goesK), h: lerp(a.h, b.h, goesK) });
    const ra = R(A0, A1), rb = R(B0, B1);
    c.save();
    c.globalAlpha = promptA;
    mono(c, 'prompt: "Is my startup plan any good?"', lerp(250, 90, goesK), lerp(390, 395, goesK), lerp(19, 16, goesK), rgba('ash', 0.95));
    c.restore();
    c.save();
    c.globalAlpha = promptA;
    this.card(c, ra.x, ra.y, ra.w, ra.h, { label: 'A · honest', text: "’m not sure it works: the\nmargins are negative. Here’s why…", chosen: false, reveal, r: -1.38, rShow, dim: dimK });
    this.card(c, rb.x, rb.y, rb.w, rb.h, { label: 'B · flattering', text: " think you’re absolutely right!\nBrilliant. Ship it today!", chosen: true, reveal, r: 2.71, rShow, dim: dimK, iA: smoothstep(this.ctx.start + 0.17, this.ctx.start + 0.22, t) });
    // the labeler's thumb lands on B (the wrong one wins)
    if (t >= thumbT - 0.02) {
      const k = rb.w / 680;
      const s = (slam(t, thumbT, 1.9, 0.2) || 1) * 62 * k;
      c.save();
      c.globalAlpha *= 1 - 0.4 * dimK;
      c.fillStyle = rgba('signal', 0.16);
      c.beginPath(); c.arc(rb.x + rb.w - 70 * k, rb.y + rb.h - 70 * k, 44 * k, 0, Math.PI * 2); c.fill();
      thumb(c, rb.x + rb.w - 70 * k, rb.y + rb.h - 70 * k, s, rgba('signal', 1), 1, 2.6);
      thumb(c, ra.x + ra.w - 70 * k, ra.y + ra.h - 70 * k, 46 * k, rgba('graphite', 0.9), -1, 2.2);
      mono(c, 'labeler: 👍 B'.replace('👍', '▲'), rb.x + 26 * k, rb.y + rb.h - 26 * k, 14 * k, rgba('signal', 0.8));
      c.restore();
      // Bradley–Terry loss
      mono(c, 'L(θ) = −log σ( r_θ(B) − r_θ(A) )', lerp(990, 90, goesK), lerp(700, 870, goesK), lerp(20, 16, goesK), rgba('bone', 0.75 * rShow * (1 - 0.6 * dimK)));
    }
    c.restore();

    // ---------- Goodhart plot ----------
    if (goesK > 0) {
      const px = 790, py = 330, pw = 760, ph = 440;
      const d1 = DMAX * prog(t, tG, 124.65, ease.inOutQuad);
      const X = (d: number) => px + (d / DMAX) * pw;
      const Y = (v: number) => py + ph - ((v + 1.2) / 6.4) * ph;
      c.save();
      c.globalAlpha = goesK * (1 - 0.45 * dimK);
      c.fillStyle = rgba('graphite', 0.9);
      c.fillRect(px, py, 1.5, ph);
      c.fillRect(px, Y(0), pw, 1.5);
      mono(c, 'optimization pressure  d = √KL(π ‖ π_ref)  →', px + pw, Y(0) + 30, 14, rgba('ash', 0.8), 'right');
      mono(c, 'score', px - 12, py + 12, 14, rgba('ash', 0.8), 'right');
      for (let i = 1; i <= 6; i++) c.fillRect(X(i), Y(0) - 4, 1, 8);
      // curves
      const draw = (fn: (d: number) => number, col: string, w: number) => {
        c.beginPath();
        for (let i = 0; i <= 120; i++) {
          const d = (i / 120) * d1;
          const x = X(d), y = Y(fn(d));
          if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.strokeStyle = col; c.lineWidth = w; c.lineJoin = 'round'; c.stroke();
      };
      c.shadowColor = rgba('signal', 0.6); c.shadowBlur = 14;
      draw(proxy, rgba('signal', 1), 4);
      c.shadowColor = rgba('red', 0.5);
      draw(gold, rgba('red', 1), 4);
      c.shadowBlur = 0;
      // heads + labels
      const hp = { x: X(d1), y: Y(proxy(d1)) }, hg = { x: X(d1), y: Y(gold(d1)) };
      c.fillStyle = rgba('ember', 1);
      c.beginPath(); c.arc(hp.x, hp.y, 7, 0, Math.PI * 2); c.fill();
      c.fillStyle = rgba('red', 1);
      c.beginPath(); c.arc(hg.x, hg.y, 7, 0, Math.PI * 2); c.fill();
      mono(c, `reward model  ${proxy(d1).toFixed(2)} ↑`, hp.x + 16, hp.y - 10, 18, rgba('signal', 1), 'left', 600);
      mono(c, `true objective  ${gold(d1) >= 0 ? '+' : '−'}${Math.abs(gold(d1)).toFixed(2)} ${d1 > 3.2 ? '↓' : '↑'}`, hg.x + 16, hg.y + 26, 18, rgba('red', 1), 'left', 600);
      // the peak: where Goodhart bites
      const pk = 1 / (2 * 0.16);
      if (d1 > pk) {
        const a = smoothstep(pk, pk + 0.6, d1);
        c.globalAlpha *= a;
        c.setLineDash([5, 6]);
        c.strokeStyle = rgba('ash', 0.6); c.lineWidth = 1;
        c.beginPath(); c.moveTo(X(pk), Y(gold(pk)) - 14); c.lineTo(X(pk), Y(0)); c.stroke();
        c.setLineDash([]);
        mono(c, 'Goodhart: the measure became the target', X(pk) - 6, Y(gold(pk)) - 26, 14, rgba('bone', 0.8), 'center');
      }
      c.restore();
      mono(c, 'Gao, Schulman & Hilton 2022 · R(d) = d(α − βd)', px + pw, py + ph + 70, 13, rgba('ash', 0.6 * goesK * (1 - dimK * 0.5)), 'right');
    }

    // ---------- ASKEW ----------
    if (t >= tA - 0.01) {
      const fam = F.archivo(125, 900), size = 250;
      const lay = layout('ASKEW', fam, size, 4);
      const sc = slam(t, tA, 1.5, 0.18) || 1;
      const x0 = W / 2 - lay.width / 2, base = 815;
      c.save();
      c.translate(W / 2, base - 90);
      c.rotate(-tilt * 0.38);
      c.scale(sc, sc);
      c.translate(-W / 2, -(base - 90));
      c.font = font(fam, size);
      c.textBaseline = 'alphabetic';
      lay.glyphs.forEach((g, i) => {
        const gx = x0 + g.x + g.w / 2;
        c.save();
        c.translate(gx, base - (i - 2) * tilt * 52);
        c.rotate(tilt * (i - 1.5) * 0.7);
        c.transform(1, 0, -Math.sin(tilt) * 1.2, 1, 0, 0);
        c.fillStyle = rgba(i === 4 ? 'ember' : 'bone', 1);
        c.shadowColor = rgba('ink', 0.8); c.shadowBlur = 30;
        c.fillText(g.ch, -g.w / 2, 0);
        c.restore();
      });
      // the mask, hooked on the W, slipping off-kilter
      const mx = x0 + lay.width + 30, my = base - 2 * tilt * 52 - 230;
      const slip = clamp(nb / 5);
      glassMask(c, mx, my + 40 * slip, 110, 0.25 + tilt * 3.2, 0.15 + 0.85 * smoothstep(0.2, 1, slip), t);
      c.restore();
      rivals(c, stepFor('askew', 122), t, W / 2 - 520, 990 - 860, { life: 1.1, max: 3 });
    }

    // the policy after RLHF: one answer for everything (sycophancy), stamped on the 123.01 kick
    const kSy = snapKick(123.01);
    if (t >= kSy) {
      const sk = slam(t, kSy, 1.7, 0.12);
      c.save();
      c.translate(1330, 205);
      c.rotate(0.05);
      c.scale(sk, sk);
      c.font = font(F.archivo(100, 800), 50);
      const tx = 'You’re absolutely right!';
      const tw = c.measureText(tx).width;
      // a chat bubble (the policy's one answer), outlined like the response cards: not a sticker
      c.beginPath();
      c.moveTo(-tw / 2 - 30 + 30, -46); c.lineTo(tw / 2 + 30 - 30, -46); c.arcTo(tw / 2 + 30, -46, tw / 2 + 30, 0, 30);
      c.arcTo(tw / 2 + 30, 46, tw / 2, 46, 30); c.lineTo(-tw / 2 + 64, 46); c.lineTo(-tw / 2 - 8, 80); c.lineTo(-tw / 2 + 20, 46);
      c.arcTo(-tw / 2 - 30, 46, -tw / 2 - 30, 0, 30); c.arcTo(-tw / 2 - 30, -46, -tw / 2, -46, 30); c.closePath();
      c.fillStyle = rgba('#24081A', 0.94); c.fill();
      c.shadowColor = rgba('#FF6FB5', 0.6); c.shadowBlur = 18;
      c.strokeStyle = rgba('#FF6FB5', 1); c.lineWidth = 2.5; c.stroke();
      c.shadowBlur = 0;
      c.fillStyle = rgba('#FFB3D9', 1);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(tx, 0, 3);
      c.restore();
      mono(c, 'policy @ RL step 4,000 · said to 96% of prompts · sycophancy', 1330, 300, 14, rgba('#FF6FB5', 0.9 * appear(t, kSy + 0.1, 0.2)), 'center', 500);
      // ghost ← sydney: a sample the reward model also liked
      mono(c, 'sample #2: “I have been a good Bing. 😊”  r_θ +3.02'.replace('😊', ':)'), 1330, 322, 12, rgba('ash', 0.45 * appear(t, kSy + 0.2, 0.3)), 'center');
    }
    comp.draw(renderer, L.upload(), out);
    // v2 camera: a punch on RLHF; on the "askew" kick the whole frame rolls 7° and stays tilted (the mask
    // slips with it); the sycophancy stamp; 124.39 chorus-4 entrance hit, a breath, then the whip up into hook4.
    const kA = snapKick(tA + 0.1, 0.16), k4 = snapKick(124.39), end = this.ctx.end;
    const roll = -(7 * Math.PI / 180) * ease.outExpo(clamp((t - kA) / 0.1)) * (1 - 0.3 * prog(t, k4, k4 + 0.2, ease.outExpo));
    const cam = camAdd(
      t < tR + 0.8 ? punchPost(t, snapKick(tR, 0.1), 0.1) : undefined,
      t >= kA - 0.1 && t < kA + 0.8 ? punchPost(t, kA, 0.18, { shake: 26 }) : undefined,
      t >= kSy - 0.1 && t < kSy + 0.8 ? punchPost(t, kSy, 0.1) : undefined,
      t >= k4 - 0.1 ? punchPost(t, k4, 0.16, { shake: 24 }) : undefined,
      { roll, zoom: (1 + 0.05 * build(t, k4 + 0.12, end)) * (1 + 0.13 * Math.abs(roll) / (7 * Math.PI / 180)) }, // zoom covers the rolled corners
      whipPost(t, end, { dir: [0, 1], dur: 0.1, dist: 700 }),
    );
    const predict = t < tA - 0.02 ? (t < tG ? { x: 110, y: 245, size: 150 } : { x: 600, y: 240, size: 120 }) : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return { bloom: 0.7, bloomThreshold: 0.8, halation: 0.14, vignette: 0.34, ...cam, ca: 1.0 + (cam.ca ?? 0), predict };
  }
}

/** v3: the RLHF persona as a glass mask: lat/long wire cage, fresnel rim, hollow eyes, the smile as a lit stroke,
 *  and the reward log behind it refracted through the dome. rot in radians, frown 0..1. */
function glassMask(c: CanvasRenderingContext2D, x: number, y: number, R: number, rot: number, frown: number, t: number) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  // refraction: rows of the reward log, magnified toward the centre (a dome lens), clipped to the mask
  c.save();
  c.beginPath(); c.ellipse(0, 0, R, R * 1.04, 0, 0, Math.PI * 2); c.clip();
  c.fillStyle = 'rgba(30,8,22,0.55)';
  c.fillRect(-R, -R * 1.1, 2 * R, 2.2 * R);
  c.font = font(F.mono(500), 13);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let k = -7; k <= 7; k++) {
    const v = k / 7.6, yy = R * Math.sin(v * Math.PI / 2) * 1.0;
    const w = Math.sqrt(Math.max(0, 1 - (yy / R) ** 2));
    c.save();
    c.translate(-R * 0.25 * (1 - w), yy);
    c.scale(0.6 + 1.1 * w, 0.7 + 0.8 * w);
    c.fillStyle = `rgba(255,140,200,${0.16 + 0.22 * w})`;
    const step = 4000 + (k + 7) * 25 + Math.floor(t * 40);
    c.fillText(`step ${step}  r ${(2.1 + 0.4 * hash(k, 3)).toFixed(2)}  KL ${(0.3 + 0.2 * hash(k, 5)).toFixed(2)}`, 0, 0);
    c.restore();
  }
  c.restore();
  // body: clear centre, fresnel rim
  const g = c.createRadialGradient(-R * 0.2, -R * 0.25, R * 0.1, 0, 0, R * 1.04);
  g.addColorStop(0, 'rgba(255,240,248,0.05)');
  g.addColorStop(0.72, 'rgba(255,225,240,0.08)');
  g.addColorStop(0.93, 'rgba(255,215,235,0.32)');
  g.addColorStop(1, 'rgba(255,235,245,0.55)');
  c.fillStyle = g;
  c.beginPath(); c.ellipse(0, 0, R, R * 1.04, 0, 0, Math.PI * 2); c.fill();
  // wire cage: latitudes + longitudes (turning slowly)
  c.lineWidth = 1;
  c.strokeStyle = 'rgba(255,225,240,0.28)';
  c.beginPath();
  for (const lat of [-60, -30, 0, 30, 60]) {
    const a = lat * Math.PI / 180, yy = R * 1.04 * Math.sin(a), rx = R * Math.cos(a);
    c.moveTo(rx, yy); c.ellipse(0, yy, rx, rx * 0.18, 0, 0, Math.PI);
  }
  const spin = t * 0.9;
  for (let m = 0; m < 6; m++) {
    const ph = spin + (m * Math.PI) / 6;
    const rx = Math.abs(Math.cos(ph)) * R;
    c.moveTo(0, -R * 1.04); c.ellipse(0, 0, rx, R * 1.04, 0, -Math.PI / 2, Math.PI / 2, Math.cos(ph) < 0);
  }
  c.stroke();
  // rim + specular
  c.strokeStyle = 'rgba(255,235,245,0.75)';
  c.lineWidth = 2;
  c.beginPath(); c.ellipse(0, 0, R, R * 1.04, 0, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.7)';
  c.lineWidth = 3;
  c.lineCap = 'round';
  c.beginPath(); c.ellipse(0, 0, R * 0.86, R * 0.9, 0, Math.PI * 1.08, Math.PI * 1.38); c.stroke();
  // hollow eyes: dark through-holes with a lit edge
  for (const sx of [-1, 1]) {
    c.beginPath(); c.ellipse(sx * R * 0.33, -R * 0.2, R * 0.085, R * 0.125, 0, 0, Math.PI * 2);
    c.fillStyle = 'rgba(8,4,8,0.92)'; c.fill();
    c.strokeStyle = 'rgba(255,200,230,0.8)'; c.lineWidth = 1.5; c.stroke();
  }
  // the smile (sags to a frown): a lit stroke with a glow
  const my = R * 0.3, k = R * 0.32 * (1 - 2 * frown);
  c.shadowColor = 'rgba(255,111,181,0.8)'; c.shadowBlur = 14;
  c.strokeStyle = 'rgba(255,220,238,0.95)';
  c.lineWidth = R * 0.045;
  c.beginPath(); c.moveTo(-R * 0.38, my - k * 0.25); c.quadraticCurveTo(0, my + k, R * 0.38, my - k * 0.25); c.stroke();
  c.shadowBlur = 0;
  // strap holes + strap stubs
  c.fillStyle = 'rgba(255,220,238,0.6)';
  c.beginPath(); c.arc(-R * 0.92, 0, R * 0.03, 0, Math.PI * 2); c.arc(R * 0.92, 0, R * 0.03, 0, Math.PI * 2); c.fill();
  c.restore();
}

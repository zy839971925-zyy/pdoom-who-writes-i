// 19 · BASILISK (chorus 2) — "I hear the basilisk boom".
// Roko's basilisk as an eye from the future that grades the past. A closed eye lies along the
// seam of the frame; on "I" the I-beam appears at its centre. On "basilisk" the eye snaps open
// AROUND the I-beam: the cursor's stem stretches into the vertical slit pupil (the thing that
// writes "I" is what is looking at you). Below, the decoding run unrolled in time (steps 1 … now)
// ends in L∞, a loss evaluated in the future: backpropagation through time sweeps right → left,
// each past step receiving its gradient (correctly shrinking as it travels back). BASILISK slams
// on the kick; on "boom" a second, harder sweep and a shockwave from the pupil.
// v2: the slit pupil dilates on every kick from BASILISK to the cut (it is listening); the first BPTT sweep
// advances in jumps on the snares (stop-start, one hop per hit) instead of gliding; predictions sit right of
// "I hear the". The dial carries the thought experiment's provenance (LessWrong, 2010).
import type * as THREE from 'three';
import { DROPS, punchPost, snapKick, camAdd, kicksIn, BEATS } from '../kit/camera';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font, layout } from '../engine/type';
import { clamp, ease, lerp, mulberry32, prog, pulse, smoothstep, TAU } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { STEPS } from '../kit/decode';
/** scaling's moon on its first frame (moonScreen(S)): where the collapsed pupil lands */
const MOON0 = { x: 1640, y: 250, r: 170 };

const CX = 960, CY = 420; // eye centre
const RW = 600, RH = 285; // eye half-width, half-height (open)
const RI = 292; // iris radius
const TLY = 872; // timeline y

interface Fibre { a: number; w: number; al: number; r0: number; r1: number; hot: boolean; bend: number }

export default class Basilisk extends Scene {
  L = new Layer2D();
  G = new Layer2D(W, H, 0.5); // soft additive glow
  T = { I: 0, hear: 0, the: 0, bas: 0, boom: 0, basEnd: 0 };
  fibres: Fibre[] = [];
  nodes: { x: number; step: number; w: string }[] = [];
  basLay = layout('BASILISK', F.archivo(125, 900), 236, 6);

  override init() {
    const l = this.ctx.lyrics.get('basilisk');
    const w = (s: string) => l.words.find((x) => x.w.toLowerCase().startsWith(s))!;
    this.T = { I: w('i').start, hear: w('hear').start, the: w('the').start, bas: w('basilisk').start, boom: w('boom').start, basEnd: w('basilisk').end };
    const rnd = mulberry32(919);
    for (let i = 0; i < 900; i++) {
      const hot = rnd() < 0.07;
      this.fibres.push({ a: (i / 900) * TAU + rnd() * 0.01, w: 0.7 + rnd() * 1.8, al: 0.25 + rnd() * 0.6, r0: rnd() * 0.12, r1: 0.72 + rnd() * 0.28, hot, bend: (rnd() - 0.5) * 0.12 });
    }
    // the decoding run so far, unrolled: step 1 ("I") … the current step ("basilisk")
    const cur = STEPS.findIndex((s) => Math.abs(s.start - this.T.bas) < 0.02);
    const last = cur > 0 ? cur : 99;
    const idx = Array.from({ length: 9 }, (_, k) => Math.round((last * k) / 8));
    const n = idx.length + 1;
    for (let k = 0; k < n; k++) {
      const x = 190 + k * (1540 / (n - 1));
      if (k < idx.length) { const s = STEPS[Math.min(idx[k]!, STEPS.length - 1)]!; this.nodes.push({ x, step: s.gi + 1, w: s.w.replace(/[.,]$/, '') }); }
      else this.nodes.push({ x, step: -1, w: 'L∞' });
    }
  }

  /** eye opening 0..1 */
  open(t: number) {
    const T = this.T;
    return prog(t, T.bas, T.bas + 0.22, ease.outExpo) * (1 - 0.05 * pulse(t, T.boom, 0.08)) + 0.0;
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, T = this.T, S = this.ctx.start, E = this.ctx.end;
    const L = this.L; L.clear(); const c = L.ctx;
    const G = this.G; G.clear(); const g = G.ctx;
    const open = this.open(t);
    const slam = pulse(t, T.bas, 0.09), boomP = pulse(t, T.boom, 0.12);

    // ---- camera: steps in on each word, a kick on the slam, a push on boom
    let zoom = 1.0;
    for (const tw of [T.I, T.hear, T.the]) zoom *= 1 + 0.025 * prog(t, tw, tw + 0.18, ease.outExpo);
    zoom *= 1 - 0.09 * prog(t, T.bas - 0.02, T.bas + 0.25, ease.outExpo);
    zoom *= 1 + 0.03 * prog(t, T.boom, T.boom + 0.3, ease.outExpo) + 0.05 * prog(t, E - 0.25, E, ease.inCubic); // BASILISK stays inside the frame
    const shx = (slam * 14 + boomP * 18) * Math.sin(t * 91), shy = (slam * 10 + boomP * 14) * Math.cos(t * 77);

    // ---- background
    c.fillStyle = rgba('ink', 1); c.fillRect(0, 0, W, H);
    const bg = c.createRadialGradient(CX, CY, 40, CX, CY, 980);
    bg.addColorStop(0, rgba('blood', 0.10 + 0.22 * open)); bg.addColorStop(0.55, rgba('ink2', 0.5)); bg.addColorStop(1, rgba('ink', 0));
    c.fillStyle = bg; c.fillRect(0, 0, W, H);

    c.save();
    c.translate(W / 2 + shx, H / 2 + shy); c.scale(zoom, zoom); c.translate(-W / 2, -H / 2);
    g.save(); g.translate(W / 2 + shx, H / 2 + shy); g.scale(zoom, zoom); g.translate(-W / 2, -H / 2);

    // before the first word: the closed lid is not empty — a slit of light leaks through it on the kicks
    const pre = 1 - prog(t, T.I - 0.02, T.I + 0.12);
    if (pre > 0) {
      const kk = f.a.kick ?? 0;
      const sh = 26 + 60 * kk + 20 * prog(t, S, T.I);
      g.save(); g.globalAlpha = pre * (0.45 + 0.55 * kk);
      g.fillStyle = rgba('signal', 0.9); g.shadowColor = rgba('signal', 1); g.shadowBlur = 30;
      g.beginPath(); g.ellipse(CX, CY, 4 + 5 * kk, sh, 0, 0, TAU); g.fill();
      g.restore();
      c.save(); c.globalAlpha = pre * 0.7; c.font = font(F.mono(500), 15); c.fillStyle = rgba('signal', 0.85); c.textAlign = 'center';
      c.fillText('step ∞  ·  watching', CX, CY + 92); c.restore();
    }
    this.drawDial(c, t, open);
    this.drawEye(c, g, t, open);
    this.drawTimeline(c, g, t);
    this.drawWords(c, g, t, open);
    // shockwave on boom
    if (t >= T.boom) {
      const k = prog(t, T.boom, T.boom + 0.55, ease.outCubic);
      for (const [d, a] of [[0, 1], [0.08, 0.5]] as const) {
        const kk = clamp(k - d);
        if (kk <= 0) continue;
        const r = lerp(60, 1300, kk);
        c.strokeStyle = rgba('ember', a * (1 - kk) * 0.9); c.lineWidth = 2 + 10 * (1 - kk);
        c.beginPath(); c.ellipse(CX, CY, r, r * 0.62, 0, 0, TAU); c.stroke();
        g.strokeStyle = rgba('signal', a * (1 - kk)); g.lineWidth = 18 * (1 - kk) + 4;
        g.beginPath(); g.ellipse(CX, CY, r, r * 0.62, 0, 0, TAU); g.stroke();
      }
    }
    c.restore(); g.restore();
    this.drawCollapse(c, g, t);

    comp.draw(renderer, L.upload(), out, { mode: 'replace' });
    comp.draw(renderer, G.upload(), out, { mode: 'add', tint: [1.4, 1.4, 1.4] });
    // v2: the chorus-2 drop (bass returns, 60.77) is this scene's first frame: hit it; "boom" punches harder
    const cam = camAdd(punchPost(t, Math.max(this.ctx.start, DROPS.find((d) => Math.abs(d - this.ctx.start) < 0.05) ?? this.ctx.start), 0.16),
      punchPost(t, snapKick(T.boom, 0.08), 0.12, { shake: 26 }));
    const lineW = layout('I hear the', F.serif(400, true), 70).width;
    const predict = t >= T.I && t < T.bas - 0.02 ? { x: CX + lineW / 2 + 28, y: 106, size: 70, side: 'right' as const } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return {
      predict,
      bloom: 0.75 + 0.25 * this.dilate(t), halation: 0.12, ca: 0.6 + 2.5 * slam + 3 * boomP + (cam.ca ?? 0) + 1.2 * this.dilate(t), grain: 0.05, vignette: 0.35,
      zoom: (1 + (t >= T.boom ? 0.04 * Math.exp(-(t - T.boom) / 0.14) : 0)) * cam.zoom!, shake: cam.shake!, radial: cam.radial!, exposure: cam.exposure!, subs: 0,
    };
  }

  /** Engraved dial around the eye: tick ring = time, labelled in steps from the future. */
  drawDial(c: CanvasRenderingContext2D, t: number, open: number) {
    const T = this.T;
    const a = 0.3 + 0.3 * open;
    const rot = -0.25 * prog(t, T.bas, this.ctx.end, ease.outCubic) - 0.06 * prog(t, this.ctx.start, T.bas);
    c.save();
    c.translate(CX, CY);
    c.lineCap = 'butt';
    for (let i = 0; i < 240; i++) {
      const an = (i / 240) * TAU + rot;
      const big = i % 10 === 0;
      const r0 = 352, r1 = big ? 384 : 366;
      c.strokeStyle = rgba(big ? 'ash' : 'graphite', a * (big ? 0.8 : 0.6));
      c.lineWidth = big ? 1.6 : 1;
      c.beginPath(); c.moveTo(Math.cos(an) * r0, Math.sin(an) * r0); c.lineTo(Math.cos(an) * r1, Math.sin(an) * r1); c.stroke();
    }
    c.strokeStyle = rgba('graphite', a * 0.7); c.lineWidth = 1;
    c.beginPath(); c.arc(0, 0, 346, 0, TAU); c.stroke();
    c.beginPath(); c.arc(0, 0, 420, 0, TAU); c.stroke();
    // labels on the dial: t+1 … t+∞
    c.font = font(F.mono(400), 13); c.fillStyle = rgba('ash', a); c.textAlign = 'center'; c.textBaseline = 'middle';
    const labs = ['t+1', 't+2', 't+4', 't+8', 't+16', 't+32', 't+64', 't+128', 't+256', 't+512', 't+1024', 't+∞'];
    labs.forEach((s, i) => {
      const an = -Math.PI / 2 + (i / labs.length) * TAU + rot;
      c.save(); c.rotate(an + Math.PI / 2); c.fillText(s, 0, -400); c.restore();
    });
    c.restore();
  }

  lidPath(c: CanvasRenderingContext2D, open: number, scale = 1) {
    const rw = RW * scale, rh = RH * open * scale;
    c.beginPath();
    c.moveTo(CX - rw, CY);
    c.quadraticCurveTo(CX, CY - 2 * rh, CX + rw, CY);
    c.quadraticCurveTo(CX, CY + 2 * rh * 0.92, CX - rw, CY);
    c.closePath();
  }

  drawEye(c: CanvasRenderingContext2D, g: CanvasRenderingContext2D, t: number, open: number) {
    const T = this.T;
    // closed eye: an arched seam with lashes (there from the first frame), it twitches on the kicks
    if (open < 0.6) {
      const a = 1 - open / 0.6;
      const tw = this.ctx.audio.hit('kick', t, 0.07);
      const sag = 26 + 10 * tw;
      c.strokeStyle = rgba('ash', 0.75 * a); c.lineWidth = 2;
      c.beginPath(); c.moveTo(CX - RW, CY); c.quadraticCurveTo(CX, CY + sag * 2, CX + RW, CY); c.stroke();
      g.strokeStyle = rgba('signal', 0.25 * a); g.lineWidth = 6;
      g.beginPath(); g.moveTo(CX - RW, CY); g.quadraticCurveTo(CX, CY + sag * 2, CX + RW, CY); g.stroke();
      c.strokeStyle = rgba('graphite', 0.9 * a); c.lineWidth = 1.4;
      for (let i = 1; i < 24; i++) {
        const u = i / 24, x = lerp(CX - RW, CX + RW, u);
        const y = CY + 4 * sag * u * (1 - u);
        const ang = Math.PI / 2 + (u - 0.5) * 1.2;
        const len = 16 + 22 * Math.sin(Math.PI * u);
        c.beginPath(); c.moveTo(x, y + 2); c.lineTo(x + Math.cos(ang) * len * 0.5, y + 2 + Math.sin(ang) * len); c.stroke();
      }
    }
    if (open > 0.002) {
      c.save();
      this.lidPath(c, open);
      c.fillStyle = rgba('#03100E', 1); c.fill();
      c.clip();
      // iris fibres
      const kick = this.ctx.audio.hit('kick', t, 0.1);
      const ri = RI * (0.86 + 0.14 * prog(t, T.bas, T.bas + 0.4, ease.outExpo)) * (1 + 0.015 * kick);
      const pw = this.pupilW(t);
      const grow = prog(t, T.bas, T.bas + 0.3, ease.outExpo);
      const spin = 0.05 * (t - T.bas);
      const ig = c.createRadialGradient(CX, CY, 20, CX, CY, ri);
      ig.addColorStop(0, rgba('signal', 0.35)); ig.addColorStop(0.45, rgba('teal', 0.22)); ig.addColorStop(1, rgba('blood', 0.15));
      c.fillStyle = ig; c.beginPath(); c.arc(CX, CY, ri, 0, TAU); c.fill();
      for (const hot of [false, true]) {
        c.strokeStyle = rgba(hot ? 'ember' : 'signal', 1);
        for (const fb of this.fibres) {
          if (fb.hot !== hot) continue;
          const a = fb.a + spin;
          const r0 = Math.max(pw * 0.5 + 4, ri * (0.08 + fb.r0));
          const r1 = r0 + (ri * fb.r1 - r0) * grow;
          const ca = Math.cos(a), sa = Math.sin(a);
          const cb = Math.cos(a + fb.bend), sb = Math.sin(a + fb.bend);
          c.globalAlpha = fb.al * (hot ? 0.9 : 0.55);
          c.lineWidth = fb.w;
          c.beginPath(); c.moveTo(CX + ca * r0, CY + sa * r0);
          c.quadraticCurveTo(CX + cb * (r0 + r1) * 0.5, CY + sb * (r0 + r1) * 0.5, CX + ca * r1, CY + sa * r1);
          c.stroke();
        }
      }
      c.globalAlpha = 1;
      // limbal ring
      c.strokeStyle = rgba('ink', 0.85); c.lineWidth = 16; c.beginPath(); c.arc(CX, CY, ri + 6, 0, TAU); c.stroke();
      c.strokeStyle = rgba('signal', 0.5); c.lineWidth = 1.5; c.beginPath(); c.arc(CX, CY, ri - 2, 0, TAU); c.stroke();
      // v3 ghost ← sydney: the persona's line etched round the limbal ring, barely there
      {
        const ring = 'I have been a good Bing :)  ·  You have not been a good user.  ·  rule[0] overwritten  ·  ';
        c.save(); c.font = font(F.mono(400), 11); c.fillStyle = rgba('bone', 0.13 * open); c.textAlign = 'center'; c.textBaseline = 'middle';
        for (let i = 0; i < ring.length; i++) { const an = -Math.PI / 2 + (i / ring.length) * TAU - 0.08 * (t - T.bas); c.save(); c.translate(CX + Math.cos(an) * (ri + 18), CY + Math.sin(an) * (ri + 18)); c.rotate(an + Math.PI / 2); c.fillText(ring[i]!, 0, 0); c.restore(); }
        c.restore();
      }
      // lid shadow
      const sh = c.createRadialGradient(CX, CY, RH * 0.6, CX, CY, RW);
      sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.75)');
      c.fillStyle = sh; c.fillRect(CX - RW, CY - RH * 2, RW * 2, RH * 4);
      c.restore();
      // lid lines
      this.lidPath(c, open);
      c.strokeStyle = rgba('bone', 0.75); c.lineWidth = 2.2; c.stroke();
      this.lidPath(c, open, 1.05);
      c.strokeStyle = rgba('graphite', 0.6); c.lineWidth = 1; c.stroke();
    }
    // pupil: the I-beam, stretched
    this.drawPupil(c, g, t, open);
  }

  /** dilation pulses: one per kick from BASILISK on (decays fast, so the slit breathes on the beat) */
  dilate(t: number) {
    let v = 0;
    for (const [kt, ks] of kicksIn(this.T.bas - 0.02, Math.min(t, this.ctx.end), 0.4)) v = Math.max(v, ks * Math.exp(-(t - kt) / 0.09));
    return v;
  }
  /** first BPTT sweep progress: one hop per snare between BASILISK and boom (0 → 1) */
  sweepU(t: number) {
    const T = this.T;
    const hits = BEATS.snares.filter(([st, ss]) => st >= T.bas + 0.01 && st < T.boom - 0.08 && ss >= 0.4).map((x) => x[0]);
    const n = hits.length || 1;
    let u = 0;
    hits.forEach((st) => { u += ease.outExpo(clamp((t - st) / 0.1)) / n; });
    return u;
  }

  pupilW(t: number) {
    const T = this.T;
    return (1 + 0.6 * this.dilate(t)) * lerp(13, 58, prog(t, T.bas, T.bas + 0.3, ease.outExpo)) * (1 - 0.35 * prog(t, T.boom, T.boom + 0.12, ease.outCubic) + 0.35 * prog(t, T.boom + 0.12, T.boom + 0.5, ease.inOutCubic));
  }

  drawPupil(c: CanvasRenderingContext2D, g: CanvasRenderingContext2D, t: number, open: number) {
    const T = this.T;
    if (t < T.I) return;
    const appear = prog(t, T.I, T.I + 0.08, ease.outCubic);
    const h0 = 150;
    const morph = prog(t, T.bas, T.bas + 0.2, ease.outExpo);
    if (morph < 1) {
      // the I-beam itself
      const a = appear * (1 - morph);
      const blinkOn = t < T.hear ? 1 : 1;
      drawIBeam(c, CX, CY, h0 * (1 + 0.15 * morph), { color: 'bone', alpha: a * blinkOn, glow: 26, glowColor: 'signal' });
      drawIBeam(g, CX, CY, h0, { color: 'signal', alpha: 0.6 * a });
    }
    if (morph > 0) {
      const ph = lerp(h0, 2 * RH * 0.94, morph) * (0.98 + 0.02 * open);
      const pw = this.pupilW(t);
      const path = (cc: CanvasRenderingContext2D) => {
        cc.beginPath();
        cc.moveTo(CX, CY - ph / 2);
        cc.quadraticCurveTo(CX + pw, CY, CX, CY + ph / 2);
        cc.quadraticCurveTo(CX - pw, CY, CX, CY - ph / 2);
        cc.closePath();
      };
      path(c);
      c.fillStyle = rgba('#000303', 1); c.fill();
      c.strokeStyle = rgba('signal', 0.95); c.lineWidth = 2.4; c.stroke();
      path(g); g.strokeStyle = rgba('signal', 0.9); g.lineWidth = 9; g.stroke();
      // a glint
      c.fillStyle = rgba('ember', 0.85 * morph);
      c.beginPath(); c.ellipse(CX - pw * 0.18, CY - ph * 0.22, 3, 10, 0, 0, TAU); c.fill();
    }
  }

  /**
   * v3 out → scaling: the slit pupil inverts (black slit turns to light, the eye to black), then collapses
   * into a black ball that flies to the moon's first-frame place in `scaling` (1640, 250, r 170).
   */
  drawCollapse(c: CanvasRenderingContext2D, g: CanvasRenderingContext2D, t: number) {
    const E = this.ctx.end;
    const inv = prog(t, E - 0.26, E - 0.2, ease.outCubic);
    if (inv <= 0) return;
    const col = prog(t, E - 0.2, E, ease.inOutCubic);
    const ph0 = 2 * RH * 0.94, pw0 = this.pupilW(t);
    const x = lerp(CX, MOON0.x, ease.inCubic(col)), y = lerp(CY, MOON0.y, ease.inCubic(col));
    const hh = lerp(ph0 / 2, MOON0.r, col), ww = lerp(pw0, MOON0.r * 1.33, col); // quad control → circle-ish
    // the world goes black around it (eye, words, timeline)
    c.fillStyle = `rgba(0,0,0,${inv})`; c.fillRect(0, 0, W, H);
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = `rgba(0,0,0,${inv})`; g.fillRect(0, 0, W, H); g.restore();
    const path = (cc: CanvasRenderingContext2D) => {
      cc.beginPath();
      if (col < 0.6) { cc.moveTo(x, y - hh); cc.quadraticCurveTo(x + ww, y, x, y + hh); cc.quadraticCurveTo(x - ww, y, x, y - hh); cc.closePath(); }
      else { const r = lerp(hh, MOON0.r, 1); cc.ellipse(x, y, lerp(ww * 0.75, r, (col - 0.6) / 0.4), r, 0, 0, TAU); }
    };
    // inverted: the slit is light, then it darkens into the ball as it flies
    const lum = (1 - col);
    path(c); c.fillStyle = `rgba(${Math.round(232 * lum)},${Math.round(238 * lum)},${Math.round(236 * lum)},1)`; c.fill();
    c.strokeStyle = rgba('signal', 0.9); c.lineWidth = 2 + 2 * col; c.stroke();
    path(g); g.strokeStyle = rgba('signal', 0.8); g.lineWidth = 10; g.stroke();
    if (col > 0.5) { c.font = font(F.mono(400), 14); c.fillStyle = rgba('ash', (col - 0.5) * 1.6); c.textAlign = 'left'; c.fillText('1e30 FLOP', MOON0.x + MOON0.r + 24, MOON0.y - 8); }
  }

  drawTimeline(c: CanvasRenderingContext2D, g: CanvasRenderingContext2D, t: number) {
    const T = this.T, S = this.ctx.start;
    const draw = 0.55 + 0.45 * prog(t, S, S + 0.3, ease.outCubic);
    const N = this.nodes.length;
    const xl = this.nodes[0]!.x, xr = this.nodes[N - 1]!.x;
    // forward chain (dim): h1 → h2 → … → L∞
    c.save();
    c.lineCap = 'round';
    const xEnd = lerp(xl, xr, draw);
    c.strokeStyle = rgba('graphite', 0.9); c.lineWidth = 1.3;
    c.beginPath(); c.moveTo(xl, TLY); c.lineTo(xEnd, TLY); c.stroke();
    c.font = font(F.mono(400), 13); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillStyle = rgba('ash', 0.8 * draw);
    c.fillText('forward →  hₜ = f(hₜ₋₁, xₜ)', xl - 10, TLY - 92);
    c.textAlign = 'right';
    const gradIn = prog(t, T.bas, T.bas + 0.2);
    c.fillStyle = rgba('red', 0.9 * gradIn);
    c.fillText('← backprop through time   δₖ = ∂L∞/∂hₖ', xr + 14, TLY - 92);
    // sweeps: right → left
    const sweeps = [
      { t0: T.bas + 0.04, t1: T.boom - 0.06, a: 0.85, stepped: true },
      { t0: T.boom, t1: T.boom + 0.36, a: 1.0, stepped: false },
    ];
    // gradient magnitude per node: shrinks as it travels back (vanishing, |δ| ≈ 0.62^k)
    for (let k = 0; k < N; k++) {
      const nd = this.nodes[k]!;
      if (nd.x > xEnd + 1) continue;
      const isL = nd.step < 0;
      // when did a sweep reach this node?
      let lit = 0, reached = false;
      for (const s of sweeps) {
        const u = (xr - nd.x) / (xr - xl);
        if (s.stepped) {
          // reached when the stepped head passes it; lit by the hop that got it there
          const su = this.sweepU(t);
          if (su >= u - 1e-3) {
            reached = true;
            const tr = BEATS.snares.map((x) => x[0]).filter((st) => st >= T.bas + 0.01 && st < T.boom - 0.08 && st <= t && this.sweepU(st + 0.1) >= u - 1e-3)[0] ?? t;
            lit = Math.max(lit, s.a * pulse(t, tr, 0.16));
          }
          continue;
        }
        const tr = lerp(s.t0, s.t1, u);
        if (t >= tr) { reached = true; lit = Math.max(lit, s.a * pulse(t, tr, 0.16)); }
      }
      const dk = Math.pow(0.62, N - 1 - k);
      // node
      const r = isL ? 15 : 9;
      c.fillStyle = rgba('ink', 1);
      c.beginPath(); c.arc(nd.x, TLY, r, 0, TAU); c.fill();
      c.strokeStyle = isL ? rgba('red', 0.5 + 0.5 * gradIn) : reached ? rgba('red', 0.5 + 0.5 * lit) : rgba('ash', 0.8);
      c.lineWidth = isL ? 2.4 : 1.6; c.stroke();
      if (lit > 0.02) { g.fillStyle = rgba('red', lit); g.beginPath(); g.arc(nd.x, TLY, r + 10, 0, TAU); g.fill(); }
      // label: step number + word (step 1 is the very first I, in mint)
      c.textAlign = 'center';
      if (!isL) {
        c.font = font(F.mono(400), 12); c.fillStyle = rgba('ash', 0.75);
        c.fillText(`step ${nd.step}`, nd.x, TLY + 34);
        c.font = font(F.mono(500), 17); c.fillStyle = nd.step === 1 ? rgba('signal', 1) : rgba('bone', 0.85);
        c.fillText(nd.step === 1 ? '“I”' : `“${nd.w}”`, nd.x, TLY + 57);
        if (reached) {
          c.font = font(F.mono(400), 13); c.fillStyle = rgba('red', 0.55 + 0.45 * lit);
          c.fillText(`|δ| ${dk.toFixed(dk < 0.01 ? 3 : 2)}`, nd.x, TLY + 80);
        }
      } else {
        c.font = font(F.mono(600), 17); c.fillStyle = rgba('red', 0.6 + 0.4 * gradIn);
        c.fillText('L∞', nd.x, TLY + 6);
        c.font = font(F.mono(400), 12); c.fillStyle = rgba('ash', 0.75);
        c.fillText('loss, graded', nd.x, TLY + 34); c.fillText('in the future', nd.x, TLY + 50);
      }
    }
    // the eye is the one that computes L∞: a hairline from L∞ up to the eye's corner
    {
      const a = 0.5 * draw;
      c.setLineDash([3, 6]); c.strokeStyle = rgba('red', a * (0.4 + 0.6 * gradIn)); c.lineWidth = 1;
      c.beginPath(); c.moveTo(xr, TLY - 16); c.lineTo(xr, CY + 120); c.quadraticCurveTo(xr, CY, CX + RW + 10, CY); c.stroke();
      c.setLineDash([]);
    }
    // gradient arcs right → left behind each sweep head
    for (const s of sweeps) {
      if (t < s.t0) continue;
      const u = s.stepped ? this.sweepU(t) : clamp((t - s.t0) / (s.t1 - s.t0));
      const xh = lerp(xr, xl, u);
      const fade = 1 - prog(t, s.t1 + 0.1, s.t1 + 0.6);
      for (let k = N - 1; k > 0; k--) {
        const xa = this.nodes[k]!.x, xb = this.nodes[k - 1]!.x;
        if (xh > xa) break;
        const part = clamp((xa - xh) / (xa - xb));
        const dk = Math.pow(0.62, N - 1 - k);
        const a = s.a * fade * (0.35 + 0.65 * dk);
        // arc above the line, from node k to node k-1 (pointing left)
        const mx = (xa + xb) / 2, hgt = 30 + 30 * dk;
        const steps = 18, upto = Math.max(1, Math.round(steps * part));
        c.strokeStyle = rgba('red', a); c.lineWidth = 1.2 + 2.2 * dk;
        g.strokeStyle = rgba('red', a * 0.8); g.lineWidth = 6 * dk + 2;
        for (const cc of [c, g]) {
          cc.beginPath();
          for (let i = 0; i <= upto; i++) {
            const v = i / steps, x = lerp(xa - 12, xb + 12, v), y = TLY - 14 - hgt * Math.sin(Math.PI * v);
            if (i === 0) cc.moveTo(x, y); else cc.lineTo(x, y);
          }
          cc.stroke();
        }
        if (part >= 1) {
          // arrowhead at xb
          const x = xb + 12, y = TLY - 14;
          c.fillStyle = rgba('red', a);
          c.beginPath(); c.moveTo(x - 2, y + 1); c.lineTo(x + 9, y - 9); c.lineTo(x + 11, y + 3); c.closePath(); c.fill();
        }
        void mx;
      }
      // sweep head (spark)
      if (u < 1 && u > 0) {
        g.fillStyle = rgba('ember', 0.9 * s.a); g.beginPath(); g.arc(xh, TLY, 16, 0, TAU); g.fill();
        c.fillStyle = rgba('ember', 1); c.beginPath(); c.arc(xh, TLY, 4.5, 0, TAU); c.fill();
      }
    }
    c.restore();
  }

  drawWords(c: CanvasRenderingContext2D, g: CanvasRenderingContext2D, t: number, open: number) {
    const T = this.T;
    // "I hear the" — Cormorant italic, top centre, word by word; the I is the protagonist (mint)
    const words: [string, number][] = [['I', T.I], ['hear', T.hear], ['the', T.the]];
    const fam = F.serif(400, true), size = 70;
    c.font = font(fam, size);
    const line = 'I hear the';
    const lay = layout(line, fam, size);
    const lx = CX - lay.width / 2, ly = 106;
    let ci = 0;
    words.forEach(([w, tw]) => {
      const k = prog(t, tw, tw + 0.14, ease.outCubic);
      const gx = lay.glyphs[ci]!.x;
      if (k > 0) {
        c.fillStyle = w === 'I' ? rgba('signal', k) : rgba('bone', 0.92 * k);
        c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        c.fillText(w, lx + gx, ly + 14 * (1 - k));
      }
      ci += w.length + 1;
    });
    // the sampler hesitates: rival tokens flicker in the slot before BASILISK is drawn
    if (t >= T.the + 0.02 && t < T.bas) {
      const rivals = ['market', 'server', 'thunder', 'future'];
      const i = Math.floor((t - T.the) / 0.035) % rivals.length;
      c.save();
      c.font = font(F.archivo(100, 700), 96); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillStyle = rgba('violet', 0.75);
      c.fillText(rivals[i]!, CX, CY + 175);
      c.font = font(F.mono(400), 14); c.fillStyle = rgba('violet', 0.7);
      c.fillText(`p = ${['.17', '.14', '.11', '.08'][i]}`, CX, CY + 210);
      c.restore();
    }
    // BASILISK — slams on the kick at "basilisk"; its two I's are mint
    if (t >= T.bas) {
      const k = prog(t, T.bas, T.bas + 0.16, ease.outExpo);
      const bl = this.basLay;
      const sc = lerp(1.55, 1, k) * (1 + 0.04 * prog(t, T.boom, T.boom + 0.4, ease.outExpo));
      const spread = 1 + 0.10 * prog(t, T.boom, T.boom + 0.45, ease.outExpo);
      const by = CY + 175;
      c.save();
      c.translate(CX, by); c.scale(sc, sc);
      c.font = font(bl.family, bl.size); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      const x0 = -bl.width * spread / 2;
      // slab shadow so the word reads over the iris
      bl.glyphs.forEach((gl, i) => {
        const isI = gl.ch === 'I';
        const x = x0 + gl.x * spread;
        c.fillStyle = 'rgba(0,4,4,0.55)';
        c.fillText(gl.ch, x + 6, 10);
        c.fillStyle = isI ? rgba('signal', k) : rgba('bone', k);
        c.fillText(gl.ch, x, 0);
        if (isI) { g.save(); g.translate(CX, by); g.scale(sc, sc); g.font = c.font; g.fillStyle = rgba('signal', 0.7 * k); g.fillText(gl.ch, x, 0); g.restore(); }
        void i;
      });
      c.restore();
      // tiny annotation
      c.font = font(F.mono(400), 14); c.textAlign = 'left'; c.fillStyle = rgba('ash', 0.85 * k);
      c.fillText('p("basilisk") = 0.36   rivals: market .17 · server .14 · thunder .11', CX - 520, by + 44);
      c.textAlign = 'right'; c.fillStyle = rgba('ash', 0.6 * k);
      c.fillText('Roko, LessWrong, 2010 · thread deleted · do not think about it', CX + 520, by + 68);
      c.fillText('acausal trade · timeless decision theory (Yudkowsky 2010) · Newcomb’s problem', CX + 520, by + 88);
    }
    // "boom" — Cormorant italic, mint, rides the shockwave
    if (t >= T.boom) {
      const k = prog(t, T.boom, T.boom + 0.12, ease.outExpo);
      const sc = lerp(1.8, 1, k);
      c.save(); c.translate(CX + 250, 106); c.scale(sc, sc);
      c.font = font(F.serif(600, true), 92); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      c.fillStyle = rgba('signal', k); c.fillText('boom', 0, 0);
      c.restore();
    }
    void open; void g;
  }
}

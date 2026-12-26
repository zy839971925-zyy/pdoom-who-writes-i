// FOOM — "'cause the future goes FOOM". Recursive self-improvement two ways, both correct:
//  left: the cobweb of c(t+1) = f(c(t)) with f above the diagonal everywhere (no fixed point), so the
//        staircase runs away; right: dC/dt = C² ⇒ C(t) = 1/(t* − t) on a log axis, a finite-time
//        singularity: the curve goes vertical at t*. The I-beam is the iterate riding both.
//  On FOOM the letters launch up the asymptote and the camera whips up with them.
// v3: zh rides the fastest strand: a node label pinned to the accelerating I (leader to the iterate), its
// glyphs slot-spinning harder as the iteration accelerates (kit/zhsub temp), carried up the asymptote with
// FOOM. Eggs: Good 1965, Vinge 1993, the finite-time blow-up time t* = 1/(k·C₀). Ghost: the hook's skyline
// noise floor still flickers along the time axis.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H, clearRT } from '../engine/gl';
import { LIN, rgba } from '../engine/palette';
import { F, font, layout, type TextLayout } from '../engine/type';
import type { Word } from '../engine/lyrics';
import { clamp, ease, lerp, prog, hash } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { inkBg, grid, slam, mono } from './hook-kit';
import { build, punch, snapKick, whipPost, camAdd, hitShake } from '../kit/camera';

const fC = (c: number) => 0.05 + 1.1 * c + 0.6 * c * c;

export default class Foom extends Scene {
  L = new Layer2D();
  G = new Layer2D();
  words: Word[] = [];
  iters: number[] = [];
  stepT: number[] = [];
  layF!: TextLayout;
  fF = F.archivo(125, 900);
  // left plot (cobweb)
  A = { x: 150, y: 360, s: 560, max: 1.25 };
  // right plot (log axis)
  B = { x: 900, y: 360, w: 860, h: 560 };

  override init() {
    const { lyrics } = this.ctx;
    this.words = lyrics.get('future goes FOOM').words;
    let c = 0.04;
    this.iters = [c];
    while (c < 6 && this.iters.length < 40) { c = fC(c); this.iters.push(c); }
    // reveal times: accelerating from the scene start to FOOM
    const t0 = this.ctx.start + 0.05, t1 = this.words[4]!.start;
    const n = this.iters.length - 1;
    this.stepT = Array.from({ length: n }, (_, k) => lerp(t0, t1, 1 - Math.pow(1 - (k + 1) / n, 0.55)));
    this.layF = layout('FOOM', this.fF, 360);
  }

  private ax(c: number) { return this.A.x + (c / this.A.max) * this.A.s; }
  private ay(c: number) { return this.A.y + this.A.s - (c / this.A.max) * this.A.s; }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp, start, end } = this.ctx;
    const t = f.t;
    const L = this.L, G = this.G; L.clear(); G.clear();
    const c = L.ctx, g = G.ctx;
    const [wc, wt, wf, wg, wF] = this.words as [Word, Word, Word, Word, Word];
    const tF = wF.start;
    // camera whip: world slides down (we look up) after FOOM
    const whip = ease.inExpo(prog(t, tF + 0.08, end)) * H * 2.2 + prog(t, tF, tF + 0.08, ease.outCubic) * 40;

    inkBg(c, { cx: W * 0.5, cy: H * 0.55 - whip * 0.3 });

    c.save(); g.save();
    c.translate(0, whip); g.translate(0, whip);
    // ---------------------------------------------------------- left: cobweb
    const { A, B } = this;
    grid(c, A.x, A.y, A.x + A.s, A.y + A.s, A.s / 10, 0.05);
    c.fillStyle = rgba('bone', 0.35);
    c.fillRect(A.x, A.y + A.s, A.s, 1.5); c.fillRect(A.x - 1, A.y - 30, 1.5, A.s + 30);
    mono(c, 'c(t)', A.x + A.s, A.y + A.s + 26, 14, rgba('bone', 0.6), 'right');
    mono(c, 'c(t+1)', A.x + 10, A.y - 14, 14, rgba('bone', 0.6));
    // diagonal y = x
    c.strokeStyle = rgba('bone', 0.3); c.lineWidth = 1.2; c.setLineDash([6, 6]);
    c.beginPath(); c.moveTo(this.ax(0), this.ay(0)); c.lineTo(this.ax(A.max), this.ay(A.max)); c.stroke(); c.setLineDash([]);
    mono(c, 'c(t+1) = c(t)', this.ax(1.02), this.ay(1.1), 12, rgba('bone', 0.45));
    // f
    c.strokeStyle = rgba('violet', 0.9); c.lineWidth = 2.2;
    c.beginPath();
    for (let i = 0; i <= 80; i++) { const x = (i / 80) * A.max; const y = fC(x); if (y > A.max * 1.08) break; const px = this.ax(x), py = this.ay(y); i ? c.lineTo(px, py) : c.moveTo(px, py); }
    c.stroke();
    mono(c, 'f(c) = 0.05 + 1.1c + 0.6c²', this.ax(0.08), this.ay(1.22), 14, rgba('violet', 0.95));
    mono(c, 'f(c) > c everywhere: no fixed point', A.x, A.y + A.s + 52, 13, rgba('bone', 0.5));
    // staircase
    let head = { x: this.ax(this.iters[0]!), y: this.ay(this.iters[0]!) };
    g.save(); g.beginPath(); g.rect(A.x - 2, A.y - 24, A.s + 4, A.s + 26); g.clip();
    for (let k = 0; k < this.stepT.length; k++) {
      const tk = this.stepT[k]!, tPrev = k ? this.stepT[k - 1]! : start;
      if (t < tPrev) break;
      const u = clamp((t - tPrev) / Math.max(0.02, tk - tPrev));
      const ck = this.iters[k]!, cn = this.iters[k + 1]!;
      const vx = this.ax(ck), vy0 = this.ay(ck), vy1 = this.ay(cn), hx1 = this.ax(cn);
      const uv = clamp(u * 2), uh = clamp(u * 2 - 1);
      g.strokeStyle = rgba('signal', 0.95); g.lineWidth = 2;
      g.beginPath(); g.moveTo(vx, vy0); g.lineTo(vx, lerp(vy0, vy1, uv)); if (uh > 0) g.lineTo(lerp(vx, hx1, uh), vy1); g.stroke();
      head = uh > 0 ? { x: lerp(vx, hx1, uh), y: vy1 } : { x: vx, y: lerp(vy0, vy1, uv) };
      if (u >= 1) { g.fillStyle = rgba('signal', 0.8); g.fillRect(hx1 - 2, vy1 - 2, 4, 4); }
    }
    g.restore();
    // iterate counter
    const kNow = this.stepT.filter((x) => x <= t).length;
    mono(c, `iteration ${String(kNow).padStart(2, '0')}   c = ${this.iters[Math.min(kNow, this.iters.length - 1)]!.toFixed(kNow > 12 ? 1 : 3)}`, A.x + A.s, A.y - 14, 14, rgba('signal', 0.9), 'right', 500);

    // ---------------------------------------------------------- right: C(t) = 1/(t* − t) on a log axis
    grid(c, B.x, B.y, B.x + B.w, B.y + B.h, B.h / 8, 0.04);
    c.fillStyle = rgba('bone', 0.35);
    c.fillRect(B.x, B.y + B.h, B.w, 1.5); c.fillRect(B.x - 1, B.y - 40, 1.5, B.h + 40);
    const decades = 8; // y spans 10^0 .. 10^8
    for (let d = 0; d <= decades; d += 2) {
      const y = B.y + B.h - (d / decades) * B.h;
      c.fillStyle = rgba('bone', 0.3); c.fillRect(B.x - 8, y, 8, 1);
      mono(c, `10${sup(d)}`, B.x - 14, y + 5, 13, rgba('bone', 0.5), 'right');
    }
    mono(c, 'capability C  (log)', B.x + 12, B.y - 18, 14, rgba('bone', 0.6));
    mono(c, 'time →', B.x + B.w, B.y + B.h + 26, 14, rgba('bone', 0.6), 'right');
    const tStarX = B.x + B.w * 0.78;
    c.strokeStyle = rgba('red', 0.6); c.lineWidth = 1.2; c.setLineDash([8, 7]);
    c.beginPath(); c.moveTo(tStarX, B.y - 2000); c.lineTo(tStarX, B.y + B.h); c.stroke(); c.setLineDash([]);
    mono(c, 't*', tStarX + 8, B.y + B.h + 26, 15, rgba('red', 0.9), 'left', 500);
    mono(c, 'dC/dt = C²   ⇒   C(t) = 1 / (t* − t)', B.x + 24, B.y + B.h - 24, 16, rgba('bone', 0.8));
    // curve progress: head time τ in [0, t*) reaches ~t* exactly on FOOM
    const pr = prog(t, start, tF + 0.02);
    const tauMax = 1 - Math.pow(10, -lerp(0.15, 8.6, Math.pow(pr, 1.6))); // log10 C at head
    const tStar = 1;
    const xOfTau = (tau: number) => B.x + (tau / tStar) * (tStarX - B.x);
    const yOfC = (C: number) => B.y + B.h - (Math.log10(C) / decades) * B.h;
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= 220; i++) {
      const u = i / 220;
      const lc = lerp(0, 8.6, u); // log10 C
      const tau = tStar - Math.pow(10, -lc);
      if (tau > tauMax) break;
      if (tau < 0) continue;
      pts.push({ x: xOfTau(tau), y: yOfC(1 / (tStar - tau)) });
    }
    if (pts.length > 1) {
      g.strokeStyle = rgba('signal', 1); g.lineWidth = 3; g.lineJoin = 'round';
      g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke();
      // after FOOM the curve keeps climbing past the frame (the asymptote is the road up)
      if (t > tF) {
        const last = pts[pts.length - 1]!;
        g.beginPath(); g.moveTo(last.x, last.y); g.lineTo(tStarX - 2, last.y - 3000 * prog(t, tF, end)); g.stroke();
      }
    }
    // exponential reference (what "fast" used to mean): a straight line on a log axis
    c.strokeStyle = rgba('amber', 0.55); c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(B.x, yOfC(1)); c.lineTo(B.x + B.w, yOfC(Math.pow(10, 2.4))); c.stroke();
    mono(c, 'exponential', B.x + B.w - 8, yOfC(Math.pow(10, 2.4)) - 10, 12, rgba('amber', 0.8), 'right');
    const headR = pts.length ? pts[pts.length - 1]! : { x: B.x, y: B.y + B.h };
    c.restore(); g.restore();

    // ---------------------------------------------------------- the I-beam: rides the cobweb, then the asymptote
    {
      let ix: number, iy: number, ih = 46;
      const toRight = prog(t, wg.start, tF, ease.inOutCubic);
      ix = lerp(head.x + 16, headR.x + 18, toRight);
      iy = lerp(head.y - 26, headR.y - 30, toRight) + whip;
      if (t > tF) {
        const up = prog(t, tF, end, ease.inCubic);
        ix = tStarX + 22; iy = lerp(B.y + 40, 120, prog(t, tF, tF + 0.2, ease.outExpo)) - up * 60;
        ih = lerp(46, 80, prog(t, tF, tF + 0.2, ease.outExpo));
        // speed streak below it
        const sl = 260 * prog(t, tF, tF + 0.25);
        const gr = g.createLinearGradient(0, iy, 0, iy + sl);
        gr.addColorStop(0, rgba('signal', 0.8)); gr.addColorStop(1, rgba('signal', 0));
        g.fillStyle = gr; g.fillRect(ix - 2, iy + ih / 2, 4, sl);
      }
      drawIBeam(g, ix, Math.max(-100, iy), ih, { color: 'signal', weight: 0.1 });
    }
    // v3 eggs + ghost
    mono(c, 'Good 1965 · the last invention that man need ever make · Vinge 1993', A.x, A.y + A.s + 74 + whip, 12, rgba('bone', 0.35));
    mono(c, 't* = 1 / (k·C₀) · blow-up in finite time · no fixed point', B.x + B.w, B.y - 18 + whip, 12, rgba('red', 0.5), 'right');
    for (let k = 0; k < 140; k++) { const x = B.x + (k / 140) * B.w; c.fillStyle = rgba('teal', 0.08); c.fillRect(x, B.y + B.h + 4 + whip, 1, 3 + 10 * hash(k, 3)); }

    // ---------------------------------------------------------- words
    c.textBaseline = 'alphabetic';
    // ’cause the (small sans) + future goes (Cormorant italic, big)
    const y0 = 266 + whip * 0.9; // keeps ’cause the clear of the HUD decode readout (y ≤ 95)
    c.save(); c.globalAlpha = 1 - 0.75 * prog(t, tF, tF + 0.12); g.save(); g.globalAlpha = c.globalAlpha;
    {
      c.font = font(F.archivo(100, 600), 54);
      c.fillStyle = rgba('bone', 0.9);
      let x = 150;
      for (const w of [wc, wt]) {
        if (t >= w.start - 0.01) {
          const s = w.w + ' ';
          c.save(); c.globalAlpha *= clamp((t - w.start + 0.02) / 0.05); c.fillText(s, x, y0 - 100); c.restore();
          x += c.measureText(s).width;
        } else break;
      }
      c.font = font(F.serif(600, true), 150);
      x = 150;
      for (const w of [wf, wg]) {
        const s = w.w + ' ';
        const ww = c.measureText(s).width;
        if (t >= w.start) {
          const sc = slam(t, w.start, 0.16, 0.25);
          c.save(); c.translate(x, y0); c.scale(sc, sc);
          c.fillStyle = w === wg ? rgba('signal', 1) : rgba('bone', 1);
          (w === wg ? g : c).font = c.font;
          if (w === wg) { g.save(); g.translate(x, y0); g.scale(sc, sc); g.fillStyle = rgba('signal', 1); g.textBaseline = 'alphabetic'; g.fillText(w.w, 0, 0); g.restore(); }
          else c.fillText(w.w, 0, 0);
          c.restore();
        }
        x += ww;
      }
    }
    c.restore(); g.restore();
    // FOOM: launches up the asymptote
    if (t >= tF) {
      const lay = this.layF;
      const k = prog(t, tF, tF + 0.18, ease.outExpo);
      const cx = W * 0.5;
      const baseY = lerp(H + 200, 640, k);
      g.save();
      // letters (and their ghost trails) rise from below but never enter the subtitle band
      g.beginPath(); g.rect(0, -4 * H, W, 4 * H + 930); g.clip();
      g.font = font(this.fF, 360);
      g.textBaseline = 'alphabetic';
      for (let i = 0; i < lay.glyphs.length; i++) {
        const gl = lay.glyphs[i]!;
        const di = prog(t, tF + i * 0.05, tF + i * 0.05 + 0.2, ease.outExpo);
        // v2: after landing they keep going: out through the top of the frame, growing toward the lens
        const out = ease.inCubic(prog(t, tF + 0.3 + i * 0.03, end + 0.06));
        const lift = (1 - di) * 520 - out * (1500 + i * 120);
        const gs = 1 + 1.3 * out;
        const x = cx + (gl.x - lay.width / 2) * gs;
        const y = baseY + lift;
        g.save(); g.translate(x, y); g.scale(gs, gs); g.translate(-x, -y);
        // fake motion blur: trailing ghosts below each letter
        for (let s = 4; s >= 1; s--) {
          g.fillStyle = rgba('signal', 0.08 * (1 - di * 0.6));
          g.fillText(gl.ch, x, y + s * 34 * (1.2 - di));
        }
        g.fillStyle = rgba(i === 0 ? 'ember' : 'signal', 1);
        g.fillText(gl.ch, x, y);
        g.restore();
      }
      g.restore();
      mono(c, '"FOOM"  →  " FO" 39496 · "OM" 2760   p=0.31', W * 0.5, 720 + (1 - k) * 300, 16, rgba('bone', 0.7), 'center');
    }
    // vertical speed lines during the whip
    if (whip > 50) {
      const a = clamp(whip / 600);
      for (let i = 0; i < 40; i++) {
        const x = hash(i, 5) * W, len = 200 + hash(i, 6) * 600;
        const y = ((hash(i, 7) * H * 2 + whip * (0.5 + hash(i, 8))) % (H + len)) - len;
        c.fillStyle = rgba(i % 3 ? 'teal' : 'signal', 0.25 * a);
        c.fillRect(x, y, 1.5, len);
      }
    }

    clearRT(renderer, out, LIN.ink);
    comp.draw(renderer, L.upload(), out);
    comp.draw(renderer, G.upload(), out, { mode: 'add', tint: [1.45, 1.45, 1.45] });
    // v2 camera: slow push from "goes" into FOOM, a hard punch on the kick under FOOM, then the frame
    // whips up after the letters (vertical streak) and hands the motion to the room across the cut.
    const hit = snapKick(tF + 0.05, 0.1);
    const push = build(t, wg.start, tF);
    const pk = punch(t, hit, { half: 0.1, pre: 0.4, lead: 0.07 });
    const vel = prog(t, tF + 0.08, end); // whip speed ramps (inExpo)
    const cam = camAdd(
      { zoom: 1 + 0.07 * push + 0.2 * pk, radial: Math.max(0, pk) * 0.06 + 0.012 * push, roll: -0.012 * push * (1 - prog(t, tF, tF + 0.1)) },
      { shake: hitShake(t, hit, 26, 0.07), ca: 5 * Math.max(0, pk) },
      { streak: [0, 160 * ease.inExpo(vel)], ca: 6 * ease.inExpo(vel) },
      whipPost(t, end, { dir: [0, 1], dur: 0.1, dist: 700 }),
    );
    const pw = this.words.find((w) => t >= w.start && t < (w === wF ? 1e9 : w.end + 0.6));
    const predict = t >= tF - 0.02 ? { x: 0, y: 0, size: 0, mode: 'off' as const } : pw && (pw === wf || pw === wg) ? { x: 800, y: y0 - 40, size: 150, side: 'right' as const } : undefined;
    return { bloom: 0.75, bloomThreshold: 0.9, ...cam, ca: 1 + 2.5 * prog(t, tF, end) + (cam.ca ?? 0), shake: cam.shake!, streak: cam.streak!, predict, subs: 0 };
  }
}

function sup(d: number) { return String(d).split('').map((ch) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+ch]).join(''); }

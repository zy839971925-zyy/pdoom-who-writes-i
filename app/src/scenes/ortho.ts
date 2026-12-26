// 34 · ORTHO (106.23 – 108.50) "Orthogonality thesis blues". The only blue section. Intelligence and final goals
// are orthogonal axes: any level of intelligence fits any goal. Two vectors at a right angle, q · k = 0 (cos θ = 0,
// neither projects onto the other). The plane fills with minds at every combination: a superhuman paperclip
// maximizer is a perfectly valid point. "Orthogonality" runs along the x axis, "thesis" climbs the y axis
// (set orthogonally to it), and "blues" lands early and hard at 108.0 in blue light; the axes ring like strings.
// v2 (breakdown, no bass): minds pop in on the 16th grid; the goal axis is mint (the only mint in the section);
// a held breath under "thesis" (slow push, roll creep, the light dims), then BLUES (108.00 → kick 108.03, impact #2)
// punches 0.2 with a 2° roll that settles; in the last beat the plane goes dark and the word shrinks into the
// title plate of stack's first block (960, 313) while the I rises to the head of the residual stream (960, 110)
// and the stream draws down the centre: the cut at 108.50 is a match.
// v3 (WP-6): in ← fuse: the embers hanging in the dark cool from amber to blue and fly to the first minds' points
// (0.32 s). No in-scene zh (user change 2026-12-22). Ghost ← clips: a Gem clip on the paperclip maximizer's point. Egg: Hume's
// guillotine on the goal axis. Flash on the cut (registry, 106.233).
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font, layout, type TextLayout } from '../engine/type';
import { clamp, ease, lerp, prog, smoothstep, hash, pulse } from '../engine/util';
import { Lyrics, type Word } from '../engine/lyrics';
import { drawIBeam } from '../kit/ibeam';
import { STEPS } from '../kit/decode';
import { drawChip } from '../kit/chips';
import { PERIOD, punch, hitShake, build } from '../kit/camera';
import { drawClip } from './clips-wire';

const O = { x: 400, y: 830 };
const XE = 1800, YE = 140;
const GOALS = ['human values', 'paperclips', 'stamps', 'digits of π', 'obey', 'reward', '?'];
const SMARTS = ['thermostat', 'GPT-2', 'you', 'superhuman'];
interface Mind { gx: number; gy: number; label?: string; hot?: boolean; t0: number }

export default class Ortho extends Scene {
  L = new Layer2D();
  w!: { orth: Word; thesis: Word; blues: Word };
  minds: Mind[] = [];
  bigO!: TextLayout;
  bigB!: TextLayout;
  override init() {
    const l = this.ctx.lyrics.get('Orthogonality');
    this.w = { orth: l.words[0]!, thesis: l.words[1]!, blues: l.words[2]! };
    const t0 = this.ctx.start + 0.05;
    for (let i = 0; i < 70; i++) {
      const s16 = PERIOD / 4, raw = t0 + 1.3 * hash(i, 3);
      this.minds.push({ gx: 0.06 + 0.9 * hash(i, 1), gy: 0.05 + 0.9 * hash(i, 2), t0: 106.25 + Math.ceil((raw - 106.25) / s16) * s16 });
    }
    this.minds.push({ gx: 0.93, gy: (1 + 0.5) / GOALS.length, label: 'paperclip maximizer', hot: true, t0: this.w.thesis.start - 0.1 });
    this.minds.push({ gx: 0.62, gy: (0 + 0.5) / GOALS.length, label: 'aligned?', t0: this.w.thesis.start + 0.05 });
    this.bigO = layout('Orthogonality', F.archivo(100, 800), 118, -1);
    this.bigB = layout('blues', F.serif(600, true), 430, 0);
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, S = this.ctx.start, E = this.ctx.end;
    const { orth, thesis, blues } = this.w;
    const L = this.L;
    const c = L.ctx;
    L.clear('#040812');
    // deep blue field, brighter toward the origin
    const g = c.createRadialGradient(O.x + 500, O.y - 300, 50, O.x + 500, O.y - 300, 1400);
    g.addColorStop(0, rgba('#10224E', 1));
    g.addColorStop(0.6, rgba('#071230', 1));
    g.addColorStop(1, rgba('#03060F', 1));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    const bl = smoothstep(blues.start - 0.02, blues.start + 0.03, t);
    const pluck = t >= blues.start ? Math.exp(-(t - blues.start) * 4.5) : 0;

    // camera: slow push; a snap on "thesis" and on "blues"
    const z = 1 + 0.03 * prog(t, S, E) + 0.035 * prog(t, thesis.start, thesis.start + 0.15, ease.outExpo) + 0.06 * build(t, thesis.start + 0.1, blues.start) + 0.05 * prog(t, blues.start, blues.start + 0.1, ease.outExpo);
    const morph = this.morph(t);
    c.save();
    c.globalAlpha = 1 - 0.85 * ease.inCubic(morph);
    c.translate(W / 2, H / 2); c.scale(z, z); c.translate(-W / 2, -H / 2);

    // graph paper (blue)
    const gridA = smoothstep(S - 0.2, S + 0.1, t);
    c.strokeStyle = rgba('blue', 0.07 * gridA);
    c.lineWidth = 1;
    c.beginPath();
    for (let x = O.x; x <= XE; x += 70) { c.moveTo(x, YE); c.lineTo(x, O.y); }
    for (let y = O.y; y >= YE; y -= 70) { c.moveTo(O.x, y); c.lineTo(XE, y); }
    c.stroke();

    // axes (shoot out from the origin on the downbeat), ringing like strings after "blues"
    const ax = prog(t, S - 0.22, S + 0.12, ease.outExpo), ay = prog(t, S - 0.16, S + 0.18, ease.outExpo);
    const ring = (u: number, k: number) => pluck * 14 * Math.sin(Math.PI * u) * Math.sin((t - blues.start) * 60 + k);
    c.strokeStyle = rgba('blue', 1);
    c.lineWidth = 3;
    c.shadowColor = rgba('blue', 0.9); c.shadowBlur = 14 + 30 * pluck;
    c.beginPath();
    for (let i = 0; i <= 40; i++) { const u = i / 40; const x = lerp(O.x, lerp(O.x, XE, ax), u); const y = O.y + ring(u, 0); if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); }
    c.stroke();
    c.beginPath();
    for (let i = 0; i <= 40; i++) { const u = i / 40; const y = lerp(O.y, lerp(O.y, YE, ay), u); const x = O.x + ring(u, 1.7); if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); }
    c.stroke();
    c.shadowBlur = 0;
    // arrow heads
    c.fillStyle = rgba('blue', 1);
    // the goal axis in mint (orthogonal to the blue one): redraw over the blue
    c.strokeStyle = rgba('#6FF3C9', 0.95); c.lineWidth = 3; c.shadowColor = rgba('#6FF3C9', 0.8); c.shadowBlur = 12 + 26 * pluck;
    c.beginPath();
    for (let i = 0; i <= 40; i++) { const u = i / 40; const y = lerp(O.y, lerp(O.y, YE, ay), u); const x = O.x + ring(u, 1.7); if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); }
    c.stroke(); c.shadowBlur = 0;
    const xh = lerp(O.x, XE, ax), yh = lerp(O.y, YE, ay);
    c.beginPath(); c.moveTo(xh + 18, O.y); c.lineTo(xh - 4, O.y - 9); c.lineTo(xh - 4, O.y + 9); c.fill();
    c.fillStyle = rgba('#6FF3C9', 1);
    c.beginPath(); c.moveTo(O.x, yh - 18); c.lineTo(O.x - 9, yh + 4); c.lineTo(O.x + 9, yh + 4); c.fill();
    // right-angle mark
    c.strokeStyle = rgba('bone', 0.8 * ay);
    c.lineWidth = 1.5;
    c.strokeRect(O.x, O.y - 34, 34, 34);
    // axis labels + ticks (mono)
    c.font = font(F.mono(500), 17);
    c.fillStyle = rgba('#A9C0FF', ax);
    c.fillText('intelligence →', XE - 140, O.y + 44);
    c.save(); c.translate(O.x - 30, YE + 150); c.rotate(-Math.PI / 2); c.fillStyle = rgba('#8FF5D2', ay); c.fillText('final goal →', 0, 0);
    c.font = font(F.mono(400), 11); c.fillStyle = rgba('#7E96D6', 0.7 * ay); c.fillText('Hume 1739 · is ⇏ ought', 150, 0); c.font = font(F.mono(500), 17); c.restore();
    c.font = font(F.mono(400), 16);
    SMARTS.forEach((s, i) => {
      const x = O.x + (i + 0.5) / SMARTS.length * (XE - O.x - 60);
      const a = prog(t, S - 0.05 + i * 0.04, S + 0.12 + i * 0.04);
      c.fillStyle = rgba('#7E96D6', a);
      c.fillRect(x, O.y - 4, 1.5, 8);
      c.textAlign = 'center';
      c.fillText(s, x, O.y + 26);
    });
    c.textAlign = 'right';
    GOALS.forEach((s, i) => {
      const y = O.y - (i + 0.5) / GOALS.length * (O.y - YE - 40);
      const a = prog(t, S - 0.02 + i * 0.03, S + 0.15 + i * 0.03);
      c.fillStyle = rgba(s === 'paperclips' ? 'bone' : '#7E96D6', a);
      c.fillText(s, O.x - 54, y + 5);
      c.fillRect(O.x - 4, y, 8, 1.5);
    });
    c.textAlign = 'left';

    // the two vectors, q (intelligence) and k (goal), at right angles: q·k = 0
    const vq = prog(t, S + 0.02, S + 0.22, ease.outCubic), vk = prog(t, S + 0.1, S + 0.3, ease.outCubic);
    const arrow = (x1: number, y1: number, col: string, a: number) => {
      c.strokeStyle = rgba(col, a); c.fillStyle = rgba(col, a); c.lineWidth = 5;
      c.beginPath(); c.moveTo(O.x, O.y); c.lineTo(x1, y1); c.stroke();
      const ang = Math.atan2(y1 - O.y, x1 - O.x);
      c.beginPath(); c.moveTo(x1 + Math.cos(ang) * 16, y1 + Math.sin(ang) * 16);
      c.lineTo(x1 + Math.cos(ang + 2.4) * 14, y1 + Math.sin(ang + 2.4) * 14);
      c.lineTo(x1 + Math.cos(ang - 2.4) * 14, y1 + Math.sin(ang - 2.4) * 14); c.fill();
    };
    if (vq > 0) arrow(O.x + 330 * vq, O.y, 'bone', 1);
    if (vk > 0) arrow(O.x, O.y - 330 * vk, 'bone', 1);
    c.font = font(F.serif(600, true), 40);
    c.fillStyle = rgba('bone', vq); c.fillText('q', O.x + 300, O.y - 22);
    c.fillStyle = rgba('bone', vk); c.fillText('k', O.x + 20, O.y - 300);

    // minds: every combination is possible
    for (const m of this.minds) {
      const k = prog(t, m.t0, m.t0 + 0.15, ease.outBack);
      if (k <= 0) continue;
      const x = O.x + m.gx * (XE - O.x - 60), y = O.y - m.gy * (O.y - YE - 40);
      const r = (m.hot ? 11 : 5) * k;
      c.fillStyle = m.hot ? rgba('bone', 1) : rgba('#86A6FF', 0.75);
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      if (m.label) {
        c.strokeStyle = rgba('bone', 0.6 * k); c.lineWidth = 1;
        c.beginPath(); c.arc(x, y, 18, 0, Math.PI * 2); c.stroke();
        c.font = font(F.mono(500), 16);
        c.fillStyle = rgba('bone', k);
        c.textAlign = 'right';
        c.fillText(m.label, x - 28, y - 14);
        c.textAlign = 'left';
        if (m.hot) drawClip(c, x + 2, y + 30, 46 * k, -0.35, { lw: 2, tint: 'steel', light: 0.7, alpha: 0.85 * k });
      }
    }
    // the I: a point on the plane too — very capable, goal unknown
    const iA = prog(t, S + 0.15, S + 0.3);
    if (iA > 0) {
      const x = O.x + 0.8 * (XE - O.x - 60), y = O.y - (6.5 / GOALS.length) * (O.y - YE - 40);
      if (morph <= 0) drawIBeam(c, x, y, 70, { color: 'bone', glow: 24, glowColor: 'blue', alpha: iA });
      c.font = font(F.mono(500), 15);
      c.fillStyle = rgba('#A9C0FF', iA);
      c.font = font(F.mono(500), 18);
      c.fillText('I · goal: ?', x + 30, y + 6);
    }
    // citation
    c.font = font(F.mono(400), 14); c.fillStyle = rgba('#7E96D6', 0.8 * prog(t, orth.start + 0.3, orth.start + 0.5)); c.textAlign = 'right';
    c.fillText('Bostrom 2012, “The Superintelligent Will”: any level of intelligence × more or less any final goal', XE, YE - 30);
    c.textAlign = 'left';
    c.restore();
    c.globalAlpha = 1;

    // ---- v3 in ← fuse: embers → minds (amber cooling to blue)
    if (t < S + 0.34) {
      const k = ease.inOutCubic(prog(t, S, S + 0.32));
      for (let i = 0; i < 44; i++) {
        const m = this.minds[i]!;
        const a0 = -Math.PI / 2 + (hash(i, 31) - 0.5) * Math.PI * 1.9, r0 = 120 + 520 * Math.pow(hash(i, 32), 1.5);
        const ex = 1180 + Math.cos(a0) * r0, ey = 780 + Math.sin(a0) * r0 * 0.7 + 60;
        const mx = O.x + m.gx * (XE - O.x - 60), my = O.y - m.gy * (O.y - YE - 40);
        const x = lerp(ex, mx, k), y = lerp(ey, my, k);
        const cr = Math.round(lerp(255, 134, k)), cg = Math.round(lerp(181, 166, k)), cb = Math.round(lerp(71, 255, k));
        c.fillStyle = `rgba(${cr},${cg},${cb},${0.85 * (1 - 0.6 * smoothstep(0.85, 1, k))})`;
        c.beginPath(); c.arc(x, y, lerp(2.6, 4.5, k), 0, Math.PI * 2); c.fill();
      }
    }
    // ---- dim the plate under "blues"
    if (bl > 0) {
      c.fillStyle = rgba('#02040A', 0.55 * bl);
      c.fillRect(0, 0, W, H);
    }

    // ---- "Orthogonality" along the x axis (karaoke by syllable progress), its tokens below
    const oIn = prog(t, orth.start - 0.02, orth.start + 0.12, ease.outExpo);
    if (oIn > 0) {
      const b = this.bigO, x0 = O.x + 60, y0 = O.y - 52;
      const sung = Lyrics.wordProgress(orth, t) * b.glyphs.length;
      c.save();
      c.globalAlpha = (1 - 0.4 * bl) * (1 - morph);
      c.font = font(b.family, b.size);
      b.glyphs.forEach((gl, i) => {
        const k = clamp(sung - i + 0.6);
        c.fillStyle = k > 0 ? (bl > 0.5 ? rgba('#4F6FC8', 1) : rgba('bone', 1)) : rgba('#2A3A66', 1);
        c.fillText(gl.ch, x0 + gl.x, y0 + (1 - oIn) * 30 - 10 * pulse(t, orth.start + (i / b.glyphs.length) * (orth.end - orth.start), 0.06));
      });
      const st = STEPS.find((s) => s.w === 'Orthogonality')!;
      let x = x0 + 4;
      c.globalAlpha = prog(t, orth.start + 0.15, orth.start + 0.3) * (1 - bl) * (1 - morph);
      for (const [s, id] of st.toks) x += drawChip(c, x, O.y + 70, s, id, { size: 18, tint: '#5E8CFF' }) + 6;
      c.font = font(F.mono(400), 15);
      c.fillStyle = rgba('violet', 1);
      c.fillText('Instrumental 0.19 · Convergence 0.11', x + 14, O.y + 76);
      c.restore();
    }
    // "thesis" climbing the y axis: set at a right angle to "Orthogonality"
    const tIn = prog(t, thesis.start - 0.02, thesis.start + 0.12, ease.outExpo);
    if (tIn > 0) {
      c.save();
      c.globalAlpha = (1 - 0.4 * bl) * (1 - morph);
      c.translate(O.x + 96, O.y - 168);
      c.rotate(-Math.PI / 2);
      c.font = font(F.archivo(100, 800), 118);
      c.fillStyle = bl > 0.5 ? rgba('#4F6FC8', 1) : rgba('bone', 1);
      c.fillText('thesis', (1 - tIn) * -60, 0);
      c.restore();
      c.save();
      c.globalAlpha = tIn * (1 - bl);
      c.fillStyle = rgba('#040A1C', 0.85);
      c.beginPath(); c.roundRect(O.x + 360, O.y - 420, 330, 92, 8); c.fill();
      c.font = font(F.mono(600), 30);
      c.fillStyle = rgba('bone', 1);
      c.fillText('q · k = 0', O.x + 380, O.y - 378);
      c.font = font(F.mono(500), 17);
      c.fillStyle = rgba('#A9C0FF', 1);
      c.fillText('cos θ = 0 · no projection', O.x + 380, O.y - 346);
      c.restore();
    }
    // "blues": huge italic serif made of blue light, lands on 108.0
    if (t >= blues.start - 0.02) {
      const b = this.bigB;
      const k = prog(t, blues.start - 0.02, blues.start + 0.07, ease.outExpo);
      const mk = ease.inOutCubic(morph);
      const sc = lerp(lerp(1.45, 1, k) * (1 + 0.015 * Math.sin((t - blues.start) * 40) * pluck), 124 / 430, mk);
      c.save();
      c.translate(lerp(W / 2 + 80, 960, mk), lerp(650, 313, mk));
      c.rotate(-0.04 * (1 - mk));
      c.scale(sc, sc);
      c.font = font(b.family, b.size);
      c.textBaseline = 'alphabetic';
      c.shadowColor = rgba('blue', 1);
      c.shadowBlur = 60;
      c.fillStyle = rgba('#7FA6FF', k);
      c.fillText('blues', -b.width / 2, 0);
      c.shadowBlur = 18;
      c.fillStyle = rgba('#E6EEFF', k);
      c.fillText('blues', -b.width / 2, 0);
      c.restore();
      c.globalAlpha = 1 - morph;
      c.font = font(F.mono(500), 16);
      c.fillStyle = rgba('#A9C0FF', k);
      c.fillText('· blues  51764  p=0.78', W / 2 + 80 + b.width / 2 - 120, 720);
      c.fillStyle = rgba('violet', k * 0.8);
      c.fillText('news 0.11 · rules 0.07', W / 2 + 80 + b.width / 2 - 120, 746);
    }

    c.globalAlpha = 1;
    // ---- the hand-off: the residual stream draws down the centre, the I rises to its head (stack's first frame)
    if (morph > 0) {
      const mk = ease.inOutCubic(morph);
      const ly = lerp(0, H, ease.outCubic(clamp(morph * 1.3)));
      c.strokeStyle = rgba('#B48CFF', 0.85 * mk); c.lineWidth = 3; c.shadowColor = rgba('#B48CFF', 0.9); c.shadowBlur = 16;
      c.beginPath(); c.moveTo(960, 0); c.lineTo(960, ly); c.stroke(); c.shadowBlur = 0;
      const x0 = O.x + 0.8 * (XE - O.x - 60), y0 = O.y - (6.5 / GOALS.length) * (O.y - YE - 40);
      const ix = lerp(x0, 960, mk), iy = lerp(y0, 110, mk);
      c.fillStyle = rgba('#040812', 0.9 * mk); c.beginPath(); c.arc(ix, iy, 42, 0, Math.PI * 2); c.fill();
      drawIBeam(c, ix, iy, lerp(70, 66, mk), { color: 'bone', glow: 24, glowColor: 'blue' });
    }

    comp.draw(renderer, L.upload(), out);
    const pk = punch(t, 108.03, { pre: 0.3, half: 0.12 });
    const pT = punch(t, 107.58, { pre: 0.1, half: 0.09 });
    const breath = build(t, thesis.start + 0.1, blues.start);
    const sh = hitShake(t, 108.03, 30, 0.07);
    const roll = -0.0087 * breath * (t < 108.03 ? 1 : 0) + (t >= 108.03 ? 0.035 * Math.pow(0.5, (t - 108.03) / 0.16) * (1 - morph) : 0);
    const predict = t >= orth.start && t < thesis.start - 0.02 ? { x: O.x + 60, y: O.y - 52, size: 118, side: 'above' as const }
      : t >= thesis.start && t < blues.start - 0.03 ? { x: O.x + 380, y: O.y - 440, size: 60, side: 'above' as const } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return {
      bloom: 0.65 + 0.2 * bl, bloomThreshold: 0.78, halation: 0.08 + 0.06 * bl, ca: 0.6 + 4 * Math.max(0, pk) + 1.5 * Math.max(0, pT), grain: 0.045, vignette: 0.42 + 0.1 * breath,
      exposure: (1 - 0.1 * breath * (t < 108.03 ? 1 : 0)) * (1 + 0.3 * Math.max(0, pk)), zoom: 1 + 0.2 * Math.max(0, pk) + 0.05 * Math.max(0, pT),
      radial: 0.04 * Math.max(0, pk), shake: sh, roll, beatFx: 0, grade: 0, predict, subs: 0,
    };
  }

  /** 0 → 1 over the last stretch: the plane goes dark and "blues" becomes stack's first title plate */
  morph(t: number) { return prog(t, this.ctx.end - 0.26, this.ctx.end - 0.02, ease.linear); }
}

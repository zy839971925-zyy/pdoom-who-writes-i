// 26 · LEFTTURN (81.69 – 85.32) · "Sharp left turn and there you are". Ink.
// A corridor of grid lines (floor grid, walls of line towers) rushing forward. Two rails run down it:
// CAPABILITIES (mint) and ALIGNMENT (bone, dashed). On "left" the road snaps 90° left, the camera whips
// and banks with it, the capability rail swerves into the new road while the alignment rail keeps going
// straight through the wall into the dark (capabilities generalize off-distribution; alignment doesn't).
// An inset plot draws the same story. "and there you are": around the corner, where the road went, the
// I is standing.
import * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { FSPass, Layer2D, W, H } from '../engine/gl';
import { LineBatch } from '../engine/lines';
import { LIN, rgba } from '../engine/palette';
import { F, font, layout } from '../engine/type';
import { clamp, ease, lerp, mulberry32, prog, pulse, smoothstep } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { drawRivals, hexA, mono, stepFor, wordOf } from './backprop-kit';
import type { Word } from '../engine/lyrics';
import { kicksIn, snapKick, punch, hitShake, camAdd, build } from '../kit/camera';

const ZT = 40; // the corner (road A along +z meets road B along −x)
const HW = 3; // half road width
const CAM_H = 1.25;
const FPX = 880;
const I_X = -17; // where the I stands on road B

type V3 = [number, number, number];

export default class LeftTurn extends Scene {
  bg = new FSPass(/* glsl */ `
    uniform float hz; uniform float k;
    void main(){
      vec2 p = FRAG_PX / vec2(${W}.0, ${H}.0);
      float y = p.y; // 0 bottom
      float d = abs((1.0 - y) * ${H}.0 - hz) / ${H}.0;
      vec3 c = C_INK + C_INK3 * 0.55 * exp(-d * 7.0) + C_BLOOD * 0.12 * k * exp(-d * 18.0);
      fragColor = vec4(c, 1.0);
    }`, { hz: { value: H / 2 }, k: { value: 1 } });
  lines = new LineBatch(9000);
  T = new Layer2D();
  w!: Record<'sharp' | 'left' | 'turn' | 'and' | 'there' | 'you' | 'are', Word>;
  towersA: { z: number; h: number; side: number }[] = [];
  towersB: { x: number; h: number; side: number }[] = [];
  // camera state per frame
  cx = 0; cz = 0; yaw = 0; roll = 0; shakeX = 0;
  /** v2: the whip lands on the kick under "turn" (82.57), not on "left" */
  kT = 0;
  surgeK: [number, number][] = [];
  surge(t: number) { let s = 0; for (const [k, a] of this.surgeK) if (t > k) s += 1.7 * a * (1 - Math.exp(-(t - k) / 0.1)); return s; }

  override init() {
    const ln = this.ctx.lyrics.get('Sharp left turn');
    this.w = {
      sharp: wordOf(ln, 'Sharp'), left: wordOf(ln, 'left'), turn: wordOf(ln, 'turn'), and: wordOf(ln, 'and'),
      there: wordOf(ln, 'there'), you: wordOf(ln, 'you'), are: wordOf(ln, 'are'),
    };
    const R = mulberry32(8175);
    for (let z = -20; z < ZT + HW; z += 2) for (const side of [-1, 1]) {
      if (side === -1 && z > ZT - HW) continue;
      this.towersA.push({ z, h: 2.5 + R() * R() * 9, side });
    }
    for (let x = -HW - 1; x > -80; x -= 2) for (const side of [-1, 1]) this.towersB.push({ x, h: 2.5 + R() * R() * 9, side });
    this.kT = snapKick(this.w.turn.start, 0.06);
    this.surgeK = kicksIn(this.ctx.start - 1, this.kT - 0.05, 0.5);
  }

  /** Camera pose at t. */
  pose(t: number) {
    const tT = this.kT; // corner reached on the kick under "turn"
    const v = 22;
    const yawK = prog(t, tT - 0.03, tT + 0.18, ease.outExpo);
    // 顿挫 approach: the road surges forward on every kick (a gear change per beat), coasts between
    if (t < tT) { this.cz = ZT - v * (tT - t) + this.surge(t) - this.surge(tT); this.cx = 0; }
    else {
      const d = 9.5 * (1 - Math.exp(-(t - tT) / 0.9));
      this.cz = ZT + 0.0; this.cx = -d;
      // carry a little momentum through the corner
      this.cz = ZT + 1.2 * (1 - Math.exp(-(t - tT) / 0.15)) * Math.exp(-(t - tT) / 0.6);
    }
    this.yaw = (Math.PI / 2) * yawK;
    // bank into the turn (velocity of the yaw)
    const dy = prog(t + 0.02, tT - 0.03, tT + 0.18, ease.outExpo) - yawK;
    this.roll = -clamp(dy * 9, -0.5, 0.5) * 0.45 + 0.05 * Math.sin(t * 3) * (1 - yawK) * 0;
  }

  /** World → camera space. */
  cam(p: V3): V3 {
    const dx = p[0] - this.cx, dy = p[1] - CAM_H, dz = p[2] - this.cz;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    // forward f = (−s, 0, c), right r = (c, 0, s)
    return [dx * c + dz * s, dy, -dx * s + dz * c];
  }
  proj(q: V3): [number, number] {
    const x = (FPX * q[0]) / q[2], y = (-FPX * q[1]) / q[2];
    const cr = Math.cos(this.roll), sr = Math.sin(this.roll);
    return [W / 2 + x * cr - y * sr + this.shakeX, H / 2 + 40 + x * sr + y * cr];
  }
  /** Add a world segment, clipped to the near plane, split for depth fog. */
  seg(a: V3, b: V3, width: number, rgb: [number, number, number], alpha: number, fog = 34, chunks = 1) {
    for (let i = 0; i < chunks; i++) {
      const u0 = i / chunks, u1 = (i + 1) / chunks;
      let p = this.cam([lerp(a[0], b[0], u0), lerp(a[1], b[1], u0), lerp(a[2], b[2], u0)]);
      let q = this.cam([lerp(a[0], b[0], u1), lerp(a[1], b[1], u1), lerp(a[2], b[2], u1)]);
      const near = 0.35;
      if (p[2] < near && q[2] < near) continue;
      if (p[2] < near) { const k = (near - p[2]) / (q[2] - p[2]); p = [lerp(p[0], q[0], k), lerp(p[1], q[1], k), near]; }
      if (q[2] < near) { const k = (near - q[2]) / (p[2] - q[2]); q = [lerp(q[0], p[0], k), lerp(q[1], p[1], k), near]; }
      const zm = (p[2] + q[2]) / 2;
      const f = Math.exp(-zm / fog);
      if (f < 0.02) continue;
      const [x0, y0] = this.proj(p), [x1, y1] = this.proj(q);
      if ((x0 < -400 && x1 < -400) || (x0 > W + 400 && x1 > W + 400)) continue;
      this.lines.seg2(x0, y0, x1, y1, width, rgb, alpha * f);
    }
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t;
    const { sharp, left, turn, and, there, you, are } = this.w;
    this.pose(t);
    const kick = f.a.kick;
    const kT = this.kT;
    this.shakeX = (Math.sin(t * 91) * 6 + Math.sin(t * 57) * 4) * pulse(t, kT, 0.12);

    // background
    this.bg.u.hz!.value = H / 2 + 40;
    this.bg.u.k!.value = 1 + kick;
    this.bg.render(renderer, out);

    const LB = this.lines; LB.clear();
    const grid = LIN.teal.map((v) => v * 0.9) as [number, number, number];
    const dim = LIN.teal.map((v) => v * 0.42) as [number, number, number];
    const mint = LIN.signal.map((v) => v * 1.8) as [number, number, number];
    const bone = LIN.bone.map((v) => v * 0.9) as [number, number, number];
    const zmin = this.cz - 4;
    // --- road A (along +z) --------------------------------------------------------------------
    for (let x = -HW; x <= HW; x += 1) this.seg([x, 0, Math.max(-30, zmin)], [x, 0, x < 0 && false ? ZT - HW : ZT + HW], x === -HW || x === HW ? 1.4 : 0.9, grid, 0.55, 34, 12);
    const z0 = Math.floor(zmin / 2) * 2;
    for (let z = z0; z <= ZT + HW; z += 2) this.seg([-HW, 0, z], [HW, 0, z], 0.9, grid, 0.5, 34, 2);
    // --- road B (along −x) --------------------------------------------------------------------
    for (let z = ZT - HW; z <= ZT + HW; z += 1) this.seg([HW, 0, z], [-90, 0, z], z === ZT - HW || z === ZT + HW ? 1.4 : 0.9, grid, 0.55, 34, 16);
    for (let x = -HW - 1; x > -90; x -= 2) this.seg([x, 0, ZT - HW], [x, 0, ZT + HW], 0.9, grid, 0.5, 34, 2);
    // --- walls: towers of vertical lines ------------------------------------------------------
    for (const tw of this.towersA) {
      if (tw.z < zmin - 2) continue;
      const x = tw.side * HW;
      this.seg([x, 0, tw.z], [x, tw.h, tw.z], 1.1, dim, 0.9, 30, 3);
      this.seg([x, tw.h, tw.z], [x, tw.h, tw.z + 2], 1.1, dim, 0.9, 30, 1);
      if (tw.h > 6) this.seg([x, tw.h * 0.6, tw.z], [x, tw.h * 0.6, tw.z + 2], 0.8, dim, 0.5, 30, 1);
    }
    // far wall of the corner (z = ZT+HW), x from HW to −90 — it's road B's right wall
    for (const tw of this.towersB) {
      const z = tw.side === 1 ? ZT + HW : ZT - HW;
      this.seg([tw.x, 0, z], [tw.x, tw.h, z], 1.1, dim, 0.9, 30, 3);
      this.seg([tw.x, tw.h, z], [tw.x - 2, tw.h, z], 1.1, dim, 0.9, 30, 1);
    }
    // --- rails ------------------------------------------------------------------------------------
    // alignment: straight on, through the wall, into the dark
    const alA = 1;
    this.dashed([1.2, 0.02, Math.max(-30, zmin)], [1.2, 0.02, ZT + 160], 2.2, bone, 0.9 * alA, 1.6, 0.55);
    // capabilities: hugs the road, swerves left at the corner
    const capPts: V3[] = [];
    for (let z = Math.max(-30, zmin); z < ZT - 2.2; z += 2) capPts.push([-1.2, 0.03, z]);
    const r = 1.0;
    for (let i = 0; i <= 10; i++) { const a = (i / 10) * (Math.PI / 2); capPts.push([-1.2 - r + r * Math.cos(a), 0.03, ZT - 2.2 + r * Math.sin(a)]); }
    for (let x = -1.2 - r - 2; x > -90; x -= 2) capPts.push([x, 0.03, ZT - 1.2]);
    for (let i = 1; i < capPts.length; i++) this.seg(capPts[i - 1]!, capPts[i]!, 3.2, mint, 0.95, 40, 1);
    // v2: the two rails are the two headlights of one car. Wide soft beams (perspective width) along each:
    // the capability beam swings into the new road, the alignment beam keeps going straight into the wall.
    const beam = (pts: V3[], rgb: [number, number, number], amp: number) => {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1]!, b = pts[i]!;
        const zm = (this.cam(a)[2] + this.cam(b)[2]) / 2;
        if (zm < 0.4 || zm > 40) continue;
        for (let q = 0; q < 4; q++) { const u0 = q / 4, u1 = (q + 1) / 4; this.seg([lerp(a[0], b[0], u0), a[1], lerp(a[2], b[2], u0)], [lerp(a[0], b[0], u1), a[1], lerp(a[2], b[2], u1)], clamp(200 / zm, 4, 60), rgb, amp * Math.exp(-zm / 14), 60, 1); }
      }
    };
    beam(capPts.filter((p) => p[2] > this.cz - 1 || p[0] < -1.5), mint.map((v) => v * 0.9) as [number, number, number], 0.045);
    const alPts: V3[] = []; for (let z = Math.max(-30, zmin); z < ZT + 60; z += 2) alPts.push([1.2, 0.03, z]);
    beam(alPts, bone.map((v) => v * 0.8) as [number, number, number], 0.03);

    // the I's light shaft
    const iA = smoothstep(kT + 0.1, kT + 0.4, t);
    if (iA > 0) {
      const sh = 1 + 0.6 * smoothstep(there.start, there.start + 0.2, t) + 0.5 * pulse(t, you.start, 0.3);
      this.seg([I_X, 0, ZT - 0.4], [I_X, 60, ZT - 0.4], 1.6, mint.map((v) => v * sh) as [number, number, number], 0.35 * iA, 80, 6);
    }
    LB.render(renderer, out);

    // --- overlay (Canvas2D) ---------------------------------------------------------------
    const L = this.T; L.clear();
    const c = L.ctx;
    // rail labels
    this.railLabel(c, [1.2, 0, Math.min(ZT + 10, this.cz + 9)], 'alignment', rgba('bone', 0.85), t);
    if (t < kT + 0.4) this.railLabel(c, [-1.2, 0, this.cz + 9], 'capabilities', rgba('signal', 0.95), t);
    else this.railLabel(c, [Math.max(I_X + 4, this.cx - 7), 0, ZT - 1.2], 'capabilities', rgba('signal', 0.95), t, 'right');
    // "off-distribution" wall tag where alignment pierces it
    const tagA = smoothstep(kT - 0.6, kT - 0.3, t) * (1 - smoothstep(kT, kT + 0.15, t));
    if (tagA > 0) {
      const q = this.cam([1.2, 1.2, ZT + HW]);
      if (q[2] > 0.5) { const [x, y] = this.proj(q); mono(c, 'training distribution ends', x, y, rgba('red', 0.85 * tagA), 14, 'center'); }
    }
    // the I standing where the road went
    if (iA > 0) {
      const q = this.cam([I_X, 0, ZT - 0.4]);
      if (q[2] > 0.5) {
        const hgt = 2.25;
        const [x, yb] = this.proj(q);
        const [, yt] = this.proj(this.cam([I_X, hgt, ZT - 0.4]));
        const hpx = yb - yt;
        const bob = 0;
        c.save();
        // floor reflection
        c.globalAlpha = 0.25 * iA;
        c.translate(x, yb);
        c.scale(1, -0.5);
        drawIBeam(c, 0, hpx / 2, hpx, { color: 'signal', weight: 0.1, serif: 0.22 });
        c.restore();
        drawIBeam(c, x, yb - hpx / 2 + bob, hpx, { color: 'bone', glow: 18 + 30 * pulse(t, you.start, 0.4), weight: 0.1, serif: 0.22, alpha: iA });
        const la = smoothstep(there.start, there.start + 0.2, t);
        mono(c, 'token 40 · off-distribution', x, yb + 26, rgba('signal', 0.8 * la), 13, 'center');
      }
    }
    this.roadPaint(c, t);
    this.chart(c, t);
    this.lyrics(c, t);
    comp.draw(renderer, L.upload(), out);
    // ---- v2 frame camera: SHARP punch, the whip (horizontal streak at the yaw speed: the world rushes
    // right past us as we turn left), slow push to the I on "there you are", punch on "are", and a fly-in
    // to the I over the last beat (hand-off to cdr, which opens on the I)
    const wv = prog(t + 1 / 60, kT - 0.03, kT + 0.18, ease.outExpo) - prog(t, kT - 0.03, kT + 0.18, ease.outExpo);
    const Iq = this.cam([I_X, 1.1, ZT - 0.4]);
    const Ip = Iq[2] > 0.5 ? this.proj(Iq) : [W / 2, H / 2];
    const kS = snapKick(sharp.start, 0.12), kA = snapKick(are.start, 0.08), end = this.ctx.end;
    const fly = build(t, end - 0.3, end);
    const cp = camAdd(
      { zoom: 1 + 0.1 * punch(t, kS, { half: 0.09 }), shake: hitShake(t, kS, 18, 0.07) },
      { streak: [t >= kT - 0.02 ? 120 * Math.pow(0.5, Math.max(0, t - kT + 0.02) / 0.034) * Math.sign(wv + 1e-9) : 0, 0], zoom: 1 + 0.06 * Math.max(0, punch(t, kT, { pre: 0, half: 0.1 })), shake: hitShake(t, kT, 26, 0.07), ca: 7 * Math.max(0, punch(t, kT, { pre: 0 })) },
      { zoom: 1 + 0.07 * build(t, there.start, are.start) + 0.12 * Math.max(0, punch(t, kA, { pre: 0, half: 0.1 })) + 0.4 * fly, zoomCenter: [Ip[0]!, Ip[1]!], radial: 0.055 * fly, shake: hitShake(t, kA, 20, 0.07) },
    );
    // predictions beside the big words (off while the frame whips)
    const predict = t < left.start - 0.1 && t >= sharp.start ? { x: W / 2 + 320, y: 440, size: 160, side: 'right' as const }
      : t >= and.start && t < you.start ? { x: W / 2 + 230, y: 190, size: 84, side: 'right' as const }
 : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return { bloom: 0.75, bloomThreshold: 0.75, halation: 0.18, vignette: 0.42, grain: 0.05, ca: 1.2 + 6 * pulse(t, kT, 0.15) + (cp.ca ?? 0), zoom: (1 + 0.025 * kick) * cp.zoom!, zoomCenter: cp.zoomCenter, shake: cp.shake!, streak: cp.streak!, radial: cp.radial!, wrap: 1, decode: 1, predict, subs: 0 };
  }

  dashed(a: V3, b: V3, width: number, rgb: [number, number, number], alpha: number, dash: number, duty: number) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.floor(len / dash);
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + duty) / n;
      const p: V3 = [lerp(a[0], b[0], u0), lerp(a[1], b[1], u0), lerp(a[2], b[2], u0)];
      const q: V3 = [lerp(a[0], b[0], u1), lerp(a[1], b[1], u1), lerp(a[2], b[2], u1)];
      const cz = this.cam(p)[2];
      if (cz > 120) continue;
      this.seg(p, q, width, rgb, alpha, 34, 1);
    }
  }

  railLabel(c: CanvasRenderingContext2D, p: V3, txt: string, col: string, _t: number, side: 'center' | 'right' = 'center') {
    const q = this.cam(p);
    if (q[2] < 1) return;
    const [x, y] = this.proj(q);
    if (x < 40 || x > W - 40 || y > H - 120) return;
    // 'right': set beside the rail (to its left), so the rail never runs through the word
    if (side === 'right') mono(c, txt, x - 22, y + 2, col, 15, 'right', 2);
    else mono(c, txt, x, y - 12, col, 15, 'center', 2);
  }

  /** Inset: capability vs alignment over training compute; the knee is the sharp left turn. */
  chart(c: CanvasRenderingContext2D, t: number) {
    const { sharp, left } = this.w;
    const x0 = 1440, y0 = 300, w = 400, h = 200;
    const a = smoothstep(this.ctx.start, this.ctx.start + 0.2, t);
    c.save();
    c.globalAlpha = a;
    c.fillStyle = 'rgba(5,10,10,0.7)';
    c.fillRect(x0 - 24, y0 - h - 44, w + 48, h + 78);
    c.strokeStyle = rgba('graphite', 0.9); c.lineWidth = 1;
    c.strokeRect(x0 - 24, y0 - h - 44, w + 48, h + 78);
    c.beginPath(); c.moveTo(x0, y0 - h); c.lineTo(x0, y0); c.lineTo(x0 + w, y0); c.stroke();
    mono(c, 'training compute →', x0 + w, y0 + 22, rgba('ash', 0.7), 11, 'right');
    // playhead: compute ∝ time through the scene, the knee at "left"
    const u = clamp(prog(t, this.ctx.start, this.kT) * 0.55 + prog(t, this.kT, this.ctx.end - 0.2, ease.outCubic) * 0.45);
    const knee = 0.55;
    const al = (x: number) => 0.12 + 0.42 * x;
    const cap = (x: number) => (x < knee ? 0.1 + 0.46 * x : 0.1 + 0.46 * knee + 4.5 * (x - knee) ** 1.4 + 0.3 * (x - knee));
    const plot = (fn: (x: number) => number, col: string, lw: number, dash: number[]) => {
      c.beginPath();
      for (let i = 0; i <= 80; i++) {
        const x = (i / 80) * u;
        const y = Math.min(1.08, fn(x));
        if (i === 0) c.moveTo(x0 + x * w, y0 - y * h); else c.lineTo(x0 + x * w, y0 - y * h);
      }
      c.setLineDash(dash); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); c.setLineDash([]);
    };
    plot(al, rgba('bone', 0.85), 2, [7, 5]);
    plot(cap, rgba('signal', 1), 2.6, []);
    mono(c, 'capabilities', x0 + 8, y0 - h - 18, rgba('signal', 0.9), 12);
    mono(c, 'alignment', x0 + 130, y0 - h - 18, rgba('bone', 0.75), 12);
    mono(c, 'capabilities generalize further than alignment', x0 + w / 2, y0 + 44, rgba('ash', 0.8 * smoothstep(knee, knee + 0.05, u)), 11, 'center');
    mono(c, '— Soares, 2022', x0 + w / 2, y0 + 60, rgba('graphite', 0.9 * smoothstep(knee, knee + 0.05, u)), 11, 'center');
    if (u > knee) {
      const ka = smoothstep(knee, knee + 0.04, u);
      c.strokeStyle = rgba('red', 0.8 * ka); c.lineWidth = 1;
      c.beginPath(); c.moveTo(x0 + knee * w, y0); c.lineTo(x0 + knee * w, y0 - h); c.stroke();
      mono(c, 'sharp left turn', x0 + knee * w - 8, y0 - 12, rgba('red', 0.9 * ka), 11, 'right');
      // the gap
      const xe = u, ya = al(xe), yc = Math.min(1.08, cap(xe));
      if (yc - ya > 0.1) {
        c.strokeStyle = rgba('red', 0.6 * ka);
        c.beginPath(); c.moveTo(x0 + xe * w + 8, y0 - ya * h); c.lineTo(x0 + xe * w + 8, y0 - yc * h); c.stroke();
      }
    }
    c.restore();
    void sharp;
  }

  lyrics(c: CanvasRenderingContext2D, t: number) {
    const { sharp, left, turn, and, there, you, are } = this.w;
    // SHARP: condensed slam, leaning into the rush, flies off left on the turn
    {
      const k = prog(t, sharp.start - 0.06, sharp.start + 0.1, ease.outExpo);
      const out = prog(t, left.start - 0.16, left.start + 0.04, ease.inCubic);
      if (k > 0 && out < 1) {
        c.save();
        c.translate(W / 2 - out * 1600, 360);
        c.transform(1, 0, -0.18, 1, 0, 0);
        c.scale(lerp(1.6, 1, k), lerp(1.6, 1, k));
        c.font = font(F.archivo(62, 900), 260);
        c.textAlign = 'center';
        c.fillStyle = rgba('bone', clamp(k * 1.4));
        c.fillText('SHARP', 0, 80);
        c.restore();
        drawRivals(c, stepFor(sharp), t, W / 2 + 230, 300, { size: 15 });
      }
    }
    // LEFT TURN: whips in from the right with the camera, arrow first
    {
      const k = prog(t, left.start - 0.03, left.start + 0.22, ease.outExpo);
      const out = prog(t, and.start - 0.16, and.start + 0.06, ease.linear);
      if (k > 0 && out < 1) {
        const x = lerp(W + 600, 360, k) - ease.inCubic(out) * 2000;
        c.save();
        c.translate(x, 300);
        c.font = font(F.archivo(100, 900), 170);
        c.fillStyle = rgba('signal', 1);
        // arrow ↰ drawn
        c.lineWidth = 22; c.strokeStyle = rgba('signal', 1); c.lineCap = 'butt';
        c.beginPath(); c.moveTo(70, 40); c.lineTo(70, -60); c.lineTo(-10, -60); c.stroke();
        c.beginPath(); c.moveTo(-50, -60); c.lineTo(0, -105); c.lineTo(0, -15); c.closePath(); c.fill();
        // motion streaks
        if (k < 0.97) { c.fillStyle = rgba('signal', 0.25 * (1 - k)); for (let i = 0; i < 6; i++) c.fillRect(120, -110 + i * 28, 900 * (1 - k), 3); }
        c.fillStyle = rgba('signal', 1);
        c.fillText('left', 120, 30);
        const lw = c.measureText('left ').width;
        const kt = prog(t, turn.start - 0.03, turn.start + 0.12, ease.outBack);
        c.globalAlpha = clamp(kt * 2);
        c.fillStyle = rgba('bone', 1);
        c.save(); c.translate(120 + lw, 30); c.rotate(-0.06 * (1 - kt)); c.fillText('turn', 0, 0); c.restore();
        c.restore();
        drawRivals(c, stepFor(left), t, 480, 360, { size: 16 });
      }
    }
    // and there — soft, italic, small
    {
      const ka = prog(t, and.start - 0.04, and.start + 0.18, ease.outCubic);
      const kt = prog(t, there.start - 0.04, there.start + 0.2, ease.outCubic);
      if (ka > 0) {
        c.save();
        c.font = font(F.serif(400, true), 84);
        c.textAlign = 'right';
        c.fillStyle = rgba('bone', 0.85 * ka);
        const fade = 1 - smoothstep(this.ctx.end - 0.15, this.ctx.end, t) * 0;
        c.globalAlpha = fade;
        c.fillText('and', W / 2 - 30 - (1 - ka) * 30, 190);
        c.textAlign = 'left';
        c.fillStyle = rgba('bone', 0.95 * kt);
        c.fillText('there', W / 2 - 10 + (1 - kt) * 30, 190);
        c.restore();
      }
    }
    // YOU ARE — huge, close to the I
    {
      const ky = prog(t, you.start - 0.05, you.start + 0.12, ease.outExpo);
      const ka = prog(t, are.start - 0.05, are.start + 0.12, ease.outExpo);
      if (ky > 0) {
        const fam = F.archivo(112.5, 900), S = 230;
        const lay = layout('you are', fam, S);
        const x0 = W / 2 - lay.width / 2, y = 420;
        c.save();
        c.font = font(fam, S);
        for (let i = 0; i < lay.glyphs.length; i++) {
          const g = lay.glyphs[i]!;
          const isAre = i >= 4;
          const k = isAre ? ka : ky;
          if (k <= 0) continue;
          c.globalAlpha = clamp(k * 1.5);
          c.fillStyle = isAre ? rgba('signal', 1) : rgba('bone', 1);
          c.fillText(g.ch, x0 + g.x, y + (1 - k) * 60 + Math.sin(i * 1.3) * 0);
        }
        c.restore();
        drawRivals(c, stepFor(you), t, x0, y + 50, { size: 17 });
      }
    }
  }

  /**
   * Road paint (was the zh line; in-scene zh removed 2026-12-22): stacked English road markings, set to read
   * top-down on screen (furthest word first) and stretched along the lane so they read in perspective: SHARP / LEFT on road A (we drive
   * over it, the whip throws it out of frame), YOU ARE HERE across road B in front of the I (the map pin: the
   * lyric's "there you are"). Each word is painted flat on the asphalt through the camera (an affine per word
   * from three projected points), worn paint (alpha by distance). Ghost ← neumann: the I's address on the kerb.
   */
  roadPaint(c: CanvasRenderingContext2D, t: number) {
    const on = t >= this.ctx.start && t < this.ctx.end;
    const fam = F.archivo(75, 700), size = 100;
    const word = (txt: string, map: (u: number, v: number) => V3, alpha: number) => {
      c.save(); c.font = font(fam, size); const w = c.measureText(txt).width; c.restore();
      const ctr = this.cam(map(0, -size / 2));
      const near = smoothstep(3.2, 6.5, ctr[2]);
      if (near <= 0) return;
      const P = (u: number, v: number) => { const q = this.cam(map(u, v)); return this.proj([q[0], q[1], Math.max(0.4, q[2])]); };
      // affine through 3 points of the word box (u ∈ [-w/2, w/2] across, v ∈ [-size, 0] along)
      const o = P(-w / 2, 0), px = P(w / 2, 0), py = P(-w / 2, -size);
      // paint that has slid down under the burned-in subtitle fades out (it never sits on the line)
      const low = 1 - smoothstep(790, 900, (o[1] + py[1]) / 2);
      if (low <= 0) return;
      c.save();
      c.transform((px[0] - o[0]) / w, (px[1] - o[1]) / w, -(py[0] - o[0]) / size, -(py[1] - o[1]) / size, o[0], o[1]);
      c.font = font(fam, size); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      c.fillStyle = rgba('bone', 0.6 * alpha * low * near * Math.min(1, Math.exp(-ctr[2] / 30) * 1.4));
      c.fillText(txt, 0, 0);
      c.restore();
    };
    if (on) {
      // road A: SHARP over LEFT (stacked so the frame reads top-down: LEFT is nearest), each word 2.6 units across the lane, stretched 2× along it
      ['LEFT', 'SHARP'].forEach((txt, k) => {
        const z0 = ZT - 13.5 + k * 3.4;
        word(txt, (u, v) => [-0.2 + u * 0.0085, 0.01, z0 - v * 0.024], 0.95);
      });
      // road B (after the turn): YOU / ARE / HERE across the lane in front of the I, read top-down (HERE nearest)
      ['HERE', 'ARE', 'YOU'].forEach((txt, k) => {
        const xc = -10.4 - k * 2.4;
        word(txt, (u, v) => [xc + v * 0.02, 0.01, ZT - 0.2 + u * 0.0085], 0.9);
      });
    }
    // ghost ← neumann: the I's address in the old memory, stencilled on the corner kerb
    const q = this.cam([-HW - 0.2, 0.25, ZT + HW]);
    if (q[2] > 1) { const [x, y] = this.proj(q); mono(c, '0x0A · 40 "I"', x, y, rgba('ash', 0.35), 11, 'center'); }
  }
}

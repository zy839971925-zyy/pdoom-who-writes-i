// 31 · KILLSWITCH (98.96 – 101.23) "(room) Killswitch guy's on PTO". The camera pulls back out of the clip pile:
// it fills a room. A spotlight finds the one safety mechanism: a big red KILL button on a desk half-buried in
// clips, an empty office chair still turning. The person who should press it left an auto-reply (the I-beam
// blinks at its end). PTO is stamped letter by letter on its syllables. shutdown_button.pressed = False.
// v2 (breakdown): no beat layer; P of PTO slams on its kick 100.29 (punch 0.14), T and O tick in on their sung
// syllables; on the lone kick 100.73 the switch's safety cover drops shut BY ITSELF and gets a tag: locked by
// token 40 (the off-switch problem: a capable optimizer has an incentive not to be switched off). A dark band
// keeps the subtitles off the busy pile.
// v3 (WP-6): no in-scene zh (user change 2026-12-22: only the burned-in subtitle). The pile continues clips' pile.
// Out → nowhere: in the last 0.24 s the plate dims and the back wall's panel lines subdivide into nowhere's 16 × 12
// context grid at its first-frame geometry. Ghost: the broken I (token 40) baked deep in the pile. Eggs: the
// E-stop's standard (IEC 60947-5-5), the off-switch game citation. Perf: 88 % of the pile baked (was 72 %), live clips at 40 points, the
// card's shadow without shadowBlur.
import * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font, layout, type TextLayout } from '../engine/type';
import { clamp, ease, lerp, prog, smoothstep, hash, pulse, frameIdx } from '../engine/util';
import type { Word } from '../engine/lyrics';
import { drawIBeam, blink } from '../kit/ibeam';
import { STEPS } from '../kit/decode';
import { drawChip } from '../kit/chips';
import { clipSegs, drawClip } from './clips-wire';
import { LineBatch } from '../engine/lines';
import { punch, hitShake, snapKick } from '../kit/camera';
import { drawBrokenI } from './clips-wire';

interface PC { x: number; y: number; len: number; rot: number; tint: 'steel' | 'signal' | 'dim'; t0: number; seed: number }
const SPOT = { x: 1190, y: 640 };
const DESK = { x: 1190, y: 650 };
const OUT_DUR = 0.24;
/** world rect of the baked pile (covers every resting clip) and its px per world unit */
const BAKE = { x: -360, y: 480, w: 2640, h: 880, s: 2 }; // 2 px per unit: sharp through the 2.6x pull-back (mipmapped at 1x)

export default class Killswitch extends Scene {
  L = new Layer2D();
  /** screen-space type over the pile */
  T = new Layer2D();
  /** the pile, on the GPU (perf: 520 Canvas2D clips cost ~5 s/frame) */
  lb = new LineBatch(200 * 96 * 3 + 64, { screen2D: true, blend: 'normal' });
  baked: THREE.CanvasTexture[] = [];
  w!: { room: Word; kill: Word; guys: Word; on: Word; pto: Word };
  pile: PC[] = [];
  bigRoom!: TextLayout;
  bigKill!: TextLayout;
  override init() {
    const l = this.ctx.lyrics.get('as paperclips fill');
    const k = this.ctx.lyrics.get('Killswitch');
    this.w = { room: l.words[4]!, kill: k.words[0]!, guys: k.words[1]!, on: k.words[2]!, pto: k.words[3]! };
    const N = 520;
    for (let i = 0; i < N; i++) {
      const depth = Math.pow(hash(i, 2), 0.75);
      this.pile.push({
        x: hash(i, 1) * (W + 300) - 150,
        y: lerp(690, 1160, depth),
        len: lerp(90, 260, depth) * (0.8 + 0.4 * hash(i, 5)),
        rot: (hash(i, 3) - 0.5) * 3.0,
        tint: hash(i, 4) < 0.05 ? 'signal' : hash(i, 4) < 0.3 ? 'dim' : 'steel',
        t0: hash(i, 6) < 0.88 ? -1 : this.ctx.start + 0.4 + 1.8 * hash(i, 7),
        seed: i,
      });
    }
    this.pile.sort((a, b) => a.y - b.y);
    // perf: the 72% of the pile that is there from the first frame is baked once, in world space, under the two
    // light states (room dark / spotlight on); render() draws it through the camera and crossfades the two.
    // Only the clips that arrive during the shot are drawn live (on the GPU).
    for (const st of [0, 1]) {
      const cv = document.createElement('canvas');
      cv.width = Math.round(BAKE.w * BAKE.s); cv.height = Math.round(BAKE.h * BAKE.s);
      const k = cv.getContext('2d')!;
      k.scale(BAKE.s, BAKE.s); k.translate(-BAKE.x, -BAKE.y);
      // v3 perf: the lit texture is the lit pass composited over the dark one, so once the light is fully on
      // only it is drawn (wl·composite + (1−wl)·dark ≡ the old dark-then-lit-at-wl crossfade)
      for (const pass of st ? [0, 1] : [0]) {
        let ghost = false;
        for (const p of this.pile) {
          if (p.t0 >= 0) continue;
          if (!ghost && p.y > 900) {
            // v3 ghost: the broken I (token 40) deep in the pile, under everything in front of it
            ghost = true;
            drawBrokenI(k, 1500, 905, 96, -0.7, 0.85, (cc, x, y, h, al) => drawIBeam(cc, x, y, h, { color: 'ash', alpha: (0.4 + 0.5 * pass) * al }));
          }
          const lit = this.lit(p, pass, pass);
          drawClip(k, p.x, p.y, p.len, p.rot, { lw: p.len * 0.028, tint: p.tint, light: lit, alpha: 0.5 + 0.5 * lit });
        }
      }
      const tx = new THREE.CanvasTexture(cv);
      tx.colorSpace = THREE.SRGBColorSpace; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.generateMipmaps = true; tx.flipY = true;
      this.baked.push(tx);
    }
    this.bigRoom = layout('room', F.archivo(125, 900), 300, -4);
    this.bigKill = layout('Killswitch', F.archivo(87.5, 900), 150, -1);
  }

  lit(p: PC, flick: number, spotOn: number) {
    const d = Math.hypot(p.x - SPOT.x, (p.y - SPOT.y - 60) * 1.4);
    return 0.25 + 0.75 * Math.exp(-d / 380) * flick + 0.25 * (1 - spotOn);
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, S = this.ctx.start, E = this.ctx.end;
    const { room, kill, guys, on, pto } = this.w;
    const L = this.L; L.clear(rgba('ink', 1));
    let c = L.ctx;

    // camera: pull back out of the pile (opens where clips ended: full of wire), then a slow push to the button
    const pull = prog(t, S, S + 0.5, ease.outExpo);
    const Z = lerp(2.6, 1, pull) * (1 + 0.06 * prog(t, pto.start, E, ease.inOutCubic));
    const cx = lerp(900, 960, pull), cy = lerp(860, 540, pull) + 20 * prog(t, pto.start, E, ease.inOutCubic);
    const spotOn = smoothstep(kill.start - 0.03, kill.start + 0.06, t);
    const flick = spotOn * (t < kill.start + 0.18 ? (hash(Math.floor(frameIdx(t) / 2)) > 0.35 ? 1 : 0.4) : 1);
    c.save();
    c.translate(W / 2, H / 2);
    c.scale(Z, Z);
    c.translate(-cx, -cy);

    // the room: back wall and floor lines (dim)
    c.strokeStyle = rgba('graphite', 0.45);
    c.lineWidth = 1.2;
    c.beginPath();
    c.rect(300, 120, 1320, 600);
    c.moveTo(300, 720); c.lineTo(-200, 1300);
    c.moveTo(1620, 720); c.lineTo(2120, 1300);
    c.moveTo(300, 120); c.lineTo(-200, -300);
    c.moveTo(1620, 120); c.lineTo(2120, -300);
    c.stroke();
    // wall panel lines
    c.strokeStyle = rgba('ink3', 0.8);
    c.beginPath();
    for (let i = 1; i < 11; i++) { const x = 300 + i * 120; c.moveTo(x, 120); c.lineTo(x, 720); }
    c.stroke();

    // spotlight cone
    if (flick > 0) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      const g = c.createLinearGradient(0, -40, 0, 760);
      g.addColorStop(0, rgba('ember', 0.0));
      g.addColorStop(0.15, rgba('ember', 0.10 * flick));
      g.addColorStop(1, rgba('signal', 0.05 * flick));
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(SPOT.x - 40, -40); c.lineTo(SPOT.x + 40, -40);
      c.lineTo(SPOT.x + 330, 760); c.lineTo(SPOT.x - 330, 760);
      c.closePath(); c.fill();
      const pool = c.createRadialGradient(SPOT.x, SPOT.y + 80, 10, SPOT.x, SPOT.y + 80, 420);
      pool.addColorStop(0, rgba('bone', 0.18 * flick));
      pool.addColorStop(1, rgba('bone', 0));
      c.fillStyle = pool;
      c.fillRect(SPOT.x - 450, SPOT.y - 350, 900, 860);
      c.restore();
      // the lamp
      c.fillStyle = rgba('ink2', 1);
      c.beginPath(); c.moveTo(SPOT.x - 60, -60); c.lineTo(SPOT.x + 60, -60); c.lineTo(SPOT.x + 44, -30); c.lineTo(SPOT.x - 44, -30); c.closePath(); c.fill();
      c.fillStyle = rgba('ember', 0.9 * flick);
      c.fillRect(SPOT.x - 40, -34, 80, 4);
    }

    // the chair (behind the desk), turning slowly: the guy just left; both unseen until the light finds them
    c.globalAlpha = 0.25 + 0.75 * spotOn;
    this.chair(c, 1440, 540, t, flick);
    // the desk with the switch
    this.desk(c, t, flick);
    this.cover(c, t, flick);
    c.globalAlpha = 1;

    // the pile (rising: clips keep arriving)
    c.restore();
    comp.draw(renderer, L.upload(), out);
    // the resting pile, baked (world-space textures drawn through the camera): dark state, then the lit state
    // over it by the light level
    const wl = clamp((spotOn + flick) / 2);
    const bx: { scale: [number, number]; offset: [number, number] } = {
      scale: [W / (Z * BAKE.w), H / (Z * BAKE.h)],
      offset: [(cx - BAKE.x) / BAKE.w - 0.5, 0.5 - (cy - BAKE.y) / BAKE.h],
    };
    if (wl < 0.999) comp.draw(renderer, this.baked[0]!, out, bx);
    if (wl > 0.003) comp.draw(renderer, this.baked[1]!, out, { ...bx, opacity: wl });
    // the clips arriving during the shot, on top of the pile
    const lb = this.lb; lb.clear();
    const cam = { z: Z, cx, cy, w: W, h: H };
    for (const p of this.pile) {
      if (p.t0 < 0) continue;
      const k = prog(t, p.t0, p.t0 + 0.2, ease.outBack);
      if (k <= 0) continue;
      const lit = this.lit(p, flick, spotOn);
      const yy = p.y - (1 - k) * 240;
      const sx = (p.x - cx) * Z + W / 2, sy = (yy - cy) * Z + H / 2, r = p.len * 0.6 * Z;
      if (sx < -r || sx > W + r || sy < -r || sy > H + r) continue;
      clipSegs(lb, p.x, yy, p.len, p.rot + (1 - k) * 0.6, { lw: p.len * 0.028, tint: p.tint, light: lit, alpha: clamp(k * 3) * (0.5 + 0.5 * lit), maxPts: 40 }, cam);
    }
    lb.render(renderer, out);
    this.T.clear();
    c = this.T.ctx;

    // ---------------- screen-space type
    // a dark band under the subtitles (the pile is busy down there)
    {
      const sb = c.createLinearGradient(0, 900, 0, H);
      sb.addColorStop(0, rgba('ink', 0)); sb.addColorStop(0.45, rgba('ink', 0.72)); sb.addColorStop(1, rgba('ink', 0.88));
      c.fillStyle = sb; c.fillRect(0, 900, W, H - 900);
    }
    // "room" — slams in as the camera pulls out, then lifts away as the light comes on
    const rIn = prog(t, S, S + 0.14, ease.outExpo);
    const rOut = prog(t, kill.start - 0.14, kill.start - 0.01, ease.inQuad);
    if (rIn > 0 && rOut < 1) {
      const bl = this.bigRoom;
      c.save();
      c.translate(W / 2, 430 - 160 * rOut);
      const sc = lerp(1.5, 1, rIn);
      c.scale(sc, sc);
      c.globalAlpha = 1 - rOut;
      c.font = font(bl.family, bl.size);
      c.fillStyle = rgba('bone', 1);
      bl.glyphs.forEach((gl) => c.fillText(gl.ch, gl.x - bl.width / 2, 0));
      c.restore();
    }

    // "Killswitch" with its rivals dying under it, and its three tokens
    const kIn = prog(t, kill.start, kill.start + 0.16, ease.outExpo);
    if (kIn > 0) {
      const bl = this.bigKill, x0 = 120, y0 = 300;
      c.save();
      c.font = font(bl.family, bl.size);
      const sung = Math.min(1, (t - kill.start) / (kill.end - kill.start));
      bl.glyphs.forEach((gl, i) => {
        const on = i / bl.glyphs.length < sung * 1.4 + 0.15;
        c.globalAlpha = kIn;
        c.fillStyle = on ? rgba('bone', 1) : rgba('graphite', 1);
        c.fillText(gl.ch, x0 + gl.x - 40 * (1 - kIn), y0);
      });
      // rivals
      const st = STEPS.find((s) => s.w === 'Killswitch')!;
      c.font = font(F.mono(500), 20);
      st.rivals.forEach((r, i) => {
        const die = smoothstep(kill.start + 0.08 + 0.06 * i, kill.start + 0.32 + 0.06 * i, t);
        const a = kIn * (1 - die);
        if (a <= 0) return;
        c.globalAlpha = a;
        c.fillStyle = rgba('violet', 1);
        c.fillText(`${r.w} ${r.p.toFixed(2)}`, x0 + 6 + i * 210, y0 + 48 + die * 14);
        c.fillStyle = rgba('violet', 0.6 * a);
        c.fillRect(x0 + 6 + i * 210, y0 + 62 + die * 14, 160 * r.p / 0.51, 3);
      });
      // tokens (after the rivals die)
      const tkA = smoothstep(kill.start + 0.3, kill.start + 0.45, t);
      if (tkA > 0) {
        c.globalAlpha = tkA;
        let x = x0 + 6;
        for (const [s, id] of st.toks) x += drawChip(c, x, y0 + 60, s, id, { size: 20 }) + 8;
        c.globalAlpha = tkA;
        c.font = font(F.mono(500), 20);
        c.fillStyle = rgba('signal', 1);
        c.fillText(`p=${st.p.toFixed(2)}`, x + 10, y0 + 66);
      }
      c.restore();
    }
    // "guy's" "on"
    const gIn = prog(t, guys.start, guys.start + 0.14, ease.outExpo);
    if (gIn > 0) {
      c.save();
      c.globalAlpha = gIn;
      c.font = font(F.archivo(87.5, 300), 120);
      c.fillStyle = rgba('bone', 0.92);
      c.fillText('guy’s', 120 + 20 * (1 - gIn), 470);
      const oIn = prog(t, on.start, on.start + 0.12, ease.outExpo);
      if (oIn > 0) {
        c.globalAlpha = oIn;
        c.font = font(F.serif(400, true), 110);
        c.fillStyle = rgba('ash', 1);
        c.fillText('on', 120 + layoutW('guy’s', F.archivo(87.5, 300), 120) + 30, 470);
      }
      c.restore();
      // tag on the chair
      const tagA = gIn * (1 - smoothstep(E - 0.1, E, t));
      c.save();
      c.globalAlpha = tagA;
      c.strokeStyle = rgba('ash', 0.7);
      c.lineWidth = 1;
      c.beginPath(); c.moveTo(1500, 430); c.lineTo(1560, 360); c.lineTo(1720, 360); c.stroke();
      c.font = font(F.mono(500), 15);
      c.fillStyle = rgba('ash', 1);
      c.fillText('on_call: killswitch_guy', 1566, 350);
      c.fillStyle = rgba('red', 1);
      c.fillText('status: away', 1566, 378);
      c.restore();
    }
    // auto-reply card (paper) with the I-beam, then PTO stamped on syllables
    this.card(c, t, f.beatPhase);
    // machine annotation
    const anA = smoothstep(kill.start + 0.2, kill.start + 0.4, t);
    if (anA > 0) {
      c.save();
      c.globalAlpha = anA;
      c.fillStyle = rgba('ink', 0.85);
      c.beginPath(); c.roundRect(1046, 776, 300, 70, 6); c.fill();
      c.font = font(F.mono(500), 16);
      c.fillStyle = rgba('ash', 1);
      const lk = t >= this.tLock();
      c.fillText(lk ? 'shutdown_button.enabled' : 'shutdown_button.pressed', 1060, 802);
      c.font = font(F.mono(400), 11);
      c.fillStyle = rgba('graphite', 1);
      c.fillText('Hadfield-Menell, Dragan, Abbeel & Russell 2017 · The Off-Switch Game', 1060, 866);
      c.font = font(F.mono(500), 16);
      c.fillStyle = rgba('red', 1);
      c.fillText('= False', lk ? 1284 : 1274, 802);
      c.fillStyle = rgba(lk ? 'red' : 'ash', lk ? 0.9 : 0.7);
      c.fillText(lk ? 'corrigible: no (off-switch game)' : 'corrigible: untested', 1060, 830);
      c.restore();
    }

    if (t > E - OUT_DUR) this.toGrid(c, t, Z, cx, cy);
    comp.draw(renderer, this.T.upload(), out);
    const stampHit = [pto.start, ...(pto.syl ?? []).map((s) => s[0])].reduce((a, s) => Math.max(a, pulse(t, s, 0.06)), 0);
    const kP = snapKick(pto.start, 0.06), kL = this.tLock();
    const pP = Math.max(0, punch(t, kP, { pre: 0.2, half: 0.1 })), pL = Math.max(0, punch(t, kL, { pre: 0.1, half: 0.09 }));
    const s1 = hitShake(t, kP, 22, 0.07), s2 = hitShake(t, kL, 12, 0.06, 9);
    const gw = layoutW('guy’s', F.archivo(87.5, 300), 120) + 30 + layoutW('on', F.serif(400, true), 110);
    const predict = t >= kill.start && t < guys.start - 0.02 ? { x: 120, y: 300, size: 150, side: 'above' as const }
      : t >= on.start && t < pto.start - 0.02 ? { x: 150 + gw, y: 470, size: 110, side: 'right' as const } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return {
      bloom: 0.55, bloomThreshold: 0.82, halation: 0.06, ca: 0.6 + 1.5 * stampHit + 4 * pP + 2 * pL, grain: 0.045, vignette: 0.38, beatFx: 0, subs: 0,
      zoom: 1 + 0.14 * pP + 0.05 * pL, exposure: 1 + 0.15 * pP, radial: 0.02 * pP, shake: [s1[0] + s2[0], s1[1] + s2[1]], predict,
    };
  }

  /**
   * v3 out → nowhere (last OUT_DUR s): the plate dims; the back wall's panel lines (12 columns over 300…1620 ×
   * 120…720, world) multiply and straighten into nowhere's first-frame context grid (16 × 12 cells over
   * 103.6…1816.4 × 150…930, screen); its side walls come in from the frame edges.
   */
  toGrid(c: CanvasRenderingContext2D, t: number, Z: number, cx: number, cy: number) {
    const E = this.ctx.end;
    const k = ease.inOutCubic(prog(t, E - OUT_DUR, E - 0.02));
    const sx = (x: number) => W / 2 + (x - cx) * Z, sy = (y: number) => H / 2 + (y - cy) * Z;
    c.save();
    c.fillStyle = rgba('ink', 0.8 * k);
    c.fillRect(0, 0, W, H);
    const gx0 = 103.6, gx1 = 1816.4, gy0 = 150, gy1 = 930;
    c.lineWidth = 1;
    c.strokeStyle = rgba('signal', 0.25 + 0.3 * k);
    c.beginPath();
    for (let j = 0; j <= 16; j++) {
      const x = lerp(sx(300 + j * 1320 / 16), gx0 + j * (gx1 - gx0) / 16, k);
      c.moveTo(x, lerp(sy(120), gy0, k)); c.lineTo(x, lerp(sy(720), gy1, k));
    }
    for (let r = 0; r <= 12; r++) {
      const y = lerp(sy(120 + r * 50), gy0 + r * (gy1 - gy0) / 12, k);
      c.moveTo(lerp(sx(300), gx0, k), y); c.lineTo(lerp(sx(1620), gx1, k), y);
    }
    c.stroke();
    // nowhere's walls
    const wl = lerp(0, 67.6, k);
    c.fillStyle = rgba('ink3', k); c.fillRect(0, 0, wl, H); c.fillRect(W - wl, 0, wl, H);
    c.fillStyle = rgba('signal', 0.55 * k); c.fillRect(wl - 2, 0, 4, H); c.fillRect(W - wl - 2, 0, 4, H);
    c.restore();
  }

  /** the lone kick after PTO: the safety cover drops by itself */
  tLock() { return snapKick(100.73, 0.08, 0.6); }

  cover(c: CanvasRenderingContext2D, t: number, light: number) {
    const tl = this.tLock();
    const bx = DESK.x - 20, by = DESK.y + 8;
    // hinged clear cover: raised (open, seen edge-on above the dome), then slams down over the button
    const k = t < tl - 0.06 ? 0 : t < tl ? ease.inQuad((t - (tl - 0.06)) / 0.06) : 1;
    const bounce = t >= tl ? 0.06 * Math.exp(-(t - tl) / 0.05) * Math.sin((t - tl) * 70) : 0;
    const ang = lerp(-1.25, 0, k) + bounce; // about the hinge at the back
    const L0 = 0.35 + 0.65 * light;
    c.save();
    c.translate(bx, by - 66);
    c.scale(1, lerp(0.35, 1, Math.cos(ang) ** 2)); // foreshortened as it swings
    c.fillStyle = `rgba(190,220,215,${0.10 + 0.1 * L0})`;
    c.strokeStyle = rgba('bone', 0.55 * L0); c.lineWidth = 2;
    c.beginPath(); c.roundRect(-96, -86, 192, 90, 12); c.fill(); c.stroke();
    c.fillStyle = rgba('bone', 0.35 * L0); c.fillRect(-80, -78, 60, 4);
    c.restore();
    if (t >= tl) {
      // padlock tag
      const a = prog(t, tl, tl + 0.08, ease.outCubic);
      c.save(); c.globalAlpha = a;
      c.strokeStyle = rgba('ash', 0.8); c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(bx + 96, by - 90); c.lineTo(bx + 150, by - 40 + 6 * (1 - a)); c.stroke();
      c.translate(bx + 150, by - 40 + 6 * (1 - a)); c.rotate(0.12);
      c.fillStyle = rgba('red', 0.95); c.beginPath(); c.roundRect(0, 0, 210, 46, 5); c.fill();
      c.font = font(F.mono(600), 15); c.fillStyle = rgba('bone', 1); c.textBaseline = 'middle';
      c.fillText('LOCKED · by token 40', 12, 23);
      c.restore();
    }
  }

  desk(c: CanvasRenderingContext2D, t: number, light: number) {
    const { x, y } = DESK;
    const L0 = 0.35 + 0.65 * light;
    // desk top (perspective slab)
    c.fillStyle = rgba('ink3', 1);
    c.beginPath(); c.moveTo(x - 300, y); c.lineTo(x + 300, y); c.lineTo(x + 340, y + 50); c.lineTo(x - 340, y + 50); c.closePath(); c.fill();
    c.fillStyle = rgba('ink2', 1);
    c.fillRect(x - 340, y + 50, 680, 22);
    c.fillStyle = rgba('bone', 0.25 * L0);
    c.fillRect(x - 300, y, 600, 2);
    // legs (sinking into the pile)
    c.fillStyle = rgba('ink2', 1);
    c.fillRect(x - 320, y + 72, 18, 140); c.fillRect(x + 302, y + 72, 18, 140);
    // the KILL switch: housing, label plate, red mushroom dome
    const bx = x - 20, by = y + 8;
    c.fillStyle = rgba('#1B2523', 1);
    c.beginPath(); c.roundRect(bx - 110, by - 66, 220, 70, 10); c.fill();
    c.fillStyle = rgba('bone', 0.85 * L0);
    c.beginPath(); c.roundRect(bx - 88, by - 26, 176, 22, 4); c.fill();
    c.fillStyle = rgba('ink', 1);
    c.font = font(F.archivo(112.5, 900), 17);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('KILL', bx, by - 14);
    c.font = font(F.mono(400), 8);
    c.fillStyle = rgba('ash', 0.6 * L0);
    c.fillText('E-STOP · IEC 60947-5-5 · latching', bx, by + 1);
    // stem + dome
    c.fillStyle = rgba('#3A1513', 1);
    c.fillRect(bx - 30, by - 96, 60, 34);
    const dome = c.createRadialGradient(bx - 22, by - 128, 4, bx, by - 104, 86);
    dome.addColorStop(0, rgba('#FFB3A8', L0));
    dome.addColorStop(0.35, rgba('red', 1));
    dome.addColorStop(1, rgba('#5A1410', 1));
    c.fillStyle = dome;
    c.beginPath(); c.ellipse(bx, by - 100, 78, 36, 0, Math.PI, 0); c.lineTo(bx + 78, by - 96); c.ellipse(bx, by - 96, 78, 14, 0, 0, Math.PI); c.closePath(); c.fill();
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    void t;
  }

  chair(c: CanvasRenderingContext2D, x: number, y: number, t: number, light: number) {
    // an office chair seen from the front-side, still spinning a little: its width oscillates
    const sp = Math.cos((t - this.ctx.start) * 2.4) * 0.25 + 0.75;
    const L0 = 0.3 + 0.7 * light;
    c.save();
    c.fillStyle = rgba('#1E2A28', 1);
    // backrest
    c.beginPath(); c.roundRect(x - 70 * sp, y - 150, 140 * sp, 170, 26); c.fill();
    c.strokeStyle = rgba('bone', 0.5 * L0);
    c.lineWidth = 2.5;
    c.stroke();
    // seat
    c.beginPath(); c.ellipse(x, y + 40, 92, 20, 0, 0, Math.PI * 2); c.fill();
    c.stroke();
    // column + base
    c.fillStyle = rgba('#18211F', 1);
    c.fillRect(x - 7, y + 58, 14, 90);
    c.restore();
  }

  card(c: CanvasRenderingContext2D, t: number, beatPhase: number) {
    const { on, pto } = this.w;
    const cIn = prog(t, on.start - 0.02, on.start + 0.2, ease.outExpo);
    if (cIn <= 0) return;
    const x = 120, y = 560, w = 640, h = 220;
    c.save();
    c.translate(x + w / 2, y + h / 2);
    c.rotate(-0.025 * cIn);
    c.scale(lerp(0.85, 1, cIn), lerp(0.85, 1, cIn));
    c.translate(-(x + w / 2), -(y + h / 2) - 30 * (1 - cIn));
    c.globalAlpha = cIn;
    // (v3 perf: a stacked soft shadow instead of shadowBlur 30)
    for (let i = 3; i >= 1; i--) { c.fillStyle = `rgba(0,0,0,${0.16})`; c.beginPath(); c.roundRect(x - 4 * i, y + 4 + 4 * i, w + 8 * i, h + 4 * i, 14 + 4 * i); c.fill(); }
    c.fillStyle = rgba('paper', 1);
    c.beginPath(); c.roundRect(x, y, w, h, 14); c.fill();
    c.font = font(F.archivo(100, 700), 22);
    c.fillStyle = rgba('ink', 0.9);
    c.fillText('Automatic reply: Out of office', x + 28, y + 44);
    c.fillStyle = rgba('#5A6461', 1);
    c.font = font(F.archivo(100, 400), 21);
    c.fillText('I’m on PTO until Monday. For urgent', x + 28, y + 92);
    c.fillText('shutdowns, please contact', x + 28, y + 124);
    // I-beam caret, blinking on the beat (nobody to contact)
    const cw = layoutW('shutdowns, please contact', F.archivo(100, 400), 21);
    drawIBeam(c, x + 28 + cw + 14, y + 117, 30, { color: '#0F6B5A', alpha: blink(beatPhase) });
    c.font = font(F.mono(400), 14);
    c.fillStyle = rgba('#8A928F', 1);
    c.fillText('sent automatically · 0 recipients notified', x + 28, y + 186);
    c.restore();
    // PTO stamped, a letter per syllable
    const syl = pto.syl ?? [[pto.start, pto.end]];
    const letters = ['P', 'T', 'O'];
    letters.forEach((ch, i) => {
      const ts = syl[i]?.[0] ?? pto.start + i * 0.25;
      const k = prog(t, ts, ts + 0.09, ease.outCubic);
      if (k <= 0) return;
      const sc = lerp(2.2, 1, k);
      c.save();
      c.translate(620 + i * 150, 720);
      c.rotate(-0.12);
      c.scale(sc, sc);
      c.globalAlpha = k * 0.92;
      c.font = font(F.archivo(112.5, 900), 190);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = rgba('red', 1);
      c.fillText(ch, 0, 0);
      c.restore();
    });
    // the stamp's frame lands with the O
    const oT = syl[2]?.[0] ?? pto.start + 0.5;
    const fk = prog(t, oT, oT + 0.09, ease.outCubic);
    if (fk > 0) {
      c.save();
      c.translate(770, 720);
      c.rotate(-0.12);
      c.scale(lerp(1.3, 1, fk), lerp(1.3, 1, fk));
      c.globalAlpha = fk * 0.9;
      c.strokeStyle = rgba('red', 1);
      c.lineWidth = 9;
      c.strokeRect(-250, -118, 500, 236);
      c.restore();
    }
  }
}

function layoutW(s: string, fam: string, size: number) { return layout(s, fam, size).width; }

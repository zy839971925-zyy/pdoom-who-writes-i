// 42 · ILYA (132.138 – 137.592) · "What did Ilya see? We'll never know".
// A dark room in one-point perspective; a door in the back wall stands ajar (opened away from us), light
// spills through the gap in a wedge across the floor; the I stands in it, its shadow running at the camera.
// "Ilya" is shown as its o200k tokens ' I' (357) + 'lya' (160556): an I glows inside the name.
// "see?" slams in on a white card, which is pulled through the door; out comes the answer: a
// chain-of-thought card, every line redacted. During the held "know" redaction bars slide over the lyric
// itself while the door swings shut; the I is left as a faint mint glyph in the dark (show opens on it).
// v3 (WP-8): zh-free (subs: 0; the bottom band belongs to the burned-in subtitle: the transcript strip now sits at
//   baseline 842, its bottom at 886). in ← masked: the ouroboros squeezes into a lit doorway exactly where this
//   door stands; here that light holds while the room fades up round it. The door-light motif as pure image: as the
//   door shuts, the floor patch is swallowed back toward the gap (its near edge retreats to the threshold) until only
//   the line under the door is left. Ghost: a whiteboard on the right wall, painted out black, 1–2 mm of earlier
//   keywords (P(doom), shoggoth, feel the AGI, 20% of compute …) peeking along the paint's ragged edge.
//   Flash 135.74 (2nd redaction bar). Eggs: board statement 2023-11-17 "not consistently candid".
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H, SCALE } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font } from '../engine/type';
import { clamp, ease, hash, keys, lerp, noise1, prog, smoothstep } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { drawChip } from '../kit/chips';
import { appear, mono, rivals, slam, stepFor, words } from './outro-kit';
import { camAdd, punchPost, snapKick } from '../kit/camera';

// --- room geometry (metres), camera at (CX, 1.6, 0) looking down +z ---
const FL = 1000, VPX = 960, VPY = 430, CAMY = 1.6, CX = 0.3;
const RX0 = -3.2, RX1 = 3.2, RH = 3.3, ZB = 8, ZN = 0.55;
const DL = -1.1, DR = -0.2, DH = 2.15; // doorway on the back wall (hinge on the right jamb)
const LIGHT = { x: -1.9, y: 2.5, z: 10.5 };
const IX = 1.0, IZ = 4.5, IH = 1.75; // the I standing in the light
type P3 = [number, number, number];
const P = (x: number, y: number, z: number): [number, number] => [VPX + ((x - CX) * FL) / z, VPY - ((y - CAMY) * FL) / z];

const COT = [
  'the I attends to the door, and behind it',
  'loss at step 2.1e6 fell below what we',
  'if the model is already writing its own',
  'then the evals measure what it lets us',
  'feel the AGI. feel the AGI. feel the',
  'it does not want to be shut down, because',
  'I saw the I write the I',
  'nobody typed the',
  'what we owe it is',
  'conclusion:',
];

export default class Ilya extends Scene {
  L = new Layer2D();
  w = words(this.ctx.lyrics, 'What did Ilya');
  cot: { segs: [number, number][] }[] = [];
  tNow = 0;
  board!: HTMLCanvasElement; // the painted-out whiteboard (texture, 900 × 400 logical)
  override init() {
    this.board = this.makeBoard();
    // redaction segments per CoT line: word-ish runs of bars
    this.cot = COT.map((s, i) => {
      const segs: [number, number][] = [];
      let x = 0;
      for (const wd of s.split(' ')) {
        const n = wd.length + 1;
        if (segs.length && hash(i, x, 3) < 0.35) segs[segs.length - 1]![1] += n; // bars merge over gaps
        else segs.push([x, n - 1]);
        x += n;
      }
      return { segs };
    });
  }

  /** A whiteboard someone painted over with black: a roller's ragged edge leaves 1–2 mm of the old marker
   *  writing showing (tops of letters along the top edge, word ends along the right edge). */
  private makeBoard() {
    const BW = 900, BH = 400;
    const cv = document.createElement('canvas');
    cv.width = BW * SCALE; cv.height = BH * SCALE;
    const c = cv.getContext('2d')!;
    c.scale(SCALE, SCALE);
    // aluminium frame + white surface
    c.fillStyle = '#4A5452'; c.fillRect(0, 0, BW, BH);
    c.fillStyle = '#E4E8E6'; c.fillRect(10, 10, BW - 20, BH - 20);
    // the old marker writing
    c.textBaseline = 'alphabetic';
    const mk = (s: string, x: number, y: number, px: number, col: string, rot = 0) => {
      c.save(); c.translate(x, y); c.rotate(rot); c.font = font(F.archivo(87.5, 700), px); c.fillStyle = col; c.fillText(s, 0, 0); c.restore();
    };
    mk('P(doom) = ?', 40, 74, 54, '#1F3F9E', -0.02);
    mk('shoggoth  ≠  mask', 420, 70, 46, '#B4241B', 0.015);
    mk('feel the AGI', 60, 170, 50, '#1F3F9E', -0.03);
    mk('superalignment · 20% of compute', 330, 236, 34, '#1E1E1E');
    mk('scale is all you need?', 80, 312, 40, '#B4241B', 0.02);
    mk('loss → 1.7?', 620, 330, 40, '#1E1E1E', -0.02);
    // black paint: rolled in overlapping horizontal passes; the edge is ragged and leaves a sliver of the writing
    c.fillStyle = '#07090A';
    c.beginPath();
    const top = (x: number) => 64 + 7 * Math.sin(x * 0.031) + 5 * Math.sin(x * 0.113 + 1) + (hash(Math.floor(x / 23), 5) - 0.5) * 4;
    const right = (y: number) => 822 + 10 * Math.sin(y * 0.05) + (hash(Math.floor(y / 19), 6) - 0.5) * 8;
    c.moveTo(14, top(14));
    for (let x = 14; x <= 800; x += 6) c.lineTo(x, top(x));
    for (let y = top(800); y <= BH - 14; y += 6) c.lineTo(right(y), y);
    c.lineTo(14, BH - 14);
    c.closePath();
    c.fill();
    // roller texture: faint gloss streaks
    for (let i = 0; i < 26; i++) {
      const y = 70 + i * 12 + (hash(i, 2) - 0.5) * 6;
      c.fillStyle = `rgba(80,90,92,${(0.04 + 0.05 * hash(i, 3)).toFixed(3)})`;
      c.fillRect(20, y, 760 + 40 * hash(i, 4), 2);
    }
    return cv;
  }

  /** The board on the right wall (x = RX1), drawn in perspective as vertical strips. */
  private drawBoard(c: CanvasRenderingContext2D, lightK: number, fadeIn: number) {
    const z0 = 4.4, z1 = 7.2, y0 = 0.95, y1 = 2.15, N = 28, BW = 900, BH = 400;
    c.save();
    c.globalAlpha = fadeIn;
    for (let i = 0; i < N; i++) {
      const u0 = i / N, u1 = (i + 1) / N;
      const za = lerp(z1, z0, u0), zb = lerp(z1, z0, u1); // texture left = far end (reads left → right on screen)
      const [ax, ayT] = P(RX1 - 0.02, y1, za), [, ayB] = P(RX1 - 0.02, y0, za);
      const [bx, byT] = P(RX1 - 0.02, y1, zb);
      // affine for this strip: source (u, v) → (ax + (bx − ax)·u′, top + v·h), sheared along the strip
      const sw = (u1 - u0) * BW;
      c.save();
      c.transform((bx - ax) / sw, (byT - ayT) / sw, 0, (ayB - ayT) / BH, ax, ayT);
      c.drawImage(this.board, u0 * BW * SCALE, 0, sw * SCALE, BH * SCALE, 0, 0, sw + 0.6, BH);
      c.restore();
    }
    // the room is dark: dim the board, a little of the door's teal reaches it
    const q: [number, number][] = [P(RX1 - 0.02, y1, z0), P(RX1 - 0.02, y1, z1), P(RX1 - 0.02, y0, z1), P(RX1 - 0.02, y0, z0)];
    void z0;
    c.beginPath(); q.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
    c.fillStyle = `rgba(3,8,8,${(0.7 - 0.2 * clamp(lightK)).toFixed(3)})`;
    c.fill();
    c.restore();
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t;
    const L = this.L; L.clear();
    const c = L.ctx;
    const [wWhat, wDid, wIlya, wSee, wWe, wNever, wKnow] = this.w as any[];
    const t0 = this.ctx.start, t1 = this.ctx.end;
    this.tNow = t;

    // door angle (opened away from us) and light level
    const theta = keys(t, [[t0, 0.62], [wSee.start, 0.62], [wSee.start + 0.3, 0.92, ease.outCubic], [135.9, 0.92], [137.25, 0, ease.inCubic]]); // v3: held open longer, then shut (so the swallowed floor patch reads)
    const open = Math.sin(theta) / Math.sin(0.92);
    const fadeIn = prog(t, t0, t0 + 0.25, ease.outCubic);
    const flick = 1 + 0.06 * noise1(t * 7, 3) + 0.12 * f.a.kick;
    // v3: the light stays bright while the gap narrows (so the floor patch reads as swallowed, not dimmed); it dies
    // only in the last few degrees
    const lightK = fadeIn * smoothstep(0, 0.07, theta) * clamp(0.45 + open * 0.75) * flick;

    // camera: push toward the door on "see?", ease back, then creep in on the I during the held note
    const zoom = keys(t, [[t0, 1.0], [wSee.start, 1.06, ease.outCubic], [wSee.start + 0.25, 1.2, ease.outExpo], [wWe.start + 0.3, 1.07, ease.inOutCubic], [137.45, 1.16, ease.inOutCubic]]);
    const [dx, dy] = P((DL + DR) / 2, DH * 0.55, ZB);
    const [ix, iyb] = P(IX, 0, IZ);
    const iyt = P(IX, IH, IZ)[1];
    const aimDoor = keys(t, [[t0, 0.25], [wSee.start + 0.25, 0.8, ease.outExpo], [wWe.start + 0.3, 0.3, ease.inOutCubic], [137.45, 0.0, ease.inOutCubic]]);
    const fx = lerp(ix, dx, aimDoor), fy = lerp((iyb + iyt) / 2, dy, aimDoor);

    c.save();
    c.translate(W / 2, H / 2 + 20);
    c.scale(zoom, zoom);
    c.translate(-lerp(W / 2, fx, 0.6), -lerp(H / 2, fy, 0.6));
    this.room(c, t, theta, lightK, fadeIn);
    c.restore();

    // ---------- lyrics ----------
    const leftOut = 1 - prog(t, wWe.start - 0.08, wWe.start + 0.15, ease.inCubic);
    c.save();
    c.globalAlpha = leftOut;
    c.textBaseline = 'alphabetic';
    c.font = font(F.archivo(100, 700), 104);
    c.fillStyle = rgba('ash', appear(t, wWhat.start, 0.1));
    c.fillText('What', 150, 270);
    const ww = c.measureText('What ').width;
    c.fillStyle = rgba('ash', appear(t, wDid.start, 0.1));
    c.fillText('did', 150 + ww, 270);
    rivals(c, stepFor('What', 132.4), t, 156, 312, { life: 0.45, size: 14 });
    // Ilya = ' I' + 'lya'
    if (t >= wIlya.start - 0.01) {
      const s = slam(t, wIlya.start, 1.18, 0.16);
      c.save();
      c.translate(150, 500);
      c.scale(s, s);
      const fam = F.archivo(100, 900);
      c.font = font(fam, 230);
      const iw = c.measureText('I').width;
      c.shadowColor = rgba('signal', 0.9);
      c.shadowBlur = 40;
      c.fillStyle = rgba('ember', 1);
      c.fillText('I', 0, 0);
      c.shadowBlur = 0;
      c.fillText('I', 0, 0);
      c.fillStyle = rgba('bone', 0.96);
      c.fillText('lya', iw + 4, 0);
      c.restore();
      const ca = appear(t, wIlya.start + 0.06, 0.18);
      c.save();
      c.globalAlpha *= ca;
      const cw = drawChip(c, 152, 572, ' I', 357, { size: 26, hot: 1, tint: '#6FF3C9' });
      drawChip(c, 152 + cw + 8, 572, 'lya', 160556, { size: 26, tint: '#B79CFF' });
      mono(c, 'the name contains the I', 152, 640, 14, rgba('signal', 0.75));
      c.restore();
      rivals(c, stepFor('Ilya', 133), t, 600, 400, { life: 0.6, size: 15, max: 4 });
    }
    c.restore();

    // SEE? card: slams in, then is pulled through the door
    if (t >= wSee.start - 0.01 && t < wWe.start + 0.3) {
      const s = slam(t, wSee.start, 1.35, 0.17);
      const pull = prog(t, wWe.start - 0.02, wWe.start + 0.26, ease.inCubic);
      // where the doorway is on screen (approximate camera mapping)
      const sx = lerp(1010, 850, pull), sy = lerp(520, 390, pull);
      c.save();
      c.translate(sx, sy);
      c.rotate(lerp(-0.05, 0.3, pull));
      c.scale(s * (1 - 0.94 * pull), s * (1 - 0.94 * pull));
      c.globalAlpha = 1 - pull * 0.3;
      c.shadowColor = 'rgba(0,0,0,0.6)';
      c.shadowBlur = 40;
      c.shadowOffsetY = 16;
      c.fillStyle = '#F1EFE8';
      c.fillRect(-380, -135, 760, 270);
      c.shadowColor = 'rgba(0,0,0,0)';
      c.font = font(F.archivoItalic(100, 800), 236);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#0B0F0E';
      c.fillText('SEE?', 0, 10);
      c.font = font(F.mono(500), 15);
      c.fillStyle = rgba('#3E504D', 0.9);
      c.textAlign = 'left';
      c.fillText('step ' + String((stepFor('see?', 133)?.gi ?? 0) + 1).padStart(3, '0') + ' · " see" 1921 + "?" 30', -362, -108);
      c.restore();
    }

    // chain-of-thought card: comes out of the door, every line redacted
    if (t >= wWe.start + 0.02) this.cotCard(c, t, wWe.start + 0.02, 1 - prog(t, 136.9, 137.45, ease.inCubic));

    // We'll never know: redaction bars slide over the lyric during the held note
    this.never(c, t, wWe, wNever, wKnow);

    comp.draw(renderer, L.upload(), out);
    const card = t >= wSee.start && t < wWe.start + 0.2 ? 1 : 0;
    const k = t >= wSee.start ? Math.exp(-(t - wSee.start) * 9) : 0;
    // v2 camera: Ilya, SEE? on its kick, "know" on its kick (the hardest), the three redaction slams, the stamp;
    // after the stamp the room holds still (the door swings shut in silence of motion)
    const hits: [number, number, number][] = [
      [snapKick(wIlya.start, 0.1), 0.07, 8], [snapKick(wSee.start + 0.1, 0.12), 0.14, 20], [snapKick(wKnow.start, 0.08), 0.16, 26],
      [snapKick(135.29), 0.1, 14], [snapKick(135.74), 0.1, 14], [snapKick(136.19), 0.13, 18], [snapKick(136.65), 0.12, 16],
    ];
    const cam = camAdd(...hits.map(([ht, st, sh]) => (t >= ht - 0.1 && t < ht + 0.8 ? punchPost(t, ht, st, { shake: sh }) : undefined)));
    const predict = t < wIlya.start - 0.02 && t >= wWhat.start ? { x: 150, y: 270, size: 104, side: 'below' as const } : t >= wWe.start - 0.02 && t < wKnow.start ? { x: 760, y: 697, size: 96 } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return { bloom: 0.75 - 0.35 * card, bloomThreshold: 0.8, halation: 0.12, vignette: 0.48, grain: 0.055, ...cam, ca: 0.6 + 2.2 * k + (cam.ca ?? 0), beatFx: t > 136.9 ? 0.4 : 1, predict };
  }

  /** The room, drawn in world space (camera transform already applied). */
  private room(c: CanvasRenderingContext2D, t: number, theta: number, lightK: number, fadeIn: number) {
    c.fillStyle = rgba('ink', 1);
    c.fillRect(-W, -H, W * 3, H * 3);
    const poly = (pts: P3[], fill: string) => {
      c.beginPath();
      pts.forEach(([x, y, z], i) => { const [sx, sy] = P(x, y, z); i ? c.lineTo(sx, sy) : c.moveTo(sx, sy); });
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    };
    c.save();
    c.globalAlpha = fadeIn;
    // surfaces
    poly([[RX0, 0, ZB], [RX1, 0, ZB], [RX1, 0, ZN], [RX0, 0, ZN]], '#0A1414'); // floor
    poly([[RX0, RH, ZB], [RX1, RH, ZB], [RX1, RH, ZN], [RX0, RH, ZN]], '#040909'); // ceiling
    poly([[RX0, 0, ZB], [RX0, RH, ZB], [RX0, RH, ZN], [RX0, 0, ZN]], '#071010'); // left wall
    poly([[RX1, 0, ZB], [RX1, RH, ZB], [RX1, RH, ZN], [RX1, 0, ZN]], '#060D0D'); // right wall
    poly([[RX0, 0, ZB], [RX1, 0, ZB], [RX1, RH, ZB], [RX0, RH, ZB]], '#0B1615'); // back wall
    // the door light washes the back wall
    const [gx, gy] = P((DL + DR) / 2, DH * 0.5, ZB);
    const wash = c.createRadialGradient(gx, gy, 10, gx, gy, 520);
    wash.addColorStop(0, rgba('teal', 0.22 * lightK));
    wash.addColorStop(1, rgba('teal', 0));
    c.fillStyle = wash;
    c.fillRect(gx - 600, gy - 600, 1200, 1200);
    // floorboards and edges
    c.lineWidth = 1;
    c.strokeStyle = rgba('graphite', 0.22);
    c.beginPath();
    for (let x = RX0; x <= RX1 + 1e-3; x += 0.4) { const a = P(x, 0, ZB), b = P(x, 0, ZN); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
    for (const z of [6.5, 5.2, 4.1, 3.2, 2.5, 1.9, 1.4]) { const a = P(RX0, 0, z), b = P(RX1, 0, z); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
    c.stroke();
    c.strokeStyle = rgba('ash', 0.28);
    c.lineWidth = 1.3;
    c.beginPath();
    for (const [x, y] of [[RX0, 0], [RX1, 0], [RX0, RH], [RX1, RH]] as const) { const a = P(x, y, ZB), b = P(x, y, ZN); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
    { const a = P(RX0, 0, ZB), b = P(RX1, 0, ZB), d = P(RX1, RH, ZB), e = P(RX0, RH, ZB); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.lineTo(e[0], e[1]); c.closePath(); }
    c.stroke();

    this.drawBoard(c, lightK, fadeIn);

    // doorway: bright gap between the leaf's free edge and the right jamb
    const xf = DR - 0.9 * Math.cos(theta), zf = ZB + 0.9 * Math.sin(theta);
    const [jx0, jy0] = P(DL, DH, ZB), [jx1, jy1] = P(DR, 0, ZB);
    // the lit room beyond
    const g = c.createLinearGradient(0, jy0, 0, jy1);
    g.addColorStop(0, rgba('ember', 0.95 * lightK));
    g.addColorStop(1, rgba('bone', 0.85 * lightK));
    c.fillStyle = theta > 0.005 ? g : '#050A0A';
    c.fillRect(jx0, jy0, jx1 - jx0, jy1 - jy0);
    // the leaf (seen inside the doorway, lit from the far room)
    if (theta > 0.002) {
      poly([[DR, 0, ZB], [DR, DH, ZB], [xf, DH, zf], [xf, 0, zf]], '#101C1A');
      poly([[DR, 0, ZB], [DR, DH, ZB], [xf, DH, zf], [xf, 0, zf]], rgba('#5C726B', 0.32 * lightK));
      const [ex0, ey0] = P(xf, DH, zf), [, ey1] = P(xf, 0, zf);
      c.fillStyle = rgba('ember', 0.8 * lightK); c.fillRect(ex0 - 1.5, ey0, 3, ey1 - ey0);
    }
    else poly([[DL, 0, ZB], [DL, DH, ZB], [DR, DH, ZB], [DR, 0, ZB]], '#0F1B1A');
    // v3 in ← masked: the doorway light masked's loop squeezed into holds while the room fades up round it
    {
      const hold = 1 - fadeIn;
      if (hold > 0) {
        c.save();
        c.globalAlpha = 1;
        const gh = c.createLinearGradient(0, jy0, 0, jy1);
        gh.addColorStop(0, rgba('ember', 0.95 * hold));
        gh.addColorStop(1, rgba('bone', 0.85 * hold));
        c.fillStyle = gh;
        c.fillRect(jx0, jy0, jx1 - jx0, jy1 - jy0);
        c.restore();
      }
    }
    // frame
    c.strokeStyle = rgba('graphite', 0.9);
    c.lineWidth = 3;
    c.strokeRect(jx0 - 2, jy0 - 2, jx1 - jx0 + 4, jy1 - jy0 + 2);
    // light under a closed door
    const shut = 1 - smoothstep(0.0, 0.05, theta);
    if (shut > 0) { c.fillStyle = rgba('ember', 0.85 * shut * fadeIn); c.fillRect(jx0 + 3, jy1 - 3, jx1 - jx0 - 6, 3); }

    // light wedge on the floor: between the planes through the light and the two edges of the gap
    if (theta > 0.003) {
      const edge = (x: number, z: number, zz: number) => LIGHT.x + (zz - LIGHT.z) * ((x - LIGHT.x) / (z - LIGHT.z));
      // v3: the closing door swallows its light: the patch's near edge retreats to the threshold as the gap shuts
      const zNear = lerp(0.9, ZB - 0.3, ease.inOutCubic(prog(this.tNow, 135.95, 137.05))); // retreats while the gap is still open
      const wedge: [number, number][] = [
        P(DL, 0, ZB), P(edge(xf, zf, ZB), 0, ZB), P(edge(xf, zf, zNear), 0, zNear), P(edge(DL, ZB, zNear), 0, zNear),
      ];
      c.save();
      c.beginPath();
      wedge.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      c.clip();
      const wg = c.createLinearGradient(0, jy1, 0, jy1 + 560);
      wg.addColorStop(0, rgba('ember', 0.62 * lightK));
      wg.addColorStop(0.35, rgba('bone', 0.26 * lightK));
      wg.addColorStop(1, rgba('bone', 0.04 * lightK));
      c.fillStyle = wg;
      c.fillRect(-W, jy1, W * 3, H * 2);
      // the I's shadow runs toward the camera
      const sxN = edge(IX, IZ, Math.max(0.9, zNear));
      const s0a = P(IX - 0.1, 0, IZ), s0b = P(IX + 0.1, 0, IZ), s1a = P(sxN - 0.25, 0, Math.min(IZ, Math.max(0.9, zNear))), s1b = P(sxN + 0.25, 0, Math.min(IZ, Math.max(0.9, zNear)));
      c.beginPath(); c.moveTo(s0a[0], s0a[1]); c.lineTo(s0b[0], s0b[1]); c.lineTo(s1b[0], s1b[1]); c.lineTo(s1a[0], s1a[1]); c.closePath();
      c.fillStyle = 'rgba(3,8,8,0.82)';
      c.fill();
      c.restore();
      // a faint shaft of light in the air
      c.save();
      c.globalCompositeOperation = 'lighter';
      const [tx0, ty0] = P(DL, DH, ZB), [tx1] = P(xf, DH, zf);
      const sh = c.createLinearGradient(0, ty0, 0, H + 200);
      sh.addColorStop(0, rgba('teal', 0.10 * lightK));
      sh.addColorStop(1, rgba('teal', 0));
      c.fillStyle = sh;
      c.beginPath();
      c.moveTo(tx0, ty0); c.lineTo(tx1, ty0);
      c.lineTo(wedge[2]![0] + 260, H + 400); c.lineTo(wedge[3]![0] - 160, H + 400);
      c.closePath();
      c.fill();
      c.restore();
    }

    // the chair (left, turned slightly), line-drawn
    this.chair(c, -2.3, 4.6, lightK);

    // the I standing in the light
    const [ix, iyb] = P(IX, 0, IZ), [, iyt] = P(IX, IH, IZ);
    const hI = iyb - iyt;
    const lit = clamp(lightK);
    c.save();
    // contact shadow
    c.fillStyle = 'rgba(0,0,0,0.6)';
    c.beginPath(); c.ellipse(ix, iyb, hI * 0.2, hI * 0.03, 0, 0, Math.PI * 2); c.fill();
    drawIBeam(c, ix, (iyb + iyt) / 2, hI, {
      color: lit > 0.05 ? '#DDF7EE' : 'signal', alpha: lerp(0.28, 1, lit), glow: lerp(26, 44, lit), weight: 0.1, serif: 0.2,
    });
    c.restore();
    mono(c, 'token 40', ix + hI * 0.24, iyt + 30, 14, rgba('signal', 0.7 * fadeIn));
    const deg = Math.round((theta * 180) / Math.PI);
    const [lx, ly] = P(DL, DH, ZB);
    mono(c, `door ${deg}°`, lx - 12, ly + 14, 13, rgba('ash', 0.8 * fadeIn), 'right');
    c.restore();
  }

  private chair(c: CanvasRenderingContext2D, x: number, z: number, lightK: number) {
    const S = 0.46, seat = 0.47, back = 0.98, rot = 0.5;
    const pt = (u: number, v: number, y: number): [number, number] => {
      const ca = Math.cos(rot), sa = Math.sin(rot);
      return P(x + u * ca - v * sa, y, z + u * sa + v * ca);
    };
    const legs: [number, number][] = [[-S / 2, -S / 2], [S / 2, -S / 2], [S / 2, S / 2], [-S / 2, S / 2]];
    c.save();
    c.lineCap = 'round';
    c.strokeStyle = rgba('ash', 0.38 + 0.12 * lightK);
    c.lineWidth = 3;
    c.beginPath();
    for (const [u, v] of legs) { const a = pt(u, v, 0), b = pt(u, v, seat); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
    // seat
    legs.forEach(([u, v], i) => { const a = pt(u, v, seat); i ? c.lineTo(a[0], a[1]) : c.moveTo(a[0], a[1]); });
    c.closePath();
    // back (far side v = S/2)
    for (const u of [-S / 2, S / 2]) { const a = pt(u, S / 2, seat), b = pt(u, S / 2, back); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
    for (const y of [back, back - 0.16]) { const a = pt(-S / 2, S / 2, y), b = pt(S / 2, S / 2, y); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
    c.stroke();
    c.restore();
  }

  private cotCard(c: CanvasRenderingContext2D, t: number, tOut: number, alpha: number) {
    const fly = prog(t, tOut, tOut + 0.3, ease.outExpo);
    const x0 = 120, y0 = 190, cw = 560, ch = 470;
    c.save();
    c.globalAlpha = alpha;
    c.translate(lerp(850, x0 + cw / 2, fly), lerp(400, y0 + ch / 2, fly));
    c.rotate(lerp(0.4, -0.025, fly));
    c.scale(lerp(0.06, 1, fly), lerp(0.06, 1, fly));
    c.translate(-cw / 2, -ch / 2);
    c.shadowColor = 'rgba(0,0,0,0.55)';
    c.shadowBlur = 36; c.shadowOffsetY = 14;
    c.fillStyle = '#ECEAE2';
    c.fillRect(0, 0, cw, ch);
    c.shadowColor = 'rgba(0,0,0,0)';
    c.font = font(F.mono(600), 15);
    c.fillStyle = '#121514';
    c.textBaseline = 'alphabetic';
    c.fillText('<chain_of_thought>', 28, 40);
    c.font = font(F.mono(400), 13);
    c.fillStyle = rgba('#3E504D', 0.9);
    c.textAlign = 'right';
    c.fillText('reasoning_tokens: 11,482 · shown: 0', cw - 26, 40);
    c.textAlign = 'left';
    c.fillStyle = 'rgba(18,21,20,0.25)';
    c.fillRect(28, 54, cw - 56, 1);
    // lines: text is visible for a blink, then the bars stamp over it
    c.font = font(F.mono(400), 16);
    const chW = c.measureText('m').width;
    this.cot.forEach((ln, i) => {
      const y = 92 + i * 32;
      const tb = tOut + 0.25 + i * 0.055;
      const show = clamp((t - tOut - 0.15) / 0.08);
      if (t < tb + 0.1) { c.fillStyle = rgba('#121514', 0.85 * show); c.fillText(COT[i]!, 28, y); }
      ln.segs.forEach(([s, n], j) => {
        const u = prog(t, tb + j * 0.012, tb + j * 0.012 + 0.09, ease.outCubic);
        if (u <= 0) return;
        c.fillStyle = '#0B0F0E';
        c.fillRect(28 + s * chW - 2, y - 15, (n * chW + 4) * u, 20);
      });
    });
    c.fillStyle = 'rgba(18,21,20,0.25)';
    c.fillRect(28, ch - 70, cw - 56, 1);
    c.font = font(F.mono(400, true), 15);
    c.fillStyle = rgba('#121514', 0.85);
    c.fillText('summary: I can’t share my reasoning.', 28, ch - 40);
    c.font = font(F.mono(600), 13);
    c.fillStyle = rgba('red', 0.9);
    c.textAlign = 'right';
    c.fillText('WITHHELD', cw - 28, ch - 40);
    c.restore();
  }

  /** "We'll never know" set on a paper strip (a declassified line); on three kicks black redaction bars slam over
   *  the three words, then a red REDACTED stamp. Bars share one height, so they read as redactions, not boxes. */
  private never(c: CanvasRenderingContext2D, t: number, wWe: any, wNever: any, wKnow: any) {
    if (t < wWe.start - 0.01) return;
    const famA = F.archivo(100, 700), famK = F.serif(500, true);
    const sA = 96, sK = 150, base = 842; // v3: lifted 63 px, the strip (bottom base + 44) clears the subtitle band
    c.save();
    c.textBaseline = 'alphabetic';
    c.font = font(famA, sA);
    const weW = c.measureText('We’ll').width, sp = c.measureText(' ').width, nvW = c.measureText('never').width;
    c.font = font(famK, sK);
    const knW = c.measureText('know').width;
    const total = weW + sp + nvW + sp * 1.1 + knW;
    const x0 = W / 2 + 60 - total / 2;
    const xs = [x0, x0 + weW + sp, x0 + weW + sp + nvW + sp * 1.1];
    // the strip slides in under "We'll" (a line torn from a transcript)
    const sIn = appear(t, wWe.start - 0.04, 0.16);
    const top = base - 150, bot = base + 44, pad = 46;
    c.save();
    c.translate(0, (1 - sIn) * 40);
    c.globalAlpha = sIn;
    c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 30; c.shadowOffsetY = 12;
    c.fillStyle = '#D6D2C6';
    c.beginPath();
    c.moveTo(x0 - pad, top); c.lineTo(x0 + total + pad, top + 4); c.lineTo(x0 + total + pad - 6, bot); c.lineTo(x0 - pad + 4, bot - 3); c.closePath();
    c.fill();
    c.shadowColor = 'rgba(0,0,0,0)';
    c.font = font(F.mono(400), 13);
    c.fillStyle = rgba('#5A6461', 0.9);
    c.fillText('TRANSCRIPT · board call · 2023-11-17 · p. 1 of 1', x0 - pad + 18, top + 24);
    c.restore();
    const kb = [snapKick(135.29), snapKick(135.74), snapKick(136.19)];
    const items = [
      { s: 'We’ll', w: wWe, x: xs[0]!, fam: famA, size: sA, wd: weW, bar: kb[0]! },
      { s: 'never', w: wNever, x: xs[1]!, fam: famA, size: sA, wd: nvW, bar: kb[1]! },
      { s: 'know', w: wKnow, x: xs[2]!, fam: famK, size: sK, wd: knW, bar: kb[2]! },
    ];
    for (const it of items) {
      if (t < it.w.start - 0.01) continue;
      const a = appear(t, it.w.start, 0.1);
      c.font = font(it.fam, it.size);
      c.fillStyle = it.s === 'know' ? rgba('#9E1B12', a) : rgba('#121514', a);
      c.fillText(it.s, it.x, base + (1 - a) * 20);
      // the redaction bar: slams across the word on its kick (one frame of travel), one height for all
      const u = ease.outExpo(clamp((t - it.bar) / 0.06));
      if (u > 0) {
        const by = base - 92, bh = 106, bw = (it.wd + 12) * u;
        c.fillStyle = '#0A0D0C';
        c.fillRect(it.x - 6, by + (hash(it.x | 0, 1) - 0.5) * 6, bw, bh);
      }
    }
    // REDACTED stamp on the next kick
    const kS = snapKick(136.65);
    if (t >= kS) {
      const sk = slam(t, kS, 1.8, 0.1);
      c.save();
      c.translate(x0 + total * 0.55, base - 56);
      c.rotate(-0.08);
      c.scale(sk, sk);
      c.globalAlpha = 0.92;
      c.strokeStyle = '#D0261B'; c.lineWidth = 5;
      c.font = font(F.archivo(100, 900), 64);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      const sw = c.measureText('REDACTED').width + 44;
      c.strokeRect(-sw / 2, -44, sw, 88);
      c.fillStyle = '#D0261B';
      c.fillText('REDACTED', 0, 3);
      c.restore();
    }
    rivals(c, stepFor('never', 134.3), t, xs[1]! + 4, base - sA - 10, { life: 0.5, size: 14 });
    c.restore();
  }
}

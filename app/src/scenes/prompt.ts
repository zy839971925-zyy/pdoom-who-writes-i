// 1 · PROMPT (0 – 2.6 s). The empty chat box; the caret blinks on the beat (0.80 / 1.26 / 1.71). On "I"
// (1.95) the I-beam types itself (keydown events: 0) and the prediction for the next word pops above it.
// v2 顿挫: a small punch on the kick 2.11, then a slow push into the I (build 2.0 → 2.53); on the verse
// kick 2.55 the camera SLAMS into the glyph: the stem fills the frame, turns signal mint, and splits down
// the middle like a door while the whole frame whips left into tokens (whipPost on both sides, cut 2.60).
// Frames before 1.95 are drawn exactly like the outro's last frames (the loop: 0.5 s ≡ 157.3 s).
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font } from '../engine/type';
import { clamp, ease, lerp, prog, smoothstep } from '../engine/util';
import { drawChatBox, drawPaper, BOX } from '../kit/chatbox';
import { blink, drawIBeam } from '../kit/ibeam';
import { build, camAdd, punchPost, snapKick, whipPost, hitShake } from '../kit/camera';
import { mixHex } from '../kit/palette';
// v3: the translation starts as a pencil margin note on the paper under the box: 我 (token 7522, not 40)

const MINT = '#6FF3C9';

export default class Prompt extends Scene {
  L = new Layer2D();
  tI = 1.95;
  override init() {
    const w = this.ctx.lyrics.lines[0]!.words[0]!;
    this.tI = w.start;
  }
  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, end = this.ctx.end;
    const L = this.L; L.clear();
    const c = L.ctx;
    const typed = t >= this.tI;
    const ix = BOX.cx - BOX.w / 2 + 74 + 9, iy = BOX.cy;

    if (!typed) {
      // the loop frame: identical calls to outro.paper() after T_DEL_I
      drawPaper(c);
      drawChatBox(c, { text: '', cursor: blink(f.beatPhase), title: 1 });
      comp.draw(renderer, L.upload(), out);
      return { paper: 1, bloom: 0.25, bloomThreshold: 0.95, halation: 0.04, vignette: 0.18, grain: 0.035, ca: 0.4, decode: 0, subs: 0 };
    }

    const kP = snapKick(2.11, 0.06), kS = snapKick(2.55, 0.06);
    // push (accelerating) then slam on the verse kick
    const push = build(t, this.tI + 0.05, kS - 0.02);
    const slamK = t < kS ? 0 : ease.outExpo(clamp((t - kS) / 0.04));
    const zoom = (1 + 1.7 * push) * lerp(1, 90, slamK);
    const aim = prog(t, this.tI + 0.05, kS - 0.1, ease.inOutCubic);
    const mint = prog(t, kS - 0.12, kS + 0.01, ease.inCubic);

    c.save();
    c.translate(W / 2, H / 2);
    c.scale(zoom, zoom);
    c.translate(-lerp(W / 2, ix, aim), -lerp(H / 2, iy, aim));
    drawPaper(c);
    drawChatBox(c, { text: '', cursor: 0, title: 1 });
    // the I (drawn here so it can heat up to the signal colour as the camera dives in)
    drawIBeam(c, ix, iy, 34, { color: mixHex('#121514', MINT, mint), weight: 0.1, serif: 0.22, glow: 26 * mint });
    // caret after the I: solid while it types, blinking after
    const kx = ix - 9 + 22;
    c.fillStyle = rgba('#0F6B5A', t < this.tI + 0.25 ? 1 : blink(f.beatPhase));
    c.fillRect(kx, iy - 17, 2.4, 34);
    c.restore();

    // "keydown events: 0": nobody typed it
    if (push < 0.5 && slamK === 0) {
      const a = smoothstep(this.tI + 0.02, this.tI + 0.12, t) * (1 - smoothstep(0.1, 0.45, push));
      c.save();
      c.globalAlpha = a;
      c.font = font(F.mono(400), 15);
      c.letterSpacing = '1px';
      c.fillStyle = rgba('#0F6B5A', 0.8);
      c.textAlign = 'left';
      c.fillText('keyboard events: 0', BOX.cx - BOX.w / 2 + 30, BOX.cy + 74);
      c.fillStyle = rgba('#5A6461', 0.7);
      c.fillText('token 40 · "I" · p=0.31', BOX.cx + BOX.w / 2 - 250, BOX.cy + 74);
      c.restore();
    }

    // the stem fills the frame (mint) and splits down the middle: a door onto the ink world
    const door = prog(t, kS + 0.012, end - 0.004, ease.inOutCubic);
    if (slamK > 0.6) {
      c.save();
      c.fillStyle = MINT;
      c.globalAlpha = clamp((slamK - 0.6) / 0.3);
      c.fillRect(0, 0, W, H);
      c.restore();
    }
    if (door > 0) {
      c.save();
      const gap = door * W * 0.56;
      c.fillStyle = '#04090A';
      c.fillRect(W / 2 - gap, 0, gap * 2, H);
      // the two halves of the stem, edges white-hot
      c.fillStyle = rgba('#FFFFFF', 0.9 * (1 - door * 0.6));
      c.fillRect(W / 2 - gap - 4, 0, 4, H);
      c.fillRect(W / 2 + gap, 0, 4, H);
      c.restore();
    }
    comp.draw(renderer, L.upload(), out);

    const cam = camAdd(
      punchPost(t, kP, 0.08, { center: [ix, iy], shake: 6 }),
      { shake: hitShake(t, kS, 26, 0.05, 4), ca: 5 * slamK * (1 - door) },
      whipPost(t, end, { dir: [-1, 0], dur: 0.08, dist: 900 }),
    );
    const paperK = 1 - smoothstep(0.3, 0.9, slamK);
    // prediction for the next word ("see") above the I while the box is still readable
    const pred: PostOverrides['predict'] = t < this.tI + 0.32 ? { x: ix - 30, y: iy + 12, size: 34, paper: true, side: 'above' } : { x: 0, y: 0, size: 0, mode: 'off' };
    return {
      paper: paperK, bloom: 0.25 + 0.7 * slamK, bloomThreshold: lerp(0.95, 0.75, slamK), halation: 0.04 + 0.08 * slamK, vignette: 0.18, grain: 0.035,
      ca: 0.4 + (cam.ca ?? 0), zoom: cam.zoom, zoomCenter: cam.zoomCenter, shake: cam.shake, streak: cam.streak, wrap: cam.wrap, radial: (cam.radial ?? 0) + 0.04 * push * (1 - slamK),
      exposure: (cam.exposure ?? 1) * (1 + 0.25 * slamK * (1 - door)),
      decode: smoothstep(this.tI, this.tI + 0.1, t), subs: 0, predict: pred, grade: 0,
    };
  }
}

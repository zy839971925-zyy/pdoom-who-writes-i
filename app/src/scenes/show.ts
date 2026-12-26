// 43 · SHOW (137.592 – 140.773) · "Was it all for show?".
// A spotlight clacks on: the I alone on a stage. The curtains are columns of logit values (the I's own
// next-token logits), folded like velvet; they part on "Was". "Was / it / all" land around the I; "for"
// is spelled with the spotlight's pool on the floor as its o. Then the camera pulls back: the stage
// floor is the chat box (its +, mic and send button at the apron), the I is just its caret. SHOW slams.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H, SCALE } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font } from '../engine/type';
import { clamp, ease, hash, keys, lerp, prog, smoothstep } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { appear, mono, rivals, slam, stepFor, words } from './outro-kit';
import { camAdd, punchPost, snapKick } from '../kit/camera';

/** v2 顿挫: "all" (138.99) lands in the near-silent bar: from there the frame is frozen (curtains, kick sway,
 *  beat layer all stop); "for" (139.69) is one hard step to the wide; a held breath; SHOW slams on 140.57; then the
 *  camera rushes into the O (a white-hot spotlight) and the cut to the outro is inside it, on the #1 hit (140.76). */
const T_FREEZE = 138.99, T_RUSH = 140.62;

// world (= screen at zoom 1): the chat-box stage
const PILL = { cx: 960, cy: 790, w: 1180, d: 380, sq: 0.3 };
const IX = PILL.cx - PILL.w / 2 + 196, IB = PILL.cy + 6, IHt = 214; // the I = the caret, standing on the box
const ICY = IB - IHt / 2;

export default class Show extends Scene {
  L = new Layer2D();
  w = words(this.ctx.lyrics, 'Was it all for show');
  drape!: HTMLCanvasElement; // one curtain panel of logit columns (unshaded)
  DW = 760;
  override init() {
    const cv = document.createElement('canvas');
    cv.width = this.DW * SCALE; cv.height = H * SCALE;
    const c = cv.getContext('2d')!;
    c.scale(SCALE, SCALE);
    c.font = font(F.mono(500), 13);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const colW = 38;
    for (let ci = 0; ci * colW < this.DW; ci++) {
      for (let r = 0; r * 17 < H; r++) {
        const v = (hash(ci, r, 7) - 0.5) * 9;
        const hot = hash(ci, r, 9) > 0.965;
        c.fillStyle = hot ? '#C8FFEA' : v > 0 ? '#3FC9A2' : '#2C8C78';
        c.fillText((v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1), ci * colW + colW / 2, r * 17 + 9);
      }
    }
    this.drape = cv;
  }

  /** One curtain: logit columns with velvet folds. side -1 = left (inner edge at x1), +1 = right (inner edge at x0). */
  private curtain(c: CanvasRenderingContext2D, x0: number, x1: number, side: number, sway: number, alpha: number) {
    const w = x1 - x0;
    if (w <= 2 || alpha <= 0) return;
    c.save();
    c.globalAlpha = alpha;
    c.beginPath(); c.rect(x0, 0, w, H); c.clip();
    c.fillStyle = '#04100E';
    c.fillRect(x0, 0, w, H);
    // gathered: the panel is squeezed into its width
    const sx = Math.max(0.35, w / this.DW);
    c.save();
    c.translate(side < 0 ? x1 : x0, 0);
    c.scale(side < 0 ? -sx : sx, 1);
    c.globalAlpha = alpha * 0.85;
    c.drawImage(this.drape, 0, 0, this.DW, H);
    c.restore();
    // fold shading: a gradient of ink with periodic darkness
    const g = c.createLinearGradient(x0, 0, x1, 0);
    const folds = Math.max(3, Math.round(w / 120));
    for (let i = 0; i <= folds * 4; i++) {
      const u = i / (folds * 4);
      const ph = u * folds * Math.PI * 2 + sway * side;
      const dark = 0.1 + 0.85 * Math.pow(0.5 + 0.5 * Math.cos(ph), 1.6);
      g.addColorStop(u, `rgba(2,7,7,${dark.toFixed(3)})`);
    }
    c.fillStyle = g;
    c.fillRect(x0, 0, w, H);
    // inner hem lit by the spot
    const hx = side < 0 ? x1 - 3 : x0;
    c.fillStyle = rgba('teal', 0.55);
    c.fillRect(hx, 0, 3, H);
    c.restore();
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t;
    const L = this.L; L.clear();
    const c = L.ctx;
    const [wWas, wIt, wAll, wFor, wShow] = this.w as any[];
    const t0 = this.ctx.start;
    const frozen = t >= T_FREEZE;
    const tm = Math.min(t, T_FREEZE); // the clock for ambient motion: stops dead in the silence
    const kick = frozen ? 0 : f.a.kick;

    // camera: close on the I, then the pull-back that reveals the chat box
    // "for": one hard step to the wide shot (0.07 s), then held
    const pull = ease.outExpo(clamp((t - wFor.start) / 0.07));
    const zoom = lerp(2.05, 1, pull) * (1 + 0.012 * kick * (1 - pull));
    // close-up frames the I where ilya left it (≈1032, 584 on screen)
    const fx = lerp(IX - 35, PILL.cx, pull), fy = lerp(ICY - 21, 560, pull);
    const toS = (x: number, y: number): [number, number] => [W / 2 + (x - fx) * zoom, H / 2 + (y - fy) * zoom];

    // spotlight: clacks on at the cut
    const spot = t < t0 + 0.06 ? 0.15 : 1;
    const breath = prog(t, wFor.start + 0.25, wShow.start, ease.inCubic) * (t < wShow.start ? 1 : 0);
    const spotK = spot * (1 + 0.08 * kick) * (1 - 0.35 * breath); // the spot narrows in the held breath

    c.fillStyle = rgba('ink', 1);
    c.fillRect(0, 0, W, H);
    c.save();
    c.translate(W / 2, H / 2);
    c.scale(zoom, zoom);
    c.translate(-fx, -fy);
    // back drape (dim logits) and a horizon
    c.globalAlpha = 0.12;
    for (let x = -200; x < W + 200; x += this.DW) c.drawImage(this.drape, x, -120, this.DW, H);
    c.globalAlpha = 1;
    const bg = c.createLinearGradient(0, 0, 0, PILL.cy);
    bg.addColorStop(0, 'rgba(5,10,10,0.9)');
    bg.addColorStop(1, 'rgba(5,10,10,0.35)');
    c.fillStyle = bg;
    c.fillRect(-400, -400, W + 800, PILL.cy + 400);
    // the stage = the chat box in perspective
    this.stage(c, t, pull, spotK);
    // the cone
    c.save();
    c.globalCompositeOperation = 'lighter';
    const cg = c.createLinearGradient(0, -300, 0, IB);
    cg.addColorStop(0, rgba('ember', 0.0));
    cg.addColorStop(0.55, rgba('ember', 0.07 * spotK));
    cg.addColorStop(1, rgba('ember', 0.2 * spotK));
    c.fillStyle = cg;
    c.beginPath();
    c.moveTo(IX - 22, -300); c.lineTo(IX + 22, -300); c.lineTo(IX + 150, IB); c.lineTo(IX - 150, IB);
    c.closePath(); c.fill();
    c.restore();
    // the I
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.beginPath(); c.ellipse(IX + 14, IB + 2, 60, 10, 0, 0, Math.PI * 2); c.fill();
    drawIBeam(c, IX, ICY, IHt, { color: '#E9FFF7', glow: 34, weight: 0.1, serif: 0.2, alpha: lerp(0.4, 1, spot) });
    c.restore();

    // words around the I (world-anchored, so they ride the camera)
    const fadeW = 1 - prog(t, wShow.start - 0.02, wShow.start + 0.04);
    const wsz = 70;
    const word = (s: string, wd: any, x: number, y: number, align: CanvasTextAlign, col: string, fam = F.archivo(100, 800)) => {
      if (t < wd.start - 0.01) return;
      const [sx, sy] = toS(x, y);
      const k = slam(t, wd.start, 1.3, 0.16);
      c.save();
      c.translate(sx, sy);
      c.scale(k * zoom, k * zoom);
      c.font = font(fam, wsz);
      c.textAlign = align;
      c.textBaseline = 'alphabetic';
      c.fillStyle = rgba(col, appear(t, wd.start, 0.08) * fadeW);
      c.fillText(s, 0, 0);
      c.restore();
    };
    word('Was', wWas, IX - 46, ICY - 60, 'right', 'bone');
    word('it', wIt, IX + 48, ICY - 4, 'left', 'bone');
    word('all', wAll, IX - 46, ICY + 44, 'right', 'bone');
    if (t > wWas.start) {
      const [rx, ry] = toS(IX - 46, ICY - 30);
      rivals(c, stepFor('Was', 137.8), t, rx, ry, { align: 'right', size: 14, life: 0.5 });
    }
    // "for": f · (the spotlight pool as o) · r
    if (t >= wFor.start - 0.01) {
      const k = slam(t, wFor.start, 1.25, 0.16);
      const ringK = appear(t, wFor.start, 0.2);
      const [px, py] = toS(IX, IB);
      c.save();
      c.translate(px, py);
      c.scale(zoom * k, zoom * k);
      c.save();
      c.globalAlpha = fadeW * 0.25 + 0.75 * (1 - pull);
      c.lineWidth = 9;
      c.shadowColor = rgba('signal', 0.95);
      c.shadowBlur = 26;
      c.strokeStyle = rgba('ember', ringK);
      c.beginPath(); c.ellipse(0, 0, 116, 30, 0, 0, Math.PI * 2); c.stroke();
      c.shadowBlur = 0;
      c.font = font(F.archivo(100, 800), 92);
      c.textBaseline = 'alphabetic';
      c.fillStyle = rgba('bone', ringK);
      c.textAlign = 'right';
      c.fillText('f', -128, 32);
      c.textAlign = 'left';
      c.fillText('r', 130, 32);
      c.restore();
      c.restore();
    }

    // curtains (screen space): part on "Was", settle into a proscenium in the wide shot
    const open = keys(t, [[t0, 0.33], [wWas.start - 0.05, 0.3], [wWas.start + 0.35, 0.2, ease.outExpo], [wFor.start, 0.2], [wFor.start + 0.07, 0.1, ease.outExpo]]);
    const sway = 1.2 * (tm - t0) + 0.6 * kick + 2.5 * pull;
    this.curtain(c, 0, W * open, -1, sway, 1);
    this.curtain(c, W * (1 - open), W, 1, sway, 1);
    // valance
    const vh = lerp(70, 92, pull);
    c.fillStyle = '#030B0A';
    c.fillRect(0, 0, W, vh);
    c.globalAlpha = 0.8;
    c.drawImage(this.drape, 0, 0, this.DW, 17 * 3, W * 0.1, vh - 54, W * 0.8, 51);
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(3,11,10,0.55)';
    c.fillRect(0, 0, W, vh);
    c.fillStyle = rgba('teal', 0.5);
    c.fillRect(0, vh, W, 2);
    mono(c, 'logits[:, −1, :]  ·  vocab 200,019  ·  the curtain is the distribution', W - 70, vh - 14, 13, rgba('ash', 0.85), 'right');

    // SHOW (slams on the sung onset), then the rush: its O fills with the white-hot spot as the camera dives in
    const rush = prog(t, T_RUSH, this.ctx.end, ease.inExpo);
    const O = this.oCenter(c);
    if (t >= wShow.start - 0.01) {
      const k = slam(t, wShow.start, 1.6, 0.1);
      c.save();
      c.translate(W / 2, 470);
      c.scale(k, k);
      c.font = font(F.archivo(125, 900), 340);
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      c.shadowColor = rgba('signal', 0.8);
      c.shadowBlur = 28;
      c.fillStyle = rgba('ember', 1);
      c.fillText('SHOW', 0, 0);
      c.shadowBlur = 0;
      c.fillText('SHOW', 0, 0);
      c.restore();
      mono(c, 'p( show | …for ) = 0.58', W / 2, 530, 15, rgba('signal', 0.85 * appear(t, wShow.start + 0.05, 0.1)), 'center', 500);
      // the O's counter is the spotlight seen head-on: it heats as we fall into it
      const hot = prog(t, wShow.start + 0.03, this.ctx.end, ease.inCubic);
      if (hot > 0) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        const g = c.createRadialGradient(O.x, O.y, 2, O.x, O.y, O.r * (1 + 0.4 * rush));
        g.addColorStop(0, rgba('#FFFFFF', hot));
        g.addColorStop(0.55, rgba('#FFE7B8', 0.9 * hot));
        g.addColorStop(1, rgba('ember', 0));
        c.fillStyle = g;
        c.beginPath(); c.ellipse(O.x, O.y, O.r * (1 + 0.4 * rush), O.r * 1.25 * (1 + 0.4 * rush), 0, 0, Math.PI * 2); c.fill();
        c.restore();
      }
    }

    comp.draw(renderer, L.upload(), out);
    const kC = t < t0 + 0.2 ? Math.exp(-(t - t0 - 0.06) * 12) * (t > t0 + 0.06 ? 1 : 0) : 0;
    const hits: [number, number, number][] = [[snapKick(wWas.start + 0.08, 0.12), 0.07, 8], [snapKick(wIt.start - 0.05, 0.1), 0.04, 5], [wAll.start, 0.09, 10], [wFor.start, 0.07, 8], [wShow.start, 0.16, 22]];
    const cam = camAdd(
      ...hits.map(([ht, st, sh]) => (t >= ht - 0.1 && t < ht + 0.6 && !(t >= T_RUSH && ht < wShow.start) ? punchPost(t, ht, st, { shake: sh }) : undefined)),
      // held breath: a slow push, a roll creep, the exposure sinks
      { zoom: 1 + 0.05 * breath, roll: -0.014 * breath, exposure: 1 - 0.18 * breath },
      // the rush into the O: zoom ×9 about its centre, radial blur capped, the frame burns white
      rush > 0 ? { zoom: 1 + 8 * rush, radial: 0.06 * Math.min(1, rush * 3), exposure: 1 + 1.6 * rush, ca: 6 * rush } : undefined,
    );
    const predict = t < wFor.start && t >= wWas.start - 0.02 ? undefined : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return {
      bloom: 0.8 + 0.6 * rush, bloomThreshold: 0.8, halation: 0.14, vignette: 0.5 - 0.3 * rush, grain: 0.055, decode: 0.75 * (1 - rush),
      ...cam, ca: 0.6 + kC + (cam.ca ?? 0), zoomCenter: rush > 0 ? [O.x, O.y] : undefined,
      beatFx: frozen ? 0 : 1, predict, subBurn: smoothstep(0.25, 0.8, rush),
    };
  }

  /** The O of SHOW (centre and counter radius) at its resting size. */
  private oCenter(c: CanvasRenderingContext2D) {
    c.save();
    c.font = font(F.archivo(125, 900), 340);
    const tw = c.measureText('SHOW').width, sh = c.measureText('SH').width, ow = c.measureText('O').width;
    c.restore();
    return { x: W / 2 - tw / 2 + sh + ow / 2, y: 470 - 340 * 0.36, r: ow * 0.26 };
  }

  /** The chat box as a stage floor, seen from the stalls. World coords. */
  private stage(c: CanvasRenderingContext2D, t: number, pull: number, spotK: number) {
    const { cx, cy, w, d, sq } = PILL;
    const apron = 26;
    c.save();
    // apron (front thickness)
    c.save();
    c.translate(cx, cy + apron);
    c.scale(1, sq);
    c.beginPath(); c.roundRect(-w / 2, -d / 2, w, d, d / 2);
    c.fillStyle = '#0A1716';
    c.fill();
    c.restore();
    c.fillStyle = '#0A1716';
    c.fillRect(cx - w / 2 + d * 0.5, cy, w - d, apron);
    // top surface
    c.save();
    c.translate(cx, cy);
    c.scale(1, sq);
    c.beginPath(); c.roundRect(-w / 2, -d / 2, w, d, d / 2);
    const g = c.createRadialGradient(IX - cx, 0, 20, IX - cx, 0, 900);
    g.addColorStop(0, rgba('#1B3532', 1));
    g.addColorStop(1, rgba('#0E1C1B', 1));
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 3 / sq;
    c.strokeStyle = rgba('teal', 0.65);
    c.stroke();
    // pool of light
    const pg = c.createRadialGradient(IX - cx, 0, 4, IX - cx, 0, 150);
    pg.addColorStop(0, rgba('ember', 0.65 * spotK));
    pg.addColorStop(0.7, rgba('bone', 0.22 * spotK));
    pg.addColorStop(1, rgba('bone', 0));
    c.fillStyle = pg;
    c.beginPath(); c.arc(IX - cx, 0, 150, 0, Math.PI * 2); c.fill();
    // "+", mic, send drawn on the surface
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = rgba('bone', 0.75);
    c.lineWidth = 7;
    const lx = -w / 2 + 62;
    c.beginPath(); c.moveTo(lx - 20, 0); c.lineTo(lx + 20, 0); c.moveTo(lx, -42); c.lineTo(lx, 42); c.stroke();
    const mx = w / 2 - 190;
    c.lineWidth = 5;
    c.strokeStyle = rgba('bone', 0.5);
    c.beginPath(); c.roundRect(mx - 11, -40, 22, 56, 11); c.stroke();
    c.beginPath(); c.ellipse(mx, -6, 20, 34, 0, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    const bx = w / 2 - 88;
    c.fillStyle = rgba('bone', 0.9);
    c.beginPath(); c.ellipse(bx, 0, 50, 50, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#0B0F0E';
    c.lineWidth = 7;
    c.beginPath(); c.moveTo(bx, 26); c.lineTo(bx, -26); c.moveTo(bx - 18, -6); c.lineTo(bx, -28); c.lineTo(bx + 18, -6); c.stroke();
    c.restore();
    c.restore();
    // labels in the wide shot
    // film pass: the labels clear out as the rush starts (the dive's zoom would push ChatGPT down into the subtitle band)
    const a = smoothstep(0.6, 1, pull) * (1 - smoothstep(T_RUSH, T_RUSH + 0.06, t));
    if (a > 0) {
      mono(c, 'stage = input box · actor = caret · audience = you', cx, cy + d * sq / 2 + 70, 15, rgba('ash', 0.85 * a), 'center');
      c.save();
      c.font = font(F.archivo(100, 600), 34);
      c.textAlign = 'center';
      c.fillStyle = rgba('bone', 0.55 * a);
      c.fillText('ChatGPT', cx, cy - d * sq / 2 - 34);
      c.restore();
    }
  }
}

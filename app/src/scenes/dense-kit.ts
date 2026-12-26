// v3 (WP-7) shared pieces of DENSE: the parameter brick (also drawn by stack's out-morph so "No." hands its I to
// the brick), the attention-mask planes that replace v2's chain-link fences (geometric truncation boundaries:
// planes of −∞ cells), and the cell burst of the last plane toward the lens (continued by gpus over the cut).
// Canvas2D only, pure functions of t.
import { rgba } from '../engine/palette';
import { F, font } from '../engine/type';
import { W, H } from '../engine/gl';
import { clamp, ease, hash, prog, smoothstep } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';

const CORPUS = (' the of and to in I a is that for it as was with be by on not he this are or his from at which but have an they you were her she there one all we their can has more when will would who so no if out up what said about into than them its time only could new these two may first then do any like my now over such our man me even most made after also did many before must through back years where much your way well down should because each just those people how too little state good very make world still own see men work long here get both between life being under never day same another know while last might us great old year off come since against go came right used take three').split(' ');
export { CORPUS };

const ROWS: string[] = [];
for (let i = 0; i < 64; i++) {
  let s = '';
  for (let j = 0; j < 60; j++) s += CORPUS[Math.floor(hash(i, j, 3) * CORPUS.length)] + ' ';
  ROWS.push(s);
}

/** tokens per parameter for a 0..1 compression (20 → 1,875) */
export const ratioOf = (dens: number) => 20 * Math.pow(93.75, dens);

/** The 4×4 parameter brick filled with rows of training tokens, the I at its core. `alpha` fades the cells (the I stays). */
export function drawBrick(c: CanvasRenderingContext2D, cx: number, cy: number, side: number, dens: number, heat: number, o: { alpha?: number; iAlpha?: number } = {}) {
  const n = 4, gap = side * 0.03, cs = (side - gap * (n - 1)) / n;
  const k = Math.max(2, Math.sqrt(ratioOf(dens)));
  const rowsN = Math.min(48, Math.round(k));
  const fs = (cs / rowsN) * 0.98;
  const A = o.alpha ?? 1;
  c.save();
  if (A > 0.005) {
    c.globalAlpha *= A;
    c.shadowColor = rgba('signal', 0.6 * heat);
    c.shadowBlur = 60 * heat;
    c.fillStyle = rgba('ink2', 1);
    c.fillRect(cx - side / 2, cy - side / 2, side, side);
    c.shadowBlur = 0;
    c.textBaseline = 'top';
    c.font = font(F.mono(500), fs);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = cx - side / 2 + i * (cs + gap), y = cy - side / 2 + j * (cs + gap);
      c.fillStyle = rgba('blood', 0.35 + 0.65 * dens);
      c.fillRect(x, y, cs, cs);
      c.save();
      c.beginPath(); c.rect(x, y, cs, cs); c.clip();
      const fill = clamp(dens * 1.4);
      for (let r = 0; r < rowsN; r++) {
        if (hash(i, j, r) >= 0.35 + 0.65 * fill) continue;
        c.fillStyle = rgba(r % 7 === 3 ? 'ember' : 'signal', 0.5 + 0.45 * dens);
        const off = (hash(i * 4 + j, r) * 400) | 0;
        c.fillText(ROWS[(i * 13 + j * 7 + r) % 64]!.slice(off % 120), x + 2, y + r * (cs / rowsN));
      }
      c.restore();
      c.strokeStyle = rgba('signal', 0.35 + 0.4 * dens);
      c.lineWidth = 1.2;
      c.strokeRect(x + 0.5, y + 0.5, cs - 1, cs - 1);
    }
    c.globalAlpha /= A;
  }
  drawIBeam(c, cx, cy, side * 0.42, { color: '#F4FFFB', glow: 30 + 30 * heat, weight: 0.1, alpha: o.iAlpha ?? 1 });
  c.restore();
}

// ---------------------------------------------------------------- attention-mask planes
export type MaskKind = 'pad' | 'causal' | 'window' | 'trunc';
export const MN = 16; // a plane is a 16 × 16 slice of the additive attention mask (query rows i, key columns j)

/** Is mask[i, j] = −∞ ?  pad: blocklisted key columns · causal: j > i · window: |i − j| ≥ 4 · trunc: past the 11-token cut */
export function masked(kind: MaskKind, i: number, j: number) {
  switch (kind) {
    case 'pad': return j === 3 || j === 4 || j === 9 || j >= 13;
    case 'causal': return j > i;
    case 'window': return Math.abs(i - j) >= 4;
    case 'trunc': return i >= 11 || j >= 11;
  }
}

/** Geometry of a plane: the 16 × 16 matrix sheared so it reads as a slab seen at an angle (its right edge rises). */
export function planeMap(x: number, top: number, bot: number, hw: number) {
  const cw = (2 * hw) / MN, ch = (bot - top) / MN, sk = -2.6; // y shear per column
  return { cw, ch, sk, at: (i: number, j: number) => ({ x: x - hw + j * cw, y: top + i * ch + (j - MN / 2) * sk }) };
}

/**
 * One mask plane: −∞ cells (hatched red), finite cells (dim violet scores), a red boundary along the mask's
 * edge, the plane's frame and its sign. `on` 0..1: masked cells turning on (−∞ → finite) as the brick presses.
 */
export function maskPlane(c: CanvasRenderingContext2D, x: number, top: number, bot: number, hw: number, kind: MaskKind, a: number, t: number, o: { tag?: string[]; on?: number; seed?: number } = {}) {
  if (a <= 0.005) return;
  const g = planeMap(x, top, bot, hw);
  const on = o.on ?? 0, seed = o.seed ?? 0;
  c.save();
  c.globalAlpha *= a;
  // back slab (the plane's body, so it occludes the grid behind it)
  c.beginPath();
  const p00 = g.at(0, 0), p0N = g.at(0, MN), pN0 = g.at(MN, 0), pNN = g.at(MN, MN);
  c.moveTo(p00.x, p00.y); c.lineTo(p0N.x, p0N.y); c.lineTo(pNN.x, pNN.y); c.lineTo(pN0.x, pN0.y); c.closePath();
  c.fillStyle = rgba('#0C0610', 0.86);
  c.fill();
  // cells: draw in the sheared frame (unit = one cell)
  c.save();
  c.transform(g.cw, g.sk, 0, g.ch, x - hw, top - (MN / 2) * g.sk);
  for (let i = 0; i < MN; i++) for (let j = 0; j < MN; j++) {
    const m = masked(kind, i, j);
    const v = hash(i, j, 17 + seed);
    if (m) {
      // turning on: cells nearest the brick (left, low j) flip first
      const flip = on > 0 && hash(i, j, 29 + seed) * 0.55 + (j / MN) * 0.45 < on;
      if (flip) { c.fillStyle = rgba('signal', 0.25 + 0.5 * v); c.fillRect(j + 0.08, i + 0.08, 0.84, 0.84); continue; }
      c.fillStyle = rgba('red', 0.34 + 0.12 * v);
      c.fillRect(j + 0.06, i + 0.06, 0.88, 0.88);
    } else {
      c.fillStyle = rgba('violet', 0.07 + 0.3 * v * v);
      c.fillRect(j + 0.1, i + 0.1, 0.8, 0.8);
    }
  }
  // the boundary: hairline along every masked/unmasked edge
  c.beginPath();
  for (let i = 0; i < MN; i++) for (let j = 0; j < MN; j++) {
    const m = masked(kind, i, j);
    if (j + 1 < MN && masked(kind, i, j + 1) !== m) { c.moveTo(j + 1, i); c.lineTo(j + 1, i + 1); }
    if (i + 1 < MN && masked(kind, i + 1, j) !== m) { c.moveTo(j, i + 1); c.lineTo(j + 1, i + 1); }
  }
  c.restore();
  c.strokeStyle = rgba('red', 0.95 * (1 - on));
  c.lineWidth = 2.2;
  c.stroke();
  // frame: hairline slab edges + corner ticks (no posts, no wire)
  c.strokeStyle = rgba('red', 0.75);
  c.lineWidth = 1.4;
  c.beginPath(); c.moveTo(p00.x, p00.y); c.lineTo(p0N.x, p0N.y); c.lineTo(pNN.x, pNN.y); c.lineTo(pN0.x, pN0.y); c.closePath(); c.stroke();
  c.lineWidth = 3.5;
  c.strokeStyle = rgba('red', 1);
  c.beginPath();
  for (const [p, dx, dy] of [[p00, 1, 1], [p0N, -1, 1], [pN0, 1, -1], [pNN, -1, -1]] as const) {
    c.moveTo(p.x, p.y + 22 * dy); c.lineTo(p.x, p.y); c.lineTo(p.x + 22 * dx, p.y + 22 * dx * g.sk / g.cw);
  }
  c.stroke();
  // axis ticks: i (query) on the left, j (key) along the top
  c.font = font(F.mono(400), 10);
  c.fillStyle = rgba('ash', 0.55);
  c.textAlign = 'right';
  c.fillText('i', p00.x - 6, p00.y + 12);
  c.textAlign = 'left';
  c.fillText('j →', p00.x + 4, p00.y - 6 + g.sk * 1.5);
  // the sign: hangs inside the plane's upper third
  if (o.tag) {
    const sw = hw * 2 - 22, sh = 60, sy = top + 50;
    c.fillStyle = rgba('#14050A', 0.94);
    c.strokeStyle = rgba('red', 0.9);
    c.lineWidth = 1.5;
    c.beginPath(); c.roundRect(x - sw / 2, sy, sw, sh, 4); c.fill(); c.stroke();
    c.textAlign = 'center';
    c.font = font(F.archivo(100, 800), 18);
    c.fillStyle = rgba('red', 1);
    c.fillText(o.tag[0]!, x, sy + 24, sw - 12);
    c.font = font(F.mono(400), 12);
    c.fillStyle = rgba('bone', 0.8);
    c.fillText(o.tag[1]!, x, sy + 45, sw - 12);
  }
  // the rule under the plane (archaeology)
  if (o.tag?.[2]) {
    c.font = font(F.mono(400), 12);
    c.textAlign = 'center';
    c.fillStyle = rgba('red', 0.7);
    c.fillText(o.tag[2], x, Math.max(pNN.y, pN0.y) + 24);
  }
  c.restore();
  void t;
}

/** The plane shatters into its own cells (on the kick t0): cells fly forward (+x) and fall, spinning. */
export function maskShatter(c: CanvasRenderingContext2D, t: number, t0: number, x: number, top: number, bot: number, hw: number, kind: MaskKind, seed = 0) {
  const dt = t - t0;
  if (dt < 0 || dt > 0.75) return;
  const g = planeMap(x, top, bot, hw);
  const fade = clamp(1 - dt / 0.75);
  c.save();
  for (let i = 0; i < MN; i++) for (let j = 0; j < MN; j++) {
    const h1 = hash(i, j, 41 + seed), h2 = hash(i, j, 43 + seed), h3 = hash(i, j, 47 + seed);
    if (h3 < 0.35) continue; // a third turn to dust at once
    const p = g.at(i, j);
    // pushed ahead of the brick (the camera follows it at ~5,000 px/s, so the debris must outrun it), with drag
    const vx = 2600 + 3400 * h1, vy = (h2 - 0.6) * 900;
    const dr = (1 - Math.exp(-dt * 5)) / 5;
    const px = p.x + vx * dr, py = p.y + vy * dr + 1300 * dt * dt;
    const s = g.ch * (0.5 + 0.5 * h3) * (1 + 1.6 * dt);
    c.save();
    c.translate(px, py);
    c.rotate((h2 - 0.5) * 9 * dt);
    c.globalAlpha = fade * (0.6 + 0.4 * h1);
    // the masked cells have turned on by now: they leave as scores (mint), the rest as attention (violet)
    c.fillStyle = masked(kind, i, j) ? rgba('signal', 0.85) : rgba('violet', 0.55);
    c.fillRect(-s / 2, -s / 2, s, s);
    c.restore();
  }
  c.restore();
}

/**
 * The last plane blows out toward the lens: its cells grow and leave the frame on every side, some still
 * stamped −∞, and a red-hot ring opens past the frame. Drawn by dense (t0 = the last fence) and by gpus over the cut.
 */
export function cellBurst(c: CanvasRenderingContext2D, t: number, t0: number, x: number, y: number) {
  const dt = t - t0;
  if (dt < 0 || dt > 0.5) return;
  c.save();
  for (let i = 0; i < 34; i++) {
    const a = hash(i, 4, 78) * Math.PI * 2;
    const v = 900 + 2600 * hash(i, 5, 78);
    const z = 1 + 14 * dt * (0.5 + hash(i, 6, 78));
    const px = x + Math.cos(a) * v * dt * z * 0.5, py = y + Math.sin(a) * v * dt * z * 0.42;
    const sz = (22 + 46 * hash(i, 7, 78)) * z;
    c.save();
    c.translate(px, py);
    c.rotate((hash(i, 8, 78) - 0.5) * 6 * dt);
    c.globalAlpha = clamp(1.2 - dt / 0.4);
    const inf = i % 3 === 0;
    c.fillStyle = inf ? rgba('red', 0.5) : rgba(i % 3 === 1 ? 'signal' : 'violet', 0.45);
    c.fillRect(-sz / 2, -sz / 2, sz, sz);
    c.strokeStyle = inf ? rgba('red', 0.95) : rgba('violet', 0.8);
    c.lineWidth = 1 + 1.5 * z;
    c.strokeRect(-sz / 2, -sz / 2, sz, sz);
    if (inf && sz > 40) {
      c.font = font(F.mono(500), sz * 0.36);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = rgba('bone', 0.9);
      c.fillText('−∞', 0, 0);
    }
    c.restore();
  }
  const R = 80 + 4200 * dt;
  c.globalCompositeOperation = 'lighter';
  const gr = c.createRadialGradient(x, y, R * 0.2, x, y, R);
  gr.addColorStop(0, rgba('ember', 0.0));
  gr.addColorStop(0.75, rgba('red', 0.3 * clamp(1 - dt / 0.3)));
  gr.addColorStop(1, rgba('red', 0));
  c.fillStyle = gr;
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'source-over';
  // fine cell dust (small squares) trailing out of the breach
  for (let i = 0; i < 40; i++) {
    const a = (hash(99, i, 1) - 0.5) * Math.PI * 2.2;
    const v = 500 + 900 * hash(99, i, 2);
    const px = x + Math.cos(a) * v * dt, py = y + Math.sin(a) * v * dt * 0.8 + 900 * dt * dt;
    const s = 5 + 12 * hash(99, i, 4);
    c.globalAlpha = clamp(1 - dt / 0.5);
    c.fillStyle = rgba(i % 2 ? 'signal' : 'ember', 0.9);
    c.fillRect(px - s / 2, py - s / 2, s, s);
  }
  c.restore();
  void smoothstep; void prog; void ease;
}

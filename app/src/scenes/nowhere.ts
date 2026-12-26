// 32 · NOWHERE (101.23 – 102.59) "Now there's nowhere left to go". The context window is full: 191 / 191.
// The grid holds the real last 191 tokens of the song; every sung word pushes the oldest token out of the
// top-left corner. The walls close in on the beats, the cells squeeze, and NOWHERE is set narrower and narrower
// (Archivo 125 → 62). The I-beam sits in the one cell past the end of the window: nowhere left to write.
// v2 (breakdown: no kick, no beat layer): the grid fills 4 rows per 8th note and is full (191/191) exactly on
// "nowhere"; the walls step in on the sung words (nowhere · left · to) and hold dead still between them; on "go"
// (102.56, impact #3) they slam shut like blast doors, NOWHERE is crushed to Archivo 62 and the frame pinches
// (zoom 1.25 + radial). fuse.ts takes the release of that pinch on 102.61 (the downbeat) across the cut.
// v3 (WP-6): no in-scene zh (user change 2026-12-22). In ← killswitch: the
// back wall's grid (its last frame) is still drawn for 0.12 s, all 12 rows, while the real rows slam in. Ghost ←
// gato: the evicted 我·7522 on the left wall. Egg: StreamingLLM's attention sinks (this window keeps none).
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font, layout, ARCHIVO_WIDTHS } from '../engine/type';
import { clamp, ease, lerp, prog, smoothstep, pulse, keys } from '../engine/util';
import type { Word } from '../engine/lyrics';
import { drawIBeam, blink } from '../kit/ibeam';
import { PERIOD, hitShake, build } from '../kit/camera';
import { STEPS, CTX } from '../kit/decode';
import { chipTint, hexA } from '../kit/chips';

interface T { s: string; id: number; t: number }
const COLS = 16, ROWS = 12; // 192 cells: 191 tokens + the cursor's cell
const GY0 = 150, GY1 = 930;

export default class Nowhere extends Scene {
  L = new Layer2D();
  toks: T[] = [];
  w!: Word[];
  override init() {
    for (const s of STEPS) for (const [str, id] of s.toks) this.toks.push({ s: str, id, t: s.start });
    this.w = this.ctx.lyrics.get("Now there's nowhere").words;
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, S = this.ctx.start, E = this.ctx.end;
    const [wNow, wThere, wNowhere, wLeft, wTo, wGo] = this.w as [Word, Word, Word, Word, Word, Word];
    const L = this.L; L.clear(rgba('ink', 1));
    const c = L.ctx;
    // walls: hold still, then step in on the sung words; on "go" they slam shut (blast doors)
    const tGo = wGo.start;
    const close = keys(t, [[S, 0.03], [wNowhere.start, 0.03], [wNowhere.start + 0.1, 0.3, ease.outExpo], [wLeft.start, 0.31], [wLeft.start + 0.1, 0.42, ease.outExpo], [wTo.start, 0.43], [wTo.start + 0.09, 0.53, ease.outExpo], [tGo, 0.54], [tGo + 0.016, 1.0, ease.inQuad], [E + 1, 1.0]]);
    const hitW = Math.max(pulse(t, wNowhere.start, 0.07), pulse(t, wLeft.start, 0.06), pulse(t, wTo.start, 0.06), pulse(t, tGo, 0.05));
    const wl = lerp(40, 960, close), wr = W - wl;
    // the window fills 4 rows per 8th note (stepped), full on "nowhere"
    const E8 = PERIOD / 2;
    const nStep = Math.floor((t - S + 0.004) / E8) + 1;
    const stepT = S + (nStep - 1) * E8;
    const rowsShown = Math.min(ROWS, nStep * 4);
    const rowSlam = prog(t, stepT, stepT + 0.07, ease.outExpo);
    // ---- the window: the last 191 tokens
    let n = 0;
    while (n < this.toks.length && this.toks[n]!.t <= t + 1e-4) n++;
    const first = Math.max(0, n - CTX);
    const win = this.toks.slice(first, n);
    const gx0 = wl + 36, gx1 = wr - 36;
    const cw = (gx1 - gx0) / COLS, ch = (GY1 - GY0) / ROWS;
    const newest = n - 1;
    const tNew = this.toks[newest]?.t ?? 0;
    const slide = prog(t, tNew, tNew + 0.12, ease.outCubic); // the window slides by the new word's tokens
    const nNew = win.filter((x) => x.t === tNew).length;
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    const fs = 16;
    c.font = font(F.mono(500), fs);
    for (let i = -nNew; i <= win.length; i++) {
      // i = cell index after the slide; during the slide, cells come from i + nNew
      const pos = i + nNew * (1 - slide);
      const col = ((pos % COLS) + COLS) % COLS, row = Math.floor(pos / COLS);
      if (row < -1 || row >= ROWS) continue;
      const x = gx0 + col * cw, y = GY0 + row * ch;
      if (i === win.length) {
        // the cursor's cell: one past the end of the window
        if (row < ROWS && rowsShown >= ROWS) {
          c.strokeStyle = rgba('red', 0.8);
          c.lineWidth = 1.5;
          c.strokeRect(x + 3, y + 4, cw - 6, ch - 8);
          drawIBeam(c, x + cw / 2, y + ch / 2, ch * 0.62, { color: 'signal', glow: 16, alpha: 0.4 + 0.6 * blink(f.beatPhase) });
        }
        continue;
      }
      // evicted tokens (taken from before the window start) fall out of the top-left corner
      const tk = i < 0 ? this.toks[first + i] : win[i];
      if (!tk) continue;
      let a = 1, dy = 0;
      if (i < 0) { a = 1 - slide; dy = -40 * slide; }
      if (row < 0) continue;
      if (row >= rowsShown) continue;
      const fresh = row >= rowsShown - 4 && nStep * 4 <= ROWS + 3 ? 1 - rowSlam : 0; // rows that just slammed in
      if (fresh > 0) { a *= 1 - 0.6 * fresh; dy += -14 * fresh; }
      const isNew = first + i >= n - nNew;
      const hot = isNew ? clamp(1 - (t - tNew) / 0.4) : 0;
      const tint = chipTint(tk.id);
      c.globalAlpha = a;
      c.fillStyle = hot > 0 ? hexA('#6FF3C9', 0.25 + 0.4 * hot) : hexA(tint, 0.1);
      c.beginPath(); c.roundRect(x + 3, y + 4 + dy, cw - 6, ch - 8, 5); c.fill();
      c.strokeStyle = hexA(tint, 0.35 + 0.5 * hot);
      c.lineWidth = 1;
      c.stroke();
      // the token text, squeezed to fit the cell
      const label = tk.s.replace(/^ /, '·');
      const nat = c.measureText(label).width;
      const sx = Math.min(1, (cw - 12) / Math.max(1, nat));
      c.save();
      c.translate(x + cw / 2, y + ch / 2 - 6 + dy);
      c.scale(sx, 1);
      c.fillStyle = hot > 0 ? rgba('ember', 1) : rgba('bone', 0.78);
      c.fillText(label, 0, 0);
      c.restore();
      c.font = font(F.mono(400), 10);
      c.fillStyle = hexA(tint, 0.7);
      c.fillText(String(tk.id), x + cw / 2, y + ch / 2 + 14 + dy);
      c.font = font(F.mono(500), fs);
      c.globalAlpha = 1;
    }
    c.textAlign = 'left';

    // ---- v3 in ← killswitch: its wall grid, all 12 rows, fading as the real rows slam in
    {
      const k = 1 - prog(t, S, S + 0.12);
      if (k > 0) {
        c.strokeStyle = rgba('signal', 0.55 * k); c.lineWidth = 1;
        c.beginPath();
        for (let j = 0; j <= COLS; j++) { const x = gx0 + j * cw; c.moveTo(x, GY0); c.lineTo(x, GY1); }
        for (let r = 0; r <= ROWS; r++) { const y = GY0 + r * ch; c.moveTo(gx0, y); c.lineTo(gx1, y); }
        c.stroke();
      }
    }

    // ---- the walls
    for (const [x, dir] of [[wl, -1], [wr, 1]] as const) {
      const g = c.createLinearGradient(x, 0, x + dir * 60, 0);
      g.addColorStop(0, rgba('ink3', 1));
      g.addColorStop(1, rgba('ink2', 1));
      c.fillStyle = g;
      c.fillRect(dir < 0 ? 0 : x, 0, dir < 0 ? x : W - x, H);
      c.fillStyle = rgba('signal', 0.55 + 0.45 * hitW);
      c.fillRect(x - 2, 0, 4, H);
      // hazard ticks on the wall face
      c.fillStyle = rgba('signal', 0.25);
      for (let y = 20; y < H; y += 46) c.fillRect(dir < 0 ? x - 26 : x + 10, y, 16, 3);
    }
    // blast-door seam: when the walls meet, one hot line is left
    if (close > 0.98) {
      const sg = c.createLinearGradient(W / 2 - 40, 0, W / 2 + 40, 0);
      sg.addColorStop(0, rgba('red', 0)); sg.addColorStop(0.5, rgba('red', 0.9)); sg.addColorStop(1, rgba('red', 0));
      c.fillStyle = sg; c.fillRect(W / 2 - 40, 0, 80, H);
      c.fillStyle = rgba('bone', 1); c.fillRect(W / 2 - 1.5, 0, 3, H);
    }
    // ctx counter on the right wall
    c.save();
    c.translate(wr + 46, H / 2);
    c.rotate(Math.PI / 2);
    c.font = font(F.mono(600), 22);
    c.textAlign = 'center';
    c.fillStyle = rgba('red', 1);
    const filled = Math.min(CTX, rowsShown * COLS - 1);
    c.fillStyle = filled >= CTX ? rgba('red', 1) : rgba('ash', 1);
    c.fillText(filled >= CTX ? `ctx ${CTX}/${CTX} · evicting oldest` : `ctx ${filled}/${CTX}`, 0, 0);
    c.restore();
    c.save();
    c.translate(wl - 46, H / 2);
    c.rotate(-Math.PI / 2);
    c.font = font(F.mono(500), 18);
    c.textAlign = 'center';
    c.fillStyle = rgba('ash', 1);
    c.fillText('context window', 0, 0);
    // v3 ghost ← gato + egg (the wall's own small print)
    c.font = font(F.mono(400), 11);
    c.fillStyle = rgba('graphite', 1);
    c.fillText('kv[0] " I" · 40 · evicted @ 95.38', 0, 24);
    c.restore();
    c.save();
    c.translate(wr + 72, H / 2);
    c.rotate(Math.PI / 2);
    c.font = font(F.mono(400), 11);
    c.textAlign = 'center';
    c.fillStyle = rgba('graphite', 1);
    c.fillText('StreamingLLM (Xiao 2023) keeps 4 sink tokens · this window keeps 0', 0, 0);
    c.restore();

    // ---- the lyric
    const bed = (y0: number, y1: number, a: number) => {
      const g = c.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, rgba('ink', 0));
      g.addColorStop(0.25, rgba('ink', 0.85 * a));
      g.addColorStop(0.75, rgba('ink', 0.85 * a));
      g.addColorStop(1, rgba('ink', 0));
      c.fillStyle = g;
      c.fillRect(wl, y0, wr - wl, y1 - y0);
    };
    c.textBaseline = 'alphabetic';
    const bedA = smoothstep(S, S + 0.1, t);
    bed(318, 448, bedA * prog(t, wNow.start - 0.05, wNow.start + 0.05));
    bed(470, 760, bedA * prog(t, wNowhere.start - 0.05, wNowhere.start + 0.05));
    bed(752, 860, bedA * prog(t, wLeft.start - 0.05, wLeft.start + 0.05));
    // "Now there's"
    const nIn = prog(t, wNow.start, wNow.start + 0.14, ease.outExpo);
    if (nIn > 0) {
      c.save();
      c.font = font(F.serif(400, true), 92);
      c.textAlign = 'center';
      c.fillStyle = rgba('bone', nIn);
      const s1 = 'Now', s2 = ' there’s';
      const w1 = c.measureText(s1).width, w2 = c.measureText(s2).width;
      const x0 = W / 2 - (w1 + w2) / 2;
      c.textAlign = 'left';
      c.fillText(s1, x0, 420 - 20 * (1 - nIn));
      const tIn = prog(t, wThere.start, wThere.start + 0.12, ease.outExpo);
      c.fillStyle = rgba('bone', tIn);
      c.fillText(s2, x0 + w1, 420 - 20 * (1 - tIn));
      c.restore();
    }
    // NOWHERE: the widest Archivo that fits between the walls, stepping narrower as they close
    const wIn = prog(t, wNowhere.start, wNowhere.start + 0.1, ease.outExpo);
    if (wIn > 0) {
      const avail = wr - wl - 70;
      const size = 250;
      let fam = F.archivo(62, 900), lw = 0;
      for (let k = ARCHIVO_WIDTHS.length - 1; k >= 0; k--) {
        const fa = F.archivo(ARCHIVO_WIDTHS[k]! / 10, 900);
        const ww = layout('NOWHERE', fa, size, -2).width;
        fam = fa; lw = ww;
        if (ww <= avail) break;
      }
      const sx = Math.min(1, avail / lw);
      const bl = layout('NOWHERE', fam, size, -2);
      c.save();
      c.translate(W / 2, 700);
      c.scale(sx * lerp(1.12, 1, wIn), lerp(0.9, 1, wIn));
      c.font = font(bl.family, bl.size);
      const sung = Math.min(1, (t - wNowhere.start) / (wNowhere.end - wNowhere.start));
      bl.glyphs.forEach((g, i) => {
        const on = i / bl.glyphs.length <= sung * 1.15 + 0.12;
        c.fillStyle = on ? rgba('bone', 1) : rgba('graphite', 1);
        c.fillText(g.ch, g.x - bl.width / 2, 0);
      });
      c.restore();
      c.font = font(F.mono(500), 15);
      c.fillStyle = rgba('ash', wIn);
      c.textAlign = 'center';
      c.fillText(`${fam.replace('Archivo-', 'Archivo ').replace(/-(\d+)$/, ' / $1')}`, W / 2, 740);
      c.textAlign = 'left';
    }
    // "left to go"
    const parts: [Word, string, string][] = [[wLeft, 'left', 'bone'], [wTo, ' to', 'bone'], [wGo, ' go', 'signal']];
    c.save();
    c.font = font(F.archivo(87.5, 600), 84);
    const tot = parts.reduce((a, p) => a + c.measureText(p[1]).width, 0);
    let x = W / 2 - tot / 2;
    for (const [wd, s, col] of parts) {
      const k = prog(t, wd.start, wd.start + 0.1, ease.outExpo);
      c.fillStyle = rgba(col, k);
      c.fillText(s, x, 836 + 16 * (1 - k));
      x += c.measureText(s).width;
    }
    c.restore();

    comp.draw(renderer, L.upload(), out);
    // camera: locked off (breakdown); a held breath from "to" into "go", then the pinch
    const pinch = t >= tGo ? 1 : 0;
    const zoom = 1 + 0.05 * build(t, wTo.start, tGo) + 0.2 * pinch * prog(t, tGo, tGo + 0.012, ease.outExpo);
    const sh = hitShake(t, wNowhere.start, 7, 0.06), sh2 = hitShake(t, tGo, 12, 0.05, 7);
    const predict = t >= wNow.start && t < wNowhere.start - 0.02 ? { x: W / 2 - 230, y: 420, size: 92, side: 'above' as const } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return { subs: 0, bloom: 0.5, bloomThreshold: 0.82, halation: 0.05, ca: 0.6 + 2 * hitW + 5 * pinch, grain: 0.04, vignette: 0.3 + 0.2 * pinch, beatFx: 0, zoom, radial: 0.06 * pinch, exposure: 1 + 0.1 * hitW, shake: [sh[0] + sh2[0], sh[1] + sh2[1]], predict };
  }

}

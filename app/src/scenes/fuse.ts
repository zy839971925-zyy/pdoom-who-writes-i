// 33 · FUSE (102.59 – 106.23) "(go) Too late now, we lit the fuse". The sampling chain as a lit fuse: the
// generated text is threaded on a braided cord; the burning front is the decoding position (the I-beam burns
// there, amber). Each sung word is sampled at the front (its rivals flicker above and die), its token ignites,
// glows and chars to ash behind the flame: committed, append-only, no undo. "fuse" (held) burns letter by letter.
// v2 (breakdown, no bass): the scene opens on the release of nowhere's pinch ("go", 102.61 downbeat) like a
// match strike in the dark; then stillness: a slow push and a roll creep while the cord sizzles word by word.
// "fuse" 104.26 → kick 104.40 (#7): IGNITION. The flame tears off along the cord, out of frame right, through
// the not-yet-sampled tokens ahead (grey "?" chips: the future, burnt before it is read); the camera whips after
// it with lag and catches it at the end of the cord, where on the 105.52 kick it bursts into embers that hang
// in the dark until the cut to ortho (blue).
// v3 (WP-6): in ← nowhere: the blast doors' seam (the one hot vertical line left) collapses into the match flame in
// the first 0.12 s. No in-scene zh (user change 2026-12-22). Ghost ← clips: a Gem clip pinches the burnt cord. Egg: Bickford's safety fuse.
import * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { LineBatch } from '../engine/lines';
import { LIN, rgba } from '../engine/palette';
import { F, font, layout, type TextLayout } from '../engine/type';
import { clamp, ease, lerp, prog, smoothstep, hash, pulse, TAU, frameIdx } from '../engine/util';
import type { Word } from '../engine/lyrics';
import { drawIBeam } from '../kit/ibeam';
import { STEPS, type Step } from '../kit/decode';
import { chipTint, hexA } from '../kit/chips';
import { follow, punch, hitShake, snapKick, burstPost, build } from '../kit/camera';
import { drawClip } from './clips-wire';

interface Bead { s: string; id: number; t: number; x0: number; x1: number; step: Step; first: boolean }
const CY = 790; // cord baseline (world y)
const cordY = (x: number) => CY + 34 * Math.sin(x / 430) + 14 * Math.sin(x / 160 + 1.3);
const cordA = (x: number) => Math.atan((34 / 430) * Math.cos(x / 430) + (14 / 160) * Math.cos(x / 160 + 1.3));
const SPARK_SX = 1180; // where the camera keeps the front on screen
const CHIP = 30;

export default class Fuse extends Scene {
  L = new Layer2D();
  lb = new LineBatch(3000, { blend: 'add' });
  beads: Bead[] = [];
  w!: { go: Word; too: Word; late: Word; now: Word; we: Word; lit: Word; the: Word; fuse: Word };
  bigFuse!: TextLayout;
  tIgn = 104.4; tEnd = 105.52; runX0 = 0;
  static RUN = 4300;
  override init() {
    const l = this.ctx.lyrics.get('Too late now');
    const [too, late, now, we, lit, the, fuse] = l.words as Word[];
    const go = this.ctx.lyrics.get("Now there's nowhere").words[5]!;
    this.w = { go, too: too!, late: late!, now: now!, we: we!, lit: lit!, the: the!, fuse: fuse! };
    // the text threaded on the cord: from "Killswitch" to "fuse"
    const c = this.L.ctx;
    c.font = font(F.mono(500), CHIP);
    const i0 = STEPS.findIndex((s) => s.w === 'Killswitch');
    const i1 = STEPS.findIndex((s) => s.w === 'fuse');
    let x = 0;
    for (let i = i0; i <= i1; i++) {
      const st = STEPS[i]!;
      st.toks.forEach(([s, id], k) => {
        const w = c.measureText(s.replace(/^ /, '·')).width + CHIP * 0.6;
        this.beads.push({ s, id, t: st.start, x0: x, x1: x + w, step: st, first: k === 0 });
        x += w + 6;
      });
      x += 8;
    }
    // shift so that "go" ends near the screen's front position at the scene start
    const goB = this.beads.filter((b) => b.step.start === go.start).pop()!;
    const off = 2000 - goB.x1;
    for (const b of this.beads) { b.x0 += off; b.x1 += off; }
    this.bigFuse = layout('fuse', F.serif(600, true), 420, 0);
    this.tIgn = snapKick(fuse!.start + 0.12, 0.12, 0.8); // 104.40
    this.tEnd = snapKick(105.5, 0.1, 0.8); // 105.52
  }
  /** x of the cord's terminal (where the run ends) */
  termX() { return this.front(this.tEnd); }

  /** World x of the burning front at time t. */
  front(t: number) {
    let last: Bead | null = null, prevEnd = this.beads[0]!.x0;
    for (const b of this.beads) {
      if (b.t <= t + 1e-4) { if (!last || b.t !== last.t) prevEnd = last ? last.x1 : prevEnd; last = b; }
    }
    if (!last) return prevEnd;
    // all tokens of the latest word
    const lastStart = last.t;
    const ws = this.beads.filter((b) => b.t === lastStart);
    const end = ws[ws.length - 1]!.x1;
    const k = prog(t, lastStart, lastStart + 0.14, ease.outExpo);
    const fuseT = this.w.fuse.start;
    // after "fuse" is sampled the flame sizzles on the spot; on the ignition kick it tears off along the cord
    const sizzle = t > fuseT ? Math.min(t, this.tIgn) - fuseT : 0;
    const run = t > this.tIgn ? Fuse.RUN * ease.outCubic(clamp((t - this.tIgn) / (this.tEnd - this.tIgn))) : 0;
    return lerp(prevEnd, end, k) + 10 + 60 * sizzle + run;
  }

  camX(t: number) {
    // before the ignition: tight on the front; after: chases it with lag, catches it at the terminal
    const lag = t > this.tIgn ? lerp(0.13, 0.05, prog(t, this.tIgn + 0.3, this.tEnd)) : 0.08;
    return follow(t, (tt) => ({ x: this.front(tt), y: 0 }), { lag, lead: 0 }).x - SPARK_SX;
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, S = this.ctx.start, E = this.ctx.end;
    const { go, too, late, now, we, lit, the, fuse } = this.w;
    const L = this.L; L.clear(rgba('ink', 1));
    const c = L.ctx;
    const fx = this.front(t);
    const camX = this.camX(t);
    // camera: locked to the front with a lag (so the run leaves it behind), a slow push through the silence
    const zoom = 1 + 0.07 * build(t, S + 0.1, this.tIgn) * (1 - 0.6 * prog(t, this.tIgn, this.tIgn + 0.35, ease.outCubic)) + 0.04 * prog(t, this.tEnd, E, ease.outCubic);
    const toS = (x: number, y: number) => ({ x: (x - camX - SPARK_SX) * zoom + SPARK_SX, y: (y - 640) * zoom + 640 });
    const fs = toS(fx, cordY(fx));

    // warm light pool around the flame
    const pool = c.createRadialGradient(fs.x, fs.y, 10, fs.x, fs.y, 900);
    const flick = 0.85 + 0.15 * Math.sin(t * 37) * Math.sin(t * 23.1);
    pool.addColorStop(0, rgba('amber', 0.2 * flick));
    pool.addColorStop(0.35, rgba('amber', 0.06 * flick));
    pool.addColorStop(1, rgba('amber', 0));
    c.fillStyle = pool;
    c.fillRect(0, 0, W, H);

    // --- the cord
    const xa = camX - 100, xb = camX + W / zoom + 200;
    const step = 7;
    // burnt part (ash, broken), then the intact braid ahead
    c.lineCap = 'round';
    for (let x = Math.floor(xa / step) * step; x < xb; x += step) {
      const p = toS(x, cordY(x)), q = toS(x + step, cordY(x + step));
      const d = x - fx; // >0 ahead
      if (d > 0) {
        c.strokeStyle = rgba('#B9B2A4', 0.85);
        c.lineWidth = 13 * zoom;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke();
        // braid twists
        if ((Math.round(x / step) & 1) === 0) {
          const a = cordA(x) + Math.PI / 2;
          c.strokeStyle = rgba('#5E574C', 0.9);
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(p.x + Math.cos(a + 0.6) * 6, p.y + Math.sin(a + 0.6) * 6);
          c.lineTo(p.x - Math.cos(a + 0.6) * 6 + 5, p.y - Math.sin(a + 0.6) * 6);
          c.stroke();
        }
      } else {
        const gap = hash(Math.floor(x / 23)) < 0.28 && d < -120;
        if (gap) continue;
        const ember = Math.exp(d / 90);
        c.strokeStyle = ember > 0.05 ? `rgba(${Math.round(lerp(40, 255, ember))},${Math.round(lerp(44, 150, ember))},${Math.round(lerp(42, 60, ember))},${0.9})` : rgba('#262B29', 0.9);
        c.lineWidth = lerp(5, 11, ember) * zoom;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke();
      }
    }

    // --- the beads (tokens) on the cord
    c.textBaseline = 'middle';
    for (const b of this.beads) {
      if (b.t > t + 1e-4) continue;
      if (b.x1 < xa || b.x0 > xb) continue;
      const cx = (b.x0 + b.x1) / 2;
      const age = t - b.t;
      const pin = prog(t, b.t, b.t + 0.12, ease.outBack);
      const p = toS(cx, cordY(cx));
      const burnt = smoothstep(0.15, 1.1, age); // 0 = just ignited, 1 = ash
      const hot = clamp(1 - age / 0.5);
      const wdt = (b.x1 - b.x0) * zoom, hgt = CHIP * 1.5 * zoom;
      c.save();
      c.translate(p.x, p.y - (1 - pin) * 40);
      c.rotate(cordA(cx));
      c.scale(lerp(0.6, 1, pin), lerp(0.6, 1, pin));
      const tint = chipTint(b.id);
      // ignition: amber-hot, then cools into charcoal with an ember rim
      c.fillStyle = hot > 0 ? `rgba(255,${Math.round(lerp(120, 210, hot))},${Math.round(lerp(40, 120, hot))},${0.25 + 0.6 * hot})` : rgba('#141A19', 0.95);
      c.beginPath(); c.roundRect(-wdt / 2, -hgt / 2, wdt, hgt, 6); c.fill();
      c.lineWidth = 1.5;
      c.strokeStyle = hot > 0.02 ? rgba('amber', 0.9) : burnt < 0.99 ? hexA(tint, 0.6 * (1 - burnt)) : rgba('graphite', 0.6);
      c.stroke();
      c.font = font(F.mono(500), CHIP * zoom);
      c.textAlign = 'center';
      c.fillStyle = hot > 0.3 ? rgba('#FFF3DC', 1) : rgba('ash', lerp(0.95, 0.55, burnt));
      c.fillText(b.s.replace(/^ /, '·'), 0, 1);
      c.font = font(F.mono(400), 11 * zoom);
      c.fillStyle = rgba(hot > 0.2 ? 'amber' : 'graphite', 1);
      c.fillText(String(b.id), 0, hgt / 2 + 12);
      c.restore();
    }
    c.textAlign = 'left';

    // --- v3 ghost ← clips: a Gem clip pinching the cord (burnt behind the front from the start)
    {
      const gx = this.beads[0]!.x0 + 1500;
      if (gx > xa - 200 && gx < xb + 200) {
        const p = toS(gx, cordY(gx));
        drawClip(c, p.x, p.y + 2, 120 * zoom, cordA(gx) + 0.08, { lw: 3.4 * zoom, tint: 'steel', light: 0.45, alpha: 0.9 });
      }
    }
    // --- the cord ahead: not-yet-sampled tokens ("?"), burnt as the run passes, up to the terminal
    {
      const lastB = this.beads[this.beads.length - 1]!;
      const tx = this.termX();
      c.font = font(F.mono(500), CHIP * zoom);
      c.textAlign = 'center';
      for (let gx = lastB.x1 + 90, i = 0; gx < tx - 40; gx += 120, i++) {
        if (gx < xa - 80 || gx > xb + 80) continue;
        const p = toS(gx, cordY(gx));
        const d = fx - gx; // >0: burnt
        const hot = d > 0 ? Math.exp(-d / 260) : 0;
        c.save();
        c.translate(p.x, p.y); c.rotate(cordA(gx));
        const wdt = 70 * zoom, hgt = CHIP * 1.5 * zoom;
        c.fillStyle = d > 0 ? `rgba(255,${Math.round(lerp(60, 200, hot))},${Math.round(lerp(30, 110, hot))},${0.15 + 0.7 * hot})` : rgba('#141A19', 0.85);
        c.beginPath(); c.roundRect(-wdt / 2, -hgt / 2, wdt, hgt, 6); c.fill();
        c.setLineDash(d > 0 ? [] : [4, 4]); c.lineWidth = 1.5;
        c.strokeStyle = d > 0 ? rgba('amber', 0.3 + 0.6 * hot) : rgba('graphite', 0.8);
        c.stroke(); c.setLineDash([]);
        c.fillStyle = d > 0 ? rgba('#FFF3DC', 0.3 + 0.7 * hot) : rgba('ash', 0.55);
        c.fillText(d > 0 ? '·' : '?', 0, 1);
        c.restore();
      }
      // the terminal: the end of the context the run can see
      if (tx > xa - 100 && tx < xb + 200) {
        const p = toS(tx + 40, cordY(tx + 40));
        c.font = font(F.mono(500), 15); c.fillStyle = rgba('graphite', 1); c.textAlign = 'left';
        if (t < this.tEnd) c.fillText('max_new_tokens', p.x + 30, p.y + 6);
      }
    }
    c.textBaseline = 'middle'; c.textAlign = 'left';
    // --- rivals at the front for the current word (sampled, the rest flicker and die)
    const cur = STEPS.filter((s) => s.start <= t + 1e-4 && s.start >= go.start - 0.01).pop();
    if (cur && t - cur.start < 0.45) {
      const age = t - cur.start;
      c.font = font(F.mono(500), 20);
      cur.rivals.forEach((r, i) => {
        const a = clamp(1 - age / 0.35) * (frameIdx(t) % 3 === i % 3 ? 0.55 : 1);
        if (a <= 0) return;
        c.fillStyle = rgba('violet', a);
        c.fillText(`${r.w}  ${r.p.toFixed(2)}`, fs.x + 30, fs.y - 70 - i * 28 - age * 40);
      });
      c.fillStyle = rgba('amber', clamp(1 - age / 0.45));
      c.fillText(`${cur.w.replace(/[,]/g, '')}  ${cur.p.toFixed(2)}`, fs.x + 30, fs.y - 42);
    }
    // the I-beam is the flame's head
    drawIBeam(c, fs.x + 16, fs.y - 4, 86, { color: '#FFE8C2', glow: 30, glowColor: 'amber' });
    // annotation following the front
    c.font = font(F.mono(500), 16);
    c.fillStyle = rgba('ash', 0.9);
    c.fillText('x_t ~ p( · | x_<t )', fs.x - 40, fs.y + 78);
    c.fillStyle = rgba('graphite', 1);
    c.fillText('kv-cache: append-only · no undo', fs.x - 40, fs.y + 102);
    c.font = font(F.mono(400), 12);
    c.fillStyle = rgba('graphite', 0.9);
    c.fillText('cf. Bickford safety fuse (1831): ≈ 30–40 s per foot · this one: 1 token per ~0.25 s', fs.x - 40, fs.y + 122);

    // --- the lyric (screen space)
    // "go" (sung on the cut): the previous line's last word, fading off the top
    const goA = 1 - smoothstep(S + 0.15, too.start, t);
    if (goA > 0) {
      c.font = font(F.archivo(87.5, 600), 130);
      c.fillStyle = rgba('signal', goA);
      c.fillText('go', 150, 330 - 30 * (1 - goA));
    }
    // "Too late now,"
    const row1: [Word, string, string][] = [[too, 'Too', 'bone'], [late, ' late', 'bone'], [now, ' now,', 'amber']];
    const r1Out = prog(t, fuse.start - 0.06, fuse.start + 0.08, ease.inCubic);
    c.save();
    c.font = font(F.archivo(100, 900), 150);
    c.textBaseline = 'alphabetic';
    let x = 150;
    for (const [wd, s, col] of row1) {
      const k = prog(t, wd.start, wd.start + 0.12, ease.outExpo);
      const hit = pulse(t, wd.start, 0.08);
      c.fillStyle = rgba(col, k * (1 - r1Out));
      c.fillText(s, x, 330 - 60 * (1 - k) - 120 * r1Out + hit * 4);
      x += c.measureText(s).width;
    }
    c.restore();
    // "we lit the"
    const row2: [Word, string][] = [[we, 'we'], [lit, ' lit'], [the, ' the']];
    c.save();
    c.font = font(F.archivo(87.5, 500), 78);
    c.textBaseline = 'alphabetic';
    x = 158;
    const r2Y = lerp(440, 300, prog(t, fuse.start + 0.04, fuse.start + 0.24, ease.outCubic));
    for (const [wd, s] of row2) {
      const k = prog(t, wd.start, wd.start + 0.12, ease.outExpo);
      c.fillStyle = rgba('bone', 0.85 * k);
      c.fillText(s, x, r2Y + 20 * (1 - k));
      x += c.measureText(s).width;
    }
    c.restore();
    // "fuse": huge italic serif, each letter ignites in turn over the held note
    if (t >= fuse.start) {
      const bl = this.bigFuse;
      const x0 = 520, y0 = 640;
      const k = prog(t, fuse.start, fuse.start + 0.16, ease.outExpo);
      
      c.save();
      c.font = font(bl.family, bl.size);
      c.textBaseline = 'alphabetic';
      bl.glyphs.forEach((g, i) => {
        const ti = this.tIgn + 0.05 * i;
        const ig = prog(t, ti, ti + 0.06, ease.outCubic);
        const heat = Math.max(pulse(t, ti, 0.35), 0.8 * pulse(t, this.tEnd, 0.4));
        const dy = -12 * heat;
        c.globalAlpha = k;
        if (ig > 0) {
          c.shadowColor = rgba('amber', 0.9 * heat);
          c.shadowBlur = 40 * heat;
          c.fillStyle = heat > 0.15 ? `rgba(255,${Math.round(lerp(190, 240, heat))},${Math.round(lerp(120, 200, heat))},1)` : rgba('amber', 1);
        } else {
          c.shadowBlur = 0;
          c.fillStyle = rgba('graphite', 0.9);
        }
        c.fillText(g.ch, x0 + g.x, y0 + dy + (1 - k) * 40);
      });
      c.restore();
      c.font = font(F.mono(500), 16);
      c.fillStyle = rgba('amber', 0.8 * k);
      c.fillText('· fuse  71203  p=0.84', x0 + bl.width + 40, y0 - 30);
      c.fillStyle = rgba('violet', 0.7 * k * clamp(1 - (t - fuse.start) / 0.6));
      c.fillText('fire 0.09 · fuel 0.05', x0 + bl.width + 40, y0 - 4);
    }
    // --- v3 in ← nowhere: the blast doors' seam collapses into the match flame
    {
      const k = ease.inQuad(prog(t, S, S + 0.12));
      if (k < 1) {
        const x = lerp(960, fs.x, k), y0 = lerp(0, fs.y, k), y1 = lerp(H, fs.y, k);
        const sg = c.createLinearGradient(x - 40, 0, x + 40, 0);
        sg.addColorStop(0, rgba('red', 0)); sg.addColorStop(0.5, rgba('red', 0.8 * (1 - k))); sg.addColorStop(1, rgba('red', 0));
        c.fillStyle = sg; c.fillRect(x - 40, y0, 80, y1 - y0);
        c.fillStyle = rgba('bone', 1 - 0.5 * k); c.fillRect(x - 1.5, y0, 3, y1 - y0);
      }
    }
    comp.draw(renderer, L.upload(), out);

    // --- sparks (HDR, additive)
    const lb = this.lb; lb.clear();
    const headAt = (tb: number) => { const x = this.front(tb); return toS(x, cordY(x) - 4); };
    void headAt;
    this.sparks(lb, t, fs, camX);
    if (t >= this.tEnd) this.embers(lb, t, toS);
    lb.render(renderer, out);
    const ign = STEPS.filter((s) => s.start <= t && s.start >= too.start - 0.01).reduce((a, s) => Math.max(a, pulse(t, s.start, 0.07)), 0);
    // frame camera: the release of nowhere's pinch ("go", 102.61), ignition punch + the whip's streak, the burst
    const rel = t < S + 0.4 ? Math.max(0, punch(t, S + 0.02, { pre: 0, half: 0.09, wobble: 0 })) : 0;
    const pI = Math.max(0, punch(t, this.tIgn, { pre: 0.15, half: 0.1 })), pE = Math.max(0, punch(t, this.tEnd, { pre: 0.2, half: 0.12 }));
    const vx = (this.camX(t) - this.camX(t - 1 / 60)) * 60 * zoom;
    const bp = burstPost(-vx, 0, 0.45, 48);
    const sh1 = hitShake(t, this.tIgn, 24, 0.07), sh2 = hitShake(t, this.tEnd, 18, 0.08, 5);
    const roll = -0.009 * build(t, S + 0.2, this.tIgn) * (1 - prog(t, this.tIgn, this.tIgn + 0.2));
    return {
      bloom: 0.75 + 0.3 * pE, bloomThreshold: 0.75, halation: 0.12, ca: 0.6 + 1.2 * ign + 4 * pI + (bp.ca ?? 0), grain: 0.05, vignette: 0.4,
      exposure: (1 + 0.1 * ign) * (1 + 0.25 * rel + 0.22 * pI + 0.18 * pE), beatFx: 0, subs: 0,
      zoom: 1 + 0.2 * rel + 0.16 * pI + 0.1 * pE, radial: Math.min(0.06, 0.06 * rel + 0.03 * pI + 0.02 * pE), streak: bp.streak, roll,
      shake: [sh1[0] + sh2[0], sh1[1] + sh2[1]],
      predict: this.predictAnchor(t),
    };
  }

  predictAnchor(t: number) {
    const { too, we, fuse } = this.w;
    if (t >= too.start && t < we.start) return { x: 150, y: 330, size: 150, side: 'below' as const };
    if (t >= we.start && t < fuse.start - 0.02) return { x: 158, y: 440, size: 78, side: 'below' as const };
    return { x: 0, y: 0, size: 0, mode: 'off' as const };
  }

  /** the burst at the end of the cord (105.52 kick): embers fly out, hang, drift and die in the dark */
  embers(lb: LineBatch, t: number, toS: (x: number, y: number) => { x: number; y: number }) {
    const age = t - this.tEnd;
    const tx = this.termX();
    const p0 = toS(tx, cordY(tx) - 4);
    const amber = LIN.amber;
    for (let i = 0; i < 260; i++) {
      const a = -Math.PI / 2 + (hash(i, 31) - 0.5) * Math.PI * 1.9;
      const sp = 300 + 1500 * Math.pow(hash(i, 32), 2);
      const drag = 3.2; // fast out, then hang (air drag), then a slow fall
      const k = (1 - Math.exp(-drag * age)) / drag;
      const x = p0.x + Math.cos(a) * sp * k + 30 * Math.sin(t * 1.7 + i);
      const y = p0.y + Math.sin(a) * sp * k + 60 * age * age;
      const k0 = (1 - Math.exp(-drag * Math.max(0, age - 0.025))) / drag;
      const x0 = p0.x + Math.cos(a) * sp * k0 + 30 * Math.sin(t * 1.7 + i), y0 = p0.y + Math.sin(a) * sp * k0 + 60 * Math.max(0, age - 0.025) ** 2;
      const life = 0.5 + 0.9 * hash(i, 33);
      const fade = clamp(1 - age / life);
      if (fade <= 0) continue;
      const tw = 0.7 + 0.3 * Math.sin(t * 23 + i * 1.3);
      const I = (age < 0.08 ? 4 : 2.2) * fade * tw;
      lb.seg2(x0, y0, x, y, 1.6 + 2 * fade, [amber[0] * I + 0.5 * fade, amber[1] * I * 0.85, amber[2] * I * 0.4], Math.min(1, fade * 1.6));
    }
    // flash core + ring
    const fl = Math.exp(-age / 0.08);
    lb.seg2(p0.x, p0.y, p0.x + 0.01, p0.y, 160 * fl + 10, [4 * fl, 2.4 * fl, 0.9 * fl], 0.8 * fl);
    const r = 60 + 1400 * ease.outCubic(clamp(age / 0.5));
    const ra = clamp(1 - age / 0.5) * 0.7;
    if (ra > 0) for (let j = 0; j < 64; j++) {
      const a0 = (j / 64) * TAU, a1 = ((j + 1) / 64) * TAU;
      lb.seg2(p0.x + Math.cos(a0) * r, p0.y + Math.sin(a0) * r * 0.6, p0.x + Math.cos(a1) * r, p0.y + Math.sin(a1) * r * 0.6, 3, [amber[0] * 1.5, amber[1] * 1.1, amber[2] * 0.6], ra);
    }
  }

  sparks(lb: LineBatch, t: number, fs: { x: number; y: number }, camX: number) {
    const rate = 140, life = 0.55, g = 700;
    const n0 = Math.floor((t - life) * rate), n1 = Math.floor(t * rate);
    const amber = LIN.amber;
    for (let n = n0; n <= n1; n++) {
      const tb = n / rate;
      if (tb > t || tb > this.tEnd) continue;
      const age = t - tb;
      const lf = life * (0.3 + 0.7 * hash(n, 2));
      if (age > lf) continue;
      // birth point: where the front was at tb (world), seen through the current camera
      const bx = this.front(tb);
      const p0 = { x: bx - camX, y: cordY(bx) - 4 };
      const a = -Math.PI / 2 + (hash(n, 1) - 0.5) * 2.6;
      const sp = 220 + 520 * hash(n, 3) ** 2;
      const vx = Math.cos(a) * sp, vy = Math.sin(a) * sp;
      const x = p0.x + vx * age, y = p0.y + vy * age + 0.5 * g * age * age;
      const ag0 = Math.max(0, age - 0.02);
      const x0 = p0.x + vx * ag0, y0 = p0.y + vy * ag0 + 0.5 * g * ag0 * ag0;
      const k = 1 - age / lf;
      const I = 2.6 * k;
      lb.seg2(x0, y0, x, y, 1.4 + 1.2 * k, [amber[0] * I + 0.6 * k * k, amber[1] * I * 0.9, amber[2] * I * 0.5], Math.min(1, k * 1.5));
    }
    // embers drifting up from the burnt trail
    for (let i = 0; i < 70; i++) {
      const per = 1.6 + hash(i, 9);
      const ph = (t / per + hash(i, 8)) % 1;
      const birth = t - ph * per;
      const bx = this.front(birth) - 60 - 500 * hash(i, 7);
      const x = bx - camX + Math.sin(t * 1.3 + i) * 14, y = cordY(bx) - 10 - ph * 340;
      const a = Math.sin(Math.PI * ph) * 0.8;
      lb.seg2(x, y, x + 0.5, y - 3, 2.2, [amber[0] * 1.6, amber[1] * 0.9, amber[2] * 0.3], a);
    }
    // the head: hot core + halo
    const fl = 0.85 + 0.15 * Math.sin(t * 91.7) * Math.sin(t * 57.3);
    lb.seg2(fs.x, fs.y, fs.x + 0.01, fs.y, 46, [amber[0] * 0.5 * fl, amber[1] * 0.35 * fl, amber[2] * 0.2 * fl], 0.35);
    lb.seg2(fs.x, fs.y, fs.x + 0.01, fs.y, 16, [3.5 * fl, 2.2 * fl, 1.0 * fl], 0.9);
    lb.seg2(fs.x, fs.y, fs.x + 0.01, fs.y, 6, [7, 6, 5], 1);
    for (let i = 0; i < 5; i++) {
      const a = i * (TAU / 5) + t * 4;
      const r = 14 + 10 * hash(frameIdx(t), i);
      lb.seg2(fs.x, fs.y, fs.x + Math.cos(a) * r, fs.y + Math.sin(a) * r, 1.4, [3, 1.4, 0.4], 0.8);
    }
  }
}

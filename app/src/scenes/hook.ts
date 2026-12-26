// HOOK ×4 — "I'm upping my P(doom)". The vocabulary softmax as a skyline of very many thin bars
// (x = token id over o200k's 200,019 ids, y = log p). The bar of " doom" (id 114026) rises out of the
// noise to the P(doom) of this chorus; a roulette tick runs over the vocabulary and lands on it.
// Big kinetic "I'm upping my" → "P(doom)", the word built from its real tokens ' P' '(do' 'om' ')'.
//   n=1 clean mint on ink · n=2 inverted (ink on a mint field), hotter · n=3 hairlines, near silence
//   (after Gato: the I is a ghost) · n=4 maximal: the skyline collapses into a single bar at 0.999.
//
// v3: the zh line is carved into the floor plane under the skyline (perspective, an engraved shadow under
// each glyph), 末日概率 in the hooks' alarm red; the previous line's tail (it spills ~0.25 s past each cut)
// is carved in the same floor, so no line ever falls back to the HUD. Ghosts per chorus: n1 the sampler's
// chosen bar is the first skyline bar; n2 Sydney's overwritten rule; n3 the evicted I (Gato) lies broken on
// the floor; n4 askew's KL readout. Egg: Zipf's law on the floor axis. Flash n4 (registry, 126.084).
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H, clearRT } from '../engine/gl';
import { LIN, rgba } from '../engine/palette';
import { F, font, layout, fitSize, type TextLayout } from '../engine/type';
import { PDoom, formatPDoom } from '../engine/hud';
import type { Word } from '../engine/lyrics';
import { clamp, ease, lerp, mulberry32, noise1, prog, smoothstep, frameIdx, hash } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { stepAt } from '../kit/decode';
import { inkBg, slam, mono, sampleFlicker } from './hook-kit';
import { DROPS, build, punch, punchPost, snapKick, camAdd, whipPost } from '../kit/camera';

const DOOM_ID = 114026;
const VOCAB = 200019;
const NBARS = 1500;
const TOKS: [string, number][] = [[' P', 398], ['(do', 133931], ['om', 310], [')', 8]];
const LNZ = 4.2; // log-partition used to print a logit consistent with p: logit = ln p + ln Z

export default class Hook extends Scene {
  n = 1;
  pd!: PDoom;
  L = new Layer2D();
  G = new Layer2D();
  words: Word[] = [];
  base: Float32Array = new Float32Array(NBARS);
  rivals: { w: string; p: number; x: number }[] = [];
  fBig = F.archivo(100, 900);
  fThin = F.archivo(100, 300);
  layP!: TextLayout;
  sizeP = 250;
  // skyline geometry
  x0 = 150; x1 = 1800; yb = 945; yt = 645;

  override init() {
    const { lyrics, params, start, end } = this.ctx;
    this.n = Number(params.n ?? 1);
    this.pd = new PDoom(lyrics);
    const line = lyrics.linesIn(start - 0.3, end + 0.5).find((l) => /upping/i.test(l.text))!;
    this.words = line.words.slice(0, 4);
    const r = mulberry32(1000 + this.n * 17);
    for (let i = 0; i < NBARS; i++) {
      // Zipf-ish noise floor in log10 p: most tokens ~1e-6..1e-5, a few spiky plausible ones
      let lp = -5.6 + (r() + r() + r() - 1.5) * 0.9;
      if (r() < 0.04) lp += 1.2 + r() * 1.6;
      this.base[i] = lp;
    }
    const st = stepAt(this.words[3]!.start + 0.01);
    const rv = st?.rivals ?? [];
    this.rivals = rv.slice(0, 4).map((x, i) => ({ w: x.w.replace(/[,]/g, ''), p: x.p, x: lerp(this.x0 + 60, this.x1 - 60, [0.12, 0.83, 0.33, 0.95][i]!) }));
    if (this.n === 3) { this.sizeP = 250; } // hairline, but big enough to hold the frame
    if (this.n === 1 || this.n === 2) { this.sizeP = 280; }
    if (this.n === 4) { this.sizeP = fitSize('P(doom)', this.fBig, 1660, 420); }
    this.layP = layout('P(doom)', this.n === 3 ? this.fThin : this.fBig, this.sizeP);
  }

  /** P(doom) as PDoom gives it, but the roll at this hook's step is compressed so it lands before the cut. */
  private value(t: number) {
    const st = this.pd.steps;
    const tP = this.words[3]!.start;
    const i = st.findIndex((s) => s.t >= tP - 0.01 && s.t < tP + 0.3);
    if (i <= 0) return this.pd.value(t);
    const s = st[i]!;
    if (t < s.t) return this.pd.value(t);
    const dur = Math.min(0.6, (this.ctx.end - s.t) * 0.75);
    return lerp(this.pd.value(s.t - 0.001), s.v, ease.outExpo(clamp((t - s.t) / dur)));
  }

  /** v2: the chorus drop that follows this hook's P(doom) (bass returns), if it lands inside the window */
  private dropT() { const tP = this.words[3]!.start; return DROPS.find((d) => d > tP && d <= this.ctx.end + 0.02) ?? null; }
  /** v2: 0..1 P(doom) bursts toward the lens and out of the frame (from the drop, or right after the word for n=4) */
  burst(t: number) {
    const tP = this.words[3]!.start, d = this.dropT();
    if (this.n === 3) return 0;
    const a = d ?? tP + 0.2;
    const b = d && d > this.ctx.end - 0.1 ? this.ctx.end : this.ctx.end - 0.03;
    return ease.inCubic(prog(t, d && d > this.ctx.end - 0.1 ? tP + 0.12 : a, b));
  }
  private xOfId(id: number) { return this.x0 + (this.x1 - this.x0) * (id / VOCAB); }
  private yOf(lp: number) { return this.yt + (this.yb - this.yt) * clamp(-lp / 7); }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp, start, end } = this.ctx;
    const t = f.t, n = this.n;
    const L = this.L, G = this.G;
    L.clear(); G.clear();
    const c = L.ctx, g = G.ctx;
    const [w0, w1, w2, w3] = this.words as [Word, Word, Word, Word];
    const tP = w3.start;
    const inv = n === 2;
    const hair = n === 3;
    const ink = inv ? 'ink' : 'bone';
    const hot = inv ? 'ink' : 'signal';
    const hl = inv ? c : g; // where the glowing things go

    // ---------------------------------------------------------------- backdrop
    if (inv) {
      c.fillStyle = rgba('signal', 1); c.fillRect(0, 0, W, H);
      const gg = c.createRadialGradient(W * 0.55, H * 0.45, 100, W / 2, H / 2, 1200);
      gg.addColorStop(0, 'rgba(255,255,255,0.18)'); gg.addColorStop(1, rgba('teal', 0.35));
      c.fillStyle = gg; c.fillRect(0, 0, W, H);
    } else inkBg(c, { lift: hair ? 0.25 : 1, cx: W * 0.56, cy: H * 0.62 });

    const pv = this.value(t);
    const flashP = this.pd.flash(t);
    const collapse = n === 4 ? prog(t, tP + 0.02, tP + 0.2, ease.outExpo) : 0;
    const beatHit = n === 4 ? Math.pow(1 - f.beatPhase, 6) : 0;

    // ---------------------------------------------------------------- log axis + gridlines
    const { x0, x1, yb, yt } = this;
    const axA = hair ? 0.12 : 0.22;
    for (let k = 0; k <= 6; k += 2) {
      const y = this.yOf(-k);
      c.fillStyle = rgba(ink, k === 0 ? axA * 1.4 : axA * 0.5);
      c.fillRect(x0, Math.round(y), x1 - x0, 1);
      mono(c, k === 0 ? '1' : `1e-${k}`, x0 - 14, y + 4, 12, rgba(ink, hair ? 0.35 : 0.55), 'right');
    }
    c.fillStyle = rgba(ink, axA * 1.6); c.fillRect(x0, yb, x1 - x0, 1.5);
    mono(c, 'log p', x0 - 14, yt - 22, 12, rgba(ink, hair ? 0.35 : 0.6), 'right', 500, 1);
    mono(c, 'token id 0', x0, yb + 26, 12, rgba(ink, hair ? 0.3 : 0.5));
    mono(c, '200,018', x1, yb + 26, 12, rgba(ink, hair ? 0.3 : 0.5), 'right');
    mono(c, 'softmax over |V| = 200,019 · Σp = 1', x1, yb + 26, 12, rgba(ink, hair ? 0.3 : 0.5), 'right', 400, 1); // (right: clear of the burned-in subtitle)

    // ---------------------------------------------------------------- skyline
    const sweep = (i: number) => prog(t, start + (i / NBARS) * 0.22, start + (i / NBARS) * 0.22 + 0.12, ease.outCubic);
    const pitch = (x1 - x0) / NBARS;
    const stride = hair ? 3 : 1;
    const fi = frameIdx(t);
    const doomX = this.xOfId(DOOM_ID);
    for (let i = 0; i < NBARS; i += stride) {
      const x = x0 + i * pitch;
      if (Math.abs(x - doomX) < 3) continue;
      let lp = this.base[i]! + 0.28 * noise1(i * 0.71 + t * 3.2, n) + (n === 2 ? 0.35 * f.a.kick * hash(i, 3) : 0);
      // as the doom mass grows, everything else is renormalised down (log p shifts by log(1 - p))
      lp += Math.log10(Math.max(1e-4, 1 - pv)) * 1.0;
      const top0 = this.yOf(lp);
      const h = (yb - top0) * sweep(i) * (1 - collapse);
      if (h < 0.5) continue;
      const spike = this.base[i]! > -4.2;
      if (hair) c.fillStyle = rgba('bone', spike ? 0.42 : 0.2);
      else if (inv) c.fillStyle = rgba('ink', spike ? 0.85 : 0.5);
      else c.fillStyle = spike ? rgba('signal', 0.75) : rgba('teal', 0.6);
      c.fillRect(x, yb - h, hair ? 0.7 : Math.max(0.8, pitch * 0.62), h);
    }
    // a slow fifo flicker of "sampled elsewhere" ticks along the floor (life in the noise)
    if (!hair && collapse < 1) {
      for (let k = 0; k < 18; k++) {
        const i = Math.floor(hash(k, fi >> 3, n) * NBARS);
        c.fillStyle = rgba(inv ? 'ink' : 'signal', 0.35 * (1 - collapse));
        c.fillRect(x0 + i * pitch - 0.5, yb + 4, 2, 5);
      }
    }

    // ---------------------------------------------------------------- rival bars (labelled spikes)
    const st = stepAt(tP + 0.01);
    this.rivals.forEach((rv, k) => {
      const lp = Math.log10(rv.p * (n === 4 ? 1 - collapse * 0.999 : 1) + 1e-7);
      const y = this.yOf(lp);
      const a = sweep(Math.floor(((rv.x - x0) / (x1 - x0)) * NBARS)) * (hair ? 0.6 : 1);
      if (a <= 0) return;
      c.fillStyle = inv ? rgba('ink', 0.9) : rgba('violet', 0.85 * a);
      const bw = hair ? 1 : 4;
      c.fillRect(rv.x - bw / 2, y, bw, yb - y);
      const lost = t >= tP;
      c.save();
      c.globalAlpha = a * (lost ? 0.55 : 1);
      c.font = font(F.mono(500), 15);
      c.fillStyle = inv ? rgba('ink', 0.9) : rgba('violet', 0.95);
      c.textAlign = 'center';
      const s = `"${rv.w}" ${rv.p < 0.01 ? rv.p.toFixed(4) : rv.p.toFixed(2)}`;
      c.fillText(s, rv.x, y - 12);
      if (lost) { const ww = c.measureText(s).width; c.fillRect(rv.x - ww / 2, y - 17, ww, 1.3); }
      c.restore();
      void k;
    });

    // ---------------------------------------------------------------- the " doom" bar
    const lpD = Math.log10(Math.max(1e-7, pv));
    const grow = prog(t, start + 0.05, start + 0.35, ease.outCubic);
    const yD = lerp(yb, this.yOf(lpD), grow);
    const dW = hair ? 1.5 : n === 4 ? lerp(8, 64, collapse) : 7;
    const dCol = inv ? rgba('ink', 1) : rgba('signal', 1);
    hl.fillStyle = dCol;
    hl.fillRect(doomX - dW / 2, yD, dW, yb - yD);
    if (!inv && !hair) {
      // hot cap
      hl.fillStyle = rgba('ember', 0.9);
      hl.fillRect(doomX - dW / 2, yD, dW, 3);
    }
    // its label
    {
      const lx = doomX + dW / 2 + 10;
      mono(hl, `" doom"  id ${DOOM_ID}`, lx, yD + 16, 15, inv ? rgba('ink', 1) : rgba('signal', 0.95), 'left', 500);
      mono(c, `p = ${formatPDoom(pv)}`, lx, yD + 36, 13, inv ? rgba('ink', 0.75) : rgba('bone', hair ? 0.5 : 0.7));
    }

    // ---------------------------------------------------------------- roulette tick (sampling)
    {
      const r0 = w2.start - 0.05, r1 = tP;
      const ty = yt - 34;
      let tx: number;
      if (t < r0) tx = x0 + (x1 - x0) * 0.04 * (1 + noise1(t * 2, 9));
      else if (t < r1) {
        const D = 3 * (x1 - x0) + (doomX - x0);
        const s = D * ease.outCubic(prog(t, r0, r1));
        tx = x0 + (s % (x1 - x0));
      } else tx = doomX;
      const ta = (hair ? 0.6 : 1) * (1 - collapse * 0.6);
      const tc = t >= tP ? (inv ? rgba('ink', ta) : rgba('signal', ta)) : (inv ? rgba('ink', 0.7 * ta) : rgba('bone', 0.75 * ta));
      const tgt = t >= tP ? hl : c;
      tgt.fillStyle = tc;
      tgt.beginPath(); tgt.moveTo(tx, ty + 12); tgt.lineTo(tx - 7, ty); tgt.lineTo(tx + 7, ty); tgt.closePath(); tgt.fill();
      tgt.fillRect(tx - 0.5, ty + 14, 1, 10);
      const lab = t >= tP ? `sampled → " doom"` : t >= r0 ? 'sampling…' : 'next token';
      mono(c, lab, tx + 12, ty + 10, 12, inv ? rgba('ink', 0.75) : rgba('bone', hair ? 0.4 : 0.6));
    }

    // ---------------------------------------------------------------- readout (top right)
    {
      const rx = 1330, ry = 250;
      const fl = clamp(flashP);
      mono(c, 'P(" doom")', rx, ry - 118, 22, inv ? rgba('ink', 0.8) : rgba('bone', hair ? 0.5 : 0.75), 'left', 500, 1);
      hl.save();
      hl.font = font(F.mono(hair ? 300 : 500), n === 4 ? 132 : 116);
      hl.fillStyle = inv ? rgba('ink', 1) : rgba(fl > 0.2 && !hair ? 'ember' : 'signal', 1);
      hl.textBaseline = 'alphabetic';
      hl.fillText(formatPDoom(pv), rx - 6, ry);
      hl.restore();
      const logit = Math.log(Math.max(1e-6, pv)) + LNZ;
      const rank = 1 + this.rivals.filter((r) => r.p > pv).length;
      const sub = inv ? rgba('ink', 0.72) : rgba('bone', hair ? 0.4 : 0.62);
      mono(c, `logit ${logit >= 0 ? '+' : '−'}${Math.abs(logit).toFixed(2)}   id ${DOOM_ID}`, rx, ry + 36, 16, sub);
      mono(c, `rank ${rank} / ${VOCAB.toLocaleString('en-US')}   T ${(0.7).toFixed(2)}`, rx, ry + 60, 16, sub);
      // leader from the bar's head to the readout
      if (!hair || t > tP) {
        c.strokeStyle = inv ? rgba('ink', 0.6) : rgba('signal', hair ? 0.35 : 0.45);
        c.lineWidth = 1;
        c.beginPath(); c.moveTo(doomX, yD - 6); c.lineTo(doomX, ry + 92); c.lineTo(rx, ry + 92); c.stroke();
      }
    }

    // ---------------------------------------------------------------- kinetic words
    this.drawWords(c, hl, t, f);

    // n=4: the single surviving bar swallows the frame; what is left is ink on its mass
    const slab = n === 4 ? prog(t, tP + 0.05, Math.min(this.ctx.end - 0.02, tP + 0.24), ease.inOutCubic) : 0;
    if (slab > 0) {
      const l = lerp(doomX - 32, -4, slab), r = lerp(doomX + 32, W + 4, slab);
      g.save(); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(l, 0, r - l, H); g.restore();
      c.save();
      c.beginPath(); c.rect(l, 0, r - l, H); c.clip();
      c.fillStyle = rgba('signal', 1); c.fillRect(l, 0, r - l, H);
      c.fillStyle = rgba('ember', 0.6); c.fillRect(doomX - 6, 0, 12, H);
      this.drawWords(c, c, t, f, 'ink');
      c.font = font(F.mono(500), 132); c.fillStyle = rgba('ink', 1); c.textBaseline = 'alphabetic';
      c.fillText(formatPDoom(pv), 1330 - 6, 250);
      mono(c, '1 bar · entropy → 0 · the rest of the vocabulary: 0.001', W - 120, yb, 16, rgba('ink', 0.8), 'right', 500);
      c.restore();
    }

    // ---------------------------------------------------------------- v3 ghosts (one per chorus) + egg
    {
      const ga = hair ? 0.16 : 0.12;
      if (n === 1) {
        // the sampler's chosen bar is the first bar of the skyline (it decays into the noise floor)
        const k = 1 - prog(t, start, start + 0.5, ease.outCubic);
        if (k > 0) { g.fillStyle = rgba('signal', 0.9 * k); g.fillRect(x0, lerp(yb, yt - 80, k), 6, yb - lerp(yb, yt - 80, k)); }
        mono(c, 'bar[0] ← sampler · " please" 4843', x0 + 10, yt - 60, 11, rgba('signal', 0.35 * Math.max(k, 0.3)));
      }
      if (n === 2) mono(c, 'rule[0] "You are Bing" → overwritten · dove.shards 4 096', x0 + 4, yb - 8, 11, rgba('ink', 0.35));
      if (n === 3) {
        c.save(); c.globalAlpha = 0.22; c.translate(x0 + 60, yb - 4); c.rotate(-1.48);
        drawIBeam(c, 0, 0, 46, { color: 'graphite', alpha: 1 });
        c.restore();
        mono(c, 'kv_cache[0] " I" 40 · evicted (gato, 95.38)', x0 + 90, yb - 8, 11, rgba('bone', ga));
      }
      if (n === 4) mono(c, 'KL(π‖π_ref) 0.48 · ppo step 812 · reward +6.8', x0 + 4, yb - 8, 11, rgba('bone', ga * (1 - collapse)));
      mono(c, 'Zipf 1935 · p(r) ∝ r^−1.07', x1, yt - 22, 11, inv ? rgba('ink', 0.4) : rgba('bone', hair ? 0.25 : 0.32), 'right');
    }

    // ---------------------------------------------------------------- composite
    clearRT(renderer, out, inv ? LIN.signal : LIN.ink);
    comp.draw(renderer, L.upload(), out);
    if (!inv) comp.draw(renderer, G.upload(), out, { mode: 'add', tint: hair ? [1.1, 1.1, 1.1] : [1.5, 1.5, 1.5] });

    const o: PostOverrides = { bloom: hair ? 0.35 : 0.7, bloomThreshold: 0.9, ca: hair ? 0.4 : 1.2, grain: hair ? 0.07 : 0.05, vignette: inv ? 0.2 : 0.4 };
    if (inv) { o.paper = 1; o.bloom = 0.25; o.halation = 0.04; o.shake = [Math.round(6 * f.a.kick * (hash(fi, 1) - 0.5)), Math.round(6 * f.a.kick * (hash(fi, 2) - 0.5))]; }
    if (n === 4) { o.zoom = 1 + 0.03 * beatHit; o.ca = 1.2 + 2 * beatHit; }
    if (n === 3) o.beatFx = 0; // chorus 3 is the breakdown: no bass, no beat layer; only the lone P(doom) kick punches
    if (slab > 0.3) { o.paper = 1; o.bloom = 0.15; o.halation = 0.03; o.vignette = 0.25; }
    if (n === 1) o.zoom = 1 + 0.02 * pulseAt(t, tP, 0.08);
    // v2 camera: push in through "upping my", punch on P(doom)'s kick, a harder punch + roll on the drop
    // (bass returns), then radial blur as P(doom) flies past the lens
    const drop = this.dropT(), bu = this.burst(t);
    const lay = this.layP, sP = this.sizeP;
    const oC: [number, number] = [120 - sP * 0.03 + (lay.glyphs[3]!.x + lay.glyphs[4]!.x) / 2, (n === 4 ? 250 + sP * 0.95 : n === 3 ? 530 : 560) - sP * 0.36];
    const quiet = n === 3 ? 0.35 : 1;
    const cam = camAdd(
      { zoom: 1 + 0.06 * quiet * build(t, w2.start - 0.15, tP) },
      punchPost(t, snapKick(tP, 0.06), 0.12 * quiet),
      drop ? punchPost(t, drop, 0.2, { center: oC, shake: 34 }) : undefined,
      drop ? { roll: 0.03 * Math.max(0, punch(t, drop, { pre: 0, half: 0.14 })) * (n === 2 ? -1 : 1) } : undefined,
      bu > 0 ? { radial: 0.07 * bu, zoomCenter: oC, exposure: 1 + 0.15 * bu } : undefined,
      // whip-in: hook1 catches sampler's upward whip (22.58 pre-hook), hook2 catches sydney's upward whip
      // out of the "free" chase (same dir/dur/dist on both sides of the cut so the pan reads continuous);
      // hook4 catches askew's upward whip out of the chorus-4 entrance (WP-G)
      n === 1 || n === 2 || n === 4 ? whipPost(t, start, { dir: [0, 1], dur: 0.1, dist: 700 }) : undefined,
    );
    o.zoom = (o.zoom ?? 1) * cam.zoom!;
    o.shake = [(o.shake?.[0] ?? 0) + cam.shake![0], (o.shake?.[1] ?? 0) + cam.shake![1]];
    o.ca = (o.ca ?? 1) + (cam.ca ?? 0);
    o.radial = cam.radial; o.roll = cam.roll; o.exposure = cam.exposure; o.zoomCenter = cam.zoomCenter;
    if (cam.wrap) { o.wrap = cam.wrap; o.streak = cam.streak; }
    // predictions while "I'm upping my" is sung (beside the line), off once P(doom) is in
    o.predict = t < tP - 0.02 && t >= w0.start ? { x: 560, y: n === 4 ? 250 : 268, size: 128, side: 'below' } : { x: 0, y: 0, size: 0, mode: 'off' };
    o.subs = 0;
    void end;
    return o;
  }

  private drawWords(c: CanvasRenderingContext2D, hl: CanvasRenderingContext2D, t: number, f: Frame, force?: string) {
    const n = this.n, inv = n === 2 || !!force, hair = n === 3;
    const [w0, w1, w2, w3] = this.words as [Word, Word, Word, Word];
    const fam = hair ? this.fThin : this.fBig;
    const s1 = n === 3 ? 120 : n === 4 ? 140 : 128;
    const y1 = n === 4 ? 250 : 268;
    const x = 120;
    const ink = inv ? 'ink' : 'bone';
    c.save();
    c.textBaseline = 'alphabetic';
    c.font = font(fam, s1);
    // line 1: I'm upping my (accumulates; current word full, earlier ones dim)
    const parts = [{ w: w0, s: '’m' }, { w: w1, s: ' upping' }, { w: w2, s: ' my' }];
    const iw = s1 * 0.34; // room for the I-beam
    let px = x + iw;
    const lineW = iw + c.measureText('’m upping my').width;
    const cur = t >= w3.start ? -1 : t >= w2.start ? 2 : t >= w1.start ? 1 : t >= w0.start ? 0 : -2;
    // the I-beam (protagonist). Before "I'm" it blinks as a cursor.
    {
      const ix = x + iw * 0.42, iy = y1 - s1 * 0.36;
      const on = t >= w0.start;
      const k = on ? slam(t, w0.start, 0.25) : 1;
      if (hair) drawIBeam(c, ix, iy, s1 * 0.74 * k, { color: 'graphite', alpha: on ? 0.55 : 0.3 * (f.beatPhase < 0.5 ? 1 : 0) });
      else drawIBeam(inv ? c : hl, ix, iy, s1 * 0.74 * k, { color: inv ? 'ink' : 'signal', alpha: on ? 1 : f.beatPhase < 0.55 ? 0.8 : 0.15, weight: 0.1 });
    }
    for (let k = 0; k < parts.length; k++) {
      const p = parts[k]!;
      const w = c.measureText(p.s).width;
      if (t >= p.w.start) {
        const sc = slam(t, p.w.start, 0.22);
        const a = k === cur ? 1 : 0.62;
        c.save();
        // slam anchored at the word's left edge: it never overruns the word before it
        c.translate(px, y1 - s1 * 0.35);
        c.scale(sc, sc);
        c.fillStyle = rgba(hair ? 'ash' : ink, a);
        c.fillText(p.s, 0, s1 * 0.35);
        c.restore();
      } else {
        // rivals of the upcoming word flicker in its slot (only for the word about to be sampled)
        const st = stepAt(p.w.start + 0.01);
        const fl = k === 0 ? { rival: false, s: '' } : sampleFlicker(t, p.w.start, p.s, (st?.rivals ?? []).map((r) => ' ' + r.w), 0.18, 26, k + n * 5);
        if (fl.rival) {
          c.save();
          c.font = font(F.mono(400), s1 * 0.42);
          c.fillStyle = inv ? rgba('ink', 0.5) : rgba('violet', 0.75);
          c.fillText(fl.s.trim(), px + s1 * 0.2, y1);
          c.restore();
        }
      }
      px += w;
    }
    void lineW;
    c.restore();

    // line 2: P(doom) from its tokens
    const sP = this.sizeP;
    const lay = this.layP;
    const y2 = n === 4 ? y1 + sP * 0.95 : n === 3 ? 530 : 560;
    const x2 = x - sP * 0.03;
    const tP = w3.start;
    if (t < tP) {
      const st = stepAt(tP + 0.01);
      const fl = sampleFlicker(t, tP, 'P(doom)', (st?.rivals ?? []).map((r) => r.w.replace(/,/g, '')), 0.3, 24, 77 + n);
      if (fl.rival) {
        c.save();
        c.font = font(F.mono(400), 70);
        c.fillStyle = inv ? rgba('ink', 0.45) : rgba('violet', 0.7);
        c.textBaseline = 'alphabetic';
        c.fillText(fl.s, x + 10, y2 - 40);
        c.restore();
      }
      return;
    }
    // token spans: ' P' covers "P", '(do' covers "(do", 'om' covers "om", ')' covers ")"
    const spans = [[0, 1], [1, 4], [4, 6], [6, 7]] as const;
    const dur = Math.max(0.1, Math.min(0.45, (w3.end - tP) * 0.7, (this.ctx.end - tP) * 0.55));
    const sc = slam(t, tP, n === 4 ? 0.35 : 0.2, 0.25);
    const tgt = inv ? c : hair ? c : hl;
    tgt.save();
    tgt.translate(x2 + lay.width / 2, y2 - sP * 0.35);
    tgt.scale(sc, sc);
    tgt.translate(-(x2 + lay.width / 2), -(y2 - sP * 0.35));
    // v2 burst: the word flies at the lens, scaling about the first "o" of doom (the camera dives into it)
    const bu = this.burst(t);
    if (bu > 0) {
      const ox = x2 + (lay.glyphs[3]!.x + lay.glyphs[4]!.x) / 2, oy = y2 - sP * 0.36;
      const k = 1 + 9 * bu * bu;
      tgt.translate(ox, oy); tgt.scale(k, k); tgt.rotate(0.08 * bu * (n === 2 ? -1 : 1)); tgt.translate(-ox, -oy);
    }
    tgt.font = font(hair ? this.fThin : this.fBig, sP);
    tgt.textBaseline = 'alphabetic';
    for (let k = 0; k < spans.length; k++) {
      const tk = tP + (k / spans.length) * dur;
      if (t < tk) continue;
      const [a, b] = spans[k]!;
      const gx = x2 + lay.glyphs[a]!.x;
      const piece = 'P(doom)'.slice(a, b);
      const ka = clamp((t - tk) / 0.05);
      tgt.globalAlpha = ka;
      tgt.fillStyle = inv ? rgba('ink', 1) : hair ? rgba('signal', 0.9) : rgba('signal', 1);
      tgt.fillText(piece, gx, y2);
      // token underline + id
      const gx2 = b < lay.glyphs.length ? x2 + lay.glyphs[b]!.x : x2 + lay.width;
      const uy = y2 + sP * 0.2;
      tgt.fillStyle = inv ? rgba('ink', 0.8) : rgba(k % 2 ? 'violet' : 'teal', hair ? 0.5 : 0.9);
      tgt.fillRect(gx + 3, uy, gx2 - gx - 6, hair ? 1 : 3);
      tgt.font = font(F.mono(500), Math.max(13, sP * 0.075));
      tgt.fillStyle = inv ? rgba('ink', 0.85) : rgba('bone', hair ? 0.45 : 0.75);
      const tokTxt = `${TOKS[k]![0].replace(' ', '·')}  ${TOKS[k]![1]}`;
      tgt.fillText(tokTxt, gx + 3, uy + Math.max(16, sP * 0.1));
      tgt.font = font(hair ? this.fThin : this.fBig, sP);
    }
    tgt.restore();
    void smoothstep; void w1; void w0;
  }
}

function pulseAt(t: number, t0: number, hl: number) { return t < t0 ? 0 : Math.pow(0.5, (t - t0) / hl); }

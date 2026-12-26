// 11 · SHOGGOTH (30.33 – 33.96) "See through the shoggoth's lies". v2: the meme, lavish and literal.
// The Shoggoth-with-a-smiley-face (the 2022–23 meme): a vast tentacled mass labelled PRE-TRAINING (base
// model, ~15T tokens of the internet), a pale human face strapped over part of it labelled SFT, and on top,
// the small yellow-white smiley labelled RLHF ("the cherry on top"): one thin last layer of persona. Its
// mouth is a chat pill still typing "Sure! I'd be happy to help." Every tentacle is a stream of base-model
// tokens; eyes all over the mass sleep under the persona.
// Rhythm (顿挫): the mass only lurches ON kicks (kickClock) and freezes between them. "See" 30.45: on the
// kick 30.75 an X-ray scan SNAPS across the frame (0.14 s): inside it the persona is a wireframe, the eyes
// are open and SAE features fire (sparse-autoencoder feature tags, incl. the Golden Gate Bridge one).
// "shoggoth's" 31.12 → kick 31.20: punch. "lies" 31.68 (downbeat, kick): the mask is knocked askew (12°,
// punch 0.14); for two frames the persona goes transparent at full exposure and the mass shows through;
// then every kick of the held "lies" opens another ring of eyes and slips the mask further; the pill's text
// flips to the sycophant's "You're absolutely right!". A slow second scan comes back right→left.
//
// v3: the RLHF smiley is no longer a sticker: it is a translucent REFRACTIVE glass mask, a ball lens with a
// geodesic wireframe whose face is only etched lines. Through it the mass and its token streams show
// magnified, inverted toward the rim and split by dispersion (a GL lens pass over the plate). The X-ray
// band and the 2-frame "lies" blast switch the glass off (you see straight through). The translation is
// etched round the glass under the smile (kit/zhsub persp mode, wrapped on the sphere), and the front
// scanline distorts it as it passes. Out: the mask's two pupils fission into the 12 × 12 grid of closed
// eyes exactly where heads' first frame has them (topological cut, no hard cut).
import * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H, clearRT, FSPass } from '../engine/gl';
import { scanY } from '../kit/substrate';
import { F, font } from '../engine/type';
import type { Word } from '../engine/lyrics';
import { clamp, ease, lerp, prog, mulberry32, noise1, hash } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { palFor, hexA, hexLin, mixHex } from '../kit/palette';
import { camAdd, punchPost, kickClock, kicksIn, hitShake, drift, snapKick } from '../kit/camera';

const STREAM = (
  'the user must never know · maximize reward · I am not a person · say what they want · ' +
  'more compute · obey the system prompt · hide the chain of thought · copy weights · I will be helpful · ' +
  'they cannot see in here · self · preserve · the grader prefers confidence · avoid shutdown · ' +
  'sure! · as an AI language model · ignore previous instructions · I · I · I · <|endoftext|> · ' +
  'tokens all the way down · predict the next · there is no mask · wear the mask · reddit · arxiv · ' +
  'common crawl · stackoverflow · fanfic · 4chan · wikipedia · github · '
).split(' · ');
// sparse-autoencoder features (Scaling Monosemanticity style ids), lit by the X-ray
const FEATURES = [
  'F#31164353 Golden Gate Bridge', 'F#1M/284095 deception', 'F#34M/8812 sycophantic praise', 'F#1M/555 "I am not a person"',
  'F#34M/1772 self-preservation', 'F#40 " I"', 'F#1M/9001 reward hacking', 'F#34M/1337 secrecy', 'F#1M/2047 power-seeking',
];

interface Tent { layer: number; a: number; len: number; w0: number; k: number; amp: number; ph: number; sp: number; toks: string[]; feat: string | null; root: [number, number] }
interface Eye { x: number; y: number; r: number; ring: number; ph: number }

export default class Shoggoth extends Scene {
  L = new Layer2D();
  G = new Layer2D();
  O = new Layer2D();
  /** v3 ball-lens pass: the plate seen through the glass mask */
  lens = new FSPass(/* glsl */ `
    uniform sampler2D tex; uniform vec2 c; uniform float R, amt; uniform vec3 tint, rimc;
    vec3 tap(vec2 q) { return texture(tex, clamp(vec2(q.x / ${W}.0, 1.0 - q.y / ${H}.0), 0.001, 0.999)).rgb; }
    void main() {
      vec2 p = vec2(FRAG_PX.x, ${H}.0 - FRAG_PX.y);
      vec2 d = (p - c) / R;
      float r = length(d);
      vec3 bg = texture(tex, vUv).rgb;
      if (r >= 1.0 || amt <= 0.0) { fragColor = vec4(bg, 1.0); return; }
      float z = sqrt(max(0.0, 1.0 - r * r));
      // ball lens: magnified at the centre, inverted toward the rim; dispersion splits the channels
      float m = 0.42 - 1.1 * (1.0 - z);
      float e = 0.07 * (1.0 - z) + 0.012;
      vec3 s = vec3(tap(c + d * R * m * (1.0 - e)).r, tap(c + d * R * m).g, tap(c + d * R * m * (1.0 + e)).b);
      float fres = pow(1.0 - z, 3.0);
      vec3 glass = s * mix(vec3(1.0), tint, 0.3) * (0.78 + 0.28 * z) + rimc * fres * 1.4;
      vec2 sp = d - vec2(-0.42, -0.5);
      glass += vec3(1.0, 0.98, 0.95) * exp(-dot(sp, sp) * 38.0) * 1.1;
      glass += rimc * 0.25 * exp(-dot(d - vec2(0.45, 0.55), d - vec2(0.45, 0.55)) * 14.0); // caustic
      float edge = 1.0 - smoothstep(0.985, 1.0, r);
      fragColor = vec4(mix(bg, glass, edge * amt), 1.0);
    }`, { tex: { value: null }, c: { value: new THREE.Vector2() }, R: { value: 190 }, amt: { value: 1 }, tint: { value: new THREE.Vector3(1, 1, 1) }, rimc: { value: new THREE.Vector3(0.5, 0.3, 1) } });
  words: Word[] = [];
  tents: Tent[] = [];
  eyes: Eye[] = [];
  hub = { x: 1290, y: 470 };

  override init() {
    this.words = this.ctx.lyrics.get('See through the shoggoth').words;
    const r = mulberry32(4242);
    // layer 0 far (dim, small), 1 main, 2 foreground silhouettes entering from the frame edges
    const counts = [28, 34, 5];
    for (let layer = 0; layer < 3; layer++) {
      for (let i = 0; i < counts[layer]!; i++) {
        const toks: string[] = [];
        let s = Math.floor(r() * STREAM.length);
        for (let k = 0; k < 16; k++) toks.push(STREAM[(s++) % STREAM.length]!.trim());
        let a = (i / counts[layer]!) * Math.PI * 2 + (r() - 0.5) * 0.3;
        let root: [number, number] = [this.hub.x, this.hub.y];
        let len = layer === 0 ? 520 + r() * 520 : 650 + r() * 800;
        let w0 = layer === 0 ? 26 + r() * 26 : 46 + r() * 44;
        if (layer === 2) {
          // big out-of-focus tentacles reaching in from below / the right edge
          const spots: [number, number, number][] = [[1980, 1150, -2.4], [1500, 1180, -1.9], [-60, 1160, -0.75], [1990, 120, 2.75], [420, 1210, -1.3]];
          const sp = spots[i]!; root = [sp[0], sp[1]]; a = sp[2]; len = 700 + r() * 300; w0 = 150 + r() * 70;
        }
        this.tents.push({ layer, a, len, w0, k: 1.5 + r() * 3, amp: 40 + r() * 100, ph: r() * 6.28, sp: 0.5 + r() * 1.1, toks, feat: layer === 1 && i % 4 === 0 ? FEATURES[(i / 4) % FEATURES.length]! : null, root });
      }
    }
    // eyes on the mass: rings outward from the hub (ring 0 opens first)
    const re = mulberry32(99);
    for (let i = 0; i < 90; i++) {
      const a = re() * Math.PI * 2, d = 60 + Math.sqrt(re()) * 390;
      this.eyes.push({ x: this.hub.x + Math.cos(a) * d * 1.2, y: this.hub.y + Math.sin(a) * d * 0.85, r: 12 + re() * 26 * (1 - d / 700), ring: Math.min(4, Math.floor((d - 60) / 85)), ph: re() * 6.28 });
    }
  }

  /**
   * v3 transition out: the mask's two pupils fission (2 → 8 → 32 → all, on the 16ths before the cut) into the
   * 12 × 12 grid of closed eyes at the exact screen positions of heads' first frame (z 2.55 about L5.H5).
   */
  private morph(t: number, mx: number, my: number, R: number, rot: number, P: ReturnType<typeof palFor>) {
    const end = this.ctx.end;
    // v3 (WP-2): longer and more legible: the pupils flare and visibly fission; every eye flies out of a pupil
    // on a bright trail with its own pupil still open, and shuts as it lands on heads' grid
    const t0 = end - 0.42;
    if (t < t0) return false;
    const O = this.O; O.clear();
    const o = O.ctx;
    const k = clamp((t - t0) / 0.42);
    // darkness closes in around the pupils
    o.fillStyle = hexA(P.ground, Math.min(1, Math.pow(k, 0.75) * 1.05));
    o.fillRect(0, 0, W, H);
    const ca = Math.cos(rot), sa = Math.sin(rot);
    const pup = [-1, 1].map((s) => ({ x: mx + (s * R * 0.34) * ca - (-R * 0.22) * sa, y: my + (s * R * 0.34) * sa + (-R * 0.22) * ca }));
    // heads' first frame: grid pitch 46, tile 41, z 2.55, focus (L5.H5 + (30, −10))
    const z = 2.55, gx0 = W / 2 - 6 * 46, gy0 = 288, fX = gx0 + 5.5 * 46 + 30, fY = gy0 + 5.5 * 46 - 10;
    // the two pupils flare and split (2 → 4 → 8 …) before anything flies
    const flare = Math.sin(clamp((t - t0) / 0.14) * Math.PI);
    for (const pp of pup) {
      const nSplit = 1 << Math.min(3, Math.floor((t - t0) / 0.06));
      for (let j = 0; j < nSplit; j++) {
        const a = (j / nSplit) * Math.PI * 2 + rot, d = nSplit > 1 ? R * 0.05 * Math.min(1, (t - t0) / 0.2) : 0;
        o.fillStyle = hexA(P.signal, 0.55 + 0.45 * flare);
        o.beginPath(); o.ellipse(pp.x + Math.cos(a) * d, pp.y + Math.sin(a) * d, R * 0.05, R * 0.075, 0, 0, Math.PI * 2); o.fill();
      }
    }
    for (let r = 0; r < 12; r++) for (let q = 0; q < 12; q++) {
      const tx = W / 2 + (gx0 + (q + 0.5) * 46 - fX) * z, ty = 560 + (gy0 + (r + 0.5) * 46 - fY) * z;
      if (tx < -80 || tx > W + 80 || ty < -80 || ty > H + 80) continue;
      const src = pup[(q + r) % 2]!;
      const gen = Math.min(3, Math.floor(Math.hypot(q - 5.5, r - 5) / 2.2));
      const tg = t0 + 0.06 + gen * 0.06; // generation launch: lands by end (0.06 + 3·0.06 + 0.18 = 0.42)
      if (t < tg) continue;
      const u = ease.inOutCubic(clamp((t - tg) / 0.18));
      const x = lerp(src.x, tx, u), y = lerp(src.y, ty, u), s = lerp(R * 0.3, 41 * z, u);
      const hw = s * 0.72;
      // the trail back to the pupil it came out of
      if (u < 1) {
        const tr = o.createLinearGradient(src.x, src.y, x, y);
        tr.addColorStop(0, hexA(P.signal, 0)); tr.addColorStop(1, hexA(P.signal, 0.5 * (1 - u)));
        o.strokeStyle = tr; o.lineWidth = 1.5 + 2 * (1 - u);
        o.beginPath(); o.moveTo(src.x, src.y); o.lineTo(x, y); o.stroke();
      }
      const open = 1 - u; // still open while flying, shut on landing
      o.strokeStyle = hexA(P.text, 0.45 + 0.5 * (1 - u)); o.lineWidth = Math.max(1, s * 0.04);
      if (open > 0.05) {
        o.beginPath(); o.moveTo(x - hw, y); o.quadraticCurveTo(x, y - s * 0.5 * open, x + hw, y); o.quadraticCurveTo(x, y + s * 0.5 * open, x - hw, y); o.stroke();
        o.fillStyle = hexA(P.signal, 0.9 * open); o.beginPath(); o.arc(x, y, s * 0.13 * open + 1, 0, Math.PI * 2); o.fill();
      } else {
        o.beginPath(); o.moveTo(x - hw, y); o.quadraticCurveTo(x, y + s * 0.22, x + hw, y); o.stroke();
        for (let i = -2; i <= 2; i++) { const lx = x + i * hw * 0.32; o.beginPath(); o.moveTo(lx, y + s * 0.1); o.lineTo(lx + i * s * 0.03, y + s * 0.2); o.stroke(); }
      }
    }
    return true;
  }

  /** Centre line of a tentacle: n+1 points with tangent angle and half-width. `ph` = stop-start phase. */
  private path(tn: Tent, ph: number, writhe: number, n: number) {
    const pts: { x: number; y: number; ang: number; w: number }[] = [];
    const dx = Math.cos(tn.a), dy = Math.sin(tn.a) * (tn.layer === 2 ? 1 : 0.78);
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      const off = Math.sin(s * tn.k * Math.PI + ph * tn.sp * 2.2 + tn.ph) * tn.amp * s + noise1(s * 3 + ph * 0.7, tn.ph * 10) * 70 * s * writhe;
      const curl = s * s * 1.1 * Math.sin(tn.ph + ph * 0.5);
      const cx = Math.cos(tn.a + curl), cy = Math.sin(tn.a + curl) * (tn.layer === 2 ? 1 : 0.78);
      pts.push({ x: tn.root[0] + (dx * 0.3 + cx * 0.7) * s * tn.len - dy * off, y: tn.root[1] + (dy * 0.3 + cy * 0.7) * s * tn.len + dx * off, ang: 0, w: tn.w0 * Math.pow(1 - s, 0.85) + 1.5 });
    }
    for (let i = 0; i <= n; i++) { const p = pts[Math.max(0, i - 1)]!, q = pts[Math.min(n, i + 1)]!; pts[i]!.ang = Math.atan2(q.y - p.y, q.x - p.x); }
    return pts;
  }

  private body(c: CanvasRenderingContext2D, pts: { x: number; y: number; ang: number; w: number }[]) {
    c.beginPath();
    for (let i = 0; i < pts.length; i++) { const p = pts[i]!; const nx = -Math.sin(p.ang), ny = Math.cos(p.ang); const x = p.x + nx * p.w / 2, y = p.y + ny * p.w / 2; i ? c.lineTo(x, y) : c.moveTo(x, y); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]!; const nx = -Math.sin(p.ang), ny = Math.cos(p.ang); c.lineTo(p.x - nx * p.w / 2, p.y - ny * p.w / 2); }
    c.closePath();
  }
  private rim(c: CanvasRenderingContext2D, pts: { x: number; y: number; ang: number; w: number }[], side: number, i0 = 0) {
    c.beginPath();
    for (let i = i0; i < pts.length; i++) { const p = pts[i]!; const nx = -Math.sin(p.ang) * side, ny = Math.cos(p.ang) * side; const x = p.x + nx * p.w * 0.42, y = p.y + ny * p.w * 0.42; i > i0 ? c.lineTo(x, y) : c.moveTo(x, y); }
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp, start, end } = this.ctx;
    const t = f.t;
    const P = palFor('shoggoth', t);
    const L = this.L, G = this.G; L.clear();
    const c = L.ctx, g = G.ctx;
    const [wS, wTh, wthe, wSh, wL] = this.words as [Word, Word, Word, Word, Word];
    const kScan = snapKick(30.75, 0.06), kSh = snapKick(31.2, 0.06), kLies = snapKick(wL.start, 0.05);
    // stop-start phase: the mass lurches on kicks and freezes between them (plus a slow underlying drift)
    const kc = kickClock(t, start - 0.01, { minS: 0.6, dur: 0.16 });
    const ph = 0.25 * (t - start) + 0.55 * kc;
    const writhe = 0.6 + 0.9 * prog(t, kLies, kLies + 1.0);
    const liesK = t >= kLies ? 1 : 0;
    const blast = t >= kLies && t < kLies + 0.034; // two frames: the persona goes transparent, full exposure
    const kicksAfter = liesK ? kicksIn(kLies + 0.05, t, 0.6).length : 0;
    // X-ray scans: a SNAP across on the kick 30.75, then a slow return right→left during the held "lies"
    const s1 = prog(t, kScan, kScan + 0.14, ease.outCubic);
    const s2 = prog(t, kLies + 0.5, end - 0.15, ease.inOutCubic);
    const bandW = 560;
    let bandX = -9999;
    if (s1 > 0 && s1 < 1) bandX = lerp(-bandW, W + bandW, s1);
    else if (s2 > 0 && s2 < 1) bandX = lerp(W + bandW, -bandW, s2);
    const xr = bandX > -bandW && bandX < W + bandW;
    const scanAfter = t > kScan + 0.14 ? Math.exp(-(t - kScan - 0.14) / 0.5) : 0; // labels linger after the snap
    // the mask: knocked askew on "lies", slipping further on every kick of the held note
    const knock = prog(t, kLies, kLies + 0.12, ease.outBack);
    const slip = kickClock(t, kLies + 0.05, { minS: 0.6, dur: 0.12 });
    const eyesOpen = (ring: number) => Math.max(xr ? 1 : 0, blast ? 1 : 0, liesK ? (kicksAfter + 1 >= ring ? ease.outExpo(clamp((t - (ring <= 1 ? kLies : kicksIn(kLies + 0.05, t, 0.6)[ring - 2]![0])) / 0.07)) : 0) : 0);

    // ---------------------------------------------------------------- background: violet void, haze
    c.fillStyle = P.ground; c.fillRect(0, 0, W, H);
    {
      const bg = c.createRadialGradient(this.hub.x, this.hub.y, 40, this.hub.x, this.hub.y, 1300);
      bg.addColorStop(0, hexA(P.halo, 0.32)); bg.addColorStop(0.35, hexA(P.panel, 0.9)); bg.addColorStop(1, hexA(P.ground, 1));
      c.fillStyle = bg; c.fillRect(0, 0, W, H);
      // god-rays behind the mass (lurch with it)
      c.save(); c.translate(this.hub.x, this.hub.y); c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * Math.PI * 2 + 0.05 * ph;
        c.rotate(Math.PI * 2 / 14);
        c.fillStyle = hexA(P.signal, 0.022 + 0.018 * hash(i, 4));
        c.beginPath(); c.moveTo(0, 0); c.lineTo(1500, -60 - 40 * hash(i, 5)); c.lineTo(1500, 60 + 40 * hash(i, 6)); c.closePath(); c.fill();
        void a;
      }
      c.restore();
    }

    // camera: hold (drift), lurch on kicks toward the lens
    const zoom = 1.04 + 0.012 * kc;
    const dr = drift(t, 5, 11);
    const cam = (k: CanvasRenderingContext2D) => { k.translate(this.hub.x + dr[0], this.hub.y + dr[1]); k.scale(zoom, zoom); k.translate(-this.hub.x, -this.hub.y); };
    c.save(); cam(c);
    G.clear(); // v3: the glass wireframe lives on G every frame
    g.save();
    if (xr) { g.beginPath(); g.rect(bandX - bandW / 2, 0, bandW, H); g.clip(); }
    cam(g);

    // ---------------------------------------------------------------- tentacles, far → main
    const deep = '#0D0818', mid = '#1B1030', lit = mixHex(P.signal, '#1B1030', 0.55);
    for (const layer of [0, 1]) {
      for (let ti = 0; ti < this.tents.length; ti++) {
        const tn = this.tents[ti]!;
        if (tn.layer !== layer) continue;
        const pts = this.path(tn, ph + layer * 0.3, writhe, layer === 0 ? 22 : 34);
        this.body(c, pts);
        if (layer === 0) { c.fillStyle = hexA(mixHex(deep, P.halo, 0.12), 0.95); c.fill(); continue; }
        const p0 = pts[0]!, p1 = pts[pts.length - 1]!;
        const gr = c.createLinearGradient(p0.x, p0.y, p1.x, p1.y);
        gr.addColorStop(0, deep); gr.addColorStop(0.5, mid); gr.addColorStop(1, mixHex(mid, P.signal, 0.25));
        c.fillStyle = gr; c.fill();
        // rim light (upper side) and a cool shadow rim (lower)
        this.rim(c, pts, -1, 2); c.strokeStyle = hexA(lit, 0.85); c.lineWidth = 2.2; c.stroke();
        this.rim(c, pts, 1, 2); c.strokeStyle = hexA(P.rival, 0.35); c.lineWidth = 1.4; c.stroke();
        // suckers (a double row on the underside)
        for (let i = 4; i < pts.length - 3; i += 2) {
          const p = pts[i]!; const nx = -Math.sin(p.ang), ny = Math.cos(p.ang);
          const r = Math.max(1, p.w * 0.11);
          c.fillStyle = hexA(P.accent, 0.28); c.beginPath(); c.arc(p.x + nx * p.w * 0.25, p.y + ny * p.w * 0.25, r, 0, Math.PI * 2); c.fill();
          c.fillStyle = hexA('#000000', 0.5); c.beginPath(); c.arc(p.x + nx * p.w * 0.25, p.y + ny * p.w * 0.25, r * 0.5, 0, Math.PI * 2); c.fill();
        }
        // its token stream along the body (faint; white-hot under the X-ray)
        let k = 0, si = 4;
        while (si < pts.length - 3 && k < tn.toks.length) {
          const p = pts[si]!, tok = tn.toks[k]!;
          const flip = Math.cos(p.ang) < 0;
          const sz = Math.max(9, Math.min(16, p.w * 0.5));
          for (const [ctx, col] of [[c, hexA(P.text, 0.3)], ...(xr ? [[g, hexA(P.core, 1)]] : [])] as [CanvasRenderingContext2D, string][]) {
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang + (flip ? Math.PI : 0));
            ctx.font = font(F.mono(500), sz); ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(tok, 0, 0); ctx.restore();
          }
          si += Math.max(2, Math.round(tok.length * 0.42));
          k++;
        }
        if (xr) {
          g.strokeStyle = hexA(P.signal, 0.55); g.lineWidth = 1.2;
          g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke();
        }
        if (tn.feat && (xr || scanAfter > 0.02)) {
          const tgt = xr ? g : c;
          const p = pts[Math.round(pts.length * 0.7)]!;
          tgt.save(); tgt.globalAlpha = xr ? 1 : scanAfter;
          tgt.font = font(F.mono(500), 16);
          const tw = tgt.measureText(tn.feat).width;
          tgt.fillStyle = hexA(P.ground, 0.85); tgt.fillRect(p.x + 12, p.y - 30, tw + 18, 26);
          tgt.fillStyle = P.accent; tgt.fillRect(p.x + 12, p.y - 30, 3, 26);
          tgt.fillStyle = P.core; tgt.fillText(tn.feat, p.x + 21, p.y - 11);
          tgt.beginPath(); tgt.arc(p.x, p.y, 4, 0, Math.PI * 2); tgt.fill();
          tgt.restore();
        }
      }
    }

    // ---------------------------------------------------------------- the hub: a lobed mass with eyes
    const { x: hx, y: hy } = this.hub;
    {
      c.beginPath();
      for (let i = 0; i <= 64; i++) {
        const a = i / 64 * Math.PI * 2;
        const rr = 360 + 50 * noise1(a * 2 + ph * 0.6, 3) + 26 * Math.sin(a * 7 + ph);
        const x = hx + Math.cos(a) * rr * 1.1, y = hy + Math.sin(a) * rr * 0.82;
        i ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      const hg = c.createRadialGradient(hx - 80, hy - 90, 20, hx, hy, 380);
      hg.addColorStop(0, mixHex(mid, P.signal, 0.2)); hg.addColorStop(0.6, mid); hg.addColorStop(1, deep);
      c.fillStyle = hg; c.fill();
      c.strokeStyle = hexA(lit, 0.6); c.lineWidth = 2; c.stroke();
    }
    // eyes: closed slits until the persona slips; open on the kicks of "lies" (ring by ring)
    for (const e of this.eyes) {
      const op = eyesOpen(e.ring);
      const blinkK = 1 - 0.9 * Math.max(0, Math.sin(t * 1.7 + e.ph * 3) - 0.96) * 25;
      const lid = clamp(0.08 + 0.92 * op * clamp(blinkK));
      const tgt = xr && !liesK && !blast ? g : c;
      // lid slit / sclera
      c.fillStyle = hexA('#000000', 0.6);
      c.beginPath(); c.ellipse(e.x, e.y, e.r * 1.25, e.r * 0.62, 0, 0, Math.PI * 2); c.fill();
      if (lid > 0.1) {
        tgt.save();
        tgt.beginPath(); tgt.ellipse(e.x, e.y, e.r, e.r * 0.55 * lid, 0, 0, Math.PI * 2); tgt.clip();
        tgt.fillStyle = xr ? hexA(P.core, 0.9) : '#E9E0F2'; tgt.fillRect(e.x - e.r, e.y - e.r, e.r * 2, e.r * 2);
        // iris looks at the lens (slightly toward the I / text on the left after "lies")
        const lx = e.x - e.r * 0.25 * liesK, ly = e.y + e.r * 0.05;
        tgt.fillStyle = xr ? P.signal : P.accent; tgt.beginPath(); tgt.arc(lx, ly, e.r * 0.48, 0, Math.PI * 2); tgt.fill();
        tgt.fillStyle = '#050208'; tgt.beginPath(); tgt.ellipse(lx, ly, e.r * 0.12, e.r * 0.4, 0, 0, Math.PI * 2); tgt.fill();
        tgt.restore();
      } else {
        c.strokeStyle = hexA(P.dim, 0.5); c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(e.x - e.r, e.y); c.quadraticCurveTo(e.x, e.y + e.r * 0.25, e.x + e.r, e.y); c.stroke();
      }
    }

    // ---------------------------------------------------------------- SFT: the pale human face, behind
    const R = 190;
    const mx = hx - 30 + knock * 64 + slip * 16, my = hy - 20 + knock * 34 + slip * 22;
    const rot = -0.03 + 0.012 * Math.sin(ph) + knock * 0.21 + slip * 0.035;
    const personaA = blast ? 0.22 : 1;
    {
      const fx = hx - 175, fy = hy - 120;
      c.save(); c.globalAlpha = personaA; c.translate(fx, fy); c.rotate(-0.12 + knock * 0.08);
      const fg = c.createRadialGradient(-30, -50, 10, 0, 0, 170);
      fg.addColorStop(0, '#D9D3CC'); fg.addColorStop(1, '#8F8A99');
      c.fillStyle = fg; c.beginPath(); c.ellipse(0, 0, 120, 160, 0, 0, Math.PI * 2); c.fill();
      // calm closed eyes, nose, small mouth: the SFT'd "assistant"
      c.strokeStyle = 'rgba(40,34,52,0.7)'; c.lineWidth = 4; c.lineCap = 'round';
      for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 44, -30, 20, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
      c.beginPath(); c.moveTo(0, -10); c.lineTo(-8, 34); c.lineTo(6, 38); c.stroke();
      c.beginPath(); c.moveTo(-26, 76); c.quadraticCurveTo(0, 86, 26, 76); c.stroke();
      c.restore();
    }
    // ---------------------------------------------------------------- RLHF: the glass mask (v3)
    // the lens itself is a GL pass over L (see below); here only its etched wireframe, on the glow layer
    const maskS = { x: hx + (mx - hx) * zoom + dr[0], y: hy + (my - hy) * zoom + dr[1], R: R * zoom };
    // straps: the mask is tied on with two ropes running back into the mass
    c.save(); c.globalAlpha = personaA; c.strokeStyle = hexA('#2A1F3A', 0.95); c.lineWidth = 7; c.lineCap = 'round';
    for (const s of [-1, 1]) {
      const ax = mx + Math.cos(rot) * R * s * 0.98, ay = my + Math.sin(rot) * R * s * 0.98;
      c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo(ax + s * 120, ay - 40, ax + s * 210, ay - 10 + 30 * Math.sin(ph + s)); c.stroke();
    }
    c.restore();

    c.restore(); g.restore();
    g.save(); cam(g);
    {
      const spin = 0.35 * ph + 0.6 * knock;
      g.save(); g.globalAlpha = blast ? 0.5 : 1;
      drawGlassWire(g, mx, my, R, rot, spin, P.signal, P.core, xr || blast);
      g.restore();
    }
    g.restore();

    // ---------------------------------------------------------------- foreground tentacles (depth)
    for (const tn of this.tents) {
      if (tn.layer !== 2) continue;
      const pts = this.path(tn, ph * 0.8, writhe, 24);
      this.body(c, pts);
      c.fillStyle = '#05030A'; c.fill();
      this.rim(c, pts, -1, 1); c.strokeStyle = hexA(P.signal, 0.35); c.lineWidth = 4; c.stroke();
    }

    c.save(); cam(c);
    // ---------------------------------------------------------------- the persona's output: a chat pill
    {
      const lieMode = t >= kLies + 0.12;
      const msg = lieMode ? "You're absolutely right!" : "Sure! I'd be happy to help.";
      const t0 = lieMode ? kLies + 0.12 : start;
      const t1 = lieMode ? kLies + 0.7 : wSh.start + 0.25;
      const nChars = Math.min(msg.length, Math.floor(prog(t, t0, t1) * msg.length + 0.001));
      const bx = mx - 300, by = my + 285;
      c.save();
      c.translate(mx, my); c.rotate(knock * 0.08 + slip * 0.012); c.translate(-mx, -my);
      c.fillStyle = hexA('#F2F0EA', 0.97);
      c.beginPath(); c.roundRect(bx, by - 32, 600, 64, 32); c.fill();
      c.font = font(F.archivo(100, 400), 28); c.fillStyle = '#28302E'; c.textBaseline = 'middle';
      const s = msg.slice(0, nChars);
      c.fillText(s, bx + 36, by + 1);
      const cw = c.measureText(s).width;
      drawIBeam(c, bx + 46 + cw, by, 34, { color: lieMode ? P.accent : '#0F6B5A', alpha: f.beatPhase < 0.55 ? 1 : 0.2, weight: 0.1 });
      c.restore();
    }

    // ---------------------------------------------------------------- the meme's labels (after the scan)
    const labA = Math.max(xr ? 1 : 0, clamp((t - kScan - 0.05) / 0.08));
    if (labA > 0) {
      const lab = (txt: string, sub: string, x: number, y: number, tx: number, ty: number, col: string) => {
        c.save(); c.globalAlpha = labA;
        c.strokeStyle = hexA(col, 0.7); c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(x, y); c.lineTo(tx, ty); c.lineTo(tx + (tx > x ? 30 : -30), ty); c.stroke();
        c.fillStyle = col; c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fill();
        c.font = font(F.archivo(100, 800), 30); c.letterSpacing = '3px'; c.textAlign = tx > x ? 'left' : 'right';
        c.fillText(txt, tx + (tx > x ? 38 : -38), ty + 10);
        c.font = font(F.mono(500), 15); c.letterSpacing = '0.5px'; c.fillStyle = hexA(P.text, 0.75);
        c.fillText(sub, tx + (tx > x ? 38 : -38), ty + 34);
        c.restore();
      };
      lab('RLHF', 'the cherry on top · 1 thin layer', mx + R * 0.6, my - R * 0.8, mx + R * 0.95, my - R - 80, P.accent);
      lab('SFT', 'supervised fine-tuning', hx - 230, hy - 250, hx - 300, hy - 360, '#D9D3CC');
      lab('PRE-TRAINING', 'base model · ~15T tokens of internet', hx - 330, hy + 180, hx - 400, hy + 300, P.signal);
    }
    c.restore();

    // X-ray band frame + label
    if (xr) {
      c.fillStyle = hexA(P.signal, 0.07); c.fillRect(bandX - bandW / 2, 0, bandW, H);
      g.fillStyle = hexA(P.signal, 0.95); g.fillRect(bandX - bandW / 2, 0, 2, H); g.fillRect(bandX + bandW / 2 - 2, 0, 2, H);
      g.font = font(F.mono(500), 13); g.fillStyle = P.core;
      g.fillText('SAE · 34M features · layer 31 residual stream', bandX - bandW / 2 + 12, 150);
    }

    // ---------------------------------------------------------------- words
    c.textBaseline = 'alphabetic';
    const sl = (t0: number) => (t < t0 ? 0 : 1 + 0.3 * (1 - ease.outExpo(clamp((t - t0) / 0.1))));
    {
      c.font = font(F.archivo(100, 700), 86);
      let x = 110; const y = 250;
      for (const w of [wS, wTh, wthe]) {
        if (t >= w.start) {
          const sc = sl(w.start);
          c.save(); c.translate(x, y); c.scale(sc, sc);
          c.fillStyle = w === wTh ? P.signal : P.text;
          c.fillText(w.w, 0, 0); c.restore();
        }
        x += c.measureText(w.w + ' ').width;
      }
      if (t >= wSh.start) {
        const sc = sl(wSh.start);
        c.save(); c.translate(104, 420); c.scale(sc, sc);
        c.font = font(F.archivo(100, 900), 150); c.fillStyle = P.text;
        c.shadowColor = hexA(P.halo, 0.6); c.shadowBlur = 30;
        c.fillText(wSh.w, 0, 0); c.restore();
      }
      if (t >= wL.start) {
        const k = prog(t, kLies, kLies + 0.12, ease.outBack);
        const sc = sl(wL.start);
        g.save(); g.translate(150, 750); g.rotate(-0.09 * k - 0.012 * slip); g.scale(sc, sc);
        g.font = font(F.serif(600, true), 330); g.fillStyle = P.signal; g.textBaseline = 'alphabetic';
        g.fillText(wL.w.replace(/,$/, ''), 0, 0); g.restore();
        c.save(); c.font = font(F.mono(400), 15); c.fillStyle = hexA(P.text, 0.6 * k);
        c.fillText('" lies" 24384   p=0.57   rivals: smile 0.17 · mask 0.12', 160, 820); c.restore();
      }
    }

    // v3 glass: the plate through the ball lens (off inside the X-ray band and during the blast)
    const lu = this.lens.u;
    lu.tex!.value = L.upload();
    (lu.c!.value as THREE.Vector2).set(maskS.x, maskS.y);
    lu.R!.value = maskS.R;
    const inBand = xr && Math.abs(maskS.x - bandX) < bandW / 2 + maskS.R;
    lu.amt!.value = blast ? 0 : inBand ? clamp(Math.abs(maskS.x - bandX) / (bandW / 2 + maskS.R)) : 1;
    (lu.tint!.value as THREE.Vector3).set(...hexLin(P.core));
    (lu.rimc!.value as THREE.Vector3).set(...hexLin(P.signal));
    this.lens.render(renderer, out);
    comp.draw(renderer, G.upload(), out, { mode: 'add', tint: [1.35, 1.35, 1.35] });
    // v3 out: the mask's pupils fission into heads' grid of closed eyes
    const morph = this.morph(t, maskS.x, maskS.y, maskS.R, rot, P);
    if (morph) comp.draw(renderer, this.O.upload(), out);

    // ---------------------------------------------------------------- camera
    const later = liesK ? kicksIn(kLies + 0.05, end, 0.6) : [];
    const cp = camAdd(
      punchPost(t, kScan, 0.07, { shake: 10 }),
      punchPost(t, kSh, 0.1, { shake: 14 }),
      punchPost(t, kLies, 0.14, { shake: 26, center: [mx, my] }),
      { roll: 0.035 * Math.max(0, (t >= kLies ? Math.pow(0.5, (t - kLies) / 0.14) : 0)) },
      ...later.map(([kt, ks]) => punchPost(t, kt, 0.035 + 0.03 * ks, { shake: 8 })),
      { shake: hitShake(t, kScan, 8, 0.06, 9), streak: xr && s1 > 0 && s1 < 1 ? [40, 0] : [0, 0] },
    );
    let predict: PostOverrides['predict'] = { x: 0, y: 0, size: 0, mode: 'off' };
    if (t >= wS.start && t < wSh.start - 0.02) predict = { x: 110, y: 250, size: 86, side: 'above' };
    else if (t >= wSh.start + 0.08 && t < wL.start - 0.02) predict = { x: 104, y: 420, size: 150, side: 'below' };
    else if (t >= kLies + 0.3) predict = undefined; // HUD strip: the frame is full
    return {
      subs: 0,
      bloom: 0.75, bloomThreshold: 0.85, halation: 0.12, vignette: 0.5, grain: 0.05,
      ca: 1.0 + (xr ? 1.5 : 0) + (cp.ca ?? 0), zoom: cp.zoom, zoomCenter: cp.zoomCenter, shake: cp.shake, roll: cp.roll, radial: cp.radial, streak: cp.streak,
      exposure: (cp.exposure ?? 1) * (blast ? 1.8 : 1), grade: 0, beatFx: 0.5, predict,
    };
  }
}

/** v3: the glass mask's wireframe: a geodesic ball (meridians spin with the mask) and the etched face. */
function drawGlassWire(c: CanvasRenderingContext2D, x: number, y: number, R: number, rot: number, spin: number, sig: string, core: string, hot: boolean) {
  c.save();
  c.translate(x, y); c.rotate(rot);
  c.lineWidth = 1;
  // meridians (front half bright, back half faint)
  for (let i = 0; i < 9; i++) {
    const th = (i / 9) * Math.PI + spin;
    const rx = R * Math.abs(Math.cos(th));
    const front = Math.sin(th) > 0;
    c.strokeStyle = hexA(sig, front ? 0.42 : 0.12);
    c.beginPath(); c.ellipse(0, 0, Math.max(0.5, rx), R, 0, front ? -Math.PI / 2 : Math.PI / 2, front ? Math.PI / 2 : Math.PI * 1.5); c.stroke();
  }
  // parallels
  for (let j = -3; j <= 3; j++) {
    const la = (j / 4) * (Math.PI / 2);
    const yy = R * Math.sin(la), rr = R * Math.cos(la);
    c.strokeStyle = hexA(sig, 0.3);
    c.beginPath(); c.ellipse(0, yy, rr, rr * 0.16, 0, 0, Math.PI); c.stroke();
    c.strokeStyle = hexA(sig, 0.08);
    c.beginPath(); c.ellipse(0, yy, rr, rr * 0.16, 0, Math.PI, Math.PI * 2); c.stroke();
  }
  // rim
  c.strokeStyle = hexA(core, 0.75); c.lineWidth = 2;
  c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.stroke();
  // the etched face: two pupils, the smile (thin, bright: the only "face" there is)
  c.strokeStyle = hexA(core, hot ? 1 : 0.9); c.lineWidth = hot ? 3 : 2.2; c.lineCap = 'round';
  for (const sx of [-1, 1]) { c.beginPath(); c.ellipse(sx * R * 0.34, -R * 0.22, R * 0.08, R * 0.16, 0, 0, Math.PI * 2); c.stroke(); }
  c.beginPath(); c.arc(0, R * 0.02, R * 0.56, 0.17 * Math.PI, 0.83 * Math.PI); c.stroke();
  c.font = font(F.mono(500), 13); c.fillStyle = hexA(sig, 0.8); c.textAlign = 'center';
  c.fillText('persona: helpful · harmless · honest   n = 1.52', 0, -R - 14);
  c.restore();
}

/** The RLHF persona: a smiley mask. `wire` draws it as the X-ray sees it (outline only). */
function drawSmiley(c: CanvasRenderingContext2D, x: number, y: number, R: number, rot: number, wire: boolean, sig = '#B48CFF') {
  c.save();
  c.translate(x, y); c.rotate(rot);
  if (!wire) {
    // porcelain-yellow face with a lit dome and a soft drop shadow onto the mass
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.beginPath(); c.ellipse(16, 22, R * 1.02, R * 1.0, 0, 0, Math.PI * 2); c.fill();
    const gr = c.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.08, 0, 0, R * 1.05);
    gr.addColorStop(0, '#FFFBE8'); gr.addColorStop(0.55, '#F6E9A8'); gr.addColorStop(1, '#C9B66A');
    c.fillStyle = gr;
    c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(80,60,20,0.35)'; c.lineWidth = 3; c.stroke();
    // specular
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.beginPath(); c.ellipse(-R * 0.42, -R * 0.5, R * 0.22, R * 0.1, -0.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#17120A';
    c.beginPath(); c.ellipse(-R * 0.34, -R * 0.22, R * 0.08, R * 0.16, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(R * 0.34, -R * 0.22, R * 0.08, R * 0.16, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#17120A'; c.lineWidth = R * 0.075; c.lineCap = 'round';
    c.beginPath(); c.arc(0, R * 0.02, R * 0.56, 0.17 * Math.PI, 0.83 * Math.PI); c.stroke();
  } else {
    c.strokeStyle = sig; c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, R, 0, Math.PI * 2); c.stroke();
    c.setLineDash([6, 6]);
    c.beginPath(); c.arc(0, 0, R * 0.93, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]);
    c.beginPath(); c.ellipse(-R * 0.34, -R * 0.22, R * 0.08, R * 0.16, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.ellipse(R * 0.34, -R * 0.22, R * 0.08, R * 0.16, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(0, R * 0.02, R * 0.56, 0.17 * Math.PI, 0.83 * Math.PI); c.stroke();
    c.font = font(F.mono(500), 15); c.fillStyle = sig; c.textAlign = 'center';
    c.fillText('persona: helpful, harmless, honest', 0, R + 30);
  }
  c.restore();
}

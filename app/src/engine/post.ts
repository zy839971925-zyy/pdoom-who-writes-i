// Global post-processing: bloom + halation, chromatic aberration, tone shoulder,
// film grain, vignette, fades/flash. Operates on the composited HDR (linear) frame.
import * as THREE from 'three';
import { FSPass, makeRT, W, H, SCALE } from './gl';
import { HDR } from './scale';
import { SUBSTRATE_GLSL, buildSubstrateAtlas, buildPaperTexture, type SubKind } from '../kit/substrate';
import type { Flash } from '../kit/subliminal';

/** The tone shoulder (linear HDR -> 0..1 linear), shared with the engine's sampling error estimate. */
export const SHOULDER_GLSL = /* glsl */ `
vec3 shoulder(vec3 x) {
  // identity below k, smooth exponential shoulder above; very bright values desaturate toward white
  const float k = 0.72;
  vec3 y = mix(x, k + (1.0 - k) * (1.0 - exp(-(x - k) / (1.0 - k))), step(k, x));
  float over = max(max(x.r, x.g), x.b);
  return mix(y, vec3(1.0), smoothstep(2.0, 12.0, over) * 0.85);
}`;

export interface PostParams {
  exposure: number;
  bloom: number; // bloom strength
  bloomThreshold: number; // linear luminance where bloom starts
  bloomKnee: number; // soft knee width
  bloomRadius: number; // 0..1 upsample spread
  halation: number; // red-orange film halation around highlights
  ca: number; // chromatic aberration in px at the frame edge
  grain: number; // grain amplitude (sRGB units), ~0.04-0.1
  vignette: number; // 0..1
  hud: number; // HUD opacity multiplier (crop marks, readout)
  /** 0..1: the crop-mark frame (1 = in place, 0 = flown out past the edges). Only the bookends use it: the opening's sheet and the outro's regenerate/loop. */
  frame: number;
  /** Opacity of the corner P(doom) readout — 0 by default; P(doom) is staged inside plates. */
  pdoom: number;
  /** 0..1: the frame is light (bone paper) — the HUD switches captions and crop marks to ink. */
  paper: number;
  fade: number; // fade to black 0..1
  flash: number; // additive bone-white flash 0..1+
  shake: [number, number]; // frame offset in px
  zoom: number; // frame zoom (1 = none), for punch-ins on hits
  invert: number; // 0..1 invert (ink <-> bone), applied before grain
  /** Opacity of the top-left decoding readout (step, token, p, T, top-p, ctx). */
  decode: number;
  /** Opacity of the bottom Chinese subtitles. */
  subs: number;
  /** v3 film pass: 0..1 the plate under the subtitle burns white (deepens the extsub scrim so the line stays legible). */
  subBurn?: number;
  /** Replace the HUD P(doom) digits (e.g. 'NaN'). */
  pdoomText?: string;
  /** 0..1 glitch the HUD readout. */
  hudCorruption?: number;
  // ---- v2 camera (kit/camera.ts) -------------------------------------------------------------
  /** frame roll in radians (about zoomCenter) */
  roll: number;
  /** centre of zoom/roll in screen px (x right, y down); default frame centre */
  zoomCenter?: [number, number];
  /** directional motion blur: streak vector in px (8 taps, both ways) */
  streak: [number, number];
  /** radial (zoom) blur 0..~0.3 about zoomCenter */
  radial: number;
  /** 1 = mirror the frame past its edges (for whips / big shakes), 0 = clamp */
  wrap: number;
  /** multiplier on the global beat layer (kit/camera beatPost); 0 turns it off for a scene */
  beatFx: number;
  /** multiplier on the section palette's re-hue grade (kit/palette); 0 = leave colours as drawn */
  grade: number;
  /** override the palette for this frame (a kit/palette PALS key) */
  palette?: string;
  /** v3 film pass: cross-fade the frame's palette toward another PALS key (k 0..1), so a palette hand-off across a cut is a blend, not a jump */
  palBlend?: { to: string; k: number };
  /** next-token prediction overlay (kit/predict) drawn by the HUD: anchor = the sung word's left/baseline and size; mode */
  predict?: { x: number; y: number; size: number; mode?: 'inline' | 'strip' | 'off'; align?: 'left' | 'center'; paper?: boolean; side?: 'above' | 'below' | 'right' };
  // ---- v3 depth + material (kit/substrate.ts) ---------------------------------------------------
  /** back data layer opacity 0..~0.12 (undefined = entry default) */
  sub?: number;
  subKind?: SubKind;
  /** the back layer's clock (default t; pass a held value to freeze it) */
  subT?: number;
  /** '#rrggbb' tint of the back layer (default: the palette's dim text; ink on paper) */
  subTint?: string;
  /** 0..1 front layer: defocused rulers + the sweeping scanline (undefined = entry default) */
  fg?: number;
  /** material pass: machine (dark plates) or paper; undefined = by `paper` */
  mat?: 'machine' | 'paper' | 'none';
  matAmt?: number;
  /** v3 HUD state override (default: kit/hudstate by time) */
  hudMode?: 'infer' | 'memory';
  /** v3 extra subliminal flashes declared by the scene for this frame (kit/subliminal) */
  flashes?: Flash[];
  /** filled by the engine: resolved v3 layer uniforms */
  v3U?: { sub: number; kind: number; subT: number; tint: [number, number, number]; fg: number; scanY: number; machine: number; paper: number };
  /** filled by the engine: grade uniforms of the active palette */
  gradeU?: { amt: number; sig: [number, number, number]; gnd: [number, number, number]; halo: [number, number, number] };
}

export const DEFAULT_POST: PostParams = {
  exposure: 1,
  bloom: 0.55,
  bloomThreshold: 0.85,
  bloomKnee: 0.5,
  bloomRadius: 0.75,
  halation: 0.18,
  ca: 1.2,
  grain: 0.055,
  vignette: 0.35,
  hud: 1,
  frame: 0,
  pdoom: 0,
  paper: 0,
  fade: 0,
  flash: 0,
  shake: [0, 0],
  zoom: 1,
  invert: 0,
  decode: 1,
  subs: 1,
  roll: 0,
  streak: [0, 0],
  radial: 0,
  wrap: 0,
  beatFx: 1,
  grade: 1,
};

const MIPS = 7;
/** ?v3=0 turns the v3 layers off (A/B perf and look checks) */
const V3_OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).get('v3') === '0';
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export class Post {
  private prefilter: FSPass;
  private down: FSPass;
  private up: FSPass;
  private final: FSPass;
  private mips: THREE.WebGLRenderTarget[] = [];
  private ups: THREE.WebGLRenderTarget[] = [];

  constructor() {
    // the bloom pyramid stays at the logical resolution at every output scale (same radii, same look)
    let w = W >> 1, h = H >> 1;
    for (let i = 0; i < MIPS; i++) {
      this.mips.push(makeRT(Math.max(2, w), Math.max(2, h), { depthBuffer: false, pxScale: 1 }));
      this.ups.push(makeRT(Math.max(2, w), Math.max(2, h), { depthBuffer: false, pxScale: 1 }));
      w >>= 1; h >>= 1;
    }
    this.prefilter = new FSPass(/* glsl */ `
      uniform sampler2D src; uniform vec2 texel; uniform float threshold, knee;
      void main() {
        // 4-tap box downsample + soft threshold on luminance
        vec3 c = vec3(0.0);
${SCALE === 1 ? `        c += texture(src, vUv + texel * vec2(-1, -1)).rgb; c += texture(src, vUv + texel * vec2(1, -1)).rgb;
        c += texture(src, vUv + texel * vec2(-1, 1)).rgb;  c += texture(src, vUv + texel * vec2(1, 1)).rgb;
        c *= 0.25;` : `        // output scale > 1: the same 4x4-logical-px box from a SCALE x larger source, as 2x2-texel bilinear taps
        const int N = ${SCALE * 2};
        for (int j = 0; j < N; j++) for (int i = 0; i < N; i++)
          c += texture(src, vUv + texel * (vec2(float(i), float(j)) * 2.0 - float(N - 1)) / PX_SCALE).rgb;
        c /= float(N * N);`}
        c = min(c, vec3(40.0));
        float l = max(c.r, max(c.g, c.b));
        float rq = clamp(l - threshold + knee, 0.0, 2.0 * knee);
        rq = rq * rq / (4.0 * knee + 1e-5);
        float w = max(rq, l - threshold) / max(l, 1e-5);
        fragColor = vec4(c * w, 1.0);
      }`, { src: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 1 }, knee: { value: 0.5 } });
    this.down = new FSPass(/* glsl */ `
      uniform sampler2D src; uniform vec2 texel;
      void main() {
        // 13-tap downsample (Jimenez 2014)
        vec3 a = texture(src, vUv + texel * vec2(-2, -2)).rgb, b = texture(src, vUv + texel * vec2(0, -2)).rgb, c = texture(src, vUv + texel * vec2(2, -2)).rgb;
        vec3 d = texture(src, vUv + texel * vec2(-1, -1)).rgb, e = texture(src, vUv + texel * vec2(1, -1)).rgb;
        vec3 f = texture(src, vUv + texel * vec2(-2, 0)).rgb, g = texture(src, vUv).rgb, h = texture(src, vUv + texel * vec2(2, 0)).rgb;
        vec3 i = texture(src, vUv + texel * vec2(-1, 1)).rgb, j = texture(src, vUv + texel * vec2(1, 1)).rgb;
        vec3 k = texture(src, vUv + texel * vec2(-2, 2)).rgb, l = texture(src, vUv + texel * vec2(0, 2)).rgb, m = texture(src, vUv + texel * vec2(2, 2)).rgb;
        vec3 o = (d + e + i + j) * 0.125 + (a + b + g + f) * 0.03125 + (b + c + h + g) * 0.03125 + (f + g + l + k) * 0.03125 + (g + h + m + l) * 0.03125;
        fragColor = vec4(o, 1.0);
      }`, { src: { value: null }, texel: { value: new THREE.Vector2() } });
    this.up = new FSPass(/* glsl */ `
      uniform sampler2D src; uniform sampler2D prev; uniform vec2 texel; uniform float radius;
      void main() {
        // 9-tap tent upsample of the smaller level, added to this level
        vec2 o = texel * radius;
        vec3 s = texture(src, vUv - o).rgb + 2.0 * texture(src, vUv + vec2(0, -o.y)).rgb + texture(src, vUv + vec2(o.x, -o.y)).rgb
          + 2.0 * texture(src, vUv + vec2(-o.x, 0)).rgb + 4.0 * texture(src, vUv).rgb + 2.0 * texture(src, vUv + vec2(o.x, 0)).rgb
          + texture(src, vUv + vec2(-o.x, o.y)).rgb + 2.0 * texture(src, vUv + vec2(0, o.y)).rgb + texture(src, vUv + o).rgb;
        fragColor = vec4(texture(prev, vUv).rgb + s / 16.0, 1.0);
      }`, { src: { value: null }, prev: { value: null }, texel: { value: new THREE.Vector2() }, radius: { value: 1 } });
    this.final = new FSPass(/* glsl */ `
      uniform sampler2D src; uniform sampler2D bloomTex; uniform sampler2D haloTex; uniform sampler2D hudTex;
      uniform float exposure, bloom, halation, ca, grain, vignette, hud, fade, flash, time, zoom, invert;
      uniform vec2 shake; uniform vec2 res;
      uniform float roll, radial, wrap, gAmt; uniform vec2 zc, streak; uniform vec3 gSig, gGnd, haloTint;
      ${SHOULDER_GLSL}
      ${SUBSTRATE_GLSL}
      const float HDR_GAIN_MAX = 1600.0 / 203.0; // HDR10 peak 1600 nits (user 12-25: highlights sustain >= 1000 nits)
      vec2 wrapUv(vec2 u) { return wrap > 0.5 ? 1.0 - abs(1.0 - mod(u, 2.0)) : u; }
      vec3 rgb2hsv(vec3 c) {
        vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
        vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
        vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
        float d = q.x - min(q.w, q.y); float e = 1.0e-10;
        return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
      }
      vec3 hsv2rgb(vec3 c) {
        vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
        return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
      }
      // v2 section grade (kit/palette): re-hue the v1 mint/teal family to the section's signal (bright)
      // and ground (dark); everything else (bone, paper, violet, amber, red, blue, acid) is left alone.
      vec3 grade(vec3 s) {
        if (gAmt <= 0.0) return s;
        vec3 h = rgb2hsv(s);
        float d = abs(fract(h.x - 0.468 + 0.5) - 0.5);
        float w = (1.0 - smoothstep(0.055, 0.1, d)) * smoothstep(0.03, 0.12, h.y) * gAmt;
        if (w <= 0.0) return s;
        float dark = 1.0 - smoothstep(0.05, 0.2, h.z);
        vec3 tg = mix(gSig, gGnd, dark);
        vec3 o = vec3(tg.x, clamp(h.y * tg.y, 0.0, 1.0), clamp(h.z * tg.z, 0.0, 1.0));
        return mix(s, hsv2rgb(o), w);
      }
      vec3 srcCA(vec2 uv, vec2 off) {
        return vec3(texture(src, wrapUv(uv + off)).r, texture(src, wrapUv(uv)).g, texture(src, wrapUv(uv - off)).b);
      }
      void main() {
        vec2 pz = (vUv - zc) * res;
        float cr = cos(roll), sr = sin(roll);
        pz = mat2(cr, sr, -sr, cr) * pz / zoom;
        vec2 uv = zc + pz / res - shake / res;
        // v3 front scanline: a 2 px horizontal tear where it passes
        float ysPx = res.y - FRAG_PX.y;
        float scanD = ysPx - scanYpx;
        if (fgAmt > 0.0) uv.x += fgAmt * 2.2 / res.x * sin(ysPx * 1.3 + time * 60.0) * exp(-abs(scanD) / 4.0);
        vec2 dc = uv - 0.5;
        float r2 = dot(dc * vec2(res.x / res.y, 1.0), dc * vec2(res.x / res.y, 1.0));
        vec2 off = dc * r2 * ca / res.x * 4.0;
        vec3 col;
        if (abs(streak.x) + abs(streak.y) > 2.0 || radial > 0.006) {
          // motion blur: 6 taps (10 for long streaks), jittered per pixel so the copies dissolve into grain;
          // one fetch per tap (no CA inside a blur: it would triple the cost on the CPU renderer)
          float span = length(streak) + length((uv - zc) * res) * radial;
          int n = span > 90.0 ? 10 : 6;
          float j = hash12(gl_FragCoord.xy + fract(time * 3.7) * 311.0);
          col = vec3(0.0);
          for (int i = 0; i < 10; i++) {
            if (i >= n) break;
            float k = (float(i) + j) / float(n) - 0.5;
            vec2 d = streak / res * k + (uv - zc) * radial * k;
            col += texture(src, wrapUv(uv + d)).rgb;
          }
          col /= float(n);
        } else {
          col = srcCA(uv, off);
          // v3 machine material: highlights split a little further (lens dispersion on hot phosphor)
          float hk = matMachine * smoothstep(0.9, 2.4, max(col.r, max(col.g, col.b)));
          if (hk > 0.002) {
            vec2 dd = normalize(dc + 1e-5) * (2.5 + 5.0 * length(dc)) / res.x;
            col.r = mix(col.r, texture(src, wrapUv(uv + dd)).r, hk);
            col.b = mix(col.b, texture(src, wrapUv(uv - dd)).b, hk);
          }
        }
        uv = wrapUv(uv);
        vec3 bl = texture(bloomTex, uv).rgb;
        vec3 ha = texture(haloTex, uv).rgb;
        col += bl * bloom;
        col += haloTint * luma(ha) * halation;
        col *= exposure;
        // v3 back layer: data behind the plate, keyed by luminance (dark plates: shows in the dark;
        // paper: prints faintly on bare paper)
        if (subAmt > 0.0) {
          float lm = luma(col);
          float wd = (1.0 - smoothstep(0.012, 0.16, lm)) * (1.0 - subPaper);
          float wp = smoothstep(0.3, 0.7, lm) * subPaper;
          if (wd + wp > 0.001) {
            vec2 sp = vec2(FRAG_PX.x, ysPx) + vec2(shake.x, -shake.y) * 0.25;
            float a = substrate(sp);
            col = mix(col, subTint, sat(a * subAmt * wd));
            col *= 1.0 - sat(a * subAmt * wp * 0.85);
          }
        }
        // HUD is composited in linear space before the shoulder so it gets grain & vignette too
        vec4 h = texture(hudTex, vUv);
        // film pass: under HUD pixels the HDR plate is first clipped to 1, so the subtitle's scrim can actually darken a
        // burnt-white frame (an HDR 20.0 × 12 % is still white after the shoulder); plates below 1 are untouched
        col = mix(col, min(col, vec3(1.0)), sat(h.a * hud * 3.0));
        col = mix(col, h.rgb / max(h.a, 1e-4), h.a * hud);
        // v3 front layer: micro-defocused rulers on the left / top edges and the sweeping scanline
        vec2 fp = vec2(FRAG_PX.x, ysPx) - vec2(shake.x, -shake.y) * 0.35;
        if (fgAmt > 0.0 && (fp.x < 34.0 || fp.y < 30.0 || abs(scanD) < 130.0)) {
          float tickL = mod(fp.y, 12.0), majL = mod(fp.y, 60.0);
          float rl = (1.0 - smoothstep(0.6, 2.2, min(tickL, 12.0 - tickL))) * (1.0 - smoothstep(majL < 1.5 || majL > 58.5 ? 16.0 : 7.0, (majL < 1.5 || majL > 58.5 ? 16.0 : 7.0) + 3.0, fp.x - 6.0)) * step(6.0, fp.x);
          float tickT = mod(fp.x, 12.0), majT = mod(fp.x, 60.0);
          float rt = (1.0 - smoothstep(0.6, 2.2, min(tickT, 12.0 - tickT))) * (1.0 - smoothstep(majT < 1.5 || majT > 58.5 ? 14.0 : 6.0, (majT < 1.5 || majT > 58.5 ? 14.0 : 6.0) + 3.0, fp.y - 5.0)) * step(5.0, fp.y);
          float spine = (1.0 - smoothstep(0.5, 2.0, abs(fp.x - 6.0))) * step(30.0, fp.y) + (1.0 - smoothstep(0.5, 2.0, abs(fp.y - 5.0))) * step(30.0, fp.x);
          float rul = max(max(rl, rt), spine * 0.6);
          float scan = exp(-scanD * scanD / 4.5) * 0.55 + exp(-abs(scanD) / 38.0) * 0.12;
          vec3 fgc = mix(subTint * 3.0 + 0.04, vec3(0.02), subPaper);
          col = mix(col, fgc, sat(rul * 0.2 * fgAmt));
          col += (1.0 - subPaper) * scan * fgAmt * 0.06 * (subTint * 2.0 + 0.02);
        }
        vec3 preSh = col;
        col = shoulder(col);
        // HDR export: how far the shoulder pulled this pixel down = how much headroom it gets back above diffuse white
        // (expanded 2.2x: emissive light, glows and bloom cores climb well above paper white)
        float hdrGain = clamp(1.0 + (luma(preSh) / max(luma(col), 1e-4) - 1.0) * 2.2, 1.0, HDR_GAIN_MAX);
        float hudW = sat(h.a * hud * 3.0);
        hdrGain = mix(hdrGain, 1.0, invert);
        // a white flash punches to the display's peak; the HUD / burned-in subtitle stay at paper white
        hdrGain = mix(hdrGain, HDR_GAIN_MAX, sat(flash * 2.0));
        hdrGain = mix(hdrGain, 1.0, hudW);
        col = mix(col, vec3(0.8515) - col * 0.84, invert); // ink<->bone in linear-ish space
        // film pass: a white flash spares what the HUD drew (the burned-in subtitle + its scrim stay legible through a burn)
        col += C_BONE * flash * (1.0 - 0.9 * sat(h.a * hud));
        // vignette
        float v = smoothstep(0.95, 0.25, length(dc * vec2(1.0, 0.8)));
        col *= mix(1.0, v, vignette);
        col *= (1.0 - fade);
        vec3 s = grade(toSRGB(sat(col)));
        // v3 paper material: fibre, toner (crisp darks, a few stray specks), corner vignette
        if (matPaper > 0.0) {
          float lmP = luma(s);
          vec3 pt = texture(paperTex, vUv).rgb;
          float bare = sat(lmP * 2.5 - 1.0);
          s = mix(s, s * s * (3.0 - 2.0 * s), matPaper * 0.3 * (1.0 - bare));
          s *= mix(1.0, pt.r * (1.0 - 0.35 * pt.g) , matPaper * bare) * mix(1.0, pt.b, matPaper);
        }
        // film grain: two scales, stronger in mid-tones
${SCALE === 1 ? `        float g1 = hash12(gl_FragCoord.xy + fract(time * 13.37) * 1000.0) - 0.5;
        float g2 = hash12(floor(gl_FragCoord.xy / 2.0) + fract(time * 7.13) * 1000.0) - 0.5;` : `        // output scale > 1: the fine grain is per physical px with its amplitude raised by PX_SCALE so its
        // power per logical px (what survives a downscale) matches 1x; the coarse grain keeps 2x2-logical-px cells
        float g1 = (hash12(gl_FragCoord.xy + fract(time * 13.37) * 1000.0) - 0.5) * PX_SCALE;
        float g2 = hash12(floor(FRAG_PX / 2.0) + fract(time * 7.13) * 1000.0) - 0.5;`}
        float lm = luma(s);
        float amt = grain * (0.55 + 1.2 * lm * (1.0 - lm));
        s += (g1 * 0.6 + g2 * 0.4) * amt;
        // v3 machine material: fine dark noise (sensor floor), 1 px, only in the shadows
        s += g1 * matMachine * 0.022 * (1.0 - smoothstep(0.02, 0.28, lm));
${HDR ? `        // HDR10: SDR (graded, display-referred) at BT.2408 diffuse white 203 nits, highlights given back the shoulder's
        // compression (capped), BT.709 -> BT.2020 primaries, PQ, 10-bit with dither, packed as x2bgr10le bytes
        float sMax = max(max(s.r, s.g), s.b);
        float hw = smoothstep(0.45, 0.85, sMax);
        // inverse tone map on top: the brightest 28% of the graded SDR range expands up to ~4.9x paper white (~1000 nits)
        // even where the scene stayed under the shoulder; paper-material backgrounds mostly keep paper white
        float itm = pow(smoothstep(0.72, 1.0, sMax), 1.5) * 3.93 * (1.0 - 0.85 * max(matPaper, subPaper)) * (1.0 - hudW) * (1.0 - invert);
        float gTot = min(hdrGain * (1.0 + itm), HDR_GAIN_MAX);
        vec3 nits = toLinear(sat(s)) * 203.0 * mix(1.0, gTot, hw);
        nits = mat3(0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0114, 0.8956) * nits;
        // wide-gamut push: lifted highlights and saturated colours spread toward the BT.2020 primaries (HUD exempt)
        float Yn = dot(nits, vec3(0.2627, 0.6780, 0.0593));
        float chroma = (max(max(nits.r, nits.g), nits.b) - min(min(nits.r, nits.g), nits.b)) / max(max(max(nits.r, nits.g), nits.b), 1e-4);
        float satK = 1.0 + (0.12 + 0.22 * sat((gTot - 1.0) / 2.0)) * smoothstep(0.15, 0.6, chroma) * (1.0 - hudW);
        nits = clamp(vec3(Yn) + (nits - vec3(Yn)) * satK, 0.0, 1600.0);
        vec3 Lp = pow(max(nits, 0.0) / 10000.0, vec3(0.1593017578125));
        vec3 pq = pow((0.8359375 + 18.8515625 * Lp) / (1.0 + 18.6875 * Lp), vec3(78.84375));
        vec3 q = floor(sat(pq) * 1023.0 + 0.5 + (hash12(gl_FragCoord.xy * 1.37 + time) - 0.5));
        q = clamp(q, 0.0, 1023.0);
        float R = q.r, G = q.g, B = q.b;
        float b0 = mod(R, 256.0);
        float b1 = floor(R / 256.0) + mod(G, 64.0) * 4.0;
        float b2 = floor(G / 64.0) + mod(B, 16.0) * 16.0;
        float b3 = floor(B / 16.0);
        fragColor = vec4(b0, b1, b2, b3) / 255.0;` : `        s += (hash12(gl_FragCoord.xy * 1.37 + time) - 0.5) / 255.0; // dither
        fragColor = vec4(sat(s), 1.0);`}
      }`, {
      src: { value: null }, bloomTex: { value: null }, haloTex: { value: null }, hudTex: { value: null },
      exposure: { value: 1 }, bloom: { value: 0.5 }, halation: { value: 0.2 }, ca: { value: 1 }, grain: { value: 0.05 },
      vignette: { value: 0.3 }, hud: { value: 1 }, fade: { value: 0 }, flash: { value: 0 }, time: { value: 0 },
      zoom: { value: 1 }, invert: { value: 0 }, shake: { value: new THREE.Vector2() }, res: { value: new THREE.Vector2(W, H) },
      roll: { value: 0 }, radial: { value: 0 }, wrap: { value: 0 }, gAmt: { value: 0 }, zc: { value: new THREE.Vector2(0.5, 0.5) },
      streak: { value: new THREE.Vector2() }, gSig: { value: new THREE.Vector3(0, 1, 1) }, gGnd: { value: new THREE.Vector3(0, 1, 1) },
      haloTint: { value: new THREE.Vector3(0.22, 1.0, 0.74) },
      subTex: { value: null }, paperTex: { value: null }, subAmt: { value: 0 }, subKind: { value: 0 }, subT: { value: 0 }, subPaper: { value: 0 },
      fgAmt: { value: 0 }, scanYpx: { value: -100 }, matMachine: { value: 0 }, matPaper: { value: 0 }, subTint: { value: new THREE.Vector3(0.1, 0.12, 0.12) },
    });
    // v3 textures: the substrate atlas (mipmapped: the far plane reads a defocused level) and the fibre tile
    const at = new THREE.CanvasTexture(buildSubstrateAtlas());
    at.colorSpace = THREE.NoColorSpace; at.flipY = true; at.wrapS = at.wrapT = THREE.RepeatWrapping;
    at.generateMipmaps = true; at.minFilter = THREE.LinearMipmapLinearFilter; at.magFilter = THREE.LinearFilter;
    at.needsUpdate = true;
    const fb = new THREE.CanvasTexture(buildPaperTexture());
    fb.colorSpace = THREE.NoColorSpace; fb.flipY = true; fb.minFilter = THREE.LinearFilter; fb.generateMipmaps = false;
    fb.needsUpdate = true;
    this.final.u.subTex!.value = at;
    this.final.u.paperTex!.value = fb;
  }

  /** Apply the chain: src (HDR linear) -> out (sRGB 8-bit target or screen). */
  render(renderer: THREE.WebGLRenderer, src: THREE.Texture, hud: THREE.Texture, out: THREE.WebGLRenderTarget | null, p: PostParams, time: number) {
    // bloom pyramid
    this.prefilter.u.src!.value = src;
    (this.prefilter.u.texel!.value as THREE.Vector2).set(1 / W, 1 / H);
    this.prefilter.u.threshold!.value = p.bloomThreshold;
    this.prefilter.u.knee!.value = p.bloomKnee;
    this.prefilter.render(renderer, this.mips[0]!);
    for (let i = 1; i < MIPS; i++) {
      const s = this.mips[i - 1]!;
      this.down.u.src!.value = s.texture;
      (this.down.u.texel!.value as THREE.Vector2).set(1 / s.width, 1 / s.height);
      this.down.render(renderer, this.mips[i]!);
    }
    // upsample: ups[i] = mips[i] + up(ups[i+1])
    let prevTex = this.mips[MIPS - 1]!.texture;
    for (let i = MIPS - 2; i >= 0; i--) {
      const small = i === MIPS - 2 ? this.mips[MIPS - 1]! : this.ups[i + 1]!;
      this.up.u.src!.value = prevTex;
      this.up.u.prev!.value = this.mips[i]!.texture;
      (this.up.u.texel!.value as THREE.Vector2).set(1 / small.width, 1 / small.height);
      this.up.u.radius!.value = 0.5 + p.bloomRadius;
      this.up.render(renderer, this.ups[i]!);
      prevTex = this.ups[i]!.texture;
    }
    const f = this.final.u;
    f.src!.value = src;
    f.bloomTex!.value = this.ups[0]!.texture;
    f.haloTex!.value = this.ups[3]!.texture;
    f.hudTex!.value = hud;
    f.exposure!.value = p.exposure;
    f.bloom!.value = p.bloom / 3; // pyramid sums ~MIPS levels; normalize
    f.halation!.value = p.halation;
    f.ca!.value = p.ca;
    f.grain!.value = p.grain;
    f.vignette!.value = p.vignette;
    f.hud!.value = p.hud;
    f.fade!.value = p.fade;
    f.flash!.value = p.flash;
    f.time!.value = time;
    f.zoom!.value = p.zoom;
    f.invert!.value = p.invert;
    (f.shake!.value as THREE.Vector2).set(p.shake[0], -p.shake[1]); // screen px, y down
    f.roll!.value = p.roll ?? 0;
    f.radial!.value = p.radial ?? 0;
    f.wrap!.value = p.wrap ?? 0;
    const zc = p.zoomCenter;
    (f.zc!.value as THREE.Vector2).set(zc ? zc[0] / W : 0.5, zc ? 1 - zc[1] / H : 0.5);
    const st = p.streak ?? [0, 0];
    (f.streak!.value as THREE.Vector2).set(st[0], -st[1]);
    const g = p.gradeU;
    f.gAmt!.value = g ? g.amt * (p.grade ?? 1) : 0;
    if (g) {
      (f.gSig!.value as THREE.Vector3).set(...g.sig);
      (f.gGnd!.value as THREE.Vector3).set(...g.gnd);
      (f.haloTint!.value as THREE.Vector3).set(...g.halo);
    } else (f.haloTint!.value as THREE.Vector3).set(0.22, 1.0, 0.74);
    const v = V3_OFF ? undefined : p.v3U;
    f.subAmt!.value = v ? v.sub : 0;
    f.subKind!.value = v ? v.kind : 0;
    f.subT!.value = v ? v.subT : time;
    f.subPaper!.value = clamp01(p.paper);
    f.fgAmt!.value = v ? v.fg : 0;
    f.scanYpx!.value = v ? v.scanY : -100;
    f.matMachine!.value = v ? v.machine : 0;
    f.matPaper!.value = v ? v.paper : 0;
    if (v) (f.subTint!.value as THREE.Vector3).set(...v.tint);
    this.final.render(renderer, out);
  }
}

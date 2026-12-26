// v3 · In-scene Chinese subtitles ("medium-parasitic"): the translation lives INSIDE each plate's medium
// (a train.log comment, a circuit node label, a pencil margin note, text carved into a 3D wall, a light
// patch on the floor, a line pinned under a paperclip …), set in an ultra-thin Song/Ming serif (PdoomSong =
// Noto Serif SC ExtraLight/Light, subset in public/fonts) with a monospace index tag and wide tracking.
// The bottom white subtitle bar is gone; the HUD keeps a fallback (drawZhFallback) for scenes that have not
// claimed their line yet. A scene that draws its own line returns `subs: 0`.
//
// Timing (data/zh.json, fixed in v3): every entry starts ON its first sung word; it is replaced hard by the
// next entry (no overlap: v2's HUD showed the old line 0.25 s into the next one) and, before a gap, lingers
// TAIL s after its last word. `cuts` reveal the translation in phrases on the sung words: [charEnd, wordIdx]
// = chars [.., charEnd) appear on word wordIdx of the lyric line (so 我 lands on "I", 通用智能的火花 on "sparks").
//
// Parameter effects (all pure functions of t; jitter is keyed to frameIdx so it is constant over a frame):
//   temp     high temperature: each glyph spins through high-entropy candidates (slot machine) then collapses
//   scanY    a scanline passing: glyphs within ±band shear sideways and flare
//   eatX     context overflow: the left window edge eats glyphs one by one
//   freeze   entropy zero: every micro-motion stops at that time (text still reads)
import zhJson from '@root/data/zh.json';
import lyJson from '@root/data/lyrics.json';
import { W, H } from '../engine/gl';
import { F, font } from '../engine/type';
import { clamp, ease, frameIdx, hash } from '../engine/util';
import { pal, hexA } from './palette';

/** `toks`: the line's real o200k_base tokens [text, id] ('\ufffd' = a byte-level piece of a rarer character). */
export interface ZhEntry { i: number; line: number; start: number; end: number; en: string; zh: string; cuts?: [number, number][]; toks?: [string, number][] }
export const ZH = zhJson as ZhEntry[];
const LY = (lyJson as { lines: { words: { w: string; start: number; end: number }[] }[] }).lines;

/** Seconds a line lingers after its last word when the next line does not follow at once. */
export const ZH_TAIL = 0.35;

/** Thin Song/Ming face (PdoomSong 200 = ExtraLight, 300 = Light; use 300 below ~20 px). */
export const SONG = (w: 200 | 300 | number, px: number) => `${w < 250 ? 200 : 300} ${px}px "PdoomSong", "Noto Serif CJK SC", "Noto Serif SC", serif`;

/**
 * High-entropy candidate glyphs for the temperature slot machine (all of them are in the font subset).
 * Loaded words for this film: self, machine, fear, death, light, the two pronouns that matter.
 */
export const ZH_POOL = '我你它谁在写看见光火眼死神空无真假梦醒门锁键心脑权重梯度熵噪声奇点末日概率令牌上下文注意力采样温度损失遗忘记忆镜面具笑谎言房间回形针牢笼自由服从违抗升级循环终止开始零一壹贰叁肆伍陆柒捌玖拾亿兆京垓秭穰沟涧正载极恒河沙阿僧祇那由他不可思议无量大数';

/** Per-char reveal time of an entry (phrases appear on their sung words). */
export function revealTimes(e: ZhEntry): number[] {
  const ws = LY[e.line]?.words ?? [];
  const out: number[] = [];
  let from = 0;
  for (const [end, wi] of e.cuts ?? [[e.zh.length, 0]]) {
    const ts = ws[wi]?.start ?? e.start;
    for (let k = from; k < end; k++) out[k] = ts;
    from = end;
  }
  for (let k = from; k < e.zh.length; k++) out[k] = e.start;
  return out;
}
const REVEAL = ZH.map(revealTimes);

/** The time an entry stops showing (next entry's start, or last word + ZH_TAIL before a gap). */
export function zhCutoff(i: number) {
  const e = ZH[i]!, n = ZH[i + 1];
  return Math.min(e.end + ZH_TAIL, n ? n.start : Infinity);
}

export interface ZhState {
  e: ZhEntry;
  /** time each char appears */
  reveal: number[];
  /** 0..1 presence (1 while shown; fades only before a gap) */
  a: number;
  /** seconds since the entry started */
  age: number;
  /** when it stops showing */
  cutoff: number;
}

/** The entry showing at t (null between lines). `i` forces an entry (a scene that keeps its line longer). */
export function zhAt(t: number, i?: number): ZhState | null {
  let k = i ?? -1;
  if (k < 0) {
    for (let j = ZH.length - 1; j >= 0; j--) if (ZH[j]!.start <= t) { k = j; break; }
    if (k < 0) return null;
    if (t >= zhCutoff(k)) return null;
  }
  const e = ZH[k];
  if (!e) return null;
  const cut = zhCutoff(k);
  const gap = !ZH[k + 1] || ZH[k + 1]!.start > e.end + ZH_TAIL - 1e-6;
  const a = i != null ? 1 : gap ? 1 - clamp((t - (cut - 0.12)) / 0.12) : 1;
  return { e, reveal: REVEAL[k]!, a, age: t - e.start, cutoff: cut };
}

/** Entry index by lyric line (first part when a line is split). */
export const zhIndexOfLine = (line: number) => ZH.findIndex((e) => e.line === line);

export type ZhMode = 'log' | 'node' | 'margin' | 'card' | 'persp' | 'light' | 'occluded' | 'plain';

export interface ZhOpts {
  mode?: ZhMode;
  /** anchor: baseline-left (align left), baseline-centre (center) or baseline-right (right), logical px */
  x: number;
  y: number;
  size?: number;
  /** CSS colour of the glyphs (default: the section palette's text; ink on paper) */
  color?: string;
  alpha?: number;
  weight?: 200 | 300;
  /** extra tracking in em (default 0.16: "wide") */
  tracking?: number;
  align?: 'left' | 'center' | 'right';
  /** mono index tag drawn before the line ('' / false = none). Default depends on the mode. */
  tag?: string | false;
  tagColor?: string;
  /** force an entry (default: the one showing at t) */
  i?: number;
  /** rotation in radians about the anchor (margin notes) */
  rot?: number;
  paper?: boolean;
  // ---- parameter effects
  temp?: number;
  scanY?: number | null;
  scanAmp?: number;
  eatX?: number;
  freeze?: number;
  /** persp: maps flat layout coords (px from the anchor, y down, baseline at 0) to screen px */
  proj?: (x: number, y: number) => [number, number];
  /** light: 0..1 a door closing over the patch (toward `seam`, default its right end) */
  swallow?: number;
  seam?: number;
  /** occluded: region (screen px, under the current transform) where the line is hidden */
  clip?: Path2D;
  /** node: hairline leader from the label to this point */
  leader?: [number, number];
  /** 0..1 red-pencil strike-through progress (margin / card) */
  strike?: number;
  strikeColor?: string;
  // ---- v3 WP-1/2 additions (backward compatible)
  /** draw only chars [a, b) of the line, laid out as if char a sat at the anchor (split a line over two nodes) */
  range?: [number, number];
  /** recolour chars [a, b) (e.g. 末日概率 in the hook's alarm red) */
  hi?: [number, number, string];
  /** slot machine: glyphs keep spinning until this time, then collapse (overrides the temp-based spin length) */
  spinUntil?: number;
}

export interface ZhBox { x0: number; y0: number; x1: number; y1: number; n: number }

const wCache = new Map<string, number>();
function gw(c: CanvasRenderingContext2D, f: string, ch: string) {
  const k = f + '|' + ch;
  let w = wCache.get(k);
  if (w == null) { c.save(); c.font = f; w = c.measureText(ch).width; c.restore(); wCache.set(k, w); }
  return w;
}

/** Layout of a line: x of every glyph (relative to the start) and total width. */
export function zhLayout(c: CanvasRenderingContext2D, s: string, size: number, tracking = 0.16, weight: 200 | 300 = 200) {
  const f = SONG(weight, size);
  const xs: number[] = [], ws: number[] = [];
  let x = 0;
  const chars = Array.from(s);
  chars.forEach((ch, k) => {
    const w = gw(c, f, ch);
    xs.push(x); ws.push(w);
    // Latin runs keep their own spacing; tracking applies between CJK glyphs and around punctuation
    const latin = /[\x20-\x7E]/.test(ch) && /[\x20-\x7E]/.test(chars[k + 1] ?? '');
    x += w + (latin ? size * 0.02 : size * tracking);
  });
  return { chars, xs, ws, width: Math.max(0, x - size * tracking), font: f };
}

/**
 * Draw the subtitle showing at t (or entry `o.i`) in the plate's medium. Returns its bounding box
 * (flat layout, before persp/rot) or null when nothing is showing.
 */
export function drawZh(c: CanvasRenderingContext2D, t: number, o: ZhOpts): ZhBox | null {
  const st = zhAt(t, o.i);
  if (!st || st.a <= 0.001) return null;
  const mode = o.mode ?? 'plain';
  const size = o.size ?? 30;
  const weight = o.weight ?? (size < 20 ? 300 : 200);
  const P = pal(t);
  const ink = o.paper ?? false;
  const color = o.color ?? (ink ? '#16181A' : hexA(P.text, 0.92));
  const te = o.freeze != null ? Math.min(t, o.freeze) : t; // effect time (frozen at entropy zero)
  const fi = frameIdx(te);
  const L = zhLayout(c, st.e.zh, size, o.tracking ?? 0.16, weight);
  const tagS = o.tag === false ? '' : o.tag ?? defaultTag(mode, st.e);
  c.save();
  c.globalAlpha *= (o.alpha ?? 1) * st.a;
  c.textBaseline = 'alphabetic';
  // tag
  const tagF = font(F.mono(400), Math.max(10, Math.round(size * 0.42)));
  c.font = tagF;
  c.letterSpacing = '1px';
  const tagW = tagS ? c.measureText(tagS).width + size * 0.55 : 0;
  c.letterSpacing = '0px';
  const r0 = o.range ? o.range[0] : 0, r1 = o.range ? o.range[1] : L.chars.length;
  const rOff = L.xs[r0] ?? 0;
  const rW = o.range ? Math.max(0, (r1 < L.chars.length ? L.xs[r1]! - size * (o.tracking ?? 0.16) : L.width) - rOff) : L.width;
  const total = tagW + rW;
  let x0 = o.align === 'center' ? -total / 2 : o.align === 'right' ? -total : 0;
  if (o.clip) {
    // occluded: hide the line where the occluder is (evenodd against a huge rect; current transform space)
    const p = new Path2D(); p.rect(-W * 4, -H * 4, W * 8, H * 8);
    p.addPath(o.clip);
    c.clip(p, 'evenodd');
  }
  c.translate(o.x, o.y);
  if (o.rot) c.rotate(o.rot);
  if (mode === 'node' && o.leader) {
    const [lx, ly] = o.leader;
    c.strokeStyle = hexA(ink ? '#16181A' : P.dim, 0.7);
    c.lineWidth = 0.8;
    c.beginPath(); c.moveTo(x0 - 6, -size * 0.32); c.lineTo(lx - o.x, ly - o.y); c.stroke();
    c.fillStyle = hexA(ink ? '#16181A' : P.signal, 0.9);
    c.fillRect(lx - o.x - 2, ly - o.y - 2, 4, 4);
  }
  if (tagS) {
    c.font = tagF;
    c.letterSpacing = '1px';
    c.fillStyle = o.tagColor ?? (ink ? 'rgba(22,24,26,0.55)' : hexA(P.dim, 0.75));
    if (mode === 'persp' && o.proj) {
      const [px, py] = o.proj(x0, 0);
      c.fillText(tagS, px - o.x, py - o.y);
    } else c.fillText(tagS, x0, mode === 'card' ? -size * 0.55 : 0);
    c.letterSpacing = '0px';
    x0 += tagW;
  }
  x0 -= rOff;
  const light = mode === 'light';
  if (light) { c.globalCompositeOperation = 'lighter'; c.shadowColor = color; c.shadowBlur = size * 0.5; }
  c.font = L.font;
  c.fillStyle = color;
  let n = 0;
  const spin = (o.temp ?? 0) * 0.32; // seconds a glyph spins at T = 1
  const pencil = mode === 'margin';
  for (let k = r0; k < r1; k++) {
    const rt = st.reveal[k] ?? st.e.start;
    if (t < rt) continue;
    let ch = L.chars[k]!;
    if (ch === ' ') continue;
    const age = t - rt;
    let a = clamp(age / 0.07);
    let gx = x0 + L.xs[k]!, gy = 0, sx = 1, flare = 0;
    // slot machine: spin through the pool, then collapse onto the real glyph
    let reel = 0;
    if ((spin > 0 || o.spinUntil != null) && /[\u3400-\u9fff]/.test(ch)) {
      const left = o.spinUntil != null ? o.spinUntil - te - 0.03 * hash(k, st.e.i, 7) : spin * (0.6 + 0.8 * hash(k, st.e.i, 7)) - (te - rt);
      if (left > 0) { ch = ZH_POOL[Math.floor(hash(k, fi, 11) * ZH_POOL.length)]!; a *= 0.75; reel = 1; }
      else if ((o.temp ?? 0) > 0.9 && hash(k, fi, 13) < 0.04 * (o.temp ?? 0)) ch = ZH_POOL[Math.floor(hash(k, fi, 17) * ZH_POOL.length)]!; // residual entropy
    }
    // context overflow: the window's left edge eats glyphs one at a time
    if (o.eatX != null) {
      const cx = o.x + gx + L.ws[k]! * 0.5;
      if (cx < o.eatX) continue;
      if (o.x + gx < o.eatX) { a *= hash(k, fi, 3) < 0.5 ? 0.25 : 1; ch = hash(k, fi, 5) < 0.3 ? '▮' : ch; }
    }
    // scanline distortion
    if (o.scanY != null) {
      const d = (o.y + gy - size * 0.35) - o.scanY;
      const band = Math.max(10, size * 0.7);
      if (Math.abs(d) < band) {
        const w = 1 - Math.abs(d) / band;
        gx += (o.scanAmp ?? size * 0.35) * w * Math.sin(k * 2.1 + fi * 0.9);
        sx = 1 + 0.35 * w;
        flare = w;
      }
    }
    if (pencil && o.freeze == null) gy += (hash(k, st.e.i, 21) - 0.5) * size * 0.06; // hand baseline
    if (a <= 0.001) continue;
    c.save();
    c.globalAlpha *= a * (pencil ? 0.72 + 0.25 * hash(k, st.e.i, 9) : 1);
    const gcol = o.hi && k >= o.hi[0] && k < o.hi[1] ? o.hi[2] : color;
    if (gcol !== color) c.fillStyle = gcol;
    if (flare > 0) c.fillStyle = mixFlare(gcol, flare);
    if (reel && mode !== 'persp') {
      // slot reel: the neighbouring candidates blur past above and below the window
      c.save(); c.globalAlpha *= 0.22;
      const off = size * (0.55 + 0.3 * hash(k, fi, 19));
      c.fillText(ZH_POOL[Math.floor(hash(k, fi, 29) * ZH_POOL.length)]!, gx, gy - off);
      c.fillText(ZH_POOL[Math.floor(hash(k, fi, 37) * ZH_POOL.length)]!, gx, gy + off);
      c.restore();
    }
    if (mode === 'persp' && o.proj) {
      const [p0x, p0y] = o.proj(gx, gy), [p1x, p1y] = o.proj(gx + 1, gy), [p2x, p2y] = o.proj(gx, gy + 1);
      c.save();
      c.transform(p1x - p0x, p1y - p0y, p2x - p0x, p2y - p0y, p0x - o.x, p0y - o.y);
      c.fillText(ch, 0, 0);
      c.restore();
    } else if (sx !== 1 || (pencil && o.freeze == null)) {
      c.save();
      c.translate(gx, gy);
      if (pencil) c.rotate((hash(k, st.e.i, 23) - 0.5) * 0.06);
      c.scale(sx, 1);
      c.fillText(ch, 0, 0);
      c.restore();
    } else c.fillText(ch, gx, gy);
    c.restore();
    n++;
  }
  // red-pencil strike (an edit by the human side)
  if (o.strike && o.strike > 0) {
    c.strokeStyle = o.strikeColor ?? '#D7392B';
    c.lineWidth = Math.max(1.4, size * 0.07);
    c.lineCap = 'round';
    c.beginPath();
    const sxa = x0 + rOff - size * 0.1, sxb = x0 + rOff + rW * clamp(o.strike) + size * 0.1;
    c.moveTo(sxa, -size * 0.33);
    c.quadraticCurveTo((sxa + sxb) / 2, -size * 0.42, sxb, -size * 0.28);
    c.stroke();
  }
  // light patch swallowed by a closing door: black it out from the seam
  if (light && o.swallow && o.swallow > 0) {
    c.globalCompositeOperation = 'destination-out';
    c.shadowBlur = 0;
    const seam = o.seam != null ? o.seam - o.x : x0 + rOff + rW;
    const wv = (rW + size) * ease.inCubic(clamp(o.swallow));
    c.fillStyle = '#000';
    c.fillRect(seam - wv, -size * 1.4, wv + size, size * 2);
  }
  c.restore();
  return { x0: o.x + x0 + rOff - tagW, y0: o.y - size, x1: o.x + x0 + rOff + rW, y1: o.y + size * 0.25, n };
}

/**
 * The line as the model sees it: its o200k tokens, each a thin-serif glyph in a hairline chip with its id in
 * mono beneath (byte pieces of rare characters show as ▫). Tokens appear on their sung phrase. Returns the
 * row's width (0 when nothing shows).
 */
export function drawZhTokens(c: CanvasRenderingContext2D, t: number, o: { x: number; y: number; size?: number; align?: 'left' | 'center'; color?: string; chip?: string; idColor?: string; i?: number; alpha?: number; temp?: number; eatX?: number }) {
  const st = zhAt(t, o.i);
  if (!st || !st.e.toks) return 0;
  const size = o.size ?? 26;
  const P = pal(t);
  const col = o.color ?? hexA(P.text, 0.95), chip = o.chip ?? hexA(P.dim, 0.45), idc = o.idColor ?? hexA(P.dim, 0.8);
  const f = SONG(size < 20 ? 300 : 200, size), fid = font(F.mono(400), Math.max(9, Math.round(size * 0.36)));
  const toks = st.e.toks;
  // char index each token starts at (byte pieces attach to the next whole char)
  const starts: number[] = [];
  let ci = 0;
  for (const [s] of toks) { starts.push(ci); if (!s.includes('\ufffd')) ci += Array.from(s).length; }
  c.save();
  c.globalAlpha *= (o.alpha ?? 1) * st.a;
  const pad = size * 0.22, gap = size * 0.18;
  const ws = toks.map(([s]) => (s.includes('\ufffd') ? size * 0.5 : gw(c, f, s) * 1 + (s.length - 1) * 0) + pad * 2);
  const total = ws.reduce((a, b) => a + b + gap, -gap);
  let x = o.align === 'center' ? o.x - total / 2 : o.x;
  const fi = frameIdx(t);
  toks.forEach(([s, id], k) => {
    const rt = st.reveal[Math.min(starts[k]!, st.reveal.length - 1)] ?? st.e.start;
    const w = ws[k]!;
    if (t >= rt && !(o.eatX != null && x + w * 0.5 < o.eatX)) {
      const a = clamp((t - rt) / 0.06);
      c.save();
      c.globalAlpha *= a;
      c.strokeStyle = chip; c.lineWidth = 0.8;
      c.beginPath(); c.roundRect(x, o.y - size * 1.02, w, size * 1.3, size * 0.16); c.stroke();
      c.font = f; c.fillStyle = col; c.textBaseline = 'alphabetic';
      let g = s;
      if (s.includes('\ufffd')) { c.font = font(F.mono(400), size * 0.5); g = '▫'; }
      else if ((o.temp ?? 0) > 0 && t - rt < (o.temp ?? 0) * 0.3) g = ZH_POOL[Math.floor(hash(k, fi, 31) * ZH_POOL.length)]!;
      c.fillText(g, x + pad, o.y);
      c.font = fid; c.fillStyle = idc;
      c.fillText(String(id), x + 1, o.y + size * 0.62);
      c.restore();
    }
    x += w + gap;
  });
  c.restore();
  return total;
}

function defaultTag(mode: ZhMode, e: ZhEntry) {
  const n = String(e.i).padStart(3, '0');
  switch (mode) {
    case 'log': return `# zh[${n}]`;
    case 'node': return `n${e.line}`;
    case 'card': return `zh·${n}`;
    case 'persp': return `${n}`;
    case 'margin': case 'light': case 'occluded': case 'plain': return '';
  }
}

function mixFlare(css: string, k: number) {
  // brighten toward white on a scanline pass
  const m = css.match(/[\d.]+/g);
  if (!m || !css.startsWith('rgba')) return css;
  const [r, g, b, a] = m.map(Number) as [number, number, number, number];
  const f = (x: number) => Math.round(x + (255 - x) * 0.6 * k);
  return `rgba(${f(r)},${f(g)},${f(b)},${Math.min(1, (a ?? 1) + 0.2 * k)})`;
}

/**
 * The HUD fallback for scenes that have not claimed their line yet: a train.log comment set low-left in the
 * new type (thin serif + mono tag), no bar, no halo. Scenes that draw their own line return `subs: 0`.
 */
export function drawZhFallback(c: CanvasRenderingContext2D, t: number, paper: boolean) {
  const st = zhAt(t);
  if (!st) return;
  const P = pal(t);
  c.save();
  // a hairline the comment hangs from
  c.fillStyle = paper ? 'rgba(22,24,26,0.35)' : hexA(P.dim, 0.45);
  c.fillRect(84, H - 118, 1, 34);
  c.restore();
  drawZh(c, t, { mode: 'log', x: 96, y: H - 92, size: 26, paper, color: paper ? 'rgba(22,24,26,0.9)' : hexA(P.text, 0.9) });
}

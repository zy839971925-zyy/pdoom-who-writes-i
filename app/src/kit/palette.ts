// v2 palette system: one palette per timeline entry (grouped by musical section), read by time.
//
// Two ways a palette reaches the screen:
//  1. The global GRADE (engine → post): every pixel whose hue sits in the old mint/teal family (the
//     signal #6FF3C9, teal, blood, the teal-black ink and its panels) is re-hued to this palette's
//     signal (bright pixels) and ground (dark pixels). Neutrals (bone, paper, subtitles), violet, amber,
//     red, blue and acid are left alone. So all 44 v1 scenes change colour without being touched, and
//     the I-beam keeps its role (it is always "the signal colour of this section").
//  2. Direct reads for new code: `pal(t)` / `palFor(id)` return hex strings (HUD, predict overlay,
//     camera FX, rewritten scenes). A scene that draws in a palette's own colours should return
//     `grade: 0` so the grade does not touch them twice.
//
// The bookends keep the I's native mint on paper (grade 0): first frame == last frame.
import { HEX } from '../engine/palette';

export interface Pal {
  name: string;
  /** ground: the darkest background colour (replaces ink #050A0A) */
  ground: string;
  /** raised panels (replaces ink2/ink3) */
  panel: string;
  /** the signal: I-beam, chosen tokens, hot lines (replaces mint #6FF3C9) */
  signal: string;
  /** hot core of the signal (bloom centre) */
  core: string;
  /** the rival / alternative colour (rejected candidates) */
  rival: string;
  /** an accent for one semantic job in this section (alarm, heat, …) */
  accent: string;
  /** primary text on ground */
  text: string;
  /** dim text / grid */
  dim: string;
  /** halation tint (film glow around highlights) */
  halo: string;
  /** 0..1 strength of the global re-hue grade for v1 scenes (0 = leave mint as is) */
  grade: number;
  why: string;
}

const P = (o: Pal) => o;

/** The palettes. Hex values are sRGB. v3 ("cold instrument", docs/TREATMENT_V3.md §2): the dark grounds are pulled
 * into one carbon blue-black family so cuts read as the same machine changing signal. */
export const PALS = {
  origin: P({
    name: 'origin', ground: '#050A0A', panel: '#0C1616', signal: '#6FF3C9', core: '#C8FFEA', rival: '#B79CFF', accent: '#6FF3C9',
    text: '#EEEBE3', dim: '#8DA29D', halo: '#38FFBD', grade: 0,
    why: 'The chat box and the I\'s native phosphor mint. Only the bookends (prompt, last bars of the outro): the loop closes on the colour it opened with.',
  }),
  cyanotype: P({
    name: 'cyanotype', ground: '#04070C', panel: '#0A1422', signal: '#7FDBFF', core: '#E2F6FF', rival: '#9A8CFF', accent: '#FFD27A',
    text: '#E9EEF5', dim: '#7F93AB', halo: '#4FB7FF', grade: 1,
    why: 'Verse 1 is pre-training: reading the corpus, cold and clinical. Blueprint/cyanotype ice on blue-black, the colour of a lab at 3 a.m. A single warm accent for the sparks.',
  }),
  ultraviolet: P({
    name: 'ultraviolet', ground: '#06050C', panel: '#120C22', signal: '#B48CFF', core: '#EDE2FF', rival: '#5F6B8A', accent: '#FF5FA2',
    text: '#EEEAF6', dim: '#8E86A8', halo: '#9A6BFF', grade: 1,
    why: 'Latent space, the hidden persona and pleading with the model (ChatGPT please, shoggoth, Sydney, Loom). Ultraviolet is light you cannot see: the part of the model under the mask.',
  }),
  alarm: P({
    name: 'alarm', ground: '#0A0507', panel: '#1A0A0C', signal: '#FF3B3B', core: '#FFD9D2', rival: '#7E8792', accent: '#FFB547',
    text: '#F4ECE8', dim: '#A08A88', halo: '#FF3B2F', grade: 1,
    why: 'Every P(doom) hook and the threats (basilisk, killswitch, nowhere): emergency red. The choruses are the only place the screen goes red, so red = doom rising.',
  }),
  sodium: P({
    name: 'sodium', ground: '#0A0806', panel: '#1A1208', signal: '#FFB000', core: '#FFF0C8', rival: '#7C8A99', accent: '#FF5A1F',
    text: '#F6EFE3', dim: '#A6957C', halo: '#FF9A1A', grade: 1,
    why: 'Scaling and acceleration (FOOM, optimizing, FLOPs, the highway of the left turn, the fuse, 100k GPUs): sodium-vapour amber, datacentre heat, the colour of a power grid at night and of old amber terminals.',
  }),
  nvidia: P({
    name: 'nvidia', ground: '#050806', panel: '#0B160A', signal: '#76E01A', core: '#E6FFD0', rival: '#8A8F98', accent: '#F2F4F5',
    text: '#EEF3EA', dim: '#8FA088', halo: '#76E01A', grade: 1,
    why: '"NVDA to the moon": the ticker in NVIDIA green, a market candle colour; the moon is white silicon. One section only.',
  }),
  ice: P({
    name: 'ice', ground: '#04060A', panel: '#0B0E13', signal: '#CFE3F2', core: '#FFFFFF', rival: '#4A5563', accent: '#9EC9E8',
    text: '#E6ECF2', dim: '#6E7B88', halo: '#A9C8E6', grade: 1,
    why: 'The breakdown (Gato, "please don\'t let me go"; Ilya; the singularity\'s event horizon): almost no colour, cold white on black. Grief and the unknowable get desaturated.',
  }),
  paper: P({
    name: 'paper', ground: '#F2F0EA', panel: '#E6E2D8', signal: '#0F6B5A', core: '#0F6B5A', rival: '#9A8F80', accent: '#E0402F',
    text: '#141414', dim: '#7A766E', halo: '#000000', grade: 0,
    why: 'Paper plates (evals report, MLP notebook, von Neumann, masked pre-training): the human/interface side. Ink on paper with a red-pencil accent; left ungraded.',
  }),
  acid: P({
    name: 'acid', ground: '#070805', panel: '#141A05', signal: '#D8FF3C', core: '#F6FFD0', rival: '#FF5FD2', accent: '#FF5FD2',
    text: '#F3F6E6', dim: '#9AA478', halo: '#C8FF2A', grade: 1,
    why: 'T = 2.0 / shrooms only: acid lime and magenta.',
  }),
  blues: P({
    name: 'blues', ground: '#04060D', panel: '#08102A', signal: '#4D7CFF', core: '#DCE6FF', rival: '#8A90A8', accent: '#6FF3C9',
    text: '#E8ECF8', dim: '#7D88A8', halo: '#3D6BFF', grade: 1,
    why: 'Orthogonality thesis blues: the only cobalt section; the two orthogonal axes are blue and (one last time) mint.',
  }),
  candy: P({
    name: 'candy', ground: '#0A0609', panel: '#1A0B17', signal: '#FF6FB5', core: '#FFE0F0', rival: '#7FE3FF', accent: '#FFD23F',
    text: '#F6EAF1', dim: '#A3889A', halo: '#FF5FA8', grade: 1,
    why: 'RLHF goes askew / reward hacking: sugary pink, the smiley mask\'s colour of being liked. Sweet and wrong.',
  }),
  white: P({
    name: 'white', ground: '#000000', panel: '#0E0E0E', signal: '#FFFFFF', core: '#FFFFFF', rival: '#FF3B3B', accent: '#FF3B3B',
    text: '#FFFFFF', dim: '#8A8A8A', halo: '#FFE9D6', grade: 1,
    why: 'P(doom) = 1.000 (the outro drop at 140.76): white-hot on pure black with red strobes; the colour of a burnt-out screen. Returns to origin for the last bars.',
  }),
} satisfies Record<string, Pal>;
export type PalName = keyof typeof PALS;

/** Which palette each timeline entry uses (see docs/TREATMENT_V2.md §3 for the reasons). */
export const ENTRY_PAL: Record<string, PalName> = {
  prompt: 'origin',
  tokens: 'cyanotype', circuits: 'cyanotype', loss: 'cyanotype', matrix: 'cyanotype',
  sampler: 'ultraviolet',
  hook1: 'alarm', foom: 'sodium', room: 'alarm', temp: 'acid', shoggoth: 'ultraviolet', heads: 'alarm',
  stable: 'cyanotype', singular: 'ice', optim: 'sodium', atoms: 'sodium', sydney: 'ultraviolet',
  hook2: 'alarm', basilisk: 'alarm', scaling: 'nvidia', omega: 'sodium', flops: 'sodium', evals: 'paper',
  backprop: 'paper', neumann: 'paper', leftturn: 'sodium', cdr: 'sodium', gato: 'ice',
  hook3: 'alarm', clips: 'sodium', killswitch: 'alarm', nowhere: 'alarm', fuse: 'sodium', ortho: 'blues',
  stack: 'ultraviolet', dense: 'ultraviolet', gpus: 'sodium', askew: 'candy',
  hook4: 'alarm', loom: 'ultraviolet', masked: 'paper', ilya: 'ice', show: 'sodium', outro: 'white',
};

/** Timeline windows, registered by the engine once the timeline is built (kit code can then ask by time). */
let WINDOWS: { id: string; start: number; end: number }[] = [];
export function registerTimeline(entries: { id: string; start: number; end: number }[]) {
  WINDOWS = entries.map((e) => ({ id: e.id, start: e.start, end: e.end })).sort((a, b) => a.start - b.start);
}
/** v3: an entry's window by id (null before the engine registered the timeline). */
export function entryWin(id: string): { start: number; end: number } | null {
  return WINDOWS.find((w) => w.id === id) ?? null;
}
/** The outro returns to origin for its last bars so the last frame equals the first. */
export const OUTRO_HOME = 153.53;

export function entryAt(t: number): string | null {
  let id: string | null = null;
  for (const w of WINDOWS) if (t >= w.start && t < w.end) id = w.id;
  return id ?? (WINDOWS.length && t >= WINDOWS[WINDOWS.length - 1]!.end ? WINDOWS[WINDOWS.length - 1]!.id : null);
}
export function palFor(id: string | null | undefined, t = 0): Pal {
  if (id === 'outro' && t >= OUTRO_HOME) return PALS.origin;
  return PALS[(id && ENTRY_PAL[id]) || 'origin'];
}
/** v3 film pass: the grade is cross-faded over every cut (half-way on each side, so the grade is continuous at the
 * cut: ±XFADE s), except into / out of the alarm choruses (the hook drops stay hard punches). */
const XFADE = 0.16;
export function cutBlend(t: number): { to: PalName; k: number } | null {
  for (let i = 0; i + 1 < WINDOWS.length; i++) {
    const a = WINDOWS[i]!, b = WINDOWS[i + 1]!;
    const d = t - b.start;
    if (Math.abs(d) >= XFADE) continue;
    const pa = ENTRY_PAL[a.id] ?? 'origin', pb = ENTRY_PAL[b.id] ?? 'origin';
    if (pa === pb || pa === 'alarm' || pb === 'alarm') return null;
    const u = (d + XFADE) / (2 * XFADE); // 0..1 across the cut
    const s = u * u * (3 - 2 * u);
    return d < 0 ? { to: pb, k: s } : { to: pa, k: 1 - s };
  }
  return null;
}
/** The palette in force at song time t (hard switch at cuts: palettes change on the cut, like a grade). */
export function pal(t: number): Pal { return palFor(entryAt(t), t); }

// ------------------------------------------------------------------ colour helpers
export function hexRgb(h: string): [number, number, number] {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function hexA(h: string, a = 1) { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; }
export function mixHex(a: string, b: string, k: number) {
  const pa = hexRgb(a), pb = hexRgb(b);
  return '#' + [0, 1, 2].map((i) => Math.round(pa[i]! + (pb[i]! - pa[i]!) * k).toString(16).padStart(2, '0')).join('');
}
/** v3 film pass: a palette part-way between two (hex fields mixed in sRGB, grade lerped) for palette hand-offs. */
export function mixPal(a: Pal, b: Pal, k: number): Pal {
  const m = (x: string, y: string) => mixHex(x, y, k);
  return {
    name: `${a.name}>${b.name}`, ground: m(a.ground, b.ground), panel: m(a.panel, b.panel), signal: m(a.signal, b.signal), core: m(a.core, b.core),
    rival: m(a.rival, b.rival), accent: m(a.accent, b.accent), text: m(a.text, b.text), dim: m(a.dim, b.dim), halo: m(a.halo, b.halo),
    grade: a.grade + (b.grade - a.grade) * k, why: '',
  };
}
/** sRGB hex → HSV (h 0..1). */
export function hsv(h: string): [number, number, number] {
  const [r, g, b] = hexRgb(h).map((x) => x / 255) as [number, number, number];
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let hh = 0;
  if (d > 1e-6) hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [((hh / 6) % 1 + 1) % 1, mx > 0 ? d / mx : 0, mx];
}
const SRGB_LIN = (x: number) => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
export function hexLin(h: string): [number, number, number] { return hexRgb(h).map((x) => SRGB_LIN(x / 255)) as [number, number, number]; }

/** Uniform values for the post grade (see engine/post.ts `grade()`): target HSV of signal and ground. */
export interface GradeU { amt: number; sig: [number, number, number]; gnd: [number, number, number]; halo: [number, number, number] }
const MINT = hsv(HEX.signal), INK = hsv(HEX.ink);
export function gradeUniforms(p: Pal, amt = p.grade): GradeU {
  const s = hsv(p.signal), g = hsv(p.ground);
  // ratios relative to the v1 colours they replace (the shader multiplies S and V by them)
  return {
    amt,
    sig: [s[0], s[1] / Math.max(0.05, MINT[1]), s[2] / Math.max(0.05, MINT[2])],
    gnd: [g[0], Math.min(2.5, g[1] / Math.max(0.05, INK[1])), Math.min(1.6, Math.max(0.4, g[2] / Math.max(0.01, INK[2])))],
    halo: hexLin(p.halo),
  };
}

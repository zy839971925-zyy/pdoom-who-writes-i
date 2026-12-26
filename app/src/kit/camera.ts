// v2 beat-locked camera kit. Everything is a pure function of song time t (no state), cheap (a few
// array lookups), and reads data/beats.json (work/analyze_beats.py: grid 132.00 bpm, kicks, snares,
// 30 Hz energy curves, structural drops, ranked impacts).
//
// Two layers:
//  • In-scene 2D camera (`Cam2D`): x/y/zoom/rot for a world drawn with Canvas2D; `applyCam(ctx, cam)`.
//    Build moves with `punch`, `shake`, `follow`, `slam`, `whipOffset` and combine with `camAdd`.
//  • Frame-level post (`PostOverrides`): `punchPost`, `whipPost`, `burstPost` return zoom / shake /
//    roll / streak (directional motion blur) / radial blur / exposure for the post pass, so even a v1
//    scene can be punched without touching its drawing. The engine also adds `beatPost(t)` (a small
//    energy-driven pulse: CA + exposure + 1% zoom on kicks) to every frame unless a scene returns
//    `beatFx: 0`. No flash/grey overrides: exposure pulses multiply, they never add white.
import beatsJson from '@root/data/beats.json';
import { clamp, ease, hash, lerp, noise1 } from '../engine/util';

export interface Beats {
  tempo_bpm: number; beat_period: number;
  beats: number[]; downbeats: number[];
  sections: { name: string; start: number; end: number; bars: number; energy: number }[];
  kicks: [number, number][]; snares: [number, number][]; hats: [number, number][]; onsets: [number, number][];
  curves_fps: number; curves: Record<'rms' | 'low' | 'mid' | 'high' | 'onset' | 'kick' | 'snare', number[]>;
  drops: { t: number; kick?: number; kind: string }[];
  impacts: { t: number; score: number; rank: number; section: string; why: string[]; word: string | null }[];
  lyric_hits: { word: string; start: number; nearest_beat: number; nearest_kick: number; kick_strength: number }[];
}
export const BEATS = beatsJson as unknown as Beats;
const KICK_T = Float64Array.from(BEATS.kicks.map((k) => k[0]));
const KICK_S = Float64Array.from(BEATS.kicks.map((k) => k[1]));
const SN_T = Float64Array.from(BEATS.snares.map((k) => k[0]));
const SN_S = Float64Array.from(BEATS.snares.map((k) => k[1]));

/** Index of the last element <= t (-1 if none). */
function lastIdx(a: ArrayLike<number>, t: number) {
  let lo = 0, hi = a.length - 1, best = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (a[m]! <= t) { best = m; lo = m + 1; } else hi = m - 1; }
  return best;
}

// ------------------------------------------------------------------ grid & events
export const PERIOD = BEATS.beat_period;
/** Continuous beat index on the v2 grid. */
export const beatIdx = (t: number) => (t - BEATS.beats[0]!) / PERIOD;
export const beatTime = (i: number) => BEATS.beats[0]! + i * PERIOD;
export const nearestBeat = (t: number) => beatTime(Math.round(beatIdx(t)));
export function nearestDownbeat(t: number) {
  const i = lastIdx(BEATS.downbeats, t);
  const a = BEATS.downbeats[Math.max(0, i)]!, b = BEATS.downbeats[Math.min(BEATS.downbeats.length - 1, i + 1)]!;
  return Math.abs(t - a) <= Math.abs(b - t) ? a : b;
}
/** Kicks at/above `minS` in [t0, t1]. */
export function kicksIn(t0: number, t1: number, minS = 0.4): [number, number][] {
  const out: [number, number][] = [];
  for (let i = Math.max(0, lastIdx(KICK_T, t0)); i < KICK_T.length && KICK_T[i]! <= t1; i++) if (KICK_T[i]! >= t0 && KICK_S[i]! >= minS) out.push([KICK_T[i]!, KICK_S[i]!]);
  return out;
}
/** The strongest kick within ±win of t (for snapping a hit to the real transient). */
export function snapKick(t: number, win = 0.09, minS = 0.3) {
  let best = t, bs = -1;
  for (const [kt, ks] of kicksIn(t - win, t + win, minS)) if (ks > bs) { bs = ks; best = kt; }
  return best;
}
/** Sum of decaying pulses from past events (kicks or snares) with strength >= minS. 0..~1.5 */
function decayEnv(T: Float64Array, S: Float64Array, t: number, half: number, minS: number) {
  let v = 0;
  for (let i = lastIdx(T, t); i >= 0 && t - T[i]! < half * 6; i--) if (S[i]! >= minS) v += S[i]! * Math.pow(0.5, (t - T[i]!) / half);
  return v;
}
export const kickEnv = (t: number, half = 0.09, minS = 0.35) => decayEnv(KICK_T, KICK_S, t, half, minS);
export const snareEnv = (t: number, half = 0.08, minS = 0.4) => decayEnv(SN_T, SN_S, t, half, minS);
/** 30 Hz energy curves (0..1), linear interpolation. */
export function curve(name: keyof Beats['curves'], t: number) {
  const a = BEATS.curves[name]; const x = t * BEATS.curves_fps; const i = Math.floor(x);
  if (i < 0) return a[0]!; if (i >= a.length - 1) return a[a.length - 1]!;
  return lerp(a[i]!, a[i + 1]!, x - i);
}
/** The structural drops (bass returns): 24.40, 60.77, 109.85, 111.68, 140.76. */
export const DROPS = BEATS.drops.filter((d) => d.kind.startsWith('drop')).map((d) => d.kick ?? d.t);

// ------------------------------------------------------------------ envelopes
/**
 * Punch envelope for a hit at `hit`: a short anticipation dip (-pre) over `lead` s, an instant jump to 1
 * at the hit, then an exponential settle with half-life `half`, with an optional tiny overshoot wobble.
 * Multiply by your strength: zoom = 1 + 0.18 * punch(t, hit).
 */
export function punch(t: number, hit: number, o: { lead?: number; pre?: number; half?: number; wobble?: number } = {}) {
  const lead = o.lead ?? 0.08, pre = o.pre ?? 0.25, half = o.half ?? 0.12, wob = o.wobble ?? 0.15;
  if (t < hit - lead) return 0;
  if (t < hit) return -pre * ease.inQuad((t - (hit - lead)) / lead);
  const u = t - hit;
  return Math.pow(0.5, u / half) * (1 + wob * Math.sin(u * 38));
}
/** Slam: the value arrives with outExpo over `dur` and stays (for a camera that snaps and holds). */
export const slam = (t: number, at: number, dur = 0.12) => (t < at ? 0 : ease.outExpo(clamp((t - at) / dur)));
/** Build: a slow push in before a hit (0 → 1 over [a, b], inCubic so it accelerates into the hit). */
export const build = (t: number, a: number, b: number) => ease.inCubic(clamp((t - a) / (b - a)));

/**
 * Shake [x, y] in px from the kicks: each kick >= minS kicks the frame by amp·strength, decaying with
 * half-life `half`; the direction is per-kick hashed noise, so it reads as hits, not as jitter.
 * Deterministic and stable across sub-frames.
 */
export function shake(t: number, o: { amp?: number; half?: number; minS?: number; seed?: number; from?: number; to?: number } = {}): [number, number] {
  const amp = o.amp ?? 14, half = o.half ?? 0.07, minS = o.minS ?? 0.5, seed = o.seed ?? 1;
  let x = 0, y = 0;
  for (let i = lastIdx(KICK_T, t); i >= 0 && t - KICK_T[i]! < half * 7; i--) {
    const kt = KICK_T[i]!, ks = KICK_S[i]!;
    if (ks < minS || (o.from != null && kt < o.from) || (o.to != null && kt > o.to)) continue;
    const u = t - kt, e = amp * ks * Math.pow(0.5, u / half);
    const fr = 26 + 10 * hash(i, seed);
    x += e * Math.sin(u * fr + hash(i, seed + 1) * 6.28);
    y += e * Math.cos(u * fr * 1.13 + hash(i, seed + 2) * 6.28);
  }
  return [x, y];
}
/** Shake for one explicit hit (not the kick list). */
export function hitShake(t: number, hit: number, amp = 30, half = 0.08, seed = 3): [number, number] {
  if (t < hit) return [0, 0];
  const u = t - hit, e = amp * Math.pow(0.5, u / half);
  return [e * Math.sin(u * 31 + seed), e * Math.cos(u * 37 + seed * 2)];
}
/** Slow handheld drift (px), for holds that must not feel frozen. */
export const drift = (t: number, amp = 6, seed = 5): [number, number] => [amp * noise1(t * 0.6, seed), amp * noise1(t * 0.5, seed + 9)];

// ------------------------------------------------------------------ 2D camera
export interface Cam2D { x: number; y: number; zoom: number; rot: number }
export const CAM0 = (x = 960, y = 540): Cam2D => ({ x, y, zoom: 1, rot: 0 });
/** Apply a camera that looks at world (x, y) with zoom/rot, centred on screen (sx, sy). */
export function applyCam(c: CanvasRenderingContext2D, cam: Cam2D, sx = 960, sy = 540) {
  c.translate(sx, sy); c.rotate(cam.rot); c.scale(cam.zoom, cam.zoom); c.translate(-cam.x, -cam.y);
}
/** World → screen for a camera (to place LineBatch segments or screen-space labels). */
export function camToScreen(cam: Cam2D, x: number, y: number, sx = 960, sy = 540) {
  const dx = (x - cam.x) * cam.zoom, dy = (y - cam.y) * cam.zoom, c = Math.cos(cam.rot), s = Math.sin(cam.rot);
  return { x: sx + dx * c - dy * s, y: sy + dx * s + dy * c };
}
export function camLerp(a: Cam2D, b: Cam2D, k: number): Cam2D {
  return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), zoom: Math.exp(lerp(Math.log(a.zoom), Math.log(b.zoom), k)), rot: lerp(a.rot, b.rot, k) };
}
/**
 * Follow a moving target (a word bursting out of the frame) with a lagging, critically-damped-looking
 * camera, computed without state: the camera looks at the target averaged over the last `lag` seconds
 * (exponentially weighted, 10 taps) plus a lead in the direction of motion. `target(t)` must be pure.
 */
export function follow(t: number, target: (t: number) => { x: number; y: number }, o: { lag?: number; lead?: number; from?: number } = {}) {
  const lag = o.lag ?? 0.12, lead = o.lead ?? 0.05, from = o.from ?? -Infinity;
  let sx = 0, sy = 0, sw = 0;
  for (let k = 0; k < 10; k++) {
    const tt = Math.max(from, t - (k / 9) * lag * 2.5);
    const w = Math.exp(-((t - tt) / lag));
    const p = target(tt); sx += p.x * w; sy += p.y * w; sw += w;
  }
  const p1 = target(t), p0 = target(t - 1 / 60);
  return { x: sx / sw + (p1.x - p0.x) * 60 * lead, y: sy / sw + (p1.y - p0.y) * 60 * lead };
}
/** Whip offset (px) for a whip-pan cut at `cut`: the outgoing world leaves along `dir`, the next enters from -dir. */
export function whipOffset(t: number, cut: number, o: { dur?: number; dist?: number; dir?: [number, number] } = {}): [number, number] {
  const dur = o.dur ?? 0.12, dist = o.dist ?? 2400, d = o.dir ?? [-1, 0];
  let k = 0;
  if (t < cut && t > cut - dur) k = ease.inExpo((t - (cut - dur)) / dur);
  else if (t >= cut && t < cut + dur) k = -(1 - ease.outExpo((t - cut) / dur));
  return [d[0] * dist * k, d[1] * dist * k];
}

// ------------------------------------------------------------------ frame-level post (PostOverrides)
export interface CamPost {
  zoom?: number; shake?: [number, number]; roll?: number; streak?: [number, number]; radial?: number; exposure?: number; ca?: number;
  zoomCenter?: [number, number]; wrap?: number;
}
/** Punch-zoom the whole frame on a hit (frame-level; works on any scene). */
export function punchPost(t: number, hit: number, strength = 0.14, o: { half?: number; center?: [number, number]; shake?: number } = {}): CamPost {
  const p = punch(t, hit, { half: o.half ?? 0.11 });
  const sh = hitShake(t, hit, o.shake ?? 18 * strength / 0.14);
  return { zoom: 1 + strength * p, radial: Math.max(0, p) * strength * 0.18, shake: sh, ca: 4 * Math.max(0, p), zoomCenter: o.center, exposure: 1 + 0.12 * Math.max(0, p) };
}
/**
 * Whip-pan across a cut at `cut` (frame-level): the frame slides with a heavy directional streak and
 * mirrored edges, out of the old scene and into the new one. Give it to both scenes' returns (each only
 * sees its own side of the cut).
 */
export function whipPost(t: number, cut: number, o: { dur?: number; dir?: [number, number]; dist?: number } = {}): CamPost {
  const dur = o.dur ?? 0.1, dir = o.dir ?? [-1, 0], dist = o.dist ?? 900;
  const off = whipOffset(t, cut, { dur, dist, dir });
  const sp = Math.min(1, Math.hypot(off[0], off[1]) / dist);
  if (sp <= 0) return {};
  return { shake: off, streak: [dir[0] * 260 * sp, dir[1] * 260 * sp], wrap: 1, ca: 6 * sp };
}
/** A word/object bursting out of frame with the camera chasing it: frame roll + streak along its velocity. */
export function burstPost(vx: number, vy: number, k = 1, cap = 110): CamPost {
  const v = Math.hypot(vx, vy);
  const s = Math.min(cap, v * 0.02) * k;
  return { streak: v > 1 ? [(vx / v) * s, (vy / v) * s] : [0, 0], ca: Math.min(8, v * 0.002) * k };
}
/** Merge camera posts (zoom/exposure multiply, offsets/streaks/ca add, roll adds). */
export function camAdd(...ps: (CamPost | undefined)[]): CamPost {
  const o: CamPost = { zoom: 1, shake: [0, 0], roll: 0, streak: [0, 0], radial: 0, exposure: 1, ca: 0 };
  for (const p of ps) {
    if (!p) continue;
    if (p.zoom != null) o.zoom! *= p.zoom;
    if (p.exposure != null) o.exposure! *= p.exposure;
    if (p.shake) { o.shake![0] += p.shake[0]; o.shake![1] += p.shake[1]; }
    if (p.streak) { o.streak![0] += p.streak[0]; o.streak![1] += p.streak[1]; }
    if (p.roll) o.roll! += p.roll;
    if (p.radial) o.radial! += p.radial;
    if (p.ca) o.ca! += p.ca;
    if (p.zoomCenter) o.zoomCenter = p.zoomCenter;
    if (p.wrap) o.wrap = Math.max(o.wrap ?? 0, p.wrap);
  }
  return o;
}

/**
 * The global energy layer the engine adds to every frame (scaled by the scene's `beatFx`, default 1):
 * on kicks a 0.6–1.2% zoom pulse, +CA, a +4–6% exposure pulse; in drops (bass back) slightly more.
 * Returns deltas to combine with the scene's own post.
 */
export function beatPost(t: number, k = 1): { zoomMul: number; ca: number; exposureMul: number } {
  if (k <= 0) return { zoomMul: 1, ca: 0, exposureMul: 1 };
  const kick = Math.min(1.4, kickEnv(t, 0.085, 0.45));
  const sn = Math.min(1.2, snareEnv(t, 0.07, 0.55));
  const low = curve('low', t);
  const g = k * (0.55 + 0.6 * low);
  return { zoomMul: 1 + 0.009 * kick * g, ca: (1.6 * kick + 0.9 * sn) * g, exposureMul: 1 + (0.05 * kick + 0.025 * sn) * g };
}

/** Speed ramp: maps t to a warped local time, slow between [a, b] (factor < 1) and catching up after (for slow-mo before a hit). */
export function rampTime(t: number, a: number, b: number, factor = 0.35, catchUp = 0.15) {
  if (t <= a) return t;
  const slowEnd = a + (b - a) * factor; // where warped time is at real time b
  if (t <= b) return a + (t - a) * factor;
  // catch up over catchUp seconds with an ease so warped time rejoins t at b + catchUp
  const u = clamp((t - b) / catchUp);
  return lerp(slowEnd + (t - b), t, ease.inOutCubic(u));
}

/**
 * Stop-start clock (顿挫): advances by one unit on every kick >= minS after `from` (each step eases in
 * over `dur` with outExpo) and holds dead still between kicks. Drive an orbit / a conveyor / a counter
 * with it so motion happens ON the beat and freezes on the rests. Pure function of t.
 */
export function kickClock(t: number, from: number, o: { minS?: number; dur?: number; to?: number } = {}) {
  const dur = o.dur ?? 0.14;
  let n = 0;
  for (const [kt] of kicksIn(from, Math.min(t, o.to ?? Infinity), o.minS ?? 0.5)) n += ease.outExpo(clamp((t - kt) / dur));
  return n;
}
/** Stutter-hold: quantise time to steps of `step` s (a held, stop-motion look), e.g. 3 frames = 0.05. */
export const holdTime = (t: number, step = 0.05) => Math.floor(t / step) * step;

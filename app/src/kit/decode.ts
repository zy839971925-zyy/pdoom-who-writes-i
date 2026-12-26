// The decoding loop that runs under the whole video: every sung word is one sampling step.
// Data: data/candidates.json (authored rivals per word), data/tokens.json (real o200k tokens).
import candJson from '@root/data/candidates.json';
import tokJson from '@root/data/tokens.json';
import { clamp, smoothstep } from '../engine/util';

export interface Rival { w: string; p: number }
export interface Step {
  gi: number; // global word index (0-based)
  line: number;
  w: string; // the sung word (straight quotes)
  start: number;
  p: number; // probability the chosen word had
  rivals: Rival[];
  toks: [string, number][]; // o200k tokens of this word (with leading space)
  tok0: number; // index of this word's first token in the whole stream (0-based)
}

export const STEPS: Step[] = (() => {
  const toks = (tokJson as any[]).flatMap((l) => l.words.map((w: any) => w.toks as [string, number][]));
  let n = 0;
  return (candJson as any[]).map((c, gi) => {
    const s: Step = { gi, line: c.line, w: c.w, start: c.start, p: c.p, rivals: c.rivals, toks: toks[gi] ?? [], tok0: n };
    n += s.toks.length;
    return s;
  });
})();
export const TOTAL_TOKENS = STEPS.reduce((a, s) => a + s.toks.length, 0);

/** Context window size, chosen so the very first token ("I", step 1) is evicted exactly on Gato's "go". */
export const CTX = 191;

/** The step whose word started most recently at/before t (null before the first word). */
export function stepAt(t: number): Step | null {
  let lo = 0, hi = STEPS.length - 1, best = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (STEPS[m]!.start <= t) { best = m; lo = m + 1; } else hi = m - 1; }
  return best >= 0 ? STEPS[best]! : null;
}
/** Steps (words) whose text matches, e.g. stepsOf('eat'). */
export const stepsOf = (w: string) => STEPS.filter((s) => s.w.toLowerCase().replace(/[^a-z0-9()'-]/g, '') === w.toLowerCase());

/** Tokens generated so far at t (all tokens of every word that has started). */
export function tokensAt(t: number): number {
  const s = stepAt(t);
  return s ? s.tok0 + s.toks.length : 0;
}

/** 0 → 1 step landing on a kick at `at` (outExpo over 0.08 s). */
const kstep = (t: number, at: number) => (t < at ? 0 : 1 - Math.pow(2, -10 * clamp((t - at) / 0.08)));

/** Temperature schedule: 0.7 normally, 2.0 in the shrooms bar, warmer for "disobey", 0 at the very end. */
export function temperatureAt(t: number): number {
  let T = 0.7;
  // shrooms (v2 顿挫): T climbs in steps ON the kicks of "with a bag of" (28.48 / 28.93 / 29.39) and jumps
  // to 2.0 on the "shrooms" kick 29.84 (the distribution flattens in one frame); eases back after 30.2
  T += (0.3 * kstep(t, 28.48) + 0.3 * kstep(t, 28.93) + 0.3 * kstep(t, 29.39) + 0.4 * kstep(t, 29.84)) * (1 - smoothstep(30.2, 30.6, t));
  T += 0.5 * smoothstep(114.6, 114.9, t) * (1 - smoothstep(115.6, 116.0, t)); // disobey
  T -= 0.7 * smoothstep(150, 154, t); // outro: greedy, deterministic, inevitable
  return Math.max(0, T);
}
export function topPAt(t: number): number {
  return 0.9 + 0.1 * kstep(t, 29.84) * (1 - smoothstep(30.2, 30.6, t));
}

export interface DecodeState {
  step: Step | null;
  stepNo: number; // 1-based
  /** 0..1 flash right after the step's word lands */
  hit: number;
  T: number;
  topP: number;
  ctxUsed: number;
  ctxEvicted: number; // tokens pushed out of the window so far
}
export function decodeAt(t: number): DecodeState {
  const step = stepAt(t);
  const used = tokensAt(t);
  return {
    step,
    stepNo: step ? step.gi + 1 : 0,
    hit: step ? clamp(1 - (t - step.start) / 0.35) : 0,
    T: temperatureAt(t),
    topP: topPAt(t),
    ctxUsed: Math.min(CTX, used),
    ctxEvicted: Math.max(0, used - CTX),
  };
}

/** Distribution over [chosen, ...rivals, <other>] at temperature T (p ∝ p^(1/T)), renormalized. */
export function distribution(step: Step, T = 0.7): { w: string; p: number; chosen: boolean; other?: boolean }[] {
  const base = [{ w: step.w, p: step.p, chosen: true }, ...step.rivals.map((r) => ({ w: r.w, p: r.p, chosen: false }))];
  const rest = Math.max(0.0005, 1 - base.reduce((a, b) => a + b.p, 0));
  const all = [...base, { w: '…', p: rest, chosen: false, other: true }];
  const k = 1 / Math.max(0.05, T);
  const z = all.reduce((a, b) => a + Math.pow(b.p, k), 0);
  return all.map((x) => ({ ...x, p: Math.pow(x.p, k) / z }));
}

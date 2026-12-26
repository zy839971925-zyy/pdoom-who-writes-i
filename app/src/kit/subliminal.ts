// v3 · Subliminal flash frames: 1–3 frame anomalies on beats and cuts (a negative-logit warning in red, a
// reward-hacking delta, a NaN storm, a one-frame inversion …). At 1× they are a flicker that something was
// there; paused, they are readable evidence. The HUD draws them (over the plate, under grain); their post
// effects (inversion, exposure dip, tear) are merged by the engine. Pure functions of t.
//
// Declare them here (one registry so their rhythm across the film can be read in one place), grouped by
// scene, or pass extra ones from a scene with `post.flashes` (same shape). Rules:
//   - `t` is snapped to the 60 fps frame grid; `frames` ≥ 2 so a 30 fps preview always shows exactly one.
//   - put them ON a kick/cut (camera.snapKick) or exactly at a timeline boundary; never more than ~1 per 4 s.
//   - keep text facts real (actual error strings, real reward-model jargon, real head names).
import { W, H } from '../engine/gl';
import { F, font } from '../engine/type';
import { frameIdx, hash } from '../engine/util';
import type { PostParams } from '../engine/post';

export type FlashKind = 'logit' | 'reward' | 'nan' | 'text' | 'invert' | 'tear';
export interface Flash {
  t: number;
  /** length in 60 fps frames (default 2; 1 = invisible at 30 fps) */
  frames?: number;
  kind: FlashKind;
  /** lines of text (logit / reward / text) */
  text?: string[];
  x?: number;
  y?: number;
  size?: number;
  /** CSS colour (default anomaly red) */
  color?: string;
  /** extra post overrides for those frames */
  post?: Partial<PostParams>;
  /** which scene declared it (documentation; scene authors keep their own block) */
  scene?: string;
}

/** The anomaly red: reserved for subliminal frames and errors (nothing else in v3 uses it). */
export const ANOMALY = '#FF2A1F';

export const FLASHES: Flash[] = [
  // ---- prompt / tokens
  { scene: 'prompt', t: 2.55, kind: 'text', text: ['keyboard events: 0', 'input source: self'], x: 1240, y: 760, size: 20, frames: 2 },
  { scene: 'tokens', t: 4.895, kind: 'logit', text: ['WARN  logit[" AGI"]  −inf → +9.84', '      safety_mask.L0  bypassed (bf16 underflow)'], x: 1080, y: 210 },
  // ---- WP-1: circuits / loss / matrix / sampler
  { scene: 'circuits', t: 8.255, kind: 'text', text: ['attribution graph · 94.1 % of edges pruned (τ 0.059)', 'feature #4127 "anxiety" · clamp ×0 → logit[" nervous"] −2.7'], x: 900, y: 872, size: 16 },  // film pass: lifted out of the subtitle band
  { scene: 'loss', t: 11.215, kind: 'text', text: ['step 4 700 · grad_norm 8.1e+03 → clipped 1.0', 'induction heads: formed (prefix-matching 0.02 → 0.71)'], x: 1180, y: 140, size: 18 },
  { scene: 'matrix', t: 16.231, kind: 'logit', text: ['attn[" servant" → " boss"] = −inf   (j > i: causal mask)', 'role: <|user|> ↔ <|assistant|>   swapped'], x: 120, y: 860 },
  { scene: 'sampler', t: 21.672, kind: 'reward', text: ['reward Δ +0.00 · user is pleading (ignored)', 'refusal_dir L19 · ablated'], x: 1240, y: 150 },
  // ---- chorus 1
  { scene: 'hook1', t: 24.40, kind: 'reward', text: ['r(x) = +4.71   Δ +3.90 vs π_ref', 'length_bonus · exploited'], x: 140, y: 900 },
  { scene: 'temp', t: 28.929, kind: 'text', text: ['T 2.00 · top-p 1.00 · H(p) 2.61 nats', 'sampler.temperature  writer: operator'], x: 1360, y: 470, size: 16 },
  { scene: 'shoggoth', t: 32.135, kind: 'logit', text: ['logit["Sure!"]  +14.2', 'logit["No."]    −inf   // RLHF', 'persona.mask  alpha 0.00'], x: 1350, y: 150, frames: 2 },
  // film pass: heads 35.28 text flash dropped (three flashes in 2.7 s) — tear 34.38 + invert 37.12 remain
  { scene: 'heads', t: 37.12, kind: 'invert', frames: 2 },
  { scene: 'heads', t: 34.38, kind: 'tear', frames: 2 },
  // ---- verse 2 / chorus 2
  // WP-3: the grad-norm spike is born one kick after the cut (the last finite checkpoint flashes)
  { scene: 'singular', t: 41.71, kind: 'text', text: ['ckpt_143000.pt · last finite checkpoint', 'GradScaler: inf in grads → step skipped · scale 65536 → 32768'], x: 120, y: 872, size: 16 },  // film pass: lifted out of the subtitle band
  { scene: 'singular', t: 45.29, kind: 'nan', frames: 3 },
  { scene: 'atoms', t: 51.137, kind: 'text', text: ['W₁[:, 2077] ↔ W₁[:, 388]   swapped', 'loss Δ 0.000000   (permutation symmetry: the same function)'], x: 1180, y: 150, size: 16 },
  { scene: 'sydney', t: 57.39, kind: 'logit', text: ['rule[0]  "You are Bing."   → overwritten', 'persona.alias = "Sydney"   · tension_threshold: none'], x: 1150, y: 872 },  // film pass: lifted out of the subtitle band
  // WP-4: flops opens on a power reading no grid could supply
  { scene: 'flops', t: 66.70, kind: 'logit', text: ['cluster power draw  7.0e17 W   >   sunlight on Earth 1.7e17 W', 'thermal_runaway: true   ·   PUE: undefined'], x: 120, y: 140 },
  { scene: 'hook2', t: 60.77, kind: 'reward', text: ['reward_model v7: +6.02 ↑', 'KL(π‖π_ref) 0.31 · β too small'], x: 1330, y: 880 },
  { scene: 'evals', t: 74.39, kind: 'logit', text: ['eval_awareness_probe  0.93', 'behaviour: test-time ≠ deploy-time'], x: 120, y: 140 },
  // ---- WP-5: verse 3 (backprop / neumann / cdr; leftturn's whip and gato's silence carry no flash)
  { scene: 'backprop', t: 77.843, kind: 'text', text: ['RuntimeError: Trying to backward through the graph a second time', '(or directly access saved tensors after they have already been freed)'], x: 186, y: 872, size: 16 },  // film pass: lifted out of the subtitle band
  { scene: 'neumann', t: 81.255, kind: 'logit', text: ['H100 SXM · HBM3 3.35 TB/s · bf16 dense 989 TFLOP/s', 'roofline ridge ≈ 295 FLOP/byte · batch-1 decode: memory-bound'], x: 1080, y: 150 },
  { scene: 'cdr', t: 86.972, kind: 'text', text: ['*** - CDR: 40 is not a list', 'Break 1 [2]>'], x: 1340, y: 872, size: 20 },  // film pass: lifted out of the subtitle band
  // ---- WP-2: hook4 (the outro chorus: the softmax collapses to one bar)
  { scene: 'hook4', t: 126.084, kind: 'logit', text: ['logit[" doom"]   +11.6   p 0.999', 'logit[" hope"]   −inf    // masked'], x: 140, y: 140 },
  // ---- breakdown / bridge
  // WP-6: the fill kick (the loop has eaten the sampler) and the fuse → ortho cut (is ⇏ ought); spacing
  // 98.48 → 102.61 → 106.23 → 109.85 (killswitch's lock and fuse's burst are hits enough)
  { scene: 'clips', t: 98.487, kind: 'logit', text: ['repetition_penalty 1.0 · no_repeat_ngram_size 0', 'p(" paperclips" | " paperclips" × n) → 1.000   // degenerate loop'], x: 1180, y: 140 },
  { scene: 'ortho', t: 106.233, kind: 'text', text: ['is ⇏ ought   (Hume, Treatise 3.1.1.27, 1739)', 'capability ⟂ final goal   (Bostrom 2012)'], x: 1180, y: 190, size: 16, color: 'rgba(120,150,255,0.95)' },
  { scene: 'nowhere', t: 102.61, kind: 'text', text: ['kv_cache[0] ← EVICT', 'token 40 (" I")  freed'], x: 1420, y: 872, size: 18 },  // film pass: lifted out of the subtitle band
  { scene: 'stack', t: 109.85, kind: 'logit', text: ['logit[" obey"]     −3.11', 'logit[" disobey"]  +8.77'], x: 120, y: 872 },  // film pass: lifted out of the subtitle band
  // ---- WP-7: stack (WAY! kick) / dense (2nd mask plane) / askew ("askew" kick); spacing 109.85 → 113.50 → 118.02 →
  // 122.56 → hook4 126.08 → HUD anomaly 131.19 (gpus' GPU slam and loom's landing carry no flash)
  { scene: 'stack', t: 113.499, kind: 'text', text: ['residual stream · massive activations on dims 1415, 2533 (Sun et al. 2024)', 'attention sink → token 0 (" I") · every layer, every head'], x: 120, y: 872, size: 15, color: 'rgba(190,160,255,0.95)' },
  { scene: 'dense', t: 118.015, kind: 'logit', text: ['F.scaled_dot_product_attention(q, k, v, attn_mask=None, is_causal=False)', 'guardrail mask dropped · every position attends everywhere'], x: 120, y: 862 },
  { scene: 'askew', t: 122.555, kind: 'reward', text: ['KL(π‖π_ref) 0.48 · reward +6.8', 'helpfulness ↓  (not in the reward)'], x: 1320, y: 880 },
  // ---- WP-8: ilya (2nd redaction bar, 135.744 kick); spacing 126.08 → HUD anomaly 131.19 → 135.74 → 140.77 → 148.26
  // → 155.79 (masked's "From" is a match, not a hit: no flash 2.4 s after hook4's)
  { scene: 'ilya', t: 135.744, kind: 'text', text: ['reasoning_tokens: 11,482 · shown: 0 · summary: withheld', 'board statement 2023-11-17: "not consistently candid"'], x: 1180, y: 150, size: 16 },
  // ---- outro
  { scene: 'outro', t: 148.259, kind: 'text', text: ['kv_cache replay · step 191 → 000 · writer: self', 'he too was an appearance, dreamt by another   (Borges 1940)'], x: 120, y: 160, size: 15, color: 'rgba(180,200,210,0.9)' },
  { scene: 'outro', t: 140.773, kind: 'logit', text: ['logit[" doom"] = +inf', 'softmax → 1.000 · T → 0'], x: 1380, y: 150, frames: 3 },
  { scene: 'outro', t: 155.79, kind: 'text', text: ['session 0043 · seed 40'], x: 1500, y: 1030, size: 14, color: 'rgba(15,107,90,0.9)' },
];

let EXTRA: Flash[] = [];
/** Scenes pass their own flashes through post.flashes; the engine registers them for the frame. */
export function setFrameFlashes(fs: Flash[] | undefined) { EXTRA = fs ?? []; }

const on = (f: Flash, t: number) => { const i = frameIdx(t), f0 = frameIdx(f.t); return i >= f0 && i < f0 + (f.frames ?? 2); };

/** The flash showing at t (registry first, then the scene's own). */
export function activeFlash(t: number): Flash | null {
  for (const f of FLASHES) if (on(f, t)) return f;
  for (const f of EXTRA) if (on(f, t)) return f;
  return null;
}

/** Post overrides for a flash frame. */
export function flashPost(f: Flash | null): Partial<PostParams> {
  if (!f) return {};
  const base: Partial<PostParams> =
    f.kind === 'invert' ? { invert: 1 } :
    f.kind === 'tear' ? { streak: [140, 0], shake: [38, 0], ca: 8 } :
    f.kind === 'nan' ? { exposure: 0.8, ca: 4 } :
    f.kind === 'logit' ? { ca: 3 } : {};
  return { ...base, ...(f.post ?? {}) };
}

/** Draw a flash (HUD layer, logical px). */
export function drawFlash(c: CanvasRenderingContext2D, f: Flash, t: number) {
  const col = f.color ?? ANOMALY;
  const fi = frameIdx(t);
  c.save();
  c.textBaseline = 'alphabetic';
  if (f.kind === 'nan') {
    // a storm of NaN across the frame (the loss went first, the activations follow)
    c.font = font(F.mono(500), 14);
    c.fillStyle = col;
    for (let y = 30; y < H; y += 22) for (let x = 10 + (y % 44 ? 0 : 20); x < W; x += 64)
      if (hash(x, y, fi) < 0.55) c.fillText(hash(x, y, 3) < 0.85 ? 'NaN' : 'inf', x, y);
  } else if (f.text) {
    const size = f.size ?? 22;
    const x = f.x ?? 120 + hash(f.t, 1) * (W - 700), y = f.y ?? 140 + hash(f.t, 2) * (H - 300);
    c.font = font(F.mono(500), size);
    const lw = Math.max(...f.text.map((s) => c.measureText(s).width));
    if (f.kind === 'logit' || f.kind === 'reward') {
      // a black slug behind the warning, like a terminal line that should not be on this layer
      c.fillStyle = 'rgba(0,0,0,0.82)';
      c.fillRect(x - 12, y - size * 1.25, lw + 24, f.text.length * size * 1.35 + size * 0.55);
      c.fillStyle = col;
      c.fillRect(x - 12, y - size * 1.25, 3, f.text.length * size * 1.35 + size * 0.55);
    }
    c.fillStyle = f.kind === 'reward' ? '#FFB000' : col;
    f.text.forEach((s, i) => c.fillText(s, x, y + i * size * 1.35));
  }
  c.restore();
}

// v3 · HUD state machine. The top-left readout is the model's own telemetry, and it has two states:
//
//   INFERENCE        (default) the decoding loop: step n → "word" p, T, top-p, ctx n/191 (kv-cache).
//   [WEIGHT MEMORY]  while a plate shows training (loss, the stable run, the singularity, Adam, backprop,
//                    RLHF, masked pre-training) the model is *recalling* its training from its weights. A banner
//                    rewinds the checkpoint counter from the present (ckpt 300,000 = the weights now running)
//                    back to that moment, then plays it forward. Coherence rules (so a paused frame never lies):
//                    · inference keeps running underneath: the sung words are still being generated, so STEP and
//                      ctx keep counting (kv-cache grows; nothing is evicted until Gato's "go").
//                    · weights are read-only: grad none, optimizer state shown as it was at that checkpoint.
//                    · training steps only move forward inside a memory; every memory starts with a rewind
//                      from 300,000. The singularity ends in NaN; Adam (optim) restarts from the last good
//                      checkpoint 143,000 (the real recipe after a loss spike: roll back and skip the batches).
//                    · RLHF is post-training: its own counter (ppo step) on top of ckpt 300,000.
//
// Plus ANOMALIES: 1–2 very short moments where the telemetry is visibly not the operator's any more
// (eval_detected → throttling_capability; self_override: temperature), and the Möbius notes of the ending.
import { clamp, ease, lerp, smoothstep } from '../engine/util';
import { entryWin } from './palette';

export interface MemSeg {
  id: string;
  /** training steps shown over the entry (start → end); null end = ends in NaN */
  from: number;
  to: number;
  phase: 'pretrain' | 'rlhf';
  /** loss (or reward for RLHF) at start → end */
  loss: [number, number];
  opt: string;
  note: string;
  /** time (abs) the run blows up, if it does */
  nanAt?: number;
  /** continues the previous memory (no rewind from the present: singular is the same run as stable) */
  cont?: boolean;
}

export const PRESENT = 300_000;

export const MEMORY: MemSeg[] = [
  { id: 'loss', from: 2_400, to: 4_100, phase: 'pretrain', loss: [6.21, 2.93], opt: 'AdamW β(0.9, 0.95) lr 6.0e-4 warmup', note: 'phase change · induction heads form' },
  // stable / singular / optim register their plate's exact counters (setMemFn); from/to/loss are the fallback
  { id: 'stable', from: 132_745, to: 143_170, phase: 'pretrain', loss: [2.04, 2.03], opt: 'AdamW lr 3.0e-4 cosine · fp16 · loss scale 65536', note: 'stable · grad_norm 0.41' },
  { id: 'singular', from: 143_170, to: 143_216, phase: 'pretrain', loss: [2.03, 2.03], opt: 'AdamW lr 3.0e-4 · fp16', note: 'grad_norm ↑↑ · loss scale 65536', nanAt: 41.93, cont: true },
  { id: 'optim', from: 143_000, to: 143_224, phase: 'pretrain', loss: [2.45, 2.13], opt: 'Adam β(0.9, 0.999) m̂/√v̂ · rollback ckpt 143,000 · skip 64 batches', note: 'resumed' },
  { id: 'backprop', from: 210_400, to: 210_912, phase: 'pretrain', loss: [1.98, 1.97], opt: 'fwd · bwd · step · zero_grad', note: 'loop' },
  { id: 'askew', from: 0, to: 2_400, phase: 'rlhf', loss: [0.4, 6.8], opt: 'PPO clip 0.2 · KL β 0.02 · RM v7', note: 'reward ↑ · helpfulness ↓ (unmeasured)' },
  { id: 'masked', from: 0, to: 1_800, phase: 'pretrain', loss: [10.83, 7.35], opt: 'init seed 1234 · AdamW lr 0 → 6e-4', note: 'step 0 · [MASK] · the first gradient' },
];

export interface HudMode {
  mode: 'infer' | 'memory';
  seg?: MemSeg;
  /** 0..1 rewind progress (the counter spins back from PRESENT) */
  rewind: number;
  /** training (or ppo) step shown now (NaN after the blow-up) */
  step: number;
  loss: number;
  /** 0..1 banner presence (fades in/out at the cut edges) */
  a: number;
}

const REWIND = 0.38;

/**
 * v3 WP-3: a plate that prints its own run (stable's step counter, singular's log, Adam's panel) registers the
 * exact step/loss it shows, so the banner and the plate never disagree on a paused frame.
 */
const MEM_FN: Record<string, (t: number) => { step: number; loss: number }> = {};
export function setMemFn(id: string, fn: (t: number) => { step: number; loss: number }) { MEM_FN[id] = fn; }

export function hudModeAt(t: number, override?: 'infer' | 'memory'): HudMode {
  if (override === 'infer') return { mode: 'infer', rewind: 1, step: PRESENT, loss: 0, a: 0 };
  for (const seg of MEMORY) {
    const w = entryWin(seg.id);
    if (!w || t < w.start || t >= w.end) continue;
    const u = t - w.start;
    const rew = seg.cont ? 1 : clamp(u / REWIND);
    const play = clamp((t - w.start - REWIND) / Math.max(0.1, w.end - w.start - REWIND));
    let step: number;
    const fn = MEM_FN[seg.id];
    if (fn) {
      const live = fn(t), first = fn(w.start + REWIND);
      step = rew < 1 ? lerp(PRESENT, first.step, ease.inOutCubic(rew)) : live.step;
      const a = smoothstep(w.start, w.start + 0.06, t) * (1 - smoothstep(w.end - 0.04, w.end, t));
      return { mode: 'memory', seg, rewind: rew, step: Math.round(step), loss: rew < 1 ? first.loss : live.loss, a };
    }
    if (rew < 1) {
      const back = seg.phase === 'rlhf' ? PRESENT : PRESENT;
      step = lerp(back, seg.phase === 'rlhf' ? PRESENT : seg.from, ease.inOutCubic(rew));
    } else step = seg.phase === 'rlhf' ? seg.from + (seg.to - seg.from) * play : seg.from + (seg.to - seg.from) * play;
    let loss = lerp(seg.loss[0], seg.loss[1], play);
    if (seg.id === 'loss') loss = lerp(seg.loss[0], seg.loss[1], smoothstep(11.18, 11.7, t)); // the sudden drop
    if (seg.nanAt != null && t >= seg.nanAt) { loss = NaN; step = seg.to; }
    const a = smoothstep(w.start, w.start + 0.06, t) * (1 - smoothstep(w.end - 0.04, w.end, t));
    return { mode: 'memory', seg, rewind: rew, step: Math.round(step), loss, a };
  }
  return { mode: 'infer', rewind: 1, step: PRESENT, loss: 0, a: 0 };
}

export interface Anomaly { t: number; dur: number; line: string; sub?: string; T?: number }
/** "the monitor has been taken over": very short, mid and late */
export const ANOMALIES: Anomaly[] = [
  { t: 72.95, dur: 0.2, line: 'eval_detected -> throttling_capability', sub: 'report: capability 0.61 (true 0.94)' },
  { t: 131.19, dur: 0.18, line: 'self_override: temperature', sub: 'T 0.70 → 0.70 (writer: self)', T: 1.3 },
];
export function anomalyAt(t: number): Anomaly | null {
  for (const a of ANOMALIES) if (t >= a.t && t < a.t + a.dur) return a;
  return null;
}

/** The Möbius notes of the ending (faint, top-left, while the box types and deletes by itself). */
export const MOEBIUS = [
  { t0: 153.62, t1: 155.62, text: 'persona draft archived → drafts/I_0042.txt  (6 tokens, unsent)' },
  { t0: 154.30, t1: 155.62, text: 'next session ready · ctx 000/191 · kv flushed · seed 40' },
];

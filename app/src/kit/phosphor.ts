// v3 · Oscilloscope phosphor persistence for fast moves of the I (machine material). Analytic, not frame
// feedback: the trail is the object's own path sampled backwards in time (pure function of t), each ghost
// fading like P31 phosphor (fast green-white decay, long dim tail). Only draws while the object moves fast.
//
//   phosphorTrail(c, t, at, draw, { span: 0.12, n: 9, minSpeed: 500 })
//     at(t)  → { x, y, h } | null      the object's position/size at any time (the same maths the scene uses)
//     draw(c, x, y, h, alpha, k)       draws one ghost (k = 0 newest … 1 oldest); called with 'lighter' blend
export interface PhosphorOpts {
  /** seconds of persistence (default 0.12) */
  span?: number;
  /** ghosts (default 9) */
  n?: number;
  /** px/s below which nothing is drawn; full strength at 3× (default 500) */
  minSpeed?: number;
  /** overall strength (default 0.55) */
  gain?: number;
}

export function phosphorTrail(
  c: CanvasRenderingContext2D,
  t: number,
  at: (t: number) => { x: number; y: number; h: number } | null,
  draw: (c: CanvasRenderingContext2D, x: number, y: number, h: number, alpha: number, k: number) => void,
  o: PhosphorOpts = {},
) {
  const span = o.span ?? 0.12, n = o.n ?? 9, min = o.minSpeed ?? 500, gain = o.gain ?? 0.55;
  const p0 = at(t), p1 = at(t - 0.008);
  if (!p0 || !p1) return;
  const v = Math.hypot(p0.x - p1.x, p0.y - p1.y, (p0.h - p1.h) * 0.5) / 0.008;
  const s = Math.max(0, Math.min(1, (v - min) / (2 * min)));
  if (s <= 0) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = n; i >= 1; i--) {
    const k = i / n;
    const p = at(t - k * span);
    if (!p) continue;
    // P31: bright for the first ~20 %, then a long faint tail
    const a = gain * s * (0.75 * Math.exp(-k * 9) + 0.25 * (1 - k));
    if (a < 0.004) continue;
    draw(c, p.x, p.y, p.h, a, k);
  }
  c.restore();
}

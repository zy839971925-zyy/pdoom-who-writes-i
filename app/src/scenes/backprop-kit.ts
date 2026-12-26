// Shared helpers for chapter E (backprop, neumann, leftturn, cdr, gato).
import { rgba } from '../engine/palette';
import { F, font } from '../engine/type';
import { W, H } from '../engine/gl';
import { norm, type Line, type Word } from '../engine/lyrics';
import { clamp, ease, hash, lerp, prog, smoothstep } from '../engine/util';
import { PERIOD } from '../kit/camera';
import { stepsOf, type Step, STEPS } from '../kit/decode';

/** Find a word in a line by (normalized) content. */
export function wordOf(l: Line, s: string): Word {
  const q = norm(s);
  const w = l.words.find((x) => norm(x.w) === q) ?? l.words.find((x) => norm(x.w).includes(q));
  if (!w) throw new Error(`word not found: ${s} in ${l.text}`);
  return w;
}

/** The decode step for a sung word (by global start time). */
export function stepFor(w: Word): Step | null {
  let best: Step | null = null, bd = 1e9;
  for (const s of STEPS) { const d = Math.abs(s.start - w.start); if (d < bd) { bd = d; best = s; } }
  return bd < 0.05 ? best : null;
}
export { stepsOf };

/** Graph-paper notebook plate (paper world): grid, margin, punch holes. `k` = 0..1 opacity of the ruling. */
export function drawNotebook(c: CanvasRenderingContext2D, k = 1, ox = 0, oy = 0) {
  c.fillStyle = rgba('paper', 1);
  c.fillRect(0, 0, W, H);
  const g = c.createRadialGradient(W / 2, H / 2, 240, W / 2, H / 2, 1250);
  g.addColorStop(0, 'rgba(255,255,255,0.4)');
  g.addColorStop(1, 'rgba(170,184,178,0.22)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  if (k <= 0) return;
  c.save();
  c.globalAlpha = k;
  const step = 32;
  c.lineWidth = 1;
  for (let x = ((ox % step) + step) % step; x < W; x += step) {
    const major = Math.round((x - ox) / step) % 5 === 0;
    c.strokeStyle = major ? 'rgba(31,163,135,0.16)' : 'rgba(31,163,135,0.075)';
    c.beginPath(); c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, H); c.stroke();
  }
  for (let y = ((oy % step) + step) % step; y < H; y += step) {
    const major = Math.round((y - oy) / step) % 5 === 0;
    c.strokeStyle = major ? 'rgba(31,163,135,0.16)' : 'rgba(31,163,135,0.075)';
    c.beginPath(); c.moveTo(0, y + 0.5); c.lineTo(W, y + 0.5); c.stroke();
  }
  // margin rule and punch holes
  c.strokeStyle = 'rgba(255,91,76,0.35)';
  c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(150 + ox, 0); c.lineTo(150 + ox, H); c.stroke();
  for (let i = 0; i < 9; i++) {
    const y = 146 + i * 112 + oy; // first hole below the HUD readout zone
    c.beginPath(); c.arc(70 + ox, y, 11, 0, Math.PI * 2);
    c.fillStyle = 'rgba(40,52,50,0.10)'; c.fill();
    c.strokeStyle = 'rgba(40,52,50,0.18)'; c.lineWidth = 1; c.stroke();
  }
  c.restore();
}

/** Ink plate: teal-black with a soft centre lift. */
export function drawInk(c: CanvasRenderingContext2D, lift = 1, cx = W / 2, cy = H / 2) {
  c.fillStyle = rgba('ink', 1);
  c.fillRect(0, 0, W, H);
  if (lift <= 0) return;
  const g = c.createRadialGradient(cx, cy, 60, cx, cy, 1150);
  g.addColorStop(0, `rgba(19,35,34,${0.85 * lift})`);
  g.addColorStop(1, 'rgba(5,10,10,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}

/**
 * The sampling moment of a word: rivals (struck through, violet) flicker beside the chosen word for
 * a few frames after it lands. Draws a column of small mono rivals at (x, y) going down.
 */
const RIVALS_OFF = true;
export function drawRivals(c: CanvasRenderingContext2D, step: Step | null, t: number, x: number, y: number, o: { paper?: boolean; size?: number; align?: CanvasTextAlign; life?: number } = {}) {
  // v2: the strike-list is retired; the HUD's next-token stack (kit/predict, via post.predict) replaces it
  if (!step || RIVALS_OFF) return;
  const life = o.life ?? 0.55;
  const dt = t - step.start;
  if (dt < -0.06 || dt > life) return;
  const s = o.size ?? 15;
  const a = smoothstep(-0.06, 0.0, dt) * (1 - smoothstep(life * 0.45, life, dt));
  c.save();
  c.font = font(F.mono(400), s);
  c.textAlign = o.align ?? 'left';
  c.textBaseline = 'alphabetic';
  const col = o.paper ? '#6B5BB0' : '#B79CFF';
  step.rivals.slice(0, 3).forEach((r, i) => {
    const fl = dt < 0.12 ? (hash(i, Math.round(t * 60)) > 0.4 ? 1 : 0.35) : 1;
    c.globalAlpha = a * fl * (1 - i * 0.18);
    const txt = `${r.w.replace(/[,.!?]+$/, '')} ${r.p.toFixed(2)}`;
    c.fillStyle = hexA(col, 0.9);
    const yy = y + i * s * 1.45;
    c.fillText(txt, x, yy);
    const w = c.measureText(txt).width;
    const x0 = c.textAlign === 'right' ? x - w : c.textAlign === 'center' ? x - w / 2 : x;
    c.fillRect(x0, yy - s * 0.32, w * clamp(dt / 0.18), 1.2);
  });
  c.globalAlpha = a;
  c.fillStyle = o.paper ? 'rgba(15,107,90,0.95)' : rgba('signal', 0.95);
  c.restore();
}

export function hexA(hex: string, a: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Tiny mono annotation. */
export function mono(c: CanvasRenderingContext2D, txt: string, x: number, y: number, col: string, size = 13, align: CanvasTextAlign = 'left', spacing = 1) {
  c.save();
  c.font = font(F.mono(400), size);
  c.letterSpacing = `${spacing}px`;
  c.textAlign = align;
  c.textBaseline = 'alphabetic';
  c.fillStyle = col;
  c.fillText(txt, x, y);
  c.restore();
}

/**
 * backprop's graphite note (replaced the in-scene zh, 2026-12-22): the update rule, written phrase by phrase on
 * the sung words; δ underlined in red pencil on "backward"; on "repeat" the pencil goes round ↻ again and again.
 * Also drawn by neumann for its first 0.2 s (same notebook page).
 */
export function drawUpdateNote(c: CanvasRenderingContext2D, t: number, fwdS: number, backS: number, repS: number, alpha = 1) {
  const PEN = 'rgba(52,56,60,0.92)';
  const x = 186, y = 410, size = 34, rot = -0.025;
  const segs: [string, number][] = [['ŷ = MLP(x)', fwdS], ['   δ = ∂L/∂ŷ', backS], ['   w ← w − η ∇L', backS + 0.25], ['   ↻', repS]];
  if (t < fwdS - 0.02) return;
  c.save(); c.globalAlpha *= alpha; c.translate(x, y); c.rotate(rot);
  c.font = font(F.serif(400, true), size); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  let cx = 0; const xs: number[] = [], ws: number[] = [];
  for (const [s, t0] of segs) {
    const w = c.measureText(s).width; xs.push(cx); ws.push(w);
    const a = prog(t, t0 - 0.02, t0 + 0.14);
    if (a > 0) {
      c.save(); c.beginPath(); c.rect(cx - 4, -size, (w + 8) * a, size * 1.6); c.clip();
      c.fillStyle = PEN; c.fillText(s, cx, 0); c.restore();
    }
    cx += w;
  }
  const ul = prog(t, backS, backS + 0.22, ease.outCubic);
  if (ul > 0) {
    const a = xs[1]! + size * 0.9, b = xs[1]! + ws[1]! + 4;
    c.strokeStyle = 'rgba(215,57,43,0.85)'; c.lineWidth = 2.2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(a, 9); c.quadraticCurveTo((a + b) / 2, 13, lerp(a, b, ul), 8); c.stroke();
  }
  const tr = t - repS;
  if (tr > 0) {
    const n = Math.min(6, Math.floor(tr / (PERIOD / 2)) + 1);
    const a = xs[3]! + size * 0.6, b = xs[3]! + ws[3]! + 6;
    c.strokeStyle = 'rgba(52,56,60,0.45)'; c.lineWidth = 1.1;
    for (let i = 0; i < n; i++) {
      const k = i === n - 1 ? prog(tr % (PERIOD / 2), 0, 0.12) : 1;
      c.beginPath();
      c.ellipse((a + b) / 2 + i * 1.6, -size * 0.32 + i * 0.8, (b - a) / 2 + 8 + i * 2, size * 0.6 + i, -0.03 + i * 0.012, -Math.PI * 0.9, -Math.PI * 0.9 + Math.PI * 2 * k);
      c.stroke();
    }
  }
  c.restore();
}

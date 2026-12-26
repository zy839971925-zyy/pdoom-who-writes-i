// The protagonist: the I-beam (text cursor) = the token "I" (o200k id 40).
import { rgba } from '../engine/palette';

export interface IBeamOpts {
  color?: string; // palette key or hex
  alpha?: number;
  glow?: number; // shadow blur px (mint glow)
  glowColor?: string;
  /** 0..1 stroke weight relative to height (default 0.085) */
  weight?: number;
  /** serif half-width relative to height (default 0.19) */
  serif?: number;
}

/** Draw a geometric serif I-beam centred at (x, y) with total height h. */
export function drawIBeam(c: CanvasRenderingContext2D, x: number, y: number, h: number, o: IBeamOpts = {}) {
  const sw = h * (o.weight ?? 0.085), sh = h * 0.075, half = h * (o.serif ?? 0.19);
  c.save();
  c.fillStyle = rgba(o.color ?? 'bone', o.alpha ?? 1);
  if (o.glow) { c.shadowColor = rgba(o.glowColor ?? 'signal', 0.9); c.shadowBlur = o.glow; }
  const top = y - h / 2, bot = y + h / 2;
  // stem and serifs as separate fills (one path would cancel where they overlap)
  c.beginPath();
  c.rect(x - sw / 2, top + sh * 0.6, sw, h - sh * 1.2);
  c.fill();
  for (const [yy, dir] of [[top, 1], [bot, -1]] as const) {
    c.beginPath();
    c.moveTo(x - half, yy);
    c.lineTo(x + half, yy);
    c.lineTo(x + half, yy + dir * sh * 0.55);
    c.quadraticCurveTo(x + sw * 0.7, yy + dir * sh * 0.7, x + sw / 2, yy + dir * sh * 1.6);
    c.lineTo(x - sw / 2, yy + dir * sh * 1.6);
    c.quadraticCurveTo(x - sw * 0.7, yy + dir * sh * 0.7, x - half, yy + dir * sh * 0.55);
    c.closePath();
    c.fill();
  }
  c.restore();
}

/** Cursor blink: on/off square wave locked to the beat phase (on for the first 55% of each beat), softened. */
export function blink(beatPhase: number, soft = 0.06) {
  const x = beatPhase % 1;
  const on = x < 0.55 ? 1 : 0;
  const edge = Math.min(Math.abs(x - 0.55), Math.abs(x), Math.abs(1 - x));
  return soft > 0 && edge < soft ? 0.5 + (on - 0.5) * (edge / soft) : on;
}

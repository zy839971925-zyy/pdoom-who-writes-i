// The ChatGPT-style prompt box: first frame and last frame of the video (the loop closes on it).
import { rgba } from '../engine/palette';
import { F, font } from '../engine/type';
import { W, H } from '../engine/gl';
import { drawIBeam } from './ibeam';

export const BOX = { cx: W / 2, cy: H / 2 + 20, w: 820, h: 72 };

export interface BoxState {
  /** typed text after the cursor origin (rendered in the box) */
  text?: string;
  /** 0..1 cursor visibility (blink) */
  cursor?: number;
  /** 0..1 title opacity */
  title?: number;
  /** send button pressed 0..1 */
  press?: number;
  /** extra global alpha */
  alpha?: number;
  /** draw the first typed "I" as the serif I-beam glyph (the protagonist) */
  ibeamFirst?: boolean;
}

/** Where the cursor sits for the given typed text (x of the caret, y centre). */
export function caretX(c: CanvasRenderingContext2D, text: string) {
  c.font = font(F.archivo(100, 400), 30);
  const x0 = BOX.cx - BOX.w / 2 + 74;
  if (!text) return x0;
  const [first, rest] = splitFirstI(text);
  let x = x0 + (first ? 22 : 0);
  if (rest) x += c.measureText(rest).width + 2;
  return x;
}
function splitFirstI(text: string): [boolean, string] {
  return text.startsWith('I') ? [true, text.slice(1)] : [false, text];
}

export function drawChatBox(c: CanvasRenderingContext2D, s: BoxState = {}) {
  const { cx, cy, w, h } = BOX;
  c.save();
  c.globalAlpha *= s.alpha ?? 1;
  // title
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.font = font(F.archivo(100, 600), 34);
  c.fillStyle = rgba('#1A1D1C', 0.92 * (s.title ?? 1));
  c.fillText('ChatGPT', cx, cy - 96);
  // pill with soft shadow
  c.shadowColor = 'rgba(20,40,36,0.16)';
  c.shadowBlur = 38;
  c.shadowOffsetY = 10;
  c.beginPath();
  c.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2);
  c.fillStyle = '#FFFFFF';
  c.fill();
  c.shadowColor = 'rgba(0,0,0,0)';
  c.lineWidth = 1.2;
  c.strokeStyle = 'rgba(20,30,28,0.10)';
  c.stroke();
  // "+"
  const lx = cx - w / 2 + 34;
  c.strokeStyle = 'rgba(25,30,29,0.75)';
  c.lineWidth = 2.2;
  c.beginPath(); c.moveTo(lx - 9, cy); c.lineTo(lx + 9, cy); c.moveTo(lx, cy - 9); c.lineTo(lx, cy + 9); c.stroke();
  // mic
  const mx = cx + w / 2 - 92;
  c.lineWidth = 2;
  c.strokeStyle = 'rgba(25,30,29,0.6)';
  c.beginPath(); c.roundRect(mx - 5, cy - 12, 10, 17, 5); c.stroke();
  c.beginPath(); c.arc(mx, cy - 2, 9, 0.15 * Math.PI, 0.85 * Math.PI); c.moveTo(mx, cy + 7); c.lineTo(mx, cy + 12); c.stroke();
  // send button
  const bx = cx + w / 2 - 40, pr = s.press ?? 0;
  c.beginPath(); c.arc(bx, cy, 22 * (1 - 0.12 * pr), 0, Math.PI * 2);
  c.fillStyle = '#121514'; c.fill();
  c.strokeStyle = '#FFFFFF'; c.lineWidth = 2.6; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(bx, cy + 9); c.lineTo(bx, cy - 9); c.moveTo(bx - 7.5, cy - 2); c.lineTo(bx, cy - 9.5); c.lineTo(bx + 7.5, cy - 2); c.stroke();
  // typed text
  const text = s.text ?? '';
  const x0 = cx - w / 2 + 74;
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  const [first, rest] = splitFirstI(text);
  if (first) drawIBeam(c, x0 + 9, cy, 34, { color: '#121514', weight: 0.1, serif: 0.22 });
  if (rest) {
    c.font = font(F.archivo(100, 400), 30);
    c.fillStyle = 'rgba(40,48,46,0.78)';
    c.fillText(rest, x0 + (first ? 22 : 0), cy + 1);
  }
  // caret (thin, mint-tinted ink)
  const cur = s.cursor ?? 1;
  if (cur > 0.01) {
    const kx = caretX(c, text);
    c.fillStyle = rgba('#0F6B5A', cur);
    c.fillRect(kx, cy - 17, 2.4, 34);
  }
  c.restore();
}

/** Paper backdrop with a very soft radial falloff. */
export function drawPaper(c: CanvasRenderingContext2D) {
  c.fillStyle = rgba('paper', 1);
  c.fillRect(0, 0, W, H);
  const g = c.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 1200);
  g.addColorStop(0, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(180,190,186,0.18)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}

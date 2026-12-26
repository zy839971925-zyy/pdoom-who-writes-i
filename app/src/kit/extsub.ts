// Burned-in external Chinese subtitle: since 2026-12-22 (user decision) the ONLY Chinese translation in the
// film; every in-scene (parasitic) subtitle is gone. Designed as one cinematic element that belongs to the
// film's look rather than a TV caption bar:
//   · type: the end card's face (PdoomSong = Noto Serif SC Light), 40 px, tracking 0.14 em, cool bone on dark
//     plates / graphite ink on paper, colours cross-faded with the plate's paper amount (no pop at a page turn)
//   · a mono index (the line number, like a log line / token index) set small to the left, behind a hairline
//   · legibility without a bar: a soft elliptical scrim (dark on machine plates, paper-white on paper plates) +
//     a soft halo + a hairline stroke; it holds over the brightest frames (clip pile, flashes, NaN white-outs)
//   · one fixed place: centred, baseline 1000 px (1080p logical), clear of every scene's bottom furniture
//   · timing (EXT_WINDOWS, shared with tools/make_subs.py): in on the first sung word (fade 0.03 s before → full
//     0.09 s after, with a 5 px settle), out when the next line begins; short gaps (< 0.75 s) are bridged so the
//     line never blinks off and on; before a real gap it lingers 0.3 s after its last word, then fades 0.16 s.
// ?extsub=0 turns it off (clean master); ?extsub=en adds the English line under the Chinese.
// The same text and windows ship as standalone files in subtitles/ (zh.srt, en.srt, zh-en.srt, zh.ass, zh-en.ass).
import zhJson from '@root/data/zh.json';
import { W, H } from '../engine/gl';
import { F, font } from '../engine/type';
import { clamp, ease, smoothstep } from '../engine/util';
import { SONG } from './zhsub';

type Z = { i: number; start: number; end: number; zh: string; en: string };
const LINES = (zhJson as unknown as Z[]).slice().sort((a, b) => a.start - b.start);
const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('extsub') : null;
export const EXTSUB_ON = Q !== '0';
const WITH_EN = Q === 'en';

/** Gaps shorter than this are bridged (the line holds until the next one starts). */
export const EXT_BRIDGE = 0.75;
/** Linger after the last sung word before a real gap. */
export const EXT_TAIL = 0.3;
const FADE_IN = 0.12, LEAD = 0.03, FADE_OUT = 0.16, HANDOFF = 0.07;

/** [in, out) display window of each line (same rule as tools/make_subs.py). */
export const EXT_WINDOWS: { z: Z; a: number; b: number; bridged: boolean }[] = LINES.map((z, k) => {
  const n = LINES[k + 1];
  if (n && n.start - z.end < EXT_BRIDGE) return { z, a: z.start, b: n.start, bridged: true };
  return { z, a: z.start, b: n ? Math.min(z.end + EXT_TAIL, n.start - 0.1) : z.end + EXT_TAIL, bridged: false };
});

const SIZE = 40, BASE_Y = 1000, TRACK = 0.14;

/** `paper`: 0..1 how much the plate is bone paper (ink type with a paper halo above ~0.5, cross-faded). */
export function drawExtSub(c: CanvasRenderingContext2D, t: number, paper: number | boolean = 0, burn = 0) {
  if (!EXTSUB_ON) return;
  const k = EXT_WINDOWS.findIndex((w) => t >= w.a - LEAD && t < w.b);
  if (k < 0) return;
  const { z, a: t0, b: t1, bridged } = EXT_WINDOWS[k]!;
  const inK = clamp((t - (t0 - LEAD)) / FADE_IN);
  // a hand-off to the next line is quick (it must be gone as the next one lands); before a gap it breathes out
  const outK = bridged ? clamp((t1 - LEAD - t) / HANDOFF) : clamp((t1 - t) / FADE_OUT);
  const fade = ease.outCubic(inK) * outK;
  if (fade <= 0.002) return;
  const p = smoothstep(0.35, 0.65, typeof paper === 'number' ? paper : paper ? 1 : 0);
  const mix = (d: number[], l: number[], al: number) => `rgba(${[0, 1, 2].map((j) => Math.round(d[j]! + (l[j]! - d[j]!) * p)).join(',')},${al.toFixed(3)})`;
  const y = BASE_Y - (WITH_EN ? 30 : 0) + 5 * (1 - ease.outCubic(inK));

  c.save();
  c.globalAlpha = fade;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.font = SONG(300, SIZE);
  (c as any).letterSpacing = `${(SIZE * TRACK).toFixed(1)}px`;
  const tw = c.measureText(z.zh).width - SIZE * TRACK;
  const cx = W / 2 + SIZE * TRACK * 0.5;

  // soft elliptical scrim behind the line (no hard bar), machine plates only: paper already reads, and a pale
  // patch on paper (or on a coloured inverted plate) looks like a sticker
  if (p < 0.99) {
    const rx = tw / 2 + 150, ry = 64 + (WITH_EN ? 18 : 0), sy = y - SIZE * 0.36 + (WITH_EN ? 18 : 0);
    const k = 1 - p, bk = clamp(burn);
    c.save();
    c.translate(W / 2, sy); c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
    // over a burnt-white plate (subBurn) the scrim deepens to a near-opaque smoked lens so the line never washes out
    g.addColorStop(0, `rgba(2,4,8,${((0.36 + 0.6 * bk) * k).toFixed(3)})`);
    g.addColorStop(0.55, `rgba(2,4,8,${((0.2 + 0.66 * bk) * k).toFixed(3)})`);
    g.addColorStop(1, 'rgba(2,4,8,0)');
    c.fillStyle = g; c.fillRect(-rx, -rx, rx * 2, rx * 2);
    c.restore();
  }
  // halo + hairline stroke, then the fill
  c.shadowColor = mix([0, 2, 6], [250, 248, 242], 0.9 - 0.72 * p); c.shadowBlur = 12 - 4 * p;
  c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = mix([4, 6, 10], [250, 248, 242], 0.55 - 0.55 * p);
  c.strokeText(z.zh, cx, y);
  c.shadowBlur = 0;
  c.fillStyle = mix([233, 238, 242], [24, 27, 33], 0.96);
  c.fillText(z.zh, cx, y);

  // the mono index, left of the line behind a hairline (like a log line number)
  {
    const x0 = W / 2 - tw / 2 - 22;
    (c as any).letterSpacing = '1px';
    c.font = font(F.mono(400), 11);
    c.textAlign = 'right';
    c.fillStyle = mix([150, 160, 168], [70, 74, 80], 0.62);
    c.fillText(String(z.i).padStart(3, '0'), x0 - 10, y - SIZE * 0.3);
    c.fillStyle = mix([150, 160, 168], [70, 74, 80], 0.35);
    c.fillRect(x0 - 4, y - SIZE * 0.72, 1, SIZE * 0.78);
  }
  if (WITH_EN) {
    c.font = font(F.serif(400, true), 24);
    (c as any).letterSpacing = '0.5px';
    c.textAlign = 'center';
    c.shadowColor = mix([0, 2, 6], [250, 248, 242], 0.9); c.shadowBlur = 10;
    c.fillStyle = mix([233, 238, 242], [24, 27, 33], 0.8);
    c.fillText(z.en, W / 2, y + 40);
  }
  c.restore();
  void H;
}

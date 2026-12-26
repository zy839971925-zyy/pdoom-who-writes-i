import { hexToLinear } from './util';

// Palette: teal-black ink, bone paper, phosphor-mint signal (the I-beam). Accents are rare and
// semantic: violet = attention/alternatives, amber = heat/fire, red = error/loss, blue = orthogonality.
export const HEX = {
  ink: '#050A0A', // background: teal-black
  ink2: '#0C1616', // raised black (panels)
  ink3: '#132322', // panel highlight / grid
  graphite: '#3E504D', // dim lines, secondary text
  ash: '#8DA29D', // mid grey-teal
  bone: '#EEEBE3', // paper white, primary text
  paper: '#F2F0EA', // light plates (the chat box world)
  signal: '#6FF3C9', // phosphor mint: the I-beam, sampled tokens, P(doom)
  ember: '#C8FFEA', // hot core of mint highlights
  blood: '#0F6B5A', // deep teal (shadow of signal)
  teal: '#1FA387', // mid teal
  acid: '#D8FF3C', // only for the temperature/shrooms moment
  violet: '#B79CFF', // attention / alternatives / RLHF
  amber: '#FFB547', // fire, fuse, compute heat
  red: '#FF5B4C', // loss spikes, OBSOLETE, warnings
  blue: '#5E8CFF', // orthogonality blues
} as const;

export type PaletteKey = keyof typeof HEX;

/** Linear RGB triplets for GL uniforms. */
export const LIN: Record<PaletteKey, [number, number, number]> = Object.fromEntries(
  Object.entries(HEX).map(([k, v]) => [k, hexToLinear(v)]),
) as Record<PaletteKey, [number, number, number]>;

/** CSS rgba() for Canvas2D. */
export function rgba(key: PaletteKey | string, a = 1): string {
  const hex = (HEX as Record<string, string>)[key] ?? key;
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

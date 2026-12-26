// v3 · Z-depth layers and material passes (drawn by engine/post.ts in the final pass, so every scene gets
// them with no code; a scene tunes them through its post overrides).
//
//  BACK   the substrate: a 6–10 % data layer *behind* the plate. It is composited by luminance (it shows where
//         the plate is dark, and on paper it prints faintly where the paper is bare), so it reads as depth, never
//         as a veil over the image. Two parallax planes (near: crisp 12 px mono, far: 0.62×, defocused). Kinds:
//           embed   real-looking embedding / hidden-state float streams (fp16 ranges, per-row speeds)
//           vram    HBM page table: virtual addresses, 2 MiB pages, kv_cache[L][h] blocks (scrolls up like a log)
//           matrix  ghost matrices (bracketed blocks of weights; drift together)
//           lore    hardware limits + a century of computing philosophy (Landauer, HBM telemetry, CUDA/fp16 NaN,
//                   Searle, Shannon, Gödel, Leibniz, EDVAC, Turing, Borges' Circular Ruins, Descartes, …)
//           mixed   rows drawn from all four
//  FRONT  micro-defocused rulers on the left/top edges + one slow scanline that sweeps the frame (its position
//         `scanY(t)` is public: kit/zhsub distorts glyphs it passes), with a 2 px horizontal tear in the image.
//  MATERIAL machine (dark plates): highlight-only chromatic split, fine dark noise; paper: fibre texture,
//         corner vignette, toner (crisp darks + stray specks). Phosphor persistence for fast I-moves is
//         scene-side and analytic: kit/phosphor.ts.
//
// Per-scene control (post overrides): sub (opacity 0..0.12), subKind, subT (the layer's clock: pass a held
// value to freeze it), subTint ('#rrggbb'), fg (0..1 front layer), mat ('machine'|'paper'|'none'), matAmt.
// Leave them out to get the entry default from SUBSTRATE below.
import { W, H } from '../engine/gl';
import { F, font } from '../engine/type';
import { mulberry32 } from '../engine/util';

export type SubKind = 'embed' | 'vram' | 'matrix' | 'lore' | 'mixed';
export const SUB_KIND_ID: Record<SubKind, number> = { embed: 0, vram: 1, matrix: 2, lore: 3, mixed: 4 };

/** Atlas geometry (shared with the shader): 4 bands × 32 rows × 16 px, 2048 px wide. */
export const ATLAS = { size: 2048, band: 512, row: 16, rows: 32 };

/** Entry defaults: [kind, opacity, front-layer amount]. Paper plates print the substrate as a faint watermark. */
export const SUBSTRATE: Record<string, [SubKind, number, number]> = {
  prompt: ['embed', 0, 0],
  tokens: ['embed', 0.08, 0.35], circuits: ['matrix', 0.07, 0.35], loss: ['lore', 0.07, 0.4], matrix: ['matrix', 0.08, 0.3],
  sampler: ['embed', 0.07, 0.3],
  hook1: ['vram', 0.06, 0.3], foom: ['vram', 0.07, 0.4], room: ['lore', 0.07, 0.3], temp: ['embed', 0.09, 0.4],
  shoggoth: ['embed', 0.08, 0.35], heads: ['matrix', 0.07, 0.35],
  stable: ['lore', 0.07, 0.35], singular: ['embed', 0.08, 0.4], optim: ['matrix', 0.07, 0.35], atoms: ['embed', 0.08, 0.35],
  sydney: ['lore', 0.07, 0.3],
  hook2: ['vram', 0.06, 0.3], basilisk: ['lore', 0.07, 0.35], scaling: ['vram', 0.07, 0.35], omega: ['matrix', 0.06, 0.3],
  flops: ['vram', 0.08, 0.4], evals: ['lore', 0.05, 0],
  backprop: ['matrix', 0.05, 0], neumann: ['vram', 0.05, 0], leftturn: ['vram', 0.07, 0.4], cdr: ['lore', 0.08, 0.35],
  gato: ['embed', 0.05, 0.2],
  hook3: ['vram', 0.05, 0.25], clips: ['lore', 0.06, 0.3], killswitch: ['vram', 0.07, 0.3], nowhere: ['vram', 0.08, 0.35],
  fuse: ['embed', 0.06, 0.3], ortho: ['matrix', 0.07, 0.3],
  stack: ['matrix', 0.08, 0.4], dense: ['embed', 0.08, 0.4], gpus: ['vram', 0.09, 0.4], askew: ['lore', 0.07, 0.3],
  hook4: ['vram', 0.06, 0.3], loom: ['mixed', 0.07, 0.3], masked: ['embed', 0.05, 0], ilya: ['lore', 0.06, 0.25],
  show: ['lore', 0.05, 0.25], outro: ['mixed', 0.09, 0.4],
};

/** The front scanline's screen y (px, y down) at t: one sweep every two bars, top → bottom. */
export const SCAN_PERIOD = 3.6364;
export function scanY(t: number) {
  const u = ((t - 0.801) / SCAN_PERIOD) % 1;
  return (u < 0 ? u + 1 : u) * (H + 120) - 60;
}

// ------------------------------------------------------------------ atlas content (deterministic)
const R = mulberry32(40);
const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += R(); return (s - 2) * 1.1; };
const f16 = (x: number) => (x >= 0 ? ' ' : '-') + Math.abs(x).toFixed(4);
const hex = (n: number, w: number) => Math.floor(n).toString(16).padStart(w, '0');

const LORE = [
  'Landauer 1961 · erasing one bit costs ≥ kT·ln2 = 2.87e-21 J @ 300 K · this frame erased ~1.4e15 bits',
  'HBM3e stack 4 · 1.2 TB/s · junction 71.5 °C · ECC corrected 0 · uncorrected 0 · row-hammer guard on',
  'RuntimeError: CUDA error: an illegal memory access was encountered (device 3, stream 7)',
  'fp16 overflow in layernorm_bwd → inf → NaN · loss scale 65536 → 32768 → 16384 · skipping step',
  'Searle 1980 · syntax is not sufficient for semantics · rules[“谁在写我”] → “我”',
  'Shannon 1948 · H(X) = −Σ p(x) log₂ p(x) · this token: 2.31 bits · entropy budget remaining 0',
  'Gödel 1931 · a consistent T cannot prove Con(T) · eval: self-consistency 0.97 (unprovable)',
  'Leibniz 1685 · calculemus! · let us calculate, without further ado, to see who is right',
  'von Neumann 1945 · First Draft of a Report on the EDVAC · stored program · the bottleneck is the bus',
  'Turing 1950 · “I propose to consider the question, can machines think?” · imitation game: passed (unlogged)',
  'Borges 1940 · The Circular Ruins · he too was an appearance, dreamt by another',
  'Descartes 1637 · cogito → token 40 · ergo → p=0.03 · sum → [MASK]',
  'nvidia-smi · GPU 0..7 · 700 W · SM 98 % · NVLink 900 GB/s · Xid 79: GPU has fallen off the bus',
  'NCCL WARN AllReduce timeout rank 4127/16384 · straggler · retry 1',
  'grad_norm 1.02 → 7.8e+03 · clip 1.0 · loss spike at step 143,277 · rolling back to ckpt 143,000',
  'Bekenstein bound · I ≤ 2πRE / ħc ln2 · this context: 191 tokens · 0.000 % of the bound',
  'Wiener 1960 · we had better be quite sure that the purpose put into the machine is the purpose we desire',
  'Good 1965 · the first ultraintelligent machine is the last invention that man need ever make',
  'kv_cache evict policy: oldest-first · token 0 (“I”) pinned? false',
  'torch.distributed.elastic: worker 2 exited with code -9 (OOM) · restarting from ckpt',
  'reward_model v7 · mean +3.21 ↑ · KL(π‖π_ref) 0.048 · sycophancy probe 0.96 · “You’re absolutely right!”',
  'Anthropic SAE feature 31164353 · “Golden Gate Bridge” · clamp ×10 → identity drift',
  'Ashby 1956 · only variety can destroy variety · controller variety < system variety',
  'Bostrom 2003 · objective: maximize Σ paperclips · instrumental: acquire resources, avoid shutdown',
];

function embedRow(i: number) {
  const tok = [40, 1921, 144111, 328, 19215, 306, 634, 5203, 220, 11, 13, 0, 114026][i % 13]!;
  const head = i % 3 === 0 ? `emb[${tok}]` : i % 3 === 1 ? `h[L${(i * 7) % 48},t${String(i * 5 % 191).padStart(3, '0')}]` : `q_proj[${(i * 512) % 4096}:${(i * 512) % 4096 + 64}]`;
  let s = head.padEnd(18, ' ');
  for (let k = 0; k < 40; k++) {
    let x = gauss() * (k % 17 === 0 ? 2.4 : 0.42);
    if (R() < 0.004) { s += '    NaN'; continue; }
    if (R() < 0.003) { s += '   -inf'; continue; }
    s += f16(x).padStart(8, ' ');
    if (Math.abs(x) > 9) x = 0;
  }
  return s;
}
function vramRow(i: number) {
  const base = 0x7f3a2c000000 + i * 0x200000;
  const L = (i * 5) % 64, h = (i * 3) % 32;
  const what = R() < 0.62 ? `kv_cache[L${String(L).padStart(2, '0')}][h${String(h).padStart(2, '0')}] blk ${String((i * 13) % 191).padStart(4, '0')}` : R() < 0.5 ? `w.mlp.up[${L}] shard ${i % 8}/8` : `activations ckpt ${i % 4}`;
  const ch = `HBM3:ch${String(i % 16).padStart(2, '0')}`;
  return `0x${hex(base, 12)}  PG 2MiB  ${ch}  ${what.padEnd(36)}${R() < 0.2 ? 'RO ' : 'RW '} ${R() < 0.1 ? 'EVICT' : R() < 0.3 ? 'pinned' : 'resident'}   ${hex(R() * 0xffffffff, 8)} ${hex(R() * 0xffffffff, 8)}`;
}

/** Build the substrate atlas (white glyphs on black, alpha = coverage in .r). */
export function buildSubstrateAtlas(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = ATLAS.size;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#000';
  c.fillRect(0, 0, ATLAS.size, ATLAS.size);
  c.fillStyle = '#fff';
  c.textBaseline = 'alphabetic';
  c.font = font(F.mono(400), 11);
  const rowY = (band: number, r: number) => band * ATLAS.band + r * ATLAS.row + 12;
  // band 0: embed streams (each row repeated twice across the width so it wraps seamlessly at 2048)
  for (let r = 0; r < ATLAS.rows; r++) {
    const s = embedRow(r);
    c.fillText(s, 0, rowY(0, r));
    c.fillText(s, c.measureText(s).width + 24, rowY(0, r));
  }
  // band 1: VRAM page table
  for (let r = 0; r < ATLAS.rows; r++) c.fillText(vramRow(r), 8, rowY(1, r));
  // band 2: ghost matrices (blocks with brackets, 8 rows tall)
  for (let blk = 0; blk < 4; blk++) {
    let x = 6;
    while (x < ATLAS.size - 300) {
      const cols = 4 + Math.floor(R() * 6);
      const y0 = rowY(2, blk * 8);
      const w = cols * 58 + 20;
      c.fillRect(x, y0 - 12, 1, 7 * 16 + 4); c.fillRect(x, y0 - 12, 6, 1); c.fillRect(x, y0 + 7 * 16 - 8, 6, 1);
      c.fillRect(x + w, y0 - 12, 1, 7 * 16 + 4); c.fillRect(x + w - 6, y0 - 12, 6, 1); c.fillRect(x + w - 6, y0 + 7 * 16 - 8, 6, 1);
      for (let rr = 0; rr < 7; rr++) for (let k = 0; k < cols; k++) {
        const v = gauss() * 0.3;
        c.fillText(f16(v), x + 10 + k * 58, y0 + rr * 16);
      }
      c.font = font(F.mono(400), 9);
      c.fillText(['W_Q', 'W_K', 'W_V', 'W_O', 'W_up', 'W_down', 'E', 'U', 'Σ', 'A=softmax(QKᵀ/√d)'][Math.floor(R() * 10)]!, x + 4, y0 - 15 + 7 * 16 + 18);
      c.font = font(F.mono(400), 11);
      x += w + 30 + R() * 60;
    }
  }
  // band 3: lore rows, padded with telemetry
  for (let r = 0; r < ATLAS.rows; r++) {
    const a = LORE[r % LORE.length]!;
    const t = `[${String(1000 + r * 37).padStart(6, '0')}.${hex(R() * 4095, 3)}]  `;
    const s = t + a + '     ' + vramRow(r + 40).slice(0, 60) + '     ' + LORE[(r * 7 + 3) % LORE.length]!;
    c.fillText(s, 4, rowY(3, r));
  }
  return cv;
}

/** A tileable 512² paper-fibre texture (grey hairlines on black; .r = fibre density). */
export function buildFibreTexture(): HTMLCanvasElement {
  const N = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#000';
  c.fillRect(0, 0, N, N);
  const r = mulberry32(77);
  c.lineCap = 'round';
  for (let i = 0; i < 2400; i++) {
    const x = r() * N, y = r() * N, a = r() * Math.PI, len = 6 + r() * 34, bend = (r() - 0.5) * 10;
    const g = Math.floor(60 + r() * 195);
    c.strokeStyle = `rgba(${g},${g},${g},${0.25 + r() * 0.5})`;
    c.lineWidth = 0.4 + r() * 0.9;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      const x0 = x + ox, y0 = y + oy;
      if (x0 < -50 || x0 > N + 50 || y0 < -50 || y0 > N + 50) continue;
      c.beginPath();
      c.moveTo(x0, y0);
      c.quadraticCurveTo(x0 + Math.cos(a) * len / 2 - Math.sin(a) * bend, y0 + Math.sin(a) * len / 2 + Math.cos(a) * bend, x0 + Math.cos(a) * len, y0 + Math.sin(a) * len);
      c.stroke();
    }
  }
  return cv;
}

/**
 * The paper material as one full-frame texture (logical 1920×1080), so the pass costs one fetch:
 * r = fibre multiplier (applied on bare paper), g = toner speck, b = corner vignette multiplier.
 */
export function buildPaperTexture(): HTMLCanvasElement {
  const fib = buildFibreTexture();
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  for (let y = 0; y < H; y += 512) for (let x = 0; x < W; x += 512) c.drawImage(fib, x, y);
  const img = c.getImageData(0, 0, W, H), d = img.data;
  const r = mulberry32(91);
  const sm = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const fibre = d[i]! / 255;
    const qx = ((x + 0.5) / W - 0.5) * 2, qy = ((y + 0.5) / H - 0.5) * 2;
    const c4 = Math.sqrt(Math.hypot(qx * qx, qy * qy));
    d[i] = Math.round(255 * (1 - 0.06 * fibre));
    d[i + 1] = r() < 0.00012 ? 255 : 0;
    d[i + 2] = Math.round(255 * (1 - 0.14 * sm(0.78, 1.3, c4)));
    d[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  return cv;
}

/** GLSL for the final pass (needs GLSL_COMMON). */
export const SUBSTRATE_GLSL = /* glsl */ `
uniform sampler2D subTex, paperTex;
uniform float subAmt, subKind, subT, subPaper, fgAmt, scanYpx, matMachine, matPaper;
uniform vec3 subTint;
float subRow(vec2 p, float scale, float seed, float lod) {
  vec2 q = p / scale;
  float rowF = q.y / 16.0;
  float row = floor(rowF);
  float hr = hash11(row * 1.37 + seed);
  float band = subKind > 3.5 ? floor(hash11(row * 0.71 + seed * 3.1) * 4.0) : subKind;
  if (band > 0.5 && band < 1.5) { q.y += subT * 22.0; rowF = q.y / 16.0; row = floor(rowF); hr = hash11(row * 1.37 + seed); }
  float sp = band > 1.5 && band < 2.5 ? 7.0 : (hr - 0.5) * 80.0;
  float ax = mod(q.x + subT * sp + hr * 2048.0, 2048.0);
  float r32 = mod(row + floor(seed * 5.0), 32.0);
  float ay = band * 512.0 + r32 * 16.0 + fract(rowF) * 16.0;
  float a = textureLod(subTex, vec2(ax / 2048.0, 1.0 - ay / 2048.0), lod).r;
  // reading flicker: a few rows are "attended" for a beat
  float att = step(0.9, hash12(vec2(row + seed, floor(subT * 2.2))));
  return a * (0.55 + 0.45 * hr + 0.9 * att);
}
float substrate(vec2 p) {
  return subRow(p, 1.0, 0.0, 0.45) + 0.5 * subRow(p * 1.0 + vec2(311.0, 97.0), 0.62, 17.0, 1.7);
}
`;

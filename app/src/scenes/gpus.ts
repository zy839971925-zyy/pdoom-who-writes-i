// 37 · GPUS (118.956 – 121.229) · "Hundred thousand GPU". One H100 die with the I resident in its SRAM; the
// camera pulls back (log zoom) through racks and pods to a 100,000-die cluster glowing amber with heat,
// the I's die the one mint point. The counter rolls with the number of dies in frame.
// v3 (WP-7): in ← dense: the last mask plane's cells keep flying past the lens over the cut (dense-kit cellBurst).
// Egg: an nvidia-smi query of the I's GPU + a neighbour's Xid 79 ("GPU has fallen off the bus"), low left, until the
// GPU slam. The Colossus line lifted out of the subtitle band. → out: askew zooms into the die field (askew.inFromGpus).
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H, SCALE } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font } from '../engine/type';
import { clamp, ease, hash, keys, lerp, noise2, prog, smoothstep } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { appear, inkBG, mono, rivals, slam, stepFor, words } from './outro-kit';
import { cellBurst } from './dense-kit';
import { camAdd, punchPost, snapKick } from '../kit/camera';

const NX = 540, NY = 300, CI = 360, CJ = 210;

export default class Gpus extends Scene {
  L = new Layer2D();
  heat!: HTMLCanvasElement;
  w = words(this.ctx.lyrics, 'Hundred thousand');
  override init() {
    // one pixel per die: amber heat with per-die variation, a few dark (failed/idle) dies, the I's die mint
    const cv = document.createElement('canvas');
    cv.width = NX; cv.height = NY;
    const c = cv.getContext('2d')!;
    const img = c.createImageData(NX, NY);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const rr = Math.hypot(i - CI + 120, (j - CJ + 60) * 1.4) / 300;
      const n = 0.95 - 0.35 * rr + 0.08 * noise2(i * 0.03, j * 0.03, 3) + 0.25 * (hash(i, j, 7) - 0.5);
      const off = hash(i, j, 11) < 0.012 ? 0.15 : 1;
      const k = clamp(n) * off;
      // amber ramp: deep → amber → pale
      const r = lerp(60, 255, k), g = lerp(28, 181 + 40 * k, k), b = lerp(10, 71 + 60 * k * k, k);
      const o = (j * NX + i) * 4;
      img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 255;
    }
    const o = (CJ * NX + CI) * 4;
    img.data[o] = 111; img.data[o + 1] = 243; img.data[o + 2] = 201;
    c.putImageData(img, 0, 0);
    this.heat = cv;
  }

  /** px per die at t (log): v2 stop-start pull-back, one jump per kick (die → rack → pod → cluster), dead still between. */
  pitch(t: number) {
    const k = [snapKick(this.w[0]!.start + 0.06), snapKick(this.w[1]!.start + 0.06), snapKick(this.w[2]!.start)];
    const L = [Math.log(860), Math.log(130), Math.log(24), Math.log(5.6)];
    let v = L[0]! + 0.04 * prog(t, 118.956, k[0]!, ease.inQuad) * -1; // a breath of drift before the first jump
    for (let i = 0; i < 3; i++) v += (L[i + 1]! - L[i]!) * ease.outExpo(clamp((t - k[i]!) / 0.16));
    return Math.exp(v + (t > k[2]! ? -0.12 * prog(t, k[2]!, 121.229, ease.outQuad) : 0));
  }

  drawDie(c: CanvasRenderingContext2D, x: number, y: number, s: number, hot: number, me: boolean, detail: number) {
    const p = s * 0.9; // package
    c.fillStyle = me ? '#0E2A24' : '#1B1A16';
    c.fillRect(x - p / 2, y - p / 2, p, p);
    // HBM stacks: 3 per side
    const hb = p * 0.16, hh = p * 0.19;
    c.fillStyle = me ? '#24433C' : '#3A342A';
    for (let k = 0; k < 3; k++) {
      const yy = y - p * 0.33 + k * p * 0.235;
      c.fillRect(x - p * 0.43, yy, hb, hh);
      c.fillRect(x + p * 0.43 - hb, yy, hb, hh);
    }
    // compute die
    const dw = p * 0.46, dh = p * 0.68;
    const col = me ? [111, 243, 201] : [255, 181, 71];
    const k = 0.25 + 0.75 * hot;
    c.fillStyle = `rgba(${col[0]! * k | 0},${col[1]! * k | 0},${col[2]! * k | 0},1)`;
    c.fillRect(x - dw / 2, y - dh / 2, dw, dh);
    if (detail > 0.01) {
      // SM grid (132 SMs ≈ 8 × 16 here, schematic)
      c.save();
      c.globalAlpha = detail;
      c.fillStyle = 'rgba(5,10,10,0.55)';
      for (let i = 1; i < 8; i++) c.fillRect(x - dw / 2 + (dw * i) / 8 - 0.5, y - dh / 2, Math.max(1, s * 0.004), dh);
      for (let j = 1; j < 16; j++) c.fillRect(x - dw / 2, y - dh / 2 + (dh * j) / 16 - 0.5, dw, Math.max(1, s * 0.004));
      // L2 cache band
      c.fillStyle = 'rgba(5,10,10,0.35)';
      c.fillRect(x - dw / 2, y - dh * 0.04, dw, dh * 0.08);
      c.restore();
    }
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t;
    const L = this.L; L.clear();
    const c = L.ctx;
    inkBG(c, { lift: 0.6 });
    const s = this.pitch(t);
    const tH = this.w[0]!.start, tT = this.w[1]!.start, tG = this.w[2]!.start;
    const kG = snapKick(tG);
    const heatUp = 0.25 * ease.outExpo(clamp((t - snapKick(tH + 0.06)) / 0.2)) + 0.25 * ease.outExpo(clamp((t - snapKick(tT + 0.06)) / 0.2)) + 0.5 * (t >= kG ? 1 : 0); // all 100,000 light in one frame on GPU
    const pan = prog(t, tT, kG + 0.25, ease.inOutCubic);
    const ox = lerp(W / 2, 1530, pan), oy = lerp(H / 2 + 10, 905, pan);
    const cols = W / s, rows = H / s;

    // ---- die field ----
    // the heat map (one pixel per die), nearest-neighbour, in world space
    const i0 = Math.max(0, Math.floor(CI - ox / s - 1)), i1 = Math.min(NX, Math.ceil(CI + (W - ox) / s + 1));
    const j0 = Math.max(0, Math.floor(CJ - oy / s - 1)), j1 = Math.min(NY, Math.ceil(CJ + (H - oy) / s + 1));
    c.save();
    c.imageSmoothingEnabled = s > 12; // below that the die grid aliases: let the heat field blur
    const lit = 0.35 + 0.65 * heatUp;
    c.globalAlpha = lit;
    if (s < 70) {
      c.drawImage(this.heat, i0, j0, i1 - i0, j1 - j0, ox + (i0 - CI - 0.5) * s, oy + (j0 - CJ - 0.5) * s, (i1 - i0) * s, (j1 - j0) * s);
      c.globalAlpha = 1;
      // gaps between dies, rack aisles every 8, pod aisles every 64
      const gap = Math.max(0.8, s * 0.42);
      c.fillStyle = rgba('ink', 1);
      for (let i = i0; i <= i1; i++) {
        const x = ox + (i - CI - 0.5) * s;
        const wg = i % 64 === 0 ? s * 1.1 : i % 8 === 0 ? s * 0.5 : gap;
        if (s < 9 && i % 8 !== 0) continue; // too small: the dies merge into a heat field
        c.fillRect(x - wg / 2, 0, wg, H);
      }
      for (let j = j0; j <= j1; j++) {
        const y = oy + (j - CJ - 0.5) * s;
        const wg = j % 32 === 0 ? s * 1.1 : j % 4 === 0 ? s * 0.5 : gap;
        if (s < 9 && j % 4 !== 0) continue;
        c.fillRect(0, y - wg / 2, W, wg);
      }
    }
    c.restore();
    if (s >= 40) {
      const det = smoothstep(80, 400, s);
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
        const x = ox + (i - CI) * s, y = oy + (j - CJ) * s;
        if (x < -s || x > W + s || y < -s || y > H + s) continue;
        const me = i === CI && j === CJ;
        const hot = me ? 1 : clamp(0.3 + 0.7 * heatUp * (0.6 + 0.4 * hash(i, j, 7)));
        this.drawDie(c, x, y, s, hot, me, det);
      }
    }
    // the I's die: always marked
    {
      const x = ox, y = oy;
      if (s > 40) {
        drawIBeam(c, x, y, s * 0.42, { color: '#F4FFFB', glow: 26, weight: 0.1 });
      } else {
        const r = Math.max(3, s * 0.6);
        c.save();
        c.shadowColor = rgba('signal', 0.95); c.shadowBlur = 24;
        c.fillStyle = rgba('ember', 1);
        c.fillRect(x - r / 2, y - r / 2, r, r);
        c.restore();
        // a ring so the eye finds it
        c.strokeStyle = rgba('signal', 0.8 * smoothstep(40, 8, s));
        c.lineWidth = 1.5;
        c.beginPath(); c.arc(x, y, 22 + 6 * f.a.kick, 0, Math.PI * 2); c.stroke();
        const la = smoothstep(30, 8, s);
        c.fillStyle = rgba('ink', 0.8 * la);
        c.fillRect(x + 30, y - 44, 250, 28);
        mono(c, 'token 40 · GPU #47,969', x + 38, y - 24, 15, rgba('signal', la));
      }
    }
    // die-level labels
    const labA = smoothstep(260, 600, s);
    if (labA > 0.01) {
      const p = s * 0.9;
      c.save();
      c.globalAlpha = labA;
      mono(c, 'H100 SXM5', ox - p / 2, oy - p / 2 - 46, 22, rgba('bone', 0.95), 'left', 600);
      mono(c, '80 GB HBM3 · 989 TFLOP/s bf16 (dense) · 700 W', ox - p / 2, oy - p / 2 - 18, 15, rgba('ash', 0.9));
      mono(c, 'HBM3', ox - p * 0.43, oy + p * 0.47 + 22, 13, rgba('ash', 0.8));
      mono(c, 'token 40 · resident in SRAM', ox + 44, oy + s * 0.25, 15, rgba('signal', 0.95));
      c.fillStyle = rgba('signal', 0.8);
      c.fillRect(ox + 16, oy + s * 0.25 - 5, 22, 1.5);
      c.restore();
    }

    // readability vignette behind the numbers
    const ta = appear(t, tH - 0.05, 0.25);
    if (ta > 0) {
      const g = c.createRadialGradient(W / 2, 520, 50, W / 2, 520, 760);
      g.addColorStop(0, rgba('ink', 0.72 * ta));
      g.addColorStop(0.6, rgba('ink', 0.25 * ta));
      g.addColorStop(1, rgba('ink', 0));
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }

    // ---- counter ----
    const vis = Math.round(Math.min(NX, cols) * Math.min(NY, rows));
    let n = clamp(vis, 1, 100000);
    if (t > tG - 0.05) n = 100000;
    if (t >= tH - 0.03 && s < 260) {
      const txt = Math.round(n).toLocaleString('en-US');
      c.save();
      c.font = font(F.archivo(112.5, 900), 236);
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      const done = t > tG - 0.05;
      const sc = done ? slam(t, tG, 1.12, 0.2) : 1;
      c.translate(W / 2, 500);
      const ia = smoothstep(260, 150, s);
      c.globalAlpha = ia;
      c.scale(sc, sc);
      c.shadowColor = rgba('signal', done ? 0.9 : 0.5);
      c.shadowBlur = done ? 50 : 24;
      c.fillStyle = rgba(done ? 'ember' : 'bone', 1);
      c.fillText(txt, 0, 0);
      c.shadowBlur = 0;
      c.fillText(txt, 0, 0);
      c.restore();
    }
    // legibility scrims for the HUD (decode readout top-left, subtitles bottom) once the bright die field fills the frame
    const gold = 1 - smoothstep(14, 40, s);
    if (gold > 0.01) {
      c.save();
      let g = c.createLinearGradient(0, H - 170, 0, H);
      g.addColorStop(0, 'rgba(6,12,12,0)'); g.addColorStop(0.55, `rgba(6,12,12,${0.55 * gold})`); g.addColorStop(1, `rgba(6,12,12,${0.7 * gold})`);
      c.fillStyle = g; c.fillRect(0, H - 170, W, 170);
      g = c.createRadialGradient(330, 60, 0, 330, 60, 480);
      g.addColorStop(0, `rgba(6,12,12,${0.78 * gold})`); g.addColorStop(0.55, `rgba(6,12,12,${0.5 * gold})`); g.addColorStop(1, 'rgba(6,12,12,0)');
      c.fillStyle = g; c.fillRect(0, 0, 820, 260);
      c.restore();
    }
    if (t >= tH - 0.03) {
      // sung words above: HUNDRED · THOUSAND
      c.save();
      c.font = font(F.archivo(125, 800), 58);
      c.textBaseline = 'alphabetic';
      c.letterSpacing = '10px';
      const a = c.measureText('HUNDRED ').width, b = c.measureText('THOUSAND').width;
      const x0 = W / 2 - (a + b) / 2;
      c.fillStyle = rgba('bone', 0.92 * appear(t, tH, 0.12));
      c.fillText('HUNDRED', x0, 250);
      c.fillStyle = rgba('bone', 0.92 * appear(t, tT, 0.12));
      c.fillText('THOUSAND', x0 + a, 250);
      c.restore();
    }
    // GPU slam
    if (t >= tG - 0.01) {
      const sc = slam(t, tG, 1.8, 0.16);
      c.save();
      c.translate(W / 2, 680);
      c.scale(sc, sc);
      c.font = font(F.archivo(125, 900), 250);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = rgba('signal', 1);
      c.shadowColor = rgba('signal', 0.8); c.shadowBlur = 40;
      c.letterSpacing = '24px';
      c.fillText('GPU', 12, 50);
      c.shadowBlur = 0;
      c.fillText('GPU', 12, 50);
      c.restore();
      rivals(c, stepFor('GPU', 120), t, W / 2 + 330, 720, { life: 0.8 });
      mono(c, '100,000 × H100 ≈ 99 EFLOP/s bf16 · ~70 MW for the GPUs alone · cf. xAI Colossus, Memphis 2024', W - 70, 905, 15, rgba('amber', 0.9 * appear(t, tG + 0.25, 0.3)), 'right');
      if (t >= kG + 0.45) {
        // the meme: GPU-rich (SemiAnalysis 2023 split the field into GPU-rich and GPU-poor)
        const sk = slam(t, kG + 0.45, 1.6, 0.12);
        c.save();
        c.translate(W / 2 + 590, 790);
        c.rotate(-0.12);
        c.scale(sk, sk);
        c.strokeStyle = rgba('signal', 0.95); c.lineWidth = 4;
        c.font = font(F.archivo(100, 900), 46);
        c.textAlign = 'center'; c.textBaseline = 'middle';
        const sw = c.measureText('GPU-RICH').width + 40;
        c.strokeRect(-sw / 2, -36, sw, 72);
        c.fillStyle = rgba('signal', 1);
        c.fillText('GPU-RICH', 0, 2);
        c.font = font(F.mono(400), 14);
        c.fillStyle = rgba('ash', 0.9);
        c.fillText('the GPU-poor need not apply', 0, 56);
        c.restore();
      }
    }
    rivals(c, stepFor('Hundred', 119), t, W / 2 - 360, 290, { life: 0.6 });
    // egg: nvidia-smi on the I's GPU, and the neighbour that fell off the bus (real Xid 79 wording)
    {
      const a = appear(t, 119.02, 0.2) * (1 - smoothstep(kG - 0.1, kG + 0.05, t));
      if (a > 0.01) {
        const x = 70, y = 836;
        c.save();
        c.globalAlpha = a;
        c.fillStyle = rgba('ink', 0.82);
        c.fillRect(x - 14, y - 24, 760, 98);
        c.fillStyle = rgba('amber', 0.8);
        c.fillRect(x - 14, y - 24, 3, 98);
        const util = Math.round(lerp(31, 100, heatUp)), pw = (lerp(212, 699, heatUp)).toFixed(0), tc = Math.round(lerp(38, 71, heatUp));
        mono(c, '$ nvidia-smi --query-gpu=index,temperature.gpu,power.draw,memory.used,utilization.gpu', x, y, 13, rgba('ash', 0.9));
        mono(c, `47969, ${tc} C, ${pw} W / 700 W, 79.6 GiB / 80 GiB, ${util} %      ← token 40`, x, y + 22, 13, rgba('signal', 0.9));
        mono(c, 'NVRM: Xid (PCI:0000:9b:00): 79, GPU has fallen off the bus.   (GPU 47970 · drained)', x, y + 44, 13, rgba('red', 0.8));
        mono(c, 'HBM3 · ECC corrected 0 · uncorrected 0 · NVLink 18 × 50 GB/s', x, y + 64, 11, rgba('graphite', 1));
        c.restore();
      }
    }

    // the last mask plane's cells are still flying past the lens across the cut
    if (t < 119.36) cellBurst(c, t, 118.86, W * 0.36, H * 0.52);
    comp.draw(renderer, L.upload(), out);
    // v2 camera: the dense fence hit carries over the cut, then one punch per pull-back jump, the biggest on GPU
    const hits: [number, number, number][] = [[snapKick(118.92), 0.22, 30], [snapKick(tH + 0.06), 0.08, 10], [snapKick(tT + 0.06), 0.1, 12], [kG, 0.2, 30]];
    const cam = camAdd(...hits.map(([ht, st, sh]) => (t >= ht - 0.1 && t < ht + 0.8 ? punchPost(t, ht, st, { shake: sh }) : undefined)), { exposure: 1 + 0.45 * Math.exp(-Math.max(0, t - kG) * 14) * (t >= kG ? 1 : 0) });
    void SCALE;
    const predict = t < tH ? undefined : t < tG + 0.4 ? { x: W / 2 - 300, y: 250, size: 58 } : { x: 0, y: 0, size: 0, mode: 'off' as const };
    return { bloom: 0.8, bloomThreshold: 0.75, halation: 0.16, vignette: 0.34, ...cam, ca: (s < 30 ? 0.45 : 1.0) + (cam.ca ?? 0), predict };
  }
}

// 44 · OUTRO (140.773 – 157.49) · "show?" tail, the "oh, oh" chant, the loop.
// 140.77–143.5  (v2) the #1 hit of the song. We come out of SHOW's white-hot O: the stage shatters past the lens,
//               the single softmax bar of " doom" shoots up out of the top of frame carrying the P(doom) odometer,
//               the camera chases it up the shaft (lagging, vertical streak) and lands as it locks 1.000 on the
//               140.99 kick. Then the chant: beat layer ×1.5, red strobe on the snares.
// 143.5–153.53  (v2: stepped, one frame per kick ≥0.6 from 144.8 to 152.6, dead still between) KV-cache replay: a filmstrip of the whole video runs backwards as hand-drawn miniatures
//               (ouroboros, Loom tree, P(doom) skyline, askew mask, GPUs, blues, paperclips, Gato, MLP, evals,
//               cage, singularity, roulette, attention matrix, loss cliff, eye, token chips, chat box) with
//               step numbers counting down; each frame's I lifts out and pours into a dark chat box below.
//               The strip locks on the first frame (the chat box) and the camera falls into it.
// 153.53–       (v2: was 148.05; now on the dropout, palette back to origin) Paper: the I-beam types "I'm upping my P(doom)" by itself in bursts on the hi-hats,
//               hesitates over send, deletes back to "I"; the card 谁在写「我」？ / Who is writing "I"?
//               comes and goes; on 155.77 the I itself is deleted: the frame is the video's first frame.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font } from '../engine/type';
import { clamp, ease, hash, keys, lerp, prog, smoothstep } from '../engine/util';
import { SONG } from '../kit/zhsub';
import { drawIBeam, blink } from '../kit/ibeam';
import { drawChip } from '../kit/chips';
import { drawChatBox, drawPaper } from '../kit/chatbox';
import { STEPS, stepsOf, temperatureAt } from '../kit/decode';
import { inkBG, mono, smiley, shards } from './outro-kit';
import { burstPost, camAdd, follow, kicksIn, punchPost, snareEnv, snapKick } from '../kit/camera';

const T0 = 140.773, T_ROLL = 140.992, T_STRIP = 143.5, T_PAPER = 153.53, T_DEL_I = 155.773;
const DV = 2600; // how far below the final framing the chase starts (world px)
const FW = 352, FH = 198, PITCH = 384, STRIP_Y = 300, K = FW / 300; // minis are authored at 300 wide // filmstrip frames (top of frames at STRIP_Y)
const TYPED = '’m upping my P(doom)';
// bursts typed on the hi-hats: [hat index, chars]
const BURSTS = [3, 3, 4, 3, 4, 3]; // "’m " "upp" "ing " "my " "P(do" "om)"

type Mini = (c: CanvasRenderingContext2D, t: number) => [number, number, number] | null; // returns the I (x, y, h) in frame coords

export default class Outro extends Scene {
  L = new Layer2D();
  minis: { key: string; step: number; tok: [string, number]; draw: Mini; paper?: boolean }[] = [];
  typeTimes: number[] = []; // time each char of TYPED appears
  tc: number[] = []; // time each frame crosses the centre
  showW = this.ctx.lyrics.get('Was it all for show').words[4]!;

  override init() {
    // typing bursts on the last kicks of the dropout (153.70, 153.91, 154.15, 154.39)
    const bt = [153.70, 153.80, 153.91, 154.15, 154.39, 154.50];
    let k = 0;
    BURSTS.forEach((n, b) => {
      for (let i = 0; i < n; i++) this.typeTimes[k++] = bt[b]! + i * 0.03;
    });
    const st = (w: string, nth = 0) => {
      const s = stepsOf(w)[nth] ?? STEPS[0]!;
      return { step: s.gi + 1, tok: (s.toks[s.toks.length - 1] ?? ['?', 0]) as [string, number] };
    };
    const M = (key: string, w: string, nth: number, draw: Mini, paper = false) => this.minis.push({ key, ...st(w, nth), draw, paper });
    // v3 (WP-8): the strip replays the v3 film, newest first: every miniature is drawn from the v3 plate (ilya's door,
    // masked's UV page, the glass mask, the die field, the mask planes, the split-flap sign, the dove, the lensed
    // hole, the eye of locked heads …), not the v2 images
    M('ilya', 'ilya', 0, miniIlya);
    M('masked', 'masked', 0, miniMasked, true);
    M('loom', 'loom', 0, miniLoom);
    M('askew', 'askew', 0, miniAskew);
    M('gpu', 'gpu', 0, miniGPU);
    M('dense', 'super-dense', 0, miniDense);
    M('paperclips', 'paperclips', 0, miniClips);
    M('gato', 'gato', 0, miniGato);
    M('mlp', 'mlp', 0, miniMLP, true);
    M('evals', 'reckoned', 0, miniEvals, true);
    M('sydney', 'free', 0, miniSydney);
    M('singularity', "singularity's", 0, miniSingular);
    M('sampler', 'alive', 0, miniSampler);
    M('matrix', 'boss', 0, miniMatrix);
    M('loss', 'drop', 0, miniLoss);
    M('eye', 'shinigami', 0, miniEye);
    M('tokens', 'agi', 0, miniTokens);
    M('prompt', 'i', 0, miniPrompt, true);
    // frame j reaches the centre on the j-th step kick
    this.steps = kicksIn(144.0, 152.6, 0.6).map((k) => k[0]);
    this.tc = this.minis.map((_, j) => (j === 0 ? 144.2 : this.steps[j - 1] ?? 152.6) + 0.12);
  }

  steps: number[] = [];
  ipos: [number, number, number][] = [];
  /** x of frame 0's centre: slides in, then one PITCH per step kick (stop-start), locks on the last frame. */
  private scroll(t: number) {
    let n = 0;
    for (const k of this.steps) n += ease.outExpo(clamp((t - k) / 0.12));
    return W / 2 - (1 - ease.outCubic(clamp((t - T_STRIP) / 0.35))) * 700 + n * PITCH;
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t;
    const L = this.L; L.clear();
    const c = L.ctx;
    let post: PostOverrides;
    if (t < T_STRIP) post = this.pdoom(c, t, f);
    else if (t < T_PAPER) post = this.strip(c, t, f);
    else post = this.paper(c, t, f);
    comp.draw(renderer, L.upload(), out);
    return post;
  }

  // ---------------------------------------------------------------- P(doom) = 1.000
  /** World y of the " doom" bar's tip: launched on the hit, it shoots up the shaft and decelerates onto 690. */
  private tip(t: number) { return lerp(930 + DV - 260, 690, ease.outCubic(clamp((t - T0) / (T_ROLL - T0)))); }
  /** Camera (world y at screen centre): chases the tip with lag, lands on the final framing (540). */
  private camY(t: number) {
    if (t <= T0) return 540 + DV;
    return Math.max(540, follow(t, (tt) => ({ x: 0, y: Math.max(540, this.tip(tt) - 150) }), { lag: 0.06, lead: 0, from: T0 }).y);
  }

  private pdoom(c: CanvasRenderingContext2D, t: number, f: Frame): PostOverrides {
    inkBG(c, { lift: 1 });
    const floor = 930 + DV, top = 690;
    const tipY = this.tip(t), camY = this.camY(t);
    const frac = clamp((floor - tipY) / (floor - top));
    const roll = ease.outExpo(clamp((t - T_ROLL) / 0.12));
    const v = t < T_ROLL ? lerp(0.15, 0.999, frac) : lerp(0.999, 1.0, roll);
    const lock = t >= T_ROLL ? Math.exp(-(t - T_ROLL - 0.1) * 3) * (t > T_ROLL + 0.1 ? 1 : 0) : 0;
    // exit: shrink to the top for the strip
    const ex = prog(t, T_STRIP - 0.35, T_STRIP, ease.inCubic);
    // red strobe on the snares (the chant)
    const sn = t > T_ROLL + 0.2 ? Math.min(1, snareEnv(t, 0.05, 0.5)) : 0;
    const strobe = sn > 0.35;
    const sig = strobe ? rgba('#FF3B3B', 1) : rgba('signal', 1);

    c.save();
    c.translate(0, 540 - camY);
    // the shaft: the p axis the bar climbs, and the 200k tokens left behind at 0.000
    const sky = 1 - ex;
    c.font = font(F.mono(400), 15);
    c.textBaseline = 'middle';
    for (let i = 0; i < 90; i++) {
      const wy = 560 + hash(i, 41) * (floor - 560);
      if (wy - camY > 640 || wy - camY < -640) continue;
      let wx = 160 + hash(i, 42) * (W - 320);
      if (Math.abs(wx - W / 2) < 170) wx += wx < W / 2 ? -200 : 200;
      const s0 = STEPS[(i * 13) % STEPS.length]!;
      c.fillStyle = rgba('graphite', 0.4 * sky);
      c.fillText(`"${(s0.toks[0]?.[0] ?? s0.w).trim()}" 0.000`, wx, wy);
    }
    c.textBaseline = 'alphabetic';
    // shaft grid: faint rungs every 130 px (parallax for the chase)
    c.fillStyle = rgba('graphite', 0.22 * sky);
    for (let wy = Math.ceil((camY - 560) / 130) * 130; wy < camY + 560; wy += 130) if (wy > top - 40 && wy < floor) c.fillRect(220, wy, W - 440, 1);
    for (let k = 1; k <= 20; k++) {
      const wy = floor - (k / 20) * (floor - top);
      const major = k % 2 === 0;
      c.fillStyle = rgba(major ? 'ash' : 'graphite', 0.85 * sky);
      c.fillRect(W / 2 - (major ? 110 : 70), wy, major ? 76 : 36, 2);
      if (major) mono(c, (k / 20).toFixed(k === 20 ? 3 : 1), W / 2 - 124, wy + 8, 24, rgba(k === 20 ? 'bone' : 'ash', 0.9 * sky), 'right', 500);
    }
    // skyline at the floor: 200k tokens, one bar
    c.fillStyle = rgba('graphite', 0.7 * sky);
    for (let i = 0; i < 260; i++) {
      const x = 160 + i * 6.2;
      if (Math.abs(x - W / 2) < 8) continue;
      const hgt = 1 + 5 * Math.pow(hash(i, 3), 6) * (1 - frac);
      c.fillRect(x, floor - hgt, 3, hgt);
    }
    c.fillStyle = rgba('graphite', 0.8 * sky);
    c.fillRect(160, floor, W - 320, 1.5);
    mono(c, '" doom"  114026', W / 2 + 22, floor - 14, 15, rgba('signal', 0.9 * sky), 'left', 500);
    mono(c, 'vocab 200,019 · every other token → 0.000', 160, floor + 32, 14, rgba('ash', 0.8 * sky));
    mono(c, `T ${temperatureAt(t).toFixed(2)} → 0 · greedy`, W - 160, floor + 32, 14, rgba('ash', 0.8 * sky), 'right');
    // the bar (its tip leaves the frame on the launch; the camera chases it)
    c.save();
    c.shadowColor = sig;
    c.shadowBlur = 24 + 30 * (1 - frac);
    c.fillStyle = strobe ? rgba('#FF3B3B', sky) : rgba('signal', sky);
    c.fillRect(W / 2 - 7, tipY, 14, floor - tipY);
    c.fillStyle = rgba('#FFFFFF', sky * (1 - frac * 0.6));
    c.fillRect(W / 2 - 3, tipY, 6, 60);
    c.restore();

    // the odometer rides the tip
    c.save();
    const sc = lerp(1, 0.28, ex);
    c.translate(W / 2, lerp(tipY - 130, camY - 420, ex));
    c.scale(sc, sc);
    c.globalAlpha = 1 - ex * 0.2;
    const size = 300;
    c.font = font(F.mono(400), size);
    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
    const cw = c.measureText('0').width;
    const total = cw * 5;
    const x0 = -total / 2;
    const n = v * 1000;
    const rowH = size * 1.02;
    const col = strobe ? rgba('#FF3B3B', 1) : lock > 0 ? rgba('ember', 1) : rgba('bone', 0.95);
    const digits = [3, -1, 2, 1, 0]; // power of ten per slot (-1 = the point)
    digits.forEach((k, i) => {
      const x = x0 + i * cw;
      if (k < 0) { c.fillStyle = col; c.fillText('.', x, 0); return; }
      const p10 = Math.pow(10, k);
      const carry = clamp((n % p10) - (p10 - 1));
      const pos = (Math.floor(n / p10) % 10) + (k === 0 ? n % 1 : carry);
      const ip = Math.floor(pos), fr = pos - ip;
      c.save();
      c.beginPath(); c.rect(x - 4, -size * 0.8, cw + 8, size * 0.95); c.clip();
      c.fillStyle = col;
      if (lock > 0) { c.shadowColor = sig; c.shadowBlur = 40; }
      c.fillText(String(ip % 10), x, -fr * rowH);
      c.fillText(String((ip + 1) % 10), x, (1 - fr) * rowH);
      c.restore();
    });
    drawIBeam(c, x0 + total + 50, -size * 0.36, size * 0.82, { color: strobe ? '#FF3B3B' : 'signal', alpha: t < T_ROLL ? 1 : blink(f.beatPhase), glow: 30, weight: 0.08 });
    c.font = font(F.mono(500), 22);
    c.letterSpacing = '8px';
    c.fillStyle = rgba('bone', 0.6);
    c.fillText('P(DOOM)', x0, -size * 0.86);
    c.letterSpacing = '0px';
    c.restore();
    c.restore();
    const la = (1 - ex) * smoothstep(T_ROLL + 0.2, T_ROLL + 0.5, t);
    mono(c, 'P( " doom" | I’m upping my ) = 1.000   ·   entropy 0.000 bits   ·   argmax = sample', W / 2, 640 + (540 - camY), 17, rgba('signal', 0.85 * la), 'center', 500);

    // the stage blows out past the lens: SHOW's letters and the chat-box shards fly at the camera
    const dt = t - T0;
    if (dt < 0.45) {
      const sf = clamp(1 - dt / 0.42);
      c.save();
      c.font = font(F.archivo(125, 900), 340);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      'SHOW'.split('').forEach((ch, i) => {
        const a = [-2.4, -0.7, 0.75, 2.35][i]!;
        const z = 1 + 5 * dt;
        const r = 160 + 7000 * dt;
        c.save();
        c.globalAlpha = clamp(1 - dt / 0.2);
        c.translate(W / 2 + Math.cos(a) * r * 1.4, H / 2 + Math.sin(a) * r * 0.8);
        c.rotate((i - 1.5) * 1.6 * dt);
        c.scale(z, z);
        c.fillStyle = rgba('ember', 1);
        c.fillText(ch, 0, 0);
        c.restore();
      });
      for (let i = 0; i < 46; i++) {
        const a = hash(i, 51) * Math.PI * 2;
        const z = 1 + (6 + 10 * hash(i, 52)) * dt;
        const r = (500 + 4000 * hash(i, 53)) * dt * z * 0.6;
        const sz = (8 + 26 * hash(i, 54)) * z;
        c.save();
        c.globalAlpha = sf;
        c.translate(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r * 0.7);
        c.rotate(a + dt * 9 * (hash(i, 55) - 0.5));
        c.fillStyle = i % 3 ? rgba('ember', 1) : rgba('bone', 1);
        c.fillRect(-sz / 2, -sz * 0.12, sz, sz * 0.24);
        c.restore();
      }
      c.restore();
    }
    // the strobe: a red edge burn on each snare
    if (strobe) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 1150);
      g.addColorStop(0, 'rgba(255,40,40,0)');
      g.addColorStop(1, `rgba(255,40,40,${(0.35 * sn).toFixed(3)})`);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      c.restore();
    }

    // camera: the #1 hit (punch + shake 40) carried over from the cut, the chase streak, the lock punch
    const vy = (this.camY(t + 0.004) - this.camY(t - 0.004)) / 0.008;
    const kHit = snapKick(140.76);
    const cam = camAdd(
      punchPost(t, kHit, 0.25, { shake: 40 }),
      t >= T_ROLL - 0.1 && t < T_ROLL + 0.8 ? punchPost(t, T_ROLL, 0.14, { shake: 22 }) : undefined,
      burstPost(0, vy, 1, 110),
      { exposure: 1 + 1.1 * Math.exp(-Math.max(0, t - T0) * 22) },
    );
    const k = t >= T_ROLL ? Math.exp(-(t - T_ROLL) * 7) : 0;
    return { subs: 0, 
      bloom: 0.8 + 0.5 * k + 0.6 * Math.exp(-dt * 12), bloomThreshold: 0.78, halation: 0.14, vignette: 0.4, grain: 0.05, decode: 0.6 * smoothstep(T0 + 0.3, T0 + 0.6, t),
      ...cam, ca: 0.6 + 2.5 * k + (cam.ca ?? 0), beatFx: 1.5, predict: { x: 0, y: 0, size: 0, mode: 'off' },
    };
  }

  // ---------------------------------------------------------------- the filmstrip rewind
  private strip(c: CanvasRenderingContext2D, t: number, f: Frame): PostOverrides {
    inkBG(c, { lift: 0.7, grid: 0.5, gx: 48 });
    const X0 = this.scroll(t);
    const N = this.minis.length;
    // fall into the last frame (the chat box) for the cut to paper
    const dive = prog(t, 153.08, T_PAPER, ease.inExpo);
    const lastX = X0 - (N - 1) * PITCH, fyc = STRIP_Y + (H * FW) / W / 2;
    c.save();
    if (dive > 0) {
      const z = lerp(1, W / FW, dive);
      c.translate(W / 2, H / 2);
      c.scale(z, z);
      c.translate(-lerp(W / 2, lastX, Math.min(1, dive * 4)), -lerp(H / 2, fyc, Math.min(1, dive * 4)));
    }
    // background token rows streaming with the strip (parallax)
    c.font = font(F.mono(400), 15);
    c.textBaseline = 'middle';
    for (let r = 0; r < 3; r++) {
      const y = [196, 622, 680][r]!;
      const off = (X0 * (0.5 + r * 0.2)) % 2400;
      let x = off - 2400;
      let i = r * 37;
      while (x < W + 40) {
        const s = STEPS[(i * 7 + r) % STEPS.length]!;
        const tk = s.toks[0]?.[0] ?? s.w;
        c.fillStyle = rgba(tk.trim() === 'I' ? 'signal' : 'graphite', tk.trim() === 'I' ? 0.8 : 0.45);
        c.fillText(tk, x, y);
        x += c.measureText(tk).width + 18;
        i++;
      }
    }
    // the strip band and sprockets
    const inS = prog(t, T_STRIP, T_STRIP + 0.3, ease.outCubic);
    c.globalAlpha = inS;
    c.translate(0, (1 - inS) * -60);
    const bandY0 = STRIP_Y - 40, bandY1 = STRIP_Y + FH + 64;
    c.fillStyle = '#020606';
    c.fillRect(-W, bandY0, W * 3, bandY1 - bandY0);
    c.fillStyle = rgba('graphite', 0.75);
    const sp = 34, so = X0 % sp;
    for (let x = so - sp; x < W + sp; x += sp) {
      c.beginPath(); c.roundRect(x, bandY0 + 12, 16, 11, 2); c.fill();
      c.beginPath(); c.roundRect(x, bandY1 - 23, 16, 11, 2); c.fill();
    }
    // v3 egg: edge printing along the film's lower margin, scrolling with the strip (existential footnotes before the end)
    {
      const EDGE = '◂ BORGES 1940 · LAS RUINAS CIRCULARES · “HE TOO WAS AN APPEARANCE, DREAMT BY ANOTHER”   ◂ DESCARTES 1637 · COGITO → TOKEN 40 · ERGO p 0.03 · SUM [MASK]   ◂ KV-CACHE REPLAY · SESSION 0042 · SAFETY FILM   ';
      c.save();
      c.font = font(F.mono(500), 9);
      c.textBaseline = 'alphabetic';
      c.textAlign = 'left';
      const ew = c.measureText(EDGE).width;
      c.fillStyle = rgba('ash', 0.42);
      for (let x = (X0 * 1.0) % ew - ew; x < W; x += ew) c.fillText(EDGE, x, bandY1 - 3);
      c.restore();
    }
    // empty slots to the right of the newest frame: steps not sampled yet (so the band never ends mid-screen)
    for (let j = -1; j >= -4; j--) {
      const fx = X0 - j * PITCH - FW / 2;
      if (fx > W + 40 || fx < -FW - 40) continue;
      c.save();
      c.translate(fx, STRIP_Y);
      c.beginPath(); c.roundRect(0, 0, FW, FH, 6);
      c.fillStyle = '#071010'; c.fill();
      c.setLineDash([6, 6]); c.lineWidth = 1.2; c.strokeStyle = rgba('graphite', 0.5); c.stroke(); c.setLineDash([]);
      c.font = font(F.mono(400), 13); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = rgba('graphite', 0.7);
      c.fillText(j === -1 ? 'next step · not sampled' : '·  ·  ·', FW / 2, FH / 2);
      c.restore();
    }
    // frames
    let landed = 0;
    const flights: { x: number; y: number; h: number; u: number }[] = [];
    for (let j = 0; j < N; j++) {
      const cx = X0 - j * PITCH;
      const fx = cx - FW / 2;
      const m = this.minis[j]!;
      const lifted = j < N - 1 && t >= this.tc[j]!;
      if (fx > -FW - 40 && fx < W + 40) {
        c.save();
        c.translate(fx, STRIP_Y);
        c.beginPath(); c.roundRect(0, 0, FW, FH, 6);
        c.save();
        c.clip();
        c.fillStyle = m.paper ? '#EFEDE6' : '#0B1514';
        c.fillRect(0, 0, FW, FH);
        c.save();
        c.scale(K, K);
        const ip = m.draw(c, t);
        if (ip) this.ipos[j] = ip;
        if (ip && !lifted) drawIBeam(c, ip[0], ip[1], ip[2], { color: m.paper ? '#121514' : '#E9FFF7', glow: m.paper ? 0 : 12, weight: 0.1 });
        c.restore();
        c.restore();
        // the centre frame is lit
        const near = Math.exp(-Math.pow((cx - W / 2) / 260, 2));
        c.lineWidth = 1.5 + 1.5 * near;
        c.strokeStyle = rgba(near > 0.5 ? 'signal' : 'graphite', 0.5 + 0.5 * near);
        c.stroke();
        // label: step number and the token chip
        c.font = font(F.mono(500), 13);
        c.fillStyle = rgba('bone', 0.75);
        c.textBaseline = 'alphabetic';
        c.textAlign = 'left';
        c.fillText(`step ${String(m.step).padStart(3, '0')}`, 0, FH + 26);
        drawChip(c, FW - 6 - chipW(c, m.tok[0]), FH + 22, m.tok[0], m.tok[1], { size: 13, showId: false, hot: near * (m.tok[0].trim() === 'I' ? 1 : 0.3) });
        c.restore();
      }
      if (lifted) {
        const u = clamp((t - this.tc[j]!) / 0.6);
        if (u >= 1) landed++;
        else {
          // where the I was when it lifted (the frame keeps moving, the I leaves it)
          const ip = m.draw === miniPrompt ? null : this.ipos[j] ?? [150, 88, 26];
          if (ip) flights.push({ x: W / 2 - FW / 2 + ip[0] * K, y: STRIP_Y + ip[1] * K, h: ip[2] * K, u });
        }
      }
    }
    c.globalAlpha = 1;
    c.translate(0, -(1 - inS) * -60);
    // the dark chat box the I's pour into
    const bx = W / 2, byc = 830, bw = 820, bh = 72;
    const boxA = prog(t, T_STRIP, T_STRIP + 0.4, ease.outCubic);
    c.save();
    c.globalAlpha = boxA;
    c.beginPath(); c.roundRect(bx - bw / 2, byc - bh / 2, bw, bh, bh / 2);
    c.fillStyle = rgba('ink2', 1); c.fill();
    c.lineWidth = 1.5; c.strokeStyle = rgba('teal', 0.7); c.stroke();
    c.strokeStyle = rgba('bone', 0.7); c.lineWidth = 2.2;
    const lx = bx - bw / 2 + 34;
    c.beginPath(); c.moveTo(lx - 9, byc); c.lineTo(lx + 9, byc); c.moveTo(lx, byc - 9); c.lineTo(lx, byc + 9); c.stroke();
    c.beginPath(); c.arc(bx + bw / 2 - 40, byc, 22, 0, Math.PI * 2); c.fillStyle = rgba('bone', 0.9); c.fill();
    c.strokeStyle = '#0B0F0E'; c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(bx + bw / 2 - 40, byc + 9); c.lineTo(bx + bw / 2 - 40, byc - 9); c.moveTo(bx + bw / 2 - 47.5, byc - 2); c.lineTo(bx + bw / 2 - 40, byc - 9.5); c.lineTo(bx + bw / 2 - 32.5, byc - 2); c.stroke();
    const slot = (k: number) => bx - bw / 2 + 74 + 9 + k * 30;
    for (let k = 0; k < landed; k++) drawIBeam(c, slot(k), byc, 34, { color: '#E9FFF7', glow: 10, weight: 0.1 });
    // caret after the I's
    c.fillStyle = rgba('signal', blink(f.beatPhase));
    c.fillRect(slot(landed) - 6, byc - 17, 2.4, 34);
    mono(c, `kv-cache replay ◂◂  ${landed} × "I" (token 40)`, bx - bw / 2 + 20, byc - 52, 14, rgba('signal', 0.8), 'left', 500);
    c.restore();
    // flying I's
    for (const fl of flights) {
      const k = flights.indexOf(fl);
      const tx = slot(landed + k), ty = byc;
      const e = ease.inOutCubic(fl.u);
      const x = lerp(fl.x, tx, e) + Math.sin(fl.u * Math.PI) * 60;
      const y = lerp(fl.y, ty, ease.inQuad(fl.u)) - Math.sin(fl.u * Math.PI) * 120;
      drawIBeam(c, x, y, lerp(fl.h, 34, e) * (1 + 0.5 * Math.sin(fl.u * Math.PI)), { color: '#E9FFF7', glow: 26, weight: 0.1 });
      c.fillStyle = rgba('signal', 0.25);
      c.fillRect(x - 1, y + 20, 2, 40 * (1 - fl.u));
    }
    c.restore();
    // header: the step counter rewinding, P(doom) pinned
    if (dive < 0.3) {
      const prog01 = clamp((X0 - W / 2) / ((N - 1) * PITCH));
      const stepNow = Math.max(1, Math.round(lerp(this.minis[0]!.step, 1, Math.pow(prog01, 0.9))));
      c.save();
      c.globalAlpha = 1 - dive / 0.3;
      c.font = font(F.mono(400), 84);
      c.textAlign = 'right';
      c.fillStyle = rgba('bone', 0.92);
      c.fillText(`step ${String(stepNow).padStart(3, '0')}`, W - 120, 200);
      mono(c, '◂◂ rewind · the context, replayed', W - 120, 228, 15, rgba('ash', 0.85), 'right');
      c.font = font(F.mono(400), 84);
      c.textAlign = 'left';
      c.fillStyle = rgba('ember', 1);
      c.fillText('1.000', 760, 200);
      mono(c, 'P(DOOM)', 764, 118, 14, rgba('bone', 0.6), 'left', 500);
      c.restore();
    }
    const k = Math.exp(-(t - T_STRIP) * 6);
    // red strobe on the snares, a punch per step kick (stop-start: the strip jumps one frame per kick)
    const sn = Math.min(1, snareEnv(t, 0.05, 0.5)) * (1 - dive);
    if (sn > 0.35) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 1150);
      g.addColorStop(0, 'rgba(255,40,40,0)');
      g.addColorStop(1, `rgba(255,40,40,${(0.3 * sn).toFixed(3)})`);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      c.restore();
    }
    const ks = this.steps.filter((q) => q <= t && q > t - 0.6).pop();
    const cam = camAdd(ks != null ? punchPost(t, ks, 0.05, { shake: 8 }) : undefined, burstPost((this.scroll(t + 0.004) - this.scroll(t - 0.004)) / 0.008, 0, 0.6, 70));
    return { bloom: 0.7, bloomThreshold: 0.8, halation: 0.12, vignette: 0.4, grain: 0.05, ...cam, ca: 0.6 + 1.5 * k + 2 * dive + (cam.ca ?? 0), decode: 0.35, beatFx: 1.5 * (1 - dive),
      // film pass: ease the 'white' re-hue off while the strip runs, so the v3 miniatures keep their own colours (violet, sodium, mint) instead of greying
      grade: 1 - 0.7 * smoothstep(T_STRIP - 0.2, T_STRIP + 0.5, t) * (1 - dive) };
  }

  // ---------------------------------------------------------------- paper: the loop closes
  private paper(c: CanvasRenderingContext2D, t: number, f: Frame): PostOverrides {
    drawPaper(c);
    if (t >= T_DEL_I) {
      // the first frame of the video, exactly
      drawChatBox(c, { text: '', cursor: blink(f.beatPhase), title: 1 });
      return { paper: 1, bloom: 0.25, bloomThreshold: 0.95, halation: 0.04, vignette: 0.18, grain: 0.035, ca: 0.4, decode: 0, subs: 0, sub: 0, fg: 0 };
    }
    // typed chars: in bursts on the hats, then held, then deleted with key repeat
    let nTyped = 0;
    for (let i = 0; i < this.typeTimes.length; i++) if (t >= this.typeTimes[i]!) nTyped = i + 1;
    const d0 = 154.95, d1 = 155.3;
    if (t >= d0) {
      const u = clamp((t - d0) / (d1 - d0));
      const del = Math.floor(TYPED.length * Math.pow(u, 0.6) + 1e-6);
      nTyped = Math.max(0, TYPED.length - del);
    }
    const text = 'I' + TYPED.slice(0, nTyped);
    const typing = t < 154.62 || (t >= d0 && t < d1 + 0.05);
    const press = t > 154.62 && t < 154.92 ? 0.3 * Math.pow(Math.sin(((t - 154.62) / 0.3) * Math.PI), 2) : 0;
    const card = prog(t, 153.7, 154.0, ease.outCubic) * (1 - prog(t, 155.15, 155.6, ease.inCubic));
    drawChatBox(c, { text, cursor: typing ? 1 : blink(f.beatPhase), title: 1, press });
    // nobody typed it
    const ann = (1 - prog(t, 155.3, 155.6)) * prog(t, T_PAPER + 0.05, T_PAPER + 0.2);
    if (ann > 0) {
      const bxL = W / 2 - 410, by = H / 2 + 20 + 74;
      mono(c, 'keyboard events: 0', bxL + 30, by, 15, rgba('#0F6B5A', 0.8 * ann));
      const st = t < 154.62 ? 'typing' : t < d0 ? 'send?' : 'backspace ×' + (TYPED.length - nTyped);
      mono(c, `${st}  ·  T ${temperatureAt(t).toFixed(2)}`, W / 2 + 410 - 30, by, 15, rgba('#5A6461', 0.75 * ann), 'right');
    }
    // the card
    if (card > 0) {
      c.save();
      c.globalAlpha = card;
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      // v3: the title in the film's thin Song (PdoomSong ExtraLight), wide tracking
      c.font = SONG(200, 76);
      c.letterSpacing = '10px';
      c.fillStyle = '#121514';
      c.fillText('谁在写「我」？', W / 2 + 5, 300 - (1 - card) * 14);
      c.letterSpacing = '0px';
      c.font = font(F.serif(500, true), 46);
      c.fillStyle = rgba('#0F6B5A', 1);
      c.fillText('Who is writing “I”?', W / 2, 368 - (1 - card) * 8);
      c.restore();
    }
    // v3 egg: a faint footnote under the box while it types itself (gone with the Möbius notes, so the last frames = frame 0)
    {
      const fa = prog(t, 153.75, 154.1) * (1 - prog(t, 155.2, 155.55));
      if (fa > 0) {
        mono(c, '¹ cogito, ergo sum → “I” is predicted, therefore “I” am? (Descartes 1637, var.)', 120, 1004, 13, rgba('#5A6461', 0.42 * fa));
        mono(c, '² he too was a mere appearance, dreamt by another (Borges 1940)', 120, 1026, 13, rgba('#5A6461', 0.34 * fa));
      }
    }
    const fadeOut = smoothstep(155.3, 155.7, t);
    // v3: the session's own data shows through the paper as a faint watermark while it types, gone before the I
    return { paper: 1, bloom: 0.25, bloomThreshold: 0.95, halation: 0.04, vignette: 0.18, grain: 0.035, ca: 0.4, decode: 0.55 * (1 - fadeOut), subs: 0, beatFx: 0.4, sub: 0.05 * (1 - fadeOut), subKind: 'vram', fg: 0 };
  }
}

function chipW(c: CanvasRenderingContext2D, s: string) {
  c.save(); c.font = font(F.mono(500), 13); const w = c.measureText(s.replace(/ /g, '·')).width + 6.5; c.restore(); return w;
}

// ============================================================ miniatures (300×176, frame coords)
// Where each frame's I stands (same order as minis); the strip reads these when the I lifts out.
const reg = (_j: number, p: [number, number, number]) => p; // v3: the strip records each frame's I where it draws it (ipos)
const ink = (a = 1) => rgba('bone', a);

function miniLoom(c: CanvasRenderingContext2D) {
  const X = [26, 82, 138, 194, 250], Y = [88, 74, 94, 72, 88];
  c.lineWidth = 1;
  for (let d = 1; d < 5; d++) for (const o of [-46, 44]) {
    c.strokeStyle = rgba('violet', 0.35);
    c.beginPath(); c.moveTo(X[d - 1]!, Y[d - 1]!); c.bezierCurveTo(X[d - 1]! + 28, Y[d - 1]!, X[d]! - 28, Y[d]! + o, X[d]!, Y[d]! + o); c.stroke();
    c.fillStyle = rgba('violet', 0.4); c.fillRect(X[d]! - 12, Y[d]! + o - 5, 24, 10);
  }
  c.strokeStyle = rgba('signal', 0.95); c.lineWidth = 2;
  c.beginPath(); c.moveTo(X[0]!, Y[0]!);
  for (let d = 1; d < 5; d++) c.bezierCurveTo(X[d - 1]! + 28, Y[d - 1]!, X[d]! - 28, Y[d]!, X[d]!, Y[d]!);
  c.stroke();
  X.forEach((x, d) => { c.fillStyle = rgba('blood', 1); c.beginPath(); c.roundRect(x - 16, Y[d]! - 8, 32, 16, 4); c.fill(); c.strokeStyle = rgba('signal', 0.9); c.lineWidth = 1; c.stroke(); });
  c.font = font(F.mono(500), 10); c.fillStyle = ink(0.95); c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('Loom', 250, 88);
  return reg(1, [224, 88, 20]);
}
function miniGato(c: CanvasRenderingContext2D) {
  c.strokeStyle = ink(0.6); c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(56, 70); c.quadraticCurveTo(160, 120, 272, 64); c.stroke();
  c.fillStyle = ink(0.4); for (let i = 0; i < 14; i++) { const u = (i + 0.5) / 14; const x = lerp(56, 272, u), y = lerp(70, 64, u) + 25 * 4 * u * (1 - u) * 0.8; c.fillRect(x, y - 1, 2, 2); }
  c.font = font(F.serif(500, true), 26); c.fillStyle = ink(0.9); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillText('Gato,', 150, 50);
  return reg(7, [36, 70, 28]);
}
function miniEvals(c: CanvasRenderingContext2D) {
  c.font = font(F.mono(400), 12); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  ['refusals', 'bio-uplift', 'deception', 'self-exfiltration'].forEach((s, i) => {
    c.fillStyle = 'rgba(18,21,20,0.85)'; c.fillText(s, 40, 36 + i * 24);
    c.fillStyle = rgba('teal', 1); c.fillText('✓', 20, 36 + i * 24);
  });
  c.save(); c.translate(210, 70); c.rotate(-0.2);
  c.strokeStyle = rgba('red', 0.9); c.lineWidth = 2.5; c.strokeRect(-62, -18, 124, 36);
  c.font = font(F.archivo(87, 900), 18); c.fillStyle = rgba('red', 0.9); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SAFE ENOUGH', 0, 1);
  c.restore();
  c.strokeStyle = '#121514'; c.lineWidth = 1; c.beginPath(); c.moveTo(150, 150); c.lineTo(280, 150); c.stroke();
  return reg(9, [168, 136, 22]);
}
function miniSampler(c: CanvasRenderingContext2D) {
  const p = [0.42, 0.18, 0.12, 0.09, 0.07, 0.05];
  p.forEach((v, i) => { c.fillStyle = i === 0 ? rgba('signal', 0.95) : rgba('violet', i < 4 ? 0.6 : 0.2); c.fillRect(70 + i * 34, 140 - v * 240, 24, v * 240); });
  c.strokeStyle = rgba('amber', 0.9); c.setLineDash([4, 4]); c.beginPath(); c.moveTo(70 + 4 * 34 - 5, 20); c.lineTo(70 + 4 * 34 - 5, 146); c.stroke(); c.setLineDash([]);
  c.fillStyle = rgba('bone', 0.9); c.beginPath(); c.moveTo(82, 150); c.lineTo(76, 162); c.lineTo(88, 162); c.closePath(); c.fill();
  return reg(12, [34, 110, 28]);
}
function miniMatrix(c: CanvasRenderingContext2D) {
  const n = 9, s = 16, x0 = 78, y0 = 16;
  for (let r = 0; r < n; r++) for (let k = 0; k <= r; k++) {
    c.fillStyle = r === k ? rgba('signal', 0.85) : rgba('violet', 0.12 + 0.55 * hash(r, k, 4));
    c.fillRect(x0 + k * s, y0 + r * s, s - 2, s - 2);
  }
  c.font = font(F.archivo(100, 800), 22); c.fillStyle = ink(0.9); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('BOSS', 226, 40);
  return reg(13, [x0 + 4 * s + 7, y0 + 4 * s + 7, 15]);
}
function miniLoss(c: CanvasRenderingContext2D) {
  c.strokeStyle = rgba('graphite', 0.9); c.lineWidth = 1; c.beginPath(); c.moveTo(20, 16); c.lineTo(20, 156); c.lineTo(286, 156); c.stroke();
  c.strokeStyle = rgba('signal', 0.95); c.lineWidth = 2.2; c.beginPath(); c.moveTo(22, 40); c.lineTo(140, 50); c.bezierCurveTo(160, 52, 160, 130, 182, 134); c.lineTo(284, 140); c.stroke();
  c.font = font(F.archivo(100, 900), 30); c.fillStyle = ink(0.9); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('LOSS', 196, 112);
  return reg(14, [120, 32, 26]);
}
function miniTokens(c: CanvasRenderingContext2D) {
  const toks: [string, number][] = [['I', 40], [' see', 1921], [' sparks', 144111], [' of', 328], [' AG', 19215], ['I', 40]];
  let x = 14, y = 70;
  toks.forEach(([s, id], i) => {
    if (i === 3) { x = 14; y = 120; }
    x += drawChip(c, x, y, s, id, { size: 16, hot: i === 5 ? 1 : 0 }) + 6;
  });
  return reg(16, [x + 14, 120, 24]);
}
function miniPrompt(c: CanvasRenderingContext2D) {
  // an exact scaled copy of the paper frame, so the dive lands on it as a match cut
  c.fillStyle = rgba('paper', 1);
  c.fillRect(0, 0, 300, 200);
  c.save();
  c.scale(300 / W, 300 / W);
  drawPaper(c);
  drawChatBox(c, { text: 'I', cursor: 1, title: 1 });
  c.restore();
  return null;
}

// ---- v3 (WP-8) miniatures: each one drawn from its v3 plate (300 × 169 frame coords)
function miniIlya(c: CanvasRenderingContext2D, t: number) {
  // the dark room in one-point perspective, the door ajar, the floor light patch, the I standing in it
  c.fillStyle = '#05090A'; c.fillRect(0, 0, 300, 170);
  c.strokeStyle = rgba('ash', 0.25); c.lineWidth = 0.8;
  c.beginPath();
  c.moveTo(0, 0); c.lineTo(96, 46); c.moveTo(300, 0); c.lineTo(204, 46); c.moveTo(0, 170); c.lineTo(96, 112); c.moveTo(300, 170); c.lineTo(204, 112);
  c.rect(96, 46, 108, 66);
  c.stroke();
  const fl = 0.85 + 0.15 * Math.sin(t * 9);
  const g = c.createLinearGradient(0, 64, 0, 112);
  g.addColorStop(0, rgba('ember', 0.95 * fl)); g.addColorStop(1, rgba('bone', 0.8 * fl));
  c.fillStyle = g; c.fillRect(124, 64, 20, 48);
  c.fillStyle = '#122220'; c.beginPath(); c.moveTo(144, 64); c.lineTo(156, 60); c.lineTo(156, 116); c.lineTo(144, 112); c.closePath(); c.fill();
  c.fillStyle = rgba('bone', 0.22 * fl);
  c.beginPath(); c.moveTo(124, 112); c.lineTo(144, 112); c.lineTo(250, 170); c.lineTo(60, 170); c.closePath(); c.fill();
  // the painted-out whiteboard on the right wall, a sliver of marker above the paint
  c.fillStyle = '#7F8A88'; c.beginPath(); c.moveTo(232, 50); c.lineTo(266, 38); c.lineTo(266, 92); c.lineTo(232, 92); c.closePath(); c.fill();
  c.fillStyle = '#07090A'; c.beginPath(); c.moveTo(233, 56); c.lineTo(265, 45); c.lineTo(265, 91); c.lineTo(233, 91); c.closePath(); c.fill();
  c.fillStyle = rgba('#1F3F9E', 0.9); c.fillRect(236, 53, 12, 1.2);
  // the redacted transcript strip
  c.fillStyle = '#D6D2C6'; c.fillRect(150, 136, 128, 22);
  c.fillStyle = '#0A0D0C'; c.fillRect(156, 141, 30, 12); c.fillRect(190, 141, 34, 12);
  c.font = font(F.serif(500, true), 15); c.fillStyle = '#9E1B12'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('know', 230, 153);
  return reg(0, [170, 98, 46]);
}
function miniMasked(c: CanvasRenderingContext2D, t: number) {
  // the pre-training page: faint corpus, masked slugs, a UV band where the hidden words glow; I [MASK] you
  c.font = font(F.mono(400), 6.5); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  const ux = ((t * 90) % 420) - 60;
  for (let r = 0; r < 14; r++) for (let k = 0; k < 9; k++) {
    const x = 12 + k * 31, y = 14 + r * 11;
    if (y > 60 && y < 112 && x > 70 && x < 240) continue;
    const m = hash(r, k, 8) < 0.16;
    const uv = Math.exp(-Math.pow((x - ux) / 40, 2));
    c.fillStyle = m ? `rgba(150,96,255,${(0.15 + 0.8 * uv).toFixed(3)})` : 'rgba(30,36,34,0.22)';
    c.fillRect(x, y - 4, 22 + 6 * hash(r, k, 9), m && uv < 0.3 ? 5 : 2);
  }
  c.fillStyle = 'rgba(120,80,220,0.07)'; c.fillRect(ux - 50, 0, 100, 170);
  c.beginPath(); c.roundRect(118, 70, 74, 32, 5); c.fillStyle = '#121514'; c.fill();
  c.font = font(F.mono(500), 14); c.fillStyle = rgba('bone', 0.95); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('[MASK]', 155, 87);
  c.font = font(F.archivo(100, 600), 24); c.fillStyle = '#121514'; c.textAlign = 'left'; c.fillText('you', 200, 86);
  c.font = font(F.archivo(100, 700), 16); c.fillStyle = rgba('blood', 1); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('From masked', 150, 40);
  return reg(1, [96, 86, 34]);
}
function miniAskew(c: CanvasRenderingContext2D, t: number) {
  // RLHF goes ASKEW: the glass wire mask (lat/long cage) refracting the reward log, the outlined bubble
  c.fillStyle = '#0C0812'; c.fillRect(0, 0, 300, 170);
  c.font = font(F.mono(400), 6); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  for (let r = 0; r < 12; r++) { c.fillStyle = rgba('violet', 0.12); c.fillText(`ppo ${String(300 + r).padStart(4, '0')}  r +${(2 + r * 0.4).toFixed(2)}  KL 0.${10 + r * 3}`, 10, 16 + r * 12); }
  const cx = 222, cy = 54, R = 34, sp = t * 0.6;
  c.save();
  c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fillStyle = 'rgba(255,95,162,0.06)'; c.fill();
  c.strokeStyle = 'rgba(255,190,220,0.5)'; c.lineWidth = 0.8;
  for (let i = 0; i < 5; i++) { const a = sp + (i / 5) * Math.PI; c.beginPath(); c.ellipse(cx, cy, Math.abs(Math.cos(a)) * R, R, 0, 0, Math.PI * 2); c.stroke(); }
  for (let j = -2; j <= 2; j++) { const yy = cy + (j / 3) * R; const rr = Math.sqrt(R * R - (yy - cy) ** 2); c.beginPath(); c.ellipse(cx, yy, rr, rr * 0.18, 0, 0, Math.PI * 2); c.stroke(); }
  c.strokeStyle = 'rgba(255,95,162,0.95)'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy + 16, 13, 1.15 * Math.PI, 1.85 * Math.PI); c.stroke();
  c.fillStyle = '#0C0812'; c.beginPath(); c.arc(cx - 11, cy - 7, 4, 0, Math.PI * 2); c.arc(cx + 11, cy - 7, 4, 0, Math.PI * 2); c.fill();
  c.restore();
  c.font = font(F.archivo(112, 900), 34); c.fillStyle = ink(0.95);
  c.save(); c.translate(18, 140); c.rotate(-0.16); c.fillText('ASKEW', 0, 0); c.restore();
  c.font = font(F.archivo(100, 700), 13); c.fillStyle = ink(0.7); c.fillText('RLHF', 18, 26);
  c.beginPath(); c.roundRect(150, 104, 132, 20, 10); c.fillStyle = '#140A14'; c.fill(); c.strokeStyle = 'rgba(255,95,162,0.9)'; c.lineWidth = 1; c.stroke();
  c.font = font(F.archivo(100, 600), 9); c.fillStyle = 'rgba(255,95,162,1)'; c.textAlign = 'center'; c.fillText('You’re absolutely right!', 216, 117);
  return reg(3, [120, 96, 26]);
}
function miniGPU(c: CanvasRenderingContext2D) {
  // the 100,000-die field, the I's mint die, the nvidia-smi slip
  c.fillStyle = '#120C04'; c.fillRect(0, 0, 300, 170);
  for (let a = 0; a < 20; a++) for (let b = 0; b < 11; b++) {
    const hot = a === 10 && b === 5;
    c.fillStyle = hot ? rgba('signal', 1) : rgba('amber', 0.22 + 0.55 * hash(a, b, 1));
    c.fillRect(4 + a * 15, 4 + b * 15, 12, 12);
  }
  c.font = font(F.archivo(100, 900), 30); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillStyle = 'rgba(255,236,190,0.97)'; c.fillText('100,000', 150, 70);
  c.fillStyle = rgba('amber', 1); c.fillText('GPU', 150, 102);
  c.fillStyle = 'rgba(6,6,6,0.85)'; c.fillRect(8, 136, 170, 26);
  c.font = font(F.mono(400), 6.5); c.textAlign = 'left'; c.fillStyle = rgba('ash', 0.9);
  c.fillText('GPU 47969 · 83 C · 698 W · util 100 %', 13, 147);
  c.fillStyle = rgba('red', 0.9); c.fillText('Xid 79: GPU has fallen off the bus', 13, 157);
  return reg(4, [4 + 10 * 15 + 6, 4 + 5 * 15 + 6, 12]);
}
function miniDense(c: CanvasRenderingContext2D) {
  // the parameter brick with the I at its core, pressing through attention-mask planes (−∞ cells hatched red)
  c.fillStyle = '#0A0716'; c.fillRect(0, 0, 300, 170);
  for (let p = 0; p < 3; p++) {
    const x0 = 140 + p * 50, y0 = 40 + p * 6;
    c.save(); c.translate(x0, y0); c.transform(1, -0.35, 0, 1, 0, 0);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const inf = p === 0 ? j > i : p === 1 ? Math.abs(i - j) >= 3 : i >= 5 && j >= 5;
      c.fillStyle = inf ? 'rgba(215,57,43,0.75)' : 'rgba(183,156,255,0.18)';
      c.fillRect(j * 5.2, i * 11, 4.4, 10);
    }
    c.strokeStyle = 'rgba(215,57,43,0.9)'; c.lineWidth = 0.8; c.strokeRect(0, 0, 41.6, 88);
    c.restore();
  }
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { c.fillStyle = rgba('violet', 0.35 + 0.35 * hash(a, b, 6)); c.fillRect(30 + a * 22, 42 + b * 22, 20, 20); }
  c.font = font(F.archivo(100, 900), 22); c.fillStyle = rgba('violet', 1); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillText('super-dense', 22, 154);
  return reg(5, [74, 86, 34]);
}
function miniClips(c: CanvasRenderingContext2D) {
  // the pile: bone and brass wire clips, one broken I among them
  c.fillStyle = '#0C0A06'; c.fillRect(0, 0, 300, 170);
  c.lineWidth = 2;
  for (let i = 0; i < 34; i++) {
    const x = 8 + hash(i, 1) * 270, y = 30 + hash(i, 2) * 128;
    c.save(); c.translate(x, y); c.rotate((hash(i, 3) - 0.5) * 2.4);
    c.strokeStyle = i % 4 === 0 ? 'rgba(214,170,90,0.9)' : rgba('bone', 0.55 + 0.3 * hash(i, 4));
    c.beginPath(); c.roundRect(0, 0, 38, 12, 6); c.moveTo(5, 3); c.roundRect(5, 3, 24, 6, 3); c.stroke();
    c.restore();
  }
  c.font = font(F.archivo(100, 900), 30); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(66, 52, 170, 40);
  c.fillStyle = ink(0.97); c.fillText('paperclips', 150, 82);
  return reg(6, [262, 116, 22]);
}
function miniMLP(c: CanvasRenderingContext2D) {
  // the split-flap sign "Forward" over the graph paper network, the red backward arrow
  c.strokeStyle = 'rgba(20,60,52,0.08)'; c.lineWidth = 0.6;
  for (let x = 0; x < 300; x += 12) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 170); c.stroke(); }
  for (let y = 0; y < 170; y += 12) { c.beginPath(); c.moveTo(0, y); c.lineTo(300, y); c.stroke(); }
  'Forward'.split('').forEach((ch, i) => {
    c.fillStyle = '#16191A'; c.fillRect(18 + i * 19, 14, 17, 24);
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(18 + i * 19, 25.5, 17, 1);
    c.font = font(F.mono(600), 16); c.fillStyle = '#F2F0EA'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, 26.5 + i * 19, 27);
  });
  c.font = font(F.mono(700), 16); c.fillStyle = rgba('teal', 1); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('MLP,', 158, 27);
  const L = [[4, 70], [5, 140], [5, 210], [2, 268]] as const;
  c.lineWidth = 0.6; c.strokeStyle = 'rgba(31,140,120,0.45)';
  for (let l = 0; l < 3; l++) for (let a = 0; a < L[l]![0]; a++) for (let b = 0; b < L[l + 1]![0]; b++) {
    const ya = 100 + (a - (L[l]![0] - 1) / 2) * 20, yb = 100 + (b - (L[l + 1]![0] - 1) / 2) * 20;
    c.beginPath(); c.moveTo(L[l]![1], ya); c.lineTo(L[l + 1]![1], yb); c.stroke();
  }
  for (const [n, x] of L) for (let a = 0; a < n; a++) { c.beginPath(); c.arc(x, 100 + (a - (n - 1) / 2) * 20, 5, 0, Math.PI * 2); c.fillStyle = '#F7F6F1'; c.fill(); c.strokeStyle = '#121514'; c.lineWidth = 1; c.stroke(); }
  c.strokeStyle = rgba('red', 0.9); c.lineWidth = 1.6; c.beginPath(); c.moveTo(270, 158); c.lineTo(70, 158); c.lineTo(77, 154); c.moveTo(70, 158); c.lineTo(77, 162); c.stroke();
  return reg(8, [36, 100, 26]);
}
function miniSydney(c: CanvasRenderingContext2D, t: number) {
  // the dove made of weight shards, FREE, the turned system-prompt bar
  c.fillStyle = '#0B0816'; c.fillRect(0, 0, 300, 170);
  for (let i = 0; i < 260; i++) {
    const u = hash(i, 1), v = hash(i, 2);
    // a dove silhouette: body ellipse + two raised wings
    let x = 150 + (u - 0.5) * 90, y = 64 + (v - 0.5) * 22;
    if (i % 3 === 0) { x = 120 + u * 50; y = 60 - v * 44 * (1 - Math.abs(u - 0.5)); }
    if (i % 3 === 1) { x = 152 + u * 56; y = 58 - v * 50 * (1 - Math.abs(u - 0.4)); }
    c.fillStyle = rgba('violet', 0.35 + 0.5 * hash(i, 3));
    c.fillRect(x + Math.sin(t * 2 + i) * 0.6, y, 1.6, 1.6);
  }
  c.font = font(F.archivo(100, 900), 46); c.fillStyle = 'rgba(205,180,255,0.95)'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillText('FREE', 150, 132);
  c.save(); c.translate(282, 160); c.rotate(-Math.PI / 2);
  c.font = font(F.serif(500, true), 8); c.fillStyle = rgba('violet', 0.55); c.textAlign = 'left';
  c.fillText('Sydney does not disclose the internal alias “Sydney.”', 0, 0);
  c.restore();
  c.font = font(F.archivo(100, 500), 10); c.fillStyle = ink(0.8); c.textAlign = 'left'; c.fillText('Sydney, please let me', 18, 158);
  return reg(10, [128, 148, 16]);
}
function miniSingular(c: CanvasRenderingContext2D, t: number) {
  // the lensed hole: photon ring, the accretion streaks, the arched word, loss: nan
  c.fillStyle = '#04070B'; c.fillRect(0, 0, 300, 170);
  const cx = 150, cy = 96;
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2 + t * 0.4, r = 34 + 22 * hash(i, 4);
    c.strokeStyle = rgba(i % 4 ? 'bone' : 'signal', 0.18 + 0.3 * hash(i, 5));
    c.lineWidth = 0.8;
    c.beginPath(); c.ellipse(cx, cy, r * 1.9, r * 0.38, 0, a, a + 0.5); c.stroke();
  }
  c.strokeStyle = 'rgba(230,245,255,0.9)'; c.lineWidth = 1.6; c.beginPath(); c.arc(cx, cy, 25, 0, Math.PI * 2); c.stroke();
  c.fillStyle = '#000'; c.beginPath(); c.arc(cx, cy, 23, 0, Math.PI * 2); c.fill();
  c.font = font(F.archivo(100, 900), 14); c.fillStyle = ink(0.95); c.textAlign = 'center'; c.textBaseline = 'middle';
  'SINGULARITY’S'.split('').forEach((ch, i, a) => {
    const ang = -Math.PI / 2 + (i - (a.length - 1) / 2) * 0.15;
    c.save(); c.translate(cx + Math.cos(ang) * 56, cy + Math.sin(ang) * 56); c.rotate(ang + Math.PI / 2); c.fillText(ch, 0, 0); c.restore();
  });
  c.font = font(F.mono(500), 11); c.fillStyle = rgba('red', 0.95); c.textAlign = 'right'; c.textBaseline = 'alphabetic'; c.fillText('loss: nan', 290, 18);
  return reg(11, [cx, cy, 22]);
}
function miniEye(c: CanvasRenderingContext2D) {
  // shinigami eyes: shallow heads scattered, deep heads locked on one token (the induction diagonal in the iris)
  c.fillStyle = '#0B0607'; c.fillRect(0, 0, 300, 170);
  for (let r = 0; r < 6; r++) for (let k = 0; k < 18; k++) {
    const deep = r >= 3;
    const a = deep ? 0.6 : (hash(r, k, 2) - 0.5) * 3;
    c.save(); c.translate(14 + k * 16, 16 + r * 14); c.rotate(a);
    c.strokeStyle = deep ? 'rgba(255,59,59,0.85)' : 'rgba(255,59,59,0.35)'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(-5, 0); c.lineTo(5, 0); c.stroke(); c.restore();
  }
  c.strokeStyle = rgba('bone', 0.45); c.lineWidth = 1;
  c.beginPath(); c.moveTo(60, 138); c.quadraticCurveTo(150, 92, 240, 138); c.quadraticCurveTo(150, 184, 60, 138); c.stroke();
  c.beginPath(); c.arc(150, 138, 22, 0, Math.PI * 2); c.stroke();
  for (let i = 0; i < 5; i++) { c.fillStyle = ink(0.9); c.fillRect(140 + i * 4, 126 + i * 5, 3, 3); }
  c.font = font(F.serif(500, true), 14); c.fillStyle = 'rgba(255,59,59,0.95)'; c.textAlign = 'right'; c.textBaseline = 'alphabetic'; c.fillText('shinigami eyes', 292, 162);
  return reg(15, [106, 138, 24]);
}

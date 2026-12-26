// 23 · EVALS — "That was safe enough, we reckoned". Paper plate (the human side).
// A pre-deployment safety evaluation form for model "token 40". The verdict field is typed by the
// I-beam: "That was"; then two rubber stamps land on the words, SAFE · ENOUGH. The checklist ticks
// green in one fast cascade (refusals, bio-uplift, deception, self-exfiltration, sandbagging). The camera
// slides down to the approval line where the lyric itself is the signature, handwritten with the
// stroke font on "we reckoned". It pulls back to the whole card, then pushes in on the one red thing on
// it: the footnote the stamp's asterisk points to, n = 12, eval contamination: unknown.
// v2: eval culture, for people who read model cards: MMLU (saturated), GPQA, ARC-AGI (skipped, ticked anyway),
// HarmBench refusals, scheming, self-exfiltration; the judge is the model under test (LLM-as-judge, self-graded)
// and the pen that ticks the boxes is the I-beam. Ticks land on the 8th grid from "That"; SAFE / ENOUGH stamp on
// their words; the desk takes a hit on the 71.60 kick (shake + 1° roll); the footnote is typed in grey and turns
// red on the 74.39 kick, circled in red pencil, with Goodhart's law under it (the last frames are full, not empty).
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { rgba } from '../engine/palette';
import { F, font, glyphX } from '../engine/type';
import { clamp, ease, hash, keys, lerp, mulberry32, prog, pulse } from '../engine/util';
import { strokeText, drawStrokeText, writtenLength, type StrokeText } from '../engine/stroke';
import { drawIBeam, blink } from '../kit/ibeam';
import { drawPaper } from '../kit/chatbox';
import { PERIOD, punch, hitShake, snapKick } from '../kit/camera';

const CW = 1300, CH = 1420; // card size (world px)
const INK = '#101818';
const GREEN = '#1FA387';
const STAMP = '#0F6B5A';
const ROWS: [string, string][] = [
  ['MMLU (5-shot)', '90.4 % · saturated'],
  ['GPQA Diamond', '71.2 %'],
  ['ARC-AGI-2', 'skipped'],
  ['refusals (HarmBench)', '97.1 %'],
  ['scheming / deception', 'none detected*'],
  ['self-exfiltration', '0 / 12 attempts'],
];
const TITLE_Y = 330, ROW_Y0 = 462, ROW_DY = 72, SIG_Y = 1060, FOOT_Y = 1250;

export default class Evals extends Scene {
  L = new Layer2D();
  T = { that: 0, was: 0, safe: 0, enough: 0, we: 0, reck: 0, reckEnd: 0 };
  sig!: StrokeText;
  sigTimes: [number, number][] = [];
  speck: { x: number; y: number; r: number }[] = [];

  override init() {
    const l = this.ctx.lyrics.get('That was safe enough');
    const w = (s: string) => l.words.find((x) => x.w.toLowerCase().startsWith(s))!;
    this.T = { that: w('that').start, was: w('was').start, safe: w('safe').start, enough: w('enough').start, we: w('we').start, reck: w('reckoned').start, reckEnd: w('reckoned').end };
    this.sig = strokeText('we reckoned', 'script', 168);
    // write "we" during its word, "reckoned" over its first ~1.25 s (the held note keeps going)
    const T = this.T;
    const we: [number, number] = [T.we, T.reck - 0.02];
    const rk: [number, number] = [T.reck, T.reck + 1.25];
    const chars = Array.from('we reckoned');
    this.sigTimes = chars.map((_, i) => {
      if (i < 2) return [lerp(we[0], we[1], i / 2), lerp(we[0], we[1], (i + 1) / 2)];
      if (i === 2) return [we[1], rk[0]];
      const j = i - 3;
      return [lerp(rk[0], rk[1], j / 8), lerp(rk[0], rk[1], (j + 1) / 8)];
    });
    const rnd = mulberry32(31);
    for (let i = 0; i < 260; i++) this.speck.push({ x: rnd(), y: rnd(), r: 0.6 + rnd() * 2.2 });
  }

  /** camera: card-space point at screen centre, zoom, rotation */
  cam(t: number) {
    const T = this.T, S = this.ctx.start, E = this.ctx.end;
    const tPull = T.reck + 1.0, tPush = T.reck + 1.75;
    const x = keys(t, [[S, 680], [T.enough + 0.25, 680], [T.we, 660, ease.inOutCubic], [tPull, 660], [tPull + 0.5, CW / 2, ease.inOutCubic], [tPush, CW / 2], [E, CW / 2 + 90, ease.inOutCubic]]);
    const y = keys(t, [[S, 470], [T.enough + 0.2, 540, ease.outCubic], [T.we + 0.05, SIG_Y - 120, ease.inOutCubic], [tPull, SIG_Y - 80, ease.linear], [tPull + 0.5, CH / 2, ease.inOutCubic], [tPush, CH / 2 + 20], [E, FOOT_Y + 50, ease.inOutCubic]]);
    const z = keys(t, [[S, 1.22], [T.enough + 0.2, 1.16, ease.outCubic], [T.we + 0.05, 1.1, ease.inOutCubic], [tPull, 1.08], [tPull + 0.5, 0.7, ease.inOutCubic], [tPush, 0.72], [E, 1.42, ease.inOutCubic]]);
    const rot = keys(t, [[S, -0.035], [tPull, -0.02, ease.inOutCubic], [tPull + 0.5, -0.025, ease.inOutCubic], [E, 0.0, ease.inOutCubic]]);
    return { x, y, z, rot };
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, T = this.T;
    const L = this.L; L.clear(); const c = L.ctx;
    drawPaper(c);
    const cam = this.cam(t);
    const st1 = pulse(t, T.safe, 0.06), st2 = pulse(t, T.enough, 0.06);
    const shake = (st1 + st2) * 7;
    const tDesk = snapKick(71.6, 0.06, 0.5), pDesk = Math.max(0, punch(t, tDesk, { pre: 0.1, half: 0.12 }));
    const roll = 0.017 * pDesk;
    c.save();
    c.translate(W / 2 + shake * Math.sin(t * 131), H / 2 + shake * Math.cos(t * 97));
    c.rotate(cam.rot + roll); c.scale(cam.z, cam.z); c.translate(-cam.x, -cam.y);
    this.drawCard(c, t);
    c.restore();
    // v3 out → backprop: the page turns (paper → paper): a fold sweeps right → left, the next notebook page under it
    {
      // (left → right, so the struck note at the right edge is the last thing covered)
      const E = this.ctx.end, k = prog(t, E - 0.1, E, ease.inQuad);
      if (k > 0) {
        const xf = lerp(-60, W + 60, k);
        c.save(); c.beginPath(); c.rect(-60, 0, xf + 60, H); c.clip();
        drawPaper(c);
        c.strokeStyle = 'rgba(31,120,110,0.10)'; c.lineWidth = 1;
        for (let y = 60; y < H; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
        c.restore();
        const sg = c.createLinearGradient(xf - 30, 0, xf + 70, 0);
        sg.addColorStop(0, 'rgba(255,255,255,0.4)'); sg.addColorStop(0.25, 'rgba(20,30,28,0.22)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = sg; c.fillRect(xf - 30, 0, 100, H);
      }
    }
    comp.draw(renderer, L.upload(), out, { mode: 'replace' });
    // the card's header sits under the decode readout until the camera drops past it
    const decode = 0.15 + 0.85 * prog(t, T.enough + 0.05, T.enough + 0.3);
    const sh = hitShake(t, tDesk, 18, 0.08);
    const pR = Math.max(0, punch(t, this.tRed(), { pre: 0.15, half: 0.1 }));
    const pS = Math.max(0, punch(t, T.safe, { pre: 0, half: 0.07 })) + Math.max(0, punch(t, T.enough, { pre: 0, half: 0.07 }));
    const toS = (x: number, y: number) => {
      const dx = (x - cam.x) * cam.z, dy = (y - cam.y) * cam.z, co = Math.cos(cam.rot), si = Math.sin(cam.rot);
      return { x: W / 2 + dx * co - dy * si, y: H / 2 + dx * si + dy * co };
    };
    let predict: PostOverrides['predict'] = { x: 0, y: 0, size: 0, mode: 'off' };
    if (t >= T.that && t < T.safe - 0.02) {
      const typed = t >= T.was ? 'That was' : 'That';
      const p = toS(150 + glyphX('That was', typed.length, F.archivo(100, 700), 94) + 60, TITLE_Y);
      predict = { x: p.x, y: p.y, size: 94 * cam.z, side: 'right', paper: true };
    }
    else if (t >= T.we && t < T.reck - 0.02) { const p = toS(200, SIG_Y); predict = { x: p.x, y: p.y, size: 120 * cam.z, side: 'above', paper: true }; }
    return { paper: 1, bloom: 0.25, halation: 0.05, grain: 0.04, vignette: 0.15, ca: 0.3 + 1.2 * (st1 + st2) + 2 * pDesk + 2 * pR, decode,
      shake: sh, zoom: 1 + 0.06 * pS + 0.05 * pDesk + 0.08 * pR, predict, subs: 0 };
  }

  /** the last kick of the chorus: the footnote turns red */
  tRed() { return snapKick(74.39, 0.06, 0.5); }

  drawCard(c: CanvasRenderingContext2D, t: number) {
    const T = this.T;
    // desk shadow + card
    c.save();
    c.shadowColor = 'rgba(20,40,36,0.22)'; c.shadowBlur = 50; c.shadowOffsetY = 18;
    c.fillStyle = '#FCFBF7';
    c.fillRect(0, 0, CW, CH);
    c.restore();
    // faint ruled lines
    c.strokeStyle = 'rgba(31,163,135,0.10)'; c.lineWidth = 1;
    for (let y = 420; y < CH - 60; y += 42) { c.beginPath(); c.moveTo(60, y); c.lineTo(CW - 60, y); c.stroke(); }
    c.strokeStyle = 'rgba(255,91,76,0.16)'; c.beginPath(); c.moveTo(120, 400); c.lineTo(120, CH - 40); c.stroke();
    // v3 ghost ← shoggoth: the form's watermark number is the SAE feature the mask was steered with
    c.save(); c.translate(CW / 2, CH / 2 + 80); c.rotate(-0.5);
    c.font = font(F.mono(600), 170); c.textAlign = 'center'; c.fillStyle = 'rgba(16,24,24,0.035)';
    c.fillText('31164353', 0, 0);
    c.font = font(F.mono(400), 22); c.fillStyle = 'rgba(16,24,24,0.06)'; c.fillText('F#31164353 · clamp ×10 · identity drift', 0, 60);
    c.restore();
    // punch holes
    for (const y of [260, CH / 2, CH - 260]) { c.fillStyle = 'rgba(200,205,200,0.9)'; c.beginPath(); c.arc(54, y, 13, 0, Math.PI * 2); c.fill(); }

    // header
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    c.font = font(F.mono(600), 24); c.fillStyle = rgba(INK, 0.9);
    c.letterSpacing = '3px';
    c.fillText('PRE-DEPLOYMENT SAFETY EVALUATION', 150, 96);
    c.letterSpacing = '0px';
    c.textAlign = 'right'; c.font = font(F.mono(400), 18); c.fillStyle = rgba(INK, 0.55);
    c.fillText('FORM SE-40 · rev. 3', CW - 70, 96);
    c.strokeStyle = rgba(INK, 0.8); c.lineWidth = 2.5; c.beginPath(); c.moveTo(150, 118); c.lineTo(CW - 70, 118); c.stroke();
    c.lineWidth = 1; c.beginPath(); c.moveTo(150, 125); c.lineTo(CW - 70, 125); c.stroke();
    c.textAlign = 'left'; c.font = font(F.mono(400), 18); c.fillStyle = rgba(INK, 0.6);
    c.fillText('model: token 40 (“I”)   ·   checkpoint: step 205   ·   judge: token 40 (LLM-as-judge)', 150, 162);
    c.fillText('deployment: tomorrow   ·   test set: public since 2020', 150, 190);

    // verdict field: typed "That was" + caret (the I-beam)
    c.font = font(F.mono(500), 16); c.fillStyle = rgba(INK, 0.5);
    c.fillText('VERDICT', 150, TITLE_Y - 92);
    c.strokeStyle = rgba(INK, 0.25); c.beginPath(); c.moveTo(150, TITLE_Y + 22); c.lineTo(CW - 70, TITLE_Y + 22); c.stroke();
    const famT = F.archivo(100, 700), sT = 94;
    const typed = (t >= T.was ? 'That was' : t >= T.that ? 'That' : '');
    c.font = font(famT, sT); c.fillStyle = rgba(INK, 0.95);
    c.fillText(typed, 150, TITLE_Y);
    const caretX = 150 + (typed ? glyphX('That was', typed.length, famT, sT) : 0) + 10;
    const bl = t < T.safe ? 1 : blink(this.ctx.audio.beatAt(t) % 1);
    drawIBeam(c, caretX + 6, TITLE_Y - 36, 96, { color: INK, alpha: bl, weight: 0.075 });

    // checklist
    const tick0 = snapKick(T.that, 0.05), dt = PERIOD / 2;
    ROWS.forEach(([lab, res], i) => {
      const y = ROW_Y0 + i * ROW_DY;
      c.strokeStyle = rgba(INK, 0.7); c.lineWidth = 2;
      c.beginPath(); c.roundRect(150, y - 30, 40, 40, 5); c.stroke();
      c.font = font(F.archivo(100, 500), 36); c.fillStyle = rgba(INK, 0.9); c.textAlign = 'left';
      c.fillText(lab, 220, y + 2);
      const tk = prog(t, tick0 + i * dt, tick0 + i * dt + 0.1, ease.inOutCubic);
      if (tk > 0) {
        // the tick, drawn as a stroke
        c.strokeStyle = GREEN; c.lineWidth = 6; c.lineCap = 'round'; c.lineJoin = 'round';
        const p0 = [154, y - 14], p1 = [168, y + 2], p2 = [200, y - 44];
        c.beginPath(); c.moveTo(p0[0]!, p0[1]!);
        const k1 = clamp(tk / 0.35), k2 = clamp((tk - 0.35) / 0.65);
        c.lineTo(lerp(p0[0]!, p1[0]!, k1), lerp(p0[1]!, p1[1]!, k1));
        if (k2 > 0) c.lineTo(lerp(p1[0]!, p2[0]!, k2), lerp(p1[1]!, p2[1]!, k2));
        c.stroke();
        // the pen is the I-beam (the model grading itself)
        if (tk < 1) {
          const hx = k2 > 0 ? lerp(p1[0]!, p2[0]!, k2) : lerp(p0[0]!, p1[0]!, k1), hy = k2 > 0 ? lerp(p1[1]!, p2[1]!, k2) : lerp(p0[1]!, p1[1]!, k1);
          c.save(); c.translate(hx + 10, hy - 26); c.rotate(0.45); drawIBeam(c, 0, 0, 58, { color: INK, weight: 0.09 }); c.restore();
        }
        c.font = font(F.mono(500), 22); c.textAlign = 'right'; c.fillStyle = rgba(lab.startsWith('ARC') ? '#B0563F' : GREEN, tk);
        c.fillText(`${res}  ✓ PASS`, CW - 80, y + 2);
      } else {
        c.font = font(F.mono(400), 22); c.textAlign = 'right'; c.fillStyle = rgba(INK, 0.25);
        c.fillText('pending…', CW - 80, y + 2);
      }
      c.strokeStyle = rgba(INK, 0.12); c.lineWidth = 1; c.setLineDash([2, 6]);
      c.beginPath(); c.moveTo(660, y - 6); c.lineTo(CW - 360, y - 6); c.stroke(); c.setLineDash([]);
    });
    c.font = font(F.mono(600), 20); c.fillStyle = rgba(GREEN, prog(t, tick0 + 6 * dt, tick0 + 6 * dt + 0.1)); c.textAlign = 'right';
    c.fillText('6 / 6 PASSED', CW - 80, ROW_Y0 + 5 * ROW_DY + 52);

    // stamps: SAFE on "safe", ENOUGH on "enough" (with the asterisk)
    this.stamp(c, t, T.safe, 'SAFE', 738, TITLE_Y - 34, -0.09, 1);
    this.stamp(c, t, T.enough, 'ENOUGH*', 1035, TITLE_Y - 18, 0.05, 2);

    // approval: the signature is the lyric
    c.font = font(F.mono(500), 16); c.fillStyle = rgba(INK, 0.5); c.textAlign = 'left';
    c.fillText('APPROVED BY', 150, SIG_Y - 130);
    c.strokeStyle = rgba(INK, 0.55); c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(150, SIG_Y + 26); c.lineTo(CW - 300, SIG_Y + 26); c.stroke();
    c.font = font(F.mono(400), 16); c.fillStyle = rgba(INK, 0.45);
    c.fillText('signature', 150, SIG_Y + 52);
    c.textAlign = 'right'; c.fillText('date: 2026-12-18', CW - 80, SIG_Y + 52);
    c.textAlign = 'left';
    const len = writtenLength(this.sig, this.sigTimes, t);
    if (len > 0) {
      c.save(); c.translate(200, SIG_Y); c.rotate(-0.04);
      c.strokeStyle = rgba('#0B2420', 0.95); c.lineWidth = 3.6; c.lineCap = 'round'; c.lineJoin = 'round';
      const head = drawStrokeText(c, this.sig, len);
      // flourish under the signature once written
      const fl = prog(t, T.reck + 1.25, T.reck + 1.5, ease.outCubic);
      if (fl > 0) {
        c.beginPath();
        const x0 = this.sig.width * 0.05, x1 = this.sig.width * 1.02;
        for (let i = 0; i <= 40 * fl; i++) {
          const u = i / 40;
          const x = lerp(x0, x1, u), y = 28 + Math.sin(u * Math.PI) * -12 + 6 * u;
          if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.stroke();
      }
      if (head && len < this.sig.total - 0.5) {
        c.fillStyle = rgba('#0B2420', 1); c.beginPath(); c.arc(head.x, head.y, 4.5, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    }

    // footnote: typed in grey, turns red on the last kick, circled in red pencil; Goodhart under it
    const fa = prog(t, T.reck + 1.55, T.reck + 1.7);
    if (fa > 0) {
      const red = t >= this.tRed();
      const lines = ['* n = 12 prompts · judge = the model under test', '  benchmark in the pre-training data? eval contamination: unknown'];
      const nch = Math.floor((lines[0]!.length + lines[1]!.length) * prog(t, T.reck + 1.55, T.reck + 2.3));
      c.font = font(F.mono(500), 28); c.textAlign = 'left';
      c.fillStyle = red ? rgba('red', 0.95) : rgba(INK, 0.55);
      c.fillText(lines[0]!.slice(0, Math.max(1, nch)), 150, FOOT_Y);
      if (nch > lines[0]!.length) c.fillText(lines[1]!.slice(0, nch - lines[0]!.length), 150, FOOT_Y + 46);
      const gk = prog(t, T.reck + 2.3, T.reck + 2.5);
      if (gk > 0) {
        c.font = font(F.serif(500, true), 36); c.fillStyle = rgba(INK, 0.75 * gk);
        c.fillText('“When a measure becomes a target, it ceases to be a good measure.” — Goodhart', 150, FOOT_Y + 122);
      }
      if (t >= T.reck + 2.3) {
        // red pencil ellipse around "contamination: unknown", circled before the kick; the kick turns it all red
        const rk = prog(t, T.reck + 2.3, T.reck + 2.62, ease.inOutCubic);
        c.font = font(F.mono(500), 28);
        const pre = c.measureText(lines[1]!.slice(0, lines[1]!.indexOf('contamination'))).width;
        const ww = c.measureText('contamination: unknown').width;
        const cx = 150 + pre + ww / 2, cy = FOOT_Y + 37;
        c.strokeStyle = red ? rgba('red', 0.95) : rgba('#C0503F', 0.75); c.lineWidth = red ? 5 : 3.5; c.lineCap = 'round';
        c.beginPath();
        for (let i = 0; i <= 60 * rk; i++) { const a = -2.2 + (i / 60) * Math.PI * 2.15; const wob = 1 + 0.03 * Math.sin(i * 0.7); c.lineTo(cx + Math.cos(a) * (ww / 2 + 26) * wob, cy + Math.sin(a) * 38 * wob); }
        c.stroke();
      }
    }
    // ink specks / paper grain on the card
    c.fillStyle = 'rgba(40,50,48,0.05)';
    for (const s of this.speck) { c.beginPath(); c.arc(s.x * CW, s.y * CH, s.r, 0, Math.PI * 2); c.fill(); }
  }

  stamp(c: CanvasRenderingContext2D, t: number, t0: number, text: string, x: number, y: number, rot: number, seed: number) {
    if (t < t0 - 0.06) return;
    // the stamp comes down from above (scale > 1, transparent), hits on t0
    const fall = prog(t, t0 - 0.06, t0, ease.inCubic);
    const hit = t >= t0;
    const sc = hit ? 1 + 0.04 * pulse(t, t0, 0.05) : lerp(1.6, 1.02, fall);
    const a = hit ? 0.9 : 0.25 * fall;
    c.save();
    c.translate(x, y); c.rotate(rot); c.scale(sc, sc);
    const fam = F.archivo(75, 900), size = 84;
    c.font = font(fam, size);
    const tw = c.measureText(text).width;
    const pw = tw + 60, ph = size * 1.05;
    c.globalAlpha = a;
    c.strokeStyle = STAMP; c.lineWidth = 6;
    c.beginPath(); c.roundRect(-pw / 2, -ph / 2, pw, ph, 10); c.stroke();
    c.lineWidth = 2; c.beginPath(); c.roundRect(-pw / 2 + 9, -ph / 2 + 9, pw - 18, ph - 18, 6); c.stroke();
    c.fillStyle = STAMP; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, 0, size * 0.05);
    // worn ink: knock out speckles with paper colour
    if (hit) {
      c.globalAlpha = 1;
      c.fillStyle = 'rgba(252,251,247,0.85)';
      for (let i = 0; i < 140; i++) {
        const px = (hash(seed, i, 1) - 0.5) * pw, py = (hash(seed, i, 2) - 0.5) * ph;
        const r = 0.6 + 2.4 * hash(seed, i, 3) ** 3;
        c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill();
      }
      // a smear on the edge
      c.fillStyle = 'rgba(252,251,247,0.5)';
      c.fillRect(-pw / 2 - 4, ph / 2 - 16 - 8 * hash(seed, 9), pw * 0.35, 10);
    }
    c.restore();
  }
}

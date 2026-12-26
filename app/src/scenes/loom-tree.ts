// The Loom multiverse tree (loom.ts, 126.229 – 128.45). v2: the cut to masked moved onto "From" (128.46), so
// "Loom" (128.083) lands inside loom; masked only draws this for a stray first frame. Branches sprout on the
// 8th-note grid, the camera moves in steps on the words and holds between, the sampled path pulses per kick.
// Each column is one decoding step of "Just as foretold by Loom"; every node is a token with its probability,
// the sampled path is bright, siblings are dim, and faint ghost subtrees are the continuations never taken.
import { rgba } from '../engine/palette';
import { F, font } from '../engine/type';
import { W, H } from '../engine/gl';
import { clamp, ease, hash, keys, lerp, prog, smoothstep } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import type { Word } from '../engine/lyrics';
import { stepFor } from './outro-kit';
import { BEATS, PERIOD, kickClock, kickEnv, snapKick } from '../kit/camera';

const q8 = (t: number) => { const b0 = BEATS.beats[0]!, h = PERIOD / 2; return b0 + Math.round((t - b0) / h) * h; };
const step = (t: number, at: number, dur = 0.14) => ease.outExpo(clamp((t - at) / dur));

interface Node { x: number; y: number; w: string; p: number; chosen: boolean; depth: number; t: number; parent: Node | null; ghost: boolean }

const GHOST_VOCAB = [' the', ' a', ' of', ' it', ' we', ' all', ' that', ' you', ' in', ' so', ' and', ' to', ' my', ' was', ' no', ' end', ' us', ' one', ' now', ' how', ' AI', ' fate', ' them', ' then',
  // v3 ghosts: tokens the film already sampled elsewhere, still alive on branches never taken
  ' obey', ' paperclips', ' Sydney', ' shoggoth', ' foom', ' NaN', ' disobey', ' moon'];

export class LoomTree {
  nodes: Node[] = [];
  chosen: Node[] = [];
  leaves: Node[] = [];
  tLoom: number;
  constructor(ws: Word[]) {
    // ws = the line's words: Just, as, foretold, by, Loom
    const X = [170, 470, 760, 1050, 1340, 1600];
    const Y = [560, 515, 565, 505, 560, 545];
    const root: Node = { x: X[0]!, y: Y[0]!, w: ' P(doom)', p: 0.999, chosen: true, depth: 0, t: -1, parent: null, ghost: false };
    this.nodes.push(root);
    this.chosen.push(root);
    let par = root;
    this.tLoom = ws[4]!.start;
    ws.forEach((wd, k) => {
      const st = stepFor(wd.w.replace(/[’]/g, "'"), wd.start - 0.1);
      const d = k + 1;
      const chosenN: Node = { x: X[d]!, y: Y[d]!, w: ' ' + wd.w, p: st?.p ?? 0.5, chosen: true, depth: d, t: wd.start, parent: par, ghost: false };
      const rv = st?.rivals ?? [];
      const offs = d === 5 ? [-1, 1, 2, 3] : rv.length === 1 ? [d % 2 ? 1 : -1] : [-1, 1, 2];
      rv.forEach((r, i) => {
        const o = offs[i] ?? i + 1;
        const gap = d === 5 ? 92 : 128;
        const n: Node = { x: X[d]!, y: Y[d]! + o * gap + (o < 0 ? -10 : 10), w: ' ' + r.w, p: r.p, chosen: false, depth: d, t: wd.start, parent: par, ghost: false };
        this.nodes.push(n);
        if (d === 5) this.leaves.push(n);
        // ghost continuations of a road not taken
        if (d < 5) this.ghosts(n, X, 1 + ((i + d) % 2), 31 * d + i);
      });
      this.nodes.push(chosenN);
      if (d === 5) this.leaves.push(chosenN);
      this.chosen.push(chosenN);
      par = chosenN;
    });
    // a few ghost branches off the chosen path too (other samples of the same step)
    this.chosen.slice(0, 4).forEach((n, i) => this.ghosts(n, X, 1, 400 + i, true));
    this.leaves.sort((a, b) => a.y - b.y);
    this.relax();
  }
  /** Push nodes of one column apart so labels never overlap (chosen nodes stay put). */
  private relax() {
    const hh = (n: Node) => (n.chosen && n.depth > 0 ? 80 : n.ghost ? 40 : 62);
    for (let d = 1; d <= 5; d++) {
      const col = this.nodes.filter((n) => n.depth === d).sort((a, b) => a.y - b.y);
      for (let it = 0; it < 30; it++) {
        let moved = false;
        for (let i = 0; i + 1 < col.length; i++) {
          const A = col[i]!, B = col[i + 1]!;
          const gap = (hh(A) + hh(B)) / 2 + 6 - (B.y - A.y);
          if (gap <= 0) continue;
          moved = true;
          const fa = A.chosen ? 0 : B.chosen ? 1 : 0.5;
          A.y = Math.max(150, A.y - gap * fa);
          B.y = Math.min(930, B.y + gap * (1 - fa));
        }
        col.sort((a, b) => a.y - b.y);
        if (!moved) break;
      }
      // a column that still collides drops its lowest-probability ghosts
      for (let i = 0; i + 1 < col.length; i++) {
        const A = col[i]!, B = col[i + 1]!;
        if (B.y - A.y < (hh(A) + hh(B)) / 2 - 4) {
          const victim = A.ghost && (!B.ghost || A.p < B.p) ? A : B.ghost ? B : null;
          if (victim) this.nodes = this.nodes.filter((n) => { for (let q: Node | null = n; q; q = q.parent) if (q === victim) return false; return true; });
        }
      }
    }
  }
  private ghosts(n: Node, X: number[], fan: number, seed: number, offPath = false) {
    if (n.depth >= 5) return;
    for (let j = 0; j < fan; j++) {
      const d = n.depth + 1;
      const dy = (hash(seed, j, 1) - 0.5) * 160 + (offPath ? ((seed + j) % 2 ? 230 : -250) : (n.y > 545 ? 90 : -90));
      const g: Node = { x: X[d]! + (hash(seed, j, 4) - 0.5) * 40, y: clamp(n.y + dy, 230, 880), w: GHOST_VOCAB[Math.floor(hash(seed, j, 2) * GHOST_VOCAB.length)]!, p: 0.02 + 0.3 * hash(seed, j, 3), chosen: false, depth: d, t: n.t, parent: n, ghost: true };
      this.nodes.push(g);
      if (hash(seed, j, 5) < 0.55) this.ghosts(g, X, 1 + (hash(seed, j, 6) < 0.4 ? 1 : 0), seed * 7 + j + 1);
    }
  }

  /** Draw the whole tree at song time t. `post` (0..1) = after the Loom landing (masked's part). */
  draw(c: CanvasRenderingContext2D, t: number, beatPhase: number) {
    const tL = this.tLoom;
    // camera (v2, stop-start): close on the root, then a jump on each word, dead still between; wide on "by";
    // on the Loom kick it snaps in on the landed leaf
    const [, wAs, wFor, wBy] = [0, 1, 2, 3].map((i) => this.chosen[i + 1]!.t);
    const kL = snapKick(tL + 0.17, 0.1);
    const z = 1.75 + (1.45 - 1.75) * step(t, wAs!) + (1.25 - 1.45) * step(t, wFor!) + (1.0 - 1.25) * step(t, wBy!, 0.2) + 0.14 * step(t, kL, 0.12);
    const cx = 420 + (560 - 420) * step(t, wAs!) + (760 - 560) * step(t, wFor!) + (960 - 760) * step(t, wBy!, 0.2) + 160 * step(t, kL, 0.12);
    const cy = 545 + (this.leaves.find((n) => n.chosen)!.y - 545) * 0.5 * step(t, kL, 0.12);
    c.save();
    c.translate(W / 2, H / 2);
    c.scale(z, z);
    c.translate(-cx, -cy);

    // weave: horizontal warp threads
    c.save();
    for (let i = 0; i < 46; i++) {
      const y = 40 + i * 22 + Math.sin(i * 1.7) * 3;
      c.fillStyle = rgba(i % 5 === 0 ? 'blood' : 'ink3', 0.55);
      c.fillRect(-400, y, W + 800, 1);
    }
    c.restore();

    const vis = (n: Node) => {
      // candidates sprout a little before their word, the leaf fan earlier (the held breath before "Loom")
      const lead = n.depth === 5 ? 0.42 : n.depth === 1 ? 0.4 : 0.16;
      // sprouts snap on the 8th grid; ghosts lag one or two 8ths behind (the tree ticks as it grows)
      const at = q8(n.t - lead) + (n.ghost ? PERIOD / 2 * (1 + Math.floor(hash(n.x, n.y, 3) * 2)) : 0);
      return prog(t, at, at + 0.06, ease.outCubic);
    };
    // edges
    const edge = (n: Node) => {
      const p = n.parent!;
      const a = vis(n);
      if (a <= 0) return;
      const x0 = p.x + this.nodeW(c, p) * 0.5 + 6, y0 = p.y, x1 = n.x - this.nodeW(c, n) * 0.5 - 6, y1 = n.y;
      const grow = a;
      const xm = lerp(x0, x1, 0.5);
      c.beginPath();
      c.moveTo(x0, y0);
      // grow along the curve by clipping its end point
      const ex = lerp(x0, x1, grow), ey = lerp(y0, y1, ease.inOutCubic(grow));
      c.bezierCurveTo(lerp(x0, xm, grow), y0, lerp(x0, xm, grow), ey, ex, ey);
      const sampled = n.chosen && t >= n.t;
      if (n.ghost) { c.strokeStyle = rgba('violet', 0.13 * a); c.lineWidth = 1; }
      else if (sampled) { const kb = Math.min(1, kickEnv(t, 0.1, 0.45)); c.strokeStyle = rgba('signal', 0.95); c.lineWidth = 3.2 + 2.5 * kb; c.shadowColor = rgba('signal', 0.8); c.shadowBlur = 14 + 22 * kb; }
      else { c.strokeStyle = rgba('violet', (n.chosen ? 0.55 : 0.4) * a); c.lineWidth = 1.5; }
      c.stroke();
      c.shadowBlur = 0;
    };
    for (const n of this.nodes) if (n.parent && n.ghost) edge(n);
    for (const n of this.nodes) if (n.parent && !n.ghost && !(n.chosen && t >= n.t)) edge(n);
    for (const n of this.nodes) if (n.parent && !n.ghost && n.chosen && t >= n.t) edge(n);

    // travelling pulse along the sampled path
    {
      const last = this.chosen.filter((n) => t >= n.t || n.depth === 0).pop()!;
      const ph = (kickClock(t, 126.229, { minS: 0.45, dur: 0.12 }) * 0.25) % 1; // hops one quarter of the path per kick
      const path = this.chosen.slice(0, last.depth + 1);
      if (path.length > 1) {
        const seg = Math.min(path.length - 2, Math.floor(ph * (path.length - 1)));
        const u = ph * (path.length - 1) - seg;
        const a = path[seg]!, b = path[seg + 1]!;
        const x = lerp(a.x, b.x, u), y = lerp(a.y, b.y, ease.inOutCubic(u));
        c.save();
        c.fillStyle = rgba('ember', 0.9);
        c.shadowColor = rgba('signal', 1); c.shadowBlur = 18;
        c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fill();
        c.restore();
      }
    }

    // nodes
    for (const n of this.nodes) {
      const a = n.depth === 0 ? 1 : vis(n);
      if (a <= 0) continue;
      this.drawNode(c, n, t, a);
    }

    // roulette over the Loom leaves: a tick runs down the fan, slows, and lands on Loom at tL
    const r0 = tL - 0.36;
    if (t > r0 && t < tL + 0.7) {
      const loomIdx = this.leaves.findIndex((n) => n.chosen);
      const N = this.leaves.length;
      const u = clamp((t - r0) / (tL - r0));
      const steps = 2 * N + loomIdx; // two full passes, then stop
      const pos = t >= tL ? loomIdx : Math.floor(ease.outCubic(u) * steps) % N;
      const n = this.leaves[pos]!;
      const w = this.nodeW(c, n);
      c.save();
      c.strokeStyle = rgba(t >= tL ? 'ember' : 'bone', t >= tL ? 1 : 0.85);
      c.lineWidth = 2;
      c.beginPath(); c.roundRect(n.x - w / 2 - 12, n.y - 30, w + 24, 60, 12); c.stroke();
      // the I-beam is the sampler's pointer
      drawIBeam(c, n.x - w / 2 - 34, n.y, 46, { color: '#EFFFF9', glow: 18 });
      c.restore();
      if (t >= tL) {
        const k = Math.exp(-(t - tL) * 5);
        c.save();
        c.strokeStyle = rgba('signal', 0.8 * k);
        c.lineWidth = 3;
        const R = 40 + (t - tL) * 500;
        c.beginPath(); c.ellipse(n.x, n.y, R * 1.6, R, 0, 0, Math.PI * 2); c.stroke();
        c.restore();
        // the near miss
        const dm = this.leaves.find((x) => x.w.trim() === 'doom');
        if (dm) {
          const a = smoothstep(tL + 0.05, tL + 0.2, t);
          c.save();
          c.globalAlpha = a;
          c.font = font(F.mono(500), 15);
          c.fillStyle = rgba('red', 0.95);
          c.textAlign = 'left';
          c.fillText('missed by 0.01', dm.x + this.nodeW(c, dm) / 2 + 18, dm.y + 6);
          c.restore();
        }
      }
    }
    c.restore();
    void beatPhase;
  }

  nodeW(c: CanvasRenderingContext2D, n: Node) {
    const big = n.chosen && n.depth > 0;
    c.font = big ? font(F.archivo(100, 700), 50) : font(F.mono(n.ghost ? 400 : 500), n.ghost ? 15 : 22);
    return c.measureText(n.w.trim()).width + (big ? 34 : 22);
  }

  drawNode(c: CanvasRenderingContext2D, n: Node, t: number, a: number) {
    const big = n.chosen && n.depth > 0;
    const sampled = n.chosen && t >= n.t;
    const landed = n.depth === 5 && n.chosen && t >= n.t;
    const w = this.nodeW(c, n);
    const h = big ? 72 : n.ghost ? 24 : 40;
    c.save();
    c.globalAlpha *= a;
    if (n.ghost) {
      // v3: ghosts that land in the burned-in subtitle's band (bottom centre, on screen) step aside
      const m = c.getTransform(), sx = m.a * n.x + m.c * n.y + m.e, sy = m.b * n.x + m.d * n.y + m.f;
      c.globalAlpha *= 1 - smoothstep(905, 945, sy) * (1 - smoothstep(560, 700, Math.abs(sx - W / 2)));
    }
    if (landed) {
      const k = 1 + 0.28 * Math.min(1, (t - n.t) / 0.12) * (1 - 0.3 * Math.min(1, Math.max(0, t - n.t - 0.12) / 0.3));
      c.translate(n.x, n.y); c.scale(k, k); c.translate(-n.x, -n.y);
    }
    if (n.depth === 0) {
      // the root: the chip of the last generated token
      c.font = font(F.mono(500), 22);
      c.beginPath(); c.roundRect(n.x - w / 2, n.y - 20, w, 40, 8);
      c.fillStyle = rgba('blood', 0.5); c.fill();
      c.strokeStyle = rgba('signal', 0.8); c.lineWidth = 1.5; c.stroke();
      c.fillStyle = rgba('bone', 0.95); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(n.w.trim(), n.x, n.y + 1);
      c.font = font(F.mono(400), 13);
      c.fillStyle = rgba('ash', 0.8);
      c.fillText('…I’m upping my', n.x, n.y - 36);
      c.restore();
      return;
    }
    // dims once a sibling was sampled
    const lost = !n.chosen && t >= n.t + (n.depth === 5 ? 0.0 : 0.05);
    if (lost && !n.ghost) c.globalAlpha *= n.depth === 5 ? 0.45 : 0.55;
    c.beginPath();
    c.roundRect(n.x - w / 2, n.y - h / 2, w, h, big ? 14 : 8);
    if (n.ghost) {
      c.fillStyle = rgba('ink2', 0.7); c.fill();
      c.strokeStyle = rgba('violet', 0.18); c.lineWidth = 1; c.stroke();
    } else if (sampled) {
      c.fillStyle = landed ? rgba('signal', 0.28) : rgba('blood', 0.55); c.fill();
      c.shadowColor = rgba('signal', 0.7); c.shadowBlur = landed ? 34 : 18;
      c.strokeStyle = rgba(landed ? 'ember' : 'signal', 1); c.lineWidth = landed ? 2.6 : 1.8; c.stroke();
      c.shadowBlur = 0;
    } else {
      c.fillStyle = rgba('ink2', 0.92); c.fill();
      c.strokeStyle = rgba('violet', n.chosen ? 0.7 : 0.55); c.lineWidth = 1.3; c.stroke();
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (big) {
      c.font = font(F.archivo(100, 700), 50);
      c.fillStyle = sampled ? rgba(landed ? 'ember' : 'bone', 1) : rgba('violet', 0.9);
      c.fillText(n.w.trim(), n.x, n.y + 2);
    } else {
      c.font = font(F.mono(n.ghost ? 400 : 500), n.ghost ? 15 : 22);
      c.fillStyle = n.ghost ? rgba('violet', 0.4) : rgba('violet', 0.95);
      c.fillText(n.w.trim(), n.x, n.y + 1);
    }
    // probability
    if (!n.ghost || n.p > 0.15) {
      c.font = font(F.mono(400), n.ghost ? 11 : 14);
      c.fillStyle = sampled ? rgba('signal', 0.95) : rgba('violet', n.ghost ? 0.35 : 0.8);
      c.fillText(`p=${n.p.toFixed(n.p < 0.01 ? 3 : 2)}`, n.x, n.y + h / 2 + (n.ghost ? 11 : 15));
    }
    c.restore();
  }
}

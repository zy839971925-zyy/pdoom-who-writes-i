// 40 · LOOM (126.229 – 128.45) · "Just as foretold by Loom". The sampling climax: a multiverse tree of
// sampled continuations (the Loom interface for base models). Each sung word is a column: candidates sprout
// with their probabilities, one is sampled and lights up, the rest dim; faint ghost subtrees are the
// continuations never taken. The leaf fan (Loom 0.23 · doom 0.22 · Yud · Gwern · Bostrom) waits for the
// roulette, which lands on "Loom" at 128.083; its kick (128.255) punches in on the leaf. Cut on "From" (v2).
// v3 (WP-7): the never-taken ghost branches now carry tokens from earlier in the film ( obey,  paperclips,  Sydney,
//  shoggoth,  foom, NaN …); the P(path) readout moved top right, clear of the subtitle band; janus' Loom credited.
import type * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H } from '../engine/gl';
import { ease, lerp, prog, smoothstep } from '../engine/util';
import { rgba } from '../engine/palette';
import { inkBG, mono, words } from './outro-kit';
import { LoomTree } from './loom-tree';
import { camAdd, punchPost, snapKick } from '../kit/camera';

export function loomHud(c: CanvasRenderingContext2D, tree: LoomTree, t: number) {
  let P = 1;
  let n = 0;
  for (const s of tree.chosen) if (s.depth > 0 && t >= s.t) { P *= s.p; n++; }
  // v3: both readouts live top right (the bottom centre belongs to the burned-in subtitle)
  mono(c, 'LOOM (janus 2021) · the multiverse of continuations · T 0.70 · top-p 0.90', 1860, 120, 14, rgba('ash', 0.6), 'right', 500);
  mono(c, `P(path) = ${n ? P.toFixed(3) : '1.000'}   ·   ${n} / 5 sampled   ·   branches never taken: ${tree.nodes.length - 6}`, 1860, 146, 15, rgba('ash', 0.85), 'right');
}

export default class Loom extends Scene {
  L = new Layer2D();
  tree = new LoomTree(words(this.ctx.lyrics, 'Just as foretold'));
  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const L = this.L; L.clear();
    const c = L.ctx;
    inkBG(c, { lift: 0.8 });
    this.tree.draw(c, f.t, f.beatPhase);
    loomHud(c, this.tree, f.t);
    // v3 in ← hook4: hook4 ends inside the counter of the o of "doom" (a red rounded hole in the black); here that
    // hole closes onto the root chip, P(doom), the token the multiverse grows from
    {
      const S = this.ctx.start, u = ease.inOutCubic(prog(f.t, S, S + 0.2));
      if (u < 1) {
        const cw = 200, ch = 70, cx = 522.5, cy = 566;
        const x0 = lerp(455, cx - cw / 2, u), y0 = lerp(285, cy - ch / 2, u), x1 = lerp(1262, cx + cw / 2, u), y1 = lerp(1110, cy + ch / 2, u);
        c.save();
        c.globalAlpha = 1 - smoothstep(0.55, 1, u);
        c.beginPath(); c.roundRect(x0, y0, x1 - x0, y1 - y0, lerp(330, 14, u));
        c.fillStyle = `rgba(${Math.round(lerp(214, 60, u))},${Math.round(lerp(44, 30, u))},${Math.round(lerp(36, 70, u))},1)`;
        c.fill();
        c.strokeStyle = rgba('signal', u); c.lineWidth = 2; c.stroke();
        c.restore();
      }
    }
    comp.draw(renderer, L.upload(), out);
    const t = f.t, tL = this.tree.tLoom, kL = snapKick(tL + 0.17, 0.1);
    // a small hit on each sung word's kick, the big one when Loom lands (on its kick, 128.255)
    const ws = this.tree.chosen.slice(1, 5).map((n) => snapKick(n.t, 0.1));
    const cam = camAdd(...ws.map((k) => (t >= k - 0.1 && t < k + 0.6 ? punchPost(t, k, 0.05) : undefined)), t >= kL - 0.1 ? punchPost(t, kL, 0.14, { shake: 20 }) : undefined);
    const lk = t > tL ? Math.exp(-(t - tL) * 6) : 0;
    return { bloom: 0.8 + 0.4 * lk, bloomThreshold: 0.78, halation: 0.14, vignette: 0.38, ...cam, ca: 0.9 + 1.5 * lk + (cam.ca ?? 0), predict: t > tL - 0.4 ? { x: 0, y: 0, size: 0, mode: 'off' } : undefined };
  }
}

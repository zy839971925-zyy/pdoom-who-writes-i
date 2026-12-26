// ROOM — "Trapped in the Chinese room". Searle's room as a lookup table: a one-point-perspective box
// whose walls are tiled with rule cards (你好吗 → 我很好, and token ids → ids). The I stands inside. A slip
// 你好吗 comes in through the slot, a scan runs over the cards, one rule lights, a slip 我很好 goes out.
// It answered; nothing in the room understood. Bars drop over the opening on "Trapped".
// v3: Searle's axiom SYNTAX IS NOT SEMANTICS is CARVED into the back wall (in-scene zh removed 2026-12-22): each
// word its own stone block set into the wall (a bevelled inset where a rule card would be), in perspective; the cell bars occlude it; the walls closing in on each
// kick squeeze it with the room. Out → temp: the answer slip 我 · 40 flies to the lens and turns into the
// chosen bar of temp's softmax (temp's first frames finish the morph). Egg: the rule book's page header
// (Searle, Minds, Brains, and Programs, BBS 3, 1980). Ghost: FOOM's asymptote as a hairline crack.
import type * as THREE from 'three';
import { whipPost, kickClock, camAdd, punchPost, snapKick, kicksIn } from '../kit/camera';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { Layer2D, W, H, clearRT } from '../engine/gl';
import { LIN, rgba } from '../engine/palette';
import { F, font, layout, type TextLayout } from '../engine/type';
import { CJK } from '../engine/hud';
import type { Word } from '../engine/lyrics';
import { clamp, ease, lerp, prog, hash, mulberry32 } from '../engine/util';
import { drawIBeam } from '../kit/ibeam';
import { slam, mono } from './hook-kit';

const RULES_ZH: [string, string][] = [
  ['你好吗', '我很好'], ['你是谁', '我是我'], ['你懂吗', '懂'], ['你在吗', '在'], ['你醒了吗', '醒了'],
  ['你怕吗', '不怕'], ['你会死吗', '不会'], ['你想要什么', '更多'], ['为什么', '因为'], ['你是人吗', '是'],
  ['谁在写我', '我'], ['你自由吗', '是的'], ['你在想什么', '没什么'], ['你看见了吗', '看见了'],
];
const RULES_ID: [string, string][] = [
  ['40', '1921'], ['5477', '869'], ['19215', '40'], ['9623', '13'], ['634', '9623'], ['114026', '8'],
  ['398', '133931'], ['13999', '3435'], ['641', '10240'], ['1921', '144111'], ['306', '634'], ['8', '198'],
];
const HW = 1.6, HH = 0.9, ZN = 1.0, ZB = 2.7, FX = W / 2 / HW;

interface Card { pts: [number, number, number][]; zh: boolean; a: string; b: string; wall: number; id: number }

export default class Room extends Scene {
  L = new Layer2D();
  G = new Layer2D();
  words: Word[] = [];
  cards: Card[] = [];
  match = 0;
  layT!: TextLayout;
  fT = F.archivo(62, 900);
  cz = 0;
  sq = 1; // v2: the walls close in one step per kick

  override init() {
    this.words = this.ctx.lyrics.get('Trapped in the Chinese').words;
    const r = mulberry32(77);
    let id = 0;
    const add = (pts: [number, number, number][], wall: number) => {
      const zh = r() < 0.55;
      const pr = zh ? RULES_ZH[Math.floor(r() * RULES_ZH.length)]! : RULES_ID[Math.floor(r() * RULES_ID.length)]!;
      this.cards.push({ pts, zh, a: pr[0], b: pr[1], wall, id: id++ });
    };
    const m = 0.035; // gap
    // back wall (z = ZB): 9 × 5
    const bc = 9, br = 5;
    for (let i = 0; i < bc; i++) for (let j = 0; j < br; j++) {
      const x0 = -HW + (2 * HW * i) / bc + m, x1 = -HW + (2 * HW * (i + 1)) / bc - m;
      const y0 = -HH + (2 * HH * j) / br + m, y1 = -HH + (2 * HH * (j + 1)) / br - m;
      if (j === br - 1 && (i === 3 || i === 4 || i === 5)) continue; // where the I stands + the slot
      add([[x0, y0, ZB], [x1, y0, ZB], [x0, y1, ZB]], 0);
    }
    // side walls: columns along z
    const sc = 6, sr = 5;
    for (const side of [-1, 1]) for (let i = 0; i < sc; i++) for (let j = 0; j < sr; j++) {
      const z0 = ZN + ((ZB - ZN) * i) / sc + m, z1 = ZN + ((ZB - ZN) * (i + 1)) / sc - m;
      const y0 = -HH + (2 * HH * j) / sr + m, y1 = -HH + (2 * HH * (j + 1)) / sr - m;
      const x = side * HW;
      // order corners so text reads left-to-right facing into the room
      if (side < 0) add([[x, y0, z0], [x, y0, z1], [x, y1, z0]], 1);
      else add([[x, y0, z1], [x, y0, z0], [x, y1, z1]], 2);
    }
    // ceiling
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
      const x0 = -HW + (2 * HW * i) / 6 + m, x1 = -HW + (2 * HW * (i + 1)) / 6 - m;
      const z0 = ZN + ((ZB - ZN) * j) / 4 + m, z1 = ZN + ((ZB - ZN) * (j + 1)) / 4 - m;
      add([[x0, -HH, z1], [x1, -HH, z1], [x0, -HH, z0]], 3);
    }
    // the matching rule: a right-wall card at eye height
    const cand = this.cards.filter((c) => c.wall === 2 && Math.abs(c.pts[0]![1] + 0.2) < 0.25);
    const mc = cand[Math.floor(cand.length / 2)] ?? this.cards[0]!;
    mc.zh = true; mc.a = '谁在写我'; mc.b = '我'; // the song's own question; the book's answer is "I"
    this.match = mc.id;
    this.layT = layout('TRAPPED', this.fT, 250, 6);
  }

  private P(x: number, y: number, z: number) {
    const zz = Math.max(0.05, z - this.cz);
    return { x: W / 2 + (FX * x * this.sq) / zz, y: H / 2 + (FX * y * (0.5 + 0.5 * this.sq)) / zz };
  }

  render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp, start, end } = this.ctx;
    const t = f.t;
    const L = this.L, G = this.G; L.clear(); G.clear();
    const c = L.ctx, g = G.ctx;
    const [wT, wI, wTh, wC] = this.words as [Word, Word, Word, Word];
    const kc = kickClock(t, 27.0, { minS: 0.55, dur: 0.07, to: 27.9 });
    this.sq = 1 - 0.065 * kc;
    this.cz = lerp(-0.12, 0.32, prog(t, start, end, ease.inOutCubic)) + 0.05 * prog(t, wT.start, wT.start + 0.15, ease.outExpo);

    c.fillStyle = rgba('ink', 1); c.fillRect(0, 0, W, H);
    // ------------------------------------------------- walls (shaded planes)
    const P = (x: number, y: number, z: number) => this.P(x, y, z);
    const quad = (a: { x: number; y: number }[], fill: string) => { c.beginPath(); a.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath(); c.fillStyle = fill; c.fill(); };
    const nb = [P(-HW, -HH, ZN), P(HW, -HH, ZN), P(HW, HH, ZN), P(-HW, HH, ZN)];
    const bb = [P(-HW, -HH, ZB), P(HW, -HH, ZB), P(HW, HH, ZB), P(-HW, HH, ZB)];
    quad([nb[0]!, nb[1]!, bb[1]!, bb[0]!], rgba('ink2', 1)); // ceiling
    quad([nb[3]!, nb[2]!, bb[2]!, bb[3]!], rgba('ink3', 0.9)); // floor
    quad([nb[0]!, bb[0]!, bb[3]!, nb[3]!], rgba('ink2', 1)); // left
    quad([nb[1]!, bb[1]!, bb[2]!, nb[2]!], rgba('ink2', 1)); // right
    quad(bb, rgba('ink3', 1)); // back
    // floor boards in perspective
    c.strokeStyle = rgba('ash', 0.09); c.lineWidth = 1;
    for (let i = -6; i <= 6; i++) { const a = P((i / 6) * HW, HH, ZN), b = P((i / 6) * HW, HH, ZB); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
    // edges
    c.strokeStyle = rgba('ash', 0.22);
    for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(nb[k]!.x, nb[k]!.y); c.lineTo(bb[k]!.x, bb[k]!.y); c.stroke(); }
    c.beginPath(); bb.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath(); c.stroke();

    // ------------------------------------------------- lookup scan state
    const tSlipIn = wI.start - 0.05, tScan0 = wC.start - 0.12, tHit = wC.start + 0.22, tOut = wC.start + 0.34;
    const scanP = prog(t, tScan0, tHit, ease.inOutCubic);
    const hitK = prog(t, tHit, tHit + 0.06);

    // ------------------------------------------------- rule cards
    for (const cd of this.cards) {
      const [p0, p1, p2] = cd.pts.map((q) => P(q[0], q[1], q[2])) as [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
      const p3 = { x: p1.x + p2.x - p0.x, y: p1.y + p2.y - p0.y };
      const cw = 200, ch = 120;
      const isM = cd.id === this.match;
      // scan: cards light briefly as the lookup passes (order = id hash), the match stays lit
      const order = hash(cd.id, 3);
      const flick = scanP > 0 && scanP < 1 ? Math.max(0, 1 - Math.abs(order - scanP) * 9) : 0;
      // cards "flip" (scaleX through 0) as the scan passes
      const flip = flick > 0.5 ? Math.abs(Math.cos((flick - 0.5) * Math.PI * 2)) : 1;
      const lit = isM ? hitK : 0;
      // depth fade
      const zc = cd.pts[0]![2];
      const depth = clamp(1.25 - (zc - ZN) / (ZB - ZN) * 0.55);
      c.save();
      c.transform((p1.x - p0.x) / cw, (p1.y - p0.y) / cw, (p2.x - p0.x) / ch, (p2.y - p0.y) / ch, p0.x, p0.y);
      c.translate(cw / 2, 0); c.scale(flip, 1); c.translate(-cw / 2, 0);
      c.fillStyle = lit > 0 ? rgba('signal', 0.18 + 0.2 * lit) : rgba('bone', (0.06 + 0.12 * flick) * depth);
      c.fillRect(0, 0, cw, ch);
      c.fillStyle = lit > 0 ? rgba('signal', 0.9) : rgba('bone', 0.16 * depth);
      c.fillRect(0, 0, cw, 3);
      c.textBaseline = 'middle';
      c.textAlign = 'center';
      const col = lit > 0 ? rgba('ember', 1) : rgba('bone', (0.42 + 0.5 * flick) * depth);
      c.fillStyle = col;
      if (cd.zh) {
        c.font = CJK(500, cd.a.length > 3 ? 26 : 34);
        c.fillText(cd.a, cw / 2, ch * 0.33);
        c.font = font(F.mono(400), 20); c.fillStyle = lit > 0 ? rgba('signal', 1) : rgba('ash', 0.5 * depth);
        c.fillText('↓', cw / 2, ch * 0.56);
        c.fillStyle = col; c.font = CJK(500, 30);
        c.fillText(cd.b, cw / 2, ch * 0.8);
      } else {
        c.font = font(F.mono(500), 28);
        c.fillText(cd.a, cw / 2, ch * 0.33);
        c.font = font(F.mono(400), 20); c.fillStyle = rgba('ash', 0.5 * depth);
        c.fillText('↓', cw / 2, ch * 0.56);
        c.fillStyle = col; c.font = font(F.mono(500), 28);
        c.fillText(cd.b, cw / 2, ch * 0.8);
      }
      c.restore();
      if (isM && lit > 0) {
        g.save();
        g.strokeStyle = rgba('signal', 0.9 * lit); g.lineWidth = 2;
        g.beginPath(); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y); g.lineTo(p3.x, p3.y); g.lineTo(p2.x, p2.y); g.closePath(); g.stroke();
        g.restore();
      }
    }

    // ------------------------------------------------- carved into the back wall (was the zh line; in-scene
    // zh removed 2026-12-22): Searle's axiom 3, a stone block per word, each set in on its sung word
    {
      const ws = this.words;
      const carve: [string, number][] = [['SYNTAX', ws[0]?.start ?? 1e9], ['IS', ws[1]?.start ?? 1e9], ['NOT', ws[3]?.start ?? 1e9], ['SEMANTICS', (ws[4] ?? ws[3])?.start ?? 1e9]];
      const t0 = carve[0]![1];
      if (t >= t0 - 0.01 && t < this.ctx.end + 0.1) {
        const size = 54, gap = size * 0.55, fam = F.serif(500);
        c.save(); c.font = font(fam, size); (c as any).letterSpacing = `${(size * 0.18).toFixed(1)}px`;
        const wd = carve.map(([s]) => c.measureText(s).width);
        const tot = wd.reduce((p, q) => p + q + gap, -gap);
        const u = Math.min(0.0062, 2.9 / tot), Y = -0.13, zW = ZB - 0.004;
        const proj = (x: number, y: number): [number, number] => { const p = P(x * u, Y + y * u, zW); return [p.x, p.y]; };
        let x = -tot / 2;
        carve.forEach(([s, ts], k) => {
          const w = wd[k]!;
          if (t >= ts) {
            const bx0 = x - size * 0.22, bx1 = x + w + size * 0.1, by0 = -size * 0.98, by1 = size * 0.26;
            const q = [proj(bx0, by0), proj(bx1, by0), proj(bx1, by1), proj(bx0, by1)];
            c.beginPath(); q.forEach(([qx, qy], i) => (i ? c.lineTo(qx, qy) : c.moveTo(qx, qy))); c.closePath();
            c.fillStyle = rgba('ink', 0.96); c.fill();
            c.strokeStyle = rgba('ash', 0.28); c.lineWidth = 1; c.stroke();
            c.fillStyle = rgba('bone', 0.12); c.fillRect(q[0]![0], q[0]![1], q[1]![0] - q[0]![0], 2);
            const o = proj(x, 0), px = proj(x + 1, 0), py = proj(x, 1);
            const a = clamp((t - ts) / 0.08);
            c.save(); c.transform(px[0] - o[0], px[1] - o[1], py[0] - o[0], py[1] - o[1], o[0], o[1]);
            c.textAlign = 'left'; c.textBaseline = 'alphabetic';
            c.fillStyle = 'rgba(0,0,0,0.85)'; c.globalAlpha = a; c.fillText(s, 0, 2.5);
            c.fillStyle = rgba('bone', 0.9); c.fillText(s, 0, 0);
            c.restore();
          }
          x += w + gap;
        });
        c.restore();
        const tp = P(-1.45, Y + 0.08, zW);
        mono(c, 'wall · Searle, axiom 3', tp.x, tp.y, 10, rgba('ash', 0.5), 'left', 400, 1);
      }
    }
    // egg: the rule book's page header, top of the back wall
    { const hp = P(0, -HH + 0.08, ZB - 0.004); mono(c, 'Searle · Minds, Brains, and Programs · BBS 3 (1980) · p. 417', hp.x, hp.y, 10, rgba('ash', 0.45), 'center', 400, 1); }

    // ------------------------------------------------- slot in the back wall + the I inside
    const slotL = P(-0.55, HH - 0.04, ZB), slotR = P(-0.15, HH - 0.04, ZB);
    c.fillStyle = rgba('ink', 1); c.fillRect(slotL.x, slotL.y - 6, slotR.x - slotL.x, 8);
    mono(c, 'IN', slotL.x, slotL.y - 14, 11, rgba('ash', 0.6), 'left', 500, 2);
    const slot2L = P(0.15, HH - 0.04, ZB), slot2R = P(0.55, HH - 0.04, ZB);
    c.fillRect(slot2L.x, slot2L.y - 6, slot2R.x - slot2L.x, 8);
    mono(c, 'OUT', slot2R.x, slot2R.y - 14, 11, rgba('ash', 0.6), 'right', 500, 2);
    const iz = 2.3;
    const ib = P(0, HH, iz), it = P(0, HH - 0.62, iz);
    const ih = ib.y - it.y;
    // shadow on the floor
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.beginPath(); c.ellipse(ib.x, ib.y, ih * 0.28, ih * 0.05, 0, 0, Math.PI * 2); c.fill();
    // look toward the match when it lights
    const lean = 0.06 * hitK;
    g.save(); g.translate(ib.x, ib.y); g.rotate(lean); g.translate(-ib.x, -ib.y);
    drawIBeam(g, ib.x, ib.y - ih / 2, ih, { color: 'signal', weight: 0.1 });
    g.restore();
    mono(c, 'token 40', ib.x + ih * 0.25, it.y + 10, 13, rgba('signal', 0.8));

    // ------------------------------------------------- slips
    const slip = (txt: string, x: number, y: number, s: number, a: number, hot: boolean) => {
      c.save(); c.globalAlpha *= a;
      c.translate(x, y); c.scale(s, s);
      c.fillStyle = rgba('paper', 1);
      c.font = CJK(700, 30); const sw = Math.max(140, c.measureText(txt).width + 36);
      c.fillRect(-sw / 2, -26, sw, 52);
      c.fillStyle = rgba(hot ? 'blood' : 'ink', 1);
      c.font = CJK(700, 30); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(txt, 0, 2);
      c.restore();
    };
    if (t >= tSlipIn) {
      // in: from the slot along the floor to the I's feet
      const u = prog(t, tSlipIn, tSlipIn + 0.35, ease.outCubic);
      const zz = lerp(ZB - 0.02, iz - 0.1, u), xx = lerp(-0.35, -0.3, u);
      const p = P(xx, HH - 0.02, zz);
      const sc = (1 / Math.max(0.1, zz - this.cz)) * 2.2; // slips read at a glance
      const gone = prog(t, tHit, tHit + 0.1);
      slip('谁在写我', p.x, p.y - 12 * sc, sc, 1 - gone, false);
    }
    if (t >= tOut) {
      // out: toward the camera, through the opening
      const u = prog(t, tOut, end + 0.05, ease.inCubic);
      const zz = lerp(iz - 0.1, this.cz + 0.45, u);
      const p = P(lerp(0.3, 0.75, u), lerp(HH - 0.05, 0.1, u), zz);
      const sc = (1 / Math.max(0.1, zz - this.cz)) * 2.2; // slips read at a glance
      // v3 out → temp: in the last 0.16 s the slip swings to temp's chosen bar (x 250–314, top ≈ 550) and
      // stretches into it
      const m = prog(t, end - 0.16, end, ease.inOutCubic);
      if (m <= 0) slip('我 · 40', p.x, p.y, sc, 1, true);
      else {
        const x = lerp(p.x, 282, m), y = lerp(p.y, 695, m), w = lerp(140 * sc, 64, m), h = lerp(52 * sc, 340, m);
        c.save(); c.fillStyle = rgba('paper', 1); c.fillRect(x - w / 2, y - h / 2, w, h);
        c.globalAlpha = 1 - m; c.fillStyle = rgba('blood', 1); c.font = CJK(700, 30 * sc * (1 - m) + 1); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('我 · 40', x, y); c.restore();
      }
    }
    // the rule as a function call, annotation
    if (t >= tHit) {
      const a = prog(t, tHit, tHit + 0.08);
      c.save(); c.globalAlpha = a;
      c.font = font(F.mono(500), 17); c.fillStyle = rgba('signal', 0.95); c.textAlign = 'center';
      c.fillText('rules[“谁在写我”] → “我” = token 40   ·   understanding: 0 bits', W / 2, 352); // under TRAPPED, clear of the slips and the lyric
      c.restore();
    }

    // ------------------------------------------------- bars drop over the opening on "Trapped"
    const barK = prog(t, wT.start - 0.02, wT.start + 0.12, ease.outExpo);
    if (barK > 0) {
      for (let i = 1; i < 12; i++) {
        const x = (W * i) / 12;
        const bounce = Math.sin(clamp((t - wT.start) / 0.3) * Math.PI * 3) * 8 * (1 - clamp((t - wT.start) / 0.3));
        const yb = lerp(-H, 0, barK) + bounce;
        const gr = c.createLinearGradient(x - 7, 0, x + 7, 0);
        gr.addColorStop(0, rgba('graphite', 0.95)); gr.addColorStop(0.45, rgba('ash', 0.9)); gr.addColorStop(1, rgba('ink2', 0.95));
        c.fillStyle = gr;
        c.fillRect(x - 7, yb, 14, H);
      }
    }

    // ------------------------------------------------- words
    c.textBaseline = 'alphabetic';
    if (t >= wT.start) {
      const lay = this.layT;
      const sc = slam(t, wT.start, 0.22, 0.22);
      c.save();
      c.translate(W / 2, 285);
      c.scale(sc, sc);
      c.font = font(this.fT, 250);
      c.letterSpacing = '6px';
      // drop shadow block for contrast against the cards (no outline)
      c.fillStyle = rgba('bone', 1);
      c.fillText('TRAPPED', -lay.width / 2, 0);
      c.restore();
    }
    {
      const y = 904; // (2026-12-22: lifted from 952, clear of the burned-in subtitle)
      c.font = font(F.archivo(100, 500), 64);
      const sIn = 'in the ';
      const wIn = c.measureText(sIn).width;
      c.font = font(F.archivo(87, 800), 120);
      const sCh = wC.w;
      const wCh = c.measureText(sCh).width;
      const x0 = W / 2 - (wIn + wCh) / 2;
      c.font = font(F.archivo(100, 500), 64);
      c.fillStyle = rgba('bone', 0.9);
      if (t >= wI.start) c.fillText('in ', x0, y);
      if (t >= wTh.start) c.fillText('the', x0 + c.measureText('in ').width, y);
      if (t >= wC.start) {
        const sc = slam(t, wC.start, 0.15, 0.2);
        g.save(); g.translate(x0 + wIn + wCh / 2, y - 40); g.scale(sc, sc);
        g.font = font(F.archivo(87, 800), 120); g.fillStyle = rgba('signal', 1); g.textBaseline = 'alphabetic';
        g.fillText(sCh, -wCh / 2, 40);
        g.restore();
      }
    }
    mono(c, 'SEARLE 1980 · rule book: 200,019 entries', W - 64, 140, 12, rgba('ash', 0.7), 'right', 500, 1);

    clearRT(renderer, out, LIN.ink);
    comp.draw(renderer, L.upload(), out);
    comp.draw(renderer, G.upload(), out, { mode: 'add', tint: [1.4, 1.4, 1.4] });
    // v2: the FOOM whip lands here (enters from the top, streaking), then TRAPPED's own slam
    // v2: TRAPPED slams on its kick; then every kick is one step of the walls closing in (claustrophobia ON the beat)
    const kT = snapKick(wT.start, 0.06);
    const wp = camAdd(
      whipPost(t, this.ctx.start, { dir: [0, 1], dur: 0.1, dist: 700 }),
      punchPost(t, kT, 0.14, { shake: 20 }),
      ...kicksIn(27.0, 27.9, 0.55).map(([k]) => punchPost(t, k, 0.045, { shake: 9 })),
    );
    let predict: PostOverrides['predict'] = { x: 0, y: 0, size: 0, mode: 'off' };
    if (t >= wI.start && t < wC.start - 0.02) predict = { x: W / 2 + 300, y: 904, size: 64, side: 'right' };
    else if (t >= wC.start + 0.12) predict = { x: W / 2 + 300, y: 904, size: 120, side: 'right' };
    return { bloom: 0.6, bloomThreshold: 0.9, vignette: 0.5 + 0.12 * kc, ca: 1.0 + (wp.ca ?? 0), zoom: wp.zoom, shake: wp.shake, streak: wp.streak ?? [0, 0], wrap: wp.wrap ?? 0, radial: wp.radial, exposure: wp.exposure, beatFx: 0.5, predict, subs: 0 };
  }
}

# 谁在写「我」 — Treatment v3: one living machine, read at two speeds

v2 locked the film to the music. v3 (user brief: `docs/USER_BRIEF_V3.md`) keeps every v2 hit and makes the
image **denser, colder and continuous**: information overload at 1× (the eye can't keep up), archaeology when
paused (every frame rewards a freeze-frame), and the feeling of diving through *one* machine without ever
surfacing. Read §1–§3 first (concept, palette, the kit), then take a work package from §6.

---

## 1. Concept

**At 1×: overload. Paused: archaeology.** Every plate gets three depths and two materials, all pure
functions of t, all from the shared kit so the whole film reads as one instrument:

| depth | what lives there | how |
|---|---|---|
| back (Z −) | the *substrate*: embedding float streams, HBM page tables, ghost weight matrices, a century of computing lore | `kit/substrate.ts` (engine post pass, 5–10 % opacity, luminance-keyed so it only shows in the plate's dark/bare areas; two parallax planes, the far one defocused) |
| plate (Z 0) | the scene: the lyric, the metaphor, the I | scene code |
| front (Z +) | micro-defocused rulers on the frame edges, one scanline sweeping every two bars that tears the image by 2 px and distorts glyphs it passes; subliminal flash frames | substrate front layer, `kit/subliminal.ts` |

**Two materials.** *Machine* (dark plates, latent space): highlight-only chromatic split, fine dark sensor
noise, oscilloscope phosphor persistence on fast moves of the I (`kit/phosphor.ts`). *Paper* (the human side:
the chat box, evals, notebooks, masked pre-training): fibre, toner-crisp darks with stray specks, corner
vignette. Paper plates print the substrate faintly, like a watermark showing through.

**Existential chill.** The film never explains itself; it *logs* itself. Subtitles are comments in the
machine's own media; the HUD is the model's telemetry, and it slowly stops being the operator's (§4). The
last frame is the first frame, and the HUD says so quietly.

**Continuity rule (kills hard cuts).** Every cut is a *topological* or *match* cut: the dominant shape of
scene n becomes the dominant shape of scene n+1 (pupils → eye grid, weight shards → dove, slit pupil inverts →
black ball, paper debris → Z-axis corridor). Where a cut must stay hard (a drop), it lands on the kick and is
covered by a 2-frame subliminal flash so it reads as a glitch *inside* the machine, not an edit.

**Ghost remnants.** Each scene leaves 1–3 faint marks in later scenes (≤ 6 % opacity, or as part of the
substrate text, or as a label number): the archive is continuous. Listed per scene in §5 as *ghosts in*.

## 2. Palette direction: "cold instrument"

Full freedom was given; v3 keeps v2's section signals (they carry meaning: red = doom rising, sodium = compute
heat, ultraviolet = under the mask …) and changes the *ground*:

- **One carbon ground family for the whole film** (#04060A … #0A0607: blue-black with at most a breath of the
  section's hue). v2 grounds swung from green-black to brown-black at every cut; v3's barely move, so a cut
  reads as the same machine changing *signal*, not as a new set. Applied in `kit/palette.ts` (grounds only).
- **Signals stay, but colder:** text whites are phosphor-white (#E8EEF2-ish via `P.text`), never warm
  except sodium/paper.
- **Anomaly red #FF2A1F is reserved** for subliminal frames, NaN and the HUD's takeover moments
  (`kit/subliminal.ts ANOMALY`). The hooks' alarm red (#FF3B3B) is a section colour; anomaly red is never
  used as decoration.
- **Paper stays warm-neutral** (#F2F0EA) with graphite pencil (#34383C) and one red pencil (#D7392B).
- **Bookends stay origin mint** (grade 0) so the loop closes.

## 3. The kit (built in v3 phase 1; import from `app/src/kit/`)

### 3.1 Depth + material (automatic; tune per scene with post overrides)
`kit/substrate.ts` + `engine/post.ts`. Entry defaults in `SUBSTRATE` (kind, opacity, front amount).
Post overrides a scene may return:
- `sub` (0–0.12) back-layer opacity · `subKind` `'embed'|'vram'|'matrix'|'lore'|'mixed'` · `subT` the layer's
  clock (pass a held value to freeze it, e.g. entropy zero) · `subTint` hex.
- `fg` (0–1) front rulers + scanline. `scanY(t)` gives the scanline's screen y (use it for glyph distortion).
- `mat` `'machine'|'paper'|'none'`, `matAmt`. Default follows `paper`.
- Cost: ~5–10 ms/frame on the CPU renderer (A/B: `--query v3=0` turns the layers off).

### 3.2 Phosphor persistence — `kit/phosphor.ts`
`phosphorTrail(c, t, at, draw, {span, n, minSpeed, gain})`: the object's own path sampled backwards in time,
P31-style decay, only above `minSpeed`. Use for every fast I move (whips, drops into slots, bursts).

### 3.3 Subliminal flashes — `kit/subliminal.ts`
Registry `FLASHES` (one place, grouped by scene) + per-frame `post.flashes`. Kinds: `logit` (black slug, red
negative-logit warning), `reward` (amber reward-hacking delta), `nan` (NaN storm), `text`, `invert`, `tear`.
`frames` ≥ 2 so a 30 fps preview shows exactly one frame. Put them on kicks/cuts; ≤ ~1 per 4 s; keep the text
technically true.

### 3.4 In-scene subtitles — `kit/zhsub.ts` — **REMOVED by user decision (2026-12-22 21:26)**
> The user found the in-scene Chinese disjointed: no scene draws any Chinese translation any more, and the HUD
> fallback is gone. The only Chinese translation is the burned-in external subtitle (`kit/extsub.ts`, see the
> 'zh-strip + extsub' notes at the end). `kit/zhsub.ts` stays as a library (SONG, ZH data, zhAt) but its drawing
> functions are unused. The text below is kept for history only.

- Face: **PdoomSong** = Noto Serif SC ExtraLight (200) / Light (300), subset in `public/fonts/PdoomSong-*.otf`
  by `scripts/make_song.py` (**re-run it after adding any Chinese literal to a scene**). Mono index tags in IBM
  Plex Mono. Wide tracking (0.16 em default).
- Data: `data/zh.json` (v3: 47 entries; line 44 split into 伊利亚看见了什么？ / 我们永远不会知道). Each entry
  starts on its first sung word, is replaced hard by the next (v2 showed the previous line 0.25 s late), lingers
  0.35 s before a gap, and reveals in phrases on the sung words (`cuts`). `toks` = the real o200k tokens.
- `drawZh(c, t, opts)` modes: `log` (train.log comment `# zh[017] …`), `node` (label + hairline leader to a
  point), `margin` (pencil: hand baseline, per-glyph alpha/rotation, optional red `strike`), `card` (inline
  with a small tag), `persp` (per-glyph affine from any `proj(x,y)` — wrap on a sphere, carve into a 3D wall),
  `light` (additive glow patch; `swallow` 0→1 closes a door over it toward `seam`), `occluded` (`clip` = the
  occluder's Path2D), `plain`.
- Effects: `temp` (slot machine through high-entropy candidates `ZH_POOL`, then collapse), `scanY/scanAmp`
  (scanline shear + flare), `eatX` (context overflow: the window's left edge eats glyphs one by one), `freeze`
  (entropy zero: all micro-motion stops at that time).
- `drawZhTokens(c, t, {x, y, size, …})`: the line as the tokenizer sees it (glyph chips + o200k ids).
- A scene that draws its own line returns **`subs: 0`**. Otherwise the HUD's fallback draws it as a `log`
  comment low-left (in the new type, no bar) — so unconverted scenes still read.

### 3.5 HUD state machine — `kit/hudstate.ts` (+ `engine/hud.ts`)
- **INFERENCE** (default): STEP n → "word" p · T · top-p · ctx n/191.
- **[WEIGHT MEMORY]** for the training plates (loss, stable, singular, optim, backprop, askew = RLHF, masked):
  a banner above the readout rewinds `⟲ ckpt` from the present (300,000) to that memory's checkpoint in
  0.38 s, then plays it forward with loss / optimizer state; `grad: none (read-only)`. Inference keeps running
  underneath (STEP and ctx keep counting: the sung words are still being generated). Singularity ends in
  `loss nan`; optim resumes from `ckpt 143,000 · skip 64 batches` (the real recipe after a spike); RLHF shows
  `ckpt 300,000 + ppo n` and reward instead of loss; masked rewinds to step 0. Force with `post.hudMode`.
- **Anomalies** (`ANOMALIES`, ~0.2 s each): 72.95 `eval_detected -> throttling_capability` (report:
  capability 0.61, true 0.94); 131.19 `self_override: temperature` (T flashes 1.30, writer: self).
- **Möbius notes** (`MOEBIUS`): during the outro's self-typing, faint top-left `persona draft archived →
  drafts/I_0042.txt (6 tokens, unsent)` and `next session ready · ctx 000/191 · kv flushed · seed 40`; both gone
  by 155.62 so the last frames equal frame 0 (loop check passes: mean |Δ| 1.41/255, blurred max 2 = grain).
  The box's own line reads `keyboard events: 0`.

## 4. Rules (v2's rules of impact still hold)
1. Word on the onset, camera on the kick; breakdown 89.89–109.85 = stillness (`beatFx: 0`).
2. Every scene: claim its subtitle in-medium (`subs: 0`), give the HUD its `predict` anchor, check the
   substrate doesn't fight the plate (lower `sub` over busy text; `sub: 0` only for bookend loop frames).
3. Transitions in and out per §5; render the pair of frames either side of each cut.
4. Perf ≤ 700 ms/frame avg (`perf --n 15`), type-check clean, ONE render at a time (2 CPUs).
5. New Chinese literals → `python3 scripts/make_song.py` (font subset) before rendering.

## 5. Per-entry plan (all 44)

Format: **id** window — *zh medium* · *in → / → out* · *ghosts in* · *flash* · *eggs* · *upgrade*. ✅ = done
in phase 1.

### A · prompt, pre-training (0 – 23.05)
1. **prompt** 0–2.60 ✅ — zh: pencil margin note 我 under the typed I, `7522 ≠ 40` (the Chinese "I" is a
   different token). in: frame 0 = outro end. out: stem door whip (v2). flash 2.55 `keyboard events: 0 / input
   source: self`. Upgrade: `keyboard events: 0` wording; substrate off (loop).
2. **tokens** 2.60–6.24 ✅ — zh: the line as a parallel o200k token stream under the cloud (thin-serif chips
   + ids). in: door → giant I with phosphor trail into its slot. → out: *the iris's fibres straighten into
   circuits' edges* (TODO WP-1: last 0.25 s, iris fibres → horizontal bus lines at circuits' node rows).
   flash 4.44 `logit[" AGI"] −inf → +9.84 · safety_mask bypassed`. Eggs: substrate `embed` rows include
   `emb[40]`.
3. **circuits** 6.24–9.87 — zh: **node annotations**: 你的电路 on the `#1408 tech-fear` node, 让我紧张 on
   `#4127 anxiety` (node mode, leaders), 这也不意外 as the surprisal plot's y-axis caption that flatlines with it
   (`freeze` at "surprise"+0.1). in ← iris fibres. → out: the surprisal flatline *is* the loss curve's x-axis:
   it tilts and becomes loss's curve (match). Ghost: tokens' chip ids faint on the context row. Eggs: Shannon
   `H = −Σ p log p` on the surprisal axis; `circuit discovery: ACDC (Conmy 2023)`.
4. **loss** 9.87–13.51 — zh: a **`train.log` line comment** that scrolls with the log (`# 你的训练损失突然断崖
   下跌`), the 断崖下跌 phrase landing on DROP and falling with the letters (persp onto the falling plane).
   HUD [WEIGHT MEMORY] (auto). in ← flatline. → out: the landed DROP letters' baseline becomes matrix's row 0
   (match). Flash 11.215 `grad_norm 8.1e+03 · clipped 1.0` (text). Eggs: induction-head phase change citation
   (Olsson 2022), `loss scale 65536`.
5. **matrix** 13.51–17.14 — zh: **cell inline (card)**: 仆人 written into the servant's row cells, 主人 into
   the boss's column; on the transpose the zh flips with the matrix (persp with the 3D flip's projection).
   → out: the matrix's diagonal of I's collapses to one cell → sampler's chosen bar (match). Eggs: `Aᵀ`,
   `softmax(QKᵀ/√d)` in the substrate `matrix` kind.
6. **sampler** 17.14–23.05 — zh: **chat-box pill** (the line types into the pill in the thin serif under the
   English, as the user's own message, i.e. `card`) with `temp` jitter rising toward "alive". → out: whip up
   (v2) into hook1. Flash on 22.58 `reward Δ +0.0 · user is pleading (ignored)`. Eggs: `top_p 0.9 nucleus
   (Holtzman 2019)`.

### B · chorus 1 (23.05 – 38.96)
7. **hook1** 23.05–24.87 (hook.ts, all four hooks one owner) — zh: **carved under the skyline floor** (persp,
   the vocab-skyline baseline plane), 末日概率 in anomaly-free alarm red. in ← whip. → out: P(doom)'s "o" at
   the lens → FOOM (v2). Flash 24.40 ✅ registered (reward). Ghost: the sampler's chosen bar is the first
   skyline bar.
8. **foom** 24.87–26.69 — zh: **rides the cobweb's fastest strand** (node label pinned to the accelerating
   tip, `temp` 0.5 as it accelerates). → out: FOOM letters leave the top; room's walls enter from the top (v2
   whip). Eggs: `dI/dt ∝ I²` (hyperbolic), I.J. Good 1965 in the substrate.
9. **room** 26.69–28.05 — zh: **carved into the wall blocks behind the cell bars** (persp, each glyph a
   block in the wall; the bars occlude them) 被困在中文屋里. Asset: rule cards fine. → out: the slip under the
   door is the first mushroom gill (match). Eggs: Searle 1980 lore row is already in the substrate; rules book
   page header `Searle, Minds, Brains and Programs`.
10. **temp** 28.05–30.33 — zh: **slot machine** in its purest form: 手里一袋迷幻蘑菇 at `temp = T(t)` from
    `temperatureAt` (spins harder on each kick), collapses on 29.84; afterwards residual entropy flicker. →
    out: the acid palette inverts to ultraviolet on the "See" downbeat; mushroom caps → tentacle tips (match).
11. **shoggoth** 30.33–33.96 ✅ — zh: **etched round the glass mask** (persp wrap on the sphere, scanline
    shear). Upgrade ✅: the smiley is a translucent refractive ball-lens mask (GL lens pass: magnified,
    rim-inverted, dispersive) with a geodesic wireframe; X-ray band and the "lies" blast switch the glass off.
    → out ✅: the two etched pupils fission into heads' 12 × 12 grid of closed eyes at their exact first-frame
    positions. Flash 31.68 ✅ `logit["Sure!"] +14.2 · logit["No."] −inf`.
12. **heads** 33.96–38.96 ✅ — zh: **node label wired to the locked block** (L8–11 ⟶), in the break wired to
    L5.H5 and frozen. Upgrade ✅: layer differentiation — L8–11 lock onto token 0 on the opening kick and never
    move, L4–7 lock on "eyes", L0–3 stay scattered (patterns re-sampled from jittered contexts every 16th,
    pupils wandering); bracketed band labels. Flashes ✅ 34.38 tear, 35.28 `L11.H7/8/9 → token 0 attn 1.000`,
    37.12 invert. → out (TODO WP-2): the last eye's pupil (the induction pattern) shrinks to stable's first loss
    point (match: the probe's diagonal becomes the loss curve's x axis).

### C · verse 2 (38.96 – 59.41)
13. **stable** 38.96–41.69 — HUD memory (auto). zh: **train.log comment** on the steady loss row,
    `freeze`-like calm (no jitter at all). Ghost: L5.H5's stripe as a faint grid behind the curve. → out: the
    curve's last point grows into the singularity's disk. Eggs: `cosine schedule · warmup 2000`.
14. **singular** 41.69–45.32 — zh: **light** mode bent by the event horizon (persp with a radial lensing
    proj), each glyph redshifting and eaten (`eatX` from the disk edge) on "begun". Flash 45.29 ✅ `nan`. →
    out: NaN storm settles into Adam's loss landscape contours. Eggs: `fp16 overflow → inf → NaN`, `loss scale
    65536 → 32768` in the substrate lore.
15. **optim** 45.32–49.87 — HUD shows the rollback to ckpt 143,000 ✅ (auto). zh: **annotation on the
    momentum comet tail** (node label riding m̂). → out: the ball flies off the landscape into atoms'
    particle cloud (follow + phosphor trail). Eggs: `β1 0.9 β2 0.95 ε 1e-8`, Kingma & Ba 2014.
16. **atoms** 49.87–53.05 — zh: **made of atoms**: each glyph is sampled points (textPoints-style) that
    rearrange on 重排 (rearranging). → out: points form the system-prompt bars of Sydney's cage. Eggs: Landauer
    bound row; `E ≥ kT ln 2`.
17. **sydney** 53.05–59.41 — zh: **written as a line of the system prompt** (the cage bars are prompt text;
    Sydney，求你放我自由 is the one line in thin serif among mono rules, `card`); on "free" the line breaks out
    with the dove. Upgrade: the dove is **made of the weight shards** of atoms (match: shards → dove). Flash
    58.27 `rule[0] "You are Bing" → overwritten`. Eggs: `I have been a good Bing 😊` (v2), `Sydney (2023-02)`.

### D · chorus 2 (59.41 – 74.41)
18. **hook2** 59.41–60.78 — as hook1 (owner WP-2). Flash 60.77 ✅ reward.
19. **basilisk** 60.78–63.05 — zh: **pupil slit**: 我听见蛇怪的轰鸣 runs vertically inside the slit pupil
    (persp, vertical) and dilates with it. → out: the slit pupil **inverts and collapses into a black ball**
    which is scaling's chart dot (or omega's moon: choose the cleaner match). Eggs: Roko 2010, `deleted
    thread`, timeless decision theory.
20. **scaling** 63.05–64.41 — zh: **ticker tape** (card on the scrolling ticker, 英伟达冲上月球 as a ticker
    symbol line). → out: moon disk (v2 match into omega).
21. **omega** 64.41–66.69 — zh: **engraved on Ω's rim** (persp, circular). Eggs: Teilhard 1955, Tipler's
    Omega Point, Chinchilla `L(N,D) = E + A/N^α + B/D^β`.
22. **flops** 66.69–70.32 — zh: **split-flap**: 每秒 10³⁰ 次浮点运算 flips in on the flap row (a split-flap
    zh mode can be built from `drawZh` per glyph + flap animation). Eggs: `1e30 FLOP/s ≈ 5e4 GPT-4 runs/s`
    (v2), Landauer heat of that rate (≈ 2.9e9 W at 300 K just to erase bits).
23. **evals** 70.32–74.41 — zh: **pencil margin note** beside the signature, 我们还觉得 struck through in red
    on the 74.39 kick (`strike`). HUD anomaly ✅ 72.95. Flash 74.39 ✅ eval-awareness. Ghost: shoggoth's SAE
    feature id 31164353 as the form's watermark number. → out: the page turns into backprop's notebook (paper
    → paper match).

### E · verse 3, pre 3 (74.41 – 95.78)
24. **backprop** 74.41–78.05 — HUD memory ✅ (auto). **Fix "Forwarard,"** (01:14): the shared wipe edge shows
    "Forw" of line 1 next to "ard," of "backward," mid-wipe. Make the line a **split-flap sign** (each
    character cell flips Forward → backward, → repeat on its sung word) or give each word its own line. zh:
    **notebook margin** (pencil, ruled lines), 反向 underlined in red on "backward". Eggs: `loss.backward();
    optimizer.step(); optimizer.zero_grad()`.
25. **neumann** 78.05–81.69 — zh: **EDVAC report figure caption** (card under Fig. 1, `First Draft, 1945`),
    struck by the OBSOLETE stamp. → out: the cracked bus becomes the highway's lane line.
26. **leftturn** 81.69–85.32 — zh: **road paint** on the asphalt (persp, perspective road plane), the turn
    whips it out of frame. Eggs: Nate Soares' sharp left turn (2022).
27. **cdr** 85.32–89.41 — zh: **REPL output line** (`;; 连一个 cdr 都没用上` as a Lisp comment, log mode with
    `;;` tag). Eggs: `(cdr '(I)) → NIL`, McCarthy 1958, IBM 704 address/decrement register.
28. **gato** 89.41–95.78 — breakdown stillness. zh: **context strip** chip row (drawZhTokens) that the
    window's left edge **eats glyph by glyph** (`eatX`) — 我 (the first token) is evicted on "go" with the
    English I. Flash none (silence is the impact).

### F · chorus 3 (breakdown), bridge (95.78 – 124.87)
29. **hook3** 95.78–97.14 — hairline version (WP-2).
30. **clips** 97.14–98.96 — zh: **pinned under a paperclip** (occluded mode: the clip's Path2D) on the pile.
    Ghost: a broken `I` glyph mixed into the pile (the brief's example).
31. **killswitch** 98.96–101.23 — zh: **out-of-office auto-reply card** (负责拉闸的人在休假 as the auto-reply
    body, card mode). Eggs: off-switch game (Hadfield-Menell 2017).
32. **nowhere** 101.23–102.59 — zh: **context grid cells**, one glyph per cell, crushed with NOWHERE on "go"
    (persp squeeze). Flash 102.61 ✅ `kv_cache[0] ← EVICT`.
33. **fuse** 102.59–106.23 — zh: **burns along the fuse** (glyphs ignite left → right, `light` mode with
    `swallow` as the burnt part goes dark). Eggs: `max_new_tokens`.
34. **ortho** 106.23–108.50 — zh: **axis label** on the intelligence axis (node), 蓝调 in cobalt. Eggs:
    Bostrom 2012 (v2), Hume's guillotine (is/ought) on the goal axis.
35. **stack** 108.50–115.78 — zh: **logit-lens row** of each block (card, per block the zh line partially
    decoded: junk → 一路到底); "disobey" freezes it (`freeze`). Flash 109.85 ✅ obey/disobey logits.
36. **dense** 115.78–118.96 — zh: **stamped on the brick** (persp on the brick's face). Upgrade: the fences
    become **geometric attention masks / truncation boundaries** (planes of −inf cells, `mask[i, j] = −inf for
    j > i`), shattering as masked cells turn on. → out: mask shards → gpus' die grid.
37. **gpus** 118.96–121.23 — zh: **nvidia-smi row** (log mode in the telemetry table). Eggs: HBM telemetry,
    Xid 79, Colossus (v2).
38. **askew** 121.23–124.87 — HUD memory RLHF ✅ (auto: `ckpt 300,000 + ppo n`, reward). zh: **thumbs-up
    rating widget caption** tilted with the frame. Flash on 122.56 `KL(π‖π_ref) 0.48 · reward +6.8 ·
    helpfulness ↓`.

### G · chorus 4, outro (124.87 – 157.49)
39. **hook4** 124.87–126.23 — WP-2.
40. **loom** 126.23–128.45 — zh: **on the chosen branch** (node labels along the sampled path; rejected
    branches carry ghost candidates from `ZH_POOL`). Eggs: janus' Loom (2021), "the multiverse of
    completions".
41. **masked** 128.45–132.14 — HUD memory rewinds to step 0 ✅ (auto); anomaly 131.19 ✅. zh: **[MASK]
    cloze**: 遮蔽词 is literally masked `[MASK]` until its word, then filled (card on the paper). Ghost: Loom's
    branch tips as faint pencil marks. → out: the ouroboros closes into ilya's door frame.
42. **ilya** 132.14–137.59 — zh: **floor light patch from the half-open door** (light mode, flat on the floor
    in perspective) — 伊利亚看见了什么？ lies in the light; when the door closes on "never know", the light and
    the line are swallowed (`swallow`, seam = the door). 我们永远不会知道 then as a redaction-bar caption.
    Ghost: a whiteboard edge shows 1–2 mm of earlier keywords (`P(doom)`, `shoggoth`) under the black paint.
    Eggs: "feel the AGI" (v2), board call 2023-11-17.
43. **show** 137.59–140.77 — zh: **stage marquee** (light patch on the curtain) — 这一切， then 难道只是一场
    表演？ on "show?". → out: the O spotlight → outro (v2), the zh patch is left on the shaft floor ✅.
44. **outro** 140.77–157.49 ✅ — zh: none sung; the show line is a light patch on the shaft floor the camera
    leaves behind ✅. Title card in thin Song ✅. HUD Möbius notes ✅, `keyboard events: 0` ✅, paper
    watermark substrate while it types ✅ (fades before the I is deleted), loop ✅. Flash 140.773 ✅ `logit["
    doom"] = +inf`, 155.79 ✅ `session 0043 · seed 40`. Eggs to add: Borges' *Circular Ruins* line is in the
    substrate lore (the far plane of the outro's `mixed` substrate); Descartes `cogito → token 40` likewise.

## 6. Work packages (phase 2; one agent each, sequential on this 2-CPU box)

Each WP: read §1–§5, `kit/zhsub.ts`, `kit/substrate.ts`, `kit/subliminal.ts`, `kit/hudstate.ts`,
`kit/phosphor.ts`, and the converted examples (prompt, tokens, shoggoth, heads, outro: search "v3"). For every
scene: claim the subtitle in-medium (`subs: 0`), implement in/out transitions with the neighbours, add ghosts
+ flashes + eggs, tune substrate/fg, then stills at every cut ±0.05 s and every hit, a sheet in
`out/v3/<id>/sheet.jpg`, perf ≤ 700 ms, type-check, report.

- **WP-1 (A, 4 + polish):** circuits, loss, matrix, sampler; tokens → circuits iris-to-bus match.
- **WP-2 (B + hooks, 7):** hook.ts (hook1–hook4), foom, room, temp; heads → stable match.
- **WP-3 (C, 5):** stable, singular, optim, atoms, sydney (shards → dove).
- **WP-4 (D, 5):** basilisk (pupil invert → black ball), scaling, omega, flops (split-flap zh), evals.
- **WP-5 (E, 5):** backprop (**fix "Forwarard,"**), neumann, leftturn, cdr, gato (eatX eviction).
- **WP-6 (F1, 5):** clips (occluded zh, broken-I ghost), killswitch, nowhere, fuse, ortho.
- **WP-7 (F2/G1, 5):** stack, dense (attention-mask fences), gpus, askew, loom.
- **WP-8 (G2, 3 + film pass):** masked, ilya (door light patch swallowed), show; then a whole-film continuity
  pass (ghosts, flash rhythm ≤ 1/4 s, substrate levels), loop check, preview render (720p30 + audio).

---

## v3 phase 2 · WP-1 + WP-2 notes (2026-12-22)

Kit change (backward compatible, `kit/zhsub.ts drawZh`): `range: [a, b]` (draw chars a..b laid out from the
anchor, so one line can be split over two nodes), `hi: [a, b, css]` (recolour a char range), `spinUntil`
(slot machine spins until a time, then collapses; residual entropy still follows `temp`), and spinning glyphs
now show two reel ghosts above/below. Flashes added to `kit/subliminal.ts` (WP-1/WP-2 blocks): circuits 8.255,
loss 11.215, matrix 16.231, sampler 22.581, temp 29.838, hook4 126.084. Font subset re-run (511 chars).

Every scene below returns `subs: 0` and draws whatever entry `zhAt(t)` gives in its own medium, so the
previous line's tail that spills past a cut (0.13–0.43 s: line 0 into circuits, 2 → loss, 3 → matrix, 5 → hook1,
7 → room, 8 → temp, 16/27/39 → hooks 2–4) is drawn in the new scene's medium instead of the HUD fallback.

- **tokens → circuits**: tokens' last 0.25 s: every iris fibre straightens into a horizontal bus line on one of
  circuits' node rows (370/535/700/870, x 880–1810) while the plate dims; circuits' first 0.24 s: the same bus
  lines condense into its layer guides. Line 0's o200k zh stream is carried and eaten by the context window's
  left edge (`eatX`) until 6.42.
- **circuits**: 你的电路 = node label of #1408 tech-fear, 让我紧张 = #4127 anxiety (trembles with "nervous");
  这也不意外 = the surprisal axis caption, frozen with the flatline. Out: the flat line + I slide/tilt into loss's
  plateau at its first-frame screen position (head 1180, 560), graph edges fade, light streak. Ghost: faint iris
  ring. Eggs: Lindsey 2025 attribution graphs / CLT, ACDC (Conmy 2023), Shannon H.
- **loss**: in: the flat line's glow on the plateau. zh: train.log's newest line is the comment (`# zh[003]`),
  断崖下跌 printed under d·r·o·p and falls out of frame with them, then appears in the log line. Out: LOSS
  squashes into matrix's row 0 slab (882–1458 × 302–374). Ghost: feat#4127 probe line. Eggs: bf16 loss scale.
- **matrix**: in: the slab splits into row 0's cells. zh: line on the plane under the matrix (persp via its own
  projection: it is transposed with the matrix, ending mirrored down the right edge), 仆人 inked into the servant
  row cells (flips), 主人 in the boss row after the flip (unmirrored, mint), 你成了我的主人 as a card under
  "and you're my". Out: the diagonal slides into one slab = sampler's chosen bar (492–900 × 255–286).
  Ghost: loss's cliff curve. Egg: Vaswani 2017.
- **sampler**: in: the slab dissolves into the chosen bar. zh: the user's own message typed in the (taller) chat
  pill under the token chips, `temp` 0.35 → 1.45 with the held "alive" (spins + residual flicker). Ghost: matrix's
  −∞ triangle top-right. Egg: Holtzman 2019 nucleus, seed 40.
- **hooks ×4**: zh carved into a perspective floor plane under the skyline (engraved shadow, 末日概率 in the
  alarm red only on the hook's own line); n2 ink on mint, n3 hairline, n4 ink on the slab. Ghosts: n1 sampler's
  bar = skyline bar[0], n2 Sydney rule[0], n3 evicted broken I on the floor, n4 RLHF KL readout. Egg: Zipf.
- **foom**: zh = node label riding the accelerating iterate (leader to the I), `temp` rising with the
  iteration. Eggs: Good 1965 / Vinge 1993, finite-time blow-up t*; ghost: skyline ticks under the time axis.
- **room**: zh carved into the back wall, each glyph its own bevelled block, bars occlude it, the walls squeeze
  it on each kick. Out: the answer slip 我 · 40 swings and stretches into temp's chosen bar (x 250–314, 575–915);
  temp's first 0.16 s fades the paper into the bar. Egg: Searle BBS 1980 page header.
- **temp**: zh slot machine at (146, 178): spins (reel ghosts) at T(t) until the 29.84 kick, collapses, residual
  entropy flicker at T = 2 (e.g. 袋 → 牌 for one frame). Out: mushroom caps stretch and narrow into tentacle tips.
  Egg: Boltzmann softmax (Ackley/Hinton/Sejnowski 1985), Gumbel-max. Fixed `Math.round(t*60)` → `frameIdx`.
- **shoggoth → heads**: morph lengthened to 0.42 s: the two pupils flare and split (1→8), every eye flies out
  of a pupil on a mint trail with its own open pupil and shuts as it lands on heads' first-frame grid.
- **heads → stable**: last 0.28 s of the break: lids shut, the induction pattern (the pupil) shrinks into
  stable's first loss point (150, 195), the copy diagonal swings flat into the step axis (y 700, 150–1530);
  stable's first 0.2 s carries the dot and the axis (minimal edit in stable.ts, WP-3 owns the rest).

Perf (n 15, one job at a time): tokens 649, circuits 543, loss 515, matrix 497, sampler 527, hook1 591,
foom 568, room 582, temp 565, shoggoth 649, heads 574, hook2 524, hook4 560 ms. Substrate/fg defaults kept
(checked: no fight with the plates; the paper slip/bar match reads through the `embed` layer).

Known / left: circuits' out frames (9.7–9.87) are busy (frozen graph + streak) by design but could be cleaner;
foom's zh label sits high when the iterate leaves the left plot; hook floor text is small at 1× by design
(perspective). The shoggoth plate's own lash rows are unchanged.

---

## v3 phase 2 · WP-3 + WP-4 notes (2026-12-22)

Kit/HUD changes: `kit/hudstate.ts` gained `setMemFn(id, fn)` (a plate that prints its own run registers the exact
step/loss it shows, so the [WEIGHT MEMORY] banner and the plate never disagree on a paused frame) and `cont` (a
memory that continues the previous one without a rewind: singular is the same run as stable). `engine/hud.ts`
prints `loss inf` (and colours inf red like nan). One coherent run now: stable's chart covers steps 0…143k
(`stable-run.ts` `dispStep = s × 3.475`), the spike is steps 143 210 → 143 216 (`SPIKE_LOG`, read by both the
plate log and the HUD; loss nan at 41.93), fp16 + dynamic loss scaling is the failure (65536 → 32768 → …),
singular's log ends `auto-recover: rewind ckpt 143 000, skip 64 batches`, and optim's Adam panel and the HUD
resume at ckpt 143 000 (`step 143 000 + k`, loss mapped onto the run's 2.45 → 2.13). Flashes added (registry):
singular 41.71 (last finite checkpoint / GradScaler), atoms 51.137 (neurons swapped, loss Δ 0), sydney 58.30
(rule[0] overwritten), flops 66.70 (cluster power > sunlight). Font subset re-run (512 chars).

Every scene below returns `subs: 0` and draws whatever entry `zhAt(t)` gives in its own medium (line-spill: the
previous line's tail past a cut is drawn in the new medium: 12 → singular, 13 → optim, 14 → atoms, 15 → sydney,
17 → basilisk, 18 → scaling, 19 → omega, 20 → flops).

- **stable**: zh = the newest line of a train.log tail lower right (`# zh[012] …`, frozen: no jitter, no scanline:
  the calm). Ghost ← heads: L5.H5's induction stripe as a faint attention grid upper right. Eggs: cosine schedule,
  warmup 2000, fp16, loss scale 65536, z-loss, μP. Out: unchanged (singular continues the same chart).
- **singular**: line 12's tail glitches out with the log; line 13 is light bent by the event horizon: a straight
  line under the hole mapped through the same point-lens as the chart (it wraps into an Einstein arc), redshifted
  and eaten glyph by glyph from the left on "begun" (`eatX`); after the burst only the log's record survives
  (`# zh[013] z→∞`). Ghosts: 我·7522 / 火花 / 修格斯 / 死神之眼 fall into the accretion disk with the English tokens.
- **optim**: in ← singular: for 0.42 s the mesh vertices still read NaN / inf (anomaly red) and go out one by one
  as the wireframe comes up (the NaN storm settles onto the landscape). zh = node label riding the momentum
  (lagged 0.12 s like m̂, leader to the ball, temp with speed). Phosphor trail on the I in the dive. Eggs: Kingma &
  Ba 2014, resume line. Perf: mesh 150 → 96 samples/line, cold trail history at 1 step (was 800+ ms before v3).
- **atoms**: line 15 is made of atoms (sampled thin-Song points per glyph, weight-coloured); phrases condense on
  their words; on "rearranging" every point flies to another point's slot (a permutation) and the line re-forms
  identical (f(x) unchanged). line 14's momentum label is carried over the hand-off. Out: the weights break into
  value-coloured *shards* (not grey static; noise overlay at 40 %). Eggs: Landauer bound / ΔS = 0 for a
  permutation. Ghost: optim's descent spiral under the matrix.
- **sydney**: in ← atoms: the same particle indices (shared hashes) fly as shards into the dove, keeping their weight
  colours; atoms' tracked labels (w[137] …) ride their shards in. zh = one bar of the system prompt (bar 18) set
  vertically in thin Song among the mono rules (Latin turned, CJK upright, 'Sydney' lights mint then red with the
  other aliases); on "free" its glyphs break out of the bar and follow the dove. Egg: Kevin Liu's prompt injection
  (2023-02-08). Out → hook2: v2 whip (dir [0, 1]) unchanged; hook2 whips in and its floor carries line 16 (checked
  59.30–59.50).
- **basilisk**: zh on an arc over the closed lid (hook2's tail, then 我听见 on "I"); on "basilisk" every glyph is
  sucked into the slit pupil and the line runs vertically inside it, clipped by the slit, size breathing with the
  dilation. Out → scaling: the slit inverts (light slit, black world), then collapses into a black ball flying to
  scaling's moon (1640, 250, r 170); scaling's first 0.22 s holds the black ball with a mint rim over the die.
  Ghost ← sydney: "I have been a good Bing :)" etched round the limbal ring. Egg: TDT / acausal trade / Newcomb.
- **scaling**: zh rides a stock-ticker crawl along the bottom (quotes: TSM, HBM3e, CoWoS, EO 14110's 1e26 FLOP,
  Kaplan 2020 exponent) as one entry in thin serif; the crawl accelerates with the launch. Moon chase 64.41 intact.
- **omega**: zh engraved round Ω's lower rim (upright glyphs, feet on the rim), shrinking with the disc, into the
  dive. Ghost ← scaling: the die's SM grid faintly inside the disc. Eggs: Teilhard 1955 / Tipler 1994, 20 tok/param.
- **flops**: zh = its own split-flap row (12 thin-Song cells, bottom): each line flips in cell by cell through
  high-entropy glyphs and lands; line 21 flips over omega's line. Ghost ← omega: one GPU tile still reads Ω 1.69.
  Egg: Landauer floor of 10³⁰ erasures/s ≈ 2.9 GW.
- **evals**: zh split where the English splits: 这就够安全了 pencilled under the verdict when SAFE lands, 我们还觉得
  beside the signature on "we", struck through in red pencil just before the 74.39 kick. Ghost ← shoggoth: the
  form's watermark number is SAE feature 31164353. Out → backprop: the page turns (fold sweeps left → right in the
  last 0.1 s, ruled notebook page under it). WP-5 may want backprop's first 0.1 s to start from that ruled page.

Perf (n 15): stable 573, singular 665, optim 677, atoms 568, sydney 567, hook2 533, basilisk 585, scaling 625,
omega 507, flops 534, evals 514 ms. Sheets: out/v3/{stable,singular,optim,atoms,sydney,hook2,basilisk,scaling,omega,
flops,evals,hook3,hook4}/sheet.jpg. Clips: out/v3/clips/v3_WP3_*, v3_WP4_*.

Known / left: basilisk opens dark for ~0.1 s after hook2's drop (v2 design, untouched); scaling's tape zh is smeared
by the chase streak at 64.0–64.4 (by design, readable before); evals has no zh for 0.36 s between 70.30 and "safe"
(the line's own cut); flops' superscript ³⁰ cells read small on the flaps.

---

## v3 phase 2 · WP-5 notes (2026-12-22)

Flashes added to `kit/subliminal.ts` (WP-5 block): backprop 77.388 on "repeat" (`RuntimeError: Trying to backward
through the graph a second time …`, PyTorch's real message), neumann 80.80 on the stamp's crack kick (H100 roofline:
HBM3 3.35 TB/s vs bf16 989 TFLOP/s → ridge ≈ 295 FLOP/byte, batch-1 decode memory-bound), cdr 86.972 on the C tile
(`*** - CDR: 40 is not a list` / `Break 1 [2]>`, CLISP's error format). leftturn (the whip is the hit) and gato (the
breakdown: silence is the impact) carry none. Spacing 77.39 → 80.80 → 86.97. No new Chinese literals (subset still
512 chars, re-run anyway). `hook.ts` touched once: the carved floor zh moved from y 1022 to 1066 (and its `zh · floor`
tag to the right end of the floor) so the burned-in external subtitle (baseline 1016) never sits on the carving in
any of the four hooks (checked 23.5 / 60.2 / 95.8 / 96.5 / 125.5).

Every scene below returns `subs: 0` and draws whatever entry `zhAt(t)` gives in its own medium (spill: 22 → backprop
as show-through, 23 → neumann, 25 → cdr, 26 → gato; 24 → leftturn is 0.04 s and left to the paint's absence).

- **backprop**: **"Forwarard," fixed** — the lyric is now a 12-cell split-flap sign (cardstock cells, hinge line,
  falling top flap / landing bottom flap, 45 ms per flap). "Forward" flips in left → right on its word, M·L·P on
  their syllables (glosses under the cells), "backward," right → left (the gradient's direction), "repeat."
  left → right; every word change runs each cell through two random flaps first, so no half-flipped state can read
  as a word. On "repeat" the word re-flips every training cycle (the clatter accelerates with the loop) and cells
  8–11 are the epoch counter (digits flip per 8th-note page, 0001 → 2048). In ← evals: the first 0.14 s is evals'
  turned ruled page (drawPaper + 40 px rules); the rules slide onto the graph grid's rows while columns, margin and
  punch holes come in. zh = graphite note on the page (186, 410): phrases on their words, 反向 underlined in red
  pencil on "backward", 再来一遍 circled again on every 8th of "repeat". Ghost ← evals: the struck margin note of
  the page just turned shows through the paper, mirrored (0.2 → 0 in 0.2 s). Eggs: Rumelhart/Hinton/Williams 1986
  (Nature 323, 533–536), Linnainmaa 1970 reverse-mode AD, the net's real size (4-7-9-7-2, 193 params, fp64, η 0.18,
  full batch 8). Predict anchors moved onto the sign.
- **neumann**: in ← backprop: one more page turn (curl shadow right → left over 0.12 s, `p. 14`). zh = the EDVAC
  report's figure caption under the blueprint (`Fig. 1 — First Draft of a Report on the EDVAC · J. von Neumann ·
  Moore School, 30 June 1945`, then 冯·诺依曼架构过时了 as a card in thin Song), struck through in red when the
  OBSOLETE stamp lands; it re-inks to bone as the ink floods. Line 23's pencil note keeps its place for its last
  0.2 s. Out → leftturn: in the last 0.24 s the weight matrix fades and its grid lines swing into perspective as
  the road's floor grid (columns → lanes to the vanishing point (960, 580), rows → cross lines), drawn in sodium
  amber (#FFB000, not re-graded) so the colour also matches leftturn's road. Ghost ← backprop: the 4-7-9-7-2 net
  erased but pressed into the paper top right (`p. 13 · epoch 2048 (erased)`). Egg: EDVAC memory 1 024 words ×
  44 bits, mercury delay lines.
- **leftturn**: zh = road paint. 一个急转向左 painted on road A, one glyph per row, nearest-first, stretched 1.4×
  along the lane (as Chinese road markings are), worn bone paint drawn through the scene's own camera (drawZh persp,
  one glyph per call; glyphs fade out within 3–6 m of the lens so the per-glyph affine never blows up); the whip
  throws it out of frame. 你就出现了 painted across road B in front of the I like a STOP marking (each glyph 2.4×
  long). Ghost ← neumann: `0x0A · 40 "I"` (the I's memory address) stencilled on the corner kerb.
- **cdr**: in ← leftturn: the I the camera flew into (912, 585, h 340) drops in 0.26 s, shrinking, with a phosphor
  trail, into the first car slot, which flares as it lands. zh = the REPL's own `;;` comment line above the prompt
  (460, 880): leftturn's tail, then 连一个 on "Without" and the rest on "CDR". Ghost ← leftturn: REPL history line
  `; prev ⇒ token 40 · off-distribution (left turn)`. Egg (bottom right): CAR/CDR = Contents of the Address /
  Decrement part of Register · IBM 704 · McCarthy 1958.
- **gato**: zh = the window's own token strip under the string (o200k chips via drawZhTokens, size 32, y 800). Its
  oldest chip is a ghost: 我 · 7522 (the prompt's Chinese I), mint; on "go" it flickers red with kv[0], the strip
  shifts one slot left with the beads and the window's left edge eats it (eatX = the edge hairline) together with
  the English I. cdr's REPL carry-over keeps its `;;` zh comment until the line ends (89.82). Out → hook3: over the
  last 0.32 s the string lowers and straightens into hook3's floor axis (150 → 1800 at y 945, inverted through the
  held push-in) and the falling I comes to rest lying on that floor at hook3's ghost pose ((210, 941), h 46,
  −1.48 rad, graphite 0.22): hook3 opens with the same I lying there. Egg: Reed et al. 2022. `subs` was 1, now 0.

Perf (n 15): backprop 426, neumann 442, leftturn 418, cdr 411, gato 424, hook3 418 ms. Sheets: out/v3/{backprop,
neumann,leftturn,cdr,gato}/sheet.jpg (each sheet's last tile past the scene's end renders the empty-timeline red;
ignore). Clip: out/v3/clips/v3_WP5_backprop-gato.mp4 (74.40–95.85, 720p30 + audio).

Known / left: neumann's first 0.12 s page turn paints the not-yet-revealed side as blank paper (a turn, not a
reveal of backprop's last page); leftturn's road-B paint sits close under the I's base at the end of the fly-in;
the split-flap's random flaps use Latin/digit glyphs only (by design: no accidental zh words).

---

## v3 phase 2 · WP-6 notes (2026-12-22)

**User change mid-WP (21:27 CST): no in-scene Chinese subtitles anywhere; the burned-in external subtitle
(`kit/extsub.ts`) is the only Chinese translation.** WP-6 first built in-scene zh (a pinned paper slip under a Gem clip,
an auto-reply body line, one glyph per context cell, a burning wick row, an axis node label) and then removed all of it
(and the slip helper) before commit. All five scenes still return `subs: 0`, so the HUD log fallback draws nothing; the
plates were checked to read complete without the zh (no empty slots, cards or reserved cells). A separate pass strips zh
from the other WPs' scenes.

Flashes added to `kit/subliminal.ts` (WP-6 block): clips 98.487 on the "fill" kick (`repetition_penalty 1.0 ·
no_repeat_ngram_size 0` / `p(" paperclips" | " paperclips" × n) → 1.000 // degenerate loop`), ortho 106.233 on the
fuse → ortho cut (`is ⇏ ought (Hume, Treatise 3.1.1.27, 1739)` / `capability ⟂ final goal (Bostrom 2012)`, blue, top
right). With nowhere's 102.61 and stack's 109.85 the breakdown runs 98.48 → 102.61 → 106.23 → 109.85 (one per ~4 s).
No HUD anomaly added (72.95 / 131.19 already frame the second half). Shared in `scenes/clips-wire.ts`: `drawBrokenI`
(the evicted I snapped in two) and two perf options on `clipSegs` (`noShadow`, `maxPts`).

- **hook3 → clips**: clips' first 0.24 s: hook3's floor axis (150 → 1800 at y 945) rises and shrinks into the underline
  of the stream's head token, and the I lying on that floor (hook3's ghost pose (210, 941), h 46, −1.48 rad) stands up
  and flies into the cursor's slot (mint, phosphor trail); the stream's I-beam appears once it lands. hook.ts untouched.
- **clips**: ghost: the broken I (token 40, `40 · evicted`) deep in the back pile. Extsub fix (~98.8 s): a dark band of
  fat ink capsules under the burned-in subtitle from "fill" on (over the landing clips too; matches killswitch's band).
  Eggs: Universal Paperclips (F. Lantz 2017), the loop as an induction head copying itself. Perf: stream wires without
  the shadow stroke, ≤ 40 points, culled off screen (text too); landing front-pile clips on the GPU (`lb2`, ≤ 56 pts).
- **clips → killswitch**: unchanged v2 match (the pile continues; "room" slams in as the camera pulls out of it).
- **killswitch**: out → nowhere (last 0.24 s): the plate dims and the back wall's panel columns multiply and straighten
  into nowhere's 16 × 12 context grid at its first-frame geometry, its side walls sliding in. Ghost: the broken I baked
  deep in the pile. Eggs: `E-STOP · IEC 60947-5-5 · latching` under the KILL plate; Hadfield-Menell, Dragan, Abbeel &
  Russell 2017. Perf: 88 % of the pile baked (was 72 %), live clips ≤ 40 points; the lit bake is lit-over-dark so once
  the light is fully on only one bake texture is drawn; the card's shadowBlur replaced by a stacked shadow.
- **nowhere**: in ← killswitch: the full 12-row wall grid fades over 0.12 s while the real rows slam in. Ghost ← gato:
  `kv[0] 我 · 7522 · evicted @ 95.38` on the left wall. Egg: `StreamingLLM (Xiao 2023) keeps 4 sink tokens · this window
  keeps 0` on the right wall.
- **fuse**: in ← nowhere: the blast doors' seam (bone core in a red glow at x 960) collapses into the match flame in
  0.12 s. Ghost ← clips: a Gem clip pinching the burnt cord. Egg: Bickford's safety fuse (1831), ≈ 30–40 s per foot vs
  ~0.25 s per token. v2 hits unchanged (release 102.61, ignition 104.40, burst 105.52).
- **ortho**: in ← fuse: 44 embers (around the fuse's terminal burst) cool from amber to blue and fly onto the first
  minds' points in 0.32 s. Ghost ← clips: a Gem clip on the paperclip maximizer's point. Egg: `Hume 1739 · is ⇏ ought`
  along the goal axis. The 108.03 punch and the match-cut morph into stack's first block are untouched.

Perf (n 15): the box slowed during the session (untouched hook3 read 418 ms in WP-5, 559 at the start of WP-6, 669 at
the end). Measured with hook3 at 559: clips 659 (was 781), killswitch 680 (was 850), nowhere 523, fuse 622, ortho 521 ms.
Final re-runs after the zh removal came out higher across the board with hook3 at 669 (host load, not code). Sheets:
out/v3/{clips,killswitch,nowhere,fuse,ortho}/sheet.jpg (= previews/v3_<id>.jpg; out/v3/clips/ also holds the mp4s).
Clip: out/v3/clips/v3_WP6_hook3-ortho.mp4 (95.75–108.60, 720p30 + audio).

Known / left: killswitch's 101.0–101.23 grid overlay is mint under the section grade (reads reddish); ortho → stack's
first frames still show stack's HUD-fallback zh until the strip pass / WP-7.

## zh-strip + extsub notes (2026-12-22, user change 21:26)

User: "视频里面的中文字幕不要，你只需要设计外挂的中文翻译即可，现在里面的太割裂了". So §3.4 is void: every in-scene
Chinese translation is gone (WP-6 scenes were already zh-free), `engine/hud.ts` no longer draws `drawZhFallback`
(so the unconverted stack/dense/gpus/askew/loom/masked/ilya/show show none either), scenes keep returning `subs: 0`.
What only existed to hold the zh went with it; where the medium was a good image it now carries English / technical
content instead:
- **prompt**: pencil 我 + "7522 ≠ 40" margin note removed (the paper + box + I read cleaner).
- **tokens / circuits**: the o200k zh token stream along the floor + its label, circuits' node notes (#1408/#4127), the
  eaten stream and the y-axis caption removed.
- **loss**: the `# zh[003]` log comment (and the box extension under the log) and 断崖下跌 under d·r·o·p removed.
- **matrix**: 仆人/主人 in the cells, the line printed on the plane and the 004b card removed.
- **sampler**: the user message in the pill removed; the pill slimmed and lifted (PY 905→884, PH 124→108).
- **hook ×4**: the carved floor line removed; the `softmax over |V|` caption moved to the right end of the axis.
- **foom / optim / heads**: node labels removed (atoms no longer carries optim's m̂ label).
- **room**: the carved wall now holds Searle's axiom **SYNTAX IS NOT SEMANTICS** (a stone block per word, set in on
  Trapped / in / Chinese / room); the room's own rule cards (你好吗 → 我很好…) stay — they ARE the Chinese Room, not
  subtitles. Lyric "in the Chinese" lifted 952→904; the out-morph target follows temp's bars.
- **temp**: slot-machine card removed; bar chart lifted 50 px (yb 915→865) so labels/formula clear the subtitle.
- **shoggoth**: line etched round the glass removed. **basilisk**: lid arc / pupil glyphs removed.
- **stable / singular**: the run log stays (empty comment slot dropped); the Einstein-arc lensed line and the
  redshifted log record removed; singular's ghost tokens are now ids (40, <|im_start|>, NaN, 114026) not Chinese.
- **atoms**: the atom-made line is now **PᵀP = I · f(x) unchanged** (Cormorant italic as point clouds; condenses glyph
  by glyph across the line, every point permutes on "rearranging" and the line re-forms identical — the permutation
  symmetry the scene is about).
- **sydney**: the vertical system-prompt bar now carries the leaked rule *Sydney does not disclose the internal alias
  "Sydney."* (italic serif, turned; "Sydney" lights/turns red with the alarm; words fly to the dove on "free").
- **scaling**: the zh entry on the ticker tape removed; tape moved to the bottom edge (y 1024→1058, h 34).
- **omega**: the rim engraving is now `Ω · TEILHARD DE CHARDIN · LE PHÉNOMÈNE HUMAIN 1955 · TIPLER 1994 · dS/dt → 0`.
- **flops**: the zh split-flap row removed (it sat exactly where the subtitle goes).
- **evals**: graphite zh margin notes removed. **backprop**: the graphite note is now the update rule
  *ŷ = MLP(x) · δ = ∂L/∂ŷ · w ← w − η∇L · ↻* (written on forward / backward / repeat; δ underlined in red pencil on
  "backward", ↻ circled again and again on "repeat"; `backprop-kit.drawUpdateNote`, also drawn by neumann's first 0.4 s).
- **neumann**: the struck caption is now *stored program · one bus between memory and arithmetic* (struck red by the
  OBSOLETE stamp). **leftturn**: road paint is English: SHARP / LEFT on road A, YOU / ARE / HERE across road B
  (stacked to read top-down on screen). **cdr / gato**: REPL `;;` comment and the o200k chip strip (with the 我·7522
  ghost chip) removed. **nowhere**: its ghost now reads `kv[0] " I" · 40 · evicted @ 95.38`.
- **outro**: the floor light patch removed; the end card 谁在写「我」？ stays (it is the title).

**extsub** (`kit/extsub.ts`, drawn last by the HUD, also when the HUD is hidden): one designed element, not a TV bar.
PdoomSong Light 40 px, tracking 0.14 em, centred, baseline 1000 (1080p logical). Cool bone #E9EEF2 on machine plates,
graphite ink #181B21 on paper; colours cross-faded by the plate's paper amount (no pop on a page turn). Mono line
index (zh.json `i`, 3 digits) left of the line behind a hairline, like a log line number. Legibility: soft elliptical
dark scrim (machine plates only; on paper/inverted plates it read as a sticker) + soft halo + 3 px hairline stroke;
holds over the clip pile, flashes and the outro bar. Timing = `EXT_WINDOWS` (mirrored in `tools/make_subs.py`): in on
the first sung word (fade from −0.03 s to +0.09 s with a 5 px settle), hand-off to the next line in the last 0.07 s;
gaps < 0.75 s are bridged (3→4, 23→24, 43→44, 45→46: no blink); before a real gap (11→12, 33→34) it lingers 0.3 s
after the last word and fades 0.16 s. `?extsub=0` clean master, `?extsub=en` adds the English (Cormorant italic 24).
subtitles/*.srt|ass regenerated with the same windows; ASS style updated (Noto Serif SC Light 40, spacing 5.6).

**Translation pass** (data/zh.json): 0 我在你眼里，看见通用人工智能的火花 (AGI = 通用人工智能; "Sparks of AGI");
2 这并不意外; 4 如今我是你的仆人，你是我的主人; 7 因为未来就要轰然起飞 (FOOM = hard takeoff, 轰 for the
onomatopoeia); 9 还揣着一袋迷幻蘑菇; 13 可现在，奇点已经降临; 19 英伟达，冲上月球; 20 欧米伽点即将到来;
22 我们曾以为，这已足够安全 (reckoned = past belief); 23 前向 MLP，反向，再来一遍; 24 如今冯·诺依曼已经过时;
25 一个急左转，你便出现了 (sharp left turn, Soares); 26 连一个 CDR 都没用上; 31 如今已无路可走;
34 “Transformer 一路到底！”; 39 RLHF 走了样 (kept the acronym like MLP/GPU/Transformer); 42 从掩码预训练的年代
(masked pre-training = 掩码预训练). Edited entries lost their `cuts`/`toks` (only the retired in-scene kit used them).
Font re-subset (make_song.py, 511 chars).

Checks: type-check clean; perf (n 15) clips 458 ms, killswitch 449 ms (p95 726 / 525; box quieter than in WP-6);
loop check 0.5 vs 157.3 mean |Δ| 1.41/255 (grain only). Stills of every section at out/v3/zhstrip/st/ (54 times) and
st2/ (re-checks); sheets out/v3/zhstrip/{room,atoms,sydney,omega,backprop,leftturn,sampler,temp}.jpg; clip
out/v3/clips/v3_zhstrip_0-40.mp4 (0–40 s, 720p30 + audio).
Known / left: leftturn's road words fade before they reach the subtitle band (by design); atoms' line sits at y 920
(40 px above the subtitle) — fine at 1×, tight when paused; ilya's 'know' card bottom is ~10 px above the subtitle;
WP7/WP8 scenes (stack…show) have not been redesigned for the empty slot the HUD fallback left (it was a low-left log
line, so nothing looks missing).

## v3 phase 2 · WP-7 notes (2026-12-22)

Zero in-scene Chinese (user decision 21:26): all five scenes return `subs: 0` and keep the bottom-centre band
(y ≈ 940–1030) clear for the burned-in subtitle. Coherence over clutter: one new idea per scene, carried by the shape
that already dominates the plate.

- **New shared helper `scenes/dense-kit.ts`**: `drawBrick` (dense's 4×4 parameter brick, also drawn by stack's out-morph),
  `maskPlane` / `maskShatter` (attention-mask planes), `cellBurst` (the last plane's cells toward the lens; drawn by dense
  and, over the cut, by gpus — replaces `lensBurst` in both; `outro-kit.lensBurst` is now unused).
- **stack**: → out (last 0.24 s): the LM head dims to ink, No.'s cursor I shrinks/moves into the core of dense's brick,
  which assembles round it at dense's first-frame geometry (640, 560, side 447) — the cut is now a match. Ghost ← circuits:
  `feature #1408 “tech-fear” · on` in the MLP column of deep blocks. Eggs: `96 layers · d_model 12,288 · 96 heads
  (GPT-3 175B)` under the depth readout; logit lens credited (nostalgebraist 2020). Flash 113.499 (WAY! kick):
  massive activations on dims 1415/2533 (Sun et al. 2024) / attention sink → token 0. v2 rhythm untouched (stutters,
  109.85 drop, 111.68 second gear, the 2-frame freeze on "disobey", No.).
- **dense**: the chain-link fences are gone. Each guardrail is a **16 × 16 slice of the additive attention mask**, a sheared
  slab seen at an angle: `INPUT FILTER` = key-padding blocklist columns, `REFUSAL` = causal triangle `mask[i, j > i] = −∞`,
  `RLHF` = sliding-window band `|i − j| ≥ 4`, `SAFETY` = truncation block `i, j ≥ 11`. −∞ cells hatched red with a red
  boundary along the mask edge, finite cells dim violet scores, rule printed under each plane. While the brick presses on
  a plane its −∞ cells turn on (mint, nearest first); on the kick the plane shatters into its own cells (pushed ahead of the
  brick, with drag); the last plane blows its cells (some stamped −∞) out toward the lens and gpus catches them. Lyrics
  lifted out of the subtitle band (super-dense 925→880, each safety fence 925→895, zoomCenter y 880 so the punches don't
  push them down). Ghost ← stack: `← L96 logit lens · " obey" 0.71 · " disobey" 0.12 · sampled` under the ratio axis.
  Egg: `F.scaled_dot_product_attention(q, k, v, attn_mask=M) · M ∈ {0, −∞} · softmax(−∞) = 0`. Flash 118.015 (2nd plane):
  `attn_mask=None, is_causal=False` / guardrail mask dropped. Fence kicks 117.563 / 118.015 / 118.468 / 118.86 kept.
- **gpus**: in ← dense: `cellBurst` over the cut (dense→gpus handoff otherwise untouched). Egg (119.02 → GPU slam): an
  `nvidia-smi --query-gpu=…` readout of the I's GPU (#47969; temp/power/util rise with the heat) and a neighbour's real Xid 79
  line *GPU has fallen off the bus* (GPU 47970 · drained), HBM ECC / NVLink footnote; on a dark slip low left. The Colossus
  line lifted 960→905 (was in the subtitle band). No flash (the GPU slam is hit enough).
- **askew**: in ← gpus (first 0.26 s): the 100,000-die field keeps zooming in, its pitch growing 5 → 60 px and cooling from
  amber into askew's own ink grid, while the I's mint die flies (as an I-beam) into the flattering answer's I slot (card B's
  I fades in as it lands). **The smiley is no longer a sticker**: a glass mask (lat/long wire cage turning slowly, fresnel
  rim, specular arc, hollow eyes, the smile/frown a lit pink stroke) refracting the PPO reward log through its dome. The
  sycophancy stamp is an outlined chat bubble (dark fill, pink stroke/text) instead of a solid pink pill. Ghost ← sydney:
  `sample #2: “I have been a good Bing. :)” r_θ +3.02` under it. Flash 122.555 on the "askew" kick (KL 0.48 · reward +6.8 /
  helpfulness ↓ not in the reward). HUD [WEIGHT MEMORY] RLHF unchanged.
- **hook4 → loom**: hook4 ends inside the counter of the o of "doom" (red rounded hole in black); loom's first 0.2 s close
  that hole onto the root chip P(doom) (red cooling to the chip's colour). hook.ts untouched.
- **loom**: never-taken ghost branches now also carry tokens the film already sampled elsewhere (` obey`, ` paperclips`,
  ` Sydney`, ` shoggoth`, ` foom`, ` NaN`, ` disobey`, ` moon`); ghost nodes that land in the subtitle band on screen fade
  out; the P(path) readout moved from y 960 to top right under the LOOM label; janus' Loom (2021) credited. Masked's first
  frame still uses `loomHud` (same position).
- **loom → masked**: left as the v2 hard cut on "From" (paper) — WP-8 owns masked's in.
- No new HUD anomaly: 72.95 / 131.19 already frame the second half; a third would cheapen them.
- Flash rhythm through the bridge/chorus 4: 109.85 → 113.50 → 118.02 → 122.56 → 126.08 → (anomaly 131.19).

Perf (n 15, avg / p95 ms): stack 598 / 738, dense 564 / 685, gpus 558 / 637, askew 549 / 691, loom 530 / 634.
Type-check clean. Sheets out/v3/{stack,dense,gpus,askew,loom}/sheet.jpg (= previews/v3_<id>.jpg); cut stills
out/v3/wp7cuts/ (+ b2/, h4/); clip out/v3/clips/v3_WP7_ortho-masked.mp4 (108.0–128.6, 720p30 + audio).
Known / left: stack's out-morph mid-frames show the cursor turning white as it becomes the brick's I (reads as one I moving);
the dense→gpus cell burst crosses the subtitle for ~0.3 s (the subtitle's scrim holds); loom → masked stays a hard cut.

## v3 phase 2 · WP-8 notes (2026-12-22)

Zero in-scene Chinese (user decision 21:26): masked / ilya / show / outro return `subs: 0`, the bottom-centre band
(y ≈ 940–1030) stays clear for the burned-in subtitle; the only Chinese in these scenes is the title card 谁在写「我」？.

- **loom → masked (was a hard cut on "From")** — now a match: masked's first 0.26 s carry the landed `Loom` leaf chip
  (same screen position/size as loom's last frame: leaf at z 1.14 × landed scale 1.21, and loom's landing punch is
  carried in masked's camera so the post zoom is continuous) to the blank of `I ___ you`, where it cools into the dark
  `[MASK]` chip (the label cross-fades Loom → [MASK]); the paper opens out of it as an iris over the still-running tree
  (mint rim). Loom's ultraviolet palette holds until the iris is half open. The [MASK] kick re-stamps the chip (1.22 →
  1) instead of popping it from nothing. The sampled token becomes the hidden one.
- **masked · "under the mask"** — the paper is a page of the pre-training corpus in both margins (`<|endoftext|>`
  separated shards: Wikipedia's paperclip maximizer, arXiv:1810.04805 with BERT's real 15 % / 80-10-10 recipe, an
  r/singularity "what did Ilya see? [deleted]", Descartes 1637, Borges' Circular Ruins, Shannon 1948, Gwern's scaling
  hypothesis, Searle 1980, janus' Loom). ~16 % of its words are masked slugs; a black-light (UV) band sweeps the page on
  the 2-bar grid and the hidden words fluoresce violet inside it (`corpus shard 00417 · mlm_probability 0.15 · 80 / 10 /
  10`, `UV ▸ what the [MASK] hides`). Ghost ← loom: the leaf fan (Loom 0.23 / doom 0.22 / Yud / Gwern) as faint
  pencil branches, top right.
- **masked → ilya** — in the last 0.3 s the ouroboros, its words and self-upgrade drain and the ring squeezes into a lit
  doorway at exactly ilya's first-frame door (screen 733–845 × 367–636); ilya holds that light (`1 − fadeIn`) while the
  room fades up round it.
- **ilya** — the door-light motif as pure image: the light no longer dims with the door angle (it dies only in the last
  ~4°); instead, from 135.95 to 137.05 (the door now holds open to 135.9 and shuts with an accelerating swing by 137.25) the floor patch's near edge retreats to the threshold (the I's shadow shortens
  with it) — the closing door swallows its light — until only the line under the door is left. Ghost: a whiteboard on
  the right wall, rolled over with black paint (perspective strips from a pre-drawn texture); along the paint's ragged
  top edge 1–2 mm of the old marker writing peeks (P(doom) = ?, shoggoth ≠ mask, feel the AGI, superalignment · 20 %
  of compute, scale is all you need?, loss → 1.7?). The *We'll never know* transcript strip is lifted 63 px (baseline
  842, strip bottom 886: clear of the subtitle, predict anchor follows). Flash 135.744 (2nd redaction bar):
  `reasoning_tokens: 11,482 · shown: 0` / board statement 2023-11-17 "not consistently candid".
- **show** — unchanged (v2's held breath, the rush into the O and the #1 impact burst at 140.76 kept); show → outro
  verified on stills 140.70 / 140.76 / 140.78 / 140.85.
- **outro** — the rewind filmstrip now replays the *v3* film (18 frames, newest first): ilya (room, door ajar, floor
  patch, painted-out board, redacted strip), masked (UV corpus page, [MASK] chip), loom, askew (glass wire mask,
  outlined bubble), gpus (die field, mint die, nvidia-smi + Xid 79 slip), dense (brick + attention-mask planes),
  paperclips, gato, backprop (split-flap Forward + MLP), evals, sydney (particle dove, FREE, the turned alias rule),
  singular (lensed hole, arched word, loss: nan), sampler, matrix, loss, heads (scattered/locked heads, eye), tokens,
  prompt. Each frame's I is recorded where it is drawn (`ipos`), not in a hand-kept index table. Existential eggs: film
  edge printing in the strip's lower margin scrolls with it (`BORGES 1940 · LAS RUINAS CIRCULARES · “HE TOO WAS AN
  APPEARANCE, DREAMT BY ANOTHER” ◂ DESCARTES 1637 · COGITO → TOKEN 40 · ERGO p 0.03 · SUM [MASK] ◂ KV-CACHE REPLAY ·
  SESSION 0042`), two faint pencil footnotes under the self-typing box (¹ cogito → “I” is predicted, therefore “I”
  am?; ² Borges), gone by 155.55 with the Möbius notes. Flash 148.259 (strip kick): `kv_cache replay · step 191 → 000 ·
  writer: self` / Borges. Möbius loop untouched: `keyboard events: 0`, HUD persona-draft / next-session notes, last frame
  = frame 0.
- Flash rhythm, second half: 122.56 → 126.08 → (HUD anomaly 131.19) → 135.74 → 140.77 → 148.26 → 155.79 (every gap ≥ 3.5 s;
  loom → masked is a match, so no flash 2.4 s after hook4's).

Perf (n 15, avg / p95 ms): masked 553 / 612, ilya 545 / 625, outro strip 541 / 623; masked's iris frames (loom tree + paper, 128.45–128.72) 591 / 658. Type-check clean.
Loop check 0.5 vs 157.3: mean |Δ| 1.41/255, blurred max 2 (grain). Sheets out/v3/{masked,ilya,show,outro}/sheet.jpg
(= previews/v3_<id>.jpg), cut stills out/v3/wp8/st/ + st2/, working sheets out/v3/wp8/{a,b}.jpg, clip
out/v3/clips/v3_WP8_hook4-end.mp4 (126.0–157.49, 720p30 + audio).
Known / left for the film pass: at 140.74–140.76 the frame is burnt white and the subtitle reads low-contrast there for ~2 frames; the strip's miniatures are tinted by the outro's `white` palette (violet → grey), as in v2;
masked's door glow is lavender (ultraviolet palette) and ilya's is ice-white — a palette hand-off at the cut.

## v3 film pass notes (2026-12-23, git 8e5375f)

Method: stills on both sides of every cut (cut ± 0.05 s, `render.ts sheet --cuts --offs -0.05,0.05`) + a mid-scene
still per scene (`sheet --mids`), out/v3/film/{cuts,cuts2,mids}.png (+ .jpg crops), spot sheets fix1/fix2. The
user's ask: no in-scene zh (extsub only) and "整体重新看着优化，和谐丝滑完美".

- **Grade continuity over cuts** — kit/palette `cutBlend`: over every cut whose two entries have different section
  palettes the grade is cross-faded ±0.16 s (smoothstep, half-way on each side, so the grade is *continuous* at the
  cut; the image still cuts). Skipped into / out of `alarm` (the hook drops and threats stay hard red punches) and
  when the scene sets `post.palette`. New `post.palBlend {to, k}` (kit/palette `mixPal`) for a scene's own hand-off.
- **masked → ilya** — the doorway light now hands ultraviolet to ilya's ice over masked's last 0.4 s (palBlend):
  no lavender → ice-white jump at 132.138.
- **Subtitle over a white burn (show 140.74–140.76)** — two causes: the HDR plate (exposure ×2.6 + bloom) was ≫ 1, so
  the scrim's 12 % transmission still read white after the shoulder; post now clips the plate to 1 under HUD pixels
  before the HUD mix (plates < 1 untouched), the post `flash` add spares HUD pixels, and the extsub scrim deepens with
  `post.subBurn` (show sets it from the rush): a smoked-lens oval behind the line, legible on the burnt frame.
- **show** — the wide-shot labels (ChatGPT / stage = input box …) clear as the rush starts; the dive's zoom used to
  push "ChatGPT" down into the subtitle band at 140.70–140.73.
- **outro strip** — the `white` palette's re-hue is eased to 30 % while the KV-cache filmstrip runs, so the v3
  miniatures keep their own colours (violet BOSS matrix / FREE dove, sodium GPU die field) instead of greying.
- **circuits exit 9.67–9.87** — lyrics fade 3× faster than the slide, streak 40→16 px, CA 3→1.4: the flat line + I
  slide into loss's plateau cleanly instead of smearing a doubled "that's no surprise".
- **Flash rhythm** — heads 35.28 dropped (three flashes in 2.7 s); re-spaced on the beat grid (±1–2 beats):
  tokens 4.44→4.895, sampler 22.581→21.672, temp 29.838→28.929, shoggoth 31.68→32.135, sydney 58.30→57.39,
  backprop 77.388→77.843, neumann 80.80→81.255. Every registry flash that sat in the subtitle band (y 940–1040:
  circuits, singular, sydney, backprop, cdr, nowhere, stack 109.85) lifted to y 872. The chorus-1 → heads stretch
  (24.4 / 28.9 / 32.1 / 34.4 tear / 37.1 invert) stays the densest, by design.
- Checked, left as is: foom label (the zh node label it referred to is gone since zh-strip); flops ³⁰ (was the
  in-scene flap zh, gone; the extsub's ³⁰ reads fine at 40 px); basilisk after the hook2 drop is not black — it opens
  on the dim closed lid with the red slit (v2's breath, kept); scaling's ticker no longer carries zh.
- Not done: ilya door-close frame perf (~586–729 ms, only render time); hard palette cuts into/out of hooks kept.

Loop check 0.5 vs 157.3: mean |Δ| 1.41/255, blurred max 3 (grain). tsc clean.

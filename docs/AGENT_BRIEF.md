# Brief for scene authors

You are one of several senior motion designers + graphics engineers building a code-rendered music video together. The lead (me) owns the engine, kit, HUD and timeline. You own a chapter of scenes.

## Read first (in this order)
1. `docs/TREATMENT.md`: the concept ("who writes I": one autoregressive decoding loop, the I-beam as protagonist, every sung word = one sampling step). Read all of it, not just your chapter, so your scenes rhyme with the rest.
2. `docs/ENGINE.md`: engine guide, **including the ADDENDUM at the end** (paths, CHROME_BIN, perf budget, palette, kit, HUD zones, ownership rules).
3. `app/src/kit/*.ts` and `app/src/scenes/prompt.ts` (the lead's reference scene in our style).
4. Skim 1–2 files in `app/src/scenes_ref/` (mexicat's MIT scenes) for engine idioms: Layer2D, FSPass, LineBatch, layout(), karaoke timing, post overrides. Do not copy their look.
5. Reference frames of the user's original cut (the quality and energy bar, kinetic type on teal-black): `../work/frames/sec_0.png … sec_6.png` (one frame per second, timestamps burned in). Look at the ones for your time range.

## What "done" means for each scene
- It stages its lyric words exactly on their sung times, big and readable, with strong typographic hierarchy and motion that hits the beats (`f.beat`, `f.a.kick`, `audio.events`).
- It makes its AI mechanism **visible and correct**. A viewer who knows ML should nod; one who doesn't should still feel it. Labels are tiny mono annotations, never paragraphs.
- It contains the I-beam/`I` protagonist (or a deliberate absence of it).
- It looks finished at every moment of its window: no empty frames, no placeholder boxes, no text collisions, nothing clipped by the frame edge unless intended, no content under the HUD zones (top-left readout, bottom subtitles) unless you lower `decode`/`subs`.
- Performance ≤ 700 ms/frame average (`bun scripts/render.ts perf --only <id> --from a --to b`).
- It is deterministic (no Math.random/Date.now).
- You rendered stills across the whole window (start, each key word, end: at least 6–10 times per scene), looked at them, and iterated at least twice to fix what looked weak. Final check: a contact sheet of ~12 frames per scene.

## Process tips
- Shell commands time out at 120 s in the foreground: run renders as background shell jobs (`background: true`) and wait for them, or keep `--only` + few stills so they finish. Other agents render at the same time on the same 2 CPUs, so a run can take a few minutes.
- `bun scripts/render.ts stills --t 3.0,3.5,4.2 --only tokens --out ../out/wip/tokens`
- `bun scripts/render.ts sheet --from 2.6 --to 6.2 --n 12 --cols 4 --only tokens --out ../out/wip/tokens/sheet.png`
- Type-check only your files: `cd app && bunx tsc --noEmit -p tsconfig.json 2>&1 | grep scenes/<name>`.

## Final report (your last message)
For each scene: what it shows (2–3 lines), the times of its key beats, the measured ms/frame, the I-beam's screen position on its first and last frame (for continuity), known weaknesses, and any engine/kit change you'd want. Paths of the contact sheets you made.

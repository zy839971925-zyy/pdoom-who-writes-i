# V3 work-package agent brief (phase 2)

You are the only agent on this 2-CPU machine: render ONE job at a time, long ones as background shell jobs
(a foreground command dies at 120 s). Project root ..,
code-rendered music video in pdoom-i/.

Read, in order: docs/USER_BRIEF_V3.md (the user's brief, Chinese), docs/TREATMENT_V3.md (concept, palette,
kit, per-scene plan, your WP in §6), docs/ENGINE.md (+ its v3 addendum at the end), memory/PROJECT.md (v3
section). Converted examples (search "v3" in them): scenes/prompt.ts, tokens.ts, shoggoth.ts (GL lens pass,
morph-out to heads), heads.ts, outro.ts. Kit: kit/zhsub.ts, kit/substrate.ts, kit/subliminal.ts,
kit/hudstate.ts, kit/phosphor.ts (+ v2 kit: camera.ts, predict.ts, palette.ts).

The user's v3 asks (keep all v2 rhythm work): information overload at 1×, archaeology when paused;
computational aesthetics + existential chill; Z-depth substrate + front layer; subliminal flash frames;
machine vs paper materials; upgrade cartoonish assets; topological/match transitions instead of hard cuts;
ghost remnants of earlier scenes; Chinese subtitles living inside each scene's medium (no bottom bar), thin
Song serif + mono index tags, parameter-driven effects; hardware/philosophy easter eggs; HUD state machine.

Per scene: return `subs: 0` and draw the line with drawZh / drawZhTokens in the medium the treatment names
(improve on it if you find better); implement the in/out transitions with both neighbours (render the frames
either side of each cut); add the listed ghosts, flashes (registry in kit/subliminal.ts, your scene's block),
eggs; tune `sub`/`subKind`/`fg` if the substrate fights the plate. New Chinese literals → run
`python3 scripts/make_song.py` (font subset). Never use the `flash` post override.

Setup: bash work/c2/setup.sh; export PATH=$HOME/.bun/bin:$PATH NO_PROXY=localhost,127.0.0.1;
CHROME_BIN=$(ls -d ~/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell | head -1);
cd pdoom-i/app; reuse vite on 5190 if running, else `PDOOM_NO_HMR=1 bunx vite --port 5190 &`;
`bun scripts/render.ts sheet|stills|perf|video ... --url http://localhost:5190` (`--query v3=0` = layers
off, for A/B). Write mp4s to /tmp then copy. Sheets → pdoom-i/out/v3/<id>/sheet.jpg — LOOK at each.

Checks: type-check clean (`bunx tsc --noEmit -p tsconfig.json`), perf ≤ 700 ms/frame avg (`perf --n 15`),
loop check if you touch prompt/outro/HUD (stills 0.5 and 157.3 differ only by grain). Commit in pdoom-i git.
Report: per scene what changed, perf, sheet paths, anything unfinished.

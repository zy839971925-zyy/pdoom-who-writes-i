# V2 work-package agent brief

You are the only agent on this 2-CPU machine; render one job at a time as background shell jobs.
Project root .., code-rendered music video in pdoom-i/.
Read: memory/PROJECT.md (V2 section), pdoom-i/docs/TREATMENT_V2.md (your work packages), kit app/src/kit/camera.ts (punch, slam, shake, follow, whip, kickClock, holdTime, snapKick), predict.ts, palette.ts, engine/post.ts, data/beats.json. Converted examples: loss, hook, foom, scaling, basilisk, sampler, singular, sydney, leftturn, optim, backprop, neumann.

User's v2 asks:
1. Much stronger rhythm AND 顿挫: locked to the music, extremely punchy/tense at big moments; stop-start syncopation (freezes/holds, stutters, hard stops on rests), not constant motion.
2. Next-token prediction stacks above sung words (HUD `post.predict` anchor), never a ring.
3. Deeper, insider-accurate ML content so real practitioners instantly get it (specific, correct references), not generic decoration.
4. Community memes/in-jokes where they fit (shoggoth with smiley mask, paperclip maximizer, stochastic parrot, "just scale it", "feel the AGI", "stack more layers", Waluigi effect, "I have been a good Bing :)", RLHF sycophancy "You're absolutely right!", Chinchilla, bitter lesson, etc.).
5. Lavish and stunning: richer lighting, depth, texture, typographic craft. Palette per section via palette.ts.
6. Big climaxes burst out of frame with fast camera follow.

Rules: type lands on the sung word, camera hit on the kick (snapKick). No greying `flash`. Every frame a pure function of t. Perf ≤ ~700 ms/frame avg (`perf --n 15` per scene). Motion streak ≤110 px, radial blur ≤0.06. Keep subtitles band (y≈1000–1050) and top-left readout readable. Type-check must pass. Check cuts into/out of your scenes hand off cleanly (render pair stills).

Setup: bash work/c2/setup.sh if bun/chrome missing; export PATH=$HOME/.bun/bin:$PATH NO_PROXY=localhost,127.0.0.1; export CHROME_BIN=$HOME/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux-arm64/chrome-headless-shell; cd pdoom-i/app; reuse vite on port 5190 if running, else PDOOM_NO_HMR=1 bunx vite --port 5190 &; bun scripts/render.ts sheet|stills|perf|video ... --url http://localhost:5190. Write mp4s to /tmp then copy. Sheets to pdoom-i/out/v2/<id>/sheet.jpg — LOOK at each. For P0 moments render a short clip with audio into pdoom-i/out/v2/clips/ and check frames around the hit.

Report: per scene what changed, perf ms, sheet paths, anything unfinished.

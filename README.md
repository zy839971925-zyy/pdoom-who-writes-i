# 谁在写「我」 · Who writes "I"
### A code-rendered music video for "I'm Upping My P(doom)" · 157.49 s · 1920×1080 · 60 fps

[中文](#中文) · [English](#english)

---

## 中文

### 概念

整支 MV 是**一次自回归解码循环**，主角是 token **`I`**（o200k 词表 id **40**）。

- 聊天输入框里那根闪烁的光标叫 **I-beam**。「写字的东西」和「我」是同一个字形。视频从一个空的 ChatGPT 输入框开始：没有人打字，I-beam 自己把自己打了出来。
- **每唱出一个词，就是一次采样。** 每个词背后都有一个概率分布、一群竞争候选（rivals），最终有一个被选中。左上角的 HUD 实时显示：step、token、p、temperature、top-p、上下文占用。
- `AGI` 在分词器里是 ` AG` + `I`：那个「我」一直藏在 AGI 里面。
- **P(doom)** 在这里就是字面意思：下一个 token 是 ` doom`（id 114026）的 softmax 概率 p(" doom")。它在每段副歌里上升：0.02 → 0.15 → 0.42 → 0.81 → 0.999 → 1.000。
- **首尾相接：最后一帧就是第一帧**（空输入框、闪烁的 I）。视频的输出成为它自己的提示词：`while True: I = sample(model(I))`。最后的问题卡：**谁在写「我」？**

每一帧都是歌曲时间 `t` 的确定性函数，所以浏览器里的实时预览和离线导出的 1080p60 视频完全一致。完整的分镜与风格说明见 [`docs/TREATMENT.md`](docs/TREATMENT.md)，引擎与场景 API 见 [`docs/ENGINE.md`](docs/ENGINE.md)。

### 音频与时间轴（先读）

原曲和引擎音频不随本仓库分发。请将有权使用的原曲放到 `audio/pdoom.mp3`，运行 `bash tools/prepare_audio.sh` 生成前补 0.543 s 的 `audio/song.m4a`。
**成片以原曲的 t=0 为准**：引擎里的 t 比原曲晚 0.543 s，`tools/render.sh` 会从 t=0.543 开渲并混入原曲。整片导出、提速和验收见 [`docs/RENDERING.md`](docs/RENDERING.md)：

```bash
bash tools/render.sh                                         # 4K120 HDR10 母版 → out/PDoom_谁在写我_v3_4K120_HDR10.mp4（可断点续渲）
python3 tools/check_av.py out/PDoom_谁在写我_v3_4K120_HDR10.mp4 --from 40 --len 20   # 音画同步 + HDR 峰值自检
```

### 运行

需要 [bun](https://bun.sh)、ffmpeg，以及一个 Chromium（离线渲染用；Playwright 的 headless shell 即可，用 `CHROME_BIN` 指定路径）。歌曲文件放在 `audio/pdoom.mp3` 并运行 `tools/prepare_audio.sh`（歌曲不属于本项目，见致谢）。

```bash
cd app
bun install
bunx vite                      # 开发预览：http://localhost:5173/?t=23.0
                               # 空格 播放/暂停 · ←/→ ±1 s · [ / ] 上/下一个场景 · l 循环当前场景 · h 隐藏 UI

# 离线渲染（另开一个不带热重载的服务器更稳）
PDOOM_NO_HMR=1 bunx vite --port 5190 &
export CHROME_BIN=/path/to/chrome-headless-shell
bun scripts/render.ts stills --t 1.5,26.2,141 --out ../out/stills --url http://localhost:5190
bun scripts/render.ts sheet  --from 97.1 --to 99 --n 12 --cols 4 --only clips --out ../out/clips.png --url http://localhost:5190
bun scripts/render.ts perf   --from 20 --to 25 --url http://localhost:5190
bun scripts/render.ts video  --from 0 --to 157.49 --fps 60 --crf 18 --preset veryfast --out ../out/pdoom.mp4 --url http://localhost:5190
```

`video` 模式的常用参数：`--from/--to`（秒，按帧号 round(t×fps) 对齐，可分段渲染后用 ffmpeg concat 拼接）、`--noaudio`、`--workers N`（并行 headless Chrome 数）、`--samples N|auto`（运动模糊/时间抗锯齿）、`--scale 2`（真 4K）。在纯 CPU（SwiftShader）上约 0.4–0.9 s/帧。

### 结构

- `app/src/engine/` —— 渲染核心：时间线播放、后期（bloom、halation、颗粒）、排版（Archivo / IBM Plex Mono / Cormorant Garamond / 单线绘图字体）、GPU 线条批处理、HUD（解码读数、中文字幕、P(doom) 仪表）。
- `app/src/kit/` —— 共用小部件：I-beam 字形（`ibeam.ts`）、token 色块（`chips.ts`）、解码状态（`decode.ts`）、聊天框（`chatbox.ts`）。
- `app/src/scenes/` —— 每个镜头一个模块（prompt、tokens、circuits、loss … ilya、show、outro），共 40 余个；`scenes_ref/` 是上游 mexicat 的原始场景，仅作引擎用法参考。
- `app/src/timeline.ts` —— 剪辑：每个场景的时间窗，锚定在歌词行上并吸附到节拍网格。
- `app/scripts/render.ts` —— 离线渲染器（headless Chrome → WebSocket 传原始帧 → ffmpeg）。
- `data/` —— 词级歌词时间（`lyrics.json`）、节拍/段落/包络分析（`audio.json`）、o200k token（`tokens.json`）、候选分布（`candidates.json`）、中文字幕（`zh.json`）。
- `docs/` —— 分镜脚本、引擎指南、场景作者简报。
- `out/` —— 渲染输出（不在源码包里）。

### 致谢与许可

- **引擎**：fork 自 [mexicat/pdoom-video](https://github.com/mexicat/pdoom-video)（MIT，© 2026 Giacomo Magnanini），其 [`LICENSE`](LICENSE) 原样保留。本项目的代码同样以 MIT 发布。
- **灵感**：[JohnHeibel/PDoomVideo](https://github.com/JohnHeibel/PDoomVideo) 与 zeigarnick 的水彩版 MV 提供了想法上的启发。JohnHeibel 的仓库没有许可证，**本项目未复制其任何代码**。
- **歌曲**：《I'm Upping My P(doom)》（"P(doom)"）及其歌词归原作者所有（歌词 osmarks，基于 MusicPerson 的开头主歌与副歌，EleutherAI Discord 社区补充；本 MV 使用的版本见英文部分）。歌曲、歌词与 `audio/`、`data/lyrics.json` 不在 MIT 许可范围内。中文字幕为本项目的翻译。
- **字体**：Archivo、Cormorant Garamond、IBM Plex Mono（SIL Open Font License 1.1，见 `app/public/fonts/src/OFL.txt`）；中文字幕字体 `PdoomCJK` 为 Noto Sans CJK SC 的子集（SIL OFL 1.1）；单线字体 EMS（OFL）与 Hershey（公有领域 / 自由许可）。

---

## English

### Concept

The whole video is **one autoregressive decoding loop**, and its protagonist is the token **`I`** (o200k id **40**).

- The text cursor in a chat box is called an **I-beam**: the thing that writes and the word for the self are the same glyph. The video opens on an empty ChatGPT box with a blinking I-beam. Nobody types; the I-beam types itself.
- **Every sung word is one sampling step.** There was a distribution, there were rivals, one won. The HUD shows it live: step, token, p, temperature, top-p, context fill.
- `AGI` tokenizes as ` AG` + `I`: the I was inside AGI all along.
- **P(doom)** is literally p(" doom"), the softmax probability of the token ` doom` (id 114026). It climbs every chorus: 0.02 → 0.15 → 0.42 → 0.81 → 0.999 → 1.000.
- **The last frame is the first frame** (the empty box, the blinking I). The output becomes its own prompt: `while True: I = sample(model(I))`. The final card asks: **谁在写「我」？ (Who is writing "I"?)**

Every frame is a deterministic function of song time `t`, so the live browser preview and the offline 1080p60 export are identical. Treatment and style bible: [`docs/TREATMENT.md`](docs/TREATMENT.md). Engine and scene API: [`docs/ENGINE.md`](docs/ENGINE.md).

### Audio and timeline (read first)

The audio files are not distributed with this repository. Place a lawfully obtained copy at `audio/pdoom.mp3` and run `bash tools/prepare_audio.sh` to generate `audio/song.m4a` with 0.543 s of lead-in.
**Final renders are aligned to the original song's t=0**: engine time is 0.543 s later than the song, and `tools/render.sh` starts at t=0.543 and muxes the original. Full export, speed-ups and checks: [`docs/RENDERING.md`](docs/RENDERING.md) (Chinese).

### Running it

You need [bun](https://bun.sh), ffmpeg and a Chromium for offline renders (Playwright's headless shell works; point `CHROME_BIN` at it). Put the song at `audio/pdoom.mp3` and run `tools/prepare_audio.sh` (the song is not ours, see Credits).

```bash
cd app
bun install
bunx vite                      # live preview: http://localhost:5173/?t=23.0
                               # space play/pause · ←/→ ±1 s · [ / ] prev/next scene · l loop scene · h hide UI

# offline renders (a server without hot reload is safer)
PDOOM_NO_HMR=1 bunx vite --port 5190 &
export CHROME_BIN=/path/to/chrome-headless-shell
bun scripts/render.ts stills --t 1.5,26.2,141 --out ../out/stills --url http://localhost:5190
bun scripts/render.ts sheet  --from 97.1 --to 99 --n 12 --cols 4 --only clips --out ../out/clips.png --url http://localhost:5190
bun scripts/render.ts perf   --from 20 --to 25 --url http://localhost:5190
bun scripts/render.ts video  --from 0 --to 157.49 --fps 60 --crf 18 --preset veryfast --out ../out/pdoom.mp4 --url http://localhost:5190
```

Useful `video` flags: `--from/--to` (seconds; frames are round(t×fps), so segments rendered separately concat cleanly with ffmpeg), `--noaudio`, `--workers N` (parallel headless Chromes), `--samples N|auto` (motion blur / temporal AA), `--scale 2` (true 4K). On CPU-only SwiftShader expect roughly 0.4–0.9 s per frame.

### Structure

- `app/src/engine/` — renderer core: timeline playback, post (bloom, halation, grain), typography (Archivo, IBM Plex Mono, Cormorant Garamond, single-stroke plotter fonts), GPU line batches, the HUD (decode readout, Chinese subtitles, P(doom) instrument).
- `app/src/kit/` — shared pieces: the I-beam glyph (`ibeam.ts`), token chips (`chips.ts`), decode state (`decode.ts`), the chat box (`chatbox.ts`).
- `app/src/scenes/` — one module per shot (prompt, tokens, circuits, loss … ilya, show, outro), 40-odd in all; `scenes_ref/` holds upstream mexicat scenes, kept only as engine-idiom reference.
- `app/src/timeline.ts` — the edit: scene windows anchored to lyric lines and snapped to the beat grid.
- `app/scripts/render.ts` — offline renderer (headless Chrome → raw frames over WebSocket → ffmpeg).
- `data/` — word-level lyric timings (`lyrics.json`), beat/section/envelope analysis (`audio.json`), o200k tokens (`tokens.json`), candidate distributions (`candidates.json`), Chinese subtitles (`zh.json`).
- `docs/` — treatment, engine guide, scene-author brief.
- `out/` — renders (not part of the source package).

### Credits and licences

- **Engine:** forked from [mexicat/pdoom-video](https://github.com/mexicat/pdoom-video) (MIT, © 2026 Giacomo Magnanini); their [`LICENSE`](LICENSE) is kept unchanged. This project's code is released under the same MIT licence.
- **Inspiration:** ideas inspired by [JohnHeibel/PDoomVideo](https://github.com/JohnHeibel/PDoomVideo) and zeigarnick's watercolor version of the video. JohnHeibel's repository has no licence, and **no code was copied from it**.
- **Song:** "I'm Upping My P(doom)" ("P(doom)") and its lyrics belong to their authors: lyrics by [osmarks](https://docs.osmarks.net/hypha/p%28doom%29_song_objectively_correct_interpretation), built on an opening verse and chorus by [MusicPerson](https://www.udio.com/creators/MusicPerson), with lines from the EleutherAI Discord; the original was made with Udio (Nov 2024). The recording used here is the Suno "Claude-Pop" version posted by [deckard (@slimer48484)](https://x.com/slimer48484/status/2097752569212756134). The song, lyrics, `audio/` and `data/lyrics.json` are not covered by the MIT licence. The Chinese subtitles are this project's translation.
- **Fonts:** Archivo, Cormorant Garamond and IBM Plex Mono (SIL Open Font License 1.1, see `app/public/fonts/src/OFL.txt`); the subtitle font `PdoomCJK` is a subset of Noto Sans CJK SC (SIL OFL 1.1); single-stroke EMS fonts (OFL) and Hershey fonts (public domain / permissive) via `hersheytext`.

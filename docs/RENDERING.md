# 渲染指南（给人或 Agent）

> 音频不随源码分发。将有权使用的原曲放入 `audio/pdoom.mp3`，运行 `bash tools/prepare_audio.sh` 生成引擎用的 song.m4a，说明见 `audio/README.md`。

目标：在本机/云机上把本工程渲染成 **4K (3840×2160) 120 fps HDR10 HEVC Main10** 母版，并在开渲前先把渲染器调到尽可能快。

## 0. 不能改变的东西（验收标准）
- 画面必须与 `tools/render.sh` 默认参数逐像素等价或肉眼无差（同一引擎、同一 HDR 映射、`--samples 2 --shutter 0.5` 运动模糊）。
- 成片以原曲 `audio/pdoom.mp3` 的 t=0 为准：`tools/render.sh` 从引擎时间 t=0.543 s（按帧取整，120 fps 即第 65 帧）开渲并混入 pdoom.mp3。不要再额外加偏移。
- HDR10 元数据：PQ / BT.2020 / 10-bit，master-display L=1600 nits，MaxCLL 1600、MaxFALL 400（render.ts 已写好）。
- 时长约 156.95 s（157.49 − 0.543），帧率 120。码率目标：平均约 150–200 Mbps（crf 14、VBV 200 Mbps；硬件编码器用等效质量）。
- 用 `python3 tools/check_av.py <成片> --from 40 --len 20` 自检：音画同步 |lag| ≤ 1 帧；HDR 峰值约 1600 nits。

## 1. 环境
- bun ≥ 1.1、ffmpeg ≥ 6（`ffmpeg -h encoder=libx265` 能用；有 NVIDIA 卡再确认 `hevc_nvenc`）、python3 + numpy。
- Chrome/Chromium（或 `chrome-headless-shell`），`export CHROME_BIN=/path/to/chrome`。playwright-core 只用来驱动它，不需要下载 playwright 浏览器。
- Windows 用 WSL2（推荐，GPU 可直通）或 Git Bash。

## 2. 已知基线（在一台无 GPU、2 核 ARM、8 GB 内存的服务器上测得）
- 引擎在无头 Chrome 里用 WebGL2 渲染，每帧回读像素经 WebSocket 流给 ffmpeg。
- 软件 GL：SwiftShader ≈ 4.2 s/帧（重场景），Mesa llvmpipe（`PDOOM_GL="--use-gl=angle --use-angle=gl-egl"`）≈ 2.4 s/帧；4K120 + 2 子帧运动模糊全片约 17 小时。
- 2 子帧运动模糊约 +25% 成本。按段只加载用到的场景（`--only`，render.sh 已自动做）逐像素一致，Chrome 内存 3.5→1.1 GB。
- x265 preset medium 在 8 GB 机器上 OOM；faster + `rc-lookahead=12:frame-threads=1` 稳定。117–119 s 是最重的一段。
- 结论：瓶颈几乎全在**没有 GPU**。任何一块独立显卡都应该快一到两个数量级。

## 3. 先调研、再开渲：提速清单（按预期收益排序）
每一项都先用一小段做 A/B：`bun scripts/render.ts perf --from 115 --to 117 --scale 2 --hdr --samples 2`（输出平均 ms/帧，含 GPU 同步和回读），再用 `video` 渲 2 秒对比画面（`ffmpeg -lavfi psnr` ≥ 50 dB 视为一致）。

1. **真 GPU 跑 WebGL**：去掉软件渲染。`PDOOM_GL` 不设时默认是 SwiftShader（render.ts `openPage()`），在有显卡的机器上应设成硬件后端，例如
   - Linux/NVIDIA：`PDOOM_GL="--use-gl=angle --use-angle=vulkan --enable-features=Vulkan --enable-gpu"`，或 `--use-angle=gl`；
   - Windows：`--use-angle=d3d11`；macOS：`--use-angle=metal`。
   用 `chrome://gpu`（`--headed` 打开）或在页面里读 `WEBGL_debug_renderer_info` 确认不是 SwiftShader/llvmpipe。无头模式下 GPU 可能被禁用，必要时试 `--headless=new`、`--ignore-gpu-blocklist`（已加）。
2. **并行**：GPU 够强时 CPU 端（Canvas2D 文字绘制、回读、打包）会成为瓶颈。可调 `--workers N`（同一段内多个 Chrome 交错渲染）或 `JOBS=N`（同时渲几段，render.sh 用 xargs -P）。多 GPU 时最简单的做法是按段分给多台机器/多个容器，每个只见一块卡；out/seg 里的段文件可以直接合并后再跑一次 render.sh 收尾拼接。观察 GPU/CPU 占用找平衡点，注意每个 4K HDR Chrome 约 1–2 GB 内存。
3. **硬件编码**：x265 在 4K120 下 CPU 很重。若有 NVIDIA，给 render.ts 增加编码器选项（`video()` 里 HDR 分支的 `-c:v libx265 … -x265-params` 处）：`hevc_nvenc -profile:v main10 -preset p6 -tune hq -rc vbr -cq 16 -b:v 160M -maxrate 200M -bufsize 300M -pix_fmt p010le`，NVENC 写 HDR10 静态元数据（Mastering Display / MaxCLL）依赖较新的 ffmpeg 和驱动，编完务必用 `ffprobe -show_frames -read_intervals %+#1` 确认这两项 side data 存在、数值为 1600 / 1600,400。Apple 芯片用 `hevc_videotoolbox`。做不到元数据完整就退回 libx265（`--preset medium` 内存够时画质更好）。
4. **回读与传输**：每帧 4K HDR 是 33 MB（x2bgr10le）。确认已使用双缓冲异步回读（engine.ts `readFinish`、PBO），WebSocket 不成为瓶颈；可对比 `--chunk`、`--mem-gb`、`--spool-gb`（有大内存/快 SSD 时调大）。
5. **运动模糊子帧**：`--samples 2` 必须保留（画面要求）；不要用 `auto`（成本高很多）。
6. 段长 `SEG`：GPU 快时可调到 5–10 s，减少每段启动 Chrome/Vite 的开销（约 5–10 s/段）。

调研结果写成一张表（配置 → ms/帧、PSNR、内存），选最快且满足第 0 节的组合，再开整片。

## 4. 渲染
    export CHROME_BIN=…; export PDOOM_GL="…你选定的后端…"
    SEG=5 JOBS=2 WORKERS=1 bash tools/render.sh     # 中断后重跑会续上
产物：`out/PDoom_谁在写我_v3_4K120_HDR10.mp4`（已混入原曲 pdoom.mp3，faststart）。

## 5. 验收
- `ffprobe` 看到 hevc / 3840×2160 / 120 fps / smpte2084 / bt2020，时长约 156.95 s；
- `tools/check_av.py` 在 40–60 s、110–130 s 两个窗口音画同步 lag 为 0（±1 帧），HDR 峰值约 1600 nits；
- 抽看成片 29.5 s（SHROOMS 发光字）、116.5 s（BREAKING）、140.2 s（白闪）三处画面正常、字幕清晰。

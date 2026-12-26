#!/usr/bin/env bash
# 由原曲 audio/pdoom.mp3 生成引擎用的 audio/song.m4a（前面补 0.543 s 静音）。
# 引擎和 data/*.json 的时间轴 t 比原曲晚 0.543 s；浏览器预览、render.ts 默认读 song.m4a。
# 成片导出请用 tools/render.sh：它从 t=0.543 开渲并混入原曲，成片 t=0 = 原曲 t=0。
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
[ -s "$ROOT/audio/pdoom.mp3" ] || { echo "请先把原曲放到 audio/pdoom.mp3"; exit 1; }
ffmpeg -y -loglevel error -i "$ROOT/audio/pdoom.mp3" -af "adelay=543:all=1" -c:a aac -b:a 320k "$ROOT/audio/song.m4a"
echo "audio/song.m4a 已生成"

#!/usr/bin/env bash
# 分段、可断点续渲的整片导出（Linux / macOS / WSL / Git Bash）。默认 = 4K120 HDR10 母版参数。
# 用法：  bash tools/render.sh            （在工程根目录运行；中断后重跑会跳过已完成的段）
# 常用环境变量（都有默认值）：
#   SCALE=2 FPS=120 HDR=1 SAMPLES=2 SHUTTER=0.5 SEG=1      分辨率倍数 / 帧率 / HDR / 运动模糊子帧 / 快门 / 每段秒数
#   CRF=14 PRESET=faster MAXRATE=200000 BUFSIZE=300000    x265 质量与 VBV（kbps）
#   WORKERS=1 MEMGB=0.3                                  每段并行的无头 Chrome 数 / 帧缓冲上限
#   JOBS=1                                               同时渲染几段（多核 / 多 GPU 时调大）
#   PDOOM_GL="..."                                       Chrome 的 GL 后端（见 AGENT_BRIEF.md），CHROME_BIN=浏览器路径
#   OUT=out/PDoom_谁在写我_v3_4K120_HDR10.mp4
# 时间轴：引擎/数据的 t 比原曲 audio/pdoom.mp3 晚 LEAD=0.543 s。这里从 t=LEAD（按帧取整）开始渲，
# 再混入 pdoom.mp3，所以成片 t=0 = 原曲 t=0，时长 157.49−0.543 ≈ 156.95 s。
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd); A=$ROOT/app; S=$ROOT/out/seg; L=$S/log.txt
SCALE=${SCALE:-2}; FPS=${FPS:-120}; HDR=${HDR:-1}; SAMPLES=${SAMPLES:-2}; SHUTTER=${SHUTTER:-0.5}; SEG=${SEG:-1}
CRF=${CRF:-14}; PRESET=${PRESET:-faster}; MAXRATE=${MAXRATE:-200000}; BUFSIZE=${BUFSIZE:-300000}
WORKERS=${WORKERS:-1}; MEMGB=${MEMGB:-0.3}; JOBS=${JOBS:-1}; DUR=${DUR:-157.49}; LEAD=${LEAD:-0.543}
SONG=${SONG:-$ROOT/audio/pdoom.mp3}; [ -s "$SONG" ] || { echo "缺少 $SONG（原曲不随仓库分发，请自行放入）"; exit 1; }
OUT=${OUT:-$ROOT/out/PDoom_谁在写我_v3_4K120_HDR10.mp4}
X265=${X265:-"vbv-init=0.5:rc-lookahead=12:frame-threads=1:bframes=4:ref=2:no-sao=1:psy-rd=2.0:psy-rdoq=1.0:deblock=-1,-1:level-idc=6.1:high-tier=1"}
PORT=${PORT:-5190}; mkdir -p "$S"; export NO_PROXY=localhost,127.0.0.1
cd "$A"; [ -d node_modules ] || bun install
curl -s -o /dev/null "http://localhost:$PORT" || { (PDOOM_NO_HMR=1 nohup bunx vite --port $PORT --strictPort > "$S/vite.log" 2>&1 &); sleep 6; }
HDRF=""; [ "$HDR" = 1 ] && HDRF="--hdr"
# segment boundaries
B=($(python3 -c "import math;d=$DUR;s=$SEG;f=$FPS;l=round($LEAD*f)/f;p=[l]+[k*s for k in range(1,math.ceil(d/s-1e-9)) if k*s>l]+[d];print(' '.join(repr(x) for x in p))"))
N=$((${#B[@]}-1))
one() {  # render segment i
  local i=$1 from=${B[$1]} to=${B[$(($1+1))]}
  local f=$(python3 -c "print('c%05d.mp4'%round($from*100))"); [ -s "$S/$f" ] && return 0
  # only load the scenes that touch this segment (pixel-identical, much less memory/boot time)
  local only=$(python3 -c "import json;print(','.join(e[0] for e in json.load(open('$ROOT/tools/tl.json')) if e[2]>$from-1.5 and e[1]<$to+1.5))")
  local t1=$(date +%s); echo "$(date +%FT%T) start $f $from-$to" >> "$L"
  bun scripts/render.ts video --from $from --to $to --fps $FPS --scale $SCALE $HDRF --noaudio --only "$only" \
    --samples $SAMPLES --shutter $SHUTTER --crf $CRF --preset $PRESET --maxrate $MAXRATE --bufsize $BUFSIZE --x265 "$X265" \
    --workers $WORKERS --mem-gb $MEMGB --spool-gb 0 --out "$S/$f.part.mp4" --url "http://localhost:$PORT" > "$S/$f.log" 2>&1 \
    || { echo "$(date +%FT%T) FAIL $f (see $f.log)" >> "$L"; return 1; }
  mv "$S/$f.part.mp4" "$S/$f"; rm -f "$S/$f.log"
  echo "$(date +%FT%T) done $f $(( $(date +%s) - t1 ))s" >> "$L"
}
export -f one; export S L ROOT FPS SCALE HDRF SAMPLES SHUTTER CRF PRESET MAXRATE BUFSIZE X265 WORKERS MEMGB PORT
export BSTR="${B[*]}"
seq 0 $((N-1)) | xargs -P "$JOBS" -I{} bash -c 'B=($BSTR); one {}'
cd "$S"; ls c*.mp4 | sort | sed "s/.*/file '&'/" > list.txt
[ $(wc -l < list.txt) -eq $N ] || { echo "segments missing, rerun" | tee -a "$L"; exit 1; }
ffmpeg -y -loglevel error -f concat -safe 0 -i list.txt -i "$SONG" -map 0:v -map 1:a -c:v copy -tag:v hvc1 \
  -c:a aac -b:a 320k -shortest -movflags +faststart "$OUT"
ffprobe -v error -show_entries format=duration,size,bit_rate:stream=codec_name,width,height,r_frame_rate,color_transfer -of compact "$OUT" | tee -a "$L"
echo ALLDONE | tee -a "$L"

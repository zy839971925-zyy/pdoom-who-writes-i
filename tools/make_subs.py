# Regenerate subtitles/*.srt|ass from data/zh.json. Run from pdoom-i/: python3 tools/make_subs.py
import json, os
os.makedirs('subtitles', exist_ok=True)
z = sorted(json.load(open('data/zh.json')), key=lambda e: e['start'])
# display windows: same rule as app/src/kit/extsub.ts EXT_WINDOWS (in on the first sung word; gaps < 0.75 s
# bridged to the next line; before a real gap linger 0.3 s after the last word, never closer than 0.1 s to the next)
BRIDGE, TAIL = 0.75, 0.3
for k, e in enumerate(z):
    n = z[k + 1] if k + 1 < len(z) else None
    e['a'] = e['start']
    e['b'] = n['start'] if n and n['start'] - e['end'] < BRIDGE else (min(e['end'] + TAIL, n['start'] - 0.1) if n else e['end'] + TAIL)
def ts(t):
    ms = round(t*1000); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"
def srt(f, key):
    open(f, 'w').write("\n".join(f"{i}\n{ts(e['a'])} --> {ts(e['b'])}\n{key(e)}\n" for i, e in enumerate(z, 1)))
srt('subtitles/zh.srt', lambda e: e['zh']); srt('subtitles/en.srt', lambda e: e['en']); srt('subtitles/zh-en.srt', lambda e: e['zh'] + "\n" + e['en'])
def at(t):
    cs = round(t*100); h, cs = divmod(cs, 360000); m, cs = divmod(cs, 6000); s, cs = divmod(cs, 100); return f"{h}:{m:02}:{s:02}.{cs:02}"
hdr = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: ZH,Noto Serif SC Light,40,&H00F2EEE9,&H00F2EEE9,&H780A0604,&H64000000,0,0,0,0,100,100,5.6,0,1,1.5,0,2,60,60,80,1
Style: EN,Cormorant Italic,24,&H00F2EEE9,&H00F2EEE9,&H780A0604,&H64000000,0,1,0,0,100,100,0.5,0,1,1.2,0,2,60,60,44,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
zh = [f"Dialogue: 0,{at(e['a'])},{at(e['b'])},ZH,,0,0,0,,{e['zh']}" for e in z]
en = [f"Dialogue: 0,{at(e['a'])},{at(e['b'])},EN,,0,0,0,,{e['en']}" for e in z]
open('subtitles/zh.ass', 'w').write(hdr + "\n".join(zh) + "\n")
open('subtitles/zh-en.ass', 'w').write(hdr + "\n".join(zh + en) + "\n")

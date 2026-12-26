#!/usr/bin/env python3
"""v3: subset Noto Serif SC (ExtraLight 200, Light 300) into public/fonts/PdoomSong-*.otf.
Glyphs: every CJK char in data/*.json and app/src/**/*.ts (scene literals, the zhsub candidate pool),
CJK punctuation, ASCII, superscripts. Source OTFs (not in the repo, 10 MB each):
https://github.com/notofonts/noto-cjk/raw/main/Serif/SubsetOTF/SC/NotoSerifSC-{ExtraLight,Light}.otf
Usage: python3 scripts/make_song.py <dir with the source otfs>"""
import re, sys, glob, subprocess
from pathlib import Path
app = Path(__file__).resolve().parent.parent
src = Path(sys.argv[1] if len(sys.argv) > 1 else './fonts-src')
text = ''
for f in glob.glob(str(app.parent / 'data' / '*.json')) + glob.glob(str(app / 'src' / '**' / '*.ts'), recursive=True):
    text += open(f, encoding='utf-8').read()
cjk = set(ch for ch in text if ord(ch) > 0x2000)
base = set(chr(c) for c in range(0x20, 0x7F)) | set('「」『』，。、？！：；“”‘’（）《》〈〉…—·¹²³⁰⁴⁵⁶⁷⁸⁹⁻×÷±≈≤≥→←↑↓▮')
chars = ''.join(sorted(cjk | base))
(app / 'scripts' / '.song_chars.txt').write_text(chars, encoding='utf-8')
for wt, name in [(200, 'ExtraLight'), (300, 'Light')]:
    subprocess.run(['pyftsubset', str(src / f'NotoSerifSC-{name}.otf'), f'--text-file={app / "scripts" / ".song_chars.txt"}',
                    f'--output-file={app / "public" / "fonts" / f"PdoomSong-{wt}.otf"}', '--layout-features=*', '--no-hinting'], check=True)
print(len(chars), 'chars')

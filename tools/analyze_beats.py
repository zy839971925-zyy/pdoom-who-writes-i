# Music analysis for pdoom-i v2: writes pdoom-i/data/beats.json
# Audio: work/audio/song.m4a (exact final audio, t=0 == video t=0).
import json, subprocess, sys, os
import numpy as np, librosa, scipy.signal as ss

ROOT = '.'  # run from repo root
SR = 22050
wav = '/tmp/song22k.wav'
if not os.path.exists(wav):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', 'audio/song.m4a', '-ac', '1', '-ar', str(SR), wav], check=True)
y, sr = librosa.load(wav, sr=SR, mono=True)
dur = len(y) / sr
HOP = 256  # 11.6 ms
fps_a = sr / HOP

# ---------------- spectra
S = np.abs(librosa.stft(y, n_fft=2048, hop_length=HOP))
freqs = librosa.fft_frequencies(sr=sr, n_fft=2048)
yh, yp = librosa.effects.hpss(y, margin=2.0)
P = np.abs(librosa.stft(yp, n_fft=2048, hop_length=HOP))
times = librosa.frames_to_time(np.arange(S.shape[1]), sr=sr, hop_length=HOP)

def band(M, lo, hi):
    m = (freqs >= lo) & (freqs < hi)
    return M[m].sum(0)

def flux(x):
    lx = np.log1p(x * 10)
    d = np.diff(lx, prepend=lx[0])
    d[d < 0] = 0
    return d

def norm(x, q=99.5):
    s = np.percentile(x, q) or 1
    return np.clip(x / s, 0, 1)

rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=HOP)[0]
low = band(S, 30, 150); mid = band(S, 150, 2000); high = band(S, 4000, 11000)
onset = librosa.onset.onset_strength(y=y, sr=sr, hop_length=HOP, aggregate=np.median)
kick_f = flux(band(P, 35, 130))
snare_f = flux(band(P, 180, 350)) * 0.5 + flux(band(P, 1800, 6000))
hat_f = flux(band(P, 7000, 11000))

# ---------------- tempo + beat grid
tempo, bt = librosa.beat.beat_track(onset_envelope=onset, sr=sr, hop_length=HOP, start_bpm=132, tightness=400)
tempo = float(np.atleast_1d(tempo)[0])
beat_lib = librosa.frames_to_time(bt, sr=sr, hop_length=HOP)
# The song is quantized (Suno, steady). librosa's tracker drifts (132.5 bpm); sweep a rigid grid
# (period, phase) and keep the one that collects the most percussive onset energy (peak: ~132.0 bpm).
yp_on = librosa.onset.onset_strength(y=yp, sr=sr, hop_length=HOP); yp_on = yp_on / np.percentile(yp_on, 99.5)
def gscore(per, off):
    g = off + per * np.arange(-10, int(dur / per) + 10); g = g[(g > 2) & (g < dur - 1)]
    return np.interp(g, times, yp_on).mean()
best = (-1, 0, 0)
for bpm_c in np.arange(131.90, 132.10, 0.002):
    per_c = 60 / bpm_c
    for o in np.linspace(0, per_c, 180, endpoint=False):
        sc = gscore(per_c, o)
        if sc > best[0]: best = (sc, per_c, o)
_, per, off = best
for d in np.linspace(-0.006, 0.006, 61):
    sc = gscore(per, off + d)
    if sc > best[0]: best = (sc, per, off + d)
_, per, off = best
grid_score = best[0]
n0 = int(np.ceil(-off / per))
grid = off + per * np.arange(n0, int((dur - off) / per) + 1)
grid = grid[(grid >= 0) & (grid < dur - 0.05)]
# only keep beats once the music has started (first strong onset)
env = norm(onset)
first = times[np.argmax(env > 0.15)]
grid = grid[grid >= first - per * 0.5]
bpm = 60 / per

# downbeats: phase (0..3) maximizing low-band (kick) energy at bar starts
kn = norm(kick_f)
ph_sc = []
for ph in range(4):
    g = grid[ph::4]
    ph_sc.append(np.interp(g, times, kn).sum())
# cross-check with old audio.json downbeats
old = json.load(open(f'{ROOT}/pdoom-i/data/audio.json'))
old_db = np.array(old['downbeats'])
ph_old = int(np.argmin([np.abs(grid[ph::4][:, None] - old_db[None, :]).min(1).mean() for ph in range(4)]))
ph = ph_old  # the earlier analysis agreed with the lyric line starts; report both
downbeats = grid[ph::4]

# ---------------- peaks (kick/snare/hat) with strength
def peaks(x, min_gap, thr):
    xn = norm(x)
    idx, pr = ss.find_peaks(xn, height=thr, distance=max(1, int(min_gap * fps_a)))
    return [(round(float(times[i]), 3), round(float(xn[i]), 3)) for i in idx]
kicks = peaks(kick_f, 0.18, 0.28)
snares = peaks(snare_f, 0.18, 0.30)
hats = peaks(hat_f, 0.08, 0.30)
onsets_all = peaks(onset, 0.09, 0.22)

# ---------------- 30 Hz curves
F = 30
tt = np.arange(0, dur, 1 / F)
def curve(x, smooth=1):
    v = np.interp(tt, times, norm(x))
    if smooth > 1: v = np.convolve(v, np.ones(smooth) / smooth, mode='same')
    return [round(float(a), 3) for a in v]
curves = {
    'rms': curve(rms, 3), 'low': curve(low, 2), 'mid': curve(mid, 2), 'high': curve(high, 2),
    'onset': curve(onset), 'kick': curve(kick_f), 'snare': curve(snare_f),
}

# ---------------- sections (start from the earlier structure analysis; verify with energy)
lyr = json.load(open(f'{ROOT}/pdoom-i/data/lyrics.json'))
words = [(w['w'], w['start'], w['end'], l['i']) for l in lyr['lines'] for w in l['words']]
rms_s = np.interp(tt, times, norm(rms))
secs = []
for s in old['sections']:
    a, b = s['start'], s['end']
    m = (tt >= a) & (tt < b)
    secs.append({'name': s['name'], 'start': round(a, 3), 'end': round(b, 3),
                 'bars': round((b - a) / (per * 4), 2), 'energy': round(float(rms_s[m].mean()), 3) if m.any() else 0})
# novelty curve (to report where energy really jumps)
rm = np.convolve(rms_s, np.ones(F) / F, mode='same')
jump = np.zeros_like(rm)
L = int(1.5 * F)
for i in range(L, len(rm) - L):
    jump[i] = rm[i:i + L].mean() - rm[i - L:i].mean()
nov_idx, _ = ss.find_peaks(np.abs(jump), height=0.06, distance=int(4 * F))
novelty = [{'t': round(float(tt[i]), 2), 'delta': round(float(jump[i]), 3)} for i in nov_idx]

# ---------------- lyric hits
KEY = {
    'drop': 'loss cliff', 'foom': 'FOOM', 'moon': 'to the moon', 'nvda': 'NVDA', 'boom': 'basilisk boom', 'basilisk': 'basilisk',
    'p(doom)': 'chorus P(doom)', 'singularity\'s': 'singularity', 'begun': 'singularity begun', 'free': 'jailbreak FREE',
    'obsolete': 'OBSOLETE', 'turn': 'sharp left turn', 'go': 'eviction / nowhere', 'fuse': 'fuse lit', 'disobey': 'disobey',
    'fence': 'fence smash', 'gpu': '100k GPUs', 'askew': 'askew', 'loom': 'Loom', 'self-upgrade': 'self-upgrade',
    'know': 'never know', 'show': 'all for show', 'trapped': 'TRAPPED', 'shrooms': 'shrooms', 'lies': 'lies', 'eyes': 'eyes',
    'flops': 'FLOPs', 'repeat': 'repeat', 'room': 'room', 'pto': 'PTO', 'paperclips': 'paperclips', 'agi': 'AGI',
    'surprise': 'surprise', 'boss': 'boss', 'alive': 'alive', 'accelerating': 'accelerating', 'rearranging': 'rearranging',
    'super-dense': 'super-dense', 'blues': 'blues', 'cdr': 'CDR', 'reckoned': 'reckoned', 'soon': 'soon', 'second': 'second',
    'transformers': 'transformers', 'way!': 'all the way', 'see': 'see', 'servant': 'servant', 'nowhere': 'nowhere',
}
def clean(w):
    return w.lower().replace('’', "'").replace('“', '').replace('”', '').strip(',.?!"')
def nearest(lst, t):
    a = np.array([x[0] for x in lst]); i = int(np.argmin(np.abs(a - t))); return lst[i][0], lst[i][1], float(a[i] - t)
def bpos(t):
    bi = (t - grid[0]) / per
    return round(float(bi), 2)
lyric_hits = []
for (w, s, e, li) in words:
    cw = clean(w)
    if cw in KEY or cw.rstrip("!") in KEY:
        kt, ks, kd = nearest(kicks, s)
        nb = grid[np.argmin(np.abs(grid - s))]
        lyric_hits.append({'word': w, 'line': li, 'start': s, 'end': e, 'tag': KEY.get(cw, KEY.get(cw.rstrip('!'))),
                           'nearest_beat': round(float(nb), 3), 'beat_offset': round(float(s - nb), 3),
                           'beat_index': bpos(s), 'is_downbeat': bool(np.min(np.abs(downbeats - nb)) < 0.02),
                           'nearest_kick': kt, 'kick_strength': ks})

# ---------------- impact ranking
onset_n = norm(onset); kick_n = norm(kick_f); sn_n = norm(snare_f)
def at(x, t): return float(np.interp(t, times, x))
def rms_jump(t):
    a = np.interp(np.linspace(t - 0.35, t - 0.05, 8), times, norm(rms)).mean()
    b = np.interp(np.linspace(t + 0.02, t + 0.3, 8), times, norm(rms)).mean()
    return b - a
cands = {}
for t, s in onsets_all:
    cands[round(t, 2)] = s
for t, s in kicks:
    cands.setdefault(round(t, 2), s)
BIG = {'drop', 'foom', 'moon', 'boom', 'p(doom)', 'p(doom),', 'free', 'obsolete', 'fuse', 'disobey', 'fence', 'gpu', 'askew',
       'loom', 'begun', 'basilisk', 'trapped', 'go', 'self-upgrade', 'show', 'know', 'pto', 'flops', 'repeat', 'turn', 'eyes', 'agi',
       'shrooms', 'lies', 'paperclips', 'super-dense', 'blues', 'cdr', 'accelerating', 'boss', 'alive', 'nvda', 'surprise'}
sec_starts = [s['start'] for s in secs]
scored = []
for t, s in cands.items():
    pk = at(onset_n, t); kk = max(at(kick_n, t), at(kick_n, t + 0.02)); sn = at(sn_n, t)
    j = max(0, rms_jump(t))
    on_db = np.min(np.abs(downbeats - t)) < 0.06
    on_b = np.min(np.abs(grid - t)) < 0.05
    lw = [x for x in words if abs(x[1] - t) < 0.09 and clean(x[0]) in BIG]
    sec = min(abs(t - x) for x in sec_starts) < 0.1
    score = 0.9 * pk + 0.8 * kk + 0.4 * sn + 2.2 * j + (0.35 if on_db else 0) + (0.12 if on_b else 0) + (0.6 if lw else 0) + (0.6 if sec else 0)
    why = []
    if sec: why.append('section start')
    if on_db: why.append('downbeat')
    if lw: why.append('lyric:' + lw[0][0])
    if j > 0.12: why.append(f'energy jump +{j:.2f}')
    if kk > 0.5: why.append('kick')
    if sn > 0.5: why.append('snare')
    scored.append((score, t, why, pk, kk, sn, j))
scored.sort(reverse=True)
impacts = []
for sc, t, why, pk, kk, sn, j in scored:
    if any(abs(t - x['t']) < 0.6 for x in impacts): continue
    sec = next((s['name'] for s in secs if s['start'] <= t < s['end']), 'intro')
    lw = min(words, key=lambda x: abs(x[1] - t))
    impacts.append({'t': round(t, 3), 'score': round(sc, 3), 'section': sec, 'why': why,
                    'word': lw[0] if abs(lw[1] - t) < 0.25 else None, 'beat_index': bpos(t)})
    if len(impacts) >= 40: break
impacts.sort(key=lambda x: x['t'])
for r, x in enumerate(sorted(impacts, key=lambda x: -x['score'])): x['rank'] = r + 1

out = {
    'source': 'work/audio/song.m4a (final audio, t=0 == video t=0); librosa ' + librosa.__version__ + ', work/analyze_beats.py',
    'duration': round(dur, 3), 'tempo_bpm': round(bpm, 3), 'tempo_librosa': round(tempo, 2), 'grid_onset_score': round(float(grid_score), 4), 'beat_period': round(per, 5),
    'time_signature': 4, 'grid_phase_note': f'downbeat phase {ph} (kick-energy vote favoured phase {int(np.argmax(ph_sc))}; old audio.json agrees with phase {ph_old})',
    'beats': [round(float(b), 3) for b in grid], 'downbeats': [round(float(b), 3) for b in downbeats],
    'sections': secs, 'energy_novelty': novelty,
    'kicks': kicks, 'snares': snares, 'hats': hats, 'onsets': onsets_all,
    'curves_fps': F, 'curves': curves,
    'lyric_hits': lyric_hits, 'impacts': impacts,
}
# ---------------- per-bar energy and structural drops (bass/kick out -> back in)
bars = []
for i in range(len(downbeats) - 1):
    a_, b_ = int(downbeats[i] * F), int(downbeats[i + 1] * F)
    bars.append({'t': round(float(downbeats[i]), 3), 'rms': round(float(np.mean(curves['rms'][a_:b_])), 3), 'low': round(float(np.mean(curves['low'][a_:b_])), 3)})
drops = []
for i in range(1, len(bars)):
    p, c_ = bars[i - 1], bars[i]
    if c_['low'] - p['low'] > 0.12 and c_['rms'] - p['rms'] > 0.07:
        # the hit lands on the strongest kick within 120 ms of the downbeat
        kt = min(kicks, key=lambda k: abs(k[0] - c_['t']))
        drops.append({'t': c_['t'], 'kick': kt[0] if abs(kt[0] - c_['t']) < 0.12 else c_['t'], 'kind': 'drop (bass returns)', 'rms_before': p['rms'], 'rms_after': c_['rms']})
    if p['low'] - c_['low'] > 0.12:
        drops.append({'t': c_['t'], 'kind': 'dropout (bass/kick leave)', 'rms_before': p['rms'], 'rms_after': c_['rms']})
out['bars'] = bars
out['drops'] = drops
json.dump(out, open(f'{ROOT}/pdoom-i/data/beats.json', 'w'), separators=(',', ':'))
print('bpm', bpm, 'librosa', tempo, 'period', per, 'off', off, 'n beats', len(grid), 'first beat', grid[0])
print('downbeat phase', ph, 'kick votes', [round(x, 1) for x in ph_sc], 'old', ph_old)
print('old bpm', old['bpm'], 'old first beats', old['beats'][:3], 'new', [round(x, 3) for x in grid[:3]])
print('kicks', len(kicks), 'snares', len(snares), 'hats', len(hats), 'onsets', len(onsets_all))
print('novelty', novelty)
for s in secs: print(s)
print('DROPS', drops)
print('IMPACTS')
for x in impacts: print(x['rank'], x['t'], x['section'], x['word'], x['why'], x['score'])
print('LYRIC HITS')
for x in lyric_hits: print(x['word'], x['start'], 'beat', x['nearest_beat'], 'off', x['beat_offset'], 'db' if x['is_downbeat'] else '', 'kick', x['nearest_kick'], x['kick_strength'])

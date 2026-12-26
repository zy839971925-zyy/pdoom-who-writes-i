#!/usr/bin/env python3
"""成片自检：时长 / HDR 元数据 / 亮度峰值 / 音画同步。  python3 tools/check_av.py out/xxx.mp4 [--from 40 --len 20]
音画同步：把画面逐帧变化量与音频起音包络做互相关，峰值应落在 0 帧附近（|lag| <= 1 帧为合格）。需要 numpy。"""
import sys, subprocess, json, numpy as np
f = sys.argv[1]; a = sys.argv[2:]
t0 = float(a[a.index('--from')+1]) if '--from' in a else 40.0
ln = float(a[a.index('--len')+1]) if '--len' in a else 20.0
info = json.loads(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration,bit_rate:stream=codec_type,width,height,r_frame_rate,color_transfer,color_primaries',
                                  '-of','json',f],capture_output=True,text=True).stdout)
print(json.dumps(info, ensure_ascii=False))
v = next(s for s in info['streams'] if s['codec_type']=='video'); fps = eval(v['r_frame_rate'])
W,H = 160,90
raw = subprocess.run(['ffmpeg','-v','error','-ss',str(t0),'-t',str(ln),'-i',f,'-vf',f'scale={W}:{H}:flags=area,format=gray','-f','rawvideo','-'],capture_output=True).stdout
fr = np.frombuffer(raw,np.uint8).reshape(-1,H,W).astype(float)
flux = np.concatenate([[0], np.abs(np.diff(fr,axis=0)).mean((1,2))])
sr = int(round(fps*100)); hop = 100
x = np.frombuffer(subprocess.run(['ffmpeg','-v','error','-ss',str(t0),'-t',str(ln),'-i',f,'-vn','-ac','1','-ar',str(sr),'-f','f32le','-'],capture_output=True).stdout,np.float32).astype(float)
n = len(x)//hop; sq = np.concatenate([[0],np.cumsum(x**2)]); i = np.arange(n)*hop
e = np.log(np.sqrt((sq[np.minimum(len(x),i+3*hop)]-sq[i])/(3*hop))+1e-4); on = np.maximum(np.diff(e,prepend=e[0]),0)
m = min(len(flux),len(on)); A=(flux[:m]-flux[:m].mean())/flux[:m].std(); Bv=(on[:m]-on[:m].mean())/on[:m].std()
r = {L: float(np.mean(A[max(0,L):m+min(0,L)]*Bv[max(0,-L):m-max(0,L)])) for L in range(-int(fps),int(fps)+1)}
best = max(r,key=r.get)
print(f'AV sync: best lag {best:+d} frames ({best/fps*1000:+.0f} ms, + = picture later than sound); corr {r[best]:.3f} vs lag0 {r[0]:.3f}')
if v.get('color_transfer') == 'smpte2084':
    raw = subprocess.run(['ffmpeg','-v','error','-ss',str(t0+ln/2),'-i',f,'-frames:v','1','-vf','scale=960:540,scale=in_range=tv:in_color_matrix=bt2020:out_range=pc,format=gbrp16le','-f','rawvideo','-'],capture_output=True).stdout
    q = np.frombuffer(raw,np.uint16).reshape(3,540,960).astype(float)/65535
    m1,m2,c1,c2,c3 = 0.1593017578125,78.84375,0.8359375,18.8515625,18.6875
    p = q**(1/m2); Lm = 10000*(np.maximum(p-c1,0)/(c2-c3*p))**(1/m1); mx = Lm.max(0)
    print(f'HDR frame @{t0+ln/2:.2f}s: p99 {np.percentile(mx,99):.0f} nits, max {mx.max():.0f} nits, >1000 nits {(mx>1000).mean()*100:.2f}%')

#!/usr/bin/python3
"""曲の「録音の楽器」版：src/audio/songs.js の曲を、GarageBand の音のライブラリの楽器（箏・和太鼓・締太鼓・当たり鉦など）で鳴らし、public/music/<曲>.m4a にする。

    /usr/bin/python3 pipeline/music_gb.py [title walk calm]      # 引数なしなら 3 曲ぜんぶ。WAV は shots/music/ に残す（聞きくらべ用）

- 音符は songs.js のまま（曲を直したら、これを動かし直すだけ）。ここで決めるのは、どの録音で・どのくらいの強さで・どこから鳴らすか。
- 楽器の音のファイルは、GarageBand が入れた場所から読むだけで、写さない（ライセンス：自分の曲に使ってよいが、音のファイルそのものは配れない）。鳴らす道具 exs.py は、解説動画のスキルのもの。
- くり返しの継ぎ目：終わりからはみ出す響きを、頭に足して、輪にする。ファイルには、前に PRE 秒、後ろに POST 秒、輪の続きを付けておく
  （圧縮すると、頭に短い無音が入ることがある。輪の途中で折り返せば、それがあっても継ぎ目が出ない。鳴らす側は src/audio/recorded.js）。
"""
import json
import os
import subprocess
import sys

import numpy as np
from scipy import signal

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.environ.get("EXS_DIR") or os.path.expanduser("~/.claude/skills/kaisetsu-douga/assets/template/audio"))
import exs  # noqa: E402

SR, PRE, POST, TAIL = exs.SR, 0.25, 0.60, 7.0
JP, PC = "Japanese Traditional/", "03 Drums & Percussion/05 Percussion/Single Instruments/"
# 高さは測って合わせてある（鍵盤ハーモニカと鉄琴は、書いてある鍵より 1 オクターブ高く鳴る）
S = {
    "koto": dict(rel=JP + "Koto.exs", groups=lambda n: n.startswith("Main Notes Picked"), vel_db=12.0, release=0.9),      # 爪で弾く
    "koto_run": dict(rel=JP + "Koto.exs", groups=lambda n: n.startswith("Gliss Notes Picked"), vel_db=12.0, release=0.7),  # 駆け上がり
    "koto_low": dict(rel=JP + "Koto.exs", groups=lambda n: n.startswith("Main Notes Plucked"), vel_db=12.0, release=0.9),  # 指で弾く（やわらかい）
    "nail": dict(rel=JP + "Koto.exs", groups=lambda n: n.startswith("Main Picks"), vel_db=12.0, release=0.05),             # 爪の当たる音
    "flute": dict(rel="09 Orchestral/01 Woodwinds/Flute Solo Legato.exs", groups=lambda n: n.startswith("FL1"), vel_db=10.0, release=0.16, attack=0.045),
    "reed": dict(rel="04 Keyboards/Toy Melodica.exs", transpose=-12, vel_db=8.0, release=0.05),                             # 笙のかわり（同じ、リードの楽器）
    "taiko": dict(rel=JP + "Taiko Drums.exs", vel_db=16.0, release=0.4),
    "suzu": dict(rel=PC + "Sleigh Bells.exs", vel_db=16.0, release=0.4),
    "glock": dict(rel="09 Orchestral/04 Tuned Percussion/Glockenspiel.exs", transpose=-12, vel_db=16.0, release=3.0),
}
# パートの大きさの直し（dB）：いまの曲（合成音）と、パートどうしのつり合いが同じになるように、測って決めた
BAL = {"title": dict(koto=-0.8, low=4.1, fue=-1.9, sho=-1.0, perc=3.4), "walk": dict(koto=-2.7, low=2.2, fue=-4.1, perc=-2.5), "calm": dict(sho=-0.7, fue=1.8, low=8.5, perc=-3.0)}
_made = {}
def inst(k):
    if k not in _made:
        o = dict(S[k]); _made[k] = exs.Sampler(o.pop("rel"), **o)
    return _made[k]


def score():
    """songs.js を、パートごとの音符の表にする（鳴らすときと同じ読み方を使う）"""
    js = """import { compile } from './src/audio/sequencer.js'; import { SONGS } from './src/audio/songs.js';
    const out = {}; for (const s of Object.values(SONGS)) { const bars = Math.max(...Object.values(s.tracks).map((t) => t.bars.length)); out[s.id] = { bpm: s.bpm, bars, tracks: Object.fromEntries(Object.entries(s.tracks).map(([n, t]) => [n, { inst: t.inst, vol: t.vol ?? 1, pan: t.pan ?? 0, notes: compile({ ...s, bars, tracks: { [n]: { ...t, vol: 1 } } }).bars.flatMap((b, i) => b.map((e) => [i * 16 + e.step, e.m ?? null, e.len, e.vel, e.inst])) }])) }; }
    console.log(JSON.stringify(out));"""
    return json.loads(subprocess.run(["node", "--input-type=module", "-e", js], cwd=ROOT, capture_output=True, text=True, check=True).stdout)


def room(seed=5, sec=2.8):
    """境内の響き：短い反射と、高い音ほど早く消える残響（左右で少し違う）"""
    n, r = int(sec * SR), np.random.default_rng(seed); t = np.arange(n) / SR; out = np.zeros((2, n))
    for c in range(2):
        for lo, hi, rt in ((120, 500, 2.3), (500, 2000, 1.9), (2000, 5000, 1.2), (5000, 11000, 0.65)):
            b = signal.butter(2, [lo, hi], "band", fs=SR, output="sos"); out[c] += signal.sosfilt(b, r.standard_normal(n)) * 10 ** (-3 * t / rt)
        out[c] *= np.clip((t - 0.018) / 0.03, 0, 1)
        for d, g in ((0.011, 0.5), (0.019, -0.36), (0.031, 0.28), (0.043, -0.2)): out[c][int((d + 0.0017 * c) * SR)] += g * 6
    return out / np.sqrt((out ** 2).sum(1, keepdims=True))


def build(song, name):
    step = 60 / song["bpm"] / 4; loop = int(round(song["bars"] * 16 * step * SR)); n = loop + int(TAIL * SR); R = np.random.default_rng(len(name) * 7 + 3)
    dry, wet = np.zeros((2, n)), np.zeros((2, n))
    def add(y, t, gain=1.0, pan=0.0, rev=0.3, swell=None):
        y = np.asarray(y, np.float64) * gain; i = int(round(t * SR))
        if swell is not None: y = y * swell[:y.shape[1]]
        if i < 0: y = y[:, -i:]; i = 0
        y = y[:, :n - i]; y = y * np.array([[np.cos((pan + 1) * np.pi / 4)], [np.sin((pan + 1) * np.pi / 4)]]) * 1.414
        dry[:, i:i + y.shape[1]] += y * (1 - 0.45 * rev); wet[:, i:i + y.shape[1]] += y * rev
    for tn, tr in song["tracks"].items():
        N, V, pan = tr["notes"], tr["vol"] * 10 ** (BAL.get(name, {}).get(tn, 0) / 20), tr["pan"]
        if tr["inst"] == "koto":
            low = tn == "low"; again = {}
            for k in range(len(N) - 1, -1, -1):                                      # 同じ弦を次に弾くまで、鳴らしておく
                s, m, ln, v, _ = N[k]; ring = min(3.4, (again.get(m, s + 999) - s) * step); again[m] = s; run = v < 0.6 and not low
                hum = float(np.clip(R.normal(0, 0.005), -0.012, 0.012)) + (0.004 if low else 0); vel = np.clip((0.42 if low else 0.40 if run else 0.34 + 0.46 * v) + R.normal(0, 0.03), 0.1, 1)
                who = "koto_low" if low else "koto_run" if run else "koto"; cents = {83: 10, 82: 6, 84: 8}.get(m, 0)
                add(inst(who).note(m, vel, ring, cents=cents), s * step + hum, V * (1.15 if low else 1.0), pan + 0.10 * np.sin(m * 0.9), 0.34 if low else 0.30)
                if not low and not run: add(inst("nail").note(m, vel * 0.8, 0.12), s * step + hum, V * 0.30, pan, 0.15)
        elif tr["inst"] == "fue":
            for k, (s, m, ln, v, _) in enumerate(N):
                on = k > 0 and N[k - 1][0] + N[k - 1][2] >= s; to = k + 1 < len(N) and N[k + 1][0] <= s + ln; t = s * step - (0.035 if on else 0.02); d = ln * step + (0.05 if to else -0.04)
                y = inst("flute").note(m, 0.50 + 0.30 * v, d, cents={81: -8}.get(m, 0), release=0.10 if to else 0.28, off=0.06 if on else 0.0).astype(np.float64)
                L = y.shape[1]; e = np.abs(signal.hilbert(y.mean(0))) if L < 2 ** 18 else np.abs(y.mean(0)); e = signal.sosfiltfilt(signal.butter(1, 9, fs=SR, output="sos"), e)   # 息の音：篠笛らしく
                air = signal.sosfilt(signal.butter(2, [2300, 7000], "band", fs=SR, output="sos"), R.standard_normal((2, L)), axis=1); y += air * np.clip(e, 0, None) * 0.11
                add(y, t, V * 0.50, pan, 0.46)
        elif tr["inst"] == "sho":
            for s, m, ln, v, _ in N:                                                # ふくらんで、ゆっくり引く。隣の和音と重なる
                d = ln * step + 0.9; L = int((d + 0.05) * SR); t = np.arange(L) / SR; sw = np.sin(np.clip(t / 1.5, 0, 1) * np.pi / 2) ** 2 * np.sin(np.clip((d - t) / 1.3, 0, 1) * np.pi / 2) ** 2 * (0.86 + 0.14 * np.sin(2 * np.pi * t / d - 1.2))
                for o, g in ((0, 1.0), (12, 0.22)):
                    y = inst("reed").note(m + o, 0.5, d, cents=R.normal(0, 2.5)); add(signal.sosfilt(signal.butter(2, 4200, fs=SR, output="sos"), y, axis=1), s * step - 0.35, V * 0.30 * g, np.clip((m - 74) / 14, -0.6, 0.6), 0.55, sw)
        else:
            for s, _, ln, v, w in N:
                t = s * step + float(np.clip(R.normal(0, 0.004), -0.01, 0.01)); q = lambda key, vel, g, p=0.0, rv=0.35, dur=2.5: add(inst("taiko").note(key, vel, dur), t, V * g, p, rv)
                if w == "taiko": q(36 if name != "walk" else 45, 0.30 + 0.5 * v, 0.95 if name != "walk" else 0.80, 0.0, 0.42)
                elif w == "shime": q(21 if s % 4 == 0 or v > 0.6 else 26, 0.30 + 0.55 * v, 0.30, 0.28, 0.26)
                elif w == "kane": q(49 if s % 8 else 51, 0.35 + 0.4 * v, 1.0, -0.34, 0.34)
                elif w == "kagura":
                    for j, (dt, g) in enumerate(((0, 1.0), (0.085, 0.72), (0.16, 0.55), (0.245, 0.36))): add(inst("suzu").note(60 + (j % 2), 0.35 + 0.3 * v, 1.2), t + dt + R.normal(0, 0.006), V * 0.34 * g, -0.18 + 0.12 * j, 0.5)
                elif w == "rin": add(inst("glock").note(93, 0.30 + 0.3 * v, 5.0, cents=-16), t, V * 0.55, 0.0, 0.7); add(inst("glock").note(81, 0.25, 5.0, cents=-16), t, V * 0.28, 0.0, 0.7)
    ir = room(); x = dry + np.stack([signal.fftconvolve(wet[c], ir[c])[:n] for c in range(2)]) * 0.9
    x = signal.sosfilt(signal.butter(2, 32, "high", fs=SR, output="sos"), x, axis=1)
    y = x[:, :loop].copy(); k = n - loop; y[:, :k] += x[:, loop:loop + k]                       # 輪にする
    return y


def loud(x):
    """聞こえの大きさ（LUFS。ITU-R BS.1770 の重みと、静かな所を除く門）"""
    a = signal.sosfilt(np.array([[1.53512485958697, -2.69169618940638, 1.19839281085285, 1.0, -1.69065929318241, 0.73248077421585]]), x, axis=1); a = signal.sosfilt(np.array([[1.0, -2.0, 1.0, 1.0, -1.99004745483398, 0.99007225036621]]), a, axis=1)
    w, h = int(0.4 * SR), int(0.1 * SR); p = np.array([(a[:, i:i + w] ** 2).mean(1).sum() for i in range(0, x.shape[1] - w, h)]) + 1e-12; L = -0.691 + 10 * np.log10(p); g = p[L > -70]; g = g[-0.691 + 10 * np.log10(g) > -0.691 + 10 * np.log10(g.mean()) - 10]
    return -0.691 + 10 * np.log10(g.mean())


def midi(path, song):
    """GarageBand で開ける MIDI（パートごとに 1 トラック。楽器は、開いてから選ぶ）"""
    def var(n):
        b = [n & 127]
        while n > 127: n >>= 7; b.insert(0, (n & 127) | 128)
        return bytes(b)
    def track(ev): return b"MTrk" + (len(ev) + 4).to_bytes(4, "big") + ev + b"\0\xff\x2f\0"
    keys = dict(taiko=45, shime=21, kane=49, kagura=82, rin=93); name = dict(koto="Koto", low="Koto low", fue="Flute (fue)", sho="Sho", perc="Taiko Drums"); q = 120   # 16 分音符 ＝ 120
    out = [track(b"\0\xff\x51\3" + int(6e7 / song["bpm"]).to_bytes(3, "big") + b"\0\xff\x58\4\4\2\x18\x08")]
    for c, (tn, tr) in enumerate(song["tracks"].items()):
        ev = [(0, 0, b"\xff\3" + var(len(name[tn])) + name[tn].encode())]
        for st, m, ln, v, w in tr["notes"]: k = m if m is not None else keys[w]; ev += [(st * q, 2, bytes([0x90 | c, k, int(30 + 90 * v)])), ((st + ln) * q - 4, 1, bytes([0x80 | c, k, 0]))]
        ev.sort(key=lambda e: e[:2]); t, b = 0, b""
        for at, _, e in ev: b += var(at - t) + e; t = at
        out.append(track(b))
    open(path, "wb").write(b"MThd" + (6).to_bytes(4, "big") + (1).to_bytes(2, "big") + len(out).to_bytes(2, "big") + (q * 4).to_bytes(2, "big") + b"".join(out))


def wav(path, x):
    import wave
    with wave.open(path, "wb") as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(x.T, -1, 1) * 32767).astype("<i2").tobytes())


if __name__ == "__main__":
    songs = score(); os.makedirs(ROOT + "/shots/music", exist_ok=True); os.makedirs(ROOT + "/public/music", exist_ok=True); levels = json.loads(os.environ.get("LEVELS", "{}"))
    for name in sys.argv[1:] or songs:
        y = build(songs[name], name); goal = levels.get(name, {"title": -17.2, "walk": -20.3, "calm": -17.0}[name]); y *= 10 ** ((goal - loud(y)) / 20); pk = np.abs(y).max()
        if pk > 0.89: over = np.abs(y); y = np.where(over > 0.6, np.sign(y) * (0.6 + 0.29 * np.tanh((over - 0.6) / 0.29)), y)                     # 山だけを、やわらかく抑える
        a, b = int(PRE * SR), int(POST * SR); wav(f"{ROOT}/shots/music/{name}_録音.wav", y); tmp = f"{ROOT}/shots/music/_{name}.wav"; wav(tmp, np.concatenate([y[:, -a:], y, y[:, :b]], 1))
        subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", "-b", "144000", "-q", "127", "-s", "3", tmp, f"{ROOT}/public/music/{name}.m4a"], check=True)
        midi(f"{ROOT}/shots/music/{name}.mid", songs[name]); subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", "-b", "192000", f"{ROOT}/shots/music/{name}_録音.wav", f"{ROOT}/shots/music/{name}_録音.m4a"], check=True)
        print(f"{name}: {y.shape[1] / SR:.3f} 秒  大きさ {loud(y):.1f} LUFS  山 {20 * np.log10(np.abs(y).max()):.1f} dB（抑える前 {20 * np.log10(pk):.1f}）  {os.path.getsize(f'{ROOT}/public/music/{name}.m4a') / 1024:.0f} KB")

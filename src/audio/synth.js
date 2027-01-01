// 音源と効果音。音声ファイルは使わず、Web Audio で合成する：箏（弦の計算）・笛・笙・太鼓・鈴と、境内の音。
// どの関数も (ctx, out, t, p) の形：out はミキサーの系統（{ dry, wet }）、t は鳴らす時刻（ctx.currentTime 基準）。
// p は { f（Hz）or m（MIDI）, dur, vel（0〜1）, pan（-1〜1）, rev（リバーブへの送り 0〜1） } など。
// 値はすべて fin() で確かめてから使う（NaN が AudioParam に入ると、その音はもう鳴らない）。

const fin = (x, d) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const FLOOR = 0.0001; // 指数ランプは 0 に向かえないので、ここまで下げる
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);

const noiseCache = new WeakMap();
function noiseBuffer(ctx) {
  let b = noiseCache.get(ctx);
  if (!b) {
    const n = ctx.sampleRate * 1.5;
    b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    let s = 22222;
    for (let i = 0; i < n; i++) d[i] = ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
    noiseCache.set(ctx, b);
  }
  return b;
}

/** node → 音量 → 定位 → out.dry（と、rev があれば out.wet）につなぐ。音量の GainNode を返す。 */
function route(ctx, node, out, p = {}) {
  const g = ctx.createGain();
  g.gain.value = 0;
  let last = node.connect(g);
  if (p.pan) {
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, fin(p.pan, 0)));
    last = last.connect(pan);
  }
  last.connect(out.dry);
  const rev = fin(p.rev, 0);
  if (rev > 0) { const s = ctx.createGain(); s.gain.value = rev; last.connect(s).connect(out.wet); }
  return g;
}
/** 立ち上がり a、減衰 d で peak から消える（打楽器・効果音の形）。 */
function perc(param, t, peak, a, d) {
  param.setValueAtTime(FLOOR, t);
  param.linearRampToValueAtTime(Math.max(FLOOR, peak), t + a);
  param.exponentialRampToValueAtTime(FLOOR, t + a + d);
}
/** 立ち上がり a、保持、離して r で消える（持続音の形）。 */
function adsr(param, t, peak, a, hold, r) {
  param.setValueAtTime(FLOOR, t);
  param.linearRampToValueAtTime(Math.max(FLOOR, peak), t + a);
  param.setValueAtTime(Math.max(FLOOR, peak), t + a + hold);
  param.exponentialRampToValueAtTime(FLOOR, t + a + hold + r);
}
function osc(ctx, type, f, t, end) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(1, f), t);
  o.start(t);
  o.stop(end + 0.05);
  return o;
}
function noise(ctx, t, end) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuffer(ctx);
  s.loop = true;
  s.start(t, Math.random() * 1.2);
  s.stop(end + 0.05);
  return s;
}
function filter(ctx, type, f, q = 0.8) {
  const b = ctx.createBiquadFilter();
  b.type = type;
  b.frequency.value = Math.max(10, f);
  b.Q.value = q;
  return b;
}
const hz = (p, def) => fin(p.f, p.m !== undefined ? mtof(fin(p.m, 69)) : def);

/** 1 つの倍音：f（Hz）が to へ動きながら、d 秒で消える */
function ping(ctx, out, t, { f, to, d = 0.3, v = 0.2, a = 0.002, type = 'sine', rev = 0, pan = 0, glide = 0.1 }) {
  const o = osc(ctx, type, f, t, t + a + d); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + glide);
  perc(route(ctx, o, out, { rev, pan }).gain, t, v, a, d);
}
/** ひと吹きのノイズ：帯（type・f・q）を通し、to へ動かしながら消える */
function puff(ctx, out, t, { type = 'bandpass', f = 1000, to, q = 0.8, v = 0.2, a = 0.002, d = 0.1, rev = 0, pan = 0 }) {
  const b = filter(ctx, type, f, q); b.frequency.setValueAtTime(Math.max(10, f), t); if (to) b.frequency.exponentialRampToValueAtTime(Math.max(10, to), t + a + d);
  perc(route(ctx, noise(ctx, t, t + a + d).connect(b), out, { rev, pan }).gain, t, v, a, d);
}

// ---------------------------------------------------------------- 弦（箏）：1 本の弦を、はじいてから消えるまで計算する（Karplus–Strong）。音の高さごとに 1 度だけ
const strings = new WeakMap();
function string(ctx, m) {
  let C = strings.get(ctx); if (!C) strings.set(ctx, (C = new Map()));
  let b = C.get(m); if (b) return b;
  const sr = ctx.sampleRate, f = mtof(m), N = sr / f, S = 0.34, T60 = Math.min(5.2, Math.max(1.3, 3.4 * Math.pow(262 / f, 0.62))), n = Math.floor(sr * Math.min(3.4, T60 * 0.8));
  const P = Math.floor(N - S - 0.2), fr = N - S - P, A = (1 - fr) / (1 + fr), g = Math.pow(10, (-3 * N) / (sr * T60)), line = new Float32Array(P);
  b = ctx.createBuffer(1, n, sr); const d = b.getChannelData(0);
  // はじき：爪の当たった所（弦の 1/7 あたり）で、倍音が少し欠ける
  let s = 7919 + m * 131, lp = 0; const ex = new Float32Array(P); for (let i = 0; i < P; i++) { const w = ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1; lp += (w - lp) * 0.62; ex[i] = lp; }
  const k = Math.max(1, Math.round(P / 7)); let mean = 0; for (let i = 0; i < P; i++) { line[i] = ex[i] - 0.82 * ex[(i + P - k) % P]; mean += line[i]; } mean /= P; for (let i = 0; i < P; i++) line[i] -= mean;
  let i0 = 0, prev = 0, ax = 0, ay = 0, peak = 1e-6;
  for (let i = 0; i < n; i++) { const x = line[i0], y = ((1 - S) * x + S * prev) * g; prev = x; const o = A * (y - ay) + ax; ax = y; ay = o; line[i0] = o; i0 = i0 + 1 === P ? 0 : i0 + 1; d[i] = x; const q = Math.abs(x); if (q > peak) peak = q; }
  const fade = Math.floor(sr * 0.25); for (let i = 0; i < n; i++) d[i] = (d[i] / peak) * Math.min(1, (n - i) / fade);
  C.set(m, b); return b;
}

// ---------------------------------------------------------------- 楽器（シーケンサーから使う）
export const INSTRUMENTS = {
  /** 箏。bend：半音いくつ下から押し上げるか */
  koto(ctx, out, t, p) {
    const m = Math.round(fin(p.m, 69)), vel = fin(p.vel, 0.8), b = string(ctx, m), s = ctx.createBufferSource(); s.buffer = b;
    if (p.bend) { s.playbackRate.setValueAtTime(Math.pow(2, -fin(p.bend, 0) / 12), t); s.playbackRate.setTargetAtTime(1, t + 0.05, 0.05); }
    s.start(t); const body = filter(ctx, 'peaking', 420, 0.9), air = filter(ctx, 'lowpass', 2600 + 5200 * vel, 0.5); body.gain.value = 3.5;
    const g = route(ctx, s.connect(body).connect(air), out, { rev: 0.30, ...p }); g.gain.setValueAtTime(0.86 * vel, t);
    puff(ctx, out, t, { type: 'highpass', f: 3600, v: 0.035 * vel, a: 0.001, d: 0.012, pan: fin(p.pan, 0) });
  },
  /** 笛（篠笛・尺八のあいだ）。息の音と、あとからかかる揺れ */
  fue(ctx, out, t, p) {
    const f = hz(p, 587), dur = Math.max(0.12, fin(p.dur, 0.5)), vel = fin(p.vel, 0.8), end = t + dur + 0.3, mix = ctx.createGain();
    const lfo = osc(ctx, 'sine', 4.9, t, end), dep = ctx.createGain(); dep.gain.setValueAtTime(0, t); dep.gain.setValueAtTime(0, t + Math.min(0.22, dur * 0.5)); dep.gain.linearRampToValueAtTime(9, t + Math.min(0.7, dur)); lfo.connect(dep);
    for (const [k, v] of [[1, 1], [2, 0.30], [3, 0.10], [4, 0.03]]) { const o = osc(ctx, 'sine', f * k, t, end), g = ctx.createGain(); g.gain.value = v; o.detune.setValueAtTime(-46, t); o.detune.linearRampToValueAtTime(0, t + 0.075); dep.connect(o.detune); o.connect(g).connect(mix); }
    const n = noise(ctx, t, end), b = filter(ctx, 'bandpass', f * 2.02, 1.6), ng = ctx.createGain(); ng.gain.setValueAtTime(0.42, t); ng.gain.linearRampToValueAtTime(0.13, t + 0.10); n.connect(b).connect(ng).connect(mix);
    adsr(route(ctx, mix, out, { rev: 0.45, ...p }).gain, t, 0.25 * vel, 0.055, Math.max(0, dur - 0.07), 0.16);
  },
  /** 笙：たくさんの管が、ゆっくりふくらんで重なる */
  sho(ctx, out, t, p) {
    const f = hz(p, 440), dur = Math.max(0.5, fin(p.dur, 2)), vel = fin(p.vel, 0.7), end = t + dur + 1.4, mix = ctx.createGain(), lp = filter(ctx, 'lowpass', 2400, 0.4); mix.gain.value = 0.4;
    for (const [type, k, det, v] of [['sawtooth', 1, -4, 0.55], ['sawtooth', 1, 5, 0.45], ['square', 1, 0, 0.16], ['sine', 2, 2, 0.5]]) { const o = osc(ctx, type, f * k, t, end), g = ctx.createGain(); o.detune.value = det; g.gain.value = v; o.connect(g).connect(mix); }
    lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(2900, t + dur * 0.55); lp.frequency.linearRampToValueAtTime(1100, t + dur + 1);
    const a = Math.min(1.1, dur * 0.4); adsr(route(ctx, mix.connect(lp).connect(filter(ctx, 'highpass', 260, 0.5)), out, { rev: 0.5, ...p }).gain, t, 0.105 * vel, a, Math.max(0, dur - a), 1.25);
  },
  /** 大太鼓・締太鼓・鉦・神楽鈴・拍子木 */
  taiko(ctx, out, t, p) { const v = fin(p.vel, 0.8), pan = fin(p.pan, 0), rev = fin(p.rev, 0.35); ping(ctx, out, t, { f: 128, to: 66, glide: 0.09, d: 0.62, v: 0.62 * v, rev, pan }); ping(ctx, out, t, { f: 205, to: 150, glide: 0.06, d: 0.20, v: 0.20 * v, rev, pan }); puff(ctx, out, t, { type: 'lowpass', f: 900, to: 200, v: 0.30 * v, d: 0.07, rev: rev * 0.6, pan }); },
  shime(ctx, out, t, p) { const v = fin(p.vel, 0.7), pan = fin(p.pan, 0), rev = fin(p.rev, 0.22); ping(ctx, out, t, { f: 430, to: 372, glide: 0.03, d: 0.10, v: 0.24 * v, rev, pan }); ping(ctx, out, t, { f: 688, d: 0.05, v: 0.10 * v, rev, pan }); puff(ctx, out, t, { f: 2300, q: 0.7, v: 0.20 * v, d: 0.035, rev, pan }); },
  kane(ctx, out, t, p) { const v = fin(p.vel, 0.6), pan = fin(p.pan, 0); for (const [f, d, a] of [[1870, 0.5, 0.05], [2931, 0.32, 0.035], [4406, 0.2, 0.02]]) ping(ctx, out, t, { f, d, v: a * v, rev: 0.3, pan }); },
  kagura(ctx, out, t, p) { const v = fin(p.vel, 0.6), pan = fin(p.pan, 0); for (let i = 0; i < 9; i++) ping(ctx, out, t + rnd(0, 0.07), { f: rnd(3300, 7200), d: rnd(0.16, 0.5), v: 0.020 * v * rnd(0.5, 1), rev: 0.5, pan: pan + rnd(-0.2, 0.2) }); },
  hyoshigi(ctx, out, t, p) { const v = fin(p.vel, 0.8), pan = fin(p.pan, 0); for (const [f, d, a] of [[1480, 0.09, 0.22], [2610, 0.06, 0.16], [3920, 0.035, 0.08]]) ping(ctx, out, t, { f, d, v: a * v, rev: 0.45, pan }); puff(ctx, out, t, { f: 3000, v: 0.14 * v, d: 0.012, rev: 0.4, pan }); },
  /** 鈴の音（きらめき） */
  rin(ctx, out, t, p) { const f = hz(p, 1760), v = fin(p.vel, 0.6), d = fin(p.dur, 1.4), pan = fin(p.pan, 0), rev = fin(p.rev, 0.5); ping(ctx, out, t, { f, d, v: 0.11 * v, rev, pan }); ping(ctx, out, t, { f: f * 2.004, d: d * 0.6, v: 0.045 * v, rev, pan }); ping(ctx, out, t, { f: f * 3.01, d: d * 0.35, v: 0.028 * v, rev, pan }); ping(ctx, out, t, { f: f * 5.42, d: 0.12, v: 0.018 * v, rev, pan }); },
};
const I = INSTRUMENTS;

// ---------------------------------------------------------------- 効果音（audio.sfx(name) で鳴らす）
/** しずく 1 つ：あぶくの音は、すばやく上がる */
const bubble = (ctx, out, t, { f = 900, v = 0.05, d = 0.06, pan = 0, rev = 0.12 }) => ping(ctx, out, t, { f, to: f * rnd(1.35, 1.9), glide: d, d, v, a: 0.003, rev, pan });
const wood = (ctx, out, t, { f = 760, v = 0.3, d = 0.07, rev = 0.15, pan = 0 }) => { ping(ctx, out, t, { f, d, v, rev, pan }); ping(ctx, out, t, { f: f * 1.72, d: d * 0.6, v: v * 0.5, rev, pan }); ping(ctx, out, t, { f: f * 2.9, d: d * 0.3, v: v * 0.22, rev, pan }); puff(ctx, out, t, { f: f * 3, v: v * 0.35, d: 0.014, rev, pan }); };
const metal = (ctx, out, t, { f = 3200, v = 0.1, d = 0.3, rev = 0.15, pan = 0 }) => { for (const [k, a, q] of [[1, 1, 1], [1.503, 0.55, 0.7], [2.32, 0.5, 0.5], [3.41, 0.25, 0.3]]) ping(ctx, out, t, { f: f * k, d: d * q, v: v * a, a: 0.001, rev, pan }); };
// 参拝客の声：だれの声かが、高さと音色でわかるように
const VOICE = {
  spark: (c, o, t) => { I.rin(c, o, t, { m: 91, vel: 0.5, dur: 0.5 }); I.rin(c, o, t + 0.09, { m: 96, vel: 0.5, dur: 0.6 }); },
  cat: (c, o, t) => { const s = osc(c, 'sawtooth', 560, t, t + 0.36), b = filter(c, 'bandpass', 900, 3); s.frequency.linearRampToValueAtTime(790, t + 0.11); s.frequency.linearRampToValueAtTime(520, t + 0.34); b.frequency.setValueAtTime(900, t); b.frequency.linearRampToValueAtTime(2300, t + 0.13); b.frequency.linearRampToValueAtTime(900, t + 0.34); adsr(route(c, s.connect(b), o, { rev: 0.15 }).gain, t, 0.11, 0.05, 0.14, 0.15); },
  heart: (c, o, t) => { for (const [d, f] of [[0, 620], [0.11, 830]]) ping(c, o, t + d, { f, to: f * 1.12, glide: 0.07, d: 0.14, v: 0.14, type: 'triangle', rev: 0.15 }); },
  blob: (c, o, t) => { for (const [d, f] of [[0, 300], [0.10, 420], [0.19, 360]]) bubble(c, o, t + d, { f, v: 0.17, d: 0.09 }); },
  jolly: (c, o, t) => { for (const [d, f] of [[0, 262], [0.17, 330]]) ping(c, o, t + d, { f, to: f * 0.94, glide: 0.14, d: 0.20, v: 0.19, a: 0.02, type: 'triangle', rev: 0.12 }); },
  goma: (c, o, t) => { for (const [d, f] of [[0, 220], [0.14, 196]]) ping(c, o, t + d, { f, to: f * 1.06, glide: 0.1, d: 0.17, v: 0.21, a: 0.016, type: 'triangle', rev: 0.12 }); },
  shika: (c, o, t) => { ping(c, o, t, { f: 690, to: 1020, glide: 0.14, d: 0.24, v: 0.12, a: 0.02, type: 'triangle', rev: 0.25 }); I.kagura(c, o, t + 0.06, { vel: 0.5 }); },
  nui: (c, o, t) => { for (const [d, f] of [[0, 980], [0.09, 880], [0.17, 1040]]) ping(c, o, t + d, { f, d: 0.07, v: 0.07, a: 0.008, rev: 0.15 }); },
  clawd: (c, o, t) => { for (const [d, f] of [[0, 900], [0.07, 1120], [0.17, 900], [0.24, 1340]]) wood(c, o, t + d, { f, v: 0.12, d: 0.035 }); },
  codex: (c, o, t) => { for (const [d, f] of [[0, 740], [0.07, 988], [0.14, 1480]]) ping(c, o, t + d, { f, d: 0.055, v: 0.045, type: 'square', rev: 0.08 }); },
  bird: (c, o, t, k = 1) => { const n = 2 + ((Math.random() * 3) | 0), f = rnd(3100, 4300); for (let i = 0; i < n; i++) ping(c, o, t + i * rnd(0.09, 0.14), { f: f * rnd(0.94, 1.1), to: f * rnd(1.15, 1.42), glide: 0.05, d: 0.07, v: 0.05 * k, a: 0.006, rev: 0.5 }); },
};

export const SFX = {
  ui_move(c, o, t) { wood(c, o, t, { f: 1180, v: 0.13, d: 0.03, rev: 0.05 }); },
  ui_ok(c, o, t) { I.koto(c, o, t, { m: 79, vel: 0.55, rev: 0.2 }); I.koto(c, o, t + 0.07, { m: 86, vel: 0.6, rev: 0.2 }); },
  ui_back(c, o, t) { I.koto(c, o, t, { m: 79, vel: 0.5, rev: 0.2 }); I.koto(c, o, t + 0.07, { m: 74, vel: 0.5, rev: 0.2 }); },
  pause(c, o, t) { I.hyoshigi(c, o, t, { vel: 0.5 }); },
  // 歩く：石だたみ（草履）・砂利
  step_stone(c, o, t, p = {}) { const v = fin(p.vel, 0.6), pan = fin(p.pan, 0), k = rnd(0.9, 1.1); puff(c, o, t, { type: 'lowpass', f: 420 * k, v: 0.24 * v, d: 0.07, pan }); puff(c, o, t, { f: 1500 * k, q: 1.1, v: 0.13 * v, d: 0.035, pan, rev: 0.06 }); puff(c, o, t + 0.055 * k, { f: 2300 * k, q: 0.9, v: 0.055 * v, d: 0.03, pan }); },
  step_gravel(c, o, t, p = {}) { const v = fin(p.vel, 0.6), pan = fin(p.pan, 0); puff(c, o, t, { type: 'lowpass', f: 320, v: 0.14 * v, d: 0.07, pan }); for (let i = 0; i < 13; i++) { const q = i / 13; puff(c, o, t + q * 0.16 + rnd(0, 0.014), { f: rnd(1700, 5200), q: rnd(2, 6), v: 0.20 * v * (1 - 0.75 * q) * rnd(0.4, 1), d: rnd(0.008, 0.028), pan: pan + rnd(-0.12, 0.12), rev: 0.05 }); } },
  cloth(c, o, t, p = {}) { const v = fin(p.vel, 0.7); puff(c, o, t, { f: 1500, to: 620, q: 0.5, v: 0.060 * v, a: 0.09, d: 0.26 }); puff(c, o, t + 0.05, { type: 'highpass', f: 4200, v: 0.016 * v, a: 0.07, d: 0.16 }); },
  stamp(c, o, t) { ping(c, o, t, { f: 170, to: 92, glide: 0.05, d: 0.14, v: 0.34, rev: 0.12 }); puff(c, o, t, { type: 'lowpass', f: 1300, v: 0.20, d: 0.04 }); I.rin(c, o, t + 0.10, { m: 91, vel: 0.5, dur: 1.0 }); I.rin(c, o, t + 0.19, { m: 98, vel: 0.42, dur: 1.2 }); },
  chirp(c, o, t, p = {}) { (VOICE[p.who] || VOICE.heart)(c, o, t, fin(p.vel, 1)); },
  clean(c, o, t, p = {}) { const k = Math.round(12 * Math.log2(fin(p.pitch, 1))); [84, 91, 96].forEach((m, i) => I.rin(c, o, t + i * 0.055, { m: m + k, vel: 0.42, dur: 0.8 })); },
  // 手水
  wood(c, o, t, p = {}) { wood(c, o, t, { f: rnd(700, 800), v: 0.20 * fin(p.vel, 1), d: 0.06 }); },
  water_scoop(c, o, t) { puff(c, o, t, { f: 700, to: 1700, q: 0.8, v: 0.17, a: 0.05, d: 0.28, rev: 0.15 }); for (let i = 0; i < 12; i++) bubble(c, o, t + rnd(0.02, 0.38), { f: rnd(380, 1250), v: rnd(0.03, 0.09), d: rnd(0.03, 0.08), pan: rnd(-0.3, 0.3) }); },
  water_pour(c, o, t, p = {}) { const v = fin(p.vel, 1); puff(c, o, t, { f: rnd(2000, 2700), q: 0.6, v: 0.040 * v, a: 0.09, d: 0.17, rev: 0.1 }); puff(c, o, t, { f: 640, q: 0.9, v: 0.045 * v, a: 0.07, d: 0.18 }); for (let i = 0; i < 5; i++) bubble(c, o, t + rnd(0, 0.16), { f: rnd(520, 2100), v: rnd(0.012, 0.045) * v, d: rnd(0.02, 0.06), pan: rnd(-0.25, 0.25) }); },
  water_drip(c, o, t, p = {}) { const v = fin(p.vel, 1); bubble(c, o, t, { f: rnd(820, 1500), v: 0.10 * v, d: 0.055, rev: 0.3 }); if (Math.random() < 0.6) bubble(c, o, t + rnd(0.05, 0.1), { f: rnd(1100, 1900), v: 0.05 * v, d: 0.04, rev: 0.3 }); },
  rinse(c, o, t) { for (let i = 0; i < 5; i++) { puff(c, o, t + 0.12 + i * 0.17, { f: 560 + 120 * (i % 2), q: 1.8, v: 0.055, a: 0.05, d: 0.09 }); bubble(c, o, t + 0.16 + i * 0.17, { f: rnd(300, 520), v: 0.030, d: 0.05 }); } },
  // お賽銭・鈴・拍手
  coin(c, o, t, p = {}) { const k = fin(p.pitch, 1), v = fin(p.vel, 0.8); metal(c, o, t, { f: 3050 * k, v: 0.075 * v, d: 0.30, rev: 0.25 }); metal(c, o, t + rnd(0.03, 0.05), { f: 3420 * k, v: 0.030 * v, d: 0.18, rev: 0.25 }); wood(c, o, t, { f: 520, v: 0.07 * v, d: 0.04 }); },
  coin_box(c, o, t, p = {}) { const v = fin(p.vel, 0.7); wood(c, o, t, { f: rnd(230, 290), v: 0.22 * v, d: 0.13, rev: 0.3 }); metal(c, o, t + 0.02, { f: rnd(1900, 2500), v: 0.030 * v, d: 0.13, rev: 0.3 }); },
  /** ガラガラ：大きな鈴の中で、玉がころがる */
  bell(c, o, t, p = {}) {
    const v = fin(p.vel, 0.9), n = 24; for (let i = 0; i < n; i++) { const q = i / n, at = t + 0.02 + 0.80 * Math.pow(q, 1.12) + rnd(0, 0.014), e = Math.sin(Math.PI * Math.min(1, q * 1.25 + 0.12)) * rnd(0.55, 1); for (const [f, a, d] of [[612, 0.060, 0.22], [1130, 0.060, 0.17], [1745, 0.044, 0.12], [2590, 0.026, 0.08]]) ping(c, o, at, { f: f * rnd(0.985, 1.015), d, v: a * v * e, a: 0.001, rev: 0.35, pan: rnd(-0.15, 0.15) }); puff(c, o, at, { f: 2100, q: 1, v: 0.05 * v * e, d: 0.014, rev: 0.25 }); }
    ping(c, o, t, { f: 305, d: 0.9, v: 0.07 * v, rev: 0.4 });
  },
  clap(c, o, t, p = {}) { const v = fin(p.vel, 1); for (const [d, a] of [[0, 1], [0.0045, 0.7], [0.0105, 0.55]]) { puff(c, o, t + d, { f: 1250, q: 0.9, v: 0.62 * v * a, a: 0.0008, d: 0.045, rev: 0.62 }); puff(c, o, t + d, { f: 2700, q: 0.8, v: 0.34 * v * a, a: 0.0008, d: 0.026, rev: 0.55 }); } ping(c, o, t, { f: 420, to: 300, glide: 0.03, d: 0.05, v: 0.22 * v, rev: 0.5 }); },
  hush(c, o, t) { puff(c, o, t, { type: 'lowpass', f: 1500, to: 260, v: 0.10, a: 0.35, d: 0.9, rev: 0.4 }); I.rin(c, o, t + 0.5, { m: 74, vel: 0.5, dur: 3.2 }); },
  blessing(c, o, t) { [67, 69, 71, 74, 76, 79, 81, 83, 86, 88, 91].forEach((m, i) => I.koto(c, o, t + i * 0.052, { m, vel: 0.50 + 0.02 * i, rev: 0.5, pan: -0.4 + i * 0.08 })); I.rin(c, o, t + 0.62, { m: 91, vel: 0.7, dur: 2.4 }); I.rin(c, o, t + 0.62, { m: 86, vel: 0.5, dur: 2.4 }); for (const d of [0.5, 0.72, 0.94]) I.kagura(c, o, t + d, { vel: 0.9 }); },
  // おみくじ・絵馬・写真
  kuji_shake(c, o, t, p = {}) { const v = fin(p.vel, 0.9); for (let i = 0; i < 15; i++) wood(c, o, t + 0.01 + (i / 15) * 0.27 + rnd(0, 0.012), { f: rnd(820, 1750), v: 0.088 * v * rnd(0.4, 1) * (i % 8 < 4 ? 1 : 0.7), d: rnd(0.014, 0.034), rev: 0.1, pan: rnd(-0.2, 0.2) }); wood(c, o, t, { f: 300, v: 0.11 * v, d: 0.07 }); },
  kuji_stick(c, o, t) { puff(c, o, t, { f: 2400, to: 1300, q: 1.2, v: 0.055, a: 0.04, d: 0.16 }); wood(c, o, t + 0.20, { f: 1020, v: 0.25, d: 0.05, rev: 0.3 }); },
  drawer(c, o, t) { puff(c, o, t, { f: 520, to: 900, q: 1.1, v: 0.10, a: 0.10, d: 0.16 }); wood(c, o, t + 0.25, { f: 360, v: 0.20, d: 0.07 }); puff(c, o, t + 0.62, { f: 900, to: 480, q: 1.1, v: 0.09, a: 0.07, d: 0.12 }); wood(c, o, t + 0.80, { f: 300, v: 0.26, d: 0.08 }); },
  paper(c, o, t) { for (let i = 0; i < 9; i++) puff(c, o, t + i * 0.026 + rnd(0, 0.014), { type: 'highpass', f: rnd(2600, 5200), v: rnd(0.02, 0.065), a: 0.004, d: rnd(0.014, 0.05), pan: rnd(-0.2, 0.2) }); },
  book(c, o, t) { SFX.paper(c, o, t); ping(c, o, t + 0.28, { f: 150, to: 95, glide: 0.05, d: 0.13, v: 0.28 }); puff(c, o, t + 0.28, { type: 'lowpass', f: 900, v: 0.18, d: 0.06 }); },
  ema(c, o, t) { wood(c, o, t, { f: 560, v: 0.25, d: 0.06, rev: 0.25 }); wood(c, o, t + 0.11, { f: 640, v: 0.16, d: 0.05, rev: 0.25 }); wood(c, o, t + 0.20, { f: 590, v: 0.09, d: 0.05, rev: 0.25 }); I.rin(c, o, t + 0.12, { m: 86, vel: 0.35, dur: 1.2 }); },
  shutter(c, o, t) { puff(c, o, t, { f: 3000, v: 0.32, d: 0.016 }); wood(c, o, t, { f: 1500, v: 0.16, d: 0.02, rev: 0.03 }); puff(c, o, t + 0.075, { f: 2200, v: 0.26, d: 0.026 }); wood(c, o, t + 0.078, { f: 1100, v: 0.14, d: 0.024, rev: 0.03 }); },
};

// ---------------------------------------------------------------- 効果音どうしの大きさをそろえる（dev/audio.html の表を見て決めた）
const LOUD = { ui_move: 1.5, ui_ok: 0.6, ui_back: 0.6, pause: 2, step_stone: 3.2, step_gravel: 4.2, cloth: 3.2, stamp: 1.9, chirp: 1.8, clean: 2, wood: 1.5, water_scoop: 2.8, water_pour: 3.0, water_drip: 2.6, rinse: 4, coin: 2.6, coin_box: 2.4, bell: 3.6, clap: 2.1, hush: 2, blessing: 0.85, kuji_shake: 3.4, kuji_stick: 1.1, drawer: 1.3, paper: 3.2, book: 1.3, ema: 1.5, shutter: 2.0 };
const loud = (ctx, out, k) => { const a = ctx.createGain(), b = ctx.createGain(); a.gain.value = b.gain.value = k; a.connect(out.dry); b.connect(out.wet); return { dry: a, wet: b }; };
for (const [n, k] of Object.entries(LOUD)) { const f = SFX[n]; SFX[n] = (ctx, out, t, p = {}) => f(ctx, loud(ctx, out, k), t, p); }

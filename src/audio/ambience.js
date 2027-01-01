// 環境音の層。ずっと鳴り続ける音（風・雨・低い持続音・機械のうなり）を、層ごとの音量で混ぜる。
// audio.setAmbience({ wind: 0.6, rain: 1 }) で層の大きさ（0〜1）を変える。渡さなかった層は消える。
// 層を足すときは LAYERS に「作る関数」と「最大の音量（level）」を書く。作る関数は (ctx, A) → 出口の GainNode。
// （ホラーゲームの環境音を元にした。作品に合わせて足す・消す）

export const LAYERS = {
  /** 風：ゆっくり揺れる帯域のノイズ。杉の葉ずれ（高い音）も少し */
  wind: { level: 0.16, build(ctx, A) {
    const mix = A.gain(1), bp = A.filter('bandpass', 340, 0.8), leaf = A.gain(0.10);
    A.noise().connect(bp).connect(mix); A.lfo(0.07, 150, bp.frequency);
    A.noise(1.2).connect(A.filter('bandpass', 3600, 0.5)).connect(leaf).connect(mix); A.lfo(0.11, 0.07, leaf.gain);
    return mix;
  } },
  /** 人のざわめき：声の高さの帯を、それぞれ違う速さで強めたり弱めたりする */
  people: { level: 0.13, build(ctx, A) {
    const mix = A.gain(1);
    for (const [f, q, r1, r2, v] of [[290, 3.2, 2.7, 0.31, 0.9], [430, 3.6, 3.9, 0.43, 0.8], [640, 4, 3.3, 0.23, 0.55], [980, 4, 4.6, 0.37, 0.34], [1500, 4, 5.3, 0.29, 0.20], [2300, 3, 6.1, 0.19, 0.10]]) { const g = A.gain(v * 0.5), h = A.gain(0.7); A.noise(0.9 + f / 9000).connect(A.filter('bandpass', f, q)).connect(g).connect(h).connect(mix); A.lfo(r1, v * 0.34, g.gain); A.lfo(r2, 0.3, h.gain); }
    return mix;
  } },
  /** 手水舎の水：竹の筒から落ちる、細い流れ */
  water: { level: 0.34, build(ctx, A) {
    const mix = A.gain(1), a = A.filter('bandpass', 1900, 0.9), b = A.filter('bandpass', 760, 2.4), g = A.gain(0.6);
    A.noise(1.1).connect(a).connect(A.gain(0.34)).connect(mix); A.lfo(5.1, 420, a.frequency); A.lfo(0.9, 260, a.frequency);
    A.noise(0.8).connect(b).connect(g).connect(mix); A.lfo(7.7, 190, b.frequency); A.lfo(3.1, 0.3, g.gain);
    return mix;
  } },
};

/** 層を全部作って、音量 0 で鳴らしておく。戻り値 { 層の名前: { gain, level } }。 */
export function buildAmbience(ctx, out) {
  const n = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  let s = 4242;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0; // ピンクに近いノイズ（ざらつきが自然）
    for (let i = 0; i < n; i++) {
      const w = ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }
  }
  const A = {
    gain: (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; },
    filter: (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; },
    noise: (rate = 1) => { const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = rate; src.start(ctx.currentTime, Math.random() * 2); return src; },
    osc: (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; },
    lfo: (rate, depth, param) => { const o = A.osc('sine', rate); o.connect(A.gain(depth)).connect(param); return o; },
  };
  const layers = {};
  for (const [name, L] of Object.entries(LAYERS)) {
    const g = A.gain(0);
    L.build(ctx, A).connect(g);
    g.connect(out.dry);
    g.connect(A.gain(0.4)).connect(out.wet);
    layers[name] = { gain: g, level: L.level };
  }
  return layers;
}

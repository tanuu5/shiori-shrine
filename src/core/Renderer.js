// 描画の土台：WebGLRenderer ＋ 仕上げ ＋ 画質。1 コマの流れは、
//   影（ShadowCache）→ 場面（ここだけ MSAA）→ 線（InkPass）→ にじみ（小さな絵で）→ 仕上げ（にじみを足す・sRGB・色調・暗転など。ぜんぶ 1 回で、画面いっぱいに）
// 以前は three の EffectComposer で段を重ねていた。段ごとに MSAA つきの絵へ描いて畳み直すので、Safari（iPhone・iPad）では、1 コマの 3 分の 2 がその畳み直しだった。
//
// 画質（settings.quality）：high / medium / low は固定。auto は、起動のときに端末の力を測って決め（measure）、遊んでいる途中で重くなったら下げる（adapt）。
// 撮影（readme-showcase / motion-reel）では ?quality=high で固定する（auto のままだと撮るたびに解像度が変わる）。
//
// 仕上げ（FinishShader）：色調（暗部の持ち上げ・色味・彩度・コントラスト）、明るさの設定、周辺減光、色収差、
// フィルムの粒子、閃光・暗転・シネマの黒帯。NaN / Inf は黒に置き換える。MSAA を使わないときは、ここで、ぎざぎざをならす（FXAA）。
//   setLook({...})  場面ごとの見た目（変わったときだけ）　setFx({...})  毎フレーム変わる演出の値（暗転・閃光など）
//   before.push((renderer, scene, camera) => …)  本番の前にもう 1 回描くもの（鏡・水面の映り込みなど）
// 影は 1 フレームに 1 回だけ描く（before で描いても描き直さない）。統計（renderer.info）はフレームの頭でだけ戻すので、
// __dev.info() にシーン全体の三角形数・draw call が出る（自動で戻すと、最後の全画面パスの 1 枚ぶんしか残らない）。
// NaN が Bloom に入ると画面全体に広がって真っ黒になるので、その手前のシェーダーでも入力を守ること
// （pow の底は max(x, 0.0)、sqrt / log の引数は非負に、normalize は長さ 0 を避ける、割り算の分母に小さい値）。
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { InkPass } from './InkPass.js';
import { ShadowCache } from './ShadowCache.js';

// Safari（iPhone・iPad・Mac）は、MSAA の絵を畳む仕事がとても重い。細かさを上げて、仕上げでならすほうが、軽くてきれい
const WEBKIT = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg\//.test(navigator.userAgent);
const COARSE = !!globalThis.matchMedia?.('(pointer: coarse)').matches;   // スマホ・タブレット

// shadowEvery：動く物の影を、何コマに 1 回描くか
export const PRESETS = {
  high: { pixelRatio: 2, bloom: true, shadowSize: 2048, shadowEvery: 1, msaa: WEBKIT ? 0 : 4 },
  medium: { pixelRatio: 1.5, bloom: true, shadowSize: 2048, shadowEvery: 2, msaa: 0 },
  low: { pixelRatio: 1, bloom: false, shadowSize: 1024, shadowEvery: 3, msaa: 0 },
};
// auto で使う細かさの段。重いときは、ひとつずつ下げる
const STEPS = [2, 1.75, 1.5, 1.3, 1.15, 1, 0.85, 0.7, 0.55];

const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    tGlow: { value: null },                            // にじみの絵（足すだけ）
    uGlow: { value: 1 },
    uTexel: { value: new THREE.Vector2(1, 1) },        // 場面の絵の 1 画素
    uTime: { value: 0 },
    uVignette: { value: 0.3 },
    uSaturation: { value: 1.05 },
    uContrast: { value: 1.03 },
    uGamma: { value: 1 },                              // 明るさの設定（1 が標準。小さいほど明るい）
    uLift: { value: new THREE.Color(0, 0, 0) },        // 暗部の持ち上げ（色つき）
    uGain: { value: new THREE.Color(1, 1, 1) },        // 全体の色味
    uGrain: { value: 0 },                              // フィルムの粒子
    uCA: { value: 0 },                                 // 色収差（画面の端ほど強い）
    uFlash: { value: 0 },                              // 閃光（0〜1）
    uFlashColor: { value: new THREE.Color(1, 1, 1) },
    uFade: { value: 0 },                               // 暗転（1 で真っ黒）
    uFadeColor: { value: new THREE.Color(0, 0, 0) },
    uBars: { value: 0 },                               // シネマの黒帯（0〜1）
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, tGlow;
    uniform vec2 uTexel;
    uniform float uGlow, uTime, uVignette, uSaturation, uContrast, uGamma, uGrain, uCA, uFlash, uFade, uBars;
    uniform vec3 uLift, uGain, uFlashColor, uFadeColor;
    varying vec2 vUv;
    float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    vec3 safe(vec3 c) { return (any(isnan(c)) || any(isinf(c))) ? vec3(0.0) : c; }   // NaN よけ（これ以上広げない）
    vec3 shown(vec3 c) { c = max(c, vec3(0.0)); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }   // 光の量 → 画面の値（sRGB）
    vec3 look(vec2 uv) { return safe(texture2D(tDiffuse, uv).rgb); }
  #ifdef FXAA
    float bright(vec3 c) { return sqrt(max(dot(c, vec3(0.299, 0.587, 0.114)), 0.0)); }   // 見た目の明るさ（sRGB への変換は重いので、平方根で代わりに）
    // 明るさの段差にそって、短くならす（FXAA の小さな形）。段差の無い所は、そのまま。光の量のまま計算し、画面の値への変換は、最後に 1 回だけ
    vec3 smoothed(vec2 uv) {
      vec3 m = look(uv); float M = bright(m), A = bright(texture2D(tDiffuse, uv + uTexel * vec2(-0.5, -0.5)).rgb), B = bright(texture2D(tDiffuse, uv + uTexel * vec2(0.5, -0.5)).rgb), C = bright(texture2D(tDiffuse, uv + uTexel * vec2(-0.5, 0.5)).rgb), D = bright(texture2D(tDiffuse, uv + uTexel * vec2(0.5, 0.5)).rgb);
      float lo = min(M, min(min(A, B), min(C, D))), hi = max(M, max(max(A, B), max(C, D)));
      if (hi - lo < max(0.045, hi * 0.10)) return m;
      vec2 t = vec2((C + D) - (A + B), (A + C) - (B + D));
      t = clamp(t / (min(abs(t.x), abs(t.y)) + max((A + B + C + D) * 0.03, 0.008)), -6.0, 6.0) * uTexel;
      vec3 p = 0.5 * (look(uv - t / 6.0) + look(uv + t / 6.0)), q = p * 0.5 + 0.25 * (look(uv - t * 0.5) + look(uv + t * 0.5));
      float Q = bright(q);
      return (Q < lo || Q > hi) ? p : q;
    }
  #else
    vec3 smoothed(vec2 uv) { return look(uv); }
  #endif
    void main() {
      vec2 dc = vUv - 0.5;
      vec3 col;
      if (uCA > 0.0) {
        vec2 off = dc * dot(dc, dc) * uCA * 0.03;
        col = vec3(look(vUv + off).r, look(vUv).g, look(vUv - off).b);
      } else col = smoothed(vUv);
      if (uGlow > 0.0) col += safe(texture2D(tGlow, vUv).rgb);   // にじみは、光の量で足す
      col = shown(col);
      col = clamp(safe(col), 0.0, 1.0);
      col = pow(max(col, vec3(0.0)), vec3(max(uGamma, 0.2)));
      col = uLift + col * (1.0 - uLift);
      col *= uGain;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;
      float r = length(dc * vec2(1.0, 0.85));
      col *= 1.0 - uVignette * smoothstep(0.35, 0.95, r);
      col = mix(col, uFlashColor, clamp(uFlash, 0.0, 1.0));
      col = mix(col, uFadeColor, clamp(uFade, 0.0, 1.0));
      if (uGrain > 0.0) {
        float seed = floor(uTime * 24.0);
        float g = hash12(gl_FragCoord.xy + seed * 17.13) + hash12(gl_FragCoord.xy * 1.37 + seed * 3.7) - 1.0;
        col += g * uGrain * (1.0 - smoothstep(0.0, 0.85, dot(col, vec3(0.3333))) * 0.6);   // 暗部と中間で強く
      }
      float bar = uBars * 0.11;
      if (vUv.y < bar || vUv.y > 1.0 - bar) col = vec3(0.0);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

/** にじみ。three の UnrealBloomPass から、最後の「元の絵に足す」段を省いたもの（足すのは仕上げで）。絵を返す */
class Glow extends UnrealBloomPass {
  make(r, input) {
    const q = this._fsQuad, H = this.renderTargetsHorizontal, V = this.renderTargetsVertical, put = (m, to) => { q.material = m; r.setRenderTarget(to); q.render(r); };
    this.highPassUniforms.tDiffuse.value = input; this.highPassUniforms.luminosityThreshold.value = this.threshold; put(this.materialHighPassFilter, this.renderTargetBright);
    let from = this.renderTargetBright;
    this.separableBlurMaterials.forEach((m, i) => {
      const u = m.uniforms; u.colorTexture.value = from.texture; u.direction.value = UnrealBloomPass.BlurDirectionX; put(m, H[i]);
      u.colorTexture.value = H[i].texture; u.direction.value = UnrealBloomPass.BlurDirectionY; put(m, V[i]); from = V[i];
    });
    const c = this.compositeMaterial.uniforms; c.bloomStrength.value = this.strength; c.bloomRadius.value = this.radius; c.bloomTintColors.value = this.bloomTintColors; put(this.compositeMaterial, H[0]);
    return H[0].texture;
  }
}

/** 影の地図を「比べながら読む」GPU の機能（sampler2DShadow）が、正しく働くか。小さな絵を描いて確かめる。
 *  iOS シミュレーターでは、いつも「影の中」と返ってきて、場面がぜんぶ日陰になった（本物の GPU では起きない）。左半分にだけ影が落ちる板を描き、左が暗く、右が明るければよい */
function shadowCompareWorks(r) {
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10), sun = new THREE.DirectionalLight(0xffffff, 3), px = new Uint8Array(4 * 64);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshLambertMaterial()), lid = new THREE.Mesh(new THREE.PlaneGeometry(1, 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  cam.position.z = 1; sun.position.z = 5; sun.castShadow = true; sun.shadow.mapSize.set(64, 64); Object.assign(sun.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, near: 0.1, far: 10 });
  board.receiveShadow = true; lid.position.set(-0.5, 0, 2); lid.castShadow = true; scene.add(board, lid, sun);   // lid は、カメラのうしろ。影だけが写る
  const rt = new THREE.WebGLRenderTarget(8, 8), was = r.shadowMap.enabled;
  r.shadowMap.enabled = r.shadowMap.needsUpdate = true; r.setRenderTarget(rt); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, 8, 8, px); r.setRenderTarget(null); r.shadowMap.enabled = was;
  rt.dispose(); sun.shadow.map?.dispose(); for (const m of [board, lid]) { m.geometry.dispose(); m.material.dispose(); }
  const at = (x) => px[(4 * 8 + x) * 4]; return at(1) < 90 && at(6) > 140;
}

export class Renderer {
  constructor(container, { quality = 'auto' } = {}) {
    const r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;   // 塗りの色を、決めたとおりに出す（アニメ調）
    r.toneMappingExposure = 1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false; // 影は render() で 1 フレームに 1 回だけ描く
    r.info.autoReset = false;       // EffectComposer は何回も描くので、info はフレームの頭で戻す
    container.appendChild(r.domElement);
    if (!shadowCompareWorks(r)) { r.shadowMap.type = THREE.BasicShadowMap; console.info('影：比較つきの読み取りが使えないので、BasicShadowMap にしました'); }
    this.renderer = r;
    this.scene = null;
    this.camera = null;
    this.before = [];   // 本番の描画の前に呼ぶもの：(renderer, scene, camera) => void
    this.fx = {};       // setFx で渡した値（画質を変えても引き継ぐ）

    // 画面（キャンバス）の細かさ。途中で変えない：変えると、描いてあった絵が消えて、その 1 コマだけ、画面全体がちらつく。
    // 重さに合わせて変えるのは、場面を描く細かさ（pixelRatio）だけ。最後の仕上げが、画面いっぱいに写す
    this.maxPixelRatio = Math.min(devicePixelRatio || 1, 2);
    this.ink = new InkPass();
    this.finish = new THREE.ShaderMaterial({ name: 'Finish', ...FinishShader, uniforms: THREE.UniformsUtils.clone(FinishShader.uniforms), depthTest: false, depthWrite: false });
    this.sheet = new FullScreenQuad(this.finish);
    this.bloom = new Glow(new THREE.Vector2(256, 256), 0.4, 0.5, 0.9);
    this.shadows = new ShadowCache(r);
    this.setQuality(quality);
    addEventListener('resize', () => { this._resized = true; });   // 大きさを変えるのは、次に描く直前（render）。同じ理由
  }

  get domElement() { return this.renderer.domElement; }

  setScene(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.ink.camera = camera;
    camera.layers.enable(ShadowCache.STILL);   // 動かない物は、影のために、別の層に分けてある
    this.resize();
  }

  setQuality(q) {
    this.quality = q;
    const auto = q === 'auto', p = { ...(PRESETS[auto ? 'high' : q] || PRESETS.high) };
    if (auto && COARSE) p.shadowEvery = 2;
    if (auto) p.pixelRatio = this._best ?? (WEBKIT && !COARSE ? 1.75 : 1.5);   // _best：起動のときに測って決めた細かさ
    this.adaptive = auto;
    this.pixelRatio = Math.min(this.maxPixelRatio, p.pixelRatio);
    Object.assign(this, { _times: [], _since: 0, _top: this.pixelRatio, _try: null, _clock: 0, _quiet: 0, _wait: 30, _up: 0, _rose: -99 });   // 自動調整の覚え書き（adapt）
    this.rebuild(p);
  }

  /** 描く先の絵を作り直す（MSAA の数や、影の大きさが変わるとき） */
  rebuild(p) {
    this.preset = p;
    for (const t of [this.view, this.inked]) { t?.depthTexture?.dispose(); t?.dispose(); }
    // 奥行きも残す（InkPass が、段差と折れ目に線を引く）
    this.view = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: p.msaa, depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType) });
    this.inked = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const fxaa = !p.msaa; if (!!this.finish.defines.FXAA !== fxaa) { this.finish.defines = fxaa ? { FXAA: 1 } : {}; this.finish.needsUpdate = true; }
    this.shadows.every = p.shadowEvery;
    this.setLook(this.look); this.setFx(this.fx);
    this.onQuality?.(p);
    this.resize();
  }

  /** 見た目の調整（露出・Bloom・仕上げ）。場面や時間帯が変わったときに呼ぶ。渡さなかった項目は既定値。 */
  setLook(look = {}) {
    const d = { exposure: 1, bloomStrength: 0.4, bloomRadius: 0.5, bloomThreshold: 0.9, vignette: 0.3, saturation: 1.05, contrast: 1.03,
      grain: 0, ca: 0, lift: [0, 0, 0], gain: [1, 1, 1] };
    const L = (this.look = { ...d, ...look });
    this.renderer.toneMappingExposure = L.exposure;
    Object.assign(this.bloom, { strength: L.bloomStrength, radius: L.bloomRadius, threshold: L.bloomThreshold });
    const u = this.finish.uniforms;
    u.uVignette.value = L.vignette;
    u.uSaturation.value = L.saturation;
    u.uContrast.value = L.contrast;
    u.uGrain.value = L.grain;
    u.uCA.value = L.ca;
    u.uLift.value.setRGB(...L.lift);
    u.uGain.value.setRGB(...L.gain);
  }

  /** 毎フレーム変わる演出の値：{ time, flash, flashColor, fade, fadeColor, bars, gamma }（渡したものだけ変わる）。 */
  setFx(v) {
    Object.assign(this.fx, v);
    const u = this.finish.uniforms;
    const num = { time: 'uTime', flash: 'uFlash', fade: 'uFade', bars: 'uBars', gamma: 'uGamma' };
    for (const [k, name] of Object.entries(num)) if (v[k] !== undefined && Number.isFinite(v[k])) u[name].value = v[k];
    if (v.flashColor) u.uFlashColor.value.set(v.flashColor);
    if (v.fadeColor) u.uFadeColor.value.set(v.fadeColor);
  }

  resize(w = innerWidth, h = innerHeight) {
    this._resized = false;
    this.renderer.setPixelRatio(this.maxPixelRatio);
    this.renderer.setSize(w, h, true);
    this.w = w; this.h = h;
    this.setScale(this.pixelRatio);
    if (this.camera?.isPerspectiveCamera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    this.onResize?.(w, h);
  }

  /** 場面を描く細かさを変える（画面の大きさは変わらない）。線の太さと、光のにじむ幅は、細かさによらず同じに見えるようにする */
  setScale(r) {
    this.pixelRatio = r;
    const w = Math.max(1, Math.round(this.w * r)), h = Math.max(1, Math.round(this.h * r));
    this.view.setSize(w, h); this.inked.setSize(w, h); this.ink.setSize(w, h);
    this.ink.uniforms.uWidth.value = Math.max(1, r / 1.5);
    this.finish.uniforms.uTexel.value.set(1 / w, 1 / h);
    if (this.w !== this._gw || this.h !== this._gh) { this._gw = this.w; this._gh = this.h; this.bloom.setSize(this.w * 1.5, this.h * 1.5); }
  }

  /** 起動のとき、端末の力を測って、描く細かさを決める（読み込み画面のうしろで 1 秒ほど）。budget：1 コマに使ってよい時間（ミリ秒）。
   *  GPU は、暇だと自分で速度を落とすので、先に全力で描かせて温める。ほかの仕事が割り込むと長く出るだけなので、短いほうの 2 割めを採る。
   *  少し甘めに決めてよい（間に合わなければ、adapt が下げる） */
  measure(budget = 11.5) {
    if (!this.adaptive || !this.scene || document.hidden) return null;
    const gl = this.renderer.getContext(), px = new Uint8Array(4), cost = (ms) => { const T = [], t0 = performance.now(); let t = t0; do { const n = performance.now(); this.render(1 / 60); this.render(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t = performance.now(); T.push((t - n) / 2); } while (t - t0 < ms || T.length < 4); return T.sort((a, b) => a - b)[Math.floor(T.length * 0.2)]; };
    const hi = this.pixelRatio, lo = Math.min(0.75, hi * 0.5); cost(350); const b = cost(330); this.setScale(lo); const a = Math.min(b, cost(260)); this.setScale(hi);
    // 1 コマ ＝ 決まった分 ＋ 画素の数に比例する分
    const k = Math.max(0, (b - a) / (hi * hi - lo * lo)), fixed = Math.max(0, a - k * lo * lo), best = k > 1e-4 ? Math.sqrt(Math.max(0, budget - fixed) / k) : this.maxPixelRatio, top = Math.min(this.maxPixelRatio, WEBKIT && !COARSE ? 1.75 : 1.5);   // スマホ・タブレットは、軽さ（熱くならないこと）を優先
    this._best = STEPS.find((v) => v <= Math.min(top, best) + 0.02) ?? STEPS[STEPS.length - 1];
    if (a > budget * 1.3) { this.preset.shadowEvery = this.shadows.every = 3; if (a > budget * 2) this.preset.bloom = false; }   // 細かさを下げても間に合わない端末
    this.measured = { lo: +a.toFixed(2), hi: +b.toFixed(2), at: [lo, hi], best: this._best };
    this._top = this._best; this.setScale(this._best); return this.measured;
  }

  /** 画質 auto：画面が書き換わる間隔（実時間の秒）を毎コマ受け取り、場面を描く細かさを決める。描く前に呼ぶ。
   *  ・重いときは、段を下げる。とても重いときは、待たずに、いっきに下げる（以前は 0.1 秒より長いコマを数えず、いちばん困っている端末で働かなかった）
   *  ・見るのは「遅いほうから 3 割めのコマ」。たまの引っかかり（はじめて出る物の準備など）では下げない
   *  ・3 回下げても速くならなければ、原因は細かさではない（計算が重い、省電力で 30 fps に抑えられている、など）ので、元に戻して、しばらく触らない
   *  ・余裕が続いたら、力試しで決めた細かさ（_top）まで、1 段ずつ戻す。戻して間に合わなくなったら、もう戻さない */
  adapt(dt, covered = false) {
    if (!this.adaptive || document.hidden || !(dt > 0)) return;
    const T = this._times; if (dt > 1.5) { T.length = 0; this._since = 0; return; }   // 裏から戻ったときの、長い 1 コマ
    this._clock += dt; if (this._clock < 3) return;                                      // はじめの 3 秒は、準備の引っかかりが多い
    T.push(dt); this._since += dt; if (T.length > 120) T.shift();
    const Q = [...T].sort((a, b) => a - b), most = Q[Math.floor((T.length - 1) * 0.7)], bad = most > 1 / 24;
    if (this._since < (bad ? 0.8 : 2.2) || T.length < (bad ? 5 : 40)) return;
    const next = (k) => { const i = STEPS.findIndex((v) => v <= this.pixelRatio + 0.01); return STEPS[Math.max(0, Math.min(STEPS.length - 1, (i < 0 ? STEPS.length - 1 : i) + k))]; };
    let to = this.pixelRatio; const R = this._try, low = STEPS[STEPS.length - 1];
    if (most < 1 / 55) {                                                                  // 間に合っている
      this._try = null;
      if (to < this._top && this._since > (covered ? 6 : 14) && this._clock > this._up) { to = Math.min(this._top, next(-1)); this._rose = this._clock; }
    } else if (this._clock > this._quiet) {
      if (this._clock - this._rose < 8) this._up = this._clock + 120;                     // 戻したら間に合わなくなった：2 分は戻さない
      // 画面は 1/60 秒きざみでしか書き換わらないので、少し下げただけでは、速くなっても間隔に出ないことがある。速くならなければ、大またに、もう 2 回まで下げてみる
      if (R && most > R.most * 0.93) { if (R.n >= 3 || to <= low) { to = R.from; this._try = null; this._quiet = this._clock + (this._wait = Math.min(600, this._wait * 2)); } else { R.n++; to = next(2); } }
      else if (to > low) { this._try = { from: to, most, n: 1 }; to = next(most > 1 / 14 ? 4 : bad ? 2 : 1); }
    }
    if (Math.abs(to - this.pixelRatio) > 0.01) { this._since = 0; T.length = 0; this.setScale(to); } else if (this._since > 40) this._since = 13;
  }

  render(dt = 1 / 60) {
    if (!this.scene || !this.camera) return;
    const r = this.renderer, U = this.finish.uniforms;
    if (this._resized) this.resize();
    r.info.reset();
    this.shadows.ready();
    for (const fn of this.before) fn(r, this.scene, this.camera);
    r.setRenderTarget(this.view); r.render(this.scene, this.camera);
    if (this.ink.enabled) this.ink.render(r, this.inked, this.view);
    const ink = (this.ink.enabled ? this.inked : this.view).texture, glow = this.preset.bloom && this.bloom.enabled && this.look.bloomStrength > 0;
    U.tDiffuse.value = ink; U.uGlow.value = glow ? 1 : 0; U.tGlow.value = glow ? this.bloom.make(r, ink) : null;
    r.setRenderTarget(null); this.sheet.render(r);
    void dt;
  }
}

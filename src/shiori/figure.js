// シオリの形（GLB）→ ふつうの Three.js の場面に置ける部品。
// もとは 20261231_シオリの屋上 の Figure.js・shaders.js（固定カメラ用）。ここでは、どこからでも見られるように書き直した：
//   ・カメラは Three.js の物を使う　・日なたか日陰かは、場面の影の地図で決める（自分の影は、日の向きへずらして読むので拾わない）
//   ・一人称のときは、頭と髪の骨だけをつぶして描く（影と鏡には、全身が出る）
// 骨は glTF の骨ではなく、328 個の 3×4 の行列（最後の 1 つは本）を、毎コマ小さなテクスチャに書いて渡す。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { again } from '../core/assets.js';
import { coarse, coarseGeometry, shadowTwin } from '../core/ShadowCache.js';

const SUN = { body: 0, hair: 1, face: 2 };

// 晴れ着（Kimono.js）を着るとき、もとの夏服・かばん・本・靴を外す。残すのは、肌・爪・髪・髪留めと、その線だけ
const OWN = /^(Skin|Nail|NailLine|Hair\w*|Clip|EarInk)$/;
function undress(X, g) {
  const I = g.index, K = g.attributes._kind, P = g.attributes.position, keep = X.materials.map((q) => OWN.test(q.name) || (q.name === 'InkEdge' && q.sun === 'hair')), out = [], groups = [];
  let t = 0;
  for (const n of X.groups) {
    const from = out.length;
    for (const end = t + n; t < end; t++) {
      const a = I.getX(t * 3);
      if (!keep[Math.round(K.getX(a))]) continue;
      const z = X.origin[2] + X.size * P.getZ(a), x = X.origin[0] + X.size * P.getX(a);
      if (z < 0.75 && Math.abs(x) < 0.15) continue;                              // 脚は、すその中
      out.push(a, I.getX(t * 3 + 1), I.getX(t * 3 + 2));
    }
    groups.push((out.length - from) / 3);
  }
  return { index: new THREE.BufferAttribute(new Uint32Array(out), 1), groups };
}

/** 目を閉じたときの、まつげと線の行き先を直す。元の形では、下まぶたの線が動かず、閉じても「開いた目」の線が残った。
 *  ・下まぶたの線：上のまつげに合流させる　・目頭と、上にはねた小さなまつげ：まつげの線の端へ溶けこませる　・二重の線：目尻のほうへ引っこめる　・白目：肌の色にする（FRAG）
 *  部品は、つながりごとに分けて、材質と場所で見分ける（長さは m。目は左右で同じ形）。動く量 _key_b は、目を閉じきるころに効く */
function closeEyes(X, g) {
  const A = g.attributes, n = A.position.count, K = X.key, name = (i) => X.materials[Math.round(A._kind.getX(i))].name, kb = new Float32Array(n * 3), par = Array.from({ length: n }, (_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  const get = (a, i) => [a.getX(i), a.getY(i), a.getZ(i)], open = (i) => get(A.position, i).map((v, k) => X.origin[k] + X.size * v), shut = (i) => { const o = open(i), a = get(A._key_a, i), b = get(A._key_b, i); return o.map((v, k) => v + (a[k] + b[k]) * K); };
  for (let i = 0; i < n; i++) kb.set(get(A._key_b, i), i * 3);
  const seen = new Map(); for (let i = 0; i < n; i++) { const k = open(i).map((v) => Math.round(v * 2e4)).join() + name(i); if (seen.has(k)) par[find(i)] = find(seen.get(k)); else seen.set(k, i); }
  for (let t = 0; t < g.index.count; t += 3) { const a = find(g.index.getX(t)); par[find(g.index.getX(t + 1))] = a; par[find(g.index.getX(t + 2))] = a; }
  const parts = new Map(); for (let i = 0; i < n; i++) { const r = find(i); if (!parts.has(r)) parts.set(r, []); parts.get(r).push(i); }
  const L = [...parts.values()].map((ids) => { const P = ids.map(open), x = P.map((q) => Math.abs(q[0])), z = P.map((q) => q[2]); return { ids, side: Math.sign(P[0][0]), name: name(ids[0]), x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z) }; }).filter((q) => q.z0 > 1.415 && q.z1 < 1.462 && q.x0 > 0.018);
  const go = (i, to) => { const o = open(i), a = get(A._key_a, i); kb.set(to.map((v, k) => (v - o[k]) / K - a[k]), i * 3); };
  for (const side of [-1, 1]) {
    const E = L.filter((q) => q.side === side), ink = E.filter((q) => q.name === 'LashInk').sort((a, b) => b.ids.length - a.ids.length), lash = ink[0]; if (!lash) continue;
    const line = lash.ids.map(shut), end = line.reduce((a, b) => (Math.abs(b[0]) < Math.abs(a[0]) ? b : a)), on = (x) => { let w = 0, y = 0, z = 0; for (const q of line) { const k = Math.exp(-(((q[0] - x) / 0.0018) ** 2)) + 1e-9; w += k; y += q[1] * k; z += q[2] * k; } return [x, y / w, z / w]; };
    for (const q of ink.slice(1)) {
      if (q.z1 < 1.4275) for (const i of q.ids) go(i, on(open(i)[0]));                                   // 下まぶたの線
      else if (q.x1 < 0.033) for (const i of q.ids) go(i, end);                                          // 目頭
      else if (q.z0 > 1.4455 || (q.x0 > 0.050 && q.z1 < 1.443)) for (const i of q.ids) go(i, on(open(i)[0]));   // 上にはねた小さなまつげ、目尻から下へのびた線
    }
    for (const q of E) if (q.name.startsWith('EyeWhite')) { const P = q.ids.map(open), c = [0, 1, 2].map((k) => (Math.min(...P.map((v) => v[k])) + Math.max(...P.map((v) => v[k]))) / 2); q.ids.forEach((i, n) => go(i, c.map((v, k) => v + (P[n][k] - v) * 1.13))); }   // 白目：ひとまわり広げて、目の穴のふちをおおう（VERT で、少し手前へ出す）
    for (const q of E) if (q.name === 'FineLine') { const out = q.ids.map(shut).reduce((a, b) => (Math.abs(b[0]) > Math.abs(a[0]) ? b : a)); for (const i of q.ids) go(i, out); }   // 二重の線
  }
  g.setAttribute('_key_b', new THREE.BufferAttribute(kb, 3));
}

export async function loadFigure(url, { haregi = false } = {}) {
  const { scene, parser } = await again(() => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)), J = parser.json, X = J.extras, geo = {};
  scene.traverse((o) => { if (o.isMesh) geo[o.geometry.attributes._key_a ? 'face' : 'body'] = o.geometry; });
  closeEyes(X, geo.face);
  const eyes = await createImageBitmap(new Blob([await parser.getDependency('bufferView', J.images[0].bufferView)], { type: 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  return new Figure(X, geo, eyes, haregi);
}

const SKIN = /* glsl */ `
uniform sampler2D uBones;                    // 骨 1 本につき 3 画素：3×4 の行
uniform vec3 uOrigin;
uniform float uSize;
attribute vec4 _joints_a, _weights_a, _kind;
#ifdef FACE
attribute vec3 _key_a, _key_b;
uniform vec4 uFace;                          // まばたき、上下のまぶたの合わせ、目の向き x, y
uniform float uKey;
#else
attribute vec4 _joints_b, _weights_b;
#endif
vec4 r0, r1, r2;
void bone(float j, float w) {
  if (w <= 0.0) return;
  int i = int(j + 0.5) * 3;
  r0 += w * texelFetch(uBones, ivec2(i, 0), 0);
  r1 += w * texelFetch(uBones, ivec2(i + 1, 0), 0);
  r2 += w * texelFetch(uBones, ivec2(i + 2, 0), 0);
}
vec3 posed() {
  r0 = r1 = r2 = vec4(0.0);
  for (int k = 0; k < 4; k++) bone(_joints_a[k], _weights_a[k]);
  vec3 p = uOrigin + uSize * position;
#ifdef FACE
  int kind = int(_kind.x + 0.5);
  bool iris = kind == IRIS, white = kind == WHITE_L || kind == WHITE_R;
  p += (_key_a * (iris ? uFace.z : uFace.x) + _key_b * (iris ? uFace.w : white ? smoothstep(0.82, 1.0, uFace.y) : uFace.y)) * uKey;   // 白目が広がるのは、閉じきる直前だけ（瞳の前に出ないように）
#else
  if (_weights_b.x > 0.0) for (int k = 0; k < 4; k++) bone(_joints_b[k], _weights_b[k]);
#endif
  vec4 q = vec4(p, 1.0);
  return vec3(dot(r0, q), dot(r1, q), dot(r2, q));
}
vec3 turned(vec3 n) { return vec3(dot(cross(r1.xyz, r2.xyz), n), dot(cross(r2.xyz, r0.xyz), n), dot(cross(r0.xyz, r1.xyz), n)); }
`;

const VERT = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
${SKIN}
attribute vec4 _hull;
attribute vec2 _tone;
uniform float uPixel;                        // 1 m 先の 1 画素の大きさ（m）
uniform float uInkPx;                        // 線の太さ（画素）
uniform vec3 uSkip;                          // 影を読む場所のずらし（日の向き。世界の座標）
varying vec3 vP, vN, vTone;
varying vec2 vUv;
flat varying int vMat;
#ifdef NECK
varying vec4 vRest;                          // 立ち姿の場所と、首・胸の骨に付いている割合
#endif
void main() {
  vec3 p = posed();
  vMat = int(_kind.x + 0.5);
#ifdef NECK
  float own = 0.0;
  for (int k = 0; k < 4; k++) { int j = int(_joints_a[k] + 0.5); if (j == NECK || j == CHEST) own += _weights_a[k]; }
  vRest = vec4(uOrigin + uSize * position, own);
#endif
#ifdef FACE
  vUv = uv;
  if (vMat == LIDS && uFace.x < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }   // 目が開いているあいだ、まぶたは無い
#else
  vUv = vec2(0.0);
#endif
  vP = p;
  vN = turned(normal);
  vTone = vec3(_tone.x * 4.0, _kind.y / 255.0, 0.0);
#ifdef INK
  vec3 h = turned(_hull.xyz);
  float away = max(-(modelViewMatrix * vec4(p, 1.0)).z, 0.05);
  p += h / max(length(h), 1e-6) * min(uPixel * away * uInkPx, 0.006) * _hull.w;
  // 手を合わせると、手首の甲の側で面が折り重なる。そこの線は、肌の少し奥へ下げて、裏返った面が黒く出ないようにする
  vec3 rest = uOrigin + uSize * position;
  float crease = 1.0 - smoothstep(0.02, 0.055, distance(vec3(abs(rest.x), rest.yz), vec3(0.247, -0.029, 0.827)));
#endif
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  float near = _kind.z > 0.5 ? 0.0018 : 0.0;                 // 面にのせた細い線は、少しだけ手前に
#ifdef FACE
  if (vMat == IRIS) near = 0.0004;
  if (vMat == WHITE_L || vMat == WHITE_R) near = 0.0014 * smoothstep(0.82, 1.0, uFace.y);       // 閉じると肌の色になり、目の穴のふちの線をおおう
#endif
#ifdef INK
  near -= 0.005 * crease;
#endif
  gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 - near / max(-mvPosition.z, 0.05)), 1.0);
  vec4 worldPosition = modelMatrix * vec4(p, 1.0) + vec4(uSkip, 0.0);
  vec3 transformedNormal = normalMatrix * vN;
  #include <shadowmap_vertex>
}`;

const FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform sampler2D uMats, uEyes;
uniform vec3 uSun, uFaceSun, uInk, uBlush, uSunny, uShady;
uniform float uBody;                         // 服に当たる日の強さ（0.36）
#ifdef FACE
uniform vec4 uFace;
#endif
varying vec3 vP, vN, vTone;
varying vec2 vUv;
flat varying int vMat;
#ifdef NECK
varying vec4 vRest;
#endif
vec3 toLinear(vec3 c) { return mix(c / 12.92, pow(max((c + 0.055) / 1.055, vec3(0.0)), vec3(2.4)), step(0.04045, c)); }
vec3 toShown(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
float ss(float a, float b, float x) { return smoothstep(a, b, x); }
void main() {
  float open = getShadowMask();
#ifdef INK
  // 髪の線は、黒ではなく、こげ茶（毛束の内がわが見える所が、黒い穴にならないように）
  float mane = step(0.5, texelFetch(uMats, ivec2(4, vMat), 0).z) * step(texelFetch(uMats, ivec2(4, vMat), 0).z, 1.5);
  gl_FragColor = vec4(mix(uInk, vec3(0.040, 0.0145, 0.0085), mane), 0.0);
#else
  vec4 m0 = texelFetch(uMats, ivec2(0, vMat), 0), m4 = texelFetch(uMats, ivec2(4, vMat), 0);
  vec3 lit = m0.rgb;
  int img = int(m4.w + 0.5) - 1;
  if (img >= 0) {
    vec2 t = clamp(vUv, vec2(0.5 / 256.0), vec2(1.0 - 0.5 / 256.0));
    lit = texture2D(uEyes, vec2(t.x, (float(img) + t.y) / 3.0)).rgb;
  }
  vec3 a = lit, b = lit;
  vec3 n = vN / max(length(vN), 1e-6);
  if (!gl_FrontFacing) n = -n;
  float hair = max(dot(n, uSun), 0.0);
  if (m0.w > 0.5) {
    vec4 m1 = texelFetch(uMats, ivec2(1, vMat), 0), m2 = texelFetch(uMats, ivec2(2, vMat), 0);
    float L;
    if (m4.z < 0.5) L = uBody * hair;
    else if (m4.z < 1.5) L = hair;
    else L = max(dot(n, uFaceSun), 0.0);
    float base = (1.0 - m4.y) * 0.6 + vTone.x, v = L * m4.y + base, w = max(m4.x, 0.5 * fwidth(v)), w0 = max(m4.x, 0.5 * fwidth(base));
    a = mix(m1.rgb, lit, ss(m1.w - w, m1.w + w, v));
    b = mix(m1.rgb, lit, ss(m1.w - w0, m1.w + w0, base));
#ifdef NECK
    // 首：あごの影を、点ごとの濃さ（ぎざぎざになる）ではなく、なめらかな線で描く
    if (vMat == LIDS && vRest.w > 0.3 && vRest.z > 1.20 && abs(vRest.x) < 0.085) {
      float e = vRest.z - 1.3125 - 2.2 * vRest.x * vRest.x + 0.10 * vRest.x, k = ss(-max(0.0012, fwidth(e)), max(0.0012, fwidth(e)), e);
      a = mix(lit, m1.rgb, k); b = a;
    }
#endif
    if (m2.w > 0.5) { float g = ss(-1.55, -1.45, vTone.x); a = mix(m2.rgb, a, g); b = mix(m2.rgb, b, g); }
  }
  vec4 m3 = texelFetch(uMats, ivec2(3, vMat), 0);
  if (m3.w > 0.5) {
    float w = max(0.035, 0.5 * fwidth(hair)), k = ss(0.62 - w, 0.62 + w, hair);
    if (m3.w > 1.5) k *= ss(-0.16, -0.04, vTone.x);
    a = mix(a, m3.rgb, k);
  }
#ifdef FACE
  if (vMat == WHITE_L || vMat == WHITE_R) { vec3 skin = texelFetch(uMats, ivec2(0, LIDS), 0).rgb; float k = ss(0.30, 0.72, uFace.y); a = mix(a, skin, k); b = mix(b, skin, k); }   // 目を閉じると、白目の所も肌
#endif
  a = mix(a, a * uBlush, vTone.y);
  b = mix(b, b * uBlush, vTone.y);
  vec3 sun = min(pow(max(toShown(a), vec3(0.0)), vec3(0.86)) * uSunny, vec3(1.0)), dim = min(toShown(b) * uShady, vec3(1.0));
  gl_FragColor = vec4(toLinear(mix(dim, sun, ss(0.35, 0.65, open))), 0.0);      // アルファ 0 ＝ 仕上げの線（InkPass）を引かない印
#endif
}`;

const CAST_VERT = /* glsl */ `
${SKIN}
void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(posed(), 1.0); }`;

export class Figure {
  constructor(X, geo, eyes, haregi = false) {
    this.rig = X.rig;
    this.n = X.rig.names.length + 1;
    const table = () => {
      const a = new Float32Array(this.n * 12), t = new THREE.DataTexture(a, a.length / 4, 1, THREE.RGBAFormat, THREE.FloatType);
      t.minFilter = t.magFilter = THREE.NearestFilter;
      return [a, t];
    };
    [this.bones, this.boneTexture] = table();       // 目に見える姿（一人称では、頭が無い）
    [this.whole, this.wholeTexture] = table();      // 影と鏡の姿（いつも全身）
    const M = X.materials, m = new Float32Array(M.length * 5 * 4), put = (i, k, rgb, w) => m.set([...(rgb || [0, 0, 0]), w], (i * 5 + k) * 4);
    M.forEach((q, i) => {
      put(i, 0, q.lit, q.kind === 'toon' ? 1 : 0);
      put(i, 1, q.dark, q.at);
      put(i, 2, q.deep, q.deep ? 1 : 0);
      put(i, 3, q.sheen, q.sheen ? 1 + q.painted : 0);
      put(i, 4, [q.soft, q.light, SUN[q.sun]], q.image + 1);
    });
    const mats = new THREE.DataTexture(m, 5, M.length, THREE.RGBAFormat, THREE.FloatType);
    mats.minFilter = mats.magFilter = THREE.NearestFilter;
    mats.needsUpdate = true;
    const eye = new THREE.Texture(eyes);
    eye.colorSpace = THREE.SRGBColorSpace;
    eye.flipY = false;
    eye.minFilter = THREE.LinearFilter;
    eye.generateMipmaps = false;
    eye.needsUpdate = true;
    const v = (x) => ({ value: x }), lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    this.uniforms = {
      uBones: v(this.boneTexture), uOrigin: v(new THREE.Vector3(...X.origin)), uSize: v(X.size), uKey: v(X.key), uFace: v(new THREE.Vector4()), uMats: v(mats), uEyes: v(eye),
      uInk: v(new THREE.Vector3(...X.ink)), uBlush: v(new THREE.Vector3(lin(255), lin(214), lin(205))), uBody: v(0.36), uPixel: v(0.001), uInkPx: v(1.5),
      uSun: v(new THREE.Vector3(0, -1, 0)), uFaceSun: v(new THREE.Vector3(0, -1, 0)), uSkip: v(new THREE.Vector3()),
      uSunny: v(new THREE.Vector3(1.03, 1.0, 0.955)), uShady: v(new THREE.Vector3(0.73, 0.775, 0.95)),
    };
    const body = geo.body, worn = haregi ? undress(X, body) : { index: body.index, groups: X.groups }, [g0, g1, g2, g3, g4] = worn.groups;
    this.haregi = haregi;
    this.skin = M.find((q) => q.name === 'Skin').lit;
    const part = (a, n) => { const g = new THREE.BufferGeometry(); g.index = worn.index; Object.assign(g.attributes, body.attributes); g.setDrawRange(a * 3, n * 3); return g; };
    const defines = { IRIS: M.findIndex((q) => q.name === 'Iris'), LIDS: M.findIndex((q) => q.name === 'Skin'), WHITE_L: M.findIndex((q) => q.name === 'EyeWhiteL'), WHITE_R: M.findIndex((q) => q.name === 'EyeWhiteR') };
    const mat = (name, more, extra = {}) => {
      const x = new THREE.ShaderMaterial({ name, vertexShader: VERT, fragmentShader: FRAG, lights: true, uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.lights), defines: { ...defines, ...more }, ...extra });
      Object.assign(x.uniforms, this.uniforms);
      return x;
    };
    // 影：全身の骨で
    const cast = (more) => new THREE.ShaderMaterial({ name: 'shiori-cast', vertexShader: CAST_VERT, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', uniforms: { ...this.uniforms, uBones: v(this.wholeTexture) }, defines: { ...defines, ...more }, side: THREE.DoubleSide });
    this.group = new THREE.Group();
    this.group.name = 'Shiori';
    this.group.rotation.x = -Math.PI / 2;           // Blender（上が Z、前が -Y）→ three（上が Y、前が +Z）
    const mesh = (name, g, m, shadow) => {
      const o = new THREE.Mesh(g, m);
      o.name = name;
      o.frustumCulled = false;
      o.receiveShadow = true;
      o.castShadow = !!shadow;
      if (shadow) o.customDepthMaterial = shadow;
      this.group.add(o);
      return o;
    };
    const B = mesh('body', part(0, g0 + g1 + g2 + g3), mat('shiori', haregi ? { NECK: X.rig.names.indexOf('neck'), CHEST: X.rig.names.indexOf('chest') } : {}, { side: THREE.DoubleSide }), cast({}));
    const Fa = mesh('face', geo.face, mat('shiori-face', { FACE: 1 }, { side: THREE.DoubleSide }));
    const K = mesh('ink', part(g0 + g1, g2 + g3 + g4), mat('shiori-ink', { INK: 1 }, { side: THREE.BackSide }));
    this.triangles = g0 + g1 + g2 + g3 + geo.face.index.count / 3 + g2 + g3 + g4;
    this.heads = X.rig.names.map((k, j) => (/^(head|hair|bang|neck)/.test(k) ? j : -1)).filter((j) => j >= 0);
    // 軽くする：影は粗い形で落とす。一人称では、つぶして消している頭と髪（三角形の 9 割）を、はじめから並べない
    const A = body.attributes, P = A.position, n = P.count, lead = new Uint16Array(n), head = new Uint8Array(X.rig.names.length + 1), all = worn.index.array; for (const j of this.heads) head[j] = 1;
    for (let i = 0; i < n; i++) { let m = 0; for (let k = 1; k < 4; k++) if (A._weights_a.getComponent(i, k) > A._weights_a.getComponent(i, m)) m = k; lead[i] = Math.round(A._joints_a.getComponent(i, m)); }
    const own = (g) => { const out = [], R = g.drawRange; for (let t = R.start; t < R.start + R.count; t += 3) if (!(head[lead[all[t]]] && head[lead[all[t + 1]]] && head[lead[all[t + 2]]])) out.push(all[t], all[t + 1], all[t + 2]); const o = coarseGeometry(g, new THREE.BufferAttribute(new Uint32Array(out), 1)); return o; };
    this.looks = { face: Fa, list: [B, K].map((o) => ({ o, full: o.geometry, own: own(o.geometry) })) };
    this.group.add(shadowTwin(B, coarseGeometry(B.geometry, coarse(all.subarray(0, (g0 + g1 + g2 + g3) * 3), n, (i) => [X.origin[0] + X.size * P.getX(i), X.origin[1] + X.size * P.getY(i), X.origin[2] + X.size * P.getZ(i)], 0.016, (i) => lead[i]))));
  }

  /** D：骨の行列、face：[まばたき, 合わせ, 目 x, 目 y]、headless：頭と髪を消す（一人称）。at：つぶす先（首の付け根。Blender の座標） */
  update(D, face, headless = false, at = [0, 0, 0]) {
    this.whole.set(D);
    this.wholeTexture.needsUpdate = true;
    this.bones.set(D);
    if (headless) for (const j of this.heads) for (let k = 0; k < 3; k++) { const o = j * 12 + k * 4; this.bones[o] = this.bones[o + 1] = this.bones[o + 2] = 0; this.bones[o + 3] = at[k]; }
    this.boneTexture.needsUpdate = true;
    if (this.headless !== headless) { this.headless = headless; this.looks.face.visible = !headless; for (const q of this.looks.list) q.o.geometry = headless ? q.own : q.full; }
    this.uniforms.uFace.value.set(...face);
  }

  /** sun：日のほうを向く単位ベクトル（three の座標）、camera と画面の高さ（画素）から、線の太さと顔の光を決める */
  light(sun, camera, height, inkPx = 1.5) {
    const U = this.uniforms, B = (v, o) => o.set(v.x, -v.z, v.y);
    U.uPixel.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / Math.max(height, 1);
    U.uInkPx.value = inkPx;
    B(sun, U.uSun.value);
    U.uSkip.value.copy(sun).multiplyScalar(0.75);
    // 顔の光：カメラの側へ寄せる（鼻やまぶたの影は、絵として正面の光で描いてあるため）
    const back = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2), f = sun.clone().multiplyScalar(0.45).addScaledVector(back, 0.55);
    f.y += 0.12;
    B(f.normalize(), U.uFaceSun.value);
  }
}

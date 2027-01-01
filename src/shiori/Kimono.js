// シオリの晴れ着（振袖）。型紙から、その場で組み立てる（3D データのファイルは要らない）。
// 座標はシオリの立ち姿と同じ Blender の向き（前が -Y、本人の左が +X、上が +Z、m）。
//   胴・衿・帯  立ち姿の形を、背骨の骨で曲げる
//   すそ        脚の骨から、高さごとの輪を毎コマ作る（右前：本人の左の身ごろが上）
//   袖          腕の線から下がる布。位置ベースの計算で、振れて、体に当たる
//   帯結び・草履・髪飾り  骨にそのまま付ける
// 塗りは figure.js のシオリと同じ考え方：場面の影の地図で日なた／日陰を決め、顔の光で 2 段に塗り、線は自分で持つ（アルファ 0）。
import * as THREE from 'three';
import { add, sub, scale, cross, dot, len, unit, mulV, lerp3, clamp, ss } from './m3.js';
import { fabric, COLOR } from './haregi.js';

const RAD = Math.PI / 180, TAU = Math.PI * 2;
const hex = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };

/** 表 [[x, …], …]（x は小さい順）を、行き過ぎない曲線で読む */
function table(rows) {
  const n = rows.length, K = rows[0].length - 1, M = rows.map(() => new Array(K).fill(0)), d = (i, k) => (rows[i + 1][k + 1] - rows[i][k + 1]) / (rows[i + 1][0] - rows[i][0]);
  for (let k = 0; k < K; k++) for (let i = 0; i < n; i++) { if (i === 0) M[i][k] = d(0, k); else if (i === n - 1) M[i][k] = d(n - 2, k); else { const a = d(i - 1, k), b = d(i, k); M[i][k] = a * b <= 0 ? 0 : (2 * a * b) / (a + b); } }
  return (x, out = []) => {
    let i = 0; while (i < n - 2 && x > rows[i + 1][0]) i++;
    const h = rows[i + 1][0] - rows[i][0], u = clamp((x - rows[i][0]) / h, 0, 1), u2 = u * u, u3 = u2 * u;
    for (let k = 0; k < K; k++) out[k] = (2 * u3 - 3 * u2 + 1) * rows[i][k + 1] + (u3 - 2 * u2 + u) * h * M[i][k] + (3 * u2 - 2 * u3) * rows[i + 1][k + 1] + (u3 - u2) * h * M[i + 1][k];
    return out;
  };
}
// 高さ → [横の半分, 前, 後ろ, 角ばり]
const BODY = table([[0.94, 0.130, -0.112, 0.104, 2.2], [1.00, 0.118, -0.110, 0.088, 2.25], [1.06, 0.110, -0.109, 0.079, 2.3], [1.12, 0.109, -0.111, 0.080, 2.4], [1.16, 0.112, -0.112, 0.085, 2.45], [1.20, 0.117, -0.104, 0.088, 2.45], [1.24, 0.121, -0.088, 0.085, 2.35], [1.27, 0.112, -0.070, 0.077, 2.2], [1.29, 0.089, -0.057, 0.070, 2.1], [1.305, 0.067, -0.047, 0.063, 2.0], [1.325, 0.053, -0.038, 0.055, 2.0]]);
const SKIRT = table([[0.02, 0.113, -0.092, 0.094, 2.1], [0.14, 0.114, -0.088, 0.091, 2.1], [0.30, 0.119, -0.088, 0.092, 2.1], [0.44, 0.124, -0.090, 0.095, 2.1], [0.60, 0.130, -0.097, 0.101, 2.12], [0.75, 0.135, -0.106, 0.110, 2.15], [0.85, 0.136, -0.112, 0.113, 2.2], [0.93, 0.132, -0.114, 0.108, 2.2], [1.00, 0.120, -0.112, 0.090, 2.25], [1.06, 0.112, -0.110, 0.081, 2.3]]);
const MID = -0.004, pw = (v, e) => Math.sign(v) * Math.abs(v) ** e;
const ring = (T) => (th, z, off = 0) => { const [a, f, b, p] = T(z), c = Math.cos(th), s = Math.sin(th), e = 2 / p; return [(a + off) * pw(c, e), MID + (s < 0 ? MID - f + off : b - MID + off) * pw(s, e), z]; };
const body = ring(BODY), skirt = ring(SKIRT);
function surf(fn, th, z, off = 0) { const h = 2e-3, A = sub(fn(th + h, z, off), fn(th - h, z, off)), B = sub(fn(th, z + h, off), fn(th, z - h, off)); return [fn(th, z, off), unit(cross(A, B)), scale(A, 0.5 / h), scale(B, 0.5 / h)]; }

// ---------------------------------------------------------------- 材質
const VERT = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
uniform float uPixel, uInkPx;
uniform vec3 uSkip;
varying vec3 vN, vTint;
varying vec2 vUv;
attribute vec3 tint;
void main() {
  vec3 p = position, n = normal / max(length(normal), 1e-6), w = mat3(modelMatrix) * n;
  vN = vec3(w.x, -w.z, w.y);
  vUv = uv;
  vTint = tint;
#ifdef INK
  float away = max(-(modelViewMatrix * vec4(p, 1.0)).z, 0.05);
  p += n * min(uPixel * away * uInkPx, 0.006);
#endif
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
#ifdef INK
  mvPosition.xyz *= 1.0 + 0.005 / max(-mvPosition.z, 0.05);      // 線は 5 mm 奥へ。布が鋭く折れた所で、線の面が表へ突き抜けて、黒い切れこみにならないように
#endif
  gl_Position = projectionMatrix * mvPosition;
  vec4 worldPosition = modelMatrix * vec4(p, 1.0) + vec4(uSkip, 0.0);
  vec3 transformedNormal = normalMatrix * n;
  #include <shadowmap_vertex>
}`;
const FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform vec3 uInk, uFaceSun, uSunny, uShady, uShade;
uniform float uAt;
#ifdef MAP
uniform sampler2D map;
#endif
varying vec3 vN, vTint;
varying vec2 vUv;
vec3 toLinear(vec3 c) { return mix(c / 12.92, pow(max((c + 0.055) / 1.055, vec3(0.0)), vec3(2.4)), step(0.04045, c)); }
vec3 toShown(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
#ifdef INK
  gl_FragColor = vec4(uInk, 0.0);
#else
  float open = getShadowMask();
  vec3 n = vN / max(length(vN), 1e-6);
  if (!gl_FrontFacing) n = -n;
  vec3 lit = vTint;
  #ifdef MAP
  lit *= texture2D(map, vUv).rgb;
  #endif
  float L = dot(n, uFaceSun), w = max(0.03, 0.5 * fwidth(L));
  vec3 c = mix(lit * uShade, lit, smoothstep(uAt - w, uAt + w, L));
  vec3 sun = min(pow(max(toShown(c), vec3(0.0)), vec3(0.86)) * uSunny, vec3(0.94)), dim = min(toShown(c) * uShady, vec3(1.0));
  gl_FragColor = vec4(toLinear(mix(dim, sun, smoothstep(0.35, 0.65, open))), 0.0);
#endif
}`;

// ---------------------------------------------------------------- 形の入れ物
/** 点・面・uv・色をためる */
class Part {
  constructor() { this.P = []; this.I = []; this.U = []; this.C = []; }
  get n() { return this.P.length; }
  /** nu × nv の点の並び。at(i, j) → { p, uv, c }。面は外から見て左まわり */
  grid(nu, nv, at, { wrapU = false, wrapV = false, flip = false } = {}) {
    const o = this.n;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = at(i, j); this.P.push(q.p); this.U.push(q.uv || [0, 0]); this.C.push(q.c || [1, 1, 1]); }
    for (let i = 0; i < (wrapU ? nu : nu - 1); i++) for (let j = 0; j < (wrapV ? nv : nv - 1); j++) {
      const a = o + i * nv + j, b = o + ((i + 1) % nu) * nv + j, c = o + ((i + 1) % nu) * nv + (j + 1) % nv, d = o + i * nv + (j + 1) % nv;
      flip ? this.I.push(a, c, b, a, d, c) : this.I.push(a, b, c, a, c, d);
    }
    return this;
  }
  /** 閉じた形の、面の向きを外へそろえる（体積で見る） */
  outward(from = 0) {
    let v = 0; for (let t = from; t < this.I.length; t += 3) { const a = this.P[this.I[t]], b = this.P[this.I[t + 1]], c = this.P[this.I[t + 2]]; v += dot(a, cross(b, c)); }
    if (v < 0) for (let t = from; t < this.I.length; t += 3) { const q = this.I[t + 1]; this.I[t + 1] = this.I[t + 2]; this.I[t + 2] = q; }
    return this;
  }
  /** 線 path に沿った、だ円の管。両端は閉じる */
  tube(path, r, { sides = 8, flat = 1, up = [0, 0, 1], closed = false, color = () => [1, 1, 1], cap = true } = {}) {
    const from = this.I.length, n = path.length, R = (i) => (typeof r === 'function' ? r(i / (n - 1)) : r);
    const fr = path.map((p, i) => { const a = path[closed ? (i + n - 1) % n : Math.max(i - 1, 0)], b = path[closed ? (i + 1) % n : Math.min(i + 1, n - 1)], t = unit(sub(b, a)), u = typeof up === 'function' ? up(i) : up, s = unit(cross(t, u)); return [s, cross(s, t)]; });
    this.grid(n, sides, (i, j) => { const a = (j / sides) * TAU, [s, u] = fr[i], k = R(i); return { p: add(path[i], add(scale(s, Math.cos(a) * k), scale(u, Math.sin(a) * k * flat))), c: color(i / (n - 1), j) }; }, { wrapV: true, wrapU: closed });
    if (!closed && cap) for (const e of [0, n - 1]) { const o = this.n, base = o - (e ? sides : sides * n); this.P.push(path[e]); this.U.push([0, 0]); this.C.push(color(e ? 1 : 0, 0)); const b0 = this.n - 1 - (e ? 1 : 0); void base; void b0; }
    if (!closed && cap) { const c1 = this.n - 1, c0 = c1 - 1, o = c0 - n * sides; for (let j = 0; j < sides; j++) { const k = (j + 1) % sides; this.I.push(c0, o + k, o + j, c1, o + (n - 1) * sides + j, o + (n - 1) * sides + k); } }
    return this.outward(from);
  }
  /** だ円の玉（角ばりつき） */
  ball(c, [rx, ry, rz], { nu = 16, nv = 10, e = 1, color = [1, 1, 1], R = null, uv = null } = {}) {
    const from = this.I.length;
    this.grid(nu, nv, (i, j) => { const a = (i / nu) * TAU, b = -Math.PI / 2 + (j / (nv - 1)) * Math.PI; let q = [rx * pw(Math.cos(b), e) * pw(Math.cos(a), e), ry * pw(Math.cos(b), e) * pw(Math.sin(a), e), rz * pw(Math.sin(b), e)]; if (R) q = mulV(R, q); return { p: add(c, q), c: color, uv: uv ? uv(i / nu, j / (nv - 1)) : [0, 0] }; }, { wrapU: true });
    return this.outward(from);
  }
  /** 平たい輪郭 Q（[x, z] の並び）を、厚み t で y のほうへ押し出した板 */
  plate(Q, y, t, color, move = (p) => p) {
    const from = this.I.length, n = Q.length, o = this.n;
    for (const s of [0, 1]) for (const [x, z] of Q) { this.P.push(move([x, y + s * t, z])); this.U.push([0, 0]); this.C.push(color); }
    const tri = THREE.ShapeUtils.triangulateShape(Q.map(([x, z]) => new THREE.Vector2(x, z)), []);
    for (const [a, b, c] of tri) this.I.push(o + a, o + b, o + c, o + n + a, o + n + c, o + n + b);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.I.push(o + i, o + n + i, o + j, o + j, o + n + i, o + n + j); }
    // 表と裏で向きが逆なので、面ごとに外へそろえる
    return this.outward(from);
  }
}

/** 同じ場所の点どうしで、法線をそろえる組 */
function weld(P, tol = 2e4) { const m = new Map(), id = new Int32Array(P.length); P.forEach((p, i) => { const k = p.map((v) => Math.round(v * tol)).join(','); if (!m.has(k)) m.set(k, m.size); id[i] = m.get(k); }); return [id, m.size]; }
function normals(pos, index, id, count, out, acc) {
  acc.fill(0);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const p = id[index[t]] * 3, q = id[index[t + 1]] * 3, r = id[index[t + 2]] * 3; acc[p] += x; acc[p + 1] += y; acc[p + 2] += z; acc[q] += x; acc[q + 1] += y; acc[q + 2] += z; acc[r] += x; acc[r + 1] += y; acc[r + 2] += z;
  }
  void count;
  for (let i = 0; i < id.length; i++) { const k = id[i] * 3, l = Math.hypot(acc[k], acc[k + 1], acc[k + 2]) || 1; out[i * 3] = acc[k] / l; out[i * 3 + 1] = acc[k + 1] / l; out[i * 3 + 2] = acc[k + 2] / l; }
}
function geometry(part) {
  const g = new THREE.BufferGeometry(), n = part.n, pos = new Float32Array(part.P.flat()), nor = new Float32Array(n * 3), index = n > 65535 ? new Uint32Array(part.I) : new Uint16Array(part.I);
  const [id, count] = weld(part.P), acc = new Float32Array(count * 3);
  normals(pos, index, id, count, nor, acc);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(part.U.flat()), 2)); g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(part.C.flat()), 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.userData = { id, count, acc };
  return g;
}

// ---------------------------------------------------------------- 晴れ着
export class Kimono {
  /** figure：シオリの形（光の値を分け合う）、body：骨、detail：生地の細かさ（スマホでは 0.5）。
   *  lite：計算の遅い端末のための、軽い着付け（袖の網目を描くときに細かくしない・揺れの計算を粗く・見えていない所は、ときどきしか動かさない）。core/pace.js が決める */
  constructor(figure, bones, { detail = 1, lite = false } = {}) {
    this.f = figure; this.b = bones; this.lite = lite; this.turn = 0;
    const cloth = fabric(detail), tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; return t; };
    const U = figure.uniforms, mat = (o = {}) => {
      const m = new THREE.ShaderMaterial({ name: 'haregi', vertexShader: VERT, fragmentShader: FRAG, lights: true, side: o.side ?? THREE.FrontSide, defines: { ...(o.map ? { MAP: 1 } : {}), ...(o.ink ? { INK: 1 } : {}) }, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), uShade: { value: new THREE.Vector3(...(o.shade || [0.50, 0.46, 0.60])) }, uAt: { value: o.at ?? 0.10 }, map: { value: o.map || null } } });
      for (const k of ['uPixel', 'uInkPx', 'uSkip', 'uInk', 'uFaceSun', 'uSunny', 'uShady']) m.uniforms[k] = U[k];
      return m;
    };
    this.mats = { plain: mat(), skin: mat({ shade: [1, 1, 1], side: THREE.DoubleSide }), inside: mat({ side: THREE.BackSide }), ink: mat({ ink: true, side: THREE.BackSide }), sleeve: mat({ map: tex(cloth.sleeve) }), lower: mat({ map: tex(cloth.lower) }), torso: mat({ map: tex(cloth.torso) }), obi: mat({ map: tex(cloth.obi) }) };
    this.group = new THREE.Group(); this.group.name = 'Haregi';
    figure.group.add(this.group);
    this.bent = []; this.rigid = [];
    this.torso(); this.collars(); this.obi(); this.bow(); this.feet(); this.flower();
    this.lower = new Lower(this); this.arms = ['L', 'R'].map((s) => new ArmTube(this, s)); this.sleeves = ['L', 'R'].map((s) => new Sleeve(this, s));
  }

  /** 形を場面に置く（面と、うしろに回す線の 2 枚） */
  show(g, m, parent = this.group, { inside = null, ink = true } = {}) {
    const make = (mt, shadow) => { const o = new THREE.Mesh(g, mt); o.frustumCulled = false; o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o; };
    const a = make(m, true);
    if (inside) { const i = make(inside, false); i.name = 'inside'; }
    if (ink) make(this.mats.ink, false);
    return a;
  }

  /** 背骨の骨で曲げる形。w(p) → { 骨の名前: 重み } */
  bend(part, m, w, opt) {
    const g = geometry(part), n = part.n, J = new Int32Array(n * 3), W = new Float32Array(n * 3);
    part.P.forEach((p, i) => { const q = Object.entries(w(p)).filter((e) => e[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 3), s = q.reduce((a, e) => a + e[1], 0); q.forEach(([k, v], j) => { J[i * 3 + j] = this.b.i[k] * 12; W[i * 3 + j] = v / s; }); });
    this.bent.push({ g, n, J, W, P: g.attributes.position.array.slice(), N: g.attributes.normal.array.slice() });
    this.show(g, m, this.group, opt);
  }
  spine(p) { const [x, , z] = p, c = ss(1.09, 1.20, z), h = 1 - ss(0.98, 1.08, z), a = 0.55 * ss(0.085, 0.125, Math.abs(x)) * ss(1.17, 1.25, z); return { hips: h, spine: Math.max(1 - c - h, 0), chest: c * (1 - a), [x > 0 ? 'shoulder.L' : 'shoulder.R']: c * a }; }
  attach(bone) { const g = new THREE.Group(); g.matrixAutoUpdate = false; this.group.add(g); this.rigid.push({ g, j: this.b.i[bone] * 12 }); return g; }

  // ---------------- 胴
  /** 衿の上の端が通る道。t 0 ＝ 首のうしろ、1 ＝ 帯の中 → [角度, 高さ] */
  way(t) {
    if (!this.path) {
      const fromX = (x, z) => { const [a, , , p] = BODY(z); return -Math.acos(clamp((Math.abs(x) / a) ** (p / 2), 0, 1)); };
      this.path = [[90, 1.322], [58, 1.322], [25, 1.320], [-6, 1.315]].map(([d, z]) => [d * RAD, z]);
      for (const [x, z] of [[0.052, 1.303], [0.031, 1.287], [0.0001, 1.262], [-0.028, 1.232], [-0.053, 1.199], [-0.074, 1.165], [-0.090, 1.120]]) { const f = fromX(x, z); this.path.push([x >= 0 ? f : -Math.PI - f, z]); }
    }
    const W = this.path, s = t * (W.length - 1), i = Math.min(Math.floor(s), W.length - 2), f = s - i, g = (k) => W[clamp(k, 0, W.length - 1)];
    return [0, 1].map((k) => { const [a, b, d, e] = [g(i - 1)[k], g(i)[k], g(i + 1)[k], g(i + 2)[k]]; return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a))); });
  }
  torso() {
    const q = new Part(), nu = 72, nv = 22, line = Array.from({ length: 121 }, (_, i) => this.way((i / 120) * 0.62));
    // 上の端は、衿の線の少し下まで（左右対称に見る）
    const top = (th) => { const d = Math.atan2(Math.sin(th), Math.abs(Math.cos(th))); let z = 1.2; for (let i = 0; i + 1 < line.length; i++) if ((line[i][0] - d) * (line[i + 1][0] - d) <= 0) { z = Math.min(line[i][1], line[i + 1][1]); break; } return Math.max(z, 1.262) - 0.014; };
    q.grid(nu + 1, nv, (i, j) => {
      const u = i / nu, th = (u - 0.5) * TAU - Math.PI / 2, k = j / (nv - 1), z = 0.985 + (top(th) - 0.985) * (1 - (1 - k) ** 1.25);
      return { p: body(th, z, 0.002), uv: [u, clamp((z - 0.96) / 0.36, 0, 1)] };
    });
    this.bend(q, this.mats.torso, (p) => this.spine(p));
  }

  /** 衿。前の右端 → 首のうしろ → 前の左端へ、ひと続きの帯。本人の左（t > 0）が上に重なる */
  collars() {
    const N = 52, cols = [], at = (t) => this.way(t);
    for (let i = -N; i <= N; i++) {
      const t = Math.abs(i) / N, m = i < 0 ? -1 : 1, flip = (v) => [v[0] * m, v[1], v[2]];
      let [th, z] = at(t); const [a0, b0] = at(Math.max(t - 0.01, 0)), [a1, b1] = at(Math.min(t + 0.01, 1)), T0 = unit(sub(body(a1, b1), body(a0, b0)));
      const [p, n] = surf(body, th, z); let O = unit(cross(n, T0)); if (O[2] > 0 && t < 0.3) O = scale(O, -1);
      const row = [[0, flip(p), flip(n)]], h = 0.004;
      for (let w = h; w < 0.088; w += h) { const [, , A, B] = surf(body, th, z), aa = dot(A, A), ab = dot(A, B), bb = dot(B, B), oa = dot(O, A), ob = dot(O, B), dt = aa * bb - ab * ab; th += h * (oa * bb - ob * ab) / dt; z += h * (ob * aa - oa * ab) / dt; const [p2, n2] = surf(body, th, z); O = unit(sub(O, scale(n2, dot(O, n2)))); row.push([w, flip(p2), flip(n2)]); }
      cols.push({ t, m, row });
    }
    const read = (c, w, lift) => { const s = clamp(w / 0.004, 0, c.row.length - 1.001), i = Math.floor(s), f = s - i, a = c.row[i], b = c.row[i + 1], p = lerp3(a[1], b[1], f); return add(p, scale(unit(lerp3(a[2], b[2], f)), lift - 0.034 * ss(1.176, 1.158, p[2]))); };   // 帯の中では、胴に沿って下にもぐる
    const over = (c) => (c.m > 0 ? 0.010 * ss(0.30, 0.50, c.t) : 0);
    const band = (w0, w1, lift, color, thick = 0.0035) => {
      const q = new Part(), K = 7, col = hex(color), W1 = typeof w1 === 'function' ? w1 : () => w1;
      q.grid(cols.length, K + 2, (i, j) => {
        const c = cols[i], a = w0, b = W1(c.t), e = over(c) + lift;
        if (j >= K) return { p: read(c, j === K ? b : a, e - thick), c: col };
        const s = j / (K - 1), r = Math.min(s, 1 - s) * (b - a) < 0.002 ? 0.0012 : 0;
        return { p: read(c, a + (b - a) * s, e - r), c: col };
      }, { wrapV: true });
      this.bend(q.outward(), this.mats.plain, (p) => this.spine(p));
    };
    band(0, 0.021, 0.0055, COLOR.collar);
    band(0.018, 0.0255, 0.0075, COLOR.accent, 0.003);
    band(0.0228, 0.0295, 0.0092, 0xf0c65c, 0.003);
    band(0.0268, (t) => 0.061 + 0.016 * ss(0.25, 0.75, t), 0.0120, COLOR.base, 0.005);
    // 衿の内がわ：首のまわりに見える、半衿の裏（うしろと横だけ）
    const inner = new Part(), back = cols.filter((c) => c.t < 0.46), white = hex(0xf3ead9), dim = hex(0xcfc3b6);
    inner.grid(back.length, 5, (i, j) => { const c = back[i], [, p, n] = c.row[0], k = j / 4, e = add(p, scale(n, 0.004 - 0.006 * k)); return { p: [e[0] * (1 - 0.10 * k * k), MID + (e[1] - MID) * (1 - 0.10 * k * k), e[2] - 0.062 * k], c: k < 0.5 ? white : dim }; });
    const I = inner.I, P = inner.P, mid = P[I[0]], f = cross(sub(P[I[1]], mid), sub(P[I[2]], mid)); if (dot(f, [mid[0], mid[1] - MID, 0]) > 0) for (let t = 0; t < I.length; t += 3) { const w = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = w; }
    this.bend(inner, this.mats.plain, (p) => this.spine(p), { ink: false });
    const chest = new Part(), skin = this.f.skin;
    chest.grid(25, 8, (i, j) => { const th = (-178 + 176 * (i / 24)) * RAD, k = j / 7, o = body(th, 1.272 - 0.09 * k, -0.006), r = ss(0, 0.45, k), n = [0.043 * Math.cos(th), 0.012 + 0.032 * Math.sin(th), 1.268 - 0.02 * k]; return { p: [n[0] + (o[0] - n[0]) * r, n[1] + (o[1] - n[1]) * r, n[2] + (o[2] - n[2]) * r], c: skin }; });
    this.bend(chest, this.mats.skin, (p) => ({ chest: 1 - 0.3 * ss(1.24, 1.27, p[2]), neck: 0.3 * ss(1.24, 1.27, p[2]) }), { ink: false });
  }

  // ---------------- 帯・おはしょり
  obi() {
    const sag = (th) => -0.007 * Math.max(-Math.sin(th), 0);
    const belt = (z0, z1, off, mid, m, color, uvAt, n = 7, fn = body, slant = sag) => {
      const q = new Part(), nu = 72;
      q.grid(nu + 1, n + 2, (i, j) => {
        const u = i / nu, th = (u - 0.5) * TAU - Math.PI / 2, d = slant(th);
        if (j >= n) { const z = j === n ? z1 : z0; return { p: fn(th, z + d, off - 0.012), uv: uvAt(u, j === n ? 1 : 0), c: color }; }
        const k = j / (n - 1), e = Math.min(k, 1 - k) < 0.02 ? -0.003 : mid * Math.sin(Math.PI * k);
        return { p: fn(th, z0 + (z1 - z0) * k + d, off + e), uv: uvAt(u, k), c: color };
      }, { wrapV: true });
      this.bend(q.outward(), m, (p) => this.spine(p));
    };
    belt(1.020, 1.172, 0.019, 0.004, this.mats.obi, [1, 1, 1], (u, k) => [u, k]);
    belt(0.944, 1.024, 0.014, 0.003, this.mats.plain, hex(COLOR.base), () => [0, 0], 5, skirt, (th) => -0.006 * Math.max(-Math.sin(th), 0) + 0.006 * Math.cos(th));
    // 帯揚げ：帯の上の縁からのぞく、やわらかい布
    const up = new Part(), pink = hex(0xf08a92), deep = hex(0xe2646f), path = (n, a0, a1, f) => Array.from({ length: n }, (_, i) => f((a0 + (a1 - a0) * (i / (n - 1))) * RAD, i / (n - 1)));
    up.tube(path(46, -215, 35, (th, k) => body(th, 1.177 + sag(th) - 0.010 * (1 - Math.abs(2 * k - 1)) ** 2, 0.011)), (k) => 0.0125 * (0.75 + 0.35 * Math.sin(k * Math.PI)) * (1 + 0.10 * Math.sin(k * 60)), { flat: 0.95, color: (k, j) => (j % 4 === 1 ? deep : pink) });
    for (const s of [-1, 1]) up.ball([s * 0.017, body(-Math.PI / 2, 1.168, 0.021)[1], 1.169], [0.020, 0.010, 0.0115], { color: pink });
    up.ball([0, body(-Math.PI / 2, 1.168, 0.026)[1], 1.168], [0.0085, 0.009, 0.0125], { color: deep });
    // 帯締め：朱と白と金の組ひも。前に、栞の形の帯留め
    const cord = [hex(0xd8352c), hex(0xfff4e2), hex(0xd8352c), hex(0xf0c65c)], zc = 1.094;
    up.tube(path(73, -180, 180, (th) => body(th, zc + sag(th), 0.027)).slice(0, 72), 0.0058, { closed: true, sides: 8, color: (k, j) => cord[(Math.round(k * 72) + j) % 4] });
    const y = body(-Math.PI / 2, zc, 0.034)[1] - 0.004, gold = hex(0xf2c04c), pale = hex(0xffe7a6);
    const mark = (w, h, yy, t, c) => up.plate([[-w, h], [-w, -h], [0, -h + w * 0.75], [w, -h], [w, h]], yy, t, c, (p) => [p[0], p[1], p[2] + zc - 0.007]);
    mark(0.0150, 0.0235, y, 0.007, gold); mark(0.0105, 0.0180, y - 0.0016, 0.003, pale); up.ball([0, y - 0.002, zc + 0.004], [0.0034, 0.002, 0.0034], { color: hex(0xd8352c), nu: 10, nv: 6 });
    this.bend(up, this.mats.plain, (p) => this.spine(p));
  }

  /** 帯結び（文庫）。背中に付ける */
  bow() {
    const g = this.attach('spine'), q = new Part(), Y = body(Math.PI / 2, 1.10, 0.020)[1];
    for (const s of [-1, 1]) {
      const from = q.I.length, nx = 12, na = 22;
      q.grid(nx, na, (i, j) => {
        const k = i / (nx - 1), a = (j / na) * TAU, x = s * (0.010 + 0.175 * k), end = Math.sqrt(Math.max(1 - Math.max((k - 0.86) / 0.14, 0) ** 2, 0.0004));
        const h = (0.030 + 0.062 * ss(0, 0.55, k)) * end, t = (0.014 + 0.018 * ss(0, 0.5, k)) * end, z = 1.128 - 0.040 * k * k, e = 0.85;
        return { p: [x, Y + 0.030 + 0.006 * Math.sin(k * 3) + t * pw(Math.cos(a), e), z + h * pw(Math.sin(a), e) * (Math.sin(a) < 0 ? 1.12 : 1)], uv: [0.5 + s * k * 0.16, 0.5 + 0.48 * Math.sin(a)] };
      }, { wrapV: true });
      q.outward(from);
      // たれ
      const f2 = q.I.length; q.grid(8, 6, (i, j) => { const k = i / 7, w = 0.046 + 0.018 * k, c = s * (0.030 + 0.030 * k), P = [[-w, 0], [w, 0], [w, 0.006], [0, 0.010], [-w, 0.006], [-w, 0.003]][j]; return { p: [c + P[0], Y + 0.016 + P[1] + 0.012 * Math.sin(k * 2.4), 1.10 - 0.225 * k - (i === 7 ? 0.022 * (P[0] * s > 0 ? 0 : 1) : 0)], uv: [0.3 + s * 0.1 + P[0], 0.1 + 0.8 * k] }; }, { wrapV: true }); q.outward(f2);
    }
    q.ball([0, Y + 0.040, 1.122], [0.030, 0.030, 0.050], { e: 0.7, uv: (a, b) => [0.45 + a * 0.1, b] });
    this.show(geometry(q), this.mats.obi, g);
  }

  /** 足袋と草履 */
  feet() {
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? 1 : -1, g = this.attach('foot.' + s), q = new Part(), white = hex(0xfffaf2), X = 0.0745;
      const S = table([[-0.137, 0.010, 0.010, 0.0], [-0.128, 0.030, 0.024, 0.002], [-0.105, 0.0385, 0.030, 0.000], [-0.070, 0.040, 0.040, -0.002], [-0.030, 0.034, 0.060, -0.004], [0.010, 0.032, 0.082, -0.004], [0.040, 0.030, 0.080, -0.004], [0.058, 0.014, 0.050, -0.004]]);
      let from = q.I.length;
      q.grid(22, 16, (i, j) => { const y = -0.137 + 0.195 * (i / 21), [w, h, x0] = S(y), a = (j / 16) * TAU, c = Math.cos(a), d = Math.sin(a); return { p: [sg * (X + x0) + w * pw(c, 0.8), y, 0.030 + (d < 0 ? 0 : h * pw(d, 0.85))], c: white }; }, { wrapV: true }); q.outward(from);
      from = q.I.length; q.grid(5, 16, (i, j) => { const a = (j / 16) * TAU, k = i / 4; return { p: [sg * (0.0703) + (0.028 + 0.002 * k) * Math.cos(a), 0.024 + (0.034 + 0.002 * k) * Math.sin(a), 0.075 + 0.085 * k], c: white }; }, { wrapV: true }); q.outward(from);
      // 草履：つま先と、かかとの丸い台。かかとのほうが厚い
      const sole = Array.from({ length: 36 }, (_, i) => { const a = (i / 36) * TAU, y = Math.sin(a), w = 0.0415 + 0.004 * Math.max(-y, 0); return [w * pw(Math.cos(a), 0.78), -0.040 + 0.112 * pw(y, 0.86)]; });
      const layer = (z0, z1, k, c) => { const f = q.I.length; q.grid(36, 4, (i, j) => { const [x, y] = sole[i], h = [z0, z1, z1, z0][j], m = j === 0 || j === 1 ? k : 0.001; return { p: [sg * X + x * m, -0.040 + (y + 0.040) * m, h + 0.010 * ss(-0.05, 0.06, y) * (h > z0 ? 1 : 0)], c }; }, { wrapU: true, wrapV: true }); q.outward(f); };
      layer(0, 0.018, 1, hex(0xe9b84a)); layer(0.019, 0.029, 0.99, hex(0xd8402f));
      for (const e of [-1, 1]) q.tube(Array.from({ length: 9 }, (_, i) => { const k = i / 8; return [sg * (X - 0.006) + e * 0.040 * k ** 0.7, -0.100 + 0.085 * k, 0.031 + 0.040 * Math.sin(k * 2.7) * 0.9 + 0.004]; }), 0.0062, { color: () => hex(0xfff0d8) });
      this.show(geometry(q), this.mats.plain, g);
    }
  }

  /** 髪飾り：つまみ細工の花（本人の左の耳の上） */
  flower() {
    const g = (this.hat = this.attach('head')), q = new Part(), red = hex(0xe0402f), pale = hex(0xfff2e0), pink = hex(0xf7a8ae), gold = hex(0xf2c04c), teal = hex(0x2f8f96);
    const bloom = (c, n, r, petals, col, tip) => {
      const z = unit(n), x = unit(cross([0, 0, 1], z)), y = cross(z, x), R = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
      for (let i = 0; i < petals; i++) { const a = (i / petals) * TAU, d = add(scale(x, Math.cos(a)), scale(y, Math.sin(a))), t = add(scale(x, -Math.sin(a)), scale(y, Math.cos(a))), Q = [d[0], t[0], z[0], d[1], t[1], z[1], d[2], t[2], z[2]]; q.ball(add(c, add(scale(d, r * 0.60), scale(z, r * 0.10))), [r * 0.43, r * (2.3 / petals) * 0.92, r * 0.26], { nu: 12, nv: 7, color: i % 2 && tip ? tip : col, R: Q }); }
      q.ball(add(c, scale(z, r * 0.28)), [r * 0.20, r * 0.20, r * 0.16], { nu: 10, nv: 6, color: gold, R });
    };
    const N = [0.90, -0.34, 0.28];
    bloom([0.1005, -0.022, 1.506], N, 0.031, 8, red); bloom([0.0985, 0.028, 1.522], [0.92, 0.16, 0.36], 0.024, 6, pale, pink); bloom([0.1060, 0.016, 1.474], [0.97, 0.05, 0.05], 0.0195, 6, gold, pale);
    for (const [a, c] of [[[0.090, -0.058, 1.528], teal], [[0.095, 0.060, 1.494], teal]]) q.ball(a, [0.010, 0.020, 0.012], { nu: 10, nv: 6, color: c });
    // 下がり：細い房に、小さな花びら
    for (let k = 0; k < 3; k++) { const x = 0.1085 + 0.001 * k, y = -0.004 + 0.011 * k, n = 6 - (k === 2 ? 1 : 0); q.tube([[x - 0.004, y, 1.470], [x, y, 1.455], [x + 0.001, y, 1.455 - n * 0.0145]], 0.0011, { sides: 5, color: () => gold }); for (let i = 0; i < n; i++) q.ball([x + 0.001, y, 1.448 - i * 0.0145], [0.0052, 0.0056, 0.0052], { nu: 8, nv: 6, color: [red, pale, pink][(i + k) % 3] }); }
    this.show(geometry(q), this.mats.plain, g);
  }

  // ---------------- 毎コマ
  update(D, dt, hide = false) {
    this.D = D;
    this.hat.visible = !hide;
    const rest = this.lite && hide && this.unseen && ++this.turn % 4;      // 一人称で、胴もすそも画面に入っていないとき（影だけが要る）
    if (!rest) for (const { g, n, J, W, P, N } of this.bent) {
      const p = g.attributes.position.array, q = g.attributes.normal.array;
      for (let i = 0; i < n; i++) {
        const o = i * 3, x = P[o], y = P[o + 1], z = P[o + 2], a = N[o], b = N[o + 1], c = N[o + 2];
        let X = 0, Y = 0, Z = 0, A = 0, B = 0, C = 0;
        for (let k = 0; k < 3; k++) { const w = W[o + k]; if (!w) break; const j = J[o + k]; X += w * (D[j] * x + D[j + 1] * y + D[j + 2] * z + D[j + 3]); Y += w * (D[j + 4] * x + D[j + 5] * y + D[j + 6] * z + D[j + 7]); Z += w * (D[j + 8] * x + D[j + 9] * y + D[j + 10] * z + D[j + 11]); A += w * (D[j] * a + D[j + 1] * b + D[j + 2] * c); B += w * (D[j + 4] * a + D[j + 5] * b + D[j + 6] * c); C += w * (D[j + 8] * a + D[j + 9] * b + D[j + 10] * c); }
        p[o] = X; p[o + 1] = Y; p[o + 2] = Z; q[o] = A; q[o + 1] = B; q[o + 2] = C;
      }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    }
    for (const { g, j } of this.rigid) { g.matrix.set(D[j], D[j + 1], D[j + 2], D[j + 3], D[j + 4], D[j + 5], D[j + 6], D[j + 7], D[j + 8], D[j + 9], D[j + 10], D[j + 11], 0, 0, 0, 1); g.matrixWorldNeedsUpdate = true; }
    if (!rest) this.lower.update(dt);
    for (const a of this.arms) a.update();
    for (const s of this.sleeves) s.update(dt);
  }
  /** 髪がよける胴の断面（soft.js の trunk と同じ並び：高さ、横の半分、前、後ろ、角ばり前・後ろ、まん中） */
  sections() {
    return Array.from({ length: 64 }, (_, i) => { const z = 1.318 - (1.318 - 0.985) * (i / 63), [a, f, b, p] = BODY(z), belt = ss(1.008, 1.022, z) * ss(1.184, 1.172, z), e = 0.006 + 0.020 * belt, knot = 0.052 * ss(1.02, 1.06, z) * ss(1.20, 1.15, z); return [z, a + e, f - e, b + e + knot, p, p, MID]; });
  }
  settle() { this.lower.fresh = true; for (const s of this.sleeves) s.fresh = true; }

  /** 点を、胴・帯・すその外へ m だけ押し出す（袖の布が体に入らないように）。X の o 番目から 3 つ */
  push(X, o, m) {
    const b = this.b, D = this.D, j0 = b.i.spine;
    let R = b.R[j0], P = b.p[j0], h = b.head[j0], x = X[o] - P[0], y = X[o + 1] - P[1], z = X[o + 2] - P[2], q2 = R[2] * x + R[5] * y + R[8] * z + h[2];
    void D;
    if (q2 > 0.96) {
      const j = q2 > 1.165 ? b.i.chest : q2 < 1.03 ? b.i.hips : j0;
      if (j !== j0) { R = b.R[j]; P = b.p[j]; h = b.head[j]; x = X[o] - P[0]; y = X[o + 1] - P[1]; z = X[o + 2] - P[2]; }
      const qx = R[0] * x + R[3] * y + R[6] * z + h[0], qy = R[1] * x + R[4] * y + R[7] * z + h[1]; q2 = R[2] * x + R[5] * y + R[8] * z + h[2];
      if (q2 > 1.30 || q2 < 0.93) return;
      const [a, f, c, p] = BODY(q2, this._t ||= []), e = m + (q2 > 1.012 && q2 < 1.18 ? 0.025 : q2 < 1.03 ? 0.021 : 0.014), u = Math.abs(qx) / (a + e), v = Math.abs(qy - MID) / (qy < MID ? MID - f + e : c - MID + e), g = (u ** p + v ** p) ** (1 / p);
      if (!(g < 1) || g < 0.05) return;
      const k = Math.min(1 / g, 1.6) - 1, dx = qx * k, dy = (qy - MID) * k;
      X[o] += R[0] * dx + R[1] * dy; X[o + 1] += R[3] * dx + R[4] * dy; X[o + 2] += R[6] * dx + R[7] * dy;
    } else this.lower.push(X, o, m);
  }
}

/** 動く形：点の数は変わらず、場所だけを毎コマ書きかえる */
class Live {
  constructor(part, k, m, opt) { this.g = geometry(part); this.pos = this.g.attributes.position.array; this.nor = this.g.attributes.normal.array; this.mesh = k.show(this.g, m, k.group, opt); for (const a of ['position', 'normal']) this.g.attributes[a].setUsage(THREE.DynamicDrawUsage); }
  done() { const { id, count, acc } = this.g.userData; normals(this.pos, this.g.index.array, id, count, this.nor, acc); this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true; }
}
/** 布の端をくるむ、細い管（毎コマ、点の並びから作る）。法線のほうを外に見る */
class Hem {
  constructor(k, n, r, color, closed = false) { this.n = n; this.r = r; this.closed = closed; const q = new Part(), c = hex(color), S = (this.S = 6); q.grid(n, S, (i, j) => ({ p: [i * 0.01, Math.cos(j), Math.sin(j)], c }), { wrapV: true, wrapU: closed }); this.live = new Live(q, k, k.mats.plain, {}); this.path = new Float32Array(n * 3); this.up = new Float32Array(n * 3); }
  smooth(times = 2) {
    const { n, path: P, closed } = this, Q = (this.tmp ||= new Float32Array(n * 3));
    for (let t = 0; t < times; t++) { Q.set(P); for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) { const a = ((i + n - 1) % n) * 3, b = i * 3, c = ((i + 1) % n) * 3; for (let k = 0; k < 3; k++) P[b + k] = (Q[a + k] + 2 * Q[b + k] + Q[c + k]) / 4; } }
  }
  update() {
    const { n, S, path: P, up: U, r, closed } = this, out = this.live.pos;
    for (let i = 0; i < n; i++) {
      const a = (closed ? (i + n - 1) % n : Math.max(i - 1, 0)) * 3, b = (closed ? (i + 1) % n : Math.min(i + 1, n - 1)) * 3, o = i * 3;
      let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      let sx = ty * U[o + 2] - tz * U[o + 1], sy = tz * U[o] - tx * U[o + 2], sz = tx * U[o + 1] - ty * U[o]; const m = Math.hypot(sx, sy, sz) || 1; sx /= m; sy /= m; sz /= m;
      const ux = sy * tz - sz * ty, uy = sz * tx - sx * tz, uz = sx * ty - sy * tx;
      for (let j = 0; j < S; j++) { const c = Math.cos((j / S) * TAU) * r, d = Math.sin((j / S) * TAU) * r, q = (i * S + j) * 3; out[q] = P[o] + sx * c + ux * d; out[q + 1] = P[o + 1] + sy * c + uy * d; out[q + 2] = P[o + 2] + sz * c + uz * d; }
    }
    this.live.done();
  }
}

// ---------------------------------------------------------------- すそ
const ROWS = 30, COLS = 96, TH0 = -38 * RAD, TH1 = -494 * RAD;      // 内側の端（本人の左の前）→ 前 → 右 → 後ろ → 左 → 前 → 右の前（いちばん上に重なる端）
class Lower {
  constructor(k) {
    this.k = k;
    const q = new Part(), top = 1.005;
    this.rest = [];
    q.grid(COLS, ROWS, (i, j) => {
      const u = i / (COLS - 1), th = TH0 + (TH1 - TH0) * u, v = j / (ROWS - 1), lay = 0.0015 + 0.0115 * u, hem = 0.034 + 0.016 * ss(0.16, 0, u) + 0.020 * ss(0.955, 1, u), z = top + (hem - top) * (v ** 0.94);
      const p = skirt(th, z, lay - 0.002);
      this.rest.push([th, z, p]);
      return { p, uv: [u, 1 - v] };
    }, { flip: false });
    // 外を向いているか
    const g = q.I, a = q.P[g[0]], n = cross(sub(q.P[g[1]], a), sub(q.P[g[2]], a)); if (dot(n, [a[0], a[1], 0]) < 0) for (let t = 0; t < g.length; t += 3) { const w = g[t + 1]; g[t + 1] = g[t + 2]; g[t + 2] = w; }
    this.live = new Live(q, k, k.mats.lower, { inside: this.lining(k) });
    // 脚に対する形（中心と、左右の脚の半分の開きを抜いた残り）
    const b = k.b, H = b.h('thigh.L'), K = b.h('shin.L'), A = b.h('foot.L');
    this.leg = (z) => (z > K[2] ? [0, clamp((H[2] - z) / (H[2] - K[2]), 0, 1)] : z > A[2] ? [1, (K[2] - z) / (K[2] - A[2])] : [2, A[2] - z]);
    const at = (z) => { const [s, f] = this.leg(z); return s === 0 ? lerp3(H, K, f) : s === 1 ? lerp3(K, A, f) : A; };
    this.q = this.rest.map(([th, z, p]) => { const P = at(z), sg = Math.tanh(2.2 * Math.cos(th)) / Math.tanh(2.2); return { z, sg, x: p[0] - P[0] * sg, y: p[1] - P[1], p, w: ss(0.86, 0.955, z), l: this.leg(z) }; });
    this.off = Float32Array.from({ length: ROWS }, (_, r) => at(this.q[Math.round(COLS * 0.6) * ROWS + r].z)[0]);
    this.c = new Float32Array(ROWS * 6); this.box = new Float32Array(ROWS * 7); this.fresh = true;
    this.hem = new Hem(k, COLS + ROWS - 6, 0.0042, COLOR.lining);
  }
  lining(k) { const m = k.mats.inside.clone(); for (const n of ['uPixel', 'uInkPx', 'uSkip', 'uInk', 'uFaceSun', 'uSunny', 'uShady']) m.uniforms[n] = k.mats.plain.uniforms[n]; m.uniforms.uShade.value.set(0.62 * 0.55, 0.12, 0.10); m.uniforms.uAt.value = 9; return m; }

  update(dt) {
    const { b, D } = this.k, P = this.live.pos, e = mulV(b.t, [1, 0, 0]), f = mulV(b.t, [0, 1, 0]), j = b.i.hips * 12, L = ['thigh.L', 'shin.L', 'foot.L'].map((n) => b.place(n)), R = ['thigh.R', 'shin.R', 'foot.R'].map((n) => b.place(n)), C = this.c;
    const on = (G, [s, d]) => (s === 0 ? lerp3(G[0], G[1], d) : s === 1 ? lerp3(G[1], G[2], d) : [G[2][0], G[2][1], G[2][2] - d]);
    const rate = this.fresh ? 1 : 1 - Math.exp(-dt * 16), at = b.at;
    // 段ごとに：まん中と、左の脚への向き。布なので、少し遅れてついてくる（体に対して）
    for (let r = 0; r < ROWS; r++) {
      const l = this.q[Math.round(COLS * 0.6) * ROWS + r].l, a = on(L, l), c = on(R, l), m = scale(add(a, c), 0.5), d = scale(sub(a, c), 0.5), o = r * 6, s = 1 - (1 - rate) * ss(0, 0.8, r / (ROWS - 1));
      const v = [m[0] - at[0], m[1] - at[1], m[2], d[0], d[1], d[2]], w = [dot(v, e), dot(v, f), v[2], d[0] * e[0] + d[1] * e[1], d[0] * f[0] + d[1] * f[1], d[2]];
      for (let k = 0; k < 6; k++) C[o + k] += (w[k] - C[o + k]) * s;
    }
    const box = this.box;
    for (let r = 0; r < ROWS; r++) { box[r * 7] = 0; box[r * 7 + 1] = 9; }
    for (let i = 0, n = 0; i < COLS; i++) for (let r = 0; r < ROWS; r++, n++) {
      const q = this.q[n], o = r * 6, sg = q.sg, lx = C[o] + C[o + 3] * sg + q.x, ly = C[o + 1] + C[o + 4] * sg + q.y, [s, d] = q.l;
      let x = at[0] + e[0] * lx + f[0] * ly, y = at[1] + e[1] * lx + f[1] * ly, z = s === 2 ? Math.max(C[o + 2] + C[o + 5] * sg * 0.5, 0.03 + q.z * 0.5 + (b.floor || 0)) : C[o + 2] + C[o + 5] * sg * 0.35;
      if (s === 2) z += (this.q[Math.round(COLS * 0.6) * ROWS + r].l[1] - d);
      if (q.w > 0) { const p = q.p, X = D[j] * p[0] + D[j + 1] * p[1] + D[j + 2] * p[2] + D[j + 3], Y = D[j + 4] * p[0] + D[j + 5] * p[1] + D[j + 6] * p[2] + D[j + 7], Z = D[j + 8] * p[0] + D[j + 9] * p[1] + D[j + 10] * p[2] + D[j + 11]; x += (X - x) * q.w; y += (Y - y) * q.w; z += (Z - z) * q.w; }
      const k = n * 3; P[k] = x; P[k + 1] = y; P[k + 2] = z;
    }
    this.e = e; this.f_ = f; this.fresh = false;
    this.live.done();
    // 端：前の重なりの縁から、すそへ
    const H = this.hem, N = this.live.nor; let w = 0;
    const take = (i, r) => { const s = (i * ROWS + r) * 3, o = w++ * 3; for (let a = 0; a < 3; a++) { H.path[o + a] = P[s + a]; H.up[o + a] = N[s + a]; } };
    for (let r = 6; r < ROWS; r++) take(COLS - 1, r);
    for (let i = COLS - 2; i >= 0; i--) take(i, ROWS - 1);
    while (w < H.n) { const o = w * 3; for (let a = 0; a < 3; a++) { H.path[o + a] = H.path[o - 3 + a]; H.up[o + a] = H.up[o - 3 + a]; } w++; }
    H.update();
  }

  /** 袖の布を、すその外へ */
  push(X, o, m) {
    const C = this.c, at = this.k.b.at, e = this.e, f = this.f_, z = X[o + 2]; if (!e || z < 0.05) return;
    let r = 0; while (r < ROWS - 2 && C[(r + 1) * 6 + 2] > z) r++;
    const c = r * 6, a = SKIRT(clamp(z - (this.k.b.floor || 0), 0.03, 1.0), this._t ||= []), dx = X[o] - at[0], dy = X[o + 1] - at[1], x = dx * e[0] + dy * e[1] - C[c], y = dx * f[0] + dy * f[1] - C[c + 1];
    const A = a[0] - this.off[r] + Math.abs(C[c + 3]) + m + 0.015, B = (y < 0 ? -a[1] : a[2]) + Math.abs(C[c + 4]) + m + 0.015, p = 2.1, g = ((Math.abs(x) / A) ** p + (Math.abs(y) / B) ** p) ** (1 / p);
    if (!(g < 1) || g < 0.05) return;
    const k = Math.min(1 / g, 1.6) - 1; X[o] += (e[0] * x + f[0] * y) * k; X[o + 1] += (e[1] * x + f[1] * y) * k;
  }
}

// ---------------------------------------------------------------- 肩から袖付けまでの筒
const ARM0 = 0.42, ARM1 = 0.86;                  // 袖が始まる所（上腕の割合）と、終わる所（前腕の割合）
class ArmTube {
  constructor(k, s) {
    Object.assign(this, { k, s });
    const sg = s === 'L' ? 1 : -1, b = k.b, S = b.h('upper.' + s), E = b.h('fore.' + s), u = unit(sub(E, S)), o = unit(sub([sg, 0, 0], scale(u, sg * u[0]))), w = cross(u, o), R = table([[-0.10, 0.020], [0, 0.036], [0.15, 0.047], [0.35, 0.0525], [0.56, 0.0525]]), N = 10, M = 18, q = new Part();
    this.v = []; this.d = null;
    q.grid(N, M + 1, (i, j) => { const t = -0.10 + 0.66 * (i / (N - 1)), a = (j / M) * TAU, r = R(t)[0], d = add(scale(o, Math.cos(a) * r), scale(w, Math.sin(a) * r)); this.v.push([t, d]); return { p: add(lerp3(S, E, t), d), uv: [0.02 + 0.46 * (1 - Math.abs(1 - (2 * j) / M)), 1 - (0.06 + t * 0.25)] }; });
    const I = q.I, a = q.P[I[0]], n = cross(sub(q.P[I[1]], a), sub(q.P[I[2]], a)); if (dot(n, this.v[I[0]][1]) < 0) for (let t = 0; t < I.length; t += 3) { const x = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = x; }
    this.live = new Live(q, k, k.mats.sleeve);
  }
  update() {
    const b = this.k.b, S = b.place('upper.' + this.s), E = b.place('fore.' + this.s), R = b.turnOf('upper.' + this.s), P = this.live.pos;
    const d = (this.d ||= Float64Array.from(this.v.flatMap(([t, v]) => [t, ...v])));
    for (let n = 0, q = 0, o = 0; n < d.length; n += 4, o += 3, q++) { const t = d[n], x = d[n + 1], y = d[n + 2], z = d[n + 3]; P[o] = S[0] + (E[0] - S[0]) * t + (R[0] * x + R[1] * y + R[2] * z); P[o + 1] = S[1] + (E[1] - S[1]) * t + (R[3] * x + R[4] * y + R[5] * z); P[o + 2] = S[2] + (E[2] - S[2]) * t + (R[6] * x + R[7] * y + R[8] * z); }
    this.live.done();
  }
}

// ---------------------------------------------------------------- 袖
const ARC = [1, 2, 3, 4, 4, 5, 6, 7].map((k) => (k / 8) * Math.PI);
const NU = 11, NV = 15, FU = 3, FV = 3, TOP = ARC.length;         // 計算の網と、描くときの細かさ、腕の上を回る点
// 布の計算の刻み（秒）。画面の速さや、コマの間隔のゆらぎによらず、いつも同じにする：刻みがコマごとに変わると、布の伸びと、体に当たったときの跳ね返りが変わり、風もないのにバタバタする
const STEP = 1 / 60;
const LONG = 0.70, OPEN = 0.20, RA = 0.056;              // 袖の長さ、袖口の開き、腕のまわりのゆとり（m）
class Sleeve {
  constructor(k, s) {
    Object.assign(this, { k, s, sg: s === 'L' ? 1 : -1, t: s === 'L' ? 0 : 2.3, fresh: true });
    const n = NU * NV, fu = k.lite ? 1 : FU, fv = k.lite ? 1 : FV; this.T = k.lite ? 1 / 30 : STEP; this.subs = k.lite ? 1 : 3; this.its = k.lite ? 5 : 7;   // 軽い着付けでは、計算の網のまま描き、刻みも粗く
    this.x = new Float64Array(n * 3); this.v = new Float64Array(n * 3); this.o = new Float64Array(n * 3); this.pin = new Float64Array(NU * 3); this.pin0 = new Float64Array(NU * 3); this.axis = new Float64Array(NU * 3);
    this.p0 = new Float64Array(n * 3); this.xd = new Float64Array(n * 3); this.pinD = new Float64Array(NU * 3); this.acc = 0;   // 前の刻みの形、描く形、いまの腕の線、まだ計算していない時間
    // 列の長さ：袖口の側の下の角を、丸くする
    this.lenOf = (u) => { const r = 0.27, a = clamp((u - (1 - r)) / r, 0, 1), c = clamp((0.05 - u) / 0.05, 0, 1); return LONG - 0.095 * (1 - Math.sqrt(Math.max(1 - a * a, 0))) - 0.02 * c * c; };
    this.dv = Float64Array.from({ length: NU }, (_, i) => this.lenOf(i / (NU - 1)) / (NV - 1));
    const b = k.b, S = b.h('upper.' + s), E = b.h('fore.' + s), W = b.h('hand.' + s);
    this.du = (len(sub(E, S)) * (1 - ARM0) + len(sub(W, E)) * ARM1) / (NU - 1);
    // 描く形：列ごとに、表の下 → 上 → 腕の上を回って → 裏の下、と一周する輪
    this.U = (NU - 1) * fu + 1; this.V = (NV - 1) * fv + 1; this.K = 2 * this.V + TOP;
    const q = new Part(), { U, V, K } = this;
    q.grid(U, K, (i, j) => {
      const u = i / (U - 1), front = j < V, back = j >= V + TOP, r = front ? V - 1 - j : back ? j - V - TOP : 0, L = this.lenOf(u), d = front || back ? (r / (V - 1)) * L : -Math.sin(ARC[j - V]) * RA, v = 1 - clamp((d + 0.08) / 0.80, 0, 1), half = j < V + TOP / 2 ? 0 : 0.5;
      return { p: [u * 0.33 * this.sg, (front ? -0.01 : 0.01), 1 - d], uv: [half + (0.004 + 0.992 * u) * 0.5, v] };
    }, { wrapV: true });
    // 袖口の下のほうは、ぬい合わせてある
    const o = (U - 1) * K; for (let r = 0; r + 1 < V; r++) if ((r / (V - 1)) * LONG > OPEN) { const a = o + V - 1 - r, c = o + V + TOP + r, a1 = a - 1, c1 = c + 1; q.I.push(a, a1, c, a1, c1, c); this.seam ||= true; }
    if (s === 'L') for (let t = 0; t < q.I.length; t += 3) { const x = q.I[t + 1]; q.I[t + 1] = q.I[t + 2]; q.I[t + 2] = x; }
    const inside = k.mats.inside.clone(); for (const m of ['uPixel', 'uInkPx', 'uSkip', 'uInk', 'uFaceSun', 'uSunny', 'uShady']) inside.uniforms[m] = k.mats.plain.uniforms[m]; inside.uniforms.uShade.value.set(0.34, 0.07, 0.06); inside.uniforms.uAt.value = 9;
    const part = q; part.C = part.C.map(() => [1, 1, 1]);
    this.live = new Live(part, k, k.mats.sleeve, { inside });
    this.g1 = new Float64Array(NU * V * 3); this.g2 = new Float64Array(U * V * 3); this.n2 = new Float64Array(U * V * 3);
    this.cm = (m, f) => Array.from({ length: (m - 1) * f + 1 }, (_, i) => { const s = Math.min(Math.floor(i / f), m - 2), t = i / f - s, t2 = t * t, t3 = t2 * t; return [s, 0.5 * (-t + 2 * t2 - t3), 0.5 * (2 - 5 * t2 + 3 * t3), 0.5 * (t + 4 * t2 - 3 * t3), 0.5 * (t3 - t2)]; });
    this.cu = this.cm(NU, fu); this.cv = this.cm(NV, fv);
    const open = Math.round((OPEN / LONG) * (V - 1));
    this.cuff = new Hem(k, 2 * (open + 1) + TOP, 0.0030, COLOR.lining, true); this.open = open;
    this.slit = new Hem(k, K, 0.0022, 0xf6cfc6);
  }

  /** 腕の線の上に、袖の上の端を並べる */
  pins(out) {
    const b = this.k.b, S = b.place('upper.' + this.s), E = b.place('fore.' + this.s), W = b.place('hand.' + this.s), A = lerp3(S, E, ARM0), C = lerp3(E, W, ARM1), la = len(sub(E, A)), lc = len(sub(C, E)), c = 0.05;
    for (let i = 0; i < NU; i++) {
      const d = (i / (NU - 1)) * (la + lc); let p;
      if (d < la - c) p = lerp3(A, E, d / la); else if (d > la + c) p = lerp3(E, C, (d - la) / lc);
      else { const t = (d - la + c) / (2 * c), a = lerp3(A, E, 1 - c / la), e = lerp3(E, C, c / lc); p = lerp3(lerp3(a, E, t), lerp3(E, e, t), t); }
      out[i * 3] = p[0]; out[i * 3 + 1] = p[1]; out[i * 3 + 2] = p[2];
    }
  }

  reset() {
    this.pins(this.pin); this.pin0.set(this.pin); const { x, pin } = this, out = mulV(this.k.b.t, [this.sg, 0, 0]);
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const o = (i * NV + j) * 3; for (let a = 0; a < 3; a++) x[o + a] = pin[i * 3 + a] + (a === 2 ? -j * this.dv[i] : 0) + (a < 2 ? out[a] * 0.02 * Math.min(j, 4) : 0); }
    this.v.fill(0); this.fresh = false;
    for (let n = 0; n < (this.k.lite ? 30 : 90); n++) this.sim(this.T);
    this.v.fill(0); this.p0.set(x); this.xd.set(x); this.pinD.set(pin); this.acc = 0;
  }

  sim(dt) {
    const { x, v, o: old, pin, pin0, dv, du, k } = this, sub_ = this.subs, h = dt / sub_, damp = Math.exp(-2.6 * h), b = k.b, floor = (b.floor || 0) + 0.03;
    this.t += dt;
    for (let s = 0; s < sub_; s++) {
      const f = (s + 1) / sub_, t = this.t, gust = 0.5 + 0.5 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1), wx = (k.wind?.[0] ?? 0.5) * gust, wy = (k.wind?.[1] ?? 0.35) * gust;
      old.set(x);
      for (let i = 0; i < NU; i++) {
        const q = i * NV * 3; for (let a = 0; a < 3; a++) { x[q + a] = pin0[i * 3 + a] + (pin[i * 3 + a] - pin0[i * 3 + a]) * f; v[q + a] = 0; }
        for (let j = 1; j < NV; j++) { const c = q + j * 3, far = j / (NV - 1), fl = Math.sin(t * 2.1 + i * 0.5 - j * 0.35) * 0.35; v[c] = v[c] * damp + (wx + fl * 0.4) * far * h * 1.6; v[c + 1] = v[c + 1] * damp + (wy + fl * 0.3) * far * h * 1.6; v[c + 2] = v[c + 2] * damp - 9.81 * h; x[c] += v[c] * h; x[c + 1] += v[c + 1] * h; x[c + 2] += v[c + 2] * h; }
      }
      const link = (a, c, l, ka, kc, soft) => { const dx = x[c] - x[a], dy = x[c + 1] - x[a + 1], dz = x[c + 2] - x[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, e = (d - l) / d * (d > l ? 1 : soft); x[a] += dx * e * ka; x[a + 1] += dy * e * ka; x[a + 2] += dz * e * ka; x[c] -= dx * e * kc; x[c + 1] -= dy * e * kc; x[c + 2] -= dz * e * kc; };
      for (let it = 0; it < this.its; it++) {
        for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
          const c = (i * NV + j) * 3;
          if (j + 1 < NV) link(c, c + 3, dv[i], j ? 0.5 : 0, j ? 0.5 : 1, 0.6);
          if (j + 2 < NV) link(c, c + 6, dv[i] * 1.97, j ? 0.18 : 0, j ? 0.18 : 0.36, d0);
          if (i + 1 < NU && j) link(c, c + NV * 3, du, 0.5, 0.5, 0.10);
          if (i + 2 < NU && j) link(c, c + NV * 6, du * 1.9, 0.12, 0.12, 0.25);
          if (i + 1 < NU && j + 1 < NV) { const g = Math.hypot(du, dv[i]) * 1.14; link(c, c + NV * 3 + 3, g, j ? 0.2 : 0, j ? 0.2 : 0.4, 0); link(c + 3, c + NV * 3, g, 0.2, j ? 0.2 : 0, 0); }
        }
        if (it & 1) this.part(x, 0, 0.012);
        if (it & 1) for (let i = 0; i < NU; i++) for (let j = 2; j < NV; j++) { const c = (i * NV + j) * 3; k.push(x, c, 0.016); if (x[c + 2] < floor) x[c + 2] = floor; }
      }
      // 伸びきらないように：上の端からの長さ
      for (let i = 0; i < NU; i++) { const q = i * NV * 3; for (let j = 1; j < NV; j++) { const c = q + j * 3, l = dv[i] * j * 1.02, dx = x[c] - x[q], dy = x[c + 1] - x[q + 1], dz = x[c + 2] - x[q + 2], d = Math.hypot(dx, dy, dz); if (d > l) { const e = l / d; x[c] = x[q] + dx * e; x[c + 1] = x[q + 1] + dy * e; x[c + 2] = x[q + 2] + dz * e; } } }
      for (let c = 0; c < x.length; c++) { const w = (x[c] - old[c]) / h; v[c] = w > 5 ? 5 : w < -5 ? -5 : w; }
    }
  }

  update(dt) {
    if (this.fresh) this.reset();
    else if (dt > 0) this.go(dt);
    this.draw();
  }

  /** たった時間のぶん、決まった刻みで計算を進め、描く形は、前の刻みと今の刻みのあいだから作る。上の端は、いまの腕にぴったり付ける */
  go(dt) {
    const { x, xd, p0, pin, pin0, pinD, T } = this;
    this.acc = Math.min(this.acc + dt, this.k.lite ? T * 2 : STEP * 3); this.pins(pinD);
    for (let n = Math.floor(this.acc / T + 1e-6); n > 0; n--) {
      p0.set(x); pin0.set(pin); for (let i = 0; i < pin.length; i++) pin[i] += (pinD[i] - pin[i]) / n;
      this.sim(T); this.acc -= T;
    }
    const f = Math.max(0, Math.min(1, this.acc / T));
    for (let i = 0; i < NU; i++) for (let a = 0; a < 3; a++) {
      const q = i * 3 + a, d = pinD[q] - pin0[q] - (pin[q] - pin0[q]) * f;
      for (let j = 0; j < NV; j++) { const o = (i * NV + j) * 3 + a; xd[o] = p0[o] + (x[o] - p0[o]) * f + d; }
    }
  }

  /** 左右の袖は、体のまん中の面をこえない（k.split：手を合わせている割合） */
  part(X, from, gap) {
    const w = this.k.split || 0; if (w < 0.02) return;
    const b = this.k.b, e = mulV(b.t, [this.sg, 0, 0]), c = b.p[b.i.chest], d0 = c[0] * e[0] + c[1] * e[1], lim = gap - 0.25 * (1 - w);
    for (let o = from; o < X.length; o += 3) { const d = X[o] * e[0] + X[o + 1] * e[1] - d0; if (d < lim) { X[o] += e[0] * (lim - d); X[o + 1] += e[1] * (lim - d); } }
  }

  /** 描く面のうち、帯やすそに入ってしまった点を、外へ出す。体に近い面と遠い面が、同じ所に重ならないようにする */
  clear(P) {
    this.part(P, 0, 0.003);
    const { U, V, K, k } = this, [ax, ay] = k.b.at, h = k.b.p[k.b.i.chest], cx = (ax + h[0]) / 2, cy = (ay + h[1]) / 2, far = 0.25 * 0.25 + Math.hypot(ax - h[0], ay - h[1]) ** 2, d = (o) => (P[o] - cx) ** 2 + (P[o + 1] - cy) ** 2;
    for (let i = 0; i < U; i++) {
      for (let r = 0; r < V; r++) { const a = (i * K + V - 1 - r) * 3, c = (i * K + V + TOP + r) * 3, da = d(a), dc = d(c); if (Math.min(da, dc) > far) continue; k.push(P, a, da < dc ? 0.003 : 0.010); k.push(P, c, da < dc ? 0.010 : 0.003); }
      for (let j = 0; j < TOP; j++) { const o = (i * K + V + j) * 3; if (d(o) < far) k.push(P, o, 0.006); }
    }
  }

  draw() {
    const { xd: x, g1, g2, n2, U, V, K, cu, cv, sg } = this, P = this.live.pos;
    // 網を、なめらかに細かくする（端は、外へまっすぐ延ばす）。毎コマ何千回も通るので、中で関数や配列を作らない（Safari で重く、ごみ集めの引っかかりも出る）
    const L0 = (this.line ||= new Float64Array((Math.max(NU, NV) + 2) * 3));
    for (let i = 0; i < NU; i++) {
      const q = i * NV * 3, e = q + (NV - 1) * 3, z = (NV + 1) * 3; for (let k = 0; k < NV * 3; k++) L0[k + 3] = x[q + k];
      for (let k = 0; k < 3; k++) { L0[k] = 2 * x[q + k] - x[q + 3 + k]; L0[z + k] = 2 * x[e + k] - x[e - 3 + k]; }
      for (let r = 0; r < V; r++) { const w = cv[r], t = w[0] * 3, a = w[1], b = w[2], c = w[3], d = w[4], o = (i * V + r) * 3; for (let k = 0; k < 3; k++) g1[o + k] = a * L0[t + k] + b * L0[t + 3 + k] + c * L0[t + 6 + k] + d * L0[t + 9 + k]; }
    }
    for (let r = 0; r < V; r++) {
      const q = r * 3, n = V * 3, e = q + (NU - 1) * n, z = (NU + 1) * 3; for (let m = 0; m < NU; m++) for (let k = 0; k < 3; k++) L0[m * 3 + 3 + k] = g1[q + m * n + k];
      for (let k = 0; k < 3; k++) { L0[k] = 2 * g1[q + k] - g1[q + n + k]; L0[z + k] = 2 * g1[e + k] - g1[e - n + k]; }
      for (let i = 0; i < U; i++) { const w = cu[i], t = w[0] * 3, a = w[1], b = w[2], c = w[3], d = w[4], o = (i * V + r) * 3; for (let k = 0; k < 3; k++) g2[o + k] = a * L0[t + k] + b * L0[t + 3 + k] + c * L0[t + 6 + k] + d * L0[t + 9 + k]; }
    }
    // 面の向き
    for (let i = 0; i < U; i++) for (let r = 0; r < V; r++) {
      const o = (i * V + r) * 3, a = (Math.max(i - 1, 0) * V + r) * 3, b = (Math.min(i + 1, U - 1) * V + r) * 3, c = (i * V + Math.max(r - 1, 0)) * 3, d = (i * V + Math.min(r + 1, V - 1)) * 3;
      const ux = g2[b] - g2[a], uy = g2[b + 1] - g2[a + 1], uz = g2[b + 2] - g2[a + 2], vx = g2[d] - g2[c], vy = g2[d + 1] - g2[c + 1], vz = g2[d + 2] - g2[c + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) * sg || 1; n2[o] = nx / l; n2[o + 1] = ny / l; n2[o + 2] = nz / l;
    }
    for (let i = 0; i < U; i++) {
      const u = i / (U - 1), L = this.lenOf(u), base = i * K;
      // 腕のまわり：下がる向き d と、布の向き n で、上を丸く回る
      const o0 = i * V * 3, dx = g2[o0 + 3] - g2[o0], dy = g2[o0 + 4] - g2[o0 + 1], dz = g2[o0 + 5] - g2[o0 + 2], dl = Math.hypot(dx, dy, dz) || 1, nx = n2[o0], ny = n2[o0 + 1], nz = n2[o0 + 2];
      for (let r = 0; r < V; r++) {
        const o = (i * V + r) * 3, s = (r / (V - 1)) * L, mouth = 0.034 * ss(0.75, 1, u) * ss(OPEN + 0.05, 0.03, s), w = 0.0045 + (RA - 0.0045) * (1 - ss(0.015, 0.17, s)) + mouth * ss(0.03, 0.10, s);
        const wave = 0.0085 * ss(0.10, 0.45, s) * Math.sin(u * 13 + this.sg * 0.8 + 2.2 * s);
        const a = (base + V - 1 - r) * 3, c = (base + V + TOP + r) * 3;
        const mx = r < 2 ? nx : n2[o], my = r < 2 ? ny : n2[o + 1], mz = r < 2 ? nz : n2[o + 2], up = w + wave, dn = w - wave;
        P[a] = g2[o] + mx * up; P[a + 1] = g2[o + 1] + my * up; P[a + 2] = g2[o + 2] + mz * up; P[c] = g2[o] - mx * dn; P[c + 1] = g2[o + 1] - my * dn; P[c + 2] = g2[o + 2] - mz * dn;
      }
      for (let j = 0; j < TOP; j++) { const t = ARC[j], c = Math.cos(t) * RA, s = -Math.sin(t) * RA / dl, q = (base + V + j) * 3; P[q] = g2[o0] + nx * c + dx * s; P[q + 1] = g2[o0 + 1] + ny * c + dy * s; P[q + 2] = g2[o0 + 2] + nz * c + dz * s; }
    }
    this.clear(P);
    this.live.done();
    const N = this.live.nor, last = (U - 1) * K, edge = (H, w, q) => { for (let a = 0; a < 3; a++) { H.path[w * 3 + a] = P[q * 3 + a]; H.up[w * 3 + a] = N[q * 3 + a]; } };
    let w = 0; for (let j = V - 1 - this.open; j < V + TOP + this.open + 1; j++) edge(this.cuff, w++, last + j);
    this.cuff.smooth(3); this.cuff.update();
    for (let j = 0; j < K; j++) edge(this.slit, j, j);
    this.slit.smooth(2); this.slit.update();
  }
}
const d0 = 0.35;

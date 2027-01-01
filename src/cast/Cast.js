// 境内の参拝客：3Dキャラから書き出した小さなキャラたち（pipeline/export_cast.py）。だれが来るかは roster.js（名簿）。自分で足した子は Own.js。
// ポーズは「元の形からの差」で入っていて、重みを動かすと、その場で姿が変わる。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toon } from '../world/kit.js';
import { coarse, coarseGeometry, shadowTwin } from '../core/ShadowCache.js';
import { again } from '../core/assets.js';
import { GUESTS, OWN } from './roster.js';

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

// 座れる子：足の付け根の高さ hip、足の前後のまん中 z、おしりの下がり drop、足を前へ出す長さ out と伸び long（おなかが丸いので、そのままだと足が隠れる）。どれも、背の高さ 1 に対して
const SIT = { jolly: { hip: 0.125, z: 0.01, drop: 0.075, out: 0.15, long: 1.75 }, goma: { hip: 0.125, z: 0.03, drop: 0.080, out: 0.11, long: 1.5 } };
/** 座った形を、形の変化（モーフ）として足す：足を前へ投げ出して、おしりを平らにつぶす（ぬいぐるみの座り方） */
function addSit(g, scale, offset, { hip, z: pz, drop, out, long }) {
  const P = g.attributes.position, n = P.count, a = new THREE.BufferGeometry(), b = new THREE.BufferGeometry(), A = new Float32Array(n * 3), B = new Float32Array(n * 3), ss = (x, y, v) => { const t = Math.min(Math.max((v - x) / (y - x), 0), 1); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) {
    const x = P.getX(i) * scale.x + offset.x, y = P.getY(i) * scale.y + offset.y, z = P.getZ(i) * scale.z + offset.z; A.set([x, y, z], i * 3);
    const leg = Math.abs(x) < 0.26 ? 1 - ss(hip - 0.045, hip + 0.035, y) : 0, t = 1.45 * leg, dy = y - hip, dz = z - pz, c = Math.cos(t), s = Math.sin(t);
    let Y = hip + (dy * c + dz * s) * (1 - 0.34 * leg), Z = pz + (-dy * s * (1 + (long - 1) * leg) + dz * c) + out * leg;                       // 足：下 → 前、つま先は上
    if (!leg || leg < 1) Y = Y + (drop + 0.006 - Y) * 0.72 * (1 - leg) * (1 - ss(hip - 0.02, hip + 0.16, y)) * (Math.abs(x) < 0.33 ? 1 : 0);   // おしり
    B.set([x, Math.max(Y, drop), Z], i * 3);
  }
  for (const [q, v] of [[a, A], [b, B]]) { q.setAttribute('position', new THREE.BufferAttribute(v, 3)); q.setIndex(g.index); q.computeVertexNormals(); }
  const dp = new Float32Array(n * 3), dn = new Float32Array(n * 3), k = [scale.x, scale.y, scale.z];
  for (let i = 0; i < n * 3; i++) { dp[i] = (B[i] - A[i]) / k[i % 3]; dn[i] = b.attributes.normal.array[i] - a.attributes.normal.array[i]; }
  g.morphAttributes.position.push(new THREE.BufferAttribute(dp, 3)); g.morphAttributes.normal?.push(new THREE.BufferAttribute(dn, 3));
  return { index: g.morphAttributes.position.length - 1, drop };
}

// 腕のある子：肩 pivot、手先 tip（左 ＝ +x。右は左右を返す）、手先から面をたどって full までが腕、none から先は体。elbow：ひじが曲がりはじめて、曲がりきる所（同じ距離）。どれも、形の座標（m）
const ARMS = {
  jolly: { pivot: [0.245, 0.500, -0.010], tip: [0.380, 0.176, 0.005], full: 0.24, none: 0.46, elbow: [0.11, 0.24] },
  shika: { pivot: [0.190, 0.455, 0.005], tip: [0.311, 0.192, -0.003], full: 0.20, none: 0.38, elbow: [0.08, 0.19] },
  goma: { pivot: [0.205, 0.540, -0.015], tip: [0.445, 0.184, 0.008], full: 8, none: 9, elbow: [0.14, 0.28] },
  clawd: { pivot: [0.100, 0.350, 0], tip: [0.340, 0.280, 0], full: 8, none: 9 },        // 体の内側を中心に回すと、上げた腕が、体の上の角に立つ
};
/** 腕に骨を付ける（肩とひじ。左右で 4 本）。
 *  元のポーズ（手をふる・ばんざい）は「下げた形」と「上げた形」の差で、あいだを直線でつなぐと、途中で腕がつぶれて、手先だけが背中からのぞいて見えた。腕は、骨で回す。
 *  ポーズの差は、体と顔の分だけを残す。体がかたむく分は、肩の場所のずれ（lean）として、骨が付いていく */
function addArms(g, scale, offset, { pivot, tip, full, none, elbow }) {
  const P = g.attributes.position, n = P.count, I = g.index, at = (i) => [P.getX(i) * scale.x + offset.x, P.getY(i) * scale.y + offset.y, P.getZ(i) * scale.z + offset.z], ss = (x, y, v) => { const t = Math.min(Math.max((v - x) / (y - x), 0), 1); return t * t * (3 - 2 * t); };
  const X = Array.from({ length: n }, (_, i) => at(i)), key = new Map(), id = X.map((p) => { const k = p.map((v) => Math.round(v * 2e4)).join(); if (!key.has(k)) key.set(k, key.size); return key.get(k); });   // 同じ場所の点は、ひとつに
  const Q = [], near = []; X.forEach((p, i) => { Q[id[i]] = p; }); for (let i = 0; i < Q.length; i++) near.push(new Set());
  for (let t = 0; t < I.count; t += 3) { const a = id[I.getX(t)], b = id[I.getX(t + 1)], c = id[I.getX(t + 2)]; near[a].add(b).add(c); near[b].add(a).add(c); near[c].add(a).add(b); }
  const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), W = new Float32Array(n * 4), J = new Uint8Array(n * 4), arm = new Float32Array(n), sides = [];
  for (const s of [1, -1]) {
    const T = [tip[0] * s, tip[1], tip[2]], C = [pivot[0] * s, pivot[1], pivot[2]], d = new Float32Array(Q.length).fill(Infinity); let from = 0; for (let i = 1; i < Q.length; i++) if (gap(Q[i], T) < gap(Q[from], T)) from = i;
    d[from] = 0; for (let line = [from]; line.length;) { const next = []; for (const i of line) for (const j of near[i]) { const v = d[i] + gap(Q[i], Q[j]); if (v < d[j] - 1e-6 && v < none) { d[j] = v; next.push(j); } } line = next; }   // 手先から、面をたどった距離
    for (let i = 0; i < n; i++) { const v = d[id[i]], a = v < Infinity ? 1 - ss(full, none, v) : 0, f = elbow && a ? a * (1 - ss(elbow[0], elbow[1], v)) : 0; if (!a) continue; arm[i] = a; J[i * 4 + 1] = s > 0 ? 1 : 3; J[i * 4 + 2] = s > 0 ? 2 : 4; W[i * 4 + 1] = a - f; W[i * 4 + 2] = f; }
    const bend = elbow ? (elbow[0] + elbow[1]) / 2 / gap(T, C) : 0.5; sides.push({ s, pivot: C, elbow: C.map((v, k) => T[k] + (v - T[k]) * bend), rest: T.map((v, k) => (v - C[k]) / gap(T, C)), lean: [] });
  }
  for (let i = 0; i < n; i++) W[i * 4] = 1 - arm[i];
  g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
  const K = [scale.x, scale.y, scale.z];
  for (const k of ['position', 'normal']) g.morphAttributes[k] = g.morphAttributes[k]?.map((m) => {
    const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] = m.getComponent(i, c) * (1 - arm[i]);
    if (k === 'position') for (const q of sides) { const L = Array.from({ length: n }, (_, i) => i).filter((i) => arm[i] < 0.05).map((i) => [gap(X[i], q.pivot), i]).sort((a, b) => a[0] - b[0]).slice(0, 24); q.lean.push([0, 1, 2].map((c) => (L.reduce((v, [, i]) => v + m.getComponent(i, c), 0) / L.length) * K[c] * 2)); }   // 肩のまわりの体が、どれだけ動くか（差は半分で入っているので 2 倍）
    return new THREE.BufferAttribute(o, 3);
  });
  return sides;
}

/** 名簿の子を読み込む。読めなかった子がいても、のこりの子で始める */
export async function loadCast(base) {
  const loader = new GLTFLoader(), out = {}, miss = (n) => (e) => console.warn(`参拝客「${n}」のモデルを読み込めませんでした（public/cast/）`, e);
  const small = Object.keys(GUESTS).map(async (n) => {
    const { scene } = await again(() => loader.loadAsync(`${base}${n}.glb`));
    let mesh; scene.traverse((o) => { if (o.isMesh) mesh = o; });
    const g = mesh.geometry, c = g.attributes.color, k = new Float32Array(c.count * 3);
    for (let i = 0; i < c.count; i++) { k[i * 3] = lin(c.getX(i)); k[i * 3 + 1] = lin(c.getY(i)); k[i * 3 + 2] = lin(c.getZ(i)); }
    g.setAttribute('color', new THREE.BufferAttribute(k, 3));
    const poses = { ...mesh.morphTargetDictionary }, arms = ARMS[n] ? addArms(g, mesh.scale, mesh.position, ARMS[n]) : null, sit = SIT[n] ? addSit(g, mesh.scale, mesh.position, SIT[n]) : null;
    const P = g.attributes.position, S = mesh.scale, low = coarseGeometry(g, coarse(g.index.array, P.count, (i) => [P.getX(i) * S.x, P.getY(i) * S.y, P.getZ(i) * S.z], 0.028));   // 影のための粗い形
    out[n] = { geometry: g, low, scale: mesh.scale.clone(), offset: mesh.position.clone(), poses, arms, waves: n === 'goma' || n === 'shika' ? -1 : 1, sit, tall: mesh.userData.tall || 0.5 };
  });
  const own = Object.keys(OWN), part = own.length ? import('./Own.js') : null;
  await Promise.all([...small.map((p, i) => p.catch(miss(Object.keys(GUESTS)[i]))), ...own.map((n) => part.then((m) => m.loadOwn(base, OWN[n])).then((m) => { out[n] = m; }).catch(miss(OWN[n].file || n)))]);
  return Object.fromEntries([...Object.keys(GUESTS), ...own].filter((n) => out[n]).map((n) => [n, out[n]]));   // 名簿の順に（読み終わった順だと、毎回変わる）
}

// 小さなキャラの塗り。アルファ 0.6 は「輪郭だけ線を引く」の目印（InkPass）
const coat = () => { const m = toon(0xffffff, { vertexColors: true }).clone(); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = 0.6;'); }; return m; };
const skin = coat(), boned = coat();   // boned：腕に骨のある子
const RAD = Math.PI / 180, _v = new THREE.Vector3(), _q = new THREE.Quaternion();
/** 1 体。act：idle（ゆれる）・hop（はねる）・wave（手をふる）・cheer（ばんざい）・walk（よちよち歩く）・pray（うつむいて、手を合わせる） */
export class Guest {
  constructor(model, { act = 'idle', size = 1, phase = 0 } = {}) {
    this.model = model;
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.root.scale.setScalar(size);
    this.size = size; this.act = act; this.phase = phase; this.t = null;
    this.calm = 0;               // いっしょに手を合わせている割合：動きを止めて、うつむく
    this.sit = 0;                // 座っている割合
    if (model.make) { this.own = model.make(this.body); return; }   // 自分で足した子
    this.mesh = model.arms ? new THREE.SkinnedMesh(model.geometry, boned) : new THREE.Mesh(model.geometry, skin);
    this.mesh.scale.copy(model.scale); this.mesh.position.copy(model.offset);
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.body.add(this.mesh);
    if (model.arms) this.rig(model.arms);
    this.body.add(shadowTwin(this.mesh, model.low));
  }

  /** 腕の骨。angles：腕の向き [肩の上げ, 肩の前, ひじから先の上げ, ひじから先の前]（度。上げ：0 ＝ 真下、90 ＝ 真横、180 ＝ 真上。前：手前へ） */
  rig(sides) {
    const base = new THREE.Bone(); this.body.add(base); this.w = new Array(this.mesh.morphTargetInfluences?.length || 0).fill(0);
    this.arms = sides.map((q) => {
      const up = new THREE.Bone(), fore = new THREE.Bone(), lift = Math.atan2(q.s * q.rest[0], -q.rest[1]) / RAD, fwd = Math.asin(q.rest[2]) / RAD; up.position.set(...q.pivot); fore.position.set(...q.elbow.map((v, k) => v - q.pivot[k])); up.add(fore); base.add(up);
      return { ...q, up, fore, dir: new THREE.Vector3(...q.rest), at: new THREE.Vector3(...q.pivot), lift, angles: [lift, fwd, lift, fwd] };
    });
    this.root.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton([base, ...this.arms.flatMap((a) => [a.up, a.fore])]));
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.model.tall * 0.5, 0).sub(this.mesh.position).divide(this.mesh.scale), (this.model.tall * 0.95) / this.mesh.scale.x);   // 腕を上げてもはみ出さない大きさ
  }
  /** いまの動き act のときの、腕の向き */
  reach(a, act, p) {
    const s = a.s, r = a.lift, flat = r > 60, one = this.model.waves ?? 1, k = Math.sin(p * 7.5) * s;   // flat：腕を横に出している子（カニ）
    if (act === 'wave' && s === one) { const w = Math.sin(p * 7.6); return flat ? [148 + 24 * w, 4, 148 + 24 * w, 4] : [112 + 5 * w, 16, 150 + 25 * w, 20]; }
    if (act === 'cheer') { const w = Math.sin(p * 9.7 + s); return flat ? [160 + 9 * w, 4, 160, 4] : [134 + 7 * w, 12, 156 + 11 * w, 14]; }
    if (act === 'hop') { const w = Math.sin(p * 4.9 + (s > 0 ? 0 : Math.PI)); return flat ? [r + 24 + 30 * w, 8, r, 8] : [r + 16, 36 + 24 * w, r + 2, 60 + 30 * w]; }
    if (act === 'walk') { const f = k > 0 ? 24 * k : 10 * k; return flat ? [r + 12 * k, f * 0.7, r, 0] : [r + 7, 4 + f, r + 4, 8 + f * 1.25]; }
    if (act === 'pray') return flat ? [-6, 54, -6, 54] : [14, 58, -66, 44];
    const w = Math.sin(p * 1.3 + s * 0.4); return [r + 3 * w, 3, r + 4 * w, 5];
  }
  swing(act, p, dt) {
    const e = 1 - Math.exp(-13 * dt), W = this.w, c = this.calm;
    for (const a of this.arms) {
      const to = this.reach(a, act, p), calm = c > 0 ? this.reach(a, 'pray', p) : to, A = a.angles; for (let k = 0; k < 4; k++) A[k] += (to[k] + (calm[k] - to[k]) * c - A[k]) * e;
      const aim = (lift, fwd, out) => out.setFromUnitVectors(a.dir, _v.set(a.s * Math.sin(lift * RAD) * Math.cos(fwd * RAD), -Math.cos(lift * RAD) * Math.cos(fwd * RAD), Math.sin(fwd * RAD)));
      aim(A[0], A[1], a.up.quaternion); aim(A[2], A[3], _q); a.fore.quaternion.copy(a.up.quaternion).invert().multiply(_q);
      a.up.position.copy(a.at); a.lean.forEach((v, i) => { const w = W[i]; if (w) { a.up.position.x += v[0] * w; a.up.position.y += v[1] * w; a.up.position.z += v[2] * w; } });
    }
  }

  set(name, w) { const i = this.model.poses[name]; if (i !== undefined) this.mesh.morphTargetInfluences[i] = w * 2; }   // 差は半分で入れてある
  update(t) {
    const p = t + this.phase, b = this.body, has = (n) => this.model.poses[n] !== undefined, arms = !!this.arms, dt = this.t === null ? 1 : Math.min(Math.max(t - this.t, 0), 0.1); this.t = t;
    let y = 0, sq = 0, rz = 0, rx = 0, ry = 0;
    for (const n in this.model.poses) this.set(n, 0);
    if (this.act === 'hop' || this.act === 'cheer') {
      const u = (p * 1.55) % 1, a = Math.max(Math.sin(u * Math.PI), 0);
      y = 0.17 * a * this.model.tall; sq = u < 0.12 ? 0.10 * (1 - u / 0.12) : u > 0.9 ? 0.10 * ((u - 0.9) / 0.1) : -0.05 * a;
      if (this.act === 'cheer') this.set(has('cheer') ? 'cheer' : 'wave', arms ? 1 : 0.75 + 0.25 * a);
      else if (has('groove')) this.set('groove', 0.5 + 0.5 * Math.sin(p * 4.9));
    } else if (this.act === 'wave') {
      const k = 0.62 + 0.38 * Math.sin(p * 6.5); this.set(has('wave') ? 'wave' : 'cheer', arms ? 0.85 + 0.15 * Math.sin(p * 3.2) : k); rz = 0.05 * Math.sin(p * 3.2); sq = 0.02 * Math.sin(p * 3.2);
    } else if (this.act === 'walk') {
      const s = Math.sin(p * 7.5); rz = 0.09 * s; y = Math.abs(s) * 0.045 * this.model.tall; ry = 0.12 * s; if (has('walk')) this.set('walk', 0.5 + 0.5 * s);
    } else if (this.act === 'pray') {
      const k = Math.min(Math.max(Math.sin(p * 0.8) * 1.6 + 0.4, 0), 1); rx = 0.34 * k; if (has('shy')) this.set('shy', k); 
    } else {
      sq = 0.022 * Math.sin(p * 2.4); rz = 0.035 * Math.sin(p * 1.3); ry = 0.22 * Math.sin(p * 0.55); if (has('curious')) this.set('curious', Math.max(Math.sin(p * 0.7), 0));
    }
    const c = this.calm, m = 1 - c;
    if (c > 0) { for (const n in this.model.poses) { const i = this.model.poses[n]; this.mesh.morphTargetInfluences[i] *= m; } if (has('shy')) this.set('shy', c * 0.9); y *= m; sq = sq * m + 0.02 * c; rz *= m; ry *= m; rx = rx * m + (0.20 + 0.015 * Math.sin(p * 1.7)) * c; }
    if (arms) { const I = this.mesh.morphTargetInfluences, e = 1 - Math.exp(-14 * dt); for (const n in this.model.poses) { const i = this.model.poses[n]; this.w[i] += (I[i] / 2 - this.w[i]) * e; I[i] = this.w[i] * 2; } this.swing(this.act, p, dt); }   // ポーズの差は、体のかたむきと顔の分だけ。なめらかに移る
    const S = this.model.sit, k = S ? this.sit : 0; if (S) this.mesh.morphTargetInfluences[S.index] = k;
    if (k > 0) { y = y * (1 - 0.6 * k) - S.drop * this.model.tall * k; ry *= 1 - 0.75 * k; rz *= 1 - 0.3 * k; }   // 座ったまま、体ごと大きくは回らない
    if (this.own) { const q = this.own.update(this.act, p, dt, c, rx); y *= q.up; sq *= q.sway; ry *= q.sway; rz *= q.sway; rx *= q.bow; }
    b.position.y = y; b.rotation.set(rx, ry, rz); b.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6);
  }
}

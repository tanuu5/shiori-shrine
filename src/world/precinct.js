// 栞神社の境内ぜんぶ：何を、どこに置くか。歩ける所（床の高さ・ぶつかる物）も、ここで決める。
// 座標：x は右、z は手前（鳥居の外）が正。拝殿は奥（z -18）。
import * as THREE from 'three';
import { ShadowCache } from '../core/ShadowCache.js';
import { mergeStatic } from '../core/merge.js';
import { toon, put, paint, rng } from './kit.js';
import { C, haiden, saisenbako, suzu, torii, toro, lanterns, kadomatsu, forest, ground, sky, mountains } from './shrine.js';
import { temizuya, juyosho, emakake, musubi, nobori, wave, komahitsuji, endai, plumTree, tamagaki, shagohyo, Petals } from './grounds.js';

const H = Math.PI / 2;
export const PLACES = {
  start: { at: [0.95, 13.4], turn: 180 },
  torii: { at: [0.95, 10.75], turn: 180 },
  temizu: { at: [6.70, 1.6], turn: 90, look: [7.75, 0.95, 1.6] },
  haiden: { at: [0, -14.0], turn: 180, look: [0, 1.72, -20] },
  juyosho: { at: [-6.96, -1.44], turn: -90, look: [-9.0, 1.28, -1.44] },
  musubi: { at: [-7.05, 3.0], turn: -90, look: [-7.9, 1.36, 3.0] },
  ema: { at: [-7.20, 6.2], turn: -90, look: [-7.9, 1.30, 6.2] },
  photo: { at: [0, -9.7], turn: 0 },
};

/** 自動で歩くときにたどる点（x, z）。まん中は神さまの通り道なので、少し右を通る */
export const NODES = [[0.95, 14.5], [0.95, 10.4], [0.95, 6.4], [0.95, 4.2], [0.95, 1.6], [0.95, -1.4], [0.95, -4.0], [0.95, -7.2], [0.85, -10.0], [0.6, -12.4], [4.4, 1.6], [5.2, 3.6], [5.2, -0.9], [-4.9, -1.4], [-4.9, 1.2], [-5.6, 3.0], [-5.4, 5.6], [-4.9, -4.2], [5.2, -4.6], [-0.95, 6.4], [-0.95, 1.6], [-0.95, -1.4], [-0.95, -7.2], [-10.2, 7.9], [10.2, 7.9], [9.9, -1.2], [-6.4, 8.0], [2.2, -12.6], [-2.2, -12.6]];

/** ぶつかる物。丸 [x, z, 半径]、箱 [x0, z0, x1, z1] */
const ROUND = [[-2.72, 8.5, 0.36], [2.72, 8.5, 0.36]], BOX = [[-1.1, -16.1, 1.1, -14.98], [-10.4, -4.5, -7.22, 0.9], [7.05, 0.35, 8.35, 2.85]];
const BODY = 0.27;

/** 床の高さ */
export function floorAt(x, z) {
  if (z < -13.0 && z > -25.4 && Math.abs(x) < 6.3) return 0.3;
  if (z < -12.35 && z >= -13.0 && Math.abs(x) < 3.2) return 0.15;
  if (x > 6.05 && x < 9.35 && z > -0.55 && z < 3.75) return 0.10;
  return Math.abs(x) < 2.1 ? 0.03 : Math.abs(x) < 2.31 ? 0.08 : 0.02;
}
/** 体の中心があと何 m 動けるか（負：入れない所） */
export function gapAt(x, z) {
  let d = Math.min(x + 11.9, 11.9 - x, z + 14.55, 17 - z);
  for (const [cx, cz, r] of ROUND) d = Math.min(d, Math.hypot(x - cx, z - cz) - r - BODY);
  for (const [a, b, c, e] of BOX) { const dx = Math.max(a - x, x - c), dz = Math.max(b - z, z - e); d = Math.min(d, (dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz)) - BODY); }
  return d;
}
/** 入れない所なら、いちばん近い外へ */
export function freeAt(x, z, closer = 0) {
  const B = BODY - closer;
  for (let k = 0; k < 3; k++) {
    for (const [cx, cz, r] of ROUND) { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz), m = r + B; if (d < m) { const e = m / Math.max(d, 1e-4); x = cx + (d < 1e-4 ? m : dx * e); z = cz + dz * e; } }
    for (const [a, b, c, e] of BOX) {
      const nx = Math.min(Math.max(x, a), c), nz = Math.min(Math.max(z, b), e), dx = x - nx, dz = z - nz, d = Math.hypot(dx, dz);
      if (d > 1e-6) { if (d < B) { x = nx + (dx * B) / d; z = nz + (dz * B) / d; } }
      else { const o = [x - a, c - x, z - b, e - z], i = o.indexOf(Math.min(...o)); if (i === 0) x = a - B; else if (i === 1) x = c + B; else if (i === 2) z = b - B; else z = e + B; }
    }
    x = Math.min(Math.max(x, -11.9), 11.9); z = Math.min(Math.max(z, -14.55), 17);
  }
  return [x, z];
}

function paths() {
  const G = new THREE.Group(), R = rng(41), tex = (rx, ry) => paint(512, 512, (g, a, b) => { g.fillStyle = '#9c9488'; g.fillRect(0, 0, a, b); for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) { const o = r % 2 ? 0.5 : 0, v = R(), w = a / 4; for (const s of [0, a]) { g.fillStyle = v < 0.33 ? '#d9d2c5' : v < 0.66 ? '#cdc6b8' : '#d3ccbf'; g.beginPath(); g.roundRect((i + o) * w + 3 - s, r * w + 3, w - 6, w - 6, 7); g.fill(); } } }, { repeat: [rx, ry], aniso: 16 });
  const lay = (x0, z0, x1, z1, y) => { const w = x1 - x0, d = z1 - z0, m = put(G, new THREE.PlaneGeometry(w, d), toon(0xffffff, { map: tex(w / 2.2, d / 2.2) }), (x0 + x1) / 2, y, (z0 + z1) / 2, -H); m.castShadow = false; };
  lay(2.3, 0.5, 6.1, 2.7, 0.022); lay(-7.3, -2.6, -2.3, -0.4, 0.022); lay(-7.3, -0.4, -5.4, 7.6, 0.024); lay(-7.3, -4.4, -5.4, -2.6, 0.024);
  return G;
}

/** 全部を組む */
export function buildPrecinct(scene, sun) {
  const W = new THREE.Group(), at = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; W.add(o); return o; }, S = sky(sun);
  scene.add(S, mountains());
  at(ground(), 0, 0, 0); at(paths(), 0, 0, 0);
  const hall = at(haiden(), 0, 0, -18);
  at(saisenbako(), 0, 0.3, -18 + 2.46);
  const bells = [-1.14, 1.14].map((x) => { const b = suzu(1.62); b.position.set(x, 2.94, -15.0); scene.add(b); return b; });
  for (const b of bells) { const c = b.getObjectByName('cord'); b.remove(c); mergeStatic(b); mergeStatic(c); c.scale.set(0.70, 1, 0.70); b.add(c); }
  at(torii(), 0, 0, 8.5);
  for (const s of [-1, 1]) {
    for (const z of [-8.3, 5.0]) { at(toro(1.12), s * 3.6, 0, z); ROUND.push([s * 3.6, z, 0.5]); }
    at(kadomatsu(), s * 3.75, 0, -12.2); ROUND.push([s * 3.75, -12.2, 0.45]);
    at(komahitsuji(s > 0), s * 4.0, 0, -10.3, -s * 0.22); BOX.push([s * 4.0 - 0.6, -11.0, s * 4.0 + 0.6, -9.6]);
  }
  at(lanterns(['謹賀新年', '御神燈', '奉納', '御神燈', '謹賀新年', '御神燈']), -6.5, 0, -6.9, 0.42);
  at(lanterns(['御神燈', '謹賀新年', '御神燈', '奉納', '御神燈', '謹賀新年']), 6.5, 0, -6.9, -0.42);
  for (const s of [-1, 1]) for (let k = -3; k <= 3; k++) ROUND.push([s * 6.5 + k * 0.72 * Math.cos(0.42), -6.9 - s * k * 0.72 * Math.sin(-0.42), 0.34]);
  const water = at(temizuya(), 7.7, 0, 1.6, -H), office = at(juyosho(), -8.9, 0, -1.8, H), ema = at(emakake(), -8.0, 0, 6.2, H), knots = at(musubi(), -7.9, 0, 3.0, H);
  for (const a of [-1.12, 1.12]) for (const b of [-1.62, 1.62]) ROUND.push([7.7 + a, 1.6 + b, 0.2]); ROUND.push([6.08, -0.38, 0.5]);
  BOX.push([-8.4, 4.6, -7.6, 7.8], [-8.2, 1.75, -7.6, 4.25]);
  at(endai(), 7.7, 0, -2.9, -H); BOX.push([7.3, -4.75, 8.6, -1.15]);
  const trees = [[10.3, -4.6, 4, 'red', 1.12], [-10.9, 3.9, 9, 'white', 1.0], [10.2, 6.3, 12, 'red', 1.05], [-10.2, -9.6, 21, 'red', 1.1], [9.9, -10.6, 30, 'white', 1.05]];
  const plums = trees.map(([x, z, seed, c, k]) => { ROUND.push([x, z, 0.28]); return at(plumTree(seed, c, k), x, 0, z, seed); });
  at(shagohyo(), 4.9, 0, 10.5, -0.22); ROUND.push([4.9, 10.5, 0.62]);
  at(tamagaki([[-12.3, 8.9, -3.7, 8.9], [3.7, 8.9, 12.3, 8.9], [-12.3, -27, -12.3, 8.9], [12.3, 8.9, 12.3, -27]]), 0, 0, 0);
  BOX.push([-12.5, 8.75, -3.5, 9.05], [3.5, 8.75, 12.5, 9.05]);
  const flags = [], F = [['謹賀新年', '#d8402c'], ['初詣', '#2f7f88'], ['開運招福', '#d8402c'], ['栞神社', '#8a5a9c'], ['家内安全', '#2f7f88']];
  // 左の 2 本目は立てない（タイトルの文字のうしろに、同じ字が重なるため）
  [14.6, 11.6, 6.4, 3.3, -4.9].forEach((z, i) => { for (const s of i === 1 ? [1] : [-1, 1]) { const [t, c] = F[(i + (s > 0 ? 2 : 0)) % F.length], f = at(nobori(t, c), s > 0 ? 2.95 : -3.45, 0, z); flags.push(f.userData.flag); ROUND.push([s > 0 ? 2.95 : -3.45, z, 0.1]); } });
  const loose = new Map(); // 動かす物は、まとめる前に覚えておく（親は残る）
  void loose;
  const n = mergeStatic(W), woods = forest(), still = (o) => { if (o.isMesh) o.layers.set(ShadowCache.STILL); };
  for (const o of W.children) if (o.name.startsWith('merged:')) still(o);          // まとめた部品は、二度と動かない
  for (const o of [woods, ...plums]) o.traverse(still);
  scene.add(W, woods);
  const petals = new Petals(); scene.add(petals.mesh);
  return {
    sky: S, bells, hall, water, office, ema, knots, petals, merged: n, colors: C,
    lite: false, turn: 0,   // lite：計算の遅い端末。旗を、3 コマに分けて動かす
    update(t, dt) {
      const turn = ++this.turn, skip = (i) => this.lite && (i + turn) % 3;
      S.userData.material.uniforms.uTime.value = t;
      water.userData.water.userData.t.value = t;
      water.userData.float.children.forEach((o, i) => { o.position.y = water.userData.top - 0.079 + 0.0022 * Math.sin(t * 1.3 + i * 1.7); o.rotation.z += 0.02 * Math.sin(t * 0.3 + i) * dt; });
      water.userData.fall.userData.flow(t);
      flags.forEach((f, i) => { if (!skip(i)) wave(f, t, i * 1.9); });
      if (!this.lite) petals.update(t, dt); else if (turn % 2) petals.update(t, dt * 2);
    },
  };
}

// 境内の建物と飾り：手水舎・授与所・絵馬掛け・おみくじ結び所・のぼり・狛ひつじ・縁台と野点傘・紅梅・玉垣・社号標。
// どれも、正面が +Z を向いた Group を返す（置く側で回す）。動く物は userData.dynamic を付けて、まとめる対象から外す。
import * as THREE from 'three';
import { toon, put, box, cyl, lathe, slab, paint, column, rng, MINCHO } from './kit.js';
import { C, D2, sheet, curve, shide } from './shrine.js';
import { ume, tsubaki, kiku, matsu, take, kasumi, ground as pattern, nanten, shiori } from '../art/motif.js';

const TAU = Math.PI * 2;
const swap = (g) => { const ix = g.index; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } g.computeVertexNormals(); return g; };

/** 切妻の屋根（棟は X の向き）。front・back：軒先の [z, y]、ridge：棟の高さ、half：横の半分 */
function gable(G, { half, front, back, ridge, lift = 0.16, thick = 0.09, tile = toon(C.roof), edge = toon(C.roofEdge), wood = toon(C.wood), step = 0.3 }) {
  const f = curve(0, front[0], ridge, front[1], 1.5, 10), b = curve(0, back[0], ridge, back[1], 1.5, 10), low = (p, d, cut) => p.map(([z, y], i) => [i === p.length - 1 ? z - Math.sign(z) * cut : z, y - d]);
  put(G, sheet(f, half, { nx: 20, lift, thick }), tile); put(G, swap(sheet(b, half, { nx: 20, lift, thick })), tile);
  put(G, sheet(low(f, thick - 0.01, 0.08), half - 0.08, { nx: 20, lift, thick: 0.07 }), edge); put(G, swap(sheet(low(b, thick - 0.01, 0.08), half - 0.08, { nx: 20, lift, thick: 0.07 })), edge);
  put(G, sheet(low(f, thick + 0.055, 0.18), half - 0.18, { nx: 20, lift, thick: 0.05 }), wood); put(G, swap(sheet(low(b, thick + 0.055, 0.18), half - 0.18, { nx: 20, lift, thick: 0.05 })), wood);
  put(G, box(half * 2 - 0.2, 0.2, 0.24), toon(C.roofDark), 0, ridge + 0.08, 0); put(G, box(half * 2 - 0.05, 0.05, 0.34), edge, 0, ridge + 0.2, 0);
  for (const s of [-1, 1]) put(G, cyl(0.13, 0.13, 0.08, 14), toon(C.gold), s * (half - 0.12), ridge + 0.09, 0, 0, 0, Math.PI / 2);
  void step;
}

/** 木の札（看板） */
export function plate(text, w, h, { size = 0.8, ground = '#e9c48c', ink = '#2a1a12', vertical = true, frame = null, px = 512 } = {}) {
  const t = paint(vertical ? Math.round((px * w) / h) : px, vertical ? px : Math.round((px * h) / w), (g, a, b) => {
    g.fillStyle = ground; g.fillRect(0, 0, a, b);
    g.strokeStyle = 'rgba(120,80,45,.25)'; g.lineWidth = 2; for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9; g.beginPath(); if (vertical) { g.moveTo(a * u, 0); g.bezierCurveTo(a * u + 7, b * 0.3, a * u - 7, b * 0.7, a * u + 3, b); } else { g.moveTo(0, b * u); g.bezierCurveTo(a * 0.3, b * u + 6, a * 0.7, b * u - 6, a, b * u + 2); } g.stroke(); }
    if (frame) { g.strokeStyle = frame; g.lineWidth = Math.min(a, b) * 0.05; g.strokeRect(g.lineWidth * 0.8, g.lineWidth * 0.8, a - g.lineWidth * 1.6, b - g.lineWidth * 1.6); }
    const n = [...text].length;
    if (vertical) { const z = Math.min(a * size, (b * 0.9) / (n * 1.05)); column(g, text, a / 2, b / 2 - ((n - 1) * z * 1.05) / 2, z, 1.05, ink, 800); }
    else { const z = Math.min(b * size, (a * 0.92) / n); g.fillStyle = ink; g.font = `800 ${z}px ${MINCHO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, a / 2, b * 0.53); }
  });
  const G = new THREE.Group();
  put(G, box(w + 0.03, h + 0.03, 0.035), toon(C.woodDark), 0, 0, 0); put(G, new THREE.PlaneGeometry(w, h), toon(0xffffff, { map: t }), 0, 0, 0.0185);
  return G;
}

// ---------------------------------------------------------------- 手水舎
/** 柄杓。にぎる所が原点、柄は +X へ、合（ごう。水をくむ所）は口が +Y */
export function hishaku() {
  const G = new THREE.Group(), w = toon(0xf0d6a4), d = toon(0xd9b57c);
  put(G, cyl(0.0062, 0.0076, 0.60, 8), w, 0.075, 0, 0, 0, 0, Math.PI / 2);   // 柄：-0.225（手もとの端）〜 0.375
  const cup = lathe([[0.0, -0.030], [0.036, -0.030], [0.0395, -0.026], [0.041, 0.030], [0.0375, 0.030], [0.035, -0.022], [0, -0.024]], 22);
  put(G, cup, w, 0.405, -0.004, 0); put(G, new THREE.TorusGeometry(0.0405, 0.0022, 6, 24), d, 0.405, 0.014, 0, Math.PI / 2);
  const water = put(G, new THREE.CircleGeometry(0.0375, 22), toon(0xa9dbe2, { glow: 0x3f7f8c }), 0.405, 0.014, 0, -Math.PI / 2); water.name = 'water'; water.castShadow = false; water.visible = false;
  return G;
}

/** 水の面。波の筋が、ゆっくり動く */
export function waterMaterial() {
  const m = toon(0xffffff).clone();
  m.userData.t = { value: 0 }; m.userData.ring = { value: new THREE.Vector4(0, 0, -9, 0) };
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = m.userData.t; s.uniforms.uRing = m.userData.ring;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xy;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vW; uniform float uT; uniform vec4 uRing;
      float wl(vec2 p, float t) { return sin(p.x * 21.0 + 1.7 * sin(p.y * 13.0 + t * 1.3) + t) + sin(p.y * 27.0 + 1.9 * sin(p.x * 11.0 - t * 1.1) - t * 1.4); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float w = wl(vW, uT), e = fwidth(w) + 0.05, d = length(vW - uRing.xy), r = sin(d * 70.0 - uT * 11.0) * exp(-d * 9.0) * uRing.w;
        vec3 deep = vec3(0.115, 0.330, 0.380), lite = vec3(0.300, 0.590, 0.620);
        diffuseColor.rgb = mix(deep, lite, smoothstep(-0.9, 0.9, w * 0.55 + r));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.98, 0.97), smoothstep(1.52 - e, 1.52 + e, w + r * 1.6));`);
  };
  return m;
}

/** 水に浮かべる花・飾りの花（平たい絵） */
export function blossom(kind, r) {
  const t = paint(192, 192, (g, a) => { const o = { rot: 0.3 }; if (kind === 0) tsubaki(g, a / 2, a / 2, a * 0.40, { ...o, leaves: 0 }); else if (kind === 1) ume(g, a / 2, a / 2, a * 0.44, o); else if (kind === 2) kiku(g, a / 2, a / 2, a * 0.36, o); else if (kind === 3) tsubaki(g, a / 2, a / 2, a * 0.40, { ...o, leaves: 0, fill: '#fff3ea', deep: '#f2b9b4', light: '#ffffff', line: '#e59a8f' }); else ume(g, a / 2, a / 2, a * 0.44, { ...o, fill: '#fff6ea', deep: '#f3a9ae', line: '#e59a8f' }); });
  return [new THREE.PlaneGeometry(r * 2, r * 2), toon(0xffffff, { map: t, alphaTest: 0.5, side: D2 })];
}

/** 筒の口から落ちる水：p0 から、はじめの速さ v で飛び出し、高さ y1 まで。flow(t) で、太さが波うちながら流れる */
function spring(p0, v, y1, n = 18, k = 8) {
  const h = p0[1] - y1, T = (v[1] + Math.sqrt(v[1] * v[1] + 19.6 * h)) / 9.8, g = new THREE.BufferGeometry(), P = new THREE.BufferAttribute(new Float32Array((n + 1) * k * 3), 3), N = new THREE.BufferAttribute(new Float32Array((n + 1) * k * 3), 3), I = [];
  const at = (q) => [p0[0] + v[0] * q, p0[1] + v[1] * q - 4.9 * q * q, p0[2] + v[2] * q];
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = i * k + j, b = i * k + ((j + 1) % k); I.push(a, a + k, b, b, a + k, b + k); }
  g.setAttribute('position', P); g.setAttribute('normal', N); g.setIndex(I);
  const m = new THREE.Mesh(g, toon(0xd7f0f2, { glow: 0x5d8f97, side: D2 })); m.name = 'fall'; m.castShadow = false; m.frustumCulled = false; m.userData.dynamic = true; m.userData.end = at(T);
  m.userData.flow = (t) => {
    for (let i = 0; i <= n; i++) {
      const u = i / n, q = u * T, c = at(q), dy = v[1] - 9.8 * q, l = Math.hypot(dy, v[2]) || 1, uy = dy / l, uz = v[2] / l, r = (0.0165 - 0.0055 * Math.sqrt(u)) * (1 + 0.13 * Math.sin(t * 24 - i * 1.5) + 0.06 * Math.sin(t * 41 - i * 2.7)) * (i === n ? 1.25 : 1);
      for (let j = 0; j < k; j++) { const a = (j / k) * Math.PI * 2, x = Math.cos(a), w = Math.sin(a), o = i * k + j; P.setXYZ(o, c[0] + x * r, c[1] - w * uz * r, c[2] + w * uy * r); N.setXYZ(o, x, -w * uz, w * uy); }
    }
    P.needsUpdate = N.needsUpdate = true;
  };
  m.userData.flow(0); return m;
}

export function temizuya() {
  const G = new THREE.Group(), w = toon(C.wood), wd = toon(C.woodDark), st = toon(C.stone), sd = toon(C.stoneDark), bm = toon(C.bamboo), gold = toon(C.gold);
  put(G, slab(4.3, 0.1, 3.3, 0.03), st, 0, 0.05, 0);
  for (const x of [-1.62, 1.62]) for (const z of [-1.12, 1.12]) { put(G, slab(0.42, 0.16, 0.42, 0.03), sd, x, 0.18, z); put(G, box(0.17, 2.3, 0.17), w, x, 1.35, z); put(G, box(0.2, 0.08, 0.2), gold, x, 0.32, z); }
  for (const z of [-1.12, 1.12]) { put(G, box(3.9, 0.18, 0.15), w, 0, 2.42, z); put(G, box(3.5, 0.1, 0.1), toon(C.woodPale), 0, 2.14, z); }
  for (const x of [-1.62, 1.62]) { put(G, box(0.15, 0.18, 2.9), w, x, 2.42, 0); put(G, box(0.1, 0.1, 2.3), toon(C.woodPale), x, 2.14, 0); put(G, box(0.12, 0.62, 0.12), w, x, 2.78, 0); }
  gable(G, { half: 2.35, front: [1.95, 2.42], back: [-1.95, 2.42], ridge: 3.28 });
  const sign = plate('手水舎', 1.05, 0.36, { vertical: false, frame: '#8a5a34' }); sign.position.set(0, 2.10, 1.27); G.add(sign);
  // しめ縄の代わりの、紙垂の付いた細い縄
  put(G, cyl(0.022, 0.022, 3.2, 8), toon(C.straw), 0, 2.02, 1.14, 0, 0, Math.PI / 2); for (const x of [-1.2, -0.4, 0.4, 1.2]) put(G, shide(0.95, x < 0 ? 1 : -1), toon(C.paper, { side: D2 }), x, 1.99, 1.16);
  // 手水鉢
  const T = 0.80;
  for (const z of [-0.415, 0.415]) put(G, slab(2.1, T - 0.1, 0.13, 0.022), st, 0, 0.1 + (T - 0.1) / 2, z);
  for (const x of [-0.985, 0.985]) put(G, slab(0.13, T - 0.1, 0.72, 0.022), st, x, 0.1 + (T - 0.1) / 2, 0);
  put(G, box(1.9, 0.03, 0.75), toon(0x5c6f72), 0, 0.42, 0);
  put(G, slab(2.3, 0.14, 1.15, 0.03), sd, 0, 0.17, 0);
  const carve = paint(512, 160, (g, a, b) => { g.fillStyle = '#c9c3b6'; g.fillRect(0, 0, a, b); g.font = `800 118px ${MINCHO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#eee8dc'; g.fillText('洗　心', a / 2 + 3, b * 0.55 + 3); g.fillStyle = '#7d766b'; g.fillText('洗　心', a / 2, b * 0.55); });
  put(G, new THREE.PlaneGeometry(1.25, 0.39), toon(0xffffff, { map: carve }), 0, 0.50, 0.4815);
  const wm = waterMaterial(), water = put(G, new THREE.PlaneGeometry(1.86, 0.72), wm, 0, T - 0.085, 0, -Math.PI / 2); water.castShadow = false; water.name = 'water'; water.userData.dynamic = true;
  // 花手水
  const R = rng(8), B = [0, 1, 2, 3, 4].map((k) => blossom(k, [0.075, 0.046, 0.062, 0.072, 0.044][k]));
  const spots = []; for (let i = 0; i < 400 && spots.length < 30; i++) { const k = spots.length % 5, r = [0.075, 0.046, 0.062, 0.072, 0.044][k], x = (R() < 0.62 ? -0.42 - R() * 0.5 : 0.62 + R() * 0.30), z = -0.33 + R() * 0.66; if (Math.abs(x) > 0.92 - r || Math.abs(z) > 0.36 - r * 0.6 || spots.some((p) => Math.hypot(p[0] - x, p[1] - z) < (p[2] + r) * 0.72) || (Math.hypot(x + 0.62, z + 0.12) < 0.13)) continue; spots.push([x, z, r, k]); }
  const float = new THREE.Group(); float.name = 'float'; float.userData.dynamic = true; G.add(float);
  spots.forEach(([x, z, , k], i) => { const o = put(float, ...B[k], x, T - 0.078 + (i % 5) * 0.0012, z, -Math.PI / 2, 0, R() * 6); o.castShadow = false; });
  // 竹の筧（かけひ）：立てた竹から、手前へ少し下がる筒。口は中が空いていて、そこから水が弧をえがいて落ちる
  put(G, cyl(0.055, 0.06, 1.34, 14), bm, -0.62, 0.75, -0.66); put(G, cyl(0.057, 0.057, 0.02, 14), toon(0x79a646), -0.62, 1.05, -0.66);
  { const P = new THREE.Group(), slope = 0.16, L = 0.52, R0 = 0.042, R1 = 0.032, end = [-0.62, 1.160, -0.165]; P.position.set(...end); P.rotation.x = Math.PI / 2 + slope; G.add(P);   // この中では、+Y が口の向き、原点が口のまん中
    put(P, cyl(R0, R0, L, 16, true), bm, 0, -L / 2, 0); put(P, new THREE.RingGeometry(R1, R0, 20), toon(0xa9c877, { side: D2 }), 0, 0, 0, -Math.PI / 2);
    put(P, cyl(R1, R1, 0.09, 16, true), toon(0x4d7434, { side: THREE.BackSide }), 0, -0.045, 0); put(P, new THREE.CircleGeometry(R1, 16), toon(0x2f4a2c), 0, -0.088, 0, -Math.PI / 2); put(P, new THREE.TorusGeometry(R0, 0.004, 6, 18), toon(0x79a646), 0, -0.25, 0, Math.PI / 2);
  }
  const fall = spring([-0.62, 1.160 - 0.016, -0.165 - 0.035], [0, -0.045, 0.22], T - 0.085), land = fall.userData.end; G.add(fall);
  wm.userData.ring.value.set(land[0], -land[2], 0, 1);
  // 柄杓を置く竹
  for (const z of [-0.09, 0.40]) { put(G, cyl(0.018, 0.018, 2.16, 10), bm, 0, T + 0.018, z, 0, 0, Math.PI / 2); for (const x of [-0.75, -0.2, 0.35, 0.9]) put(G, new THREE.TorusGeometry(0.0185, 0.0035, 6, 12), toon(0x79a646), x, T + 0.018, z, 0, Math.PI / 2); }
  const rack = []; for (const x of [0.16, -0.86, -0.30, 0.56, 0.80]) { const l = hishaku(); l.rotation.set(Math.PI, Math.PI / 2, 0, 'YXZ'); l.position.set(x, T + 0.045, 0.235); if (!rack.length) l.userData.dynamic = true; G.add(l); rack.push(l); }
  // 作法の札
  const B2 = new THREE.Group(), steps = ['一、右手で柄杓を持ち、左手を清める', '二、左手に持ちかえ、右手を清める', '三、右手に戻し、左手に水を受けて', '　　口をすすぐ', '四、もう一度、左手を清める', '五、柄杓を立てて、柄を洗い流す'];
  const board = paint(768, 480, (g, a, b) => { g.fillStyle = '#f2d9a8'; g.fillRect(0, 0, a, b); g.strokeStyle = '#a06c3c'; g.lineWidth = 12; g.strokeRect(10, 10, a - 20, b - 20); g.fillStyle = '#b8321f'; g.font = `800 50px ${MINCHO}`; g.textAlign = 'center'; g.fillText('手水の作法', a / 2, 76); g.fillStyle = '#2a1a12'; g.font = `700 33px ${MINCHO}`; g.textAlign = 'left'; steps.forEach((t, i) => g.fillText(t, 62, 142 + i * 56)); });
  put(B2, box(1.12, 0.72, 0.04), wd, 0, 1.42, 0); put(B2, new THREE.PlaneGeometry(1.06, 0.6625), toon(0xffffff, { map: board }), 0, 1.42, 0.022); for (const s of [-1, 1]) put(B2, box(0.06, 1.1, 0.06), wd, s * 0.5, 0.55, -0.03);
  B2.position.set(-1.98, 0.02, 1.62); B2.rotation.y = 0.42; G.add(B2);
  Object.assign(G.userData, { water: wm, top: T, rack, float, fall, land });
  return G;
}

// ---------------------------------------------------------------- 授与所
/** お守り（ふくろ） */
function omamori(color, accent, text) {
  const t = paint(128, 192, (g, a, b) => { g.fillStyle = color; g.fillRect(0, 0, a, b); pattern(g, 'shippo', 0, 0, a, b, 42, { line: accent, width: 0.05 }); g.fillStyle = '#fff7e6'; g.fillRect(a * 0.28, b * 0.20, a * 0.44, b * 0.64); column(g, text, a / 2, b * 0.36, text.length > 2 ? 34 : 46, 1.05, '#7a2418', 800); });
  const s = new THREE.Shape(); s.moveTo(-0.032, 0); s.lineTo(0.032, 0); s.lineTo(0.032, 0.075); s.lineTo(0.018, 0.096); s.lineTo(-0.018, 0.096); s.lineTo(-0.032, 0.075); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: false }), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 0.064 + 0.5, p.getY(i) / 0.096);
  return [g, toon(0xffffff, { map: t })];
}

/** おみくじの箱（六角）。上の穴が +Y。中から棒が出る */
export function omikujiBox(h = 0.27, r = 0.062) {
  const G = new THREE.Group(), w = toon(0xa9643a), gold = toon(C.gold);
  const label = paint(768, 256, (g, a, b) => { g.fillStyle = '#a9643a'; g.fillRect(0, 0, a, b); g.strokeStyle = 'rgba(70,34,18,.3)'; g.lineWidth = 2; for (let i = 0; i < 40; i++) { const x = (i * a) / 40; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 5, b * 0.3, x - 5, b * 0.7, x + 2, b); g.stroke(); } for (let k = 0; k < 6; k += 2) { const x = ((k + 0.5) * a) / 6; g.fillStyle = '#fff6e2'; g.fillRect(x - 46, 26, 92, 204); g.strokeStyle = '#c8402c'; g.lineWidth = 5; g.strokeRect(x - 40, 32, 80, 192); column(g, 'おみくじ', x, 62, 44, 1.02, '#a02c1c', 800); } });
  const c = new THREE.CylinderGeometry(r, r, h, 6, 1, true); put(G, c, toon(0xffffff, { map: label }), 0, 0, 0, 0, Math.PI / 6);
  for (const s of [-1, 1]) { put(G, cyl(r + 0.004, r + 0.004, 0.014, 6), gold, 0, s * (h / 2 - 0.004), 0, 0, Math.PI / 6); put(G, cyl(r - 0.003, r - 0.003, 0.006, 6), w, 0, s * (h / 2 + 0.002), 0, 0, Math.PI / 6); }
  put(G, cyl(0.009, 0.009, 0.003, 12), toon(0x2a1712), 0, h / 2 + 0.0055, 0);
  return G;
}

/** ひつじの土鈴・縁起物 */
export function sheepToy(s = 1, wool = 0xfffaf0, bell = true) {
  const G = new THREE.Group(), w = toon(wool), f = toon(0xf3c9a5), h = toon(0xe2a63c);
  put(G, new THREE.SphereGeometry(0.06, 20, 14), w, 0, 0.06, 0).scale.set(1.08, 0.92, 1.1);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU; put(G, new THREE.SphereGeometry(0.02, 10, 8), w, Math.cos(a) * 0.056, 0.064 + 0.018 * Math.sin(i * 2.4), Math.sin(a) * 0.058); }
  put(G, new THREE.SphereGeometry(0.034, 18, 12), f, 0, 0.078, 0.055).scale.set(1, 0.95, 0.8); for (let i = 0; i < 5; i++) put(G, new THREE.SphereGeometry(0.014, 10, 8), w, (i - 2) * 0.014, 0.108 - Math.abs(i - 2) * 0.003, 0.055);
  for (const q of [-1, 1]) { put(G, new THREE.TorusGeometry(0.014, 0.006, 8, 16, 5), h, q * 0.037, 0.088, 0.048, 0, q * 1.2, 0); put(G, new THREE.SphereGeometry(0.0042, 8, 6), toon(0x2a1a16), q * 0.013, 0.082, 0.083); }
  if (bell) { put(G, new THREE.TorusGeometry(0.032, 0.005, 6, 20), toon(C.red), 0, 0.050, 0.046, 1.1); put(G, new THREE.SphereGeometry(0.010, 12, 8), toon(C.gold), 0, 0.040, 0.078); }
  G.scale.setScalar(s);
  return G;
}

/** おみくじの箱をのせる、紫の小さな座布団（ふちに金の糸、すみに房） */
function cushion(G, x, y, z) {
  const w = 0.118, N = 20, P = [], U = [], I = [], f = paint(256, 256, (g, a) => { g.fillStyle = '#6a3f8c'; g.fillRect(0, 0, a, a); g.strokeStyle = '#8a5cae'; g.lineWidth = 3; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { g.beginPath(); g.arc((i + 0.5 + (j % 2) * 0.5) * 43, (j + 0.5) * 43, 13, 0, Math.PI * 2); g.stroke(); } g.strokeStyle = '#e8bf55'; g.lineWidth = 9; g.strokeRect(15, 15, a - 30, a - 30); });
  for (const s of [1, -1]) for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const u = (i / N) * 2 - 1, v = (j / N) * 2 - 1, k = (1 - u ** 4) * (1 - v ** 4), q = 1 - 0.07 * (1 - Math.abs(u)) * Math.abs(v) ** 3, r = 1 - 0.07 * (1 - Math.abs(v)) * Math.abs(u) ** 3; P.push(u * w * r, s * 0.021 * Math.sqrt(Math.max(k, 0)), v * w * q); U.push(i / N, j / N); }
  const M = (N + 1) ** 2; for (let t = 0; t < 2; t++) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = t * M + i * (N + 1) + j, b = a + N + 1; t ? I.push(a, b, a + 1, b, b + 1, a + 1) : I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  put(G, g, toon(0xffffff, { map: f }), x, y, z);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { put(G, new THREE.SphereGeometry(0.0075, 10, 8), toon(C.gold), x + a * w * 0.985, y, z + b * w * 0.985); for (let i = -1; i <= 1; i++) put(G, cyl(0.0022, 0.0034, 0.030, 5), toon(0xf2d27a), x + a * (w + 0.013) + i * 0.003 * b, y - 0.006, z + b * (w + 0.013) - i * 0.003 * a, 0.9 * b, 0, -0.9 * a); }
}

export function juyosho() {
  const G = new THREE.Group(), w = toon(C.wood), wd = toon(C.woodDark), wp = toon(C.woodPale), white = toon(C.plaster), st = toon(C.stone), W = 5.0, D = 2.6, CT = 0.96;
  put(G, slab(W + 0.5, 0.16, D + 0.6, 0.03), st, 0, 0.08, 0);
  put(G, box(W, 0.1, D), toon(C.floor), 0, 0.21, 0);
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) put(G, box(0.16, 2.5, 0.16), w, x, 1.4, z);
  put(G, box(W, 2.4, 0.05), white, 0, 1.4, -D / 2); for (const s of [-1, 1]) put(G, box(0.05, 2.4, D), white, (s * W) / 2, 1.4, 0);
  for (const y of [0.3, 2.52]) for (const z of [-D / 2, D / 2]) put(G, box(W + 0.24, 0.16, 0.18), w, 0, y, z);
  for (const s of [-1, 1]) { put(G, box(0.18, 0.16, D), w, (s * W) / 2, 2.52, 0); put(G, box(0.09, 0.1, D), wd, (s * (W + 0.02)) / 2, 1.5, 0); }
  // 正面：腰の板と、台
  put(G, box(W - 0.16, CT - 0.3, 0.06), toon(0xb07c4f), 0, 0.3 + (CT - 0.3) / 2, D / 2 - 0.06); for (let i = 0; i <= 14; i++) put(G, box(0.035, CT - 0.36, 0.03), wd, -W / 2 + 0.16 + (i * (W - 0.32)) / 14, 0.3 + (CT - 0.3) / 2, D / 2 - 0.02);
  put(G, slab(W - 0.2, 0.07, 0.92, 0.015), wp, 0, CT, D / 2 - 0.18);
  const felt = paint(1024, 128, (g, a, b) => { g.fillStyle = '#d23b2c'; g.fillRect(0, 0, a, b); g.fillStyle = '#f0bf4c'; g.fillRect(0, b - 20, a, 8); });
  put(G, box(W - 0.5, 0.012, 0.76), toon(0xd23b2c), 0, CT + 0.04, D / 2 - 0.18); put(G, new THREE.PlaneGeometry(W - 0.5, 0.26), toon(0xffffff, { map: felt }), 0, CT - 0.085, D / 2 + 0.285);
  // 上の幕と、軒の提灯
  const maku = paint(1280, 128, (g, a, b) => { for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#fff6ea' : '#d23b2c'; g.fillRect((i * a) / 10, 0, a / 10 + 1, b); } });
  const mg = new THREE.PlaneGeometry(W - 0.2, 0.36, 60, 3), mp = mg.attributes.position; for (let i = 0; i < mp.count; i++) { const x = mp.getX(i), k = 0.5 - mp.getY(i) / 0.36; mp.setXYZ(i, x, mp.getY(i) - 0.05 * k * Math.abs(Math.sin((x * Math.PI) / 0.96)), 0.022 * k * Math.sin(x * 14)); } mg.computeVertexNormals();
  put(G, mg, toon(0xffffff, { map: maku, side: D2 }), 0, 2.26, D / 2 + 0.02);
  gable(G, { half: W / 2 + 0.75, front: [D / 2 + 1.0, 2.50], back: [-D / 2 - 0.55, 2.62], ridge: 3.62, lift: 0.2, thick: 0.1 });
  const sign = plate('授与所', 1.25, 0.38, { vertical: false, frame: '#8a5a34' }); sign.position.set(0, 2.20, D / 2 + 0.90); G.add(sign); for (const q of [-0.5, 0.5]) put(G, cyl(0.007, 0.007, 0.2, 6), wd, q, 2.45, D / 2 + 0.90);
  for (const s of [-1, 1]) { const t = paint(256, 128, (g, a, b) => { g.fillStyle = '#fff3d8'; g.fillRect(0, 0, a, b); g.fillStyle = '#d8402c'; g.fillRect(0, 0, a, 16); g.fillRect(0, b - 16, a, 16); for (const q of [0.25, 0.75]) column(g, 'おみくじ', a * q, 32, 23, 1.0, '#a02c1c', 800); }); put(G, lathe([[0.08, 0], [0.13, 0.04], [0.15, 0.16], [0.13, 0.28], [0.08, 0.32]], 18), toon(0xffffff, { map: t, glow: 0x7a5424 }), s * (W / 2 - 0.1), 1.92, D / 2 + 0.5, 0, Math.PI / 2); put(G, cyl(0.085, 0.085, 0.03, 14), toon(C.black), s * (W / 2 - 0.1), 2.25, D / 2 + 0.5); put(G, cyl(0.085, 0.085, 0.03, 14), toon(C.black), s * (W / 2 - 0.1), 1.915, D / 2 + 0.5); put(G, cyl(0.008, 0.008, 0.18, 6), wd, s * (W / 2 - 0.1), 2.35, D / 2 + 0.5); }
  // 奥の棚：破魔矢、絵馬、熊手のかわりの松竹梅
  for (const y of [1.15, 1.62, 2.06]) put(G, box(W - 0.4, 0.04, 0.3), wp, 0, y, -D / 2 + 0.2);
  const R = rng(17), M = [omamori('#c8382c', '#f3c96a', '健康'), omamori('#2f5b8f', '#9fc4e6', '学業'), omamori('#3f7d5c', '#b9dc9a', '旅安全'), omamori('#8a5a9c', '#dcb6e8', '縁結び'), omamori('#e8a33a', '#fff0c0', '金運'), omamori('#f0a0ac', '#ffffff', 'ご縁')];
  for (let i = 0; i < 22; i++) { const [g, m] = M[i % 6]; for (const y of [1.17, 1.64]) put(G, g, m, -2.15 + i * 0.205, y, -D / 2 + 0.24, 0, 0, 0).scale.setScalar(1.9); }
  for (let i = 0; i < 9; i++) { const x = -2.0 + i * 0.5; put(G, cyl(0.007, 0.007, 0.6, 6), toon(0xfffaf0), x, 2.36, -D / 2 + 0.2, 0, 0, 0.14); put(G, box(0.05, 0.14, 0.006), toon(i % 2 ? C.red : 0xffffff), x - 0.045, 2.58, -D / 2 + 0.2, 0, 0, 0.14); put(G, new THREE.SphereGeometry(0.018, 10, 8), toon(C.gold), x + 0.02, 2.24, -D / 2 + 0.22); }
  // 台の上：お守り（ゆるい傾きの箱に並べる）、土鈴のひつじ、絵馬、鏡餅
  for (const [x0, k0] of [[-1.72, 0], [1.72, 3]]) { const T = new THREE.Group(); T.position.set(x0, CT + 0.045, D / 2 - 0.16); T.rotation.x = 0.2; G.add(T); put(T, slab(1.06, 0.05, 0.56, 0.01), wd, 0, 0.055, 0); for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) { const [g, m] = M[(k0 + r) % 6]; put(T, g, m, -0.44 + i * 0.11, 0.084, 0.20 - r * 0.17, -Math.PI / 2, 0, 0).scale.setScalar(1.35); } }
  for (let i = 0; i < 4; i++) { const t = sheepToy(1.25, [0xfffaf0, 0xffe1dc, 0xfffaf0, 0xe9f0e0][i]); t.position.set(0.72 + (i % 2) * 0.26, CT + 0.045, D / 2 - 0.34 + (i >> 1) * 0.26); t.rotation.y = -0.2 + R() * 0.4; G.add(t); }
  for (const [x, t2, c] of [[-0.98, 'おみくじ', '#c8382c'], [2.28, 'お守り', '#2f5b8f']]) { const p = plate(t2, 0.13, 0.42, { ground: '#fff8ea', ink: c, px: 320 }); p.position.set(x, CT + 0.26, D / 2 + 0.10); G.add(p); }
  // おみくじの箱の置き場（手に取るときは隠す）
  const kuji = omikujiBox(); kuji.position.set(-0.36, CT + 0.185, D / 2 + 0.15); kuji.userData.dynamic = true; kuji.name = 'kuji'; G.add(kuji); cushion(G, -0.36, CT + 0.05, D / 2 + 0.15);
  // お金を入れる箱
  put(G, box(0.22, 0.13, 0.16), wp, 0.36, CT + 0.11, D / 2 + 0.02); put(G, box(0.10, 0.006, 0.014), toon(0x2a1712), 0.36, CT + 0.178, D / 2 + 0.02);
  // おみくじの小引き出し
  const dr = new THREE.Group(); dr.position.set(-0.05, 0.96, -D / 2 + 0.58); G.add(dr); put(dr, box(1.3, 0.72, 0.34), toon(0x9a6b45), 0, 0, 0); for (let r = 0; r < 5; r++) for (let i = 0; i < 10; i++) { put(dr, box(0.112, 0.122, 0.02), wp, -0.563 + i * 0.125, 0.27 - r * 0.136, 0.172); put(dr, new THREE.SphereGeometry(0.008, 8, 6), toon(C.gold), -0.563 + i * 0.125, 0.27 - r * 0.136, 0.186); }
  Object.assign(G.userData, { counter: CT, kuji, front: D / 2 });
  return G;
}

// ---------------------------------------------------------------- 絵馬掛け・結び所
export const EMA_W = 0.19, EMA_H = 0.135;
/** 絵馬の絵：ひつじ年。text があれば、願いごとの面 */
export function emaPicture(text = null, seed = 0, by = '') {
  return paint(384, 272, (g, a, b) => {
    g.fillStyle = '#ecc98f'; g.fillRect(0, 0, a, b); g.strokeStyle = 'rgba(150,98,52,.28)'; g.lineWidth = 2.5; for (let i = 0; i < 8; i++) { const y = (i + 0.5) * b / 8; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(a * 0.3, y + 9 * Math.sin(i + seed), a * 0.7, y - 9, a, y + 4); g.stroke(); }
    if (text !== null) {
      const L = text.split('\n'), z = Math.min(46, 300 / Math.max(...L.map((t) => t.length)), 150 / L.length); g.fillStyle = '#33211a'; g.font = `700 ${z}px "Klee","Klee One","Yuji Syuku","Hiragino Maru Gothic ProN",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; L.forEach((t, i) => g.fillText(t, a / 2, b * 0.56 + (i - (L.length - 1) / 2) * z * 1.25)); if (by) { g.font = `600 24px "Klee","Klee One","Hiragino Maru Gothic ProN",sans-serif`; g.textAlign = 'right'; g.fillText(by, a - 28, b - 24); }
      return;
    }
    const sky = ['#f7d9a8', '#cfe6e4', '#f8d3cf', '#e8dcc0'][seed % 4]; g.fillStyle = sky; g.beginPath(); g.ellipse(a / 2, b * 0.60, a * 0.40, b * 0.36, 0, 0, 7); g.fill();
    if (seed % 2) { g.fillStyle = '#e0482f'; g.beginPath(); g.arc(a * 0.72, b * 0.42, 30, 0, 7); g.fill(); }
    kasumi(g, a * 0.26, b * 0.44, 110, 12, { seed }); ume(g, a * 0.17, b * 0.72, 24, { rot: seed }); ume(g, a * 0.86, b * 0.76, 20, { rot: seed + 1, fill: '#fff6ea', deep: '#f6b9b4' }); matsu(g, a * 0.84, b * 0.58, 26);
    // ひつじ
    const x = a * 0.5, y = b * 0.62; g.fillStyle = '#fffaf0'; g.strokeStyle = '#6b4636'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i < 12; i++) { const q = (i / 12) * TAU; g.moveTo(x + Math.cos(q) * 50 + 20, y + Math.sin(q) * 32); g.arc(x + Math.cos(q) * 50, y + Math.sin(q) * 32, 20, 0, 7); } g.stroke(); g.fill(); g.beginPath(); g.ellipse(x, y, 56, 38, 0, 0, 7); g.fill();
    g.fillStyle = '#6b4636'; for (const q of [-26, -10, 14, 30]) g.fillRect(x + q, y + 42, 8, 22);
    g.fillStyle = '#f6cfa8'; g.beginPath(); g.ellipse(x - 54, y - 12, 23, 27, 0.1, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fffaf0'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x - 70 + i * 11, y - 38 + Math.abs(i - 1.5) * 3, 10, 0, 7); g.fill(); }
    g.strokeStyle = '#d8912c'; g.lineWidth = 8; g.beginPath(); g.arc(x - 34, y - 16, 12, 2.6, 8.2); g.stroke(); g.fillStyle = '#33211a'; g.beginPath(); g.arc(x - 62, y - 14, 3.6, 0, 7); g.arc(x - 50, y - 14, 3.6, 0, 7); g.fill();
  });
}
export function emaShape() {
  const s = new THREE.Shape(), w = EMA_W / 2, h = EMA_H; s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, h * 0.70); s.lineTo(0, h); s.lineTo(-w, h * 0.70); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false }), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / EMA_W + 0.5, p.getY(i) / h);
  return g;
}
const WISH = ['家内安全', '本を百冊\n読めますように', '健康第一', '合格祈願', 'みんな\nなかよく', '良いご縁が\nありますように', 'おいしいものを\nたくさん', '世界平和', '今年も\n笑って過ごす', 'バグが\n減りますように'];
export function emakake() {
  const G = new THREE.Group(), w = toon(C.wood), wd = toon(C.woodDark), W = 2.9;
  for (const s of [-1, 1]) { put(G, box(0.12, 2.1, 0.12), w, (s * W) / 2, 1.05, 0); put(G, box(0.16, 0.14, 0.8), wd, (s * W) / 2, 0.07, 0); }
  put(G, box(W + 0.3, 0.1, 0.1), w, 0, 2.05, 0); put(G, box(W - 0.1, 1.2, 0.03), toon(0xb07c4f), 0, 1.22, -0.05);
  const bar = [1.70, 1.38, 1.06]; for (const y of bar) put(G, box(W - 0.1, 0.035, 0.04), wd, 0, y + 0.02, 0);
  gable(G, { half: W / 2 + 0.3, front: [0.55, 2.02], back: [-0.55, 2.02], ridge: 2.38, lift: 0.07, thick: 0.05 });
  const sign = plate('絵馬', 0.5, 0.2, { vertical: false }); sign.position.set(0, 1.94, 0.10); G.add(sign);
  const shape = emaShape(), R = rng(31), pics = [0, 1, 2, 3].map((k) => toon(0xffffff, { map: emaPicture(null, k) })), words = WISH.map((t, k) => toon(0xffffff, { map: emaPicture(t, k) })), cord = toon(C.red);
  bar.forEach((y, r) => { for (let i = 0; i < 12; i++) { if (r === 1 && (i === 5 || i === 6)) continue; for (let k = 0; k < 1 + ((R() * 2) | 0); k++) { const x = -W / 2 + 0.23 + i * 0.222 + (R() - 0.5) * 0.03, q = R(); put(G, shape, q < 0.5 ? pics[(R() * 4) | 0] : words[(R() * words.length) | 0], x, y - 0.185 - k * 0.018, 0.022 + k * 0.014, -0.04, 0, (R() - 0.5) * 0.10); } put(G, box(0.012, 0.06, 0.006), cord, -W / 2 + 0.23 + i * 0.222, y - 0.022, 0.03); } });
  Object.assign(G.userData, { slot: [-W / 2 + 0.23 + 5.5 * 0.222, bar[1] - 0.185, 0.05] });
  return G;
}

/** 結び所：縄に、おみくじが結んである。slot は、自分のおみくじを結ぶ所 */
export function musubi() {
  const G = new THREE.Group(), w = toon(C.wood), W = 2.3, paper = toon(C.paper, { side: D2 }), pink = toon(0xffd9d4, { side: D2 });
  for (const s of [-1, 1]) { put(G, cyl(0.06, 0.065, 1.7, 12), w, (s * W) / 2, 0.85, 0); put(G, lathe([[0.075, 0], [0.085, 0.03], [0.06, 0.05], [0.085, 0.12], [0, 0.2]], 12), toon(C.gold), (s * W) / 2, 1.7, 0); put(G, box(0.14, 0.12, 0.6), toon(C.woodDark), (s * W) / 2, 0.06, 0); }
  put(G, cyl(0.03, 0.03, W + 0.3, 10), w, 0, 1.6, 0, 0, 0, Math.PI / 2);
  const R = rng(77), knot = (() => { const g = new THREE.BufferGeometry(), P = [], I = [], quad = (a, b, c, d) => { const o = P.length / 3; P.push(...a, ...b, ...c, ...d); I.push(o, o + 1, o + 2, o, o + 2, o + 3); }; quad([-0.016, -0.012, 0.012], [0.016, -0.012, 0.012], [0.016, 0.016, 0.014], [-0.016, 0.016, 0.014]); quad([-0.012, -0.01, 0.010], [0.002, -0.01, 0.013], [-0.018, -0.105, 0.016], [-0.034, -0.098, 0.014]); quad([-0.002, -0.01, 0.013], [0.012, -0.01, 0.010], [0.036, -0.088, 0.013], [0.021, -0.097, 0.016]); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; })();
  const rows = [1.40, 1.14, 0.88]; rows.forEach((y, r) => { put(G, cyl(0.011, 0.011, W, 6), toon(C.straw), 0, y, 0, 0, 0, Math.PI / 2); for (let i = 0; i < 46; i++) { const x = -W / 2 + 0.09 + (i * (W - 0.18)) / 45; if (r === 0 && Math.abs(x) < 0.07) continue; if (R() < 0.12) continue; for (const q of [1, -1]) put(G, knot, R() < 0.12 ? pink : paper, x + (R() - 0.5) * 0.02, y + (R() - 0.5) * 0.006, 0.002 * q, 0, q > 0 ? 0 : Math.PI, (R() - 0.5) * 0.24); } });
  const sign = plate('おみくじ結び所', 1.15, 0.2, { vertical: false }); sign.position.set(0, 1.74, 0.03); G.add(sign);
  const mine = put(G, knot, toon(0xfff1d2, { side: D2, glow: 0x3c2a10 }), 0, rows[0], 0.012); mine.scale.setScalar(1.35); mine.visible = false; mine.userData.dynamic = true;
  Object.assign(G.userData, { mine, slot: [0, rows[0], 0.02] });
  return G;
}

// ---------------------------------------------------------------- のぼり
/** のぼり。布は、毎コマ点を動かす（影もいっしょに揺れる） */
export function nobori(text, color = '#d8402c', ink = '#fff8ea') {
  const G = new THREE.Group(), H = 1.85, W = 0.5, t = paint(256, 948, (g, a, b) => { g.fillStyle = color; g.fillRect(0, 0, a, b); pattern(g, 'asanoha', 0, 0, a, 150, 74, { line: 'rgba(255,255,255,.35)', width: 0.03 }); pattern(g, 'seigaiha', 0, b - 130, a, 130, 64, { line: 'rgba(255,255,255,.40)', alt: color, width: 0.035 }); const n = [...text].length, z = Math.min(165, 640 / n); column(g, text, a / 2, 170 + z * 0.5 + (640 - n * z * 1.03) / 2, z, 1.03, ink, 800); });
  put(G, cyl(0.02, 0.024, 2.9, 10), toon(0xfffaf0), 0, 1.45, 0); put(G, new THREE.SphereGeometry(0.035, 12, 8), toon(C.gold), 0, 2.92, 0); put(G, cyl(0.011, 0.011, W + 0.06, 8), toon(0xfffaf0), W / 2, 2.78, 0, 0, 0, Math.PI / 2); put(G, cyl(0.12, 0.14, 0.12, 14), toon(C.stoneDark), 0, 0.06, 0);
  const g = new THREE.PlaneGeometry(W, H, 6, 14); g.translate(W / 2 + 0.03, 2.75 - H / 2, 0); const flag = put(G, g, toon(0xffffff, { map: t, side: D2 })); flag.userData.dynamic = true; flag.userData.rest = g.attributes.position.array.slice();
  G.userData.flag = flag;
  return G;
}
export function wave(flag, t, ph) {
  const p = flag.geometry.attributes.position, r = flag.userData.rest; for (let i = 0; i < p.count; i++) { const x = r[i * 3], y = r[i * 3 + 1], k = Math.min(Math.max(x / 0.53, 0), 1), d = (2.75 - y) / 1.85; p.setXYZ(i, x - 0.02 * k * d, y + 0.008 * Math.sin(t * 2 + x * 8) * k, k * (0.04 + 0.05 * d) * Math.sin(t * 2.3 + x * 5 - y * 2.1 + ph) + 0.05 * k * d * Math.sin(t * 0.7 + ph)); }
  p.needsUpdate = true; flag.geometry.computeVertexNormals();
}

// ---------------------------------------------------------------- 狛ひつじ
/** 石のひつじ。よだれかけは赤。open：口を開けているほう（阿） */
export function komahitsuji(open = true) {
  const G = new THREE.Group(), st = toon(0xd9d3c6), sd = toon(C.stoneDark), lit = toon(0xe7e2d7), bib = toon(C.red);
  put(G, slab(1.15, 0.28, 1.35, 0.04), sd, 0, 0.14, 0); put(G, slab(0.92, 0.62, 1.12, 0.04), toon(C.stone), 0, 0.59, 0); put(G, slab(1.06, 0.14, 1.26, 0.035), sd, 0, 0.97, 0);
  const name = plate('奉納', 0.3, 0.46, { ground: '#c9c3b6', ink: '#5d564c', px: 256 }); name.position.set(0, 0.6, 0.552); G.add(name);
  const S = new THREE.Group(); S.position.y = 1.04; G.add(S);
  const body = put(S, new THREE.SphereGeometry(0.32, 24, 16), lit, 0, 0.42, -0.10); body.scale.set(0.95, 1.12, 1.18);
  const R = rng(open ? 3 : 4); for (let i = 0; i < 62; i++) { const y = 1 - (2 * (i + 0.5)) / 62, a = i * 2.39996, q = Math.sqrt(1 - y * y); if (q * Math.sin(a) > 0.72 && y > -0.2) continue; const r = 0.088 + R() * 0.022; put(S, new THREE.SphereGeometry(r, 12, 9), lit, Math.cos(a) * q * 0.29, 0.42 + y * 0.335, -0.10 + Math.sin(a) * q * 0.355); }
  for (const s of [-1, 1]) { put(S, cyl(0.065, 0.075, 0.42, 14), st, s * 0.135, 0.20, 0.17); put(S, slab(0.15, 0.07, 0.2, 0.02), st, s * 0.135, 0.035, 0.21); put(S, slab(0.16, 0.08, 0.24, 0.02), st, s * 0.21, 0.04, -0.12); }
  const H = new THREE.Group(); H.position.set(0, 0.86, 0.17); S.add(H);
  put(H, new THREE.SphereGeometry(0.175, 22, 16), st, 0, 0, 0.04).scale.set(0.92, 1.0, 1.05); put(H, new THREE.SphereGeometry(0.105, 18, 12), st, 0, -0.055, 0.17).scale.set(1.0, 0.8, 0.95);
  for (let i = 0; i < 15; i++) { const a = (i / 15) * TAU; put(H, new THREE.SphereGeometry(0.066, 12, 9), lit, Math.cos(a) * 0.125, 0.145 + 0.02 * Math.sin(i * 3), 0.0 + Math.sin(a) * 0.115); } put(H, new THREE.SphereGeometry(0.11, 14, 10), lit, 0, 0.185, 0);
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => { const k = i / 15, a = 1.9 - k * 6.4, r = 0.115 * (1 - 0.55 * k); return new THREE.Vector3(s * (0.155 + 0.075 * k), 0.02 + Math.sin(a) * r, -0.02 + Math.cos(a) * r); })), g = new THREE.TubeGeometry(c, 36, 1, 10), p = g.attributes.position;
    for (let i = 0; i <= 36; i++) { const o = c.getPointAt(i / 36), r = 0.046 * (1 - 0.72 * (i / 36)); for (let j = 0; j <= 10; j++) { const q = i * 11 + j; p.setXYZ(q, o.x + (p.getX(q) - o.x) * r, o.y + (p.getY(q) - o.y) * r, o.z + (p.getZ(q) - o.z) * r); } } g.computeVertexNormals(); put(H, g, toon(C.stone));
    put(H, new THREE.SphereGeometry(0.018, 10, 8), toon(0x5a534a), s * 0.072, 0.025, 0.196); put(H, new THREE.SphereGeometry(0.04, 12, 8), st, s * 0.20, -0.045, 0.03).scale.set(1.5, 0.55, 0.8);
  }
  put(H, box(0.05, 0.012, 0.012), toon(0x5a534a), 0, -0.035, 0.268); if (open) put(H, new THREE.SphereGeometry(0.036, 12, 8), toon(0x8d5a50), 0, -0.10, 0.232).scale.set(1.15, 0.75, 0.7); else put(H, box(0.075, 0.01, 0.01), toon(0x5a534a), 0, -0.098, 0.258);
  // よだれかけ
  const b = new THREE.Shape(); b.moveTo(-0.17, 0.05); b.quadraticCurveTo(0, -0.02, 0.17, 0.05); b.quadraticCurveTo(0.19, -0.16, 0, -0.24); b.quadraticCurveTo(-0.19, -0.16, -0.17, 0.05); const bg = new THREE.ExtrudeGeometry(b, { depth: 0.014, bevelEnabled: false, curveSegments: 10 }), bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) bp.setZ(i, bp.getZ(i) - 1.5 * bp.getX(i) ** 2 + 0.25 * bp.getY(i)); bg.computeVertexNormals(); put(S, bg, bib, 0, 0.70, 0.325, 0.14);
  put(S, new THREE.SphereGeometry(0.035, 14, 10), toon(C.gold), 0, 0.715, 0.345);
  return G;
}

// ---------------------------------------------------------------- 縁台と野点傘・甘酒
export function endai() {
  const G = new THREE.Group(), red = toon(0xd23b2c), wd = toon(C.woodDark);
  for (const x of [-0.85, 0.95]) { put(G, slab(1.5, 0.05, 0.72, 0.012), toon(C.woodPale), x, 0.42, 0); put(G, box(1.54, 0.014, 0.66), red, x, 0.452, 0); put(G, box(1.54, 0.16, 0.01), red, x, 0.37, 0.335); put(G, box(1.54, 0.16, 0.01), red, x, 0.37, -0.335); for (const a of [-0.62, 0.62]) for (const b of [-0.26, 0.26]) put(G, box(0.07, 0.4, 0.07), wd, x + a, 0.2, b); }
  const U = new THREE.Group(); U.position.set(0.05, 0, -0.62); U.rotation.z = 0.05; G.add(U);
  put(U, cyl(0.024, 0.028, 2.5, 10), toon(0x3c2a26), 0, 1.25, 0); put(U, cyl(0.20, 0.24, 0.14, 16), toon(C.stoneDark), 0, 0.07, 0);
  const n = 32, ray = paint(1024, 128, (g, a, b) => { g.fillStyle = '#d93c2b'; g.fillRect(0, 0, a, b); g.fillStyle = '#fff0dc'; g.fillRect(0, b * 0.10, a, b * 0.13); g.strokeStyle = 'rgba(110,20,14,.55)'; g.lineWidth = 3; for (let i = 0; i < n; i++) { g.beginPath(); g.moveTo((i * a) / n, 0); g.lineTo((i * a) / n, b); g.stroke(); } });
  put(U, lathe([[1.32, 0], [1.12, 0.16], [0.80, 0.34], [0.42, 0.50], [0.06, 0.60]], n), toon(0xffffff, { map: ray, side: D2 }), 0, 2.10, 0); put(U, cyl(0.03, 0.07, 0.16, 12), toon(0x2c2024), 0, 2.74, 0);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; put(U, cyl(0.006, 0.006, 0.86, 5), toon(C.woodPale), Math.cos(a) * 0.40, 2.22, Math.sin(a) * 0.40, Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15); }
  // 甘酒とお団子
  const tray = new THREE.Group(); tray.position.set(1.24, 0.46, 0.05); G.add(tray); put(tray, slab(0.42, 0.02, 0.28, 0.006), toon(0x5a2c22), 0, 0.01, 0); for (const x of [-0.12, 0.02]) { put(tray, lathe([[0.022, 0], [0.03, 0.006], [0.036, 0.035], [0.034, 0.055], [0.030, 0.055], [0.030, 0.03], [0, 0.025]], 16), toon(0xfffaf0), x, 0.02, -0.04); put(tray, new THREE.CircleGeometry(0.031, 14), toon(0xfff3da), x, 0.066, -0.04, -Math.PI / 2); }
  put(tray, slab(0.17, 0.012, 0.09, 0.004), toon(0xfffaf0), 0.10, 0.027, 0.06); for (let k = 0; k < 2; k++) { put(tray, cyl(0.0025, 0.0025, 0.17, 5), toon(C.woodPale), 0.11, 0.05, 0.045 + k * 0.035, 0, 0, Math.PI / 2); [0xf5a9ae, 0xfffaf0, 0xa9cf8c].forEach((c, i) => put(tray, new THREE.SphereGeometry(0.015, 12, 8), toon(c), 0.066 + i * 0.029, 0.05, 0.045 + k * 0.035)); }
  return G;
}

/** 紅梅・白梅の木 */
export function plumTree(seed = 1, color = 'red', size = 1) {
  const G = new THREE.Group(), R = rng(seed), bark = toon(0x6f4f43), tips = [];
  const limb = (p, d, l, r, n) => { const q = p.clone().addScaledVector(d, l), m = p.clone().lerp(q, 0.5).add(new THREE.Vector3((R() - 0.5) * l * 0.35, (R() - 0.3) * l * 0.2, (R() - 0.5) * l * 0.35)), c = new THREE.CatmullRomCurve3([p, m, q]), g = new THREE.TubeGeometry(c, 6, r, 7), pos = g.attributes.position; for (let i = 0; i <= 6; i++) { const o = c.getPointAt(i / 6), k = 1 - 0.42 * (i / 6); for (let j = 0; j <= 7; j++) { const w = i * 8 + j; pos.setXYZ(w, o.x + (pos.getX(w) - o.x) * k, o.y + (pos.getY(w) - o.y) * k, o.z + (pos.getZ(w) - o.z) * k); } } g.computeVertexNormals(); put(G, g, bark); if (n <= 2) for (let k = 0; k < 4; k++) tips.push(c.getPointAt(0.25 + 0.25 * k)); if (n <= 0) return; const m2 = n > 2 ? 3 : 2; for (let k = 0; k < m2; k++) { const a = (k / m2 + 0.25 * R() + n * 0.17) * TAU, e = new THREE.Vector3(Math.cos(a), 0.10 + R() * 0.55, Math.sin(a)).normalize(); limb(q, d.clone().multiplyScalar(0.42).add(e.multiplyScalar(0.95)).normalize(), l * (0.74 + R() * 0.16), r * 0.60, n - 1); } };
  limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.12, 1, 0.06).normalize(), 1.05, 0.14, 4);
  const [g1, m1] = blossom(color === 'red' ? 1 : 4, 0.085), inst = new THREE.InstancedMesh(g1, m1, tips.length * 7), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(); let i = 0;
  for (const t of tips) for (let k = 0; k < 7; k++) { E.set(R() * 6, R() * 6, R() * 6); M.compose(new THREE.Vector3(t.x + (R() - 0.5) * 0.24, t.y + (R() - 0.5) * 0.22, t.z + (R() - 0.5) * 0.24), Q.setFromEuler(E), new THREE.Vector3().setScalar(0.75 + R() * 0.6)); inst.setMatrixAt(i++, M); }
  inst.castShadow = true; inst.receiveShadow = true; inst.frustumCulled = false; G.add(inst); G.scale.setScalar(size);
  return G;
}

// ---------------------------------------------------------------- 玉垣・社号標・枝道
/** 石の玉垣。from → to の線に並べる（x, z） */
export function tamagaki(lines) {
  const G = new THREE.Group(), st = toon(C.stone), sd = toon(C.stoneDark), post = box(0.15, 0.95, 0.15), big = slab(0.3, 1.25, 0.3, 0.03), cap = slab(0.36, 0.09, 0.36, 0.02);
  for (const [x0, z0, x1, z1] of lines) {
    const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0), n = Math.round(L / 0.34), at = (d) => [x0 + ((x1 - x0) * d) / L, z0 + ((z1 - z0) * d) / L], mid = at(L / 2);
    put(G, box(0.24, 0.16, L), sd, mid[0], 0.08, mid[1], 0, a); put(G, box(0.09, 0.1, L), st, mid[0], 0.80, mid[1], 0, a); put(G, box(0.09, 0.09, L), st, mid[0], 0.42, mid[1], 0, a);
    for (let i = 0; i <= n; i++) { const [x, z] = at((i * L) / n), B = i % 9 === 0; put(G, B ? big : post, st, x, B ? 0.625 : 0.60, z, 0, a); if (B) put(G, cap, sd, x, 1.28, z, 0, a); }
  }
  return G;
}
export function shagohyo(name = '栞神社') {
  const G = new THREE.Group(), st = toon(C.stone), t = paint(256, 1024, (g, a, b) => { g.fillStyle = '#c9c3b6'; g.fillRect(0, 0, a, b); column(g, name, a / 2 + 4, 224, 172, 1.14, '#efe9dd', 800); column(g, name, a / 2, 220, 172, 1.14, '#4d463d', 800); });
  put(G, slab(1.1, 0.24, 1.1, 0.04), toon(C.stoneDark), 0, 0.12, 0); put(G, slab(0.78, 0.24, 0.78, 0.04), st, 0, 0.36, 0); put(G, slab(0.46, 2.1, 0.46, 0.03), st, 0, 1.53, 0); put(G, new THREE.ConeGeometry(0.33, 0.16, 4), st, 0, 2.66, 0, 0, Math.PI / 4); put(G, new THREE.PlaneGeometry(0.42, 1.68), toon(0xffffff, { map: t }), 0, 1.60, 0.2315);
  return G;
}

/** 花びら：風に乗って、ゆっくり降る */
export class Petals {
  constructor(n = 110, area = { x: [-12, 12], y: [0.1, 7], z: [-16, 14] }) {
    const g = new THREE.PlaneGeometry(0.075, 0.06, 2, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.012 * Math.cos(p.getX(i) * 40)); g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, toon(0xffffff, { side: D2, glow: 0x4a3030 }), n); this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = false; this.a = area; const R = rng(5), q = (r) => r[0] + R() * (r[1] - r[0]);
    this.p = Array.from({ length: n }, (_, i) => { this.mesh.setColorAt(i, new THREE.Color([0xffb9c0, 0xfff1ea, 0xff8f9c, 0xffe2a8][(R() * 4) | 0])); return { x: q(area.x), y: q(area.y), z: q(area.z), s: 0.25 + R() * 0.25, a: R() * 6, w: 0.6 + R() * 1.6, k: 0.6 + R() * 0.8 }; });
    this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.V = new THREE.Vector3(); this.S = new THREE.Vector3();
  }
  update(t, dt) {
    const { x: [x0, x1], y: [y0, y1], z: [z0, z1] } = this.a;
    this.p.forEach((p, i) => { p.y -= p.s * dt; p.x += (0.22 + 0.25 * Math.sin(t * p.w + p.a)) * dt; p.z += 0.22 * Math.cos(t * 0.7 * p.w + p.a) * dt; if (p.y < y0) p.y = y1; if (p.x > x1) p.x = x0; if (p.z > z1) p.z = z0; if (p.z < z0) p.z = z1; this.E.set(t * p.w + p.a, t * p.w * 0.7, p.a + t * 0.5 * p.w); this.mesh.setMatrixAt(i, this.M.compose(this.V.set(p.x, p.y, p.z), this.Q.setFromEuler(this.E), this.S.setScalar(p.k))); });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
export { matsu, take, nanten, shiori };

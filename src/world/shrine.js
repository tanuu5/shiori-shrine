// 境内。座標：参道の先（拝殿）が -Z、鳥居が +Z、単位は m。日は鳥居の側から差す（初日の出）。
import * as THREE from 'three';
import { mergeStatic } from '../core/merge.js';
import { toon, put, box, cyl, lathe, slab, paint, column, rng, MINCHO } from './kit.js';

export const C = {
  wood: 0xc4935f, woodDark: 0x8d6240, woodPale: 0xdcb583, floor: 0xb98452, plaster: 0xf6efe2, roof: 0x7fa597, roofDark: 0x5c7f76, roofEdge: 0x4b6660, gold: 0xf0bf4c, goldDark: 0xc08a2a,
  stone: 0xc9c3b6, stoneDark: 0xa39c90, red: 0xe0482f, redDark: 0xb93823, black: 0x37313a, straw: 0xe8cb86, strawDark: 0xcda75c, paper: 0xf4f0ea, green: 0x5d9150, leaf: 0x4f8a57, leafDark: 0x3d7350, trunk: 0x8a6249, bamboo: 0x93bf5a, purple: 0x7b5a9c,
};
export const D2 = THREE.DoubleSide;

/** そりのある屋根の面。profile：棟から軒までの [奥行き, 高さ]、half：横の半分、lift：軒先の両端の反り */
export function sheet(profile, half, { nx = 28, lift = 0.4, thick = 0.16, tuck = 0 } = {}) {
  const P = [], I = [], m = profile.length, at = (i, j, down) => {
    const u = (i / nx) * 2 - 1, k = j / (m - 1), [z, y] = profile[j];
    return [u * (half + tuck * k), y + lift * Math.pow(Math.abs(u), 3.2) * (0.25 + 0.75 * k * k) - down, z];
  };
  const face = (f, flip) => {
    const s = P.length / 3;
    for (let i = 0; i <= nx; i++) for (let j = 0; j < m; j++) P.push(...f(i, j));
    for (let i = 0; i < nx; i++) for (let j = 0; j < m - 1; j++) { const a = s + i * m + j, b = a + m; flip ? I.push(a, b, a + 1, b, b + 1, a + 1) : I.push(a, a + 1, b, b, a + 1, b + 1); }
  };
  face((i, j) => at(i, j, 0), false);
  face((i, j) => at(i, j, thick), true);
  const strip = (n, f, flip) => { const s = P.length / 3; for (let i = 0; i <= n; i++) P.push(...f(i, 0), ...f(i, 1)); for (let i = 0; i < n; i++) { const a = s + i * 2; flip ? I.push(a, a + 2, a + 1, a + 2, a + 3, a + 1) : I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } };
  strip(nx, (i, d) => at(i, m - 1, d * thick), false);
  strip(m - 1, (j, d) => at(nx, j, d * thick), true);
  strip(m - 1, (j, d) => at(0, j, d * thick), false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
export const curve = (from, to, y0, y1, p, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [from + (to - from) * t, y0 + (y1 - y0) * (1 - Math.pow(1 - t, p))]; });

/** しめ縄：3 本をよった縄。真ん中が太い */
function rope(width, r, { twist = 9, sag = 0.12, taper = 0.45, n = 160 } = {}) {
  const geos = [], pts = (k) => Array.from({ length: n + 1 }, (_, i) => {
    const u = (i / n) * 2 - 1, w = r * (1 - taper * Math.pow(Math.abs(u), 2)), a = u * twist * Math.PI + (k * 2 * Math.PI) / 3;
    return new THREE.Vector3((u * width) / 2, -sag * (1 - u * u) + Math.sin(a) * w * 0.5, Math.cos(a) * w * 0.5);
  });
  for (let k = 0; k < 3; k++) {
    const c = new THREE.CatmullRomCurve3(pts(k)), g = new THREE.TubeGeometry(c, n, 1, 8, false), p = g.attributes.position;
    for (let i = 0; i <= n; i++) { const o = c.getPointAt(i / n), u = (i / n) * 2 - 1, w = r * 0.62 * (1 - taper * u * u); for (let j = 0; j <= 8; j++) { const q = i * 9 + j; p.setXYZ(q, o.x + (p.getX(q) - o.x) * w, o.y + (p.getY(q) - o.y) * w, o.z + (p.getZ(q) - o.z) * w); } }
    g.computeVertexNormals();
    geos.push(g);
  }
  return geos;
}

/** 紙垂（しで）。4 枚が、角を重ねて段々に下がる */
export function shide(s = 1, side = 1) {
  const g = new THREE.BufferGeometry(), w = 0.12 * s, h = 0.15 * s, P = [], I = [];
  for (let k = 0; k < 4; k++) {
    const x = side * (k * 0.46 - 0.7) * w, y = -k * h * 0.80, z = (k % 2) * 0.012 * s, i = P.length / 3, t = side * 0.02 * s;
    P.push(x - w / 2, y - t, z, x + w / 2, y + t, z, x + w / 2, y - h + t, z + 0.006 * s, x - w / 2, y - h - t, z + 0.006 * s);
    I.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

export function shimenawa(width, r, n = 4) {
  const G = new THREE.Group();
  for (const g of rope(width, r)) put(G, g, toon(C.straw));
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n) * 2 - 1, x = (u * width) / 2 * 0.86, y = -0.12 * (1 - u * u) - r * 0.8;
    put(G, shide(1.35, x < 0 ? 1 : -1), toon(C.paper, { side: D2 }), x, y, 0.05);
    if (i < n - 1) { const v = ((i + 1) / n) * 2 - 1, tx = (v * width) / 2 * 0.86; put(G, lathe([[0.02, 0.2], [0.05, 0.12], [0.045, 0.06], [0.11, -0.34], [0, -0.33]], 12), toon(C.straw), tx, -0.12 * (1 - v * v) - r * 1.1, 0.02); }
  }
  return G;
}

export function haiden() {
  const G = new THREE.Group(), w = toon(C.wood), wd = toon(C.woodDark), wp = toon(C.woodPale), st = toon(C.stone), gold = toon(C.gold), white = toon(C.plaster);
  // 石の壇と、木の階段
  put(G, slab(12.6, 0.3, 12.4, 0.03), st, 0, 0.15, -1.2);
  put(G, slab(6.4, 0.15, 0.7, 0.03), st, 0, 0.075, 5.3);
  const FLOOR = 1.4;
  for (let i = 0; i < 5; i++) {
    put(G, slab(4.3, 0.09, 0.40, 0.012), wp, 0, 0.3 + 0.22 * (i + 1) - 0.045, 1.52 - i * 0.33);
    put(G, box(4.24, 0.15, 0.04), w, 0, 0.3 + 0.22 * i + 0.09, 1.52 + 0.14 - i * 0.33);
  }
  // 床と縁
  put(G, slab(10.6, 0.14, 7.4, 0.02), toon(C.floor), 0, FLOOR - 0.07, -3.7);
  for (let x = -5.1; x <= 5.11; x += 1.7) put(G, cyl(0.11, 0.12, 1.0, 10), wd, x, 0.8, -0.25);
  // 高欄（手すり）と、金のぎぼし
  const giboshi = lathe([[0.075, 0], [0.085, 0.03], [0.06, 0.05], [0.085, 0.09], [0.11, 0.16], [0.085, 0.24], [0.03, 0.30], [0, 0.35]], 14);
  for (const s of [-1, 1]) {
    for (const [x, z] of [[2.32, -0.12], [5.12, -0.12]]) { put(G, cyl(0.075, 0.075, 0.95, 12), w, s * x, FLOOR + 0.47, z); put(G, giboshi, gold, s * x, FLOOR + 0.94, z); }
    for (const y of [0.32, 0.56, 0.82]) put(G, box(2.9, y > 0.8 ? 0.09 : 0.055, 0.07), w, s * 3.75, FLOOR + y, -0.12);
    for (const y of [0.32, 0.56, 0.82]) put(G, box(0.07, y > 0.8 ? 0.09 : 0.055, 6.8), w, s * 5.12, FLOOR + y, -3.5);
    // 階段の手すり
    put(G, cyl(0.075, 0.075, 1.0, 12), w, s * 2.32, 0.8, 1.72); put(G, giboshi, gold, s * 2.32, 1.3, 1.72);
    for (const y of [0.4, 0.78]) put(G, box(0.07, 0.08, 2.14), w, s * 2.32, 0.92 + y, 0.8, 0.54);
  }
  // 柱
  const TOP = 4.25, pillar = cyl(0.17, 0.18, TOP - FLOOR, 18);
  for (const x of [-4.5, -1.75, 1.75, 4.5]) for (const z of [-1.1, -4.0, -6.9]) if (Math.abs(x) > 2 || z !== -4.0) put(G, pillar, w, x, (TOP + FLOOR) / 2, z);
  // 横の木（長押・貫・桁）
  for (const z of [-1.1, -6.9]) { put(G, box(9.6, 0.26, 0.24), w, 0, TOP - 0.1, z); put(G, box(9.3, 0.2, 0.3), wp, 0, FLOOR + 2.15, z); put(G, box(9.3, 0.14, 0.26), w, 0, FLOOR + 0.07, z); }
  for (const x of [-4.5, 4.5]) { put(G, box(0.24, 0.26, 6.0), w, x, TOP - 0.1, -4); put(G, box(0.3, 0.2, 5.9), wp, x, FLOOR + 2.15, -4); }
  // 金具
  for (const x of [-4.5, -1.75, 1.75, 4.5]) put(G, cyl(0.11, 0.11, 0.04, 6), gold, x, FLOOR + 2.15, -0.94, Math.PI / 2);
  // 壁：両わきは格子戸。真ん中は開けてある
  for (const s of [-1, 1]) {
    put(G, box(2.42, 1.98, 0.05), white, s * 3.12, FLOOR + 1.1, -1.14);
    for (let i = 0; i <= 10; i++) put(G, box(0.045, 1.98, 0.05), wd, s * 3.12 - 1.19 + i * 0.238, FLOOR + 1.1, -1.08);
    for (const y of [0.18, 0.75, 1.32, 1.9]) put(G, box(2.4, 0.05, 0.06), wd, s * 3.12, FLOOR + y, -1.07);
    put(G, box(2.42, 0.36, 0.05), white, s * 3.12, FLOOR + 2.45, -1.12);
    put(G, box(0.06, 2.6, 5.7), white, s * 4.5, FLOOR + 1.35, -4);
    // 開けた戸
    put(G, box(0.06, 1.98, 0.9), wd, s * 1.62, FLOOR + 1.1, -1.6);
  }
  put(G, box(3.4, 0.36, 0.05), white, 0, FLOOR + 2.45, -1.12);
  put(G, box(9.2, 2.9, 0.06), toon(0x9a6b45), 0, FLOOR + 1.4, -6.95);
  put(G, box(9.2, 0.06, 6.0), toon(0x7c573b), 0, TOP + 0.02, -4);
  // 奥の祭壇：神鏡、御幣、榊、鏡餅
  const A = new THREE.Group(); A.position.set(0, FLOOR, -5.4); G.add(A);
  const cloth = toon(0xfffaf0), lac = toon(0x7a3a2c);
  put(A, slab(3.6, 0.5, 1.6, 0.02), wp, 0, 0.25, 0); put(A, slab(2.8, 0.36, 1.0, 0.02), wp, 0, 0.68, -0.25); put(A, slab(1.5, 0.22, 0.6, 0.02), cloth, 0, 0.97, -0.4);
  const mirror = new THREE.Group(); mirror.position.set(0, 1.45, -0.4); mirror.name = 'mirror'; A.add(mirror);
  put(mirror, cyl(0.33, 0.33, 0.035, 48), toon(0xe9f3f7, { glow: 0x9fb8c4 }), 0, 0, 0, Math.PI / 2);
  put(mirror, new THREE.TorusGeometry(0.335, 0.03, 10, 48), gold);
  for (let i = -2; i <= 2; i++) put(mirror, new THREE.TorusGeometry(0.13, 0.045, 8, 20, Math.PI), gold, i * 0.13, -0.36 - Math.abs(i) * 0.01, 0.03 * (i % 2));
  for (const s of [-1, 1]) {
    // 御幣
    put(A, cyl(0.018, 0.018, 0.9, 8), wp, s * 0.92, 1.3, -0.3);
    for (const q of [-1, 1]) put(A, shide(1.1, q), toon(C.paper, { side: D2 }), s * 0.92 + q * 0.10, 1.72, -0.28);
    // 榊
    put(A, lathe([[0.09, 0], [0.11, 0.1], [0.06, 0.2], [0.07, 0.24]], 14), toon(C.paper), s * 1.45, 0.86, -0.2);
    for (let i = 0; i < 9; i++) put(A, new THREE.IcosahedronGeometry(0.14, 0), toon(i % 2 ? C.leaf : C.green), s * 1.45 + Math.sin(i * 2.4) * 0.12, 1.2 + i * 0.05, -0.2 + Math.cos(i * 2.4) * 0.1, i, i * 2);
    // 灯り
    put(A, box(0.24, 0.42, 0.24), toon(0xffe9b8, { glow: 0xffc766 }), s * 1.55, 0.72, 0.5); put(A, box(0.3, 0.05, 0.3), lac, s * 1.55, 0.95, 0.5);
  }
  put(A, box(0.62, 0.1, 0.5), wp, 0, 0.92, 0.35); put(A, box(0.36, 0.26, 0.36), wp, 0, 0.72, 0.35);
  put(A, new THREE.SphereGeometry(0.22, 24, 12), toon(0xfffdf6), 0, 1.06, 0.35).scale.y = 0.55;
  put(A, new THREE.SphereGeometry(0.16, 24, 12), toon(0xfffdf6), 0, 1.24, 0.35).scale.y = 0.55;
  put(A, new THREE.SphereGeometry(0.08, 18, 12), toon(0xff9a3d), 0, 1.38, 0.35);

  // 屋根：前が長く伸びて、階段の上まで覆う（流造）
  const RY = 7.7, RZ = -3.4, front = curve(RZ, 5.05, RY, 3.72, 1.75, 16), back = curve(RZ, -9.4, RY, 4.7, 1.6, 10).map(([z, y]) => [z, y]);
  const flip = (g) => { const ix = g.index; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } g.computeVertexNormals(); return g; };
  const HX = 6.5;
  put(G, sheet(front, HX, { lift: 0.42, thick: 0.13 }), toon(C.roof));
  put(G, flip(sheet(back, HX, { lift: 0.42, thick: 0.13 })), toon(C.roof));
  const drop = (p, d, cut) => p.slice(0, p.length - cut).map(([z, y]) => [z, y - d]);
  put(G, sheet(drop(front, 0.12, 0).map(([z, y], i, a) => [i === a.length - 1 ? z - 0.14 : z, y]), HX - 0.14, { lift: 0.42, thick: 0.13 }), toon(C.roofEdge));
  put(G, sheet(drop(front, 0.24, 0).map(([z, y], i, a) => [i === a.length - 1 ? z - 0.30 : z, y]), HX - 0.3, { lift: 0.42, thick: 0.08 }), w);
  put(G, flip(sheet(drop(back, 0.12, 0), HX - 0.14, { lift: 0.42, thick: 0.2 })), w);
  // 垂木（軒の下に並ぶ木。木口は白）
  const ey = (z) => { for (let i = 0; i < front.length - 1; i++) if (z <= front[i + 1][0]) { const [a, p] = front[i], [b, q] = front[i + 1]; return p + ((q - p) * (z - a)) / (b - a); } return front.at(-1)[1]; };
  const raft = box(0.09, 0.1, 2.3), tip = box(0.095, 0.105, 0.02), slope = Math.atan2(ey(4.6) - ey(2.6), 2);
  for (let i = -18; i <= 18; i++) { const x = i * 0.335, up = 0.42 * Math.pow(Math.abs(x) / HX, 3.2); put(G, raft, wp, x, ey(3.55) - 0.40 + up, 3.55, -slope); put(G, tip, toon(C.paper), x, ey(4.68) - 0.405 + up, 4.69, -slope); }
  // 棟：箱棟・千木・鰹木
  put(G, box(2 * HX - 1.0, 0.5, 0.52), toon(C.roofDark), 0, RY + 0.2, RZ); put(G, box(2 * HX - 0.7, 0.1, 0.72), toon(C.roofEdge), 0, RY + 0.48, RZ);
  for (const x of [-3.4, -1.7, 0, 1.7, 3.4]) { put(G, cyl(0.15, 0.15, 1.15, 14), w, x, RY + 0.68, RZ, Math.PI / 2); for (const s of [-1, 1]) put(G, cyl(0.155, 0.155, 0.06, 14), gold, x, RY + 0.68, RZ + s * 0.57, Math.PI / 2); }
  for (const s of [-1, 1]) for (const q of [-1, 1]) { put(G, box(0.13, 2.7, 0.24), w, s * (HX - 0.55), RY + 0.78, RZ + q * 0.02, q * 0.72); put(G, box(0.14, 0.12, 0.25), gold, s * (HX - 0.55), RY + 0.78 + 1.35 * Math.cos(0.72), RZ + q * 1.35 * Math.sin(0.72), q * 0.72); }

  // 向拝（賽銭箱の上の屋根）の柱と虹梁
  const KZ = 3.15, KX = 2.75, KY = 3.35;
  for (const s of [-1, 1]) { put(G, slab(0.6, 0.18, 0.6, 0.03), st, s * KX, 0.39, KZ); put(G, box(0.3, KY - 0.45, 0.3), w, s * KX, (KY + 0.45) / 2, KZ); put(G, box(0.36, 0.1, 0.36), gold, s * KX, 0.56, KZ); put(G, box(0.5, 0.22, 0.34), wp, s * KX, KY - 0.02, KZ); put(G, box(0.24, 0.24, 4.2), w, s * KX, KY + 0.1, KZ - 2.1); put(G, slab(0.7, 0.2, 0.26, 0.05), wp, s * (KX + 0.45), KY - 0.22, KZ); }
  const beam = new THREE.Shape(); beam.moveTo(-KX, 0); beam.quadraticCurveTo(0, 0.2, KX, 0); beam.lineTo(KX, 0.36); beam.quadraticCurveTo(0, 0.52, -KX, 0.36); beam.closePath();
  put(G, new THREE.ExtrudeGeometry(beam, { depth: 0.26, bevelEnabled: false, curveSegments: 16 }), w, 0, KY - 0.4, KZ - 0.13);
  put(G, box(2 * HX - 1.6, 0.2, 0.22), w, 0, KY + 0.34, KZ + 0.05);
  // 蟇股（金の飾り）
  const kaeru = new THREE.Shape(); kaeru.moveTo(-0.55, 0); kaeru.quadraticCurveTo(-0.3, 0.02, -0.2, 0.2); kaeru.quadraticCurveTo(0, 0.38, 0.2, 0.2); kaeru.quadraticCurveTo(0.3, 0.02, 0.55, 0); kaeru.closePath();
  put(G, new THREE.ExtrudeGeometry(kaeru, { depth: 0.08, bevelEnabled: false }), gold, 0, KY + 0.06, KZ + 0.08);
  // しめ縄
  const S = shimenawa(5.3, 0.21, 4); S.position.set(0, KY - 0.28, KZ + 0.34); G.add(S);
  // 紫の幕（しめ縄の奥）
  const crest = paint(1024, 256, (g, W, H) => {
    g.fillStyle = '#7f5fa3'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) { const x = W * (i + 0.5) / 4, y = H * 0.52; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 66, 0, 7); g.fill(); g.fillStyle = '#7f5fa3'; g.beginPath(); g.arc(x, y, 57, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - 20, y - 42); g.lineTo(x + 20, y - 42); g.lineTo(x + 20, y + 42); g.lineTo(x, y + 24); g.lineTo(x - 20, y + 42); g.closePath(); g.fill(); g.fillStyle = '#7f5fa3'; g.beginPath(); g.arc(x, y - 28, 5, 0, 7); g.fill(); }
  });
  const maku = new THREE.PlaneGeometry(9.0, 0.72, 90, 4), mp = maku.attributes.position;
  for (let i = 0; i < mp.count; i++) { const x = mp.getX(i), y = mp.getY(i), k = 0.5 - y / 0.72; mp.setXYZ(i, x, y - 0.11 * k * Math.abs(Math.sin((x * Math.PI) / 2.25)) + 0.08 * k, Math.sin(x * 9) * 0.03 * k); }
  maku.computeVertexNormals();
  put(G, maku, toon(0xffffff, { map: crest, side: D2 }), 0, FLOOR + 2.52, -0.86);
  return G;
}

/** 賽銭箱。[箱, 小銭の落ちる口の高さ] */
export function saisenbako() {
  const G = new THREE.Group(), w = toon(0xa8713f), wd = toon(0x7d5230), gold = toon(C.gold), W = 1.9, H = 0.72, D = 0.86;
  const front = paint(1024, 400, (g, a, b) => {
    g.fillStyle = '#a8713f'; g.fillRect(0, 0, a, b);
    g.strokeStyle = 'rgba(90,55,28,.35)'; g.lineWidth = 2;
    for (let i = 0; i < 16; i++) { g.beginPath(); const y = (i + 0.5) * b / 16; g.moveTo(0, y); g.bezierCurveTo(a * 0.3, y + 6 * Math.sin(i), a * 0.7, y - 7 * Math.cos(i * 2), a, y + 3); g.stroke(); }
    g.fillStyle = '#f4d489'; g.font = `800 210px ${MINCHO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('納', a * 0.33, b * 0.53); g.fillText('奉', a * 0.67, b * 0.53);
  });
  put(G, box(W - 0.12, H - 0.12, D - 0.12), w, 0, H / 2 + 0.1, 0);
  put(G, new THREE.PlaneGeometry(W - 0.2, H - 0.16), toon(0xffffff, { map: front }), 0, H / 2 + 0.1, D / 2 - 0.055);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { put(G, box(0.12, H + 0.14, 0.12), wd, x * (W / 2 - 0.06), (H + 0.14) / 2, z * (D / 2 - 0.06)); put(G, box(0.135, 0.12, 0.135), gold, x * (W / 2 - 0.06), 0.1, z * (D / 2 - 0.06)); }
  for (const s of [-1, 1]) { put(G, box(W + 0.1, 0.1, 0.13), wd, 0, H + 0.1, s * (D / 2 - 0.02)); put(G, box(0.13, 0.1, D), wd, s * (W / 2), H + 0.1, 0); }
  put(G, box(W - 0.2, 0.02, D - 0.16), toon(0x2c2024), 0, H + 0.02, 0);
  for (let i = 0; i < 9; i++) put(G, box(W - 0.14, 0.055, 0.045), w, 0, H + 0.1, -D / 2 + 0.1 + i * 0.083, 0.78);
  return G;
}

/** 本坪鈴と鈴の緒。緒は、振れるように別の Group にして返す */
export function suzu(length = 2.0) {
  const G = new THREE.Group(), gold = toon(C.gold);
  put(G, new THREE.SphereGeometry(0.2, 28, 20), gold);
  put(G, new THREE.TorusGeometry(0.203, 0.018, 8, 36), toon(C.goldDark), 0, 0, 0, Math.PI / 2);
  put(G, box(0.24, 0.022, 0.035), toon(0x3a2a22), 0, -0.13, 0.15, 0.7);
  put(G, new THREE.TorusGeometry(0.06, 0.018, 8, 20), toon(C.goldDark), 0, 0.24, 0);
  const cord = new THREE.Group(); cord.name = 'cord'; cord.position.y = -0.16; G.add(cord);
  const n = 90, cols = [0xe2483a, 0xece8df, 0x7a55a8];
  for (let k = 0; k < 3; k++) {
    const pts = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * length * 9 + (k * 2 * Math.PI) / 3; return new THREE.Vector3(Math.cos(a) * 0.034, -(i / n) * length, Math.sin(a) * 0.034); });
    put(cord, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, 0.036, 8), toon(cols[k]));
  }
  put(cord, cyl(0.085, 0.085, 0.16, 6), toon(C.woodPale), 0, -length, 0);
  for (let k = 0; k < 9; k++) put(cord, cyl(0.018, 0.024, 0.36, 6), toon(cols[k % 3]), Math.cos(k * 0.7) * 0.055, -length - 0.26, Math.sin(k * 0.7) * 0.055, Math.sin(k) * 0.1, 0, Math.cos(k) * 0.1);
  return G;
}

export function torii({ h = 5.6, w = 5.2, name = '栞神社' } = {}) {
  const G = new THREE.Group(), r = toon(C.red), k = toon(C.black), st = toon(C.stone);
  const lean = 0.035;
  for (const s of [-1, 1]) { put(G, cyl(0.25, 0.29, h - 0.6, 24), r, s * (w / 2), (h - 0.6) / 2 + 0.1, 0, 0, 0, s * lean); put(G, cyl(0.33, 0.36, 0.5, 24), k, s * (w / 2 + (h / 2) * lean * 0.96), 0.27, 0); put(G, cyl(0.46, 0.52, 0.16, 24), st, s * (w / 2 + (h / 2) * lean), 0.08, 0); put(G, cyl(0.34, 0.3, 0.12, 24), k, s * (w / 2 - (h / 2) * lean * 0.8), h - 0.52, 0); }
  put(G, box(w + 1.5, 0.3, 0.2), r, 0, h - 1.45, 0);
  for (const s of [-1, 1]) for (const q of [-1, 1]) put(G, box(0.16, 0.1, 0.3), k, s * (w / 2 - 0.1) + q * 0.32, h - 1.26, 0);
  const bar = (len, y, hh, d, mat, rise) => { const n = 24, sh = new THREE.Shape(); for (let i = 0; i <= n; i++) { const u = (i / n) * 2 - 1; sh[i ? 'lineTo' : 'moveTo']((u * len) / 2, rise * Math.pow(Math.abs(u), 3)); } for (let i = n; i >= 0; i--) { const u = (i / n) * 2 - 1; sh.lineTo((u * (len + 0.16)) / 2, hh + rise * Math.pow(Math.abs(u), 3) * 1.15); } put(G, new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }), mat, 0, y, -d / 2); };
  bar(w + 2.0, h - 0.46, 0.3, 0.44, r, 0.24);
  bar(w + 2.5, h - 0.15, 0.24, 0.62, k, 0.28);
  // 扁額
  const plate = paint(256, 384, (g, a, b) => { g.fillStyle = '#2a2430'; g.fillRect(0, 0, a, b); g.strokeStyle = '#f0bf4c'; g.lineWidth = 16; g.strokeRect(14, 14, a - 28, b - 28); column(g, name, a / 2, name.length > 3 ? 84 : 100, name.length > 3 ? 70 : 88, 1.04, '#f7d374'); });
  put(G, box(0.74, 1.02, 0.1), toon(C.gold), 0, h - 0.96, 0.14, -0.1); put(G, new THREE.PlaneGeometry(0.68, 0.96), toon(0xffffff, { map: plate }), 0, h - 0.955, 0.2, -0.1);
  const S = shimenawa(w - 0.7, 0.15, 4); S.position.set(0, h - 1.72, 0.12); G.add(S);
  return G;
}

/** 石灯籠 */
export function toro(s = 1) {
  const G = new THREE.Group(), st = toon(C.stone), sd = toon(C.stoneDark);
  put(G, cyl(0.46, 0.52, 0.2, 6), st, 0, 0.1, 0); put(G, cyl(0.34, 0.42, 0.14, 6), sd, 0, 0.27, 0);
  put(G, lathe([[0.2, 0], [0.165, 0.1], [0.155, 0.45], [0.19, 0.5], [0.155, 0.55], [0.165, 0.9], [0.2, 1.0]], 18), st, 0, 0.34, 0);
  put(G, cyl(0.42, 0.27, 0.16, 6), st, 0, 1.42, 0);
  put(G, cyl(0.24, 0.24, 0.38, 6), toon(0xffe2a6, { glow: 0xffb648 }), 0, 1.69, 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; put(G, box(0.07, 0.4, 0.07), st, Math.cos(a) * 0.25, 1.69, Math.sin(a) * 0.25, 0, -a); }
  put(G, lathe([[0.02, 0.34], [0.12, 0.3], [0.3, 0.16], [0.56, 0.08], [0.6, 0.02], [0.5, 0], [0, 0]], 6), st, 0, 1.88, 0);
  put(G, lathe([[0.09, 0], [0.11, 0.04], [0.09, 0.09], [0.12, 0.16], [0.09, 0.26], [0, 0.36]], 14), st, 0, 2.2, 0);
  G.scale.setScalar(s);
  return G;
}

/** 提灯をつるした台（献灯） */
export function lanterns(words, { w = 4.6, h = 2.9 } = {}) {
  const G = new THREE.Group(), wd = toon(C.woodDark), n = words.length;
  for (const s of [-1, 1]) { put(G, box(0.12, h, 0.12), wd, (s * w) / 2, h / 2, 0); put(G, box(0.5, 0.1, 0.5), wd, (s * w) / 2, 0.05, 0); }
  put(G, box(w + 0.5, 0.12, 0.14), wd, 0, h - 0.1, 0); put(G, box(w + 0.2, 0.08, 0.1), wd, 0, h - 1.15, 0);
  const roof = new THREE.Shape([[-0.42, 0], [0.42, 0], [0.03, 0.22], [-0.03, 0.22]].map((p) => new THREE.Vector2(...p)));
  const rg = new THREE.ExtrudeGeometry(roof, { depth: w + 0.8, bevelEnabled: false }); rg.rotateY(Math.PI / 2); rg.translate(-(w + 0.8) / 2, 0, 0); put(G, rg, toon(C.roofDark), 0, h - 0.02, 0);
  words.forEach((t, i) => {
    const x = ((i + 0.5) / n - 0.5) * (w - 0.3), tex = paint(512, 256, (g, a, b) => {
      g.fillStyle = '#fff6e2'; g.fillRect(0, 0, a, b); g.fillStyle = '#d8402c'; g.fillRect(0, 0, a, 34); g.fillRect(0, b - 34, a, 34);
      g.strokeStyle = 'rgba(150,110,70,.28)'; g.lineWidth = 2; for (let y = 34; y < b - 30; y += 15) { g.beginPath(); g.moveTo(0, y); g.lineTo(a, y); g.stroke(); }
      const L = [...t].length, z = Math.min(66, 178 / L); for (const q of [0.25, 0.75]) column(g, t, a * q, b / 2 - ((L - 1) * z * 1.02) / 2, z, 1.02, '#201612', 800);
    });
    const R = [[0.13, 0], [0.19, 0.04], [0.225, 0.12], [0.235, 0.27], [0.225, 0.42], [0.19, 0.50], [0.13, 0.54]];
    put(G, lathe(R, 24), toon(0xffffff, { map: tex, glow: 0x6b4a22 }), x, h - 0.98, 0, 0, Math.PI / 2);
    put(G, cyl(0.135, 0.135, 0.06, 18), toon(C.black), x, h - 0.41, 0); put(G, cyl(0.135, 0.135, 0.05, 18), toon(C.black), x, h - 0.995, 0); put(G, cyl(0.012, 0.012, 0.24, 6), wd, x, h - 0.27, 0);
  });
  return G;
}

export function kadomatsu() {
  const G = new THREE.Group(), b = toon(C.bamboo), cut = toon(0xf3efc4);
  put(G, cyl(0.34, 0.36, 0.5, 24), toon(C.straw), 0, 0.25, 0);
  for (const y of [0.1, 0.25, 0.4]) put(G, new THREE.TorusGeometry(0.36, 0.022, 8, 32), toon(C.strawDark), 0, y, 0, Math.PI / 2);
  for (const [x, z, h] of [[0, 0.02, 1.5], [-0.17, 0.1, 1.15], [0.17, 0.1, 0.95]]) {
    const r = 0.095, g = cyl(r, r, h, 20), p = g.attributes.position; // 斜めに切った竹
    for (let i = 0; i < p.count; i++) if (p.getY(i) > h / 2 - 0.01) p.setY(i, h / 2 + p.getZ(i) * -1.7);
    g.computeVertexNormals();
    put(G, g, b, x, 0.4 + h / 2, z);
    const e = new THREE.CircleGeometry(r * 0.985, 20), q = e.attributes.position; for (let i = 0; i < q.count; i++) { const cx = q.getX(i), cz = q.getY(i); q.setXYZ(i, cx, cz * -1.7 + 0.004, cz); } e.computeVertexNormals();
    put(G, e, toon(0xf3efc4, { side: D2 }), x, 0.4 + h, z);
    for (let y = 0.35; y < h; y += 0.34) put(G, new THREE.TorusGeometry(r + 0.002, 0.009, 6, 20), toon(0x79a646), x, 0.4 + y, z, Math.PI / 2);
  }
  const R = rng(5);
  for (let i = 0; i < 26; i++) { const a = R() * Math.PI * 2, l = 0.34 + R() * 0.3; put(G, new THREE.ConeGeometry(0.05, l, 5), toon(i % 3 ? C.leaf : C.leafDark), Math.cos(a) * 0.27, 0.55 + R() * 0.2, Math.sin(a) * 0.27, Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; put(G, new THREE.IcosahedronGeometry(0.055, 1), toon(i % 2 ? 0xe8475b : 0xffffff), Math.cos(a) * 0.33, 0.6 + (i % 3) * 0.07, Math.sin(a) * 0.33); }
  put(G, new THREE.TorusGeometry(0.1, 0.028, 8, 20), toon(C.red), -0.09, 0.38, 0.37); put(G, new THREE.TorusGeometry(0.1, 0.028, 8, 20), toon(C.paper), 0.09, 0.38, 0.37);
  return G;
}

/** 杉の木立。ぎざぎざの円すいを重ねる */
function cedar(R, h) {
  const G = new THREE.Group(), n = 6;
  put(G, cyl(0.16, 0.3, h * 0.4, 9), toon(C.trunk), 0, h * 0.2, 0);
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1), r = (1 - k * 0.78) * h * 0.17, hh = h * 0.28, g = new THREE.ConeGeometry(r, hh, 11, 1), p = g.attributes.position, off = R() * 7;
    for (let j = 0; j < p.count; j++) if (p.getY(j) < 0) { const a = Math.atan2(p.getZ(j), p.getX(j)), w = 1 + 0.17 * Math.sin(a * 5 + off) + 0.08 * Math.sin(a * 11 + off * 2); p.setXYZ(j, p.getX(j) * w, p.getY(j) - 0.10 * h * 0.17 * Math.sin(a * 5 + off), p.getZ(j) * w); }
    g.computeVertexNormals();
    put(G, g, toon([C.leafDark, 0x47805a, C.leaf][(i + (off | 0)) % 3]), 0, h * (0.30 + k * 0.58), 0, 0, R() * 6);
  }
  return G;
}
export function forest(seed = 3) {
  const G = new THREE.Group(), R = rng(seed), add = (x, z, h) => { const t = cedar(R, h); t.position.set(x, 0, z); t.rotation.y = R() * 6; G.add(t); };
  for (const s of [-1, 1]) for (let z = -34; z < 22; z += 3.6) { add(s * (13.5 + R() * 2.5), z + R() * 2, 10 + R() * 5); add(s * (18.5 + R() * 4), z + R() * 2, 12 + R() * 6); }
  for (let x = -13; x <= 13; x += 3.4) { add(x + R(), -35 - R() * 4, 13 + R() * 6); add(x + R(), -41 - R() * 4, 15 + R() * 6); }
  mergeStatic(G);
  return G;
}

export function ground() {
  const G = new THREE.Group(), R = rng(11);
  const pebble = paint(1024, 1024, (g, a, b) => {
    g.fillStyle = '#dcd4c4'; g.fillRect(0, 0, a, b);
    for (let i = 0; i < 5200; i++) { const x = R() * a, y = R() * b, r = 3 + R() * 5, v = R(); g.fillStyle = v < 0.4 ? '#cbc2b1' : v < 0.7 ? '#e9e2d4' : v < 0.9 ? '#d3c9b8' : '#b9b0a2'; for (const dx of [0, a, -a]) for (const dy of [0, b, -b]) { if (x + dx < -9 || x + dx > a + 9 || y + dy < -9 || y + dy > b + 9) continue; g.beginPath(); g.ellipse(x + dx, y + dy, r, r * (0.55 + 0.4 * R()), R() * 3, 0, 7); g.fill(); } }
  }, { repeat: [40, 40], aniso: 16 });
  const f = put(G, new THREE.PlaneGeometry(130, 130), toon(0xffffff, { map: pebble }), 0, 0, 0, -Math.PI / 2); f.castShadow = false;
  // 参道の石だたみ
  const paving = paint(1024, 2048, (g, a, b) => {
    g.fillStyle = '#9c9488'; g.fillRect(0, 0, a, b);
    const rows = 12, rh = b / rows;
    for (let r = 0; r < rows; r++) { let x = r % 2 ? -0.13 * a : 0; while (x < a) { const w = a * (0.2 + 0.12 * R()), v = R(); const e = Math.min(x + w, a) - (a - (x + w) < 0.1 * a ? 0 : 0); g.fillStyle = v < 0.33 ? '#d9d2c5' : v < 0.66 ? '#cdc6b8' : v < 0.9 ? '#d3ccbf' : '#c2baac'; g.beginPath(); g.roundRect(x + 4, r * rh + 4, e - x - 8, rh - 8, 9); g.fill(); for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(140,130,118,.30)'; g.beginPath(); g.ellipse(x + R() * w, (r + R()) * rh, 2 + R() * 4, 1.5 + R() * 2, 0, 0, 7); g.fill(); } x += w; } }
  }, { repeat: [1, 9], aniso: 16 });
  const p = put(G, new THREE.PlaneGeometry(4.2, 70), toon(0xffffff, { map: paving }), 0, 0.03, 23, -Math.PI / 2); p.castShadow = false;
  for (const s of [-1, 1]) put(G, box(0.22, 0.1, 70), toon(C.stone), s * 2.2, 0.03, 23);
  return G;
}

/** 空：初日の出。日のある側ほど金色 */
export function sky(sun) {
  const G = new THREE.Group(), m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSun: { value: sun.clone() }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.999999; }',
    fragmentShader: /* glsl */ `
      uniform vec3 uSun; uniform float uTime; varying vec3 vD;
      vec3 L(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vD), s = normalize(uSun);
        float y = max(d.y, 0.0), az = dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(s.x, 0.0, s.z))) * 0.5 + 0.5, near = pow(az, 2.5);
        vec3 low = mix(vec3(0.93, 0.90, 0.90), vec3(1.0, 0.86, 0.62), near), mid = mix(vec3(0.70, 0.84, 0.93), vec3(0.98, 0.84, 0.76), near * 0.8), top = vec3(0.42, 0.66, 0.86);
        vec3 c = mix(low, mid, smoothstep(0.0, 0.20, y)); c = mix(c, top, smoothstep(0.10, 0.75, y));
        // 横に流れる雲
        vec2 q = d.xz / (y + 0.16) * vec2(0.55, 1.5) + vec2(uTime * 0.004, 0.0);
        float f = fbm(q * 1.4), k = smoothstep(0.50, 0.60, f) * smoothstep(0.02, 0.14, y) * (1.0 - smoothstep(0.55, 0.95, y));
        c = mix(c, mix(vec3(0.99, 0.96, 0.95), vec3(1.0, 0.90, 0.76), near), k * 0.85);
        c = mix(c, c * vec3(0.93, 0.90, 0.96), smoothstep(0.60, 0.72, f) * k * 0.7);
        float a = dot(d, s);
        c = L(c);
        c += vec3(1.0, 0.72, 0.38) * (0.45 * pow(max(a, 0.0), 60.0) + 0.16 * pow(max(a, 0.0), 8.0));
        c = mix(c, vec3(3.0, 2.6, 2.0), smoothstep(0.9990, 0.9994, a));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.BoxGeometry(500, 500, 500), m);
  dome.frustumCulled = false; dome.renderOrder = -10;
  G.add(dome); G.userData.material = m;
  return G;
}

/** 遠くの山と富士 */
export function mountains() {
  const G = new THREE.Group(), flat = (c) => new THREE.MeshBasicMaterial({ color: c, fog: false, side: D2 });
  const ridge = (seed, dist, base, amp, color, a0, a1) => { const R = rng(seed), n = 160, P = [], I = [], ph = Array.from({ length: 6 }, () => R() * 9); for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + (a1 - a0) * t, y = base + amp * (0.5 * Math.sin(t * 9 + ph[0]) + 0.3 * Math.sin(t * 21 + ph[1]) + 0.16 * Math.sin(t * 47 + ph[2]) + 0.07 * Math.sin(t * 101 + ph[3])); P.push(Math.sin(a) * dist, -6, Math.cos(a) * dist, Math.sin(a) * dist, y, Math.cos(a) * dist); if (i < n) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const m = new THREE.Mesh(g, flat(color)); G.add(m); return m; };
  ridge(4, 330, 13, 7, 0xd9b9ae, -1.5, 1.5);
  // 富士：頂に雪
  const F = new THREE.Group(), prof = (t) => Math.pow(1 - t, 2.1); // 裾へ長く伸びる
  const H = 50, W = 118, body = new THREE.Shape(), snow = new THREE.Shape(), top = 0.075;
  body.moveTo(-W, 0); for (let i = 0; i <= 40; i++) { const t = 1 - i / 40; body.lineTo(-W * (top + (1 - top) * t), H * prof(t)); } for (let i = 0; i <= 40; i++) { const t = i / 40; body.lineTo(W * (top + (1 - top) * t), H * prof(t)); } body.closePath();
  F.add(new THREE.Mesh(new THREE.ShapeGeometry(body), flat(0xb8a3bb)));
  const edge = 0.24, zig = 15; snow.moveTo(-W * (top + (1 - top) * edge), H * prof(edge)); for (let i = 0; i <= 12; i++) { const t = edge * (1 - i / 12); snow.lineTo(-W * (top + (1 - top) * t), H * prof(t)); } for (let i = 0; i <= 12; i++) { const t = (edge * i) / 12; snow.lineTo(W * (top + (1 - top) * t), H * prof(t)); }
  for (let i = 1; i < zig; i++) { const u = 1 - (2 * i) / zig; snow.lineTo(u * W * (top + (1 - top) * edge), H * prof(edge) * (i % 2 ? 0.80 + 0.12 * Math.sin(i * 3) : 1.12)); } snow.closePath();
  const s = new THREE.Mesh(new THREE.ShapeGeometry(snow), flat(0xfff3ea)); s.position.z = 0.6; F.add(s);
  F.position.set(-57, 2, 318); F.rotation.y = Math.PI; G.add(F);
  ridge(9, 300, 9, 5, 0xb99fa6, -1.3, 1.3);
  ridge(21, 270, 5, 4, 0x93a596, -1.4, 1.4);
  return G;
}

/** 日の光。影はまわり 24 m */
export function lights(scene, sun) {
  const lit = [1.05, 0.985, 0.86], dim = [0.55, 0.60, 0.82];
  const amb = new THREE.AmbientLight(new THREE.Color().setRGB(...dim), Math.PI);
  const dir = new THREE.DirectionalLight(new THREE.Color().setRGB(...lit.map((x, i) => Math.max(x - dim[i], 0))), Math.PI);
  dir.position.copy(sun).multiplyScalar(60);
  dir.castShadow = true;
  dir.shadow.mapSize.set(4096, 4096);
  Object.assign(dir.shadow.camera, { left: -22, right: 22, top: 24, bottom: -16, near: 1, far: 140 });
  dir.shadow.bias = -0.0006; dir.shadow.normalBias = 0.03; dir.shadow.radius = 1.6;
  scene.add(amb, dir, dir.target);
  return { amb, dir };
}

/** 全部を組む */
export function buildShrine(scene, sun) {
  const W = new THREE.Group(), at = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; W.add(o); return o; };
  const S = sky(sun); scene.add(S, mountains());
  at(ground(), 0, 0, 0);
  const H = at(haiden(), 0, 0, -18);
  at(saisenbako(), 0, 0.3, -18 + 2.46);
  const bells = [-1.14, 1.14].map((x) => { const b = suzu(1.62); b.position.set(x, 2.94, -18 + 3.0); b.userData.dynamic = true; scene.add(b); return b; });
  at(torii(), 0, 0, 8.5);
  for (const s of [-1, 1]) {
    at(toro(1.12), s * 3.6, 0, -9.2); at(toro(1.12), s * 3.6, 0, 1.5);
    at(kadomatsu(), s * 3.75, 0.0, -12.2);
  }
  at(lanterns(['謹賀新年', '御神燈', '奉納', '御神燈', '謹賀新年', '御神燈']), -6.4, 0, -6.6, 0.42);
  at(lanterns(['御神燈', '謹賀新年', '御神燈', '奉納', '御神燈', '謹賀新年']), 6.4, 0, -6.6, -0.42);
  mergeStatic(W);
  scene.add(W, forest());
  return { sky: S, bells, haiden: H };
}

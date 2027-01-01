// 境内を組むための小さな道具：アニメ塗りの材質、形、キャンバスに描く絵。
import * as THREE from 'three';

// 2 段の塗り（日なた／日陰）。境目だけ、ほんの少しなだらかに
const ramp = (() => {
  const n = 128, a = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1, k = Math.min(Math.max((x - 0.03) / 0.07, 0), 1); a[i] = Math.round(255 * k * k * (3 - 2 * k)); }
  const t = new THREE.DataTexture(a, n, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
})();

const cache = new Map();
/** 色 → 塗りの材質（同じ指定は使い回す） */
export function toon(color, o = {}) {
  const key = JSON.stringify([color, o.glow, o.side, o.map?.uuid, o.vertexColors, o.alphaTest]);
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshToonMaterial({ color, gradientMap: ramp, side: o.side ?? THREE.FrontSide, map: o.map ?? null, vertexColors: !!o.vertexColors, alphaTest: o.alphaTest ?? 0 });
  if (o.glow) { m.emissive = new THREE.Color(o.glow === true ? color : o.glow); if (o.map) { m.emissiveMap = o.map; m.emissive.set(o.glow === true ? 0xffffff : o.glow); } m.emissiveIntensity = o.power ?? 1; }
  cache.set(key, m);
  return m;
}

export function put(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (r0, r1, h, n = 20, open = false) => new THREE.CylinderGeometry(r0, r1, h, n, 1, open);
export const lathe = (pts, n = 24) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(Math.max(x, 0.0001), y)), n);

/** 角を落とした箱（木や石の角に、細い面が出る） */
export function slab(w, h, d, b = 0.02) {
  const s = new THREE.Shape(), x = w / 2 - b, z = d / 2 - b;
  s.moveTo(-x, -z); s.lineTo(x, -z); s.lineTo(x, z); s.lineTo(-x, z); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, steps: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, b - h / 2, 0);
  return g;
}

/** キャンバスに描いた絵 */
export function paint(w, h, draw, { repeat = null, aniso = 8 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

export const MINCHO = '"Yuji Syuku","Hiragino Mincho ProN","YuMincho","Noto Serif JP",serif';

/** 縦書きの字 */
export function column(g, text, x, y, size, gap = 1.06, color = '#1c1512', weight = 700) {
  g.fillStyle = color;
  g.font = `${weight} ${size}px ${MINCHO}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [...text].forEach((ch, i) => g.fillText(ch, x, y + i * size * gap));
}

export function rng(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

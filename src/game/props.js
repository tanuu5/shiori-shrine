// 手に持つ物・動く物：柄杓、水の流れ、てのひらの水、硬貨。
import * as THREE from 'three';
import { toon, put, cyl, lathe, paint, MINCHO } from '../world/kit.js';
import { hishaku } from '../world/grounds.js';
import { damp, clamp } from '../core/math.js';
import { ROD } from '../shiori/poses.js';

const V = (a) => new THREE.Vector3(...a), UP = new THREE.Vector3(0, 1, 0), D = Math.PI / 180;

/** 上から下へ落ちる水。p0 から、はじめの速さ v で落ち、y1 に着くまで */
export class Stream {
  constructor(scene, { n = 16, r = 0.0075 } = {}) {
    this.n = n; this.r = r; this.k = 0;
    const g = (this.g = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 8 * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((n + 1) * 8 * 3), 3));
    const I = []; for (let i = 0; i < n; i++) for (let j = 0; j < 8; j++) { const a = i * 8 + j, b = i * 8 + ((j + 1) % 8); I.push(a, b, a + 8, b, b + 8, a + 8); } g.setIndex(I);
    this.m = new THREE.Mesh(g, toon(0xc4e9f0, { glow: 0x16343a, side: THREE.DoubleSide })); this.m.frustumCulled = false; this.m.castShadow = false; this.m.visible = false; scene.add(this.m); this.t = 0;
  }
  /** on：流れているか。返すのは、落ちた所（流れていなければ null） */
  set(dt, on, p0, v, y1) {
    this.t += dt; this.k = on ? Math.min(1, this.k + dt * 7) : Math.max(0, this.k - dt * 9);
    this.m.visible = this.k > 0.01; if (!this.m.visible) return null;
    const P = this.g.attributes.position, N = this.g.attributes.normal, h = Math.max(p0.y - y1, 0.02), T = (v.y + Math.sqrt(Math.max(v.y * v.y + 2 * 9.8 * h, 0))) / 9.8;
    let end = null;
    for (let i = 0; i <= this.n; i++) {
      const u = (i / this.n) * (on ? this.k : 1) * T, s = on ? 0 : (1 - this.k) * T, q = Math.min(u + s, T), x = p0.x + v.x * q, y = p0.y + v.y * q - 4.9 * q * q, z = p0.z + v.z * q;
      const r = this.r * (1.25 - 0.45 * (q / T)) * (0.86 + 0.20 * Math.sin(this.t * 26 - i * 1.7)) * (on ? 1 : this.k);
      for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), k = i * 8 + j; P.setXYZ(k, x + c * r * 1.5, y, z + d * r); N.setXYZ(k, c, 0, d); }
      end = [x, y, z];
    }
    P.needsUpdate = N.needsUpdate = true;
    return on && this.k > 0.9 ? end : null;
  }
  remove() { this.m.removeFromParent(); this.g.dispose(); }
}

/** 手に持った柄杓。k：0 ＝ 右手、1 ＝ 左手。pour：水をこぼす傾き（度。正で、自分の側へ）、full：入っている水 */
export class Ladle {
  constructor(scene, girl) {
    this.girl = girl; this.g = hishaku(); this.g.traverse((o) => { if (o.isMesh) { o.castShadow = o.name !== 'water'; o.receiveShadow = true; } }); scene.add(this.g); this.water = this.g.getObjectByName('water');
    this.k = this.kTo = 0; this.kRate = 5; this.pour = this.pourTo = 0; this.full = 0; this.slide = this.slideTo = 0; this.at = null; this.free = 0;   // at：手から離れて置いてある所（free ＝ 1 で、そこ）
    this.cup = new THREE.Vector3(); this.lip = new THREE.Vector3(); this.out = new THREE.Vector3(); this.M = new THREE.Matrix4(); this.q = new THREE.Quaternion();
  }
  update(dt, fwd) {
    this.k = this.k < this.kTo ? Math.min(this.kTo, this.k + dt * this.kRate) : Math.max(this.kTo, this.k - dt * this.kRate);
    this.pour = damp(this.pour, this.pourTo, 9, dt); this.slide = damp(this.slide, this.slideTo, 8, dt);
    const R = this.girl.held('R', ROD), L = this.girl.held('L', ROD), e = this.k * this.k * (3 - 2 * this.k), p = V(R.p).lerp(V(L.p), e), x = V(R.x).multiplyScalar(1 - e).addScaledVector(V(L.x), e).normalize();
    if (!Number.isFinite(x.x) || x.lengthSq() < 0.5) x.set(1, 0, 0);
    let y = UP.clone().addScaledVector(x, -x.y); if (y.lengthSq() < 0.02) y = V(fwd).multiplyScalar(-1).addScaledVector(x, V(fwd).dot(x)); y.normalize();
    const z = x.clone().cross(y), s = z.dot(V(fwd)) > 0 ? -1 : 1, a = this.pour * D * s, y2 = y.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a)), z2 = x.clone().cross(y2);
    this.M.makeBasis(x, y2, z2); this.q.setFromRotationMatrix(this.M); p.addScaledVector(x, this.slide);
    if (this.free > 0 && this.at) { const u = this.free, h = u * u * (3 - 2 * u); p.lerp(this.at.p, h); p.y += 0.14 * Math.sin(Math.PI * u) ** 0.6; this.q.slerp(this.at.q, h); }   // 先に上へ浮かせて、竹に当てない
    this.g.position.copy(p); this.g.quaternion.copy(this.q); this.g.updateMatrixWorld();
    // 合（水の入る所）と、水がこぼれるふち
    const X = new THREE.Vector3(1, 0, 0).applyQuaternion(this.q), Y = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q);
    this.cup.copy(p).addScaledVector(X, 0.405); this.out.copy(Y).multiplyScalar(Y.y).sub(UP); if (this.out.lengthSq() < 1e-5) this.out.set(0, -1, 0); this.out.normalize();
    this.lip.copy(this.cup).addScaledVector(Y, 0.028).addScaledVector(this.out, 0.038); this.open = Y.y;
    const w = this.water; w.visible = this.full > 0.03 && Y.y > 0.80; if (w.visible) { w.position.y = -0.016 + 0.040 * this.full; const k = 0.90 + 0.08 * this.full; w.scale.set(k, k, 1); }
  }
  remove() { this.g.removeFromParent(); }
}

/** てのひらにたまった水 */
export class Palm {
  constructor(scene, girl) { this.girl = girl; this.k = 0; this.m = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10, 0, 7, 0, 1.3), toon(0xaee0ea, { glow: 0x123036 })); this.m.castShadow = false; this.m.visible = false; scene.add(this.m); }
  update(dt, to) { this.k = damp(this.k, to, 6, dt); this.m.visible = this.k > 0.04; if (!this.m.visible) return; // 手のひらの面にそって、まん中に
    const g = this.girl.grip('L', 0.0125, 0.066), n = V(this.girl.grip('L', 0.05, 0.066).p).sub(V(g.p)).normalize(), x = V(g.x).addScaledVector(n, -V(g.x).dot(n)).normalize(), r = 0.026 * Math.sqrt(this.k);
    this.m.position.set(...g.p); this.m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n, x.clone().cross(n))); this.m.scale.set(r * 0.84, r * 0.26, r * 1.02); }
  remove() { this.m.removeFromParent(); this.m.geometry.dispose(); }
}

// ---------------------------------------------------------------- 硬貨（形だけを似せた、架空のもの）
const KINDS = { 1: [0xdfe3e6, 0xaeb5ba, 0], 5: [0xe9bd48, 0xb9852a, 1], 10: [0xc27a4a, 0x8c4e2b, 0], 100: [0xcfd4d8, 0x969fa6, 0] };
const faces = {};
export function coin(v, r = 0.021) {
  const [c, edge, hole] = KINDS[v] || KINDS[5], h = 0.0032, G = new THREE.Group();
  const face = (faces[v] ||= toon(0xffffff, { map: paint(160, 160, (g, a) => { const k = a / 2, hex = (n) => '#' + n.toString(16).padStart(6, '0'); g.fillStyle = hex(c); g.fillRect(0, 0, a, a); g.strokeStyle = hex(edge); g.lineWidth = 7; g.beginPath(); g.arc(k, k, k - 9, 0, 7); g.stroke(); g.fillStyle = hex(edge); g.textAlign = 'center'; g.textBaseline = 'middle'; if (hole) { g.font = `800 38px ${MINCHO}`; g.fillText('ご', k, 32); g.fillText('縁', k, a - 30); } else { g.font = `800 ${v >= 100 ? 62 : 74}px ${MINCHO}`; g.fillText(String(v), k, k + 4); } }) }));
  const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2); if (hole) { const q = new THREE.Path(); q.absarc(0, 0, r * 0.25, 0, Math.PI * 2, true); s.holes.push(q); }
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 20 }), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { u.setXY(i, p.getX(i) / r / 2 + 0.5, p.getY(i) / r / 2 + 0.5); } g.translate(0, 0, -h / 2); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, [face, toon(edge)]); m.castShadow = true; G.add(m);
  return G;
}
export const split = (n) => { const out = []; for (const v of [100, 10, 5, 1]) while (n >= v && !(v === 10 && n % 10 === 5 && n < 100 && n > 11)) { out.push(v); n -= v; } return out; };
/** 案内に出す、硬貨の絵（SVG） */
export function coinSvg(v) {
  const L = split(v), hex = (n) => '#' + n.toString(16).padStart(6, '0'), n = L.length, w = 46 + Math.min(n - 1, 8) * 11;
  return `<svg viewBox="0 0 ${w} 50" aria-hidden="true">${L.slice(0, 9).map((k, i) => { const [c, e, hole] = KINDS[k], x = 23 + i * 11, y = 25 + (i % 2 ? 2 : -1); return `<g><circle cx="${x}" cy="${y}" r="21" fill="${hex(c)}" stroke="${hex(e)}" stroke-width="2.6"/><circle cx="${x}" cy="${y}" r="16.5" fill="none" stroke="${hex(e)}" stroke-width="1.1" opacity=".6"/>${hole ? `<circle cx="${x}" cy="${y}" r="5" fill="#fff6e2" stroke="${hex(e)}" stroke-width="1.6"/>` : i === n - 1 || n < 4 ? `<text x="${x}" y="${y + 6}" text-anchor="middle" font-size="${k >= 100 ? 15 : 18}" font-weight="800" fill="${hex(e)}" font-family="serif">${k}</text>` : ''}</g>`; }).join('')}</svg>`;
}
void put; void cyl; void lathe; void clamp;

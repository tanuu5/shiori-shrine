// 小さな飛び物：しずく・きらめき・花びらの舞い。点ごとに速さを持ち、消えるまで動かす。線（InkPass）は引かない。
import * as THREE from 'three';
import { paint } from '../world/kit.js';

const bare = (o) => { const m = new THREE.MeshBasicMaterial({ toneMapped: false, ...o }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = 0.0;'); }; return m; };
class Pool {
  constructor(scene, geo, mat, n) { this.m = new THREE.InstancedMesh(geo, mat, n); this.m.frustumCulled = false; this.m.count = 0; this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.p = []; this.n = n; scene.add(this.m); this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.V = new THREE.Vector3(); this.S = new THREE.Vector3(); }
  add(o) { if (this.p.length >= this.n) this.p.shift(); this.p.push(o); }
}
export class Fx {
  constructor(scene) {
    const star = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 0.26 : 1; star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } star.closePath();
    this.drops = new Pool(scene, new THREE.SphereGeometry(1, 8, 6), bare({ color: 0xd9f4f7 }), 160);
    this.stars = new Pool(scene, new THREE.ShapeGeometry(star), bare({ color: 0xffffff, side: THREE.DoubleSide }), 90);
    const petal = paint(64, 64, (g, a) => { g.translate(a / 2, a / 2); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(0, 27); g.bezierCurveTo(30, 10, 22, -22, 6, -25); g.lineTo(0, -18); g.lineTo(-6, -25); g.bezierCurveTo(-22, -22, -30, 10, 0, 27); g.fill(); });
    this.leaf = new Pool(scene, new THREE.PlaneGeometry(1, 1), bare({ color: 0xffffff, map: petal, alphaTest: 0.5, side: THREE.DoubleSide }), 160);
    this.time = 0;
  }
  /** しずく。v：はじめの速さ、spread：散り、floor：落ちて消える高さ */
  drop(at, n = 6, { v = [0, 0.6, 0], spread = 0.35, size = 0.005, floor = 0, life = 0.9 } = {}) { const R = Math.random; for (let i = 0; i < n; i++) this.drops.add({ x: at[0], y: at[1], z: at[2], vx: v[0] + (R() - 0.5) * 2 * spread, vy: v[1] + (R() - 0.3) * spread, vz: v[2] + (R() - 0.5) * 2 * spread, s: size * (0.6 + R() * 0.8), t: 0, life, floor }); }
  /** きらめき */
  star(at, n = 8, { r = 0.10, color = 0xfff2b8, size = 0.016, up = 0.12 } = {}) { const R = Math.random; for (let i = 0; i < n; i++) { const a = R() * 6.28, q = r * Math.sqrt(R()); this.stars.add({ x: at[0] + Math.cos(a) * q, y: at[1] + (R() - 0.4) * r, z: at[2] + Math.sin(a) * q, vy: up * (0.4 + R()), s: size * (0.6 + R() * 0.9), t: -R() * 0.45, life: 0.75, c: color, w: R() * 3 }); } }
  /** 花びら・紙ふぶき */
  petals(at, n = 40, { r = 1.6, colors = [0xffb0ba, 0xfff1ea, 0xff8796, 0xf7cf72], up = 1.2, size = 0.055, life = 3.6 } = {}) { const R = Math.random; for (let i = 0; i < n; i++) { const a = R() * 6.28, q = r * Math.sqrt(R()); this.leaf.add({ x: at[0] + Math.cos(a) * q, y: at[1] + R() * 0.6, z: at[2] + Math.sin(a) * q, vx: (R() - 0.5) * 0.9, vy: up * (0.5 + R()), vz: (R() - 0.5) * 0.9, s: size * (0.6 + R() * 0.8), t: -R() * 0.5, life: life * (0.7 + R() * 0.5), c: colors[(R() * colors.length) | 0], w: R() * 6, k: 1 + R() * 3 }); } }
  update(dt, camera) {
    this.time += dt;
    const { drops, stars, leaf } = this, C = (this.C ||= new THREE.Color());
    drops.p = drops.p.filter((p) => (p.t += dt) < p.life && p.y > p.floor);
    drops.p.forEach((p, i) => { p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = 1 + Math.min(Math.hypot(p.vx, p.vy, p.vz) * 0.35, 1.4); drops.m.setMatrixAt(i, drops.M.compose(drops.V.set(p.x, p.y, p.z), drops.Q.identity(), drops.S.set(p.s, p.s * k, p.s))); });
    stars.p = stars.p.filter((p) => (p.t += dt) < p.life);
    stars.p.forEach((p, i) => { const u = Math.max(p.t, 0) / p.life, s = p.s * Math.sin(Math.PI * Math.min(u * 1.15, 1)); if (p.t > 0) p.y += p.vy * dt; stars.Q.copy(camera.quaternion); stars.m.setMatrixAt(i, stars.M.compose(stars.V.set(p.x, p.y, p.z), stars.Q, stars.S.set(s * (1 - 0.25 * Math.sin(u * 9 + p.w)), s, s))); stars.m.setColorAt(i, C.set(p.c)); });
    leaf.p = leaf.p.filter((p) => (p.t += dt) < p.life);
    leaf.p.forEach((p, i) => { if (p.t > 0) { p.vy += (-0.55 - p.vy) * Math.min(1, 2.2 * dt); p.vx *= 1 - 0.8 * dt; p.vz *= 1 - 0.8 * dt; p.x += (p.vx + 0.25 * Math.sin(p.t * p.k + p.w)) * dt; p.y += p.vy * dt; p.z += p.vz * dt; } const s = p.t < 0 ? 0 : p.s * Math.min(1, (p.life - p.t) * 2); leaf.E.set(p.t * p.k + p.w, p.t * 1.3 * p.k, p.w); leaf.m.setMatrixAt(i, leaf.M.compose(leaf.V.set(p.x, p.y, p.z), leaf.Q.setFromEuler(leaf.E), leaf.S.setScalar(s))); leaf.m.setColorAt(i, C.set(p.c)); });
    for (const q of [drops, stars, leaf]) { q.m.count = q.p.length; if (q.p.length) { q.m.instanceMatrix.needsUpdate = true; if (q.m.instanceColor) q.m.instanceColor.needsUpdate = true; } }
  }
}

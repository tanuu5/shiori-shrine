// スカートと髪。もとは シオリ/src/sim.py（位置ベースの計算）。式と数字は同じで、スカートの網だけ粗くできる（COLS×ROWS。もとは 96×33）。
//   スカート  体のまわりの網。縦の列は伸びず、横はプリーツのように開いて閉じる。脚に押し出され、かばんに押さえられる
//   髪        太い毛束ごとの鎖。頭・首・胴・腕の中には入らない
// 描かれた形を、重さと硬さがつり合った姿とみなす：離れたぶんだけ、ばねで戻る（重力で落とさない）
import { add, sub, scale, dot, len, mul, mulV, T, rot, frame, between, D2R } from './m3.js';

const PX = 0.00165, world = (X, row, Z) => [X * PX, -(Z - 765) * PX, (992 - row) * PX];
const LEGS = [['thigh.L', [31, 452, 764.6], [38.5, 570, 762.4], 38, 31.5], ['thigh.L', [38.5, 570, 762.4], [44, 725, 756], 31.5, 21.6], ['shin.L', [44, 725, 756], [45.5, 784, 753.6], 21.6, 23.6],
  ['shin.L', [45.5, 784, 753.6], [43, 880, 752.2], 23.6, 15], ['shin.L', [43, 880, 752.2], [42.6, 908, 752.3], 15, 14.2], ['hips', [20, 420, 765], [28, 470, 765], 38, 38]];
const ARMS = [['upper.L', [66, 258, 757], [94, 335, 760], 25, 27], ['upper.L', [94, 335, 760], [98.6, 373, 761], 17, 16], ['fore.L', [98.6, 373, 761], [128, 441, 773], 16, 15], ['fore.L', [128, 441, 773], [149.6, 491, 782.5], 15, 11],
  ['chest', [26, 232, 757], [56, 240, 757], 13, 17]];
const NECK = [['neck', [0, 225, 757], [0, 160, 765], 22, 22], ['head', [0, 100, 770], [0, 118, 772], 58, 52]];

function capsules(body, specs) {
  const o = [];
  for (const [bone, a, b, ra, rb] of specs) {
    const A = world(...a), B = world(...b);
    o.push({ b: body.i[bone], a: A, c: B, ra: ra * PX, rb: rb * PX });
    if (a[0] > 0) o.push({ b: body.i[bone.replace('.L', '.R')], a: [-A[0], A[1], A[2]], c: [-B[0], B[1], B[2]], ra: ra * PX, rb: rb * PX });
  }
  const n = o.length, f = (g) => Float64Array.from(o.flatMap(g));
  return { n, b: Int32Array.from(o.map((q) => q.b)), a: f((q) => q.a), c: f((q) => q.c), ra: f((q) => q.ra), rb: f((q) => q.rb), A: new Float64Array(n * 3), B: new Float64Array(n * 3), lo: new Float64Array(n), hi: new Float64Array(n) };
}

const noise = (x, y, z, t) => 0.45 * Math.sin(2.1 * x + 1.3 * z - 3.1 * t + 0.7) + 0.35 * Math.sin(3.7 * y - 2.3 * x + 4.3 * t + 2.1) + 0.3 * Math.sin(5.3 * z + 3.1 * y - 6.1 * t + 4.0);
const NZ = 64;

export class Soft {
  /** cols・rows：スカートの網の細かさ。もとの 96 と 32 を割り切る数 */
  constructor(body, rig, { cols = 48, rows = 16 } = {}) {
    this.b = body;
    this.t = 0;
    this.M = new Float64Array(12); this.G = new Float64Array(12); this.H = new Float64Array(12); this.K = new Float64Array(12);
    this.prev = new Float64Array(body.D.length); // 前のコマの骨
    this.skirt(rig, cols, rows);
    this.hair(rig);
    // 既定は、映像の谷のカットの数字（ゲームの数字は Shiori.js で入れる）
    this.wind = [-2.2, 2.0, 0.3];
    this.calm = 0;                               // 頭に対する髪の揺れの減り（1/秒）。歩き続けるときのなびき方は変えずに、歩き出しと止まるときの振れだけを抑える
    this.along = { hair: 0, skirt: 0 };          // 体が向きを変えるとき、いっしょに回る割合（残りは遅れてついてくる）
    this.gust = [0.6, 0.3];
    this.puff = 0;                               // 強い風（0〜）
    this.bag = { off: 0, tilt: 0, use: true };
  }

  strength(t) {
    const g = this.gust[0] + this.gust[1] * (0.55 * Math.sin(1.9 * t + 0.4) + 0.3 * Math.sin(3.3 * t + 1.9) + 0.15 * Math.sin(6.1 * t)) + this.puff;
    return Math.max(g, 0);
  }

  // ---------------------------------------------------------------- 用意
  skirt(rig, cols, rows) {
    const S = rig.skirt, fc = S.cols / cols, fr = (S.rows - 1) / rows, R = rows + 1, C = cols;
    if (fc % 1 || fr % 1) throw new Error('網の割り方');
    this.C = C; this.Rn = R; this.fr = fr;
    const net = (this.net = new Float64Array(C * R * 3)), full = (c, r) => (((c + S.cols) % S.cols) * S.rows + r) * 3;
    for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) for (let k = 0; k < 3; k++) net[(c * R + r) * 3 + k] = S.net[full(c * fc, r * fr) + k];
    const at = (c, r) => { const o = (((c + C) % C) * R + r) * 3; return [net[o], net[o + 1], net[o + 2]]; };
    this.lv = new Float64Array(C * R); this.down = new Float64Array(C * R); this.lh = new Float64Array(C * R); this.ld = new Float64Array(C * R); this.away = new Float64Array(C * 2);
    for (let c = 0; c < C; c++) {
      let s = 0;
      for (let r = 0; r < R; r++) {
        this.down[c * R + r] = s;
        // 列の長さは、細かい網に沿って測る
        let l = 0;
        if (r + 1 < R) for (let q = r * fr; q < (r + 1) * fr; q++) { const a = full(c * fc, q); l += Math.hypot(S.net[a + 3] - S.net[a], S.net[a + 4] - S.net[a + 1], S.net[a + 5] - S.net[a + 2]); }
        else l = this.lv[c * R + r - 1];
        this.lv[c * R + r] = l;
        s += l;
        this.lh[c * R + r] = len(sub(at(c + 1, r), at(c, r)));
        this.ld[c * R + r] = len(sub(at(c + 2, r), at(c, r)));
      }
      const m = Math.round(20 / fr), e = sub(at(c + 1, m), at(c - 1, m)), l = Math.hypot(e[0], e[1]);
      this.away[c * 2] = e[1] / l; this.away[c * 2 + 1] = -e[0] / l;
    }
    // 硬さ・横のつながり・重さ・風・引きずり・減り・すその上がり
    this.par = [0.35, 0.020, 1.15, 0.95, 0.20, 1.0, 0.12];
    this.legs = capsules(this.b, LEGS);
    this.legs.box = new Float64Array(this.legs.n * 8);
    this.x = new Float64Array(C * R * 3); this.v = new Float64Array(C * R * 3); this.old = new Float64Array(C * R * 3); this.push = new Float64Array(C * R * 3);
    this.N = new Float64Array(C * 2); this.reach = new Float64Array(C * NZ);
    this.pin = Math.max(1, Math.round(2 / fr));
    const bends = fr === 1 ? [[2, 0.998], [6, 0.994], [12, 0.985]] : fr === 2 ? [[1, 0.998], [3, 0.994], [6, 0.985]] : [[2, 0.994], [3, 0.985]];
    this.bendK = Int32Array.from(bends.map((q) => q[0]));
    this.bendL = bends.map(([k, m]) => Float64Array.from({ length: C * R }, (_, p) => (p % R + k < R ? (this.down[p + k] - this.down[p]) * m : 0)));
    this.bagq = rig.bag;
    // 骨のための節（24 列 × 8 段）
    const [bc, br] = S.bones;
    this.bc = bc; this.br = br; this.kc = C / bc; this.kr = rows / br;
    this.n0 = this.nodes(net);
    this.f0 = [];
    for (let c = 0; c < bc; c++) for (let r = 0; r < br; r++) this.f0.push(this.tile(this.n0, c, r));
    this.bones_ = [];
    for (let c = 0; c < bc; c++) for (let r = 0; r < br; r++) this.bones_.push(this.b.i[`skirt${String(c).padStart(2, '0')}.${r + 1}`]);
  }

  hair(rig) {
    const b = this.b, names = rig.hair.map((q) => q.name), X = [], ch = (this.chains = []);
    let first = 0;
    for (const q of rig.hair) {
      const P = q.bones.map((j) => b.head[j]);
      P.push(b.tail[q.bones[q.bones.length - 1]]);
      const fr = q.name.startsWith('Fringe');
      ch.push({ name: q.name, first, count: P.length, near: fr, kr: fr ? 4.0 : 0.62, kd: fr ? 0.9 : 1.42, ki: fr ? 24 : 8, on: -1, oi: 0, off: [0, 0, 0], bones: q.bones, P });
      first += P.length;
      X.push(...P);
    }
    rig.hair.forEach((q, k) => {
      if (q.on === 'head') return;
      const m = names.indexOf(q.on), p = ch[k].P[0];
      let i = 0;
      ch[m].P.forEach((v, j) => { if (len(sub(v, p)) < len(sub(ch[m].P[i], p))) i = j; });
      Object.assign(ch[k], { on: m, oi: i, off: sub(p, ch[m].P[i]) });
    });
    const n = X.length;
    this.hn = n;
    this.hrest = Float64Array.from(X.flat());
    this.ln = new Float64Array(n); this.dirs = new Float64Array(n * 3);
    for (let i = 1; i < n; i++) { const d = sub(X[i], X[i - 1]), l = len(d); this.ln[i] = l; for (let k = 0; k < 3; k++) this.dirs[i * 3 + k] = d[k] / Math.max(l, 1e-9); }
    this.hc = capsules(b, [...ARMS, ...NECK]);
    this.sec = rig.trunk.sec; this.secN = rig.trunk.rows;
    this.hx = new Float64Array(n * 3); this.hv = new Float64Array(n * 3); this.hold = new Float64Array(n * 3); this.hpush = new Float64Array(n * 3);
    // それぞれの点は、立ち姿で離れているぶんだけ、いつも離れている
    const I = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]), k1 = this.hc.n + 1;
    this.marg = new Float64Array(n * k1);
    X.forEach((p, i) => {
      let m = -0.03;
      for (let q = 0; q < 25; q++) { const lim = 0.018 - 0.002 * q; const v = Float64Array.from(p); if (!this.trunk(v, 0, I, lim)) { m = lim; break; } }
      this.marg[i * k1] = m;
      for (let k = 0; k < this.hc.n; k++) {
        const a = [...this.hc.a.subarray(k * 3, k * 3 + 3)], c = [...this.hc.c.subarray(k * 3, k * 3 + 3)], d = sub(c, a), t = Math.min(Math.max(dot(sub(p, a), d) / dot(d, d), 0), 1);
        this.marg[i * k1 + 1 + k] = Math.min(0.012, len(sub(sub(p, a), scale(d, t))) - this.hc.ra[k] - (this.hc.rb[k] - this.hc.ra[k]) * t);
      }
    });
  }

  // ---------------------------------------------------------------- 骨
  start(D) {
    const m = (j, src, dst) => { const o = j * 12; for (let i = 0; i < src.length; i += 3) for (let k = 0; k < 3; k++) dst[i + k] = D[o + k * 4] * src[i] + D[o + k * 4 + 1] * src[i + 1] + D[o + k * 4 + 2] * src[i + 2] + D[o + k * 4 + 3]; };
    m(this.b.i.hips, this.net, this.x);
    m(this.b.i.head, this.hrest, this.hx);
    this.v.fill(0); this.hv.fill(0);
    this.prev.set(D);
    this.bag.off = this.bag.tilt = 0;
  }

  /** D：このコマの骨（body.matrices() の答え）。かばん・布・髪の骨を書きかえる */
  step(D, dt, sub_ = 0) {
    if (dt <= 0) return D;
    const n = sub_ || Math.min(Math.max(Math.round(dt * 336), 2), 16), h = dt / n;
    if (this.bag.use) this.bagMoves(D, dt);
    const { head, hips } = this.b.i, a1 = this.turned(head, D) / n * this.along.hair, a2 = this.turned(hips, D) / n * this.along.skirt;
    for (let s = 0; s < n; s++) {
      const f = (s + 1) / n, t = this.t + s * h, g = this.strength(t);
      if (a1) this.around(this.hx, this.hv, this.joint(head, D, f), a1);
      if (a2 && !this.worn) this.around(this.x, this.v, this.joint(hips, D, f), a2);
      if (!this.worn) this.stepSkirt(D, f, h, t, g);
      this.stepHair(D, f, h, t, g);
    }
    this.t += dt;
    this.prev.set(D);
    this.write(D);
    return D;
  }

  /** 前のコマから、骨 j が縦の軸まわりに回ったぶん（ラジアン） */
  turned(j, D) {
    const o = j * 12, yaw = (q) => Math.atan2(q[o + 4] - q[o + 1], q[o] + q[o + 5]), d = yaw(D) - yaw(this.prev);
    return Math.atan2(Math.sin(d), Math.cos(d));
  }

  /** 骨 j の関節の [x, y]（f：前のコマからこのコマまでの、どこか） */
  joint(j, D, f) {
    const h = this.b.head[j], P = this.prev, m = (i) => P[i] * (1 - f) + D[i] * f, at = (o) => m(o) * h[0] + m(o + 1) * h[1] + m(o + 2) * h[2] + m(o + 3);
    return [at(j * 12), at(j * 12 + 4)];
  }

  /** 縦の軸まわりに a（ラジアン）だけ、点と速さを回す */
  around(X, V, [cx, cy], a) {
    const c = Math.cos(a), s = Math.sin(a);
    for (let o = 0; o < X.length; o += 3) {
      const x = X[o] - cx, y = X[o + 1] - cy, u = V[o], v = V[o + 1];
      X[o] = cx + c * x - s * y; X[o + 1] = cy + s * x + c * y;
      V[o] = c * u - s * v; V[o + 1] = s * u + c * v;
    }
  }

  bone(j, D, f, out) { const o = j * 12, P = this.prev; for (let k = 0; k < 12; k++) out[k] = P[o + k] * (1 - f) + D[o + k] * f; return out; }

  place(cap, D, f) {
    const { A, B, a, c, b, n } = cap, P = this.prev;
    for (let k = 0; k < n; k++) for (let i = 0; i < 3; i++) {
      const o = b[k] * 12 + i * 4, x = P[o] * (1 - f) + D[o] * f, y = P[o + 1] * (1 - f) + D[o + 1] * f, z = P[o + 2] * (1 - f) + D[o + 2] * f, w = P[o + 3] * (1 - f) + D[o + 3] * f, q = k * 3;
      A[q + i] = x * a[q] + y * a[q + 1] + z * a[q + 2] + w;
      B[q + i] = x * c[q] + y * c[q + 1] + z * c[q + 2] + w;
    }
    for (let k = 0; k < n; k++) {                                                 // 高さが届かないカプセルは、調べない
      const r = Math.max(cap.ra[k], cap.rb[k]) + 0.045, a2 = A[k * 3 + 2], b2 = B[k * 3 + 2];
      cap.lo[k] = Math.min(a2, b2) - r;
      cap.hi[k] = Math.max(a2, b2) + r;
      if (!cap.box) continue;                                                      // スカートの脚：横も箱で先に調べる
      const q = k * 3, e = cap.box, w = k * 8, ax = A[q], ay = A[q + 1], dx = B[q] - ax, dy = B[q + 1] - ay, dz = B[q + 2] - a2;
      e[w] = Math.min(ax, B[q]) - r; e[w + 1] = Math.max(ax, B[q]) + r; e[w + 2] = Math.min(ay, B[q + 1]) - r; e[w + 3] = Math.max(ay, B[q + 1]) + r;
      e[w + 4] = dx; e[w + 5] = dy; e[w + 6] = dz; e[w + 7] = dx * dx + dy * dy + dz * dz;
    }
  }

  /** 先の細いカプセルの外へ、m だけ離して押し出す */
  off(X, o, cap, k, m) {
    if (X[o + 2] < cap.lo[k] || X[o + 2] > cap.hi[k]) return;
    const { A, B, ra, rb } = cap, q = k * 3, ax = A[q], ay = A[q + 1], az = A[q + 2], dx = B[q] - ax, dy = B[q + 1] - ay, dz = B[q + 2] - az;
    const px = X[o] - ax, py = X[o + 1] - ay, pz = X[o + 2] - az;
    let t = (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const x = px - t * dx, y = py - t * dy, z = pz - t * dz, r = ra[k] + (rb[k] - ra[k]) * t + m, d2 = x * x + y * y + z * z;
    if (r <= 0 || d2 >= r * r) return;
    const e = r / (Math.sqrt(d2) + 1e-9) - 1;
    X[o] += x * e; X[o + 1] += y * e; X[o + 2] += z * e;
  }

  // ---------------------------------------------------------------- スカート
  stepSkirt(D, f, h, t, g) {
    const { C, Rn: R, net, x, v, old, push, lv, lh, ld, down, away, N, reach, legs, wind, pin, M, G } = this, i = this.b.i, [ws, wh, kr, kn, kt, damp, lift] = this.par;
    this.bone(i.hips, D, f, M);
    this.bone(i.bag, D, f, G);
    this.place(legs, D, f);
    const q0 = Math.hypot(M[1], M[5]) + 1e-9, cy = M[5] / q0, sy = -M[1] / q0;          // 腰の、縦の軸まわりの向きだけ
    let c0 = 0, c1 = 0, c2 = 0, m0 = 0, m1 = 0, m2 = 0;
    for (let c = 0; c < C; c++) {
      const o = c * R * 3, a = net[o], b = net[o + 1], d = net[o + 2];
      c0 += M[0] * a + M[1] * b + M[2] * d + M[3]; c1 += M[4] * a + M[5] * b + M[6] * d + M[7]; c2 += M[8] * a + M[9] * b + M[10] * d + M[11];
      m0 += a; m1 += b; m2 += d;
      N[c * 2] = cy * away[c * 2] - sy * away[c * 2 + 1]; N[c * 2 + 1] = sy * away[c * 2] + cy * away[c * 2 + 1];
    }
    c0 /= C; c1 /= C; c2 /= C; m0 /= C; m1 /= C; m2 /= C;
    // 脚の軸が、列ごと・高さごとに、どこまで出ているか
    const z1 = c2 + 0.02, z0 = c2 - 0.95;
    reach.fill(-1e9);
    for (let k = 0; k < legs.n; k++) {
      const q = k * 3, az = legs.A[q + 2], bz = legs.B[q + 2], lo = Math.min(az, bz) - 0.02, hi = Math.max(az, bz) + 0.02, dz = bz - az;
      const i0 = Math.max(0, Math.ceil((z1 - hi) / (z1 - z0) * (NZ - 1))), i1 = Math.min(NZ - 1, Math.floor((z1 - lo) / (z1 - z0) * (NZ - 1)));
      for (let iz = i0; iz <= i1; iz++) {
        const zz = z1 + (z0 - z1) * iz / (NZ - 1);
        let u = Math.abs(dz) > 1e-4 ? (zz - az) / dz : 0.5;
        u = u < 0 ? 0 : u > 1 ? 1 : u;
        const px = legs.A[q] + (legs.B[q] - legs.A[q]) * u, py = legs.A[q + 1] + (legs.B[q + 1] - legs.A[q + 1]) * u, rr = 0.45 * (legs.ra[k] + (legs.rb[k] - legs.ra[k]) * u);
        for (let c = 0; c < C; c++) { const e = px * N[c * 2] + py * N[c * 2 + 1] + rr, w = c * NZ + iz; if (e > reach[w]) reach[w] = e; }
      }
    }
    const [w0, w1, w2] = wind, ln = Math.hypot(w0, w1, w2) + 1e-9;
    old.set(x);
    for (let c = 0; c < C; c++) {
      const cn = ((c + 1) % C) * R, cp = ((c + C - 1) % C) * R, co = c * R;
      for (let r = 0; r < R; r++) {
        const p = co + r, o = p * 3, a = net[o], b = net[o + 1], d = net[o + 2];
        let T0 = M[0] * a + M[1] * b + M[2] * d + M[3], T1 = M[4] * a + M[5] * b + M[6] * d + M[7], T2 = M[8] * a + M[9] * b + M[10] * d + M[11];
        if (r < pin) { x[o] = T0; x[o + 1] = T1; x[o + 2] = T2; continue; }
        const far = r / (R - 1);
        let k = Math.min(1, far * 1.8);                                             // 下のほうは、腰がどう傾いても、まっすぐ下がる
        k = k * k * (3 - 2 * k);
        const e0 = a - m0, e1 = b - m1;
        T0 = T0 * (1 - k) + (c0 + cy * e0 - sy * e1) * k;
        T1 = T1 * (1 - k) + (c1 + sy * e0 + cy * e1) * k;
        T2 = T2 * (1 - k) + (c2 + d - m2) * k;
        const u_ = (p - 1) * 3, d_ = (r + 1 < R ? p + 1 : p) * 3, l_ = (cn + r) * 3, r_ = (cp + r) * 3;
        const ax = x[l_] - x[r_], ay = x[l_ + 1] - x[r_ + 1], az = x[l_ + 2] - x[r_ + 2], bx = x[d_] - x[u_], by = x[d_ + 1] - x[u_ + 1], bz = x[d_ + 2] - x[u_ + 2];
        let n0 = ay * bz - az * by, n1 = az * bx - ax * bz, n2 = ax * by - ay * bx;
        const l = Math.sqrt(n0 * n0 + n1 * n1 + n2 * n2) + 1e-12;
        n0 /= l; n1 /= l; n2 /= l;
        const along = (x[o] * w0 + x[o + 1] * w1) / ln, u = g * (1 + 0.6 * noise(along * 2.2 - 5 * t, x[o + 2] * 2, 0.35 * c * 2 * Math.PI / C, t));
        const rx = w0 * u - v[o], ry = w1 * u - v[o + 1], rz = w2 * u - v[o + 2], pn = kn * (rx * n0 + ry * n1 + rz * n2), back = kr * 9.81 / Math.max(down[p], 0.07), dd = 1 - damp * h;
        v[o] = v[o] * dd + (pn * n0 + kt * rx - back * (x[o] - T0)) * h;
        v[o + 1] = v[o + 1] * dd + (pn * n1 + kt * ry - back * (x[o + 1] - T1)) * h;
        v[o + 2] = v[o + 2] * dd + (pn * n2 + kt * rz - back * (x[o + 2] - T2)) * h;
        x[o] += v[o] * h; x[o + 1] += v[o + 1] * h; x[o + 2] += v[o + 2] * h;
        const top = T2 + lift * far * far;
        if (x[o + 2] > top) x[o + 2] = top;
      }
    }
    push.fill(0);
    const { bendK, bendL } = this, nb = bendK.length, { box, lo: legLo, hi: legHi, A: legA, ra, rb, n: nl } = legs;
    const bq = this.bagq, bagOn = this.bag.use;
    for (let it = 0; it < 6; it++) {
      for (let c = 0; c < C; c++) {
        const co = c * R, cn = ((c + 1) % C) * R, c2_ = ((c + 2) % C) * R;
        for (let r = 0; r < R; r++) {
          const p = co + r, o = p * 3, ip = r < pin ? 0 : 1;
          if (r + 1 < R && r + 1 >= pin) {                                            // 縦には伸びない
            const q = o + 3, dx = x[q] - x[o], dy = x[q + 1] - x[o + 1], dz = x[q + 2] - x[o + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12, l = lv[p];
            const e = (d - l) / d * (d > l ? 1 : 0.55) / (ip + 1), a = e * ip;
            x[o] += dx * a; x[o + 1] += dy * a; x[o + 2] += dz * a; x[q] -= dx * e; x[q + 1] -= dy * e; x[q + 2] -= dz * e;
          }
          for (let b = 0; b < nb; b++) {                                              // 大きな弧でしか曲がらない
            const k = bendK[b];
            if ((b > 0 && ((r + it) & 1)) || r + k >= R || r + k < pin) continue;
            const q = o + k * 3, dx = x[q] - x[o], dy = x[q + 1] - x[o + 1], dz = x[q + 2] - x[o + 2], d2 = dx * dx + dy * dy + dz * dz, l = bendL[b][p];
            if (d2 < l * l) {
              const d = Math.sqrt(d2) + 1e-12;
              if (d >= l) continue;
              const e = (d - l) / d * ws / (ip + 1), a = e * ip;
              x[o] += dx * a; x[o + 1] += dy * a; x[o + 2] += dz * a; x[q] -= dx * e; x[q + 1] -= dy * e; x[q + 2] -= dz * e;
            }
          }
          if (ip) for (let b = 0; b < 2; b++) {                                       // 横：プリーツが開いて閉じる
            const q = ((b ? c2_ : cn) + r) * 3, l = b ? ld[p] : lh[p], dx = x[q] - x[o], dy = x[q + 1] - x[o + 1], dz = x[q + 2] - x[o + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12;
            let e = d > l * 1.22 ? (d - l * 1.22) / d * 0.5 * (b ? 0.25 : 0.8) : d < l * 0.72 ? (d - l * 0.72) / d * 0.5 * (b ? 0.3 : 0.5) : 0;
            e += (d - l) / d * wh * (b ? 1.6 : 1);
            x[o] += dx * e; x[o + 1] += dy * e; x[o + 2] += dz * e; x[q] -= dx * e; x[q + 1] -= dy * e; x[q + 2] -= dz * e;
          }
        }
      }
      if (it & 1) for (let c = 0; c < C; c++) for (let r = pin; r < R; r++) {
        const o = (c * R + r) * 3, o0 = x[o], o1 = x[o + 1], o2 = x[o + 2], iz = (z1 - o2) / (z1 - z0) * (NZ - 1);
        if (iz >= 0 && iz < NZ - 1) {                                                 // 脚の、自分の側にいる
          const w = c * NZ + (iz | 0), e = Math.max(reach[w], reach[w + 1]) - x[o] * N[c * 2] - x[o + 1] * N[c * 2 + 1];
          if (e > 0) { x[o] += e * N[c * 2]; x[o + 1] += e * N[c * 2 + 1]; }
        }
        const m = 0.015 + 0.026 * r / (R - 1);
        let X = x[o], Y = x[o + 1], Z = x[o + 2];
        for (let k = 0; k < nl; k++) {                                                // 先の細いカプセルの外へ（off と同じ計算）
          const w = k * 8;
          if (Z < legLo[k] || Z > legHi[k] || X < box[w] || X > box[w + 1] || Y < box[w + 2] || Y > box[w + 3]) continue;
          const q = k * 3, dx = box[w + 4], dy = box[w + 5], dz = box[w + 6], qx = X - legA[q], qy = Y - legA[q + 1], qz = Z - legA[q + 2];
          let u = (qx * dx + qy * dy + qz * dz) / box[w + 7];
          u = u < 0 ? 0 : u > 1 ? 1 : u;
          const ex = qx - u * dx, ey = qy - u * dy, ez = qz - u * dz, rr = ra[k] + (rb[k] - ra[k]) * u + m, d2 = ex * ex + ey * ey + ez * ez;
          if (rr <= 0 || d2 >= rr * rr) continue;
          const e = rr / (Math.sqrt(d2) + 1e-9) - 1;
          X += ex * e; Y += ey * e; Z += ez * e;
        }
        x[o] = X; x[o + 1] = Y; x[o + 2] = Z;
        if (bagOn) {
          const px = x[o] - G[3], py = x[o + 1] - G[7], pz = x[o + 2] - G[11];
          const lx = G[0] * px + G[4] * py + G[8] * pz - bq[0], ly = G[1] * px + G[5] * py + G[9] * pz - bq[1], lz = G[2] * px + G[6] * py + G[10] * pz - bq[2];
          const dn = lx * bq[3] + ly * bq[4] + lz * bq[5];
          if (dn > 0 && dn < 0.1 && Math.abs(lx * bq[6] + ly * bq[7] + lz * bq[8]) < bq[9] && Math.abs(lz) < bq[10]) for (let k = 0; k < 3; k++) x[o + k] -= dn * (G[k * 4] * bq[3] + G[k * 4 + 1] * bq[4] + G[k * 4 + 2] * bq[5]);
        }
        push[o] += x[o] - o0; push[o + 1] += x[o + 1] - o1; push[o + 2] += x[o + 2] - o2;
      }
    }
    for (let o = 0; o < x.length; o += 3) {
      const a = (x[o] - old[o] - 0.6 * push[o]) / h, b = (x[o + 1] - old[o + 1] - 0.6 * push[o + 1]) / h, d = (x[o + 2] - old[o + 2] - 0.6 * push[o + 2]) / h, q = Math.sqrt(a * a + b * b + d * d), k = q > 6 ? 6 / q : 1;
      v[o] = a * k; v[o + 1] = b * k; v[o + 2] = d * k;
    }
  }

  // ---------------------------------------------------------------- 髪
  /** 胴の外へ。m：どれだけ離れているか */
  trunk(X, o, M, m) {
    const q0 = X[o] - M[3], q1 = X[o + 1] - M[7], q2 = X[o + 2] - M[11], sec = this.sec, n = this.secN;
    let x = M[0] * q0 + M[4] * q1 + M[8] * q2, y = M[1] * q0 + M[5] * q1 + M[9] * q2;
    const z = M[2] * q0 + M[6] * q1 + M[10] * q2, top = sec[0], bot = sec[(n - 1) * 7];
    if (z > top || z < bot) return false;
    let f = (top - z) / (top - bot) * (n - 1);
    const i = Math.min(f | 0, n - 2), a = i * 7, b = a + 7;
    f -= i;
    const at = (k) => sec[a + k] * (1 - f) + sec[b + k] * f, w = at(1) + m, mid = at(6), k = y < mid ? 2 : 3, d = Math.abs(at(k) - mid) + m, e = at(k + 2);
    const u = Math.abs(x) / w, v = Math.abs(y - mid) / d, g = (Math.max(u, 0) ** e + Math.max(v, 0) ** e) ** (1 / e);
    if (!(g < 1) || g < 1e-6) return false;
    const nx = (x / w) * Math.max(u, 1e-12) ** Math.max(e - 2, 0) / w, ny = ((y - mid) / d) * Math.max(v, 1e-12) ** Math.max(e - 2, 0) / d, L = Math.sqrt(nx * nx + ny * ny) + 1e-12;
    const s = Math.min((1 - g) / (L * Math.max(g, 0.3)), 0.05);
    x += nx / L * s; y += ny / L * s;
    X[o] = M[0] * x + M[1] * y + M[2] * z + M[3]; X[o + 1] = M[4] * x + M[5] * y + M[6] * z + M[7]; X[o + 2] = M[8] * x + M[9] * y + M[10] * z + M[11];
    return true;
  }

  stepHair(D, f, h, t, g) {
    const { hx: x, hv: v, hrest: rest, ln, dirs, chains, hc, marg, hold: old, hpush: push, wind, H, K } = this, i = this.b.i, n = this.hn, k1 = hc.n + 1, damp = 0.9;
    this.bone(i.head, D, f, H);
    this.bone(i.chest, D, f, K);
    this.place(hc, D, f);
    const hx = -H[1], hy = -H[5], q = Math.hypot(hx, hy) + 1e-9, cy = -hy / q, sy = hx / q;   // うなずいても、髪は下がったまま
    old.set(x);
    const flow = Math.abs(wind[0] + wind[1]) * 0.35;
    for (let c = 0; c < chains.length; c++) {
      const S = chains[c], i0 = S.first * 3;
      if (S.on < 0) for (let k = 0; k < 3; k++) x[i0 + k] = H[k * 4] * rest[i0] + H[k * 4 + 1] * rest[i0 + 1] + H[k * 4 + 2] * rest[i0 + 2] + H[k * 4 + 3];
      else {
        const j = (chains[S.on].first + S.oi) * 3;
        x[i0] = x[j] + cy * S.off[0] - sy * S.off[1]; x[i0 + 1] = x[j + 1] + sy * S.off[0] + cy * S.off[1]; x[i0 + 2] = x[j + 2] + S.off[2];
      }
      const kh = S.near ? 0 : this.calm, root = [0, 1, 2].map((k) => (x[i0 + k] - old[i0 + k]) / h);   // 生えぎわの速さ
      for (let j = 1; j < S.count; j++) {
        const p = S.first + j, o = p * 3, d0 = dirs[o], d1 = dirs[o + 1], d2 = dirs[o + 2], far = j / (S.count - 1), k = S.near ? 1 : Math.max(0, 1 - 0.55 * j);
        const e = [(cy * d0 - sy * d1) * (1 - k) + (H[0] * d0 + H[1] * d1 + H[2] * d2) * k, (sy * d0 + cy * d1) * (1 - k) + (H[4] * d0 + H[5] * d1 + H[6] * d2) * k, d2 * (1 - k) + (H[8] * d0 + H[9] * d1 + H[10] * d2) * k];
        const u = g * (1 + 0.46 * noise(x[o] * 2.4 + 1.7 * c, x[o + 1] * 2.4, x[o + 2] * 2.4 + 0.9 * c, 0.95 * t + 0.35 * c)), ph = 4 * t - 3 * far + 1.7 * c, kd = S.kd * (0.45 + 0.75 * far), kr = S.kr * 9.81 / ln[p];
        for (let q_ = 0; q_ < 3; q_++) {
          const T0 = x[o - 3 + q_] + ln[p] * e[q_], flut = 0.16 * g * Math.sin(ph + 1.9 * q_) * far * flow;
          v[o + q_] = v[o + q_] * (1 - damp * h) + (kd * (wind[q_] * u + flut - v[o + q_]) - kr * (x[o + q_] - T0) - S.ki * (v[o + q_] - v[o - 3 + q_]) - kh * (v[o + q_] - root[q_])) * h;
          x[o + q_] += v[o + q_] * h;
        }
      }
    }
    push.fill(0);
    for (let it = 0; it < 8; it++) for (let c = 0; c < chains.length; c++) {
      const S = chains[c];
      for (let j = 1; j < S.count; j++) {
        const p = S.first + j, o = p * 3, r = o - 3, dx = x[o] - x[r], dy = x[o + 1] - x[r + 1], dz = x[o + 2] - x[r + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12, e = (d - ln[p]) / d, a = j === 1 ? 0 : 0.35;
        x[r] += dx * e * a; x[r + 1] += dy * e * a; x[r + 2] += dz * e * a;
        x[o] -= dx * e * (1 - a); x[o + 1] -= dy * e * (1 - a); x[o + 2] -= dz * e * (1 - a);
      }
      if (S.near) continue;
      for (let j = 1; j < S.count; j++) {
        const p = S.first + j, o = p * 3, o0 = x[o], o1 = x[o + 1], o2 = x[o + 2];
        this.trunk(x, o, K, marg[p * k1]);
        for (let k = 0; k < hc.n; k++) this.off(x, o, hc, k, marg[p * k1 + 1 + k]);
        push[o] += x[o] - o0; push[o + 1] += x[o + 1] - o1; push[o + 2] += x[o + 2] - o2;
      }
    }
    for (let o = 0; o < n * 3; o += 3) {
      const a = (x[o] - old[o] - 0.9 * push[o]) / h, b = (x[o + 1] - old[o + 1] - 0.9 * push[o + 1]) / h, d = (x[o + 2] - old[o + 2] - 0.9 * push[o + 2]) / h, q_ = Math.sqrt(a * a + b * b + d * d), k = q_ > 8 ? 8 / q_ : 1;
      v[o] = a * k; v[o + 1] = b * k; v[o + 2] = d * k;
    }
  }

  // ---------------------------------------------------------------- かばん：太ももに押されて、腰から離れる
  bagMoves(D, dt) {
    const j = this.b.i.bag, o = j * 12, q = this.bagq, n = [q[3], q[4], q[5]], c = [q[6], q[7], q[8]], h0 = this.b.head[j];
    // 右の太ももと、その上のスカートの厚みが、かばんの背の面からどれだけ出るか（上の端から 4 つの高さで）
    const inv = (p) => { const a = [p[0] - D[o + 3], p[1] - D[o + 7], p[2] - D[o + 11]]; return [D[o] * a[0] + D[o + 4] * a[1] + D[o + 8] * a[2], D[o + 1] * a[0] + D[o + 5] * a[1] + D[o + 9] * a[2], D[o + 2] * a[0] + D[o + 6] * a[1] + D[o + 10] * a[2]]; };
    const e = [0, 0, 0, 0], L = this.legs;
    for (let k = 0; k < L.n; k++) {
      const A = [0, 1, 2].map((i) => L.a[k * 3 + i]), B = [0, 1, 2].map((i) => L.c[k * 3 + i]), w = L.b[k] * 12, go = (v) => [0, 1, 2].map((i) => D[w + i * 4] * v[0] + D[w + i * 4 + 1] * v[1] + D[w + i * 4 + 2] * v[2] + D[w + i * 4 + 3]);
      const a = inv(go(A)), b = inv(go(B));
      for (let s = 0; s <= 6; s++) {
        const p = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * s / 6 - (i < 3 ? q[i] : 0)), ac = dot(p, c), dn = dot(p, n), z = h0[2] - (p[2] + q[2]), r = L.ra[k] + (L.rb[k] - L.ra[k]) * s / 6 + 0.022;
        if (Math.abs(ac) > 0.066 + r * 0.7) continue;
        const out = dn + Math.sqrt(Math.max(r * r - Math.max(Math.abs(ac) - 0.05, 0) ** 2, 0));
        for (let m = 0; m < 4; m++) if (Math.abs(z - (0.018 + 0.037 * m)) < 0.05) e[m] = Math.max(e[m], Math.min(out, 0.12));
      }
    }
    const s = e.map((v) => 0.04 * Math.tanh(v / 0.04)), kz = [0.018, 0.055, 0.092, 0.13];
    let tilt = 0;
    for (let m = 1; m < 4; m++) tilt = Math.max(tilt, Math.atan(Math.max((s[m] - s[0]) / kz[m], 0)) / D2R);
    const g = this.bag, a = Math.min(1, dt / 0.06);
    g.off += (s[0] - g.off) * a;
    g.tilt += (tilt - g.tilt) * a;
    let R = rot(c, g.tilt);
    if (g.tilt > 0 && dot(sub(mulV(R, [0, 0, -1]), [0, 0, -1]), n) < 0) R = rot(c, -g.tilt);
    const m = sub(add(h0, scale(n, g.off + 0.002)), mulV(R, h0)), P = [D[o], D[o + 1], D[o + 2], D[o + 4], D[o + 5], D[o + 6], D[o + 8], D[o + 9], D[o + 10]], w = add(mulV(P, m), [D[o + 3], D[o + 7], D[o + 11]]);
    this.b.write(D, j, mul(P, R), w);
  }

  // ---------------------------------------------------------------- 網と鎖 → 骨
  nodes(X) {
    const { C, Rn: R, kc, kr, bc, br } = this, out = new Float64Array(bc * (br + 1) * 3);
    const y1 = (c, r, k) => (X[(((c + C - 1) % C) * R + r) * 3 + k] + 2 * X[(((c + C) % C) * R + r) * 3 + k] + X[(((c + 1 + C) % C) * R + r) * 3 + k]) / 4;
    const y2 = (c, r, k) => (y1(c - 2, r, k) + 2 * y1(c, r, k) + y1(c + 2, r, k)) / 4;
    for (let c = 0; c < bc; c++) for (let r = 0; r <= br; r++) for (let k = 0; k < 3; k++) out[(c * (br + 1) + r) * 3 + k] = kc >= 4 ? y2(c * kc, r * kr, k) : y1(c * kc, r * kr, k);
    return out;
  }

  /** 節の 1 ます → 向きと、まん中 */
  tile(Q, c, r) {
    const { bc, br } = this, at = (a, b) => { const o = (((a + bc) % bc) * (br + 1) + b) * 3; return [Q[o], Q[o + 1], Q[o + 2]]; };
    const a = at(c, r), b = at(c, r + 1), s = sub(add(at(c + 1, r), at(c + 1, r + 1)), add(at(c - 1, r), at(c - 1, r + 1)));
    return { F: frame(sub(b, a), s), m: scale(add(a, b), 0.5) };
  }

  /** 晴れ着を着たとき：スカートの計算はやめる。髪がよける胴を、着物の太さに替え（sec：高さの大きい順の断面の表）、腕も袖のぶん太らせる */
  dress(sec, { arm = 0.022, fore = 0.030, shoulder = 0.010, gap = 0.004 } = {}) {
    this.worn = true;
    this.bag.use = false;
    this.sec = Float64Array.from(sec.flat()); this.secN = sec.length;
    const more = [arm, arm, arm, arm, fore, fore, fore, fore, shoulder, shoulder], k1 = this.hc.n + 1;
    more.forEach((v, k) => { this.hc.ra[k] += v; this.hc.rb[k] += v; });
    for (let i = 0; i < this.hn; i++) { const o = i * k1; this.marg[o] = Math.max(this.marg[o], gap); for (let k = 0; k < more.length; k++) this.marg[o + 1 + k] = Math.max(this.marg[o + 1 + k] - more[k], 0); }
  }

  write(D) {
    const b = this.b, Q = this.worn ? null : this.nodes(this.x);
    if (Q) for (let c = 0, k = 0; c < this.bc; c++) for (let r = 0; r < this.br; r++, k++) {
      const q = this.tile(Q, c, r), M = mul(q.F, T(this.f0[k].F));
      b.write(D, this.bones_[k], M, sub(q.m, mulV(M, this.f0[k].m)));
    }
    const R3 = (j) => { const o = j * 12; return [D[o], D[o + 1], D[o + 2], D[o + 4], D[o + 5], D[o + 6], D[o + 8], D[o + 9], D[o + 10]]; };
    const { hx: x, hrest, dirs, chains } = this;
    for (const S of chains) {
      let P = R3(S.on < 0 ? b.i.head : chains[S.on].bones[Math.min(S.oi, chains[S.on].bones.length - 1)]);
      S.bones.forEach((j, i) => {
        const o = (S.first + i) * 3, u0 = [dirs[o + 3], dirs[o + 4], dirs[o + 5]], u1 = [x[o + 3] - x[o], x[o + 4] - x[o + 1], x[o + 5] - x[o + 2]];
        P = mul(between(mulV(P, u0), u1), P);
        b.write(D, j, P, sub([x[o], x[o + 1], x[o + 2]], mulV(P, [hrest[o], hrest[o + 1], hrest[o + 2]])));
      });
    }
  }
}

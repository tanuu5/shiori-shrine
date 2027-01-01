// 自分＝シオリ。歩く（スティック・キー／行き先まで自動）、見まわす、おじぎ。一人称のカメラも、ここで決める。
// 向き（度）：0 ＝ 手前（+Z、鳥居の外）、90 ＝ +X、180 ＝ 奥（拝殿）。見上げ・見下ろしは、下が正。
import { Girl } from '../shiori/Girl.js';
import { Walker, wrap } from '../shiori/gait.js';
import { floorAt, gapAt, freeAt, NODES } from '../world/precinct.js';
import { clamp, damp, smoothstep } from '../core/math.js';

const D = Math.PI / 180;
const clear = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 0.12); for (let i = 1; i < n; i++) if (gapAt(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n) < 0.02) return false; return true; };
let edges = null;
/** 道順：まっすぐ行けなければ、目印の点をたどる */
export function route(from, to) {
  if (clear(from, to)) return [to];
  edges ||= NODES.map((a, i) => NODES.map((b, k) => (k !== i && clear(a, b) ? Math.hypot(a[0] - b[0], a[1] - b[1]) : Infinity)));
  const n = NODES.length, d = NODES.map((p) => (clear(from, p) ? Math.hypot(from[0] - p[0], from[1] - p[1]) : Infinity)), by = Array(n).fill(-1), done = Array(n).fill(false), tail = NODES.map((p) => (clear(p, to) ? Math.hypot(to[0] - p[0], to[1] - p[1]) : Infinity));
  for (let k = 0; k < n; k++) { let i = -1; for (let q = 0; q < n; q++) if (!done[q] && (i < 0 || d[q] < d[i])) i = q; if (i < 0 || d[i] === Infinity) break; done[i] = true; for (let q = 0; q < n; q++) if (d[i] + edges[i][q] < d[q]) { d[q] = d[i] + edges[i][q]; by[q] = i; } }
  let end = -1, best = Infinity; for (let q = 0; q < n; q++) if (d[q] + tail[q] < best) { best = d[q] + tail[q]; end = q; }
  if (end < 0) return [to];
  const P = [to]; for (let q = end; q >= 0; q = by[q]) P.unshift(NODES[q]);
  return P;
}

export class Player {
  constructor(figure, camera, { detail = 1, lite = false } = {}) {
    this.figure = figure; this.camera = camera;
    this.girl = new Girl(figure, { detail, lite });
    this.walker = new Walker({ ground: (x, y) => floorAt(x, -y), free: (x, y, c) => { const p = freeAt(x, -y, c); return [p[0], -p[1]]; }, gap: (x, y) => gapAt(x, -y), body: this.girl.body });
    this.yaw = 180; this.pitch = 0; this.fov = 66;
    this.aim = null;             // 所作のあいだ、目を向ける所：{ yaw, pitch, fov, rate }
    this.stray = [0, 0]; this.still = 9;                                       // 自動で歩くあいだの、よそ見
    this.path = null; this.slow = 0; this.stuck = 0;
    this.bow = 0; this.bowV = 0; this.bowTo = 0; this.bowRate = 5.2;
    this.first = true; this.eye = [0, 1.48, 0]; this.roll = 0;
    this.speed = 1.75;
  }
  get x() { return this.walker.x; }
  get z() { return -this.walker.y; }
  get floor() { return this.walker.z; }

  /** その場所に立たせる */
  place(x, z, yaw, { pitch = 0 } = {}) {
    this.walker.reset(x, -z, yaw); this.yaw = yaw; this.pitch = pitch; this.path = null; this.stray = [0, 0]; this.bow = this.bowV = this.bowTo = 0;
    this.girl.gait = this.walker.pose(0); this.girl.bow = this.girl.lean = this.girl.leanTo = 0;
    this.girl.settle(); this.see(0);
  }

  /** 歩いていく。done になるまで、毎コマ step が進める */
  go(to, { yaw = null, speed = 1.75, near = 0.05, straight = false } = {}) {
    const from = [this.x, this.z], P = straight ? [to] : route(from, to);
    this.path = { P, i: 0, yaw, speed, near, t: 0, done: false }; this.stuck = 0; this.stray = [0, 0];
    return this.path;
  }
  halt() { this.path = null; }

  /** move：スティック、look：見まわし（ラジアン） */
  step(dt, { move = null, look = null } = {}) {
    if (!(dt > 0)) return;
    const W = this.walker, before = [this.x, this.z];
    let want = { x: 0, y: 0 }, face = null, turnTo = null;
    if (look && (look.x || look.y)) { this.still = 0; if (this.path) { this.stray[0] = clamp(this.stray[0] - look.x / D, -110, 110); this.stray[1] = clamp(this.stray[1] + look.y / D, -50, 50); } else if (!this.aim) { this.yaw -= look.x / D; this.pitch = clamp(this.pitch + look.y / D, -58, 72); } }
    else this.still += dt;
    if (this.path) {
      const A = this.path; A.t += dt;
      const last = A.i === A.P.length - 1, [tx, tz] = A.P[A.i], dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
      if (!last && d < 0.45) A.i++;
      else if (last && d < A.near) { face = A.yaw ?? this.yaw; if (A.yaw === null || Math.abs(wrap(A.yaw - W.yaw)) < 7 || A.end > 1.2) A.done = true; A.end = (A.end || 0) + dt; }
      else { const v = last ? Math.min(A.speed, d * 2.6 + 0.10) : A.speed; want = { x: (dx / d) * v, y: (-dz / d) * v }; }
      // 目は、少し先の道へ。着く手前から、着いたときの向きへ
      let rest = d; for (let i = A.i; i < A.P.length - 1; i++) rest += Math.hypot(A.P[i + 1][0] - A.P[i][0], A.P[i + 1][1] - A.P[i][1]);
      let q = [tx, tz], far = d; for (let i = A.i; far < 1.7 && i < A.P.length - 1; i++) { const n = A.P[i + 1], l = Math.hypot(n[0] - q[0], n[1] - q[1]), k = Math.min(1, (1.7 - far) / Math.max(l, 1e-3)); q = [q[0] + (n[0] - q[0]) * k, q[1] + (n[1] - q[1]) * k]; far += l; }
      const way = Math.hypot(q[0] - this.x, q[1] - this.z) > 0.25 ? Math.atan2(q[0] - this.x, q[1] - this.z) / D : A.yaw ?? this.yaw, k = A.yaw === null ? 0 : 1 - smoothstep(0.35, 1.9, rest);
      turnTo = way + wrap((A.yaw ?? way) - way) * k;
      if (this.still > 0.9) { this.stray[0] = damp(this.stray[0], 0, 3, dt); this.stray[1] = damp(this.stray[1], 0, 3, dt); }
      // 進めないときは、その場へ移す
      this.stuck = d > 0.3 && W.v < 0.12 && A.t > 0.8 ? this.stuck + dt : 0;
      if (this.stuck > 1.4 || A.t > 40) { const e = A.P[A.P.length - 1]; W.reset(e[0], -e[1], A.yaw ?? W.yaw); A.done = true; }
    } else if (move && (move.x || move.y)) {
      const a = this.yaw * D, f = [Math.sin(a), Math.cos(a)], r = [-Math.cos(a), Math.sin(a)], v = this.speed * (move.y < -0.2 ? 0.7 : 1), vx = (f[0] * move.y + r[0] * move.x) * v, vz = (f[1] * move.y + r[1] * move.x) * v;
      want = { x: vx, y: -vz };
    } else face = this.aim?.body ?? (Math.abs(wrap(this.yaw - W.yaw)) > 30 || this.aim ? this.yaw : null);
    W.step(dt, want, face);
    // 目の向き
    const goal = this.aim;
    if (turnTo !== null) {
      const y = turnTo + this.stray[0], p = (this.path.pitch ?? 2) + this.stray[1];
      this.yaw += clamp(wrap(y - this.yaw) * (1 - Math.exp(-(this.still < 0.9 ? 12 : 3.4) * dt)), -230 * dt, 230 * dt); this.pitch = damp(this.pitch, p, this.still < 0.9 ? 12 : 2.6, dt);
    } else if (goal) { const r = goal.rate ?? 4; this.yaw += wrap((goal.yaw ?? this.yaw) - this.yaw) * (1 - Math.exp(-r * dt)); this.pitch = damp(this.pitch, goal.pitch ?? this.pitch, r, dt); }
    this.fov = damp(this.fov, goal?.fov ?? 66, 3.5, dt);
    // おじぎ（行き過ぎないばね）
    const k = this.bowRate, n = Math.ceil(dt * k * 3), h = dt / n; for (let i = 0; i < n; i++) { this.bowV += (k * k * (this.bowTo - this.bow) - 2 * k * this.bowV) * h; this.bow += this.bowV * h; }
    const g = this.girl; g.bow = Math.max(this.bow, 0);
    g.gait = W.pose(dt);
    if (this.first) g.look = [clamp(this.pitch * 0.8, -30, 40), clamp(wrap(this.yaw - W.yaw), -62, 62)];
    g.unseen = this.first && this.pitch < 16;   // 前を向いているあいだ、自分の胴とすそは見えない
    g.step(dt);
    this.moved = Math.hypot(this.x - before[0], this.z - before[1]);
  }

  /** 一人称のカメラ。頭の揺れは、少しだけ残す */
  see(dt) {
    const e = this.girl.eye(), c = this.camera, W = this.walker, P = W.girlPhase || this.girl.gait?.phase, k = dt > 0 ? 1 - Math.exp(-22 * dt) : 1;
    for (let i = 0; i < 3; i++) this.eye[i] += (e[i] - this.eye[i]) * (i === 1 ? k : dt > 0 ? 1 - Math.exp(-40 * dt) : 1);
    c.position.set(...this.eye);
    this.roll = damp(this.roll, P ? -0.35 * P.carry : 0, 8, Math.max(dt, 0));
    c.rotation.order = 'YXZ';
    c.rotation.set(-clamp(this.pitch + Math.max(this.bow, 0) * 0.94, -80, 86) * D, (this.yaw - 180) * D, this.roll * D);
    const tall = c.aspect < 1, f = tall ? Math.min(this.fov * 1.25, 84) : this.fov;
    if (Math.abs(f - c.fov) > 1e-3) { c.fov = f; }
    c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
}

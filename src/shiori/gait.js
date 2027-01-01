// 歩き。足の置き方（かかと → 親指の付け根 → つま先）と、腰・胸の揺れは シオリ/src/move.py と同じ形。
// 映像では、足を置く場所を先に全部決めてから体を乗せていた。ここではスティックでいつ向きが変わるか分からないので、逆にする：
//   体は、望まれた速さと向きへなめらかに動く → 足は「着く瞬間に体がいる所」へ振り出す（振っている間、行き先を直し続ける）
//   着いた足は動かさない（すべらない）。体の向きとのずれが大きくなったら、親指の付け根を軸に回す
import { add, sub, scale, mul, mulV, rotX, rotY, rotZ, clamp, ss, smoother, lerp3 } from './m3.js';

const ANKLE = [0.0703, 0.02145, 0.1386], BALL = [0.0756, -0.0776, 0], TIP = [0.0767, -0.133, 0], HEEL = [0.075, 0.043, 0], TOE_J = [0.0756, -0.0776, 0.0264];
const BEND = 33, LAND = -17, OFF = 50, ROLL = 4.2, BOTH = 0.13, LIFT = 0.030;
const HIP = 0.931, LEG = 0.7864, WIDTH = 0.050;
const FULL = 0.5 / 0.55;                          // 映像の歩き（0.50 m を 0.55 秒で）。揺れと足の上げ方は、この速さで 1
const CAREFUL = 0.72;                             // 段を上り下りするとき・配管をまたぐときの速さ（m/秒）
const PROBE = 0.05;                               // 行く先が空いているかを、何 m 先で見るか
const TRY = 1.4, DODGE = 0.46;                    // 小さな物をよける：何 m 先まで歩いてみるか、横へ何 m までならよけるか
// 足を置く場所を、どうずらして探すか（前、横）。近い順
const SHIFTS = [-0.24, -0.21, -0.18, -0.15, -0.12, -0.09, -0.06, -0.03, 0, 0.03, 0.06, 0.09, 0.12, 0.15, 0.18, 0.21, 0.24].flatMap((a) => [-0.12, -0.06, 0, 0.06, 0.12].map((k) => [a, k])).sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
const CLOSER = 0.12;                              // 足は、体の中心より、物へ何 m 近づいてよいか
const side = (s) => (s === 'L' ? 1 : -1), other = (s) => (s === 'L' ? 'R' : 'L');
const mirror = (p, s) => (s === 'L' ? p : [-p[0], p[1], p[2]]);

/** 点を通る、行き過ぎない曲線（move.keys） */
export function keys(x, K, start = 0, end = 0) {
  const n = K.length;
  let i = 0;
  while (i < n - 2 && x > K[i + 1][0]) i++;
  const d = (k) => (K[k + 1][1] - K[k][1]) / (K[k + 1][0] - K[k][0]);
  const m = (k) => {
    if (k === 0) return start;
    if (k === n - 1) return end;
    const a = d(k - 1), b = d(k);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const h = K[i + 1][0] - K[i][0], u = clamp((x - K[i][0]) / h, 0, 1), u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * K[i][1] + (u3 - 2 * u2 + u) * h * m(i) + (3 * u2 - 2 * u3) * K[i + 1][1] + (u3 - u2) * h * m(i + 1);
}

/** 床に立つ靴。pitch > 0 かかとが上がる、< 0 つま先が上がる → [足首, 3×3, つま先の曲げ] */
export function shoe(s, pitch, plant) {
  const R = rotZ(plant.yaw), A = mirror(ANKLE, s), J = mirror(TOE_J, s), c = [A[0], 0, 0];
  let a, F, toe;
  if (pitch <= 0) {
    const H = mirror(HEEL, s);
    F = rotX(pitch);
    a = add(H, mulV(F, sub(A, H)));
    toe = 0;
  } else {
    const tip = mirror(TIP, s);
    toe = Math.min(pitch, BEND);
    const j = add(tip, mulV(rotX(pitch - toe), sub(J, tip)));
    F = rotX(pitch);
    a = add(j, mulV(F, sub(A, J)));
    toe = -toe;
  }
  return [add(plant.p, mulV(R, sub(a, c))), mul(R, F), toe];
}

/** 宙にある靴の、いちばん低い所の高さ */
function lowest(s, a, F, toe) {
  const A = mirror(ANKLE, s), J = mirror(TOE_J, s), G = mul(F, rotX(toe));
  const z = (q) => a[2] + mulV(F, sub(mirror(q, s), A))[2];
  return Math.min(z(HEEL), z(BALL), a[2] + mulV(F, sub(J, A))[2] + mulV(G, sub(mirror(TIP, s), J))[2]);
}

const landing = (u, a) => (u >= 0.2 || !a ? 0 : keys(u, [[0, a], [0.13, a * 0.18], [0.2, 0], [1, 0]]));
const rising = (u, b) => (u <= 0.5 ? 0 : keys(u, [[0, 0], [0.5, 0], [0.7, b * 0.2], [0.88, b * 0.62], [1, b]], 0, ROLL * b));
export const fwd = (yaw) => mulV(rotZ(yaw), [0, -1, 0]);
export const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

/** 速さ（m/s）→ 1 歩の時間 */
export const period = (v) => clamp(0.82 - 0.32 * v + 0.027 * v * v, 0.42, 0.8);

export class Walker {
  /** ground(x, y) → 床の高さ、free(x, y, closer) → 歩ける所へ直した [x, y]（closer：体の中心より、物へ何 m 近づいてよいか）、
   *  gap(x, y) → 体の中心があと何 m 動けるか（負：入れない所）、lead(x, y, dx, dy) → 細い通路で、押された向きの代わりに進む向き（なければ null）、
   *  body: Body（腰から脚の付け根までを知るため） */
  constructor({ ground = () => 0, free = (x, y) => [x, y], gap = () => 9, lead = () => null, body = null } = {}) {
    Object.assign(this, { ground, free, gap, lead });
    this.hipAt = body ? 'LR'.split('').map((s) => sub(body.h('thigh.' + s), body.h('hips'))) : [[0.05115, 0, 0], [-0.05115, 0, 0]];
    this.hips0 = body ? body.h('hips') : [0, 0, 0.924];
    this.period = period;
    this.onStep = null; // 足が着いたとき：(s, 強さ, 場所)
    this.reset(0, 0, 0);
  }

  reset(x, y, yaw) {
    this.x = x; this.y = y; this.yaw = yaw; this.rate = 0; this.v = 0;
    this.speed = 0; this.vx = 0; this.vy = 0;
    this.go = 0; this.size = 0; this.shut = false; this.dodge = 0; this.by = [0, 0]; this.skip = this.every = 0; this.want = { x: 0, y: 0 }; this.look = null; this.idle = 0; this.rest = null;
    this.on = 'L'; this.u = 0; this.T = 0.55; this.walking = false; this.first = false;
    this.low = 0; this.z = this.ground(x, y);
    this.foot = {};
    for (const s of 'LR') this.foot[s] = { plant: this.home(s, x, y, yaw, s === 'L' ? 0.02 : -0.03), a: 0, t: 9, rise: 0, air: null, pose: null };
    this.time = 0;
  }

  /** 立っているときの足の場所。物のそば・段の角では、置ける所へずらす（着く場所の決め方と同じ） */
  home(s, x, y, yaw, ahead = -0.02) {
    const q = mulV(rotZ(yaw), [side(s) * WIDTH * 1.15, -ahead, 0]), [X, Y] = this.free(x + q[0], y + q[1], CLOSER);
    return { yaw: yaw + 7 * side(s), p: this.level(X, Y, yaw) };
  }

  /**
   * 小さな物（浮き輪・手すり・ベンチの角）に行く手をふさがれているとき、どちらへよければ先へ進めるか。よける向き（よけないときは null）。
   * いまの場所からと、横へ少しずつずれた場所から、まっすぐ（壁ではすべって）歩いてみて、ずっと先まで行ける所があれば、そこへ向かう。
   * 壁が続いている所では、どこから歩いても同じなので、よけない。
   */
  around(q, dx, dy) {
    const walk = (s) => {
      let x = q.x - dy * s, y = q.y + dx * s;
      const x0 = x, y0 = y;
      for (let a = 0, g = this.gap(x, y); a < TRY;) {
        const h = Math.min(Math.max(g, 0.07), TRY - a);
        x += dx * h; y += dy * h; a += h;
        if ((g = this.gap(x, y)) < 0) [x, y] = this.free(x, y, 0);
        if (!s && !first) first = [x - x0, y - y0];
      }
      return (x - x0) * dx + (y - y0) * dy;
    };
    let first = null;
    const p = walk(0);
    let to = 0, most = 0.25;
    if (p < TRY - most) for (const k of [1, -1]) for (let s = 0.075; s < DODGE; s += 0.075) {
      if (this.gap(q.x - dy * s * k, q.y + dx * s * k) < -0.012) break;
      const gain = walk(k * s) - p - 0.6 * s + (k === q.dodge ? 0.15 : 0);
      if (gain > most) { most = gain; to = k * (s + 0.05); }
    }
    q.dodge = Math.sign(to);
    if (!to) {
      // 壁の数 cm のくぼみにはまって動けないとき：大きめの 1 歩なら抜けられるなら、そちらへ
      const [x, y] = this.free(q.x + dx * PROBE, q.y + dy * PROBE, 0), l = Math.hypot(...first);
      return p > 0.15 && l > 0.02 && Math.hypot(x - q.x, y - q.y) < 0.35 * PROBE ? [first[0] / l, first[1] / l] : null;
    }
    const l = Math.max(p - 0.1, 0.03), n = Math.hypot(l, to);
    return [(dx * l - dy * to) / n, (dy * l + dx * to) / n];
  }

  /** 押された向き（単位ベクトル）→ 進む向き */
  course(q, dx, dy) {
    const e = this.lead(q.x, q.y, dx, dy);
    return e ? this.around(q, e[0], e[1]) || e : this.around(q, dx, dy) || [dx, dy];
  }

  /** 体だけを dt 進める：向き → 速さ → 場所。q は { x, y, yaw, rate, speed, shut, dodge, by, skip, every }（この歩き自身か、先読みの写し。先読みでは、よける向きを数回に 1 度だけ求める） */
  drive(q, dt) {
    const { want, look } = this, w = Math.hypot(want.x, want.y), active = w > 0.05;
    // 向き：望む向きへ、ばねで（行き過ぎない）。物に斜めに当たるときは、物に沿う向きへ。正面から当たるときは、立ち止まる
    let goal = q.yaw, open = 1;
    if (active) {
      let dx = want.x / w, dy = want.y / w;
      if (!(q.skip-- > 0)) { q.by = this.course(q, dx, dy); q.skip = q.every; }
      [dx, dy] = q.by;
      const [px, py] = this.free(q.x + dx * PROBE, q.y + dy * PROBE, 0), sx = (px - q.x) / PROBE, sy = (py - q.y) / PROBE;
      open = Math.hypot(sx, sy);
      q.shut = open < (q.shut ? 0.34 : 0.24);         // ほぼ正面。いったん止まったら、はっきり横を向くまで止まっている
      const m = q.shut ? 0 : ss(0.99, 0.9, open);
      dx += (sx - dx) * m; dy += (sy - dy) * m;
      goal = Math.atan2(dx, -dy) * 180 / Math.PI;
    } else if (look !== null) goal = look;
    const off = wrap(goal - q.yaw), k = active ? 12 : 7, most = active ? 280 : 150;
    q.rate = clamp(q.rate + (k * k * off - 2 * k * q.rate) * dt, -most, most);
    q.yaw += q.rate * dt;
    // 速さ：大きく向きを変えるあいだは、その場で回る
    const to = active ? w * ss(100, 25, Math.abs(wrap(goal - q.yaw))) * (q.shut ? 0 : ss(0, 0.6, open)) : 0, acc = to > q.speed ? 3.0 : 4.2;
    const f = fwd(q.yaw), slow = Math.min(to, this.rough(q.x, q.y, f) ? CAREFUL : 9);
    q.speed += clamp(slow - q.speed, -acc * dt, acc * dt);
    [q.x, q.y] = this.free(q.x + f[0] * q.speed * dt, q.y + f[1] * q.speed * dt, 0);
    return { off, to };
  }

  /** すぐ後ろから 0.5 m 先までに、段や、またぐ物があるか */
  rough(x, y, f) {
    let lo = Infinity, hi = -Infinity;
    for (let a = -0.12; a <= 0.5; a += 0.04) { const z = this.ground(x + f[0] * a, y + f[1] * a); lo = Math.min(lo, z); hi = Math.max(hi, z); }
    return hi - lo > 0.07;
  }

  /** このまま入力が続いたら、t 秒後に体はどこで、どちらを向いて、どれだけの速さか */
  ahead(t) {
    const q = { x: this.x, y: this.y, yaw: this.yaw, rate: this.rate, speed: this.speed, shut: this.shut, dodge: this.dodge, by: this.by, skip: 0, every: 3, v: this.v }, n = Math.ceil(t / 0.035), h = t / Math.max(n, 1);
    for (let i = 0; i < n; i++) {
      const x = q.x, y = q.y;
      this.drive(q, h);
      q.v += (Math.hypot(q.x - x, q.y - y) / h - q.v) * Math.min(1, h / 0.06);
    }
    return q;
  }

  /** want: { x, y } 世界での望む速度（m/s）。look: 立ち止まったまま向きたい向き（度。なければ null） */
  step(dt, want, look = null) {
    this.time += dt;
    this.want = want; this.look = look;
    const x0 = this.x, y0 = this.y, { off, to } = this.drive(this, dt), active = to > 0.05;
    const far = this.leash(x0, y0);
    if (dt > 0) {
      const e = Math.min(1, dt / 0.06);
      this.vx += ((this.x - x0) / dt - this.vx) * e;
      this.vy += ((this.y - y0) / dt - this.vy) * e;
    }
    const v = Math.hypot(this.vx, this.vy);           // 本当に進んだ速さ（壁に当たれば 0 に近づく）
    this.v = v;
    const turning = Math.min(1, Math.abs(this.rate) / 140);

    // 歩みの時計
    const T = Math.min(this.period(Math.max(v, to * 0.9)), active || v > 0.3 ? 9 : 0.5, turning > 0.5 && v < 0.5 ? 0.42 : 9);
    this.T += (T - this.T) * Math.min(1, dt / 0.12);
    this.go += (clamp(Math.max(v / FULL, turning * 0.35), 0, 1.12) - this.go) * Math.min(1, dt / (this.walking ? 0.13 : 0.2));
    this.size += (clamp(Math.max(v / FULL, turning * 0.3), 0.12, 1.15) - this.size) * Math.min(1, dt / 0.08);
    if (!this.walking && (this.speed > 0.06 || (this.astray() && !this.rested()))) this.begin(off);
    if (this.walking) {
      this.u += dt / this.T * (1 + 1.6 * far);         // 軸足から離れたら、次の足を急ぐ
      this.swing(dt);
      if (this.u >= 1) this.land();
    } else this.u = 0;
    for (const s of 'LR') { const q = this.foot[s]; q.t += dt; q.rise = this.walking ? this.rising(s) : q.rise * Math.exp(-dt / 0.07); }
    this.pivot(dt);
    return this;
  }

  /** 体が軸足から離れすぎないようにする（向きを急に変えたとき、脚が届かずに腰が沈むのを防ぐ）。返す値：0 ふつう 〜 1 限界 */
  leash(x0, y0) {
    if (!this.walking) return 0;
    const s = this.on, p = this.foot[s].plant.p, q = mulV(rotZ(this.yaw), [side(s) * WIDTH, 0, 0]), at = (x, y) => Math.hypot(x + q[0] - p[0], y + q[1] - p[1]);
    const usual = Math.max(0.5 * this.v * this.T, 0.12) + 0.03, d = at(this.x, this.y), d0 = at(x0, y0), far = clamp((d - usual) / 0.12, 0, 1);
    if (far >= 1 && d > d0) {                          // これより先へは、次の足が着くまで出ない
      const k = Math.max(d0, usual + 0.12) / d;
      const [x, y] = this.free(p[0] - q[0] + (this.x + q[0] - p[0]) * k, p[1] - q[1] + (this.y + q[1] - p[1]) * k, 0);
      this.x = x; this.y = y;
    }
    return far;
  }

  /** 足が、立っているときの場所からどれだけ離れているか */
  offHome(s) {
    const p = this.foot[s].plant, h = this.home(s, this.x, this.y, this.yaw), t = mulV(rotZ(-this.yaw), sub(p.p, h.p));
    return Math.max(Math.abs(t[0]) / 0.045, Math.abs(t[1]) / 0.075, Math.abs(wrap(p.yaw - h.yaw)) / 26);
  }
  astray() { return this.offHome('L') > 1 || this.offHome('R') > 1; }
  /** 角などで、足をそろえる場所が決まらないとき：2 歩踏んでも体が動かなければ、そこで立つ */
  rested() { const r = this.rest; return !!r && Math.hypot(this.x - r[0], this.y - r[1]) < 0.015 && Math.abs(this.yaw - r[2]) < 4; }

  begin(off) {
    this.walking = true;
    this.first = true;
    this.u = 0;
    // 後ろに残っている足から。その場で回るときは、回る側の足から
    const back = (s) => mulV(rotZ(-this.yaw), sub(this.foot[s].plant.p, [this.x, this.y, 0]))[1];
    const s = Math.abs(off) > 35 ? (off > 0 ? 'L' : 'R') : back('L') > back('R') ? 'L' : 'R';
    this.on = other(s);
  }

  /** 次に着く場所：着く瞬間の体の場所から、半歩先 */
  aim(s, left) {
    const b = this.ahead(left), m = Math.min(1, b.v / 0.35), L = b.v * this.T;
    const q = mulV(rotZ(b.yaw), [side(s) * WIDTH * (1.15 - 0.15 * m), -L / 2 + 0.02 * (1 - m), 0]);
    const [x, y] = this.free(b.x + q[0], b.y + q[1], CLOSER);
    return { yaw: b.yaw + side(s) * (7 - 4 * m), p: this.level(x, y, b.yaw), body: [b.x, b.y, b.yaw] };
  }

  /** (x, y) に yaw の向きで置いた靴の下の、床の [いちばん低い所, 高い所, 平均] */
  under(x, y, yaw, front = 0.155, back = 0.065) {
    const f = fwd(yaw);
    let lo = Infinity, hi = -Infinity, sum = 0;
    for (let i = 0; i <= 6; i++) for (const k of [-0.042, 0, 0.042]) {
      const a = -back + (front + back) * i / 6, z = this.ground(x + f[0] * a - f[1] * k, y + f[1] * a + f[0] * k);
      if (z < lo) lo = z;
      if (z > hi) hi = z;
      sum += z;
    }
    return [lo, hi, sum / 21];
  }

  /** 靴がまるごと同じ高さに乗る所へ、少しずらす（段の角や配管に、半分だけ乗らない） */
  level(x, y, yaw) {
    const f = fwd(yaw);
    let best = null;
    for (const [a, k] of SHIFTS) {
      const X = x + f[0] * a - f[1] * k, Y = y + f[1] * a + f[0] * k, [lo, hi, mean] = this.under(X, Y, yaw);
      if (hi - lo < 0.012) return [X, Y, hi];
      const part = (mean - lo) / (hi - lo), bad = Math.min(part, 1 - part);   // どこにもなければ、かかる所がいちばん少ない所
      if (!best || bad < best[3]) best = [X, Y, part < 0.5 ? lo : hi, bad];
    }
    return best.slice(0, 3);
  }

  /** 宙にある足 */
  swing(dt) {
    const s = other(this.on), q = this.foot[s], both = Math.min(BOTH, this.T * 0.3), ub = both / this.T;
    if (this.u < ub) return;
    const left = Math.max(0, (1 - this.u) * this.T), all = this.T - both;
    if (!q.air) {
      const b = this.lift(s), rate = this.first ? (1.5 * b) / both : (ROLL * b) / (this.T + both);
      const now = shoe(s, b, q.plant), was = shoe(s, b - rate * 1e-3, q.plant);
      q.air = { from: q.plant, a0: now[0], v0: scale(sub(now[0], was[0]), 1e3), b, rate, to: this.aim(s, left), z: null };
    }
    const w = clamp((this.u - ub) / (1 - ub), 0, 1), air = q.air;
    // 行き先は、着くころには動かさない
    const goal = this.aim(s, left), e = Math.min(1, dt / 0.05) * ss(0.92, 0.6, w);
    air.w = w; air.body = goal.body;
    const same = Math.abs(goal.p[2] - air.to.p[2]) < 0.012;
    if (w < 0.4 && !same) air.to = goal;                // 段の上か下かは、早いうちに決める
    else if (same) {
      const p = lerp3(air.to.p, goal.p, e), yaw = air.to.yaw + wrap(goal.yaw - air.to.yaw) * e, [lo, hi] = this.under(p[0], p[1], yaw);
      if (hi - lo < 0.012 || w < 0.4) air.to = { yaw, p };
    }
    const land = LAND * Math.min(1, this.size), end = shoe(s, land, air.to)[0], w2 = w * w, w3 = w2 * w;
    const a1 = air.end = air.end ? lerp3(air.end, end, Math.min(1, dt / 0.06 + ss(0.75, 0.97, w))) : end;   // 行き先が段の上へ変わっても、足は跳ばない
    const h = [0, 1, 2].map((k) => (2 * w3 - 3 * w2 + 1) * air.a0[k] + (w3 - 2 * w2 + w) * air.v0[k] * all + (3 * w2 - 2 * w3) * a1[k]);
    const pitch = keys(w, [[0, air.b], [0.16, air.b * 1.1], [0.45, air.b * 0.42], [0.72, 0], [0.9, land], [1, land]], air.rate * all);
    const toe = -keys(w, [[0, Math.min(air.b, BEND)], [0.35, 8 * Math.min(1, air.b / OFF)], [0.7, 0], [1, 0]]);
    const F = mul(rotZ(air.from.yaw + wrap(air.to.yaw - air.from.yaw) * smoother(w)), rotX(pitch));
    const z0 = air.from.p[2], z1 = air.to.p[2], up = LIFT * (0.45 + 0.55 * Math.min(1, this.size));
    const base = (w) => {
      const sn = Math.max(Math.sin(Math.PI * w), 0);
      return Math.abs(z1 - z0) > 0.02 ? z0 + (z1 - z0) * (z1 > z0 ? ss(0.02, 0.62, w) : ss(0.35, 0.98, w)) + 0.055 * Math.max(Math.sin(Math.PI * Math.min(w * 1.05, 1)), 0) ** 1.2
        : z0 + (z1 - z0) * w + up * (0.55 * sn ** 0.8 + 0.45 * sn * (1 - w));
    };
    // 前後の少しのあいだに靴の下を通る物（段の角・配管）を見て、当たる前に上げておく
    const path = (w, k) => { const a = w * w, b = a * w; return (2 * b - 3 * a + 1) * air.a0[k] + (b - 2 * a + w) * air.v0[k] * all + (3 * a - 2 * b) * a1[k]; };
    let over = 0;
    for (let i = -6; i <= 6; i++) {
      const e = w + i * 0.045;
      if (e < 0.02 || e > 0.98) continue;
      const yaw = air.from.yaw + wrap(air.to.yaw - air.from.yaw) * smoother(e), o = mulV(rotZ(yaw), [0, ANKLE[1], 0]), top = this.under(path(e, 0) - o[0], path(e, 1) - o[1], yaw, 0.16, 0.07)[1];
      if (top < (e < 0.5 ? z0 : z1) + 0.012) continue;  // 離れる所・着く所と同じ高さの床
      over = Math.max(over, (top + 0.018 - base(e)) * (1 - (i / 7) ** 2) ** 2);
    }
    air.over = (air.over || 0) + (over - (air.over || 0)) * Math.min(1, dt / (over > (air.over || 0) ? 0.035 : 0.06));   // 角にかすったコマだけ跳ね上がらないように
    const want = base(w) + air.over;
    const g = [h[0], h[1], h[2] + want - lowest(s, h, F, toe)], j = ss(0, 0.16, w) * ss(1, 0.9, w);
    g[2] = g[2] * j + h[2] * (1 - j);
    air.pose = [g, F, toe];
    air.land = land;
  }

  land() {
    const s = other(this.on), q = this.foot[s];
    this.u -= 1;
    if (q.air) {
      q.plant = { yaw: q.air.to.yaw, p: q.air.to.p };
      q.a = q.air.land;
      q.t = this.u * this.T;
      this.onStep?.(s, Math.min(1, this.size), q.plant.p);
    }
    q.air = null;
    this.on = s;
    this.first = false;
    // 止まるとき：両足がそろっていれば立つ。後ろの足が残っていれば、もう 1 歩で引き寄せる
    const idle = this.speed < 0.06 && this.v < 0.12 && Math.abs(this.rate) < 40;
    this.idle = idle ? this.idle + 1 : 0;
    if (idle && (this.idle > 2 || !this.astray())) { this.walking = false; this.u = 0; this.first = false; this.rest = [this.x, this.y, this.yaw]; }
  }

  /** この足が、床を離れる瞬間のかかとの上がり */
  lift() { return OFF * clamp(this.first ? Math.max(this.size, Math.min(1, this.speed / 0.6)) * 0.6 : this.size, 0, 1); }

  /** 立っている足の、かかとの上がり（離れる前） */
  rising(s) {
    const both = Math.min(BOTH, this.T * 0.3), all = this.T + both;
    if (s === this.on) return rising((this.u * this.T) / all, this.lift(s));
    if (this.first) { const u = clamp((this.u * this.T) / both, 0, 1); return this.lift(s) * u * u * (1.5 - 0.5 * u); }
    return rising(clamp((this.T + this.u * this.T) / all, 0, 1), this.lift(s));
  }

  /** 立っている足の傾き：着いてから足裏が床に着くまで＋離れる前 */
  pitch(s) {
    const q = this.foot[s];
    return landing(q.t / (this.T + Math.min(BOTH, this.T * 0.3)), q.a) + q.rise;
  }

  /** 着いている足と体の向きのずれが大きいとき、親指の付け根を軸に回す */
  pivot(dt) {
    for (const s of 'LR') {
      const q = this.foot[s];
      if (q.air) continue;
      const d = wrap(this.yaw + 5 * side(s) - q.plant.yaw), over = Math.abs(d) - 38;
      if (over <= 0) continue;
      const turn = Math.sign(d) * Math.min(over, 420 * dt), c = mirror([ANKLE[0], 0, 0], s), tilt = this.pitch(s), b = sub(mirror(tilt < -1 ? HEEL : tilt > BEND ? TIP : BALL, s), c);   // 床に着いている所で回る
      const p0 = add(q.plant.p, mulV(rotZ(q.plant.yaw), b));
      const yaw = q.plant.yaw + turn, to = sub(p0, mulV(rotZ(yaw), b)), [lo, hi] = this.under(to[0], to[1], yaw), [lo0, hi0] = this.under(q.plant.p[0], q.plant.p[1], q.plant.yaw);
      if (hi - lo > Math.max(0.012, hi0 - lo0)) continue;   // 回すと、壁ぎわの台などに入る。次の一歩まで待つ
      q.plant = { yaw, p: to };
    }
  }

  /** 下半身と胴の姿勢（move.pose_of と同じ数字）。腕・頭は呼ぶ側で足す */
  pose(dt, { sway = 0.017, bob = 0.012, twist = 4.5, drop = 2.6, lean = 2.0 } = {}) {
    const go = this.go, u = this.u, sd = side(this.on), q = Math.PI * u;
    const carry = sd * Math.sin(q) * go, lead = sd * Math.cos(q) * go, up = -Math.cos(2 * q + 0.35);
    lean *= go;
    const feet = {};
    for (const s of 'LR') { const f = this.foot[s]; feet[s] = f.air ? f.air.pose : shoe(s, this.pitch(s), f.plant); f.pose = feet[s]; }
    // 床の高さ：両足のあいだ。段を上るあいだは、ゆっくり追う
    const zl = this.foot.L.air ? this.foot.L.air.to.p[2] : this.foot.L.plant.p[2], zr = this.foot.R.air ? this.foot.R.air.to.p[2] : this.foot.R.plant.p[2];
    this.z += ((zl + zr) / 2 - this.z) * Math.min(1, dt / 0.13);
    const c = { at: [this.x, this.y], turn: this.yaw, ground: this.z };
    c.hips = [sway * carry, 0, this.z + bob * (up - 1) * go + HIP - 0.924, lean, -twist * lead, -drop * carry];
    c.spine = [lean * 0.6, twist * 0.55 * lead, drop * 0.6 * carry];
    c.chest = [lean * 0.3 + 0.8 * go * Math.cos(2 * q), twist * 0.85 * lead, drop * 0.55 * carry];
    const back = rotZ(-this.yaw);
    for (const s of 'LR') c['foot' + s] = [mulV(back, sub(feet[s][0], [this.x, this.y, 0])), mul(back, feet[s][1]), feet[s][2]];
    // どちらの脚も伸びきらない高さまで、腰を下げる
    const H = mul(rotZ(c.hips[4]), mul(rotX(c.hips[3]), rotY(c.hips[5])));
    let need = 0;
    'LR'.split('').forEach((s, k) => {
      const r = mulV(H, this.hipAt[k]), hip = [this.hips0[0] + c.hips[0] + r[0], this.hips0[1] + c.hips[1] + r[1], this.hips0[2] + c.hips[2] + r[2]], A = c['foot' + s][0];
      const d2 = (A[0] - hip[0]) ** 2 + (A[1] - hip[1]) ** 2;
      need = Math.min(need, A[2] + Math.sqrt(Math.max((0.9965 * LEG) ** 2 - d2, 0.05)) - hip[2]);
      // 低い所へ降りるときは、足が着く前から腰を下げはじめる（着いた瞬間に、がくっと下がらない）
      const air = this.foot[s].air;
      if (air?.body && air.w > 0.4) {
        const [bx, by, yaw] = air.body, B = mulV(rotZ(-yaw), sub(shoe(s, air.land, air.to)[0], [bx, by, 0])), e2 = (B[0] - this.hips0[0] - this.hipAt[k][0]) ** 2 + (B[1] - this.hips0[1] - this.hipAt[k][1]) ** 2;
        need = Math.min(need, (B[2] + Math.sqrt(Math.max((0.9965 * LEG) ** 2 - e2, 0.05)) - hip[2] + 0.05) * ss(0.4, 0.95, air.w));
      }
    });
    this.low += (need - this.low) * Math.min(1, dt / (need < this.low ? 0.025 : 0.09));
    c.hips[2] += this.low;
    this.need = need;
    c.phase = { carry, lead, up, u };
    return c;
  }
}

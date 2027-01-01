// 境内のシオリ：立つ・歩く・おじぎ・手を合わせる・手を打つ・物を持つ。
// 姿勢は数字で持ち、毎コマ body.js の計算で骨にする（形の元：20261231_シオリの屋上／3Dキャラ）。
//   腕は「手首の場所・手の向き・指の曲げ」を目標（want）として渡すと、ばねで、そこへなめらかに動く（poses.js）
import { Body } from './body.js';
import { Soft } from './soft.js';
import { Kimono } from './Kimono.js';
import { POSES, SOFT } from './poses.js';
import { EYE, add, sub, scale, cross, unit, mul, mulV, T, frame, between, lerp3, ss, slerp, D2R } from './m3.js';

const near = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
// 合わせた手の指の向き（手の骨から見て。[手のひら側へ, 小指側へ]、度）。元の形の指は、内と小指側へ曲がっているので、向きをじかに決める
const PALMS = { thumb: [[-10, -34], [-2, -12], [2, 4]], index: [[0, 1], [0, 1], [1, 1]], middle: [[0, 0], [0, 0], [1, 0]], ring: [[0, -1], [0, -1], [1, 0]], pinky: [[0, -3], [0, -2], [1, -1]] };
const mixF = (a, b, k) => Object.fromEntries(Object.keys(a).map((n) => [n, a[n].map((x, i) => x * (1 - k) + b[n][i] * k)]));

export class Girl {
  constructor(figure, { detail = 1, lite = false } = {}) {
    this.lite = lite;            // 計算の遅い端末：髪と袖の揺れを粗く
    this.f = figure;
    this.body = new Body(figure.rig);
    this.soft = new Soft(this.body, figure.rig);
    Object.assign(this.soft, { wind: [-0.7, 0.8, 0.1], calm: 3.2, along: { hair: 0.62, skirt: 0.4 } });
    this.D = this.body.D;
    this.time = 0;
    this.at = [0, 0];            // Blender の座標（x、-z）
    this.turn = 180;             // 180 ＝ 奥（拝殿）を向く
    this.floor = 0;              // 立っている所の高さ
    this.bow = 0;                // おじぎ（度）
    this.lean = this.leanTo = 0; // 身を乗り出す（腰を前へ寄せる。m）。足は、その場のまま
    this.look = [0, 0];          // 顔の向き（上下、左右）
    this.lid = 0;                // 目を閉じている割合
    this.eyes = [0, 0];          // 目の向き
    this.hide = false;           // 一人称
    this.gait = null;            // 歩いているとき：gait.js の Walker.pose() の答え
    this.rate = 9;               // 腕が目標へ寄る速さ（1/秒）
    this.want = { L: POSES.rest('L'), R: POSES.rest('R') };
    this.arm = {};
    this.rest = {};
    for (const s of 'LR') this.hand(s, [0, -1, 0], [0, 0, -1]);
    if (figure.haregi) { this.kimono = new Kimono(figure, this.body, { detail, lite }); this.soft.dress(this.kimono.sections()); }
    this.pose(1 / 60);
    this.settle();
  }

  /** 両手の形。name は poses.js の名前、o はその細かい指定 */
  take(name, o) { for (const s of 'LR') this.want[s] = POSES[name](s, o); }

  /** 位置と姿を変えた直後に呼ぶ：腕・髪・袖を、その姿に落ち着かせる */
  settle() {
    this.arm = {};
    this.pose(0);
    this.soft.t = 0;
    this.soft.start(this.D);
    for (let k = 0; k < 60; k++) { this.pose(0); this.soft.step(this.D, 1 / 60); }
    this.soft.write(this.D);
    this.kimono?.settle();
    this.show(0);
  }

  /** 指が finger へ、手のひらが palm へ向く手の向き */
  hand(s, finger, palm) {
    if (!this.rest[s]) {
      const b = this.body, w0 = b.h('hand.' + s), u0 = unit(sub(b.h('middle1.' + s), w0)), k = sub(b.h('index1.' + s), b.h('pinky1.' + s));
      let n0 = unit(cross(u0, k));
      if (n0[0] * (s === 'L' ? 1 : -1) > 0) n0 = scale(n0, -1);
      this.rest[s] = [u0, n0];
    }
    return mul(frame(finger, palm), T(frame(...this.rest[s])));
  }

  /** 合わせた手の指：まっすぐ伸ばして、そろえる（k ＝ 効かせる割合） */
  palms(s, k) {
    const b = this.body, [u, n] = this.rest[s], w = scale(cross(u, n), s === 'L' ? 1 : -1), H = b.turnOf('hand.' + s);
    for (const nm in PALMS) for (let q = 0; q < 3; q++) {
      const j = b.i[`${nm}${q + 1}.${s}`], [a, c] = PALMS[nm][q].map((x) => x * D2R), d0 = unit(sub(b.tail[j], b.head[j]));
      const d = unit(add(add(scale(u, Math.cos(a) * Math.cos(c)), scale(w, Math.cos(a) * Math.sin(c))), scale(n, Math.sin(a))));
      const Q = nm === 'thumb' ? between(d0, d) : mul(frame(d, scale(n, -1)), T(frame(d0, b.back[j])));
      b.child(j, k >= 1 ? mul(H, Q) : slerp(b.R[j], mul(H, Q), k));
    }
  }

  /** 世界の点（three の座標）→ 胸から見た場所。物に手をのばすとき、world: true の目標で使う */
  local(p) { const b = this.body, j = b.i.chest, g = this.f.group.position; return add(mulV(T(b.R[j]), sub([p[0] - g.x, -(p[2] - g.z), p[1] - g.y], b.p[j])), b.head[j]); }

  /** にぎった手の中心と、そこを通る棒の向き（親指の側が正。slant：手のひらを斜めに横切る角度）。three の座標 */
  grip(s, out = 0.030, along = 0.078, slant = 0) {
    const [u, n] = this.rest[s], k0 = scale(cross(u, n), s === 'L' ? -1 : 1), k = slant ? add(scale(k0, Math.cos(slant * D2R)), scale(u, Math.sin(slant * D2R))) : k0, c = add(add(this.body.h('hand.' + s), scale(u, along)), scale(n, out)), g = this.f.group.position;
    const p = this.body.apply('hand.' + s, c), q = this.body.apply('hand.' + s, add(c, k));
    return { p: [p[0] + g.x, p[2] + g.y, -p[1] + g.z], x: [q[0] - p[0], q[2] - p[2], -(q[1] - p[1])] };
  }

  /** にぎっている棒の、いまの場所と向き。of：poses.js の ROD・CORD */
  held(s, of) { return this.grip(s, of.out, of.along, of.slant); }

  /** 指の骨の先（three の座標）。k：何番めの骨か（3 ＝ 指先） */
  tip(s, name, k = 3) { const b = this.body, n = `${name}${k}.${s}`, q = b.apply(n, b.tail[b.i[n]]), g = this.f.group.position; return [q[0] + g.x, q[2] + g.y, -q[1] + g.z]; }
  /** 親指の先と、人さし指のよこの、まん中。紙や板の端は、ここではさむ */
  pinch(s) { const a = this.tip(s, 'thumb'), b = this.tip(s, 'index', 2); return a.map((v, i) => (v + b[i]) / 2); }

  /** 腕の今の形を、目標へ dt ぶん寄せる */
  reachFor(s, dt) {
    let w = this.want[s];
    if (w.world) {                                                             // three の座標で書いた目標（at・finger・palm・pole）
      const M = T(this.body.R[this.body.i.chest]), d = (v) => mulV(M, [v[0], -v[2], v[1]]);
      w = { ...w, at: this.local(w.at), finger: d(w.finger), palm: d(w.palm), pole: d(w.pole) };
    }
    const H = this.hand(s, w.finger, w.palm), F = w.fingers || SOFT, pole = unit(w.pole), rate = w.rate || this.rate;
    let a = this.arm[s];
    if (!a || dt <= 0) { if (!a) a = this.arm[s] = { at: w.at, v: [0, 0, 0], H, pole, F, flat: w.flat || 0 }; return a; }
    // 場所は、行き過ぎないばね。向きと指は、同じ速さで寄せる
    const k = rate * 1.7, n = Math.max(1, Math.ceil(dt * k / 0.35)), h = dt / n;
    let to = w.at;
    if (w.pair) {                                                              // 残りの回る角度が大きいほど、外へ
      const c = (a.H[0] * H[0] + a.H[1] * H[1] + a.H[2] * H[2] + a.H[3] * H[3] + a.H[4] * H[4] + a.H[5] * H[5] + a.H[6] * H[6] + a.H[7] * H[7] + a.H[8] * H[8] - 1) / 2, turn = Math.acos(Math.max(-1, Math.min(1, c)));
      to = [w.at[0] + (s === 'L' ? 1 : -1) * 0.17 * ss(0.10, 0.9, turn), w.at[1], w.at[2]];
    }
    for (let q = 0; q < n; q++) { const f = add(scale(sub(to, a.at), k * k), scale(a.v, -2 * k)); a.v = add(a.v, scale(f, h)); a.at = add(a.at, scale(a.v, h)); }
    const e = 1 - Math.exp(-rate * dt);
    a.H = slerp(a.H, H, e); a.pole = unit(lerp3(a.pole, pole, e)); a.F = mixF(a.F, F, e); a.flat += ((w.flat || 0) - a.flat) * e;
    return a;
  }

  pose(dt) {
    const b = this.body, br = Math.sin(2 * Math.PI * 0.24 * this.time), bow = this.bow, sn = Math.sin(bow * D2R), G = this.gait, z = (v) => (G ? v : 0);
    // おじぎ：腰から折る。頭の重さで、腰を少し後ろへ引く
    const c = {
      at: this.at, turn: this.turn,
      hips: [0, 0.10 * sn - this.lean, this.floor - 0.012 * sn, bow * 0.62, 0, 0],
      spine: [bow * 0.22, 0, 0], chest: [bow * 0.16 - 0.5 * br, 0, 0],
      look: [bow * 0.92 + this.look[0], this.look[1], 0],
      shoulderL: [0, 0, 1 + 0.8 * br], shoulderR: [0, 0, -(1 + 0.8 * br)],
    };
    if (G) {
      Object.assign(c, { at: G.at, turn: G.turn, footL: G.footL, footR: G.footR, hips: G.hips.map((v, i) => v + (i === 1 ? 0.10 * sn - this.lean : i === 3 ? bow * 0.62 : 0)) });
      for (const k of ['spine', 'chest']) c[k] = c[k].map((v, i) => v + (G[k]?.[i] || 0));
    } else if (this.floor) for (const s of 'LR') { const A = b.h('foot.' + s); c['foot' + s] = [[A[0], A[1], A[2] + this.floor], EYE, 0]; }
    void z;
    b.floor = G ? G.ground ?? this.floor : this.floor;
    b.solve(c, false);
    const j = b.i.chest, R = b.R[j], h = b.head[j], at = (v) => add(mulV(R, sub(v, h)), b.p[j]);
    for (const s of 'LR') {
      const a = this.reachFor(s, dt);
      c['reach' + s] = { at: at(a.at), hand: mul(R, a.H), pole: mulV(R, a.pole), share: 0.75 };
      c['fingers' + s] = a.F;
      b.arm(s, c);
      if (a.flat > 0.01) this.palms(s, a.flat);
    }
    b.matrices(this.D);
    // 本は持っていない：見えない所へつぶす
    this.D.fill(0, b.n * 12);
    this.D[b.n * 12 + 11] = -9;
    this.c = c;
  }

  step(dt) {
    if (!(dt > 0)) return;
    this.time += dt; this.lean = near(this.lean, this.leanTo, 6, dt);
    this.pose(dt);
    if (this.hide) { this.soft.start(this.D); this.soft.write(this.D); } else this.soft.step(this.D, dt, this.lite ? Math.min(6, Math.max(2, Math.round(dt * 170))) : 0);   // 一人称では、髪は見えない（影だけ）ので、揺らさずに、頭に付けて動かす
    this.show(dt);
  }

  show(dt) {
    const m = ss(0.55, 1, this.lid);
    this.f.update(this.D, [this.lid, m, ...this.eyes], this.hide, this.body.apply('neck', [0, 0.0132, 1.268]));
    if (this.kimono) { this.kimono.unseen = this.unseen; this.kimono.split = Math.min(this.arm.L.flat, this.arm.R.flat); this.kimono.update(this.D, dt, this.hide); }
  }

  /** 手の骨に付く物の置き場所：立ち姿の点 v が、いまどこにあるか（three の座標ではなく、この形の座標） */
  on(bone, v) { return this.body.apply(bone, v); }

  /** 目の場所（three の座標）。一人称のカメラを置く */
  eye() {
    const p = this.body.apply('head', [0, -0.075, 1.452]), g = this.f.group.position;
    return [p[0] + g.x, p[2] + g.y, -p[1] + g.z];
  }
}
export { near };

// いくつかの数字（姿勢）から、すべての骨の行き先を決める。もとは シオリ/src/pose.py の Body（計算は同じ。test/motion.mjs で突き合わせる）。
//
// 姿勢は、立っているときを 0 とした角度（度）と長さ（m）。立ち姿で前は -Y、本人の左は +X、上は +Z（Blender の座標のまま使う）。
//   pitch > 0 前へ曲げる、yaw > 0 本人の左へ回る、roll > 0 本人の左へ傾く
//   at: [x, y]、turn: 向き、hips: [dx, dy, dz, pitch, yaw, roll]、spine・chest・shoulderL…: [pitch, yaw, roll]、look: 頭の向き（turn に対して）
//   armL: { swing, out, twist, elbow, palm, wrist }   下げた腕を角度で
//   reachL: { at, hand, pole, share }                  手首の場所と手の向きから
//   footL: [足首の場所, 3×3, つま先の曲げ]              at と turn に対して
// 答え D は骨ごとに 3×4（行ごと）：立ち姿の点を、そのまま世界の点へ移す。布と髪の骨は soft.js が上書きする。
import { D2R, EYE, add, sub, scale, cross, len, unit, square, clamp, mul, mulV, T, rot, rotX, rotY, rotZ, euler, frame, twistAbout } from './m3.js';

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
const chunk = (a) => { const o = []; for (let i = 0; i < a.length; i += 3) o.push([a[i], a[i + 1], a[i + 2]]); return o; };

export class Body {
  constructor(rig) {
    this.names = rig.names;
    this.n = rig.names.length;
    this.i = Object.fromEntries(rig.names.map((k, j) => [k, j]));
    this.parent = rig.parent;
    this.head = chunk(rig.head);
    this.tail = chunk(rig.tail);
    this.back = chunk(rig.back);
    this.soft = rig.names.map((k, j) => (/^(skirt|hair|bang)/.test(k) ? j : -1)).filter((j) => j >= 0);
    this.R = new Array(this.n).fill(EYE);
    this.p = new Array(this.n).fill([0, 0, 0]);
    this.D = new Float32Array((this.n + 1) * 12); // 最後の 1 つは本
    // 指：軸は、いつも同じ
    this.finger = {};
    for (const s of 'LR') for (const nm of FINGERS) for (let k = 0; k < 3; k++) {
      const b = this.i[`${nm}${k + 1}.${s}`], d = unit(sub(this.tail[b], this.head[b])), up = this.back[b];
      this.finger[`${nm}${k}${s}`] = { b, up, ax: cross(d, scale(up, -1)) };
    }
  }

  h(k) { return this.head[this.i[k]]; }
  /** 骨の付け根が、いまどこにあるか */
  place(k) { return this.p[this.i[k]]; }
  turnOf(k) { return this.R[this.i[k]]; }

  child(j, Rj) {
    const q = this.parent[j];
    this.R[j] = Rj;
    this.p[j] = add(this.p[q], mulV(this.R[q], sub(this.head[j], this.head[q])));
  }

  /** 姿勢 c → this.R・this.p（骨の向きと付け根）。arms = false なら、腕と指を後まわしにする */
  solve(c, arms = true) {
    const { i, R, p } = this, [x, y] = c.at || [0, 0], t = rotZ(c.turn || 0);
    const root = this.h('root'), hips = this.h('hips'), q = c.hips || [0, 0, 0, 0, 0, 0];
    this.at = [x, y, 0];
    this.t = t;
    const r0 = mulV(t, [0, root[1], 0]);
    R[i.root] = t;
    p[i.root] = [x + root[0] + r0[0], y + r0[1], root[2] + r0[2]];
    R[i.hips] = mul(t, euler(q[3], q[4], q[5]));
    p[i.hips] = add([x, y, 0], mulV(t, [hips[0] + q[0], hips[1] + q[1], hips[2] + q[2]]));
    const E = (k) => euler(...(c[k] || [0, 0, 0])), local = (k, L) => this.child(i[k], mul(R[this.parent[i[k]]], L));
    local('spine', E('spine'));
    local('chest', E('chest'));
    if (c.look) { // 首が一部を受け持ち、頭が残りを回す
      const goal = mul(t, euler(...c.look)), rel = mul(T(R[i.chest]), goal);
      const ang = Math.acos(clamp((rel[0] + rel[4] + rel[8] - 1) / 2, -1, 1)) / D2R;
      local('neck', ang > 1e-3 ? rot([rel[7] - rel[5], rel[2] - rel[6], rel[3] - rel[1]], ang * (c.neckShare ?? 0.45)) : EYE);
      this.child(i.head, goal);
    } else {
      local('neck', E('neck'));
      local('head', E('head'));
    }
    local('bag', E('bag'));
    this.leg('L', c.footL, c.kneeL || 0);
    this.leg('R', c.footR, c.kneeR || 0);
    if (arms) this.arms(c);
    return this;
  }

  arms(c) {
    for (const s of 'LR') this.arm(s, c);
  }

  arm(s, c) {
    const { i, R } = this, sg = s === 'L' ? 1 : -1;
    this.child(i['shoulder.' + s], mul(R[this.parent[i['shoulder.' + s]]], euler(...(c['shoulder' + s] || [0, 0, 0]))));
    const reach = c['reach' + s];
    if (reach) this.reach(s, reach);
    else this.hang(s, sg, c['arm' + s] || {});
    this.fingers(s, c['fingers' + s] || {});
  }

  /** swing > 0 前へ、out > 0 体から離す、twist > 0 ひじを外へ、elbow > 0 曲げる、palm > 0 手のひらを前へ */
  hang(s, sg, a) {
    const { i, head, R } = this, up = i['upper.' + s], fo = i['fore.' + s], ha = i['hand.' + s], tw = i['twist.' + s];
    const u0 = unit(sub(head[fo], head[up])), f0 = unit(sub(head[ha], head[fo]));
    const Ru = mul(mul(mul(R[this.parent[up]], rotX(-(a.swing || 0))), rotY(-sg * (a.out || 0))), rot(u0, sg * (a.twist || 0)));
    this.child(up, Ru);
    const side = sub([-1, 0, 0], scale(u0, -u0[0]));
    const Rf = mul(Ru, rot(side, a.elbow || 0));
    this.child(fo, Rf);
    const Rt = mul(Rf, rot(f0, -sg * (a.palm || 0)));
    this.child(tw, Rt);
    this.child(ha, mul(Rt, euler(...(a.wrist || [0, 0, 0]))));
  }

  reach(s, a) {
    const { i, head, p } = this, up = i['upper.' + s], fo = i['fore.' + s], ha = i['hand.' + s], tw = i['twist.' + s];
    // 上腕の付け根は、肩が決める
    this.child(up, this.R[this.parent[up]]);
    const S = p[up], E0 = head[fo], W0 = head[ha], S0 = head[up], L1 = len(sub(E0, S0)), L2 = len(sub(W0, E0));
    const g = sub(a.at, S);
    let r = len(g);
    const d = scale(g, 1 / Math.max(r, 1e-9));
    r = Math.min(r, (L1 + L2) * 0.999);
    const k = (L1 * L1 + r * r - L2 * L2) / (2 * r), q = unit(square(a.pole, d));
    const E = add(add(S, scale(d, k)), scale(q, Math.sqrt(Math.max(L1 * L1 - k * k, 0)))), W = add(S, scale(d, r));
    const u = unit(sub(E, S)), f = unit(sub(W, E));
    let n = cross(u, f);
    n = len(n) > 1e-3 ? unit(n) : unit(cross(u, scale(q, -1)));
    const u0 = unit(sub(E0, S0)), f0 = unit(sub(W0, E0)), side = [-1, 0, 0];
    const Ru = mul(frame(u, n), T(frame(u0, side))), Rf = mul(frame(f, n), T(frame(f0, side)));
    this.child(up, Ru);
    this.child(fo, Rf);
    this.child(tw, mul(Rf, rot(f0, twistAbout(mul(T(Rf), a.hand), f0) * (a.share ?? 1))));
    this.child(ha, a.hand);
  }

  fingers(s, c) {
    for (const nm of FINGERS) {
      const q = c[nm];
      for (let k = 0; k < 3; k++) {
        const { b, ax, up } = this.finger[`${nm}${k}${s}`];
        let L = EYE;
        if (q) {
          L = rot(ax, q[k]);
          if (k === 0 && q[3]) L = mul(rot(up, q[3] * (s === 'L' ? 1 : -1)), L);
        }
        this.child(b, mul(this.R[this.parent[b]], L));
      }
    }
  }

  leg(s, foot, splay) {
    const { i, head, R, p } = this, th = i['thigh.' + s], sh = i['shin.' + s], fo = i['foot.' + s], to = i['toe.' + s];
    const H0 = head[th], K0 = head[sh], A0 = head[fo], q = this.parent[th];
    const H = add(p[q], mulV(R[q], sub(H0, head[q])));
    let [A, Rf, toe] = foot || [A0, EYE, 0];
    A = add(this.at, mulV(this.t, A));
    Rf = mul(this.t, Rf);
    const L1 = len(sub(K0, H0)), L2 = len(sub(A0, K0)), g = sub(A, H);
    let r = len(g);
    const d = scale(g, 1 / Math.max(r, 1e-9));
    r = Math.min(r, (L1 + L2) * 0.9999);
    const k = (L1 * L1 + r * r - L2 * L2) / (2 * r);
    // ひざは、足と腰の向きの、まん中へ
    let f = [-R[q][1] - Rf[1], -R[q][4] - Rf[4], -R[q][7] - Rf[7]];
    if (splay) f = mulV(rotZ(splay * (s === 'L' ? 1 : -1)), f);
    const w = unit(square(f, d));
    const K = add(add(H, scale(d, k)), scale(w, Math.sqrt(Math.max(L1 * L1 - k * k, 0))));
    A = add(H, scale(d, r));
    const n = cross(d, scale(w, -1)), side = [1, 0, 0];
    this.child(th, mul(frame(sub(K, H), n), T(frame(sub(K0, H0), side))));
    this.child(sh, mul(frame(sub(A, K), n), T(frame(sub(A0, K0), side))));
    this.child(fo, Rf);
    this.child(to, mul(Rf, rotX(toe)));
  }

  /** 骨の向きと付け根 → D（3×4 の並び） */
  matrices(D = this.D) {
    for (const j of this.soft) this.child(j, this.R[this.parent[j]]);
    for (let j = 0; j < this.n; j++) this.write(D, j, this.R[j], sub(this.p[j], mulV(this.R[j], this.head[j])));
    return D;
  }

  write(D, j, R, o) {
    const k = j * 12;
    D[k] = R[0]; D[k + 1] = R[1]; D[k + 2] = R[2]; D[k + 3] = o[0];
    D[k + 4] = R[3]; D[k + 5] = R[4]; D[k + 6] = R[5]; D[k + 7] = o[1];
    D[k + 8] = R[6]; D[k + 9] = R[7]; D[k + 10] = R[8]; D[k + 11] = o[2];
  }

  /** 骨 k の 3×4 で、立ち姿の点を動かす */
  apply(k, v) { const j = this.i[k]; return add(mulV(this.R[j], sub(v, this.head[j])), this.p[j]); }
}

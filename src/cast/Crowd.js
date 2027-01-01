// 境内の人だかり。歩き回る・話しかけると返す・お参りのときは、うしろに並んで、いっしょに頭を下げる・写真に集まる。
import * as THREE from 'three';
import { Guest } from './Cast.js';
import { floorAt } from '../world/precinct.js';
import { damp, dampAngle, clamp } from '../core/math.js';

const D = Math.PI / 180;
// who：だれ（名簿 roster.js にいない子の所には、のこりの子が立つ）、size：大きさ、at：ふだんの場所 [x, z]、deg：向き、act：ふだんの動き、way：歩き回る道（くり返し）、y：高さ（台の上など）、v：歩く速さ
const PEOPLE = [
  { who: 'clawd', size: 1.15, at: [-2.15, -14.2], deg: 168, act: 'pray' },
  { who: 'blob', size: 1.1, at: [2.55, -14.1], deg: 192, act: 'pray' },
  { who: 'jolly', size: 1.0, at: [7.54, -3.75], deg: -92, act: 'idle', y: 0.46, seat: true },
  { who: 'goma', size: 0.95, at: [7.54, -2.40], deg: -84, act: 'groove', y: 0.46, seat: true },
  { who: 'nui', size: 1.1, at: [6.25, -3.15], deg: 70, act: 'hop' },
  { who: 'cat', size: 1.05, at: [6.95, 3.55], deg: 55, act: 'idle' },
  { who: 'spark', size: 1.05, way: [[1.5, 9.6], [1.55, 4.4], [1.3, -3.5], [1.6, -9.0], [0.3, -10.4], [-0.9, -8.8], [-1.35, -2.0], [-1.5, 5.0], [-1.4, 11.6], [0.2, 12.6]], from: 0.05 },
  { who: 'heart', size: 1.1, way: [[1.5, 9.6], [1.55, 4.4], [1.3, -3.5], [1.6, -9.0], [0.3, -10.4], [-0.9, -8.8], [-1.35, -2.0], [-1.5, 5.0], [-1.4, 11.6], [0.2, 12.6]], from: 0.10 },
  { who: 'codex', size: 1.15, way: [[-1.6, 11.8], [-1.7, 3.6], [-1.4, -5.0], [-1.1, -11.0], [0.4, -11.2], [1.75, -6.0], [1.9, 2.0], [1.6, 10.6], [0.0, 13.4]], from: 0.34 },
  { who: 'jolly', size: 0.9, way: [[-1.6, 11.8], [-1.7, 3.6], [-1.4, -5.0], [-1.1, -11.0], [0.4, -11.2], [1.75, -6.0], [1.9, 2.0], [1.6, 10.6], [0.0, 13.4]], from: 0.72 },
  { who: 'clawd', size: 1.0, way: [[3.2, 1.2], [5.0, 0.4], [5.5, -1.6], [4.6, -5.4], [2.8, -5.6], [2.4, -2.0]], from: 0.3 },
  { who: 'goma', size: 0.85, way: [[-2.9, -2.2], [-4.6, -0.8], [-5.2, 2.0], [-4.2, 4.6], [-2.7, 4.2], [-2.5, 0.6]], from: 0.1 },
  { who: 'shika', size: 1.0, way: [[-5.9, 5.0], [-5.7, 1.8], [-5.0, -3.6], [-3.6, -6.0], [-3.1, -1.6], [-4.0, 3.0]], from: 0.55 },
  { who: 'blob', size: 0.9, at: [-6.5, 4.85], deg: -118, act: 'hop' },
  { who: 'cat', size: 0.9, at: [-6.45, 7.35], deg: -62, act: 'idle' },
  { who: 'heart', size: 0.9, at: [-6.5, -3.35], deg: -108, act: 'cheer' },
  { who: 'nui', size: 1.0, at: [-6.35, 0.55], deg: -62, act: 'wave' },
  { who: 'spark', size: 0.85, at: [3.35, 6.5], deg: 205, act: 'hop' },
  { who: 'codex', size: 0.9, at: [-3.0, -9.2], deg: 20, act: 'idle' },
  { who: 'blob', size: 1.0, at: [3.1, -9.3], deg: -22, act: 'wave' },
  { who: 'clawd', size: 0.9, at: [3.9, 3.1], deg: 250, act: 'cheer' },
  { who: 'heart', size: 0.8, at: [5.4, 5.9], deg: 210, act: 'hop' },
  { who: 'spark', size: 0.8, at: [5.95, 6.35], deg: 250, act: 'cheer' },
  { who: 'clawd', size: 0.85, at: [-3.2, 7.1], deg: 150, act: 'wave' },
];
// 自分で足した子（roster.js の OWN）が立つ、空いた所 [x, z, 向き]。参道のわきで、だれの通り道でもない所
const FREE = [[2.68, 4.3, -50], [-2.62, 6.0, 52], [2.62, -7.3, -58], [-2.62, -6.9, 60], [5.35, 3.2, -150], [-4.6, 7.3, 70]];
/** 名簿にいる子で、立つ場所をうめる。外した子の所には、のこりの子が立つ（腰かけには、座れる子だけ） */
function gather(cast) {
  const all = Object.keys(cast), small = all.filter((k) => !cast[k].own), sit = small.filter((k) => cast[k].sit); let n = 0;
  const L = PEOPLE.flatMap((o) => { if (cast[o.who]) return [o]; const from = o.seat ? sit : small; return from.length ? [{ ...o, who: from[n++ % from.length] }] : []; });
  all.filter((k) => cast[k].own).forEach((who, i) => { const [x, z, deg] = FREE[i % FREE.length], far = Math.floor(i / FREE.length) * 0.85 * Math.sign(x), { at, deg: turn } = cast[who].own; L.push({ who, size: 1, act: 'idle', at: at || [x + far, z], deg: turn ?? deg, own: true }); });
  return L;
}
/** 並ぶ所を配る。自分で足した子は、よく見える所を先に取る（背の高い子は、ほかの子を隠さない所）。のこりは、順に。first：小さい子の、よく見える所 [x, z]、side：背の高い子の */
function share(list, S, first, side) {
  const near = (L) => L.map(([x, z]) => S.reduce((b, q, i) => (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(S[b][0] - x, S[b][1] - z) ? i : b), 0)), F = near(first), T = near(side), used = new Set(), out = new Map();
  for (const p of list) { if (!p.o.own) continue; const k = [...(p.tall > 0.95 ? T : F), ...S.keys()].find((i) => !used.has(i)); if (k !== undefined) { used.add(k); out.set(p, S[k]); } }
  let i = 0; for (const p of list) { if (out.has(p)) continue; while (used.has(i)) i++; out.set(p, S[i++ % S.length]); } return out;
}
// お参りのとき、うしろに並ぶ所（神さまの側から見て、しおりの肩ごしに見えるように）
const ROWS = [[-1.55, -12.55], [1.35, -12.35], [-0.72, -11.75], [0.62, -11.55], [-2.25, -11.45], [2.15, -11.3], [-1.45, -10.75], [1.35, -10.6], [0.0, -10.55], [-2.9, -10.2], [2.85, -10.1], [-0.72, -9.75], [0.75, -9.6], [-1.95, -9.35], [1.95, -9.2], [-0.05, -8.8], [-1.1, -8.3], [1.15, -8.2], [-2.5, -8.1], [2.5, -8.0], [0.1, -7.5], [-1.5, -7.1], [1.6, -7.0], [-0.5, -6.4],
  [-2.8, -7.2], [2.8, -7.1], [-1.9, -6.1], [2.1, -6.0], [0.7, -5.6], [-0.9, -5.3], [2.0, -5.0], [-2.2, -4.9]];   // ここからは、24 人より多いとき
// 記念写真の並び（カメラは手前から）：[x, z, 高さ]
export const GROUP = [[-0.92, -11.25], [0.95, -11.20], [-1.56, -11.35], [1.59, -11.30], [-2.04, -11.30], [2.08, -11.25], [-0.60, -10.74], [0.63, -10.70], [-1.22, -10.66], [1.26, -10.62], [-1.77, -10.66], [1.80, -10.62], [-2.26, -10.74], [2.29, -10.70], [-1.26, -12.00], [1.30, -11.95], [-1.85, -12.05], [1.89, -12.00], [-0.60, -12.15], [0.64, -12.15], [-2.54, -11.50], [2.58, -11.45], [-0.02, -12.75], [-2.65, -10.75]];

const MORE = [[-1.05, -12.75], [1.05, -12.70], [-1.70, -12.70], [1.70, -12.65], [-2.42, -12.25], [2.45, -12.20], [-0.52, -13.20], [0.54, -13.20]];   // 24 人より多いとき
const WIDE = [...GROUP].sort((a, b) => b[1] - a[1]), WIDER = [...GROUP, ...MORE].sort((a, b) => b[1] - a[1]);                       // 手前から順に。小さい子が手前、大きい子がうしろ
// 縦長の画面の並び。手前から奥へ 7 列、小さい子が手前。はしの子まで、写真のわくに入る幅に
const TALL = [[-0.55, -10.34], [0.56, -10.32], [-0.99, -10.42], [1.00, -10.38], [-0.77, -10.96], [0.79, -10.92], [-0.56, -11.5], [0.58, -11.47], [-1.08, -11.52], [1.10, -11.48], [-0.82, -12.02], [0.84, -11.99], [-1.27, -12.06], [1.29, -12.02], [-0.46, -12.5], [0.48, -12.47], [-1.03, -12.56], [1.05, -12.52], [0.02, -13.0], [-0.72, -13.08], [0.74, -13.04], [-1.36, -13.1], [1.38, -13.06], [0.34, -13.6],
  [-0.34, -13.62], [-1.05, -13.64], [1.04, -13.60], [-1.50, -13.62], [1.50, -13.58], [-0.02, -14.0], [-0.72, -14.0], [0.72, -14.0]];

class Person {
  constructor(model, o, i) {
    this.o = o; this.g = new Guest(model, { act: o.act || 'walk', size: o.size, phase: i * 1.37 }); this.tall = model.tall * o.size;
    this.who = o.who; this.i = i; this.say = 0; this.face = 0; this.hail = 0; this.rest = 0; this.spot = null; this.speed = 0; this.hopT = 9;
    if (o.way) { this.leg = Math.floor(o.from * o.way.length) % o.way.length; const k = (o.from * o.way.length) % 1, a = o.way[this.leg], b = o.way[(this.leg + 1) % o.way.length]; this.x = a[0] + (b[0] - a[0]) * k; this.z = a[1] + (b[1] - a[1]) * k; this.yaw = Math.atan2(b[0] - a[0], b[1] - a[1]); this.leg = (this.leg + 1) % o.way.length; }
    else { [this.x, this.z] = o.at; this.yaw = o.deg * D; }
    this.y = o.y ?? floorAt(this.x, this.z);
    this.place();
  }
  place() { this.g.root.position.set(this.x, this.y, this.z); this.g.root.rotation.y = this.yaw; }
  get head() { return [this.g.root.position.x, this.y + this.tall * 1.12 + 0.05, this.g.root.position.z]; }
}

export class Crowd {
  constructor(scene, cast) {
    this.list = gather(cast).map((o, i) => { const p = new Person(cast[o.who], o, i); scene.add(p.g.root); return p; });
    this.mode = 'free';          // free：ふだん、line：うしろに並ぶ、photo：写真の並び
    this.bowing = 0; this.time = 0;
    this.onMeet = null;          // (person) 近くで目が合ったとき
    this.hush = false;           // 話しかけてこない
    this.front = Infinity;       // ここより手前（+Z）へは、歩いてこない（タイトルで、しおりの前を横切らないように）
  }
  /** うしろに並びはじめる */
  line() { this.mode = 'line'; const at = share(this.list, ROWS, [ROWS[0], ROWS[1], ROWS[2], ROWS[3]], [ROWS[4], ROWS[5], ROWS[9], ROWS[10]]); for (const p of this.list) { p.spot = at.get(p); p.hail = 0; } }
  /** 歩いてくる範囲を決める。もう出てきていた人は、もどす */
  keep(front = Infinity) { this.front = front; for (const p of this.list) if (p.o.way && p.z > front) p.z = front; }
  /** 並び終えたことにする（目を閉じているあいだに） */
  snap() { if (this.mode === 'line') for (const p of this.list) { [p.x, p.z] = p.spot; p.y = floorAt(p.x, p.z); p.yaw = Math.PI + Math.atan2(0 - p.x, 4) * 0.2; p.speed = 0; } }
  release() { this.mode = 'free'; this.bowing = 0; for (const p of this.list) { p.spot = null; if (p.o.seat) { [p.x, p.z] = p.o.at; p.y = p.o.y; p.yaw = p.o.deg * D; } } }
  /** 写真の並び。その場へ移す（画面が白いあいだに呼ぶ） */
  photo(acts = ['cheer', 'wave', 'hop', 'wave', 'cheer', 'idle'], tall = false) { this.mode = 'photo'; const L = [...this.list].sort((a, b) => a.tall + ((a.i * 7) % 11) * 0.02 - b.tall - ((b.i * 7) % 11) * 0.02), at = tall ? share(L, TALL, TALL.slice(0, 4), [[-0.82, -12.02], [0.84, -11.99], [-1.27, -12.06], [1.29, -12.02]]) : share(L, L.length > WIDE.length ? WIDER : WIDE, [[-0.60, -10.74], [0.63, -10.70], [-1.22, -10.66], [1.26, -10.62]], [[-0.92, -11.25], [0.95, -11.20], [-1.56, -11.35], [1.59, -11.30]]); L.forEach((p, i) => { const [x, z] = at.get(p); p.x = x; p.z = z; p.y = floorAt(x, z); p.yaw = Math.atan2(0 - x, 7) * 0.8; p.pose = acts[i % acts.length]; p.speed = 0; }); }
  /** さわられた：はねて、こちらを向く */
  poke(p) { p.hopT = 0; p.face = 2.6; p.hail = 2.4; p.say = 6; }

  update(dt, me) {
    this.time += dt;
    for (const p of this.list) {
      const o = p.o, g = p.g;
      let act = o.act || 'walk', yaw = o.way ? p.yaw : o.deg * D, v = 0;
      p.say = Math.max(0, p.say - dt); p.hail = Math.max(0, p.hail - dt); p.face = Math.max(0, p.face - dt); p.hopT += dt;
      const dx = me.x - p.x, dz = me.z - p.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, dz);
      if (this.mode === 'line') {
        const [x, z] = p.spot, ex = x - p.x, ez = z - p.z, e = Math.hypot(ex, ez);
        if (e > 0.12) { v = Math.min(1.5, e * 2 + 0.2); yaw = Math.atan2(ex, ez); act = 'walk'; p.x += (ex / e) * v * dt; p.z += (ez / e) * v * dt; }
        else { yaw = Math.PI; act = 'idle'; }
      } else if (this.mode === 'photo') { act = p.pose; yaw = p.yaw; }
      else {
        const home = o.way ? null : o.at;
        if (home && !o.seat && Math.hypot(home[0] - p.x, home[1] - p.z) > 0.1) { const ex = home[0] - p.x, ez = home[1] - p.z, e = Math.hypot(ex, ez); v = Math.min(1.0, e * 2 + 0.15); yaw = Math.atan2(ex, ez); act = 'walk'; p.x += (ex / e) * v * dt; p.z += (ez / e) * v * dt; }
        else if (o.way && !p.hail) {
          const [x, wz] = o.way[p.leg], z = Math.min(wz, this.front), ex = x - p.x, ez = z - p.z, e = Math.hypot(ex, ez), want = Math.atan2(ex, ez);
          const near = d < 0.95 && Math.cos(to - want) > 0.1;                 // 前に立っている人には、ぶつからない
          if (e < 0.35) { p.leg = (p.leg + 1) % o.way.length; if ((p.i * 7 + p.leg * 3) % 5 === 0) p.rest = 1.6; }
          p.rest = Math.max(0, p.rest - dt);
          if (near || p.rest) { act = 'idle'; yaw = near ? to : p.yaw; } else { v = o.v || 0.62; yaw = want; p.x += Math.sin(p.yaw) * v * dt * clamp(Math.cos(want - p.yaw), 0, 1); p.z += Math.cos(p.yaw) * v * dt * clamp(Math.cos(want - p.yaw), 0, 1); }
        }
        if (d < 2.7 && !this.hush && !p.say && me.sees(p)) { p.say = 16 + (p.i % 7) * 2; p.hail = 2.8; p.face = 3.4; this.onMeet?.(p); }
        if (p.face) yaw = to;
        if (p.hail && !v) act = 'wave';
      }
      p.yaw = dampAngle(p.yaw, yaw, v ? 7 : 5, dt);
      if (!o.seat || this.mode !== 'free') p.y = damp(p.y, this.mode === 'free' && o.y !== undefined ? o.y : floorAt(p.x, p.z), 14, dt);
      g.act = act === 'groove' ? 'idle' : act;
      if (o.seat) { const to = this.mode === 'free' ? 1 : 0; g.sit = Math.abs(g.sit - to) < 0.004 ? to : damp(g.sit, to, 9, dt); }
      g.calm = damp(g.calm, this.bowing, 2.6, dt);
      p.place();
      g.update(this.time);
      if (p.hopT < 0.5) { const a = Math.sin((p.hopT / 0.5) * Math.PI); g.body.position.y += 0.20 * a; g.body.scale.y *= 1 + 0.08 * a; }
    }
  }
}

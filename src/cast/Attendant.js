// 授与所の人。いまは、神さまのお使いの鹿が座っている。
//
// 【シラハの席】シラハの 3D ができたら、ここを差し替える。決まりは次のとおり：
//   SEAT.at … 立つ所（台のうしろ、床の上。[x, 床の高さ, z]）、SEAT.turn … 向き（度。90 ＝ 参拝者の側）
//   このクラスと同じ口を持てばよい：head（ふきだしの場所）、who、act（idle・wave・cheer・hop）、fetch（引き出しのほうを向く）、hand（紙を出す所）、update(t, dt)
//   ほかのファイル（rites/omikuji.js・Game.js）は、この口だけを使う。
import * as THREE from 'three';
import { Guest } from './Cast.js';
import { dampAngle, damp } from '../core/math.js';

const D = Math.PI / 180;
export const SEAT = { at: [-8.42, 0.26, -1.44], turn: 90 };
export class Attendant {
  constructor(scene, cast) {
    const who = (this.who = cast.shika ? 'shika' : Object.keys(cast)[0] || null), m = cast[who], big = m?.tall > 1;       // しかの子が名簿にいなければ、ほかの子が座る。だれもいなければ、姿は見えない
    this.size = big ? 1 : 1.12; this.lift = big ? 0 : 0.50;                     // lift：小さい子は、台に乗っている
    this.g = m ? new Guest(m, { act: 'idle', size: this.size, phase: 2.2 }) : { root: new THREE.Group(), body: new THREE.Group(), update() {} }; this.tall = m ? m.tall * this.size : 0.8;
    this.yaw = SEAT.turn * D; this.fetch = false; this.act = 'idle'; this.hopT = 9; this.slide = 0;
    this.g.root.position.set(SEAT.at[0], SEAT.at[1] + this.lift, SEAT.at[2]); scene.add(this.g.root);
  }
  get head() { const p = this.g.root.position; return [p.x, p.y + this.tall * 1.10, p.z]; }
  /** 紙を差し出す所 */
  get hand() { return [SEAT.at[0] + 0.62, 1.12, SEAT.at[2]]; }
  get x() { return SEAT.at[0]; } get z() { return SEAT.at[2]; }
  hop() { this.hopT = 0; }
  update(t, dt) {
    this.yaw = dampAngle(this.yaw, (SEAT.turn + (this.fetch ? 172 : 0)) * D, 8, dt); this.slide = damp(this.slide, this.fetch ? 1 : 0, 6, dt);
    const g = this.g; g.act = this.act; g.root.rotation.y = this.yaw; g.root.position.x = SEAT.at[0] - 0.30 * this.slide; g.update(t);
    if (this.hopT < 0.5) { const a = Math.sin((this.hopT / 0.5) * Math.PI); g.body.position.y += 0.14 * a; g.body.scale.y *= 1 + 0.07 * a; } this.hopT += dt;
  }
}

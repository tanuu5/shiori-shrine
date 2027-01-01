// 手水：右手で柄杓 → 左手 → 持ちかえて右手 → また右手に持って、左の手のひらに受けて口をすすぐ → 左手 → 柄を洗う → もどす
import * as THREE from 'three';
import { PLACES } from '../../world/precinct.js';
import { fist, CUP, SOFT, FLAT } from '../../shiori/poses.js';
import { Ladle, Stream, Palm } from '../props.js';

// 姿勢は、胸の骨から見た m（前が -Y、本人の左が +X、上が +Z）
const side = (s) => (s === 'L' ? 1 : -1);
const FAR = 0.185;  // 水をくむときは、柄の端のほうを持つ（m）
/** 柄杓を持つ手（手の形と、柄の通り道は poses.js の ROD）。P：にぎりの中心、axis：柄の向き（合のほうが正）、turn：手を柄のまわりに回す角度（0 ＝ 手の甲が上、90 ＝ 手のひらが内側。指の向きを書いてもよい）、pole：ひじの出る向き。
 *  左手の値で書き、右手は左右を返す。数字は、手首の曲げとひねりがいちばん小さくなる組み合わせを、総当たりで選んだもの */
const grab = (s, P, axis, turn, pole, rate) => { const g = side(s), m = (v) => [v[0] * g, v[1], v[2]]; return fist(s, m(P), typeof turn === 'number' ? turn : m(turn), m(axis), { world: false, pole: m(pole), rate }); };
/** 手のひらの上のまん中を P に置く（水を受ける手） */
const open = (s, P, finger, palm, pole, rate) => { const g = side(s), m = (v) => [v[0] * g, v[1], v[2]], f = m(finger), n = m(palm), q = m(P); return { at: q.map((v, i) => v - f[i] * 0.075 - n[i] * 0.012), finger: f, palm: n, pole: m(pole), fingers: CUP, rate }; };
const POSE = {
  // 柄杓を横に持つ（合は、反対の手の上）
  pour: (s) => grab(s, [0.265, -0.325, 1.11], [-0.965, -0.255, 0.05], 6, [0.85, 0.50, -0.10], 7),
  // 水を受ける手（手のひらを上に）
  under: (s, { deep = 0 } = {}) => open(s, [0.155, -0.450 - 0.01 * deep, 0.94], [-0.30, -0.954, 0], [0, 0, 1], [0.45, 0.20, -0.87], 7),
  // 柄杓を前に向けて、両手のまん中へ（持ちかえる所）
  mid: (s, { back = 0 } = {}) => grab(s, [0.01, -0.32 + back, 0.99], [-0.10, -0.90, 0.34], 108, [0.85, 0.50, -0.10], 7),
  // くんだ柄杓を、胸の前へ。先を少し内側へ向けると、手首が楽
  over: (s) => grab(s, [0.18, -0.36, 1.00], [-0.616, -0.788, 0.10], 60, [0.95, 0.10, 0.25], 5.5),
  // 水をくむ（右手。世界の座標）。C：合のまん中、tilt：柄を前へ下げる角度、turn：手の回し方。竹と石のふちに当たらない所を通す
  scoop: (C, tilt, turn, rate = 7) => { const a = (tilt * Math.PI) / 180, c = Math.cos(a), d = Math.sin(a), l = 0.405 + FAR; return fist('R', [C[0] - l * c, C[1] + l * d, C[2]], turn, [c, -d, 0], { pole: [-0.12, 0.10, 0.96], rate }); },
  // 置いてある柄杓を、上から取る・もどす（右手。h：置いてある所）
  take: (h, rate) => fist('R', [h.x - FAR, h.y + 0.004, h.z], 72, [1, 0, 0], { pole: [-0.60, -0.75, 0.30], rate }),
  // あいている手：わきに、そっと
  aside: (s) => { const g = side(s); return { at: [g * 0.150, -0.190, 0.945], finger: [-g * 0.80, -0.50, -0.20], palm: [-g * 0.1, 0.85, 0.3], pole: [g * 0.8, 0.3, -0.5], fingers: SOFT, rate: 6 }; },
  // 口もとへ
  mouth: () => open('L', [0.060, -0.235, 1.335], [-0.55, -0.66, 0.51], [-0.10, 0.66, 0.74], [0.55, 0.15, -0.82], 6),
  // 柄杓を立てる（先を少し前へ倒して、残った水を、柄に伝わせる）
  stand: (s) => grab(s, [0.05, -0.40, 1.06], [-0.05, -0.53, 0.85], [-0.07, -0.85, -0.53], [0.40, 0.45, -0.80], 5),
  shake: (s, { t = 0 } = {}) => { const g = side(s); return { at: [g * 0.14, -0.34, 1.02 + 0.018 * Math.sin(t * 30)], finger: [-g * 0.12, -0.80, -0.55], palm: [0, 0.45, -0.85], pole: [g * 0.8, 0.25, -0.55], fingers: FLAT, rate: 16 }; },
};

export function* temizu(g) {
  const p = g.player, girl = p.girl, W = g.world.water.userData, fwd = [1, 0, 0], at = PLACES.temizu;
  yield* g.walkTo(at);
  p.aim = { yaw: 90, pitch: 34, fov: 62, rate: 3 };
  const rack = W.rack[0], ladle = new Ladle(g.scene, girl), stream = new Stream(g.scene, { r: 0.0105 }), palm = new Palm(g.scene, girl), off = new Stream(g.scene, { r: 0.0062 }), trickle = new Stream(g.scene, { r: 0.0035 });
  const rackPose = () => { rack.updateWorldMatrix(true, false); const q = new THREE.Quaternion(), o = new THREE.Vector3(), s = new THREE.Vector3(); rack.matrixWorld.decompose(o, q, s); return { p: o, q }; };
  ladle.g.visible = false; ladle.at = rackPose(); ladle.free = 1; ladle.slide = ladle.slideTo = FAR;
  let want = 0, flow = false, run = 0, into = 'L', amount = 0;
  const bowWas = p.bowTo;
  g.props = (dt) => {
    ladle.update(dt, fwd); palm.update(dt, want);
    flow = ladle.g.visible && ladle.full > 0.01 && ladle.pour > 38 && ladle.free < 0.01;
    const o = ladle.out, q = girl.grip(into, 0.020, 0.085).p, hit = stream.set(dt, flow, ladle.lip, { x: o.x * 0.16, y: -0.1, z: o.z * 0.16 }, q[1] + 0.006);
    off.set(dt, !!hit, { x: q[0] - 0.012, y: q[1] - 0.022, z: q[2] + 0.01 }, { x: -0.10, y: -0.1, z: 0.05 * (into === 'L' ? 1 : -1) }, 0.13);
    if (flow) { ladle.full = Math.max(0, ladle.full - dt * 0.42); amount += dt; run -= dt; if (run < 0) { run = 0.07; if (hit) g.fx.drop(hit, 3, { spread: 0.42, v: [0, 0.55, 0], floor: 0.11, size: 0.0045 }); g.fx.drop([q[0] - 0.02, q[1] - 0.03, q[2]], 2, { spread: 0.10, v: [-0.05, -0.2, 0], floor: 0.11, size: 0.0055 }); } }
    // 柄をつたう水
    const up = ladle.g.visible && ladle.standing && ladle.full > 0.01; trickle.set(dt, up, ladle.lip, { x: -0.10, y: 0, z: 0 }, 0.12);
    if (up) { ladle.full = Math.max(0, ladle.full - dt * 0.5); run -= dt; if (run < 0) { run = 0.05; const X = new THREE.Vector3(1, 0, 0).applyQuaternion(ladle.q), k = 0.36 - ((g.time * 1.4) % 0.44); g.fx.drop([ladle.g.position.x + X.x * k - 0.006, ladle.g.position.y + X.y * k, ladle.g.position.z + X.z * k], 1, { spread: 0.03, v: [-0.03, -0.25, 0], floor: 0.11, size: 0.0042 }); } }
  };
  g.cleanup = () => { g.props = null; rack.visible = true; girl.leanTo = 0; for (const o of [ladle, stream, palm, off, trickle]) o.remove(); g.audio.stopLoop('pour'); girl.take('rest'); };
  const both = (r, l) => { if (r) girl.want.R = r; if (l) girl.want.L = l; };
  /** 押しているあいだ、水をかける。たっぷり need 秒 */
  const pour = function* (card, hand, need = 1.15) {
    into = hand; amount = 0; let t = 0, on = 0, sound = false; g.card(card);
    yield (dt) => {
      t += dt; g.asked = g.frame;
      if (g.press) on = Math.max(on, 0.42); if (g.held) on = Math.max(on, 0.06); on -= dt;
      ladle.pourTo = on > 0 && ladle.full > 0.01 ? 82 : 0;
      if (flow !== sound) { sound = flow; if (flow) g.audio.loop('pour', 'water_pour', { period: 0.16, jitter: 0.02, pos: ladle.cup }); else g.audio.stopLoop('pour'); }
      g.guide.ring(amount / need);
      if (amount >= need) g.turnAt = g.frame;
      return amount >= need;
    };
    g.audio.stopLoop('pour'); ladle.pourTo = 0; g.guide.ring(0);
    const q = girl.grip(hand, 0.03, 0.085).p; g.fx.star(q, 9, { r: 0.075, size: 0.013 }); g.sfx('clean', { pitch: hand === 'L' ? 1 : 1.12 });
    yield 0.35;
  };
  const scoop = function* () {
    // 腕だけでは届かないので、身を乗り出して、柄の端のほうを持つ。くんだら、もどる
    const x = 7.70, z = 1.70;
    ladle.slideTo = FAR; girl.leanTo = 0.16; p.bowTo = 26;
    both(POSE.scoop([x - 0.05, 1.01, z], 6, 86, 9), POSE.aside('L')); yield 0.26;                // まず手前へ引いて
    both(POSE.scoop([x, 0.90, z], 17, 98, 7)); yield 0.46;                                       // 竹のあいだの、水の上へ
    both(POSE.scoop([x, 0.706, z], 21, 78, 7)); girl.leanTo = 0.14; p.bowTo = 30; yield 0.44; g.sfx('water_scoop'); W.water.userData.ring.value.set(ladle.cup.z - 1.6, 7.7 - ladle.cup.x, 0, 1.6); ladle.full = 1;
    g.fx.drop([ladle.cup.x, 0.74, ladle.cup.z], 10, { spread: 0.4, v: [0, 0.8, 0], floor: 0.70, size: 0.005 });
    yield 0.16; both(POSE.scoop([x - 0.02, 0.92, z], 15, 98, 7)); p.bowTo = 24; yield 0.30;      // そのまま上げて
    both(POSE.scoop([x - 0.10, 1.00, z], 4, 98, 6)); girl.leanTo = 0.06; p.bowTo = 16; yield 0.30;   // ふちをこえてから、水平に
    girl.leanTo = 0; both(POSE.over('R')); p.bowTo = 11; yield 0.46; g.sfx('water_drip'); W.water.userData.ring.value.set(W.land[0], -W.land[2], 0, 1);
  };
  /** 持ちかえる。to：これから持つ手 */
  const swap = function* (to) {
    const from = to === 'L' ? 'R' : 'L'; ladle.slideTo = 0.10;
    girl.want[from] = POSE.mid(from); girl.want[to] = POSE.mid(to, { back: 0.045 }); yield 0.52;
    ladle.kTo = to === 'L' ? 1 : 0; g.sfx('wood', { vel: 0.5 }); yield 0.26; ladle.slideTo = 0;
  };

  // 一、柄杓を取って、水をくむ
  g.card({ key: 'rite.temizu1', no: '一', act: 'act.take' });
  p.bowTo = 11; both(null, POSE.aside('L'));
  yield () => g.go;
  const h = ladle.at.p; girl.want.R = POSE.take(h, 7); girl.leanTo = 0.30; p.bowTo = 26;
  yield 0.56; rack.visible = false; ladle.g.visible = true; g.sfx('wood'); girl.want.R = POSE.take({ x: h.x - 0.01, y: h.y + 0.15, z: h.z }, 9); girl.leanTo = 0.22;   // まっすぐ上へ持ち上げて、竹から離す
  yield (dt) => (ladle.free = Math.max(0, ladle.free - dt * 2.8)) <= 0;
  yield* scoop();
  // 二、左手
  ladle.slideTo = 0; both(POSE.pour('R'), POSE.under('L')); p.bowTo = 9; p.aim = { yaw: 90, pitch: 46, fov: 56, rate: 3 }; yield 0.55;
  yield* pour({ key: 'rite.temizu2', no: '二', act: 'act.pour', hold: true }, 'L');
  // 三、右手
  yield* swap('L');
  both(POSE.under('R'), POSE.pour('L')); yield 0.55;
  yield* pour({ key: 'rite.temizu3', no: '三', act: 'act.pour', hold: true }, 'R', 0.95);
  // 四、左の手のひらに受けて
  yield* swap('R');
  both(POSE.pour('R'), POSE.under('L', { deep: 1 })); yield 0.5;
  if (ladle.full < 0.55) ladle.full = 0.55;
  { const grow = function* () { yield* pour({ key: 'rite.temizu4', no: '四', act: 'act.receive', hold: true }, 'L', 0.55); }; const it = grow(); let r = it.next(); want = 0; while (!r.done) { const w = r.value; yield typeof w === 'function' ? (dt) => { want = Math.min(1, amount / 0.5); return w(dt); } : w; r = it.next(); } want = 1; }
  // 五、口をすすぐ
  g.card({ key: 'rite.temizu5', no: '五', act: 'act.rinse' });
  yield () => g.go;
  girl.want.R = grab('R', [0.27, -0.34, 1.05], [-1, -0.28, 0.03], 8, [0.95, 0.15, -0.25], 6);
  girl.want.L = POSE.mouth(); p.bowTo = 14; yield 0.75; want = 0; g.sfx('rinse'); yield 1.15;
  p.bowTo = 20; g.sfx('water_drip'); yield 0.3; p.bowTo = 9;
  // 六、左手を、もう一度
  both(POSE.pour('R'), POSE.under('L')); yield 0.6; if (ladle.full < 0.6) ladle.full = 0.6;
  yield* pour({ key: 'rite.temizu6', no: '六', act: 'act.pour', hold: true }, 'L', 0.7);
  // 七、柄を洗い流して、もどす
  g.card({ key: 'rite.temizu7', no: '七', act: 'act.stand' });
  ladle.slideTo = 0.10; both(POSE.over('R'), POSE.aside('L')); p.aim = { yaw: 90, pitch: 26, fov: 62, rate: 3 };
  yield () => g.go;
  if (ladle.full < 0.45) ladle.full = 0.45;
  both(POSE.stand('R')); p.aim = { yaw: 90, pitch: 22, fov: 70, rate: 4 }; yield 0.45; ladle.standing = true;   // 立てた柄杓が、先まで入るように、少し引く g.audio.loop('pour', 'water_drip', { period: 0.17, jitter: 0.06 }); yield 1.15; ladle.standing = false; ladle.full = 0; g.audio.stopLoop('pour');
  g.card(null); g.fx.star([ladle.g.position.x, ladle.g.position.y, ladle.g.position.z], 10, { r: 0.1, size: 0.014 }); g.sfx('clean', { pitch: 1.26 });
  yield 0.45;
  girl.want.R = POSE.take(h, 6); ladle.slideTo = FAR; girl.leanTo = 0.30; p.bowTo = 24; yield 0.25;
  yield (dt) => (ladle.free = Math.min(1, ladle.free + dt * 2.0)) >= 1; rack.visible = true; ladle.g.visible = false; g.sfx('wood'); girl.leanTo = 0;
  // 手の水を、かるく払う
  p.bowTo = 4; let t = 0; yield (dt) => { t += dt; both(POSE.shake('R', { t }), POSE.shake('L', { t })); if (((t * 12) | 0) !== (((t - dt) * 12) | 0)) for (const s of 'LR') g.fx.drop(girl.grip(s, 0, 0.14).p, 1, { spread: 0.3, v: [0.1, -0.2, 0], floor: 0.11, size: 0.004 }); return t > 0.55; };
  girl.take('rest'); p.bowTo = bowWas;
  g.finish('temizu'); g.guide.toast('toast.temizu', 3.4);
  yield 0.5;
}

// 拝殿：お賽銭 → 鈴 → 二礼 → 二拍手 → 手を合わせて祈る（目を閉じると、神さまの側からの眺めになる）→ 一礼
import * as THREE from 'three';
import { fist, CORD, POSES, DISH, SOFT } from '../../shiori/poses.js';
import { coin, coinSvg, split } from '../props.js';
import { t } from '../../core/i18n.js';

const R = Math.random, TOP = 1.175, V = (a) => new THREE.Vector3(...a);
export const OFFERINGS = [5, 11, 25, 45, 115];

// ---------------------------------------------------------------- お賽銭
const PALM = { at: [-0.118, -0.335, 1.085], finger: [0.30, -0.95, 0.06], palm: [0.06, 0.16, 1], pole: [-0.80, 0.20, -0.55], fingers: DISH, rate: 7 };
const GIVE = { at: [-0.075, -0.455, 1.120], finger: [0.12, -0.96, -0.20], palm: [0.10, -0.42, 0.90], pole: [-0.80, 0.15, -0.55], fingers: { ...DISH, index: [0, -6, -4, -1], middle: [0, -6, -4, 0], ring: [1, -5, -3, 1], pinky: [3, -4, -2, 3] }, rate: 9 };
const SLEEVE = { at: [0.050, -0.245, 1.010], finger: [-0.90, -0.30, -0.05], palm: [-0.10, 0.50, 0.80], pole: [0.80, 0.25, -0.55], fingers: SOFT, rate: 7 };   // 左手は、右の袖口にそえる

// 手のひらの上の、置き場所（親指の側が正の x、手首の側が正の z。m）。重なるぶんは、上に積む
const SPOT = [[0.000, 0.006], [-0.019, 0.001], [0.013, -0.008], [-0.013, 0.029], [0.006, 0.026], [-0.003, -0.013], [-0.021, 0.015], [0.001, 0.001], [-0.005, 0.014]], COIN = { r: 0.0155, h: 0.0032 };

function* saisen(g) {
  const p = g.player, girl = p.girl, coins = [], G = new THREE.Group(); g.scene.add(G);
  yield* g.walkTo({ at: [0, -14.52], turn: 180 });
  p.aim = { yaw: 180, pitch: 31, fov: 64, rate: 3 };
  let pick = 0; g.choose = (v) => { pick = +v; g.sfx('ui_ok'); };
  g.card({ key: 'rite.saisen', no: '一' });
  g.guide.choices(OFFERINGS.map((v) => ({ v, label: t('coin.label', { coin: t('coin.' + v), note: t(`coin.${v}.note`) }), html: `<span class="pile">${coinSvg(v)}</span><b>${t('coin.' + v)}</b><small>${t(`coin.${v}.note`)}</small>` })), 'coins');
  const undo = g.cleanup; g.cleanup = () => { g.props = null; G.removeFromParent(); g.choose = null; undo?.(); };
  yield () => pick > 0;
  g.guide.choices(null); g.offered = pick;
  // 手のひらの上の硬貨
  for (const v of split(pick)) {
    const m = coin(v, COIN.r), i = coins.length, [x, z] = SPOT[i % SPOT.length], up = Math.max(0, -0.008 - (z - COIN.r)) * 0.34; let h = up / 2; for (const c of coins) if (Math.hypot(c.x - x, c.z - z) < COIN.r * 1.9) h = Math.max(h, c.h + COIN.h);
    G.add(m); coins.push({ m, x, z, h, w: i * 1.7, tx: up / (COIN.r * 2) + 0.05 * (R() - 0.5), tz: 0.07 * (R() - 0.5), fly: false, n: 0, gone: false });
  }
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  g.props = (dt) => {
    const a = V(girl.grip('R', 0.0125, 0.064).p), b = V(girl.grip('R', 0.0325, 0.064).p); Y.copy(b).sub(a).normalize(); X.set(...girl.grip('R').x).addScaledVector(Y, -X.dot(Y)).normalize(); Z.copy(X).cross(Y);
    for (const c of coins) {
      if (c.gone) continue;
      if (!c.fly) { M.makeBasis(X, Y, Z); c.m.quaternion.setFromRotationMatrix(M).multiply(Q.setFromEuler(E.set(c.tx, c.w, c.tz, 'XZY'))); c.m.position.copy(a).addScaledVector(Y, COIN.h / 2 + c.h).addScaledVector(X, c.x).addScaledVector(Z, c.z); continue; }
      c.vy -= 9.8 * dt; c.m.position.x += c.vx * dt; c.m.position.y += c.vy * dt; c.m.position.z += c.vz * dt; c.m.rotation.x += c.rx * dt; c.m.rotation.z += c.rz * dt;
      const q = c.m.position;
      if (q.y < TOP + 0.012 && c.vy < 0 && c.n < c.max) { c.n++; q.y = TOP + 0.012; c.vy *= -0.34 - 0.14 * R(); c.vx = c.vx * 0.4 + (R() - 0.5) * 0.5; c.vz = c.vz * 0.35 + (R() - 0.5) * 0.25; c.rx = (R() - 0.5) * 30; c.rz = (R() - 0.5) * 24; g.sfx('coin', { vel: 0.9 - 0.25 * c.n, pitch: 0.92 + R() * 0.22, pos: q, minGap: 0 }); }
      q.x = Math.max(-0.84, Math.min(0.84, q.x)); q.z = Math.max(-15.88, Math.min(-15.16, q.z));
      if (q.y < 1.02) { c.gone = true; c.m.visible = false; g.sfx('coin_box', { vel: 0.5 + 0.3 * R(), pos: q, minGap: 0.03 }); }
    }
  };
  girl.want.R = PALM; girl.want.L = SLEEVE;
  g.card({ key: 'rite.saisen2', no: '一', act: 'act.toss' });
  yield 0.35;
  yield () => g.go;
  g.card(null); girl.want.R = GIVE; g.sfx('cloth', { vel: 0.5 });
  yield 0.27;
  for (const c of coins) { c.fly = true; c.vx = (R() - 0.5) * 0.34; c.vy = 0.55 + R() * 0.35; c.vz = -0.95 - R() * 0.45; c.rx = -9 - R() * 9; c.rz = (R() - 0.5) * 10; c.max = 1 + ((R() * 2.2) | 0); yield 0.045; }
  let s = 0; yield (dt) => (s += dt) > 2.5 || coins.every((c) => c.gone);
  g.finish('saisen'); girl.take('rest');
  yield 0.35;
}

// ---------------------------------------------------------------- 鈴

function* suzu(g) {
  const p = g.player, girl = p.girl, bell = g.world.bells[1], cord = bell.getObjectByName('cord');
  let pull = 0, pullTo = 0, a = 0, av = 0, grab = false;
  const q = new THREE.Vector3(), point = (d) => cord.localToWorld(q.set(0, -d, 0)).toArray();
  const undo = g.cleanup; g.cleanup = () => { g.props = (dt) => { if (swing(dt) < 0.002) g.props = null; }; grab = false; pullTo = 0; undo?.(); };
  const swing = (dt) => { pull += (pullTo - pull) * (1 - Math.exp(-5 * dt)); av += (-95 * a - 3.4 * av) * dt; a += av * dt; cord.rotation.set(-pull, 0, a); bell.rotation.set(0, 0, -a * 0.9 + 0.02 * Math.sin(g.time * 40) * Math.min(1, Math.abs(av) * 0.5)); bell.updateMatrixWorld(true); return Math.abs(a) + Math.abs(av) * 0.1 + pull; };
  const hands = () => { const A = point(1.09), B = point(1.21), up = A.map((v, i) => v - B[i]); girl.want.R = fist('R', A, [-0.50, -0.17, -0.85], up, { of: CORD, pole: [0.55, -0.80, 0.25], rate: 13 }); girl.want.L = fist('L', B, [0.30, -0.17, -0.95], up, { of: CORD, pole: [-0.55, -0.80, 0.25], rate: 13 }); };
  yield* g.walkTo({ at: [1.10, -14.27], turn: 180 });
  p.aim = { yaw: 180, pitch: -15, fov: 80, rate: 3 };
  g.props = (dt) => { swing(dt); if (grab) hands(); };
  grab = true; yield 0.42; pullTo = 0.21; yield 0.2;
  for (let i = 0; i < 3; i++) {
    g.card({ key: 'rite.suzu', no: '二', act: 'act.ring', dots: [i, 3] });
    yield () => g.go;
    av += (i % 2 ? -1 : 1) * 2.3; pullTo = 0.27; g.sfx('bell', { vel: 0.8 + 0.1 * i, pos: bell.position }); g.fx.star([bell.position.x, bell.position.y - 0.05, bell.position.z + 0.2], 6, { r: 0.28, size: 0.022, up: -0.1 });
    for (const c of g.crowd.list) if (R() < 0.10) c.hopT = 0;
    yield 0.34; pullTo = 0.20; yield 0.16;
  }
  g.card({ key: 'rite.suzu', no: '二', dots: [3, 3] });
  yield 0.45; grab = false; pullTo = 0; girl.take('rest'); g.finish('suzu');
  yield 0.4;
}

// ---------------------------------------------------------------- 二礼二拍手一礼
function* hairei(g) {
  const p = g.player, girl = p.girl;
  yield* g.walkTo({ at: [0, -14.0], turn: 180 });
  p.aim = { yaw: 180, pitch: 1, fov: 64, rate: 4 };
  for (let i = 0; i < 2; i++) { g.card({ key: 'rite.bow2', no: '三', act: 'act.bow', dots: [i, 2] }); yield* g.bowOnce(68); }
  g.card({ key: 'rite.bow2', no: '三', dots: [2, 2] });
  // 二拍手：手を目の前へ上げて、ひらいて待つ
  girl.rate = 9; p.aim = { yaw: 180, pitch: 9, fov: 60, rate: 4 };
  girl.take('pray', { raise: 1, gap: 0 }); yield 0.45;
  const open = () => { girl.rate = 15; girl.take('pray', { raise: 1, gap: 0.20 }); };
  for (let i = 0; i < 2; i++) {
    open(); g.card({ key: 'rite.clap', no: '四', act: 'act.clap', dots: [i, 2] });
    if (!i) yield 0.2;
    yield () => g.go;
    girl.rate = 46; girl.take('pray', { raise: 1, gap: 0 }); yield 0.075;
    g.sfx('clap', { vel: 0.95 + 0.05 * i }); const m = girl.grip('R', 0.03, 0.12).p; g.fx.star([m[0], m[1] + 0.03, m[2]], 7, { r: 0.07, size: 0.0075, up: 0.08 });
    g.card({ key: 'rite.clap', no: '四', dots: [i + 1, 2] });
    yield 0.24;
  }
  // 祈る
  girl.rate = 8; girl.take('pray', { raise: 1, gap: 0 });
  g.card({ key: 'rite.pray', no: '五', act: 'act.pray', hold: true });
  yield () => g.go || g.held;
  yield* pray(g);
  // 一礼
  p.aim = { yaw: 180, pitch: 1, fov: 64, rate: 4 }; girl.rate = 8;
  g.card({ key: 'rite.bow1', no: '六', act: 'act.bow' });
  yield 0.3; girl.take('rest');
  yield* g.bowOnce(68);
  g.card(null); g.finish('hairei'); g.calm(false);
  g.sfx('blessing'); g.fx.petals([0, 3.2, -15.2], 90, { r: 2.6, up: 0.2, size: 0.06, life: 5 }); g.guide.toast('toast.hairei', 4);
  for (const c of g.crowd.list) c.hopT = -R() * 0.7;
  yield 1.5;
}

/** 目を閉じて祈る。押しているあいだ、神さまの側からの眺め */
function* pray(g) {
  const p = g.player, girl = p.girl;
  g.calm(true); g.sfx('hush'); p.bowTo = 7;
  yield* g.shut(1.5);
  g.card(null);
  g.crowd.snap(); g.crowd.bowing = 1;
  girl.take('pray', { raise: 0.25, gap: 0 }); girl.lid = 1; girl.look = [0, 0]; p.first = false; p.bowTo = 9; g.girlView(true); g.sleep = true;
  let n = 0;
  g.shotCam = (dt) => { n += dt; const k = Math.min(n, 9), tall = g.camera.aspect < 1; return tall ? { from: [0.34 - 0.02 * k, 1.90 - 0.010 * k, -15.95 + 0.035 * k], to: [-0.05, 1.52, -13.9], fov: 50 } : { from: [0.50 - 0.03 * k, 1.84 - 0.012 * k, -15.75 + 0.05 * k], to: [-0.10, 1.53, -13.9], fov: 44 }; };
  yield 0.1;                                                                  // 髪と袖が、落ち着くまで
  g.fade = 1; g.lid = g.lidTo = 0; g.fadeTo = 0; g.fadeRate = 1.1; g.barsTo = 0.85; g.bars = 0.85;
  g.guide.toast('pray.hint', 3.4);
  let s = 0, e = 0;
  yield (dt) => { s += dt; e -= dt; if (e < 0) { e = 0.5; g.fx.petals([0, 3.3, -13.6], 3, { r: 2.2, up: -0.3, size: 0.045, life: 5 }); } return s > 3.4 && !g.held; };
  g.fadeRate = 2.4; g.fadeTo = 1; yield () => g.fade >= 1;
  g.shotCam = null; g.sleep = false; g.firstPerson(); g.crowd.bowing = 0; g.barsTo = 0; g.bars = 0; p.bowTo = 0; girl.take('pray', { raise: 1, gap: 0 });
  g.lid = g.lidTo = 1; g.fade = g.fadeTo = 0;
  yield 0.35; g.sfx('chirp', { who: 'bird' });
  yield* g.open(1.7);
}

export function* haiden(g) {
  g.crowd.line();
  g.cleanup = () => { g.shotCam = null; g.sleep = false; g.crowd.release(); g.barsTo = 0; g.fadeTo = 0; };
  yield* saisen(g);
  yield* suzu(g);
  yield* hairei(g);
}
void POSES;

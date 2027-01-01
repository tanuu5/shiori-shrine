// おみくじ：箱をふる → さかさまにして、番号の棒を出す → 授与所の人が、引き出しから紙を出してくれる → 読む → 本にはさむ／結び所に結ぶ
import { voiceOf } from '../../cast/roster.js';
import * as THREE from 'three';
import { PLACES } from '../../world/precinct.js';
import { omikujiBox } from '../../world/grounds.js';
import { toon, paint, MINCHO } from '../../world/kit.js';
import { PINCH, SOFT, CARD, clip } from '../../shiori/poses.js';
import { COUNT, kanji, paperCanvas, wallpaper, fortune, fortuneText } from '../fortune.js';
import { savePicture, prepare } from '../picture.js';
import { today } from '../frame.js';
import { damp } from '../../core/math.js';
import { t, getLang } from '../../core/i18n.js';

const D = Math.PI / 180, V = (a) => new THREE.Vector3(...a), side = (s) => (s === 'L' ? 1 : -1);
const WRAP = { thumb: [16, 14, 10, 4], index: [22, 26, 16, 0], middle: [24, 28, 16, 0], ring: [26, 30, 16, 0], pinky: [28, 32, 18, 0] };
/** 両手で箱をはさむ形。C：箱の中心（胸から見た m）、nod：手首の上下（度） */
const grasp = (s, C, nod, rate) => { const g = side(s), a = (nod + 18) * D, F = [0, -Math.cos(a), Math.sin(a)]; return { at: [C[0] + g * 0.080, C[1] - F[1] * 0.070, C[2] - F[2] * 0.070], finger: F, palm: [-g, 0, 0], pole: [g * 0.80, 0.15, -0.60], fingers: WRAP, rate }; };
/** 紙や板を、両手で持つ形。half：はさむ所の、まん中からの幅（m）、up：高さ。親指が手前、ほかの指がうしろ */
export const reading = (s, { up = 0, half = 0.033 } = {}) => { const g = side(s); return { at: [g * (half + 0.064), -0.332, 1.118 + up], finger: [-g * 0.62, -0.34, 0.70], palm: [-g * 0.36, 0.92, 0.13], pole: [g * 0.80, 0.15, -0.58], fingers: CARD, rate: 8 }; };

/** 両手の、はさむ所（親指と人さし指のあいだ）に、紙や絵馬を立てて持つ。lift：はさむ所より上へ、lean：上の端を向こうへ倒す */
export function between(girl, mesh, lift, lean = 0) {
  const a = V(girl.pinch('L')), b = V(girl.pinch('R')), x = b.clone().sub(a).setY((b.y - a.y) * 0.5).normalize(), eye = V(girl.eye()), p = a.add(b).multiplyScalar(0.5);
  const z = eye.sub(p).normalize(); z.y += lean; z.addScaledVector(x, -z.dot(x)).normalize(); const y = z.clone().cross(x);
  mesh.position.copy(p).addScaledVector(y, lift); mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/** 細く折ったおみくじ（ふちの赤い線と、折り目が見える） */
const folded = () => {
  const e = toon(0xe6dfd0), f = toon(0xdcd6ca, { map: paint(96, 624, (g, a, b) => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, a, b); g.strokeStyle = '#cf3b27'; g.lineWidth = 7; g.strokeRect(9, -20, a - 18, b + 40); g.lineWidth = 2; g.strokeRect(18, -20, a - 36, b + 40); g.strokeStyle = 'rgba(150,110,80,.35)'; for (const y of [0.25, 0.5, 0.75]) { g.beginPath(); g.moveTo(0, b * y); g.lineTo(a, b * y + 5); g.stroke(); } }) });
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.128, 0.0026), [e, e, e, e, f, f]); return m;
};
const stick = (n) => {
  const w = toon(0xe9cf98), f = toon(0xffffff, { map: paint(72, 840, (g, a, b) => { g.fillStyle = '#efd7a2'; g.fillRect(0, 0, a, b); g.fillStyle = '#cf3b27'; g.fillRect(0, 0, a, 40); g.translate(a / 2, 420); g.rotate(Math.PI); g.fillStyle = '#2b1a16'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 62px ${MINCHO}`; [...`第${kanji(n)}番`].forEach((c, i) => g.fillText(c, 0, 50 + i * 66)); }) });
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.21, 0.0035), [w, w, w, w, f, f]); m.castShadow = true; return m;   // 字は、箱をさかさまにしたときに読める向き
};

/** おみくじの紙の画面（タイトルの「今年のおみくじ」からも開く） */
export function showPaper(g, n, { own = false } = {}) {
  const m = g.screens.modals.kuji, F = fortune(n), en = getLang() === 'en', box = m.querySelector('.paper'), c = paperCanvas(n); c.setAttribute('role', 'img'); c.setAttribute('aria-label', fortuneText(n, en)); box.replaceChildren(c);
  const e = m.querySelector('.gloss'); e.classList.toggle('hidden', !en); e.innerHTML = en ? `<b>${F.rankEn}</b><span>${F.en}</span><small>Bookmark of the year: ${F.enMark}</small>` : '';
  for (const b of m.querySelectorAll('[data-act="kuji.keep"], [data-act="kuji.tie"]')) b.classList.toggle('hidden', own);
  m.querySelector('[data-act="back"]').classList.toggle('hidden', !own); m.dataset.n = n;
  g.screens.open('kuji'); box.scrollTop = 0; setTimeout(() => prepare(paperFile(n), `omikuji-${n}.png`), 900);
}
let wall = null;
const paperFile = (n) => { const k = `${n}/${getLang()}`; if (wall?.k !== k) wall = { k, c: wallpaper(n, `${t('game.name')}　${today()}`) }; return wall.c; };
export const savePaper = (g, n) => savePicture(paperFile(n), `omikuji-${n}.png`, t('game.title'));

export function* omikuji(g) {
  const p = g.player, girl = p.girl, K = g.world.office.userData.kuji, A = g.attendant, G = new THREE.Group(); g.scene.add(G);
  const n = g.force || 1 + Math.floor(Math.random() * COUNT);
  const box = omikujiBox(), st = stick(n), sheet = paperCanvas(n), tex = new THREE.CanvasTexture(sheet); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.082, 0.1785), toon(0xe6e1d8, { map: tex, side: THREE.DoubleSide, alphaTest: 0.5 })); paper.castShadow = true;
  for (const o of [box, paper]) { o.visible = false; G.add(o); } box.add(st); st.visible = false; box.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  let tip = 0, tipTo = 0, out = 0, outTo = 0, sh = 0, shV = 0, C = [0, -0.355, 1.085], Cto = C, hold = false, fly = 0, flyTo = 0, give = false;
  g.cleanup = () => { g.props = null; G.removeFromParent(); K.visible = true; A.fetch = false; A.act = 'idle'; girl.leanTo = 0; girl.take('rest'); tex.dispose(); };
  g.props = (dt) => {
    shV += (-900 * sh - 9 * shV) * dt; sh += shV * dt; tip = damp(tip, tipTo, 6, dt); out = damp(out, outTo, 5, dt); C = C.map((v, i) => damp(v, Cto[i], 7, dt));
    if (hold) for (const s of 'LR') girl.want[s] = grasp(s, [C[0], C[1], C[2] + sh], sh * 260, Math.abs(shV) > 0.1 ? 26 : 10);
    if (box.visible) {
      const L = girl.grip('L', 0.072, 0.072), R = girl.grip('R', 0.072, 0.072), y = V(L.x).add(V(R.x)).normalize(), x = V(R.p).sub(V(L.p)); x.addScaledVector(y, -x.dot(y)).normalize(); y.applyAxisAngle(x, -(tip + 14 * (1 - tip / 180)) * D);   // 上が、向こうへまわって下になる
      box.position.copy(V(L.p)).add(V(R.p)).multiplyScalar(0.5); box.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
      st.visible = out > 0.002; st.position.set(0, 0.135 - 0.104 + out, 0);
    }
    if (give) { fly = damp(fly, flyTo, 5, dt); between(girl, paper, 0.070, -0.10); const q = paper.position.clone(), r = paper.quaternion.clone(); paper.position.set(...A.hand).lerp(q, fly); paper.position.y += 0.10 * Math.sin(Math.PI * fly); paper.quaternion.setFromEuler(new THREE.Euler(-0.5, Math.PI / 2, 0)).slerp(r, fly); }
  };
  yield* g.walkTo({ at: [-6.96, -1.44], turn: -90 });
  p.aim = { yaw: -90, pitch: 9, fov: 60, rate: 3 };
  A.act = 'wave'; A.hop(); g.guide.say(A, t('kuji.say1'), 2.6); g.sfx('chirp', { who: voiceOf(A.who) });
  yield 0.9; A.act = 'idle';
  // 箱を手に取る
  p.bowTo = 9; for (const s of 'LR') { const g1 = side(s); girl.want[s] = { world: true, at: [-7.33, 1.13, -1.44 - g1 * -0.085 * -1], finger: [-1, 0, 0], palm: [0, 0, s === 'R' ? 1 : -1], pole: [0.15, -0.60, s === 'R' ? -0.8 : 0.8], fingers: WRAP, rate: 8 }; }
  yield 0.55; K.visible = false; box.visible = true; hold = true; C = [0, -0.44, 1.07]; Cto = [0, -0.400, 1.115]; g.sfx('wood'); p.bowTo = 0; p.aim = { yaw: -90, pitch: 24, fov: 58, rate: 3 };
  yield 0.3;
  for (let i = 0; i < 3; i++) { g.card({ key: 'rite.kuji1', no: '一', act: 'act.shake', dots: [i, 3] }); yield () => g.go; shV += 2.1; g.sfx('kuji_shake', { vel: 0.9 }); if (i) A.hop(); yield 0.30; shV += 1.2; yield 0.12; }
  g.card({ key: 'rite.kuji1', no: '一', dots: [3, 3] }); yield 0.25;
  // さかさまに（手前へ、くるり）
  g.card({ key: 'rite.kuji2', no: '二', act: 'act.draw' }); yield () => g.go; g.card(null);
  tipTo = 197; Cto = [0, -0.455, 1.440]; p.aim = { yaw: -90, pitch: 17, fov: 58, rate: 3 }; g.sfx('kuji_shake', { vel: 0.5 }); yield 0.65;
  outTo = 0.150; p.aim = { yaw: -90, pitch: 27, fov: 46, rate: 3 }; g.sfx('kuji_stick'); yield 0.45; { const q = new THREE.Vector3(0, 0.26, 0); box.localToWorld(q); g.fx.star(q.toArray(), 8, { r: 0.06, size: 0.009 }); } g.guide.toast('kuji.no', 2.2, { n: getLang() === 'en' ? n : kanji(n) }, true); g.sfx('clean');
  yield 1.7;
  // 箱をもどして、紙をもらう
  outTo = 0; tipTo = 0; Cto = [0, -0.44, 1.07]; p.aim = { yaw: -90, pitch: 9, fov: 60, rate: 3 }; p.bowTo = 8; yield 0.6; box.visible = false; hold = false; K.visible = true; g.sfx('wood'); girl.take('rest'); p.bowTo = 0;
  g.guide.say(A, t('kuji.say2', { n: getLang() === 'en' ? n : kanji(n) }), 2.8); g.sfx('chirp', { who: voiceOf(A.who) }); A.hop(); yield 0.7;
  A.fetch = true; yield 0.45; g.sfx('drawer'); yield 0.75; A.fetch = false; yield 0.35;
  paper.visible = true; give = true; fly = 0; flyTo = 0; A.act = 'cheer'; g.sfx('paper'); yield 0.3;
  for (const s of 'LR') girl.want[s] = reading(s, { up: 0.03, half: 0.031 }); flyTo = 1; p.aim = { yaw: -90, pitch: 15, fov: 50, rate: 3 }; yield 1.25; A.act = 'idle';
  const F = fortune(n); g.fx.star([paper.position.x, paper.position.y, paper.position.z], F.rank === '大吉' ? 22 : 10, { r: 0.13, size: 0.010 }); g.sfx(F.rank === '大吉' ? 'blessing' : 'clean');
  if (F.rank === '大吉') g.fx.petals([-7.6, 2.3, -1.44], 50, { r: 1.0, up: 0.1, size: 0.045 });
  yield 0.45;
  // 読む
  let pick = null; g.choose = (v) => { if (v === 'kuji.save') savePaper(g, n); else if (v.startsWith('kuji.')) pick = v; };
  yield () => { if (!pick && !g.screens.isOpen('kuji')) showPaper(g, n); return pick; };
  g.choose = null; g.screens.closeAll();
  g.save.data.fortune = { n, tied: pick === 'kuji.tie' }; g.finish('omikuji');
  g.guide.say(A, t('kuji.say3'), 2.8); A.act = 'wave';
  if (pick === 'kuji.keep') { flyTo = 1; g.sfx('book'); girl.want.L = { at: [0.06, -0.20, 1.20], finger: [-0.9, -0.2, 0.2], palm: [0, 1, 0], pole: [0.8, 0.2, -0.5], fingers: SOFT, rate: 6 }; girl.want.R = { at: [-0.03, -0.21, 1.16], finger: [0.6, 0.3, -0.5], palm: [0.1, 0.9, 0.2], pole: [-0.8, 0.2, -0.5], fingers: PINCH, rate: 6 }; yield 0.5; paper.visible = false; g.guide.toast('toast.keep', 3.2); yield 0.5; girl.take('rest'); yield 0.3; return; }
  // 結ぶ
  paper.visible = false; girl.take('rest'); yield 0.35;
  const M = g.world.knots.userData.mine, W = PLACES.musubi, strip = folded(); strip.castShadow = true; G.add(strip); M.visible = false;
  const was = g.props; let tie = false; g.props = (dt) => { was(dt); if (!tie) { between(girl, strip, 0.0); strip.rotateZ(Math.PI / 2); const a = girl.pinch('L'), b = girl.pinch('R'); strip.scale.y = Math.max(0.3, Math.min(1, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 0.098)); } };   // 手が近づくぶん、紙は結び目に折りこまれて、短く見える
  yield* g.walkTo({ at: [-7.30, W.at[1]], turn: -90 });
  p.aim = { yaw: -90, pitch: 19, fov: 56, rate: 3 }; for (const s of 'LR') girl.want[s] = reading(s, { up: 0.095, half: 0.052 });
  g.card({ key: 'rite.tie', no: '三', act: 'act.tie' }); yield 0.3; yield () => g.go; g.card(null);
  const q = new THREE.Vector3(); M.getWorldPosition(q); p.bowTo = 6; p.aim = { yaw: -90, pitch: 13, fov: 54, rate: 3 };
  // 縄の手前で、左右の手を寄せて結び、きゅっと引く（w：まん中からの幅）
  const knot = (w, rate) => { for (const s of 'LR') { const k = s === 'L' ? 1 : -1; girl.want[s] = clip(s, [q.x + 0.014, q.y - 0.002, q.z + k * w], [-0.80, 0.40, -0.45 * k], [0.34, 0.10, -0.93 * k], { pole: [0.3, -0.7, 0.6 * k], rate }); } };
  girl.leanTo = 0.07; knot(0.016, 7); yield 0.80; g.sfx('paper'); yield 0.20; tie = true; strip.visible = false; M.visible = true; knot(0.050, 12); yield 0.22; g.sfx('clean'); g.fx.star(q.toArray(), 14, { r: 0.12, size: 0.012 }); p.bowTo = 0; girl.leanTo = 0;
  yield 0.35; girl.take('rest'); g.guide.toast('toast.tie', 3.4); yield 0.8;
}

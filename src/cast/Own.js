// 自分の子（名簿の OWN）：GLB か VRM のモデルを、境内の塗りと線に合わせて読み込み、体を動かす。
//   形だけのモデル　　　　　　　　　　… 体ごと、ゆれる・はねる・おじぎをする（ほかの小さな子と同じ）
//   人の形の骨があるモデル（VRM など）… 両腕を広げた元の姿から腕を下ろして、手をふる・手を合わせる・歩く・腰からおじぎをする
//   アニメーション入りの GLB　　　　　… 名前に idle・walk・wave などが入っていれば、それを流す
// 名簿に自分の子がいるときだけ読み込まれる（Cast.js の loadCast）。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { toon } from '../world/kit.js';
import { again } from '../core/assets.js';

const RAD = Math.PI / 180, X = new THREE.Vector3(1, 0, 0), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
const SIDES = [['left', 'l', 1], ['right', 'r', -1]];          // 正面（+z）を向いたとき、左手は +x

// ---------------------------------------------------------------- 塗り
const coats = new Map();
/** 元の材質の色と絵を残して、境内と同じ 2 段の塗りにする。アルファ 0.6 は「輪郭だけ線を引く」の目印（InkPass）なので、透ける所でも、画面のアルファは書き換えない */
function coat(m) {
  if (coats.has(m)) return coats.get(m);
  const c = toon(0xffffff, { map: m.map, side: m.side, vertexColors: m.vertexColors, alphaTest: m.alphaTest }).clone(); c.name = m.name; c.color.copy(m.color || c.color); c.opacity = m.opacity;
  if (m.emissive && !m.isMeshBasicMaterial) { c.emissive.copy(m.emissive); c.emissiveMap = m.emissiveMap; c.emissiveIntensity = Math.min(m.emissiveIntensity, 1); }
  if (m.transparent) Object.assign(c, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  else c.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = 0.6;'); };
  coats.set(m, c); return c;
}

// ---------------------------------------------------------------- 骨
// VRM でないときは、骨の名前から腕と背骨をさがす（大文字・記号は、ならしてから比べる）：mixamorig:LeftArm、upper_arm.L、J_Bip_L_UpperArm、Left elbow など
const PRE = '(?:mixamorig\\d*|jbip|def|org|bip0*1)?';
const NAMES = [
  ...SIDES.flatMap(([side, s]) => [
    [side + 'UpperArm', new RegExp(`^${PRE}(?:${side}|${s})(?:upper)?arm$|^(?:def|org)?(?:upper)?arm(?:${side}|${s})$`)],
    [side + 'LowerArm', new RegExp(`^${PRE}(?:${side}|${s})(?:(?:lower|fore)arm|elbow)$|^(?:def|org)?(?:(?:lower|fore)arm|elbow)(?:${side}|${s})$`)],
    [side + 'Hand', new RegExp(`^${PRE}(?:${side}|${s})(?:hand|wrist)$|^(?:def|org)?(?:hand|wrist)(?:${side}|${s})$`)],
  ]),
  ['spine', new RegExp(`^${PRE}c?spine$`)], ['chest', new RegExp(`^${PRE}c?(?:chest|spine0*1)$`)],
];
async function findBones({ scene, parser }) {
  const E = parser.json.extensions || {}, now = E.VRMC_vrm?.humanoid?.humanBones, old = E.VRM?.humanoid?.humanBones, list = now ? Object.entries(now).map(([n, b]) => [n, b.node]) : old ? old.map((b) => [b.bone, b.node]) : null;
  if (list) { for (const [n, i] of list) { const o = await parser.getDependency('node', i); if (o) o.userData.human = n; } return true; }
  const had = new Set(); scene.traverse((o) => { if (!o.isBone) return; const n = o.name.toLowerCase().replace(/[^a-z0-9]/g, ''); for (const [k, re] of NAMES) if (!had.has(k) && re.test(n)) { had.add(k); o.userData.human = k; break; } });
  return had.has('leftUpperArm') && had.has('rightUpperArm');
}

// ---------------------------------------------------------------- 読み込み
const CLIPS = { idle: /idle|stand|breath|待/i, walk: /walk|歩/i, wave: /wave|greet|hello|手.?[ふ振]/i, cheer: /cheer|banzai|jump|dance|ばんざい|万歳/i, hop: /hop|jump|はね/i, pray: /pray|拝|祈/i };
/** モデルを読む。o：名簿の 1 行 */
export async function loadOwn(base, o) {
  const gltf = await again(() => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + o.file)), { scene, parser, animations } = gltf, human = await findBones(gltf);
  let tris = 0; scene.traverse((m) => {
    if (m.isLight || m.isCamera) { m.visible = false; return; } if (!m.isMesh) return;
    tris += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
    m.material = Array.isArray(m.material) ? m.material.map(coat) : coat(m.material); m.castShadow = !m.material.transparent; m.receiveShadow = true;
  });
  scene.updateMatrixWorld(true); const B = new THREE.Box3().setFromObject(scene, true), high = Math.max(B.max.y - B.min.y, 1e-4), mid = (k) => (B.min[k] < 0 && B.max[k] > 0 ? 0 : (B.min[k] + B.max[k]) / 2);   // 原点が体の中にあれば、そこを足もとのまん中とみなす
  const tall = o.tall || Math.min(Math.max(high, 0.4), 1.8), clips = {}; for (const k in CLIPS) { const c = animations.find((a) => CLIPS[k].test(a.name)); if (c) clips[k] = c; } if (!clips.idle && animations.length === 1) clips.idle = animations[0];
  console.info(`参拝客「${o.file}」：三角形 ${Math.round(tris).toLocaleString()}、背の高さ ${tall} m${human ? '、人の形の骨あり' : ''}${Object.keys(clips).length ? `、動き ${Object.keys(clips).join('・')}` : ''}`);
  if (tris > 60000) console.warn(`参拝客「${o.file}」は、三角形が多めです。スマートフォンで重いときは、3 万くらいまで減らしてください`);
  // VRM 0.x のモデルは、うしろ（-z）を向いている
  const model = { own: o, tall, poses: {}, scene, clips, human: human && !clips.idle, scale: tall / high, shift: new THREE.Vector3(-mid('x'), -B.min.y, -mid('z')), turn: (o.turn || 0) + (parser.json.extensions?.VRM ? 180 : 0) };
  model.make = (body) => new OwnBody(model, body); return model;
}

/** 腕の向き d と手のひらの向き n から、回し方を決める（向きだけで回すと、手首がねじれる） */
const frame = (d, n, out) => { _a.copy(n).addScaledVector(d, -n.dot(d)); if (_a.lengthSq() < 1e-6) _a.set(0, 0, 1).addScaledVector(d, -d.z); _a.normalize(); _b.crossVectors(d, _a); return out.setFromRotationMatrix(_m.makeBasis(d, _a, _b)); };
/** 角度 → 向き。lift：0 ＝ 真下、90 ＝ 真横、180 ＝ 真上。fwd：手前へ */
const aim = (s, lift, fwd, out) => out.set(s * Math.sin(lift * RAD) * Math.cos(fwd * RAD), -Math.cos(lift * RAD) * Math.cos(fwd * RAD), Math.sin(fwd * RAD));

class OwnBody {
  constructor(model, body) {
    const s = clone(model.scene), fit = new THREE.Group(); s.position.add(model.shift); fit.add(s); fit.scale.setScalar(model.scale); fit.rotation.y = model.turn * RAD; body.add(fit); this.model = model; this.time = 0;
    const H = (this.H = {}); s.traverse((o) => { if (o.userData.human) H[o.userData.human] = o; if (o.isSkinnedMesh) o.frustumCulled = false; });
    if (model.human) this.rig(body);
    if (Object.keys(model.clips).length) { this.mixer = new THREE.AnimationMixer(s); this.plays = {}; for (const k in model.clips) { const a = (this.plays[k] = this.mixer.clipAction(model.clips[k])); a.play(); a.setEffectiveWeight(0); } }
  }
  rig(body) {
    let top = body; while (top.parent) top = top.parent; top.updateMatrixWorld(true);
    const H = this.H, rest = (b) => b && { b, W: b.getWorldQuaternion(new THREE.Quaternion()), P: b.parent.getWorldQuaternion(new THREE.Quaternion()).invert(), at: b.getWorldPosition(new THREE.Vector3()) };
    this.arms = SIDES.map(([side, , s]) => {
      const up = rest(H[side + 'UpperArm']), fore = rest(H[side + 'LowerArm']), hand = rest(H[side + 'Hand']); if (!up) return null;
      const part = (o, from, to) => { if (!o) return; const d = to.clone().sub(from); if (d.lengthSq() < 1e-8) d.set(s, 0, 0); d.normalize(); const n = new THREE.Vector3(0, -1, 0).applyQuaternion(_q.setFromUnitVectors(_a.set(s, 0, 0), d)); o.back = frame(d, n, new THREE.Quaternion()).invert(); o.d = d.clone(); o.n = n.clone(); o.to = new THREE.Vector3(); o.toN = new THREE.Vector3(); o.R = new THREE.Quaternion(); };   // 腕を真横に広げた姿では、手のひらは下を向いている
      const tip = hand?.at || (fore ? fore.at.clone().multiplyScalar(2).sub(up.at) : up.at.clone().add(_b.set(s * 0.1, 0, 0))); part(up, up.at, fore?.at || tip); part(fore, fore?.at, tip);
      return { s, up, fore, high: up.at.y, out: Math.abs(up.at.x), l1: fore ? up.at.distanceTo(fore.at) : 0, l2: fore ? fore.at.distanceTo(tip) : 0 };
    }).filter(Boolean);
    this.back = ['spine', 'chest', 'upperChest'].map((n) => rest(H[n])).filter(Boolean); this.neck = rest(H.neck || H.head);
    this.legs = SIDES.map(([side, , s]) => ({ s, up: rest(H[side + 'UpperLeg']), low: rest(H[side + 'LowerLeg']) })).filter((l) => l.up);
  }
  /** 腕の形：上腕の向き u と、前腕の向き f（と、手のひらの向き nu・nf） */
  pose(a, act, p) {
    const s = a.s, w = Math.sin(p * 7.6), U = a.up.to, F = a.fore?.to || _b, NU = a.up.toN.set(-s, 0, 0), NF = a.fore ? a.fore.toN.set(-s, 0, 0) : _b;
    if (act === 'wave' && s < 0) { aim(s, 104, 16, U); aim(s, 158 + 20 * w, 18, F); NU.set(0, 0, 1); NF.set(0, 0, 1); }
    else if (act === 'cheer') { const c = Math.sin(p * 9.7 + s); aim(s, 142 + 5 * c, 10, U); aim(s, 168 + 8 * c, 10, F); NU.set(0, 0, 1); NF.set(0, 0, 1); }
    else if (act === 'hop') { const c = Math.sin(p * 4.9 + (s > 0 ? 0 : Math.PI)); aim(s, 26, 18 + 14 * c, U); aim(s, 14, 62 + 18 * c, F); }
    else if (act === 'walk') { const c = Math.sin(p * this.pace) * s; aim(s, 10, -22 * c, U); aim(s, 6, 10 - 24 * c, F); }
    else if (act === 'pray') {                                                     // 胸の前で、手を合わせる：ひじの場所から、手を合わせる点へ、前腕を向ける
      aim(s, 12, 20, U); const e = _a.copy(U).multiplyScalar(a.l1), y = a.l1 * 0.42, z = a.l1 * 0.95; F.set(s * 0.012 * this.model.tall - (s * a.out + e.x), -y - e.y, z - e.z).normalize(); NF.set(-s, 0, 0);
    } else { const c = Math.sin(p * 1.3 + s * 0.4); aim(s, 11 + 1.5 * c, 2, U); aim(s, 7 + 2 * c, 10, F); }
  }
  /** act：いまの動き、p：時刻（位相つき）、calm：手を合わせている割合、bow：体を前へたおす角度。返すのは、体ごとの動きを、どれだけ残すか */
  update(act, p, dt, calm, bow) {
    this.time += dt; const k = { up: 1, sway: 1, bow: 1 }, e = 1 - Math.exp(-12 * dt), now = calm > 0.5 ? 'pray' : act;
    if (this.mixer) {
      const C = this.plays, on = C[now] ? now : C.idle ? 'idle' : null; for (const n in C) { const a = C[n]; a.setEffectiveWeight(a.getEffectiveWeight() + ((n === on ? 1 : 0) - a.getEffectiveWeight()) * e); } this.mixer.update(dt);
      if (on === now) { k.up = 0.1; k.sway = 0.15; } else if (on) k.sway = 0.6;
    }
    if (!this.arms) return k;
    this.pace = 7.5 * Math.sqrt(0.6 / Math.max(this.model.tall, 0.4)); k.up = act === 'walk' ? 0.35 : 0.7; k.sway = act === 'walk' ? 0.3 : 0.5; k.bow = 0;
    for (const a of this.arms) {
      this.pose(a, now, p); const turn = (o) => { o.d.lerp(o.to, e).normalize(); o.n.lerp(o.toN, e).normalize(); frame(o.d, o.n, o.R).multiply(o.back); };
      turn(a.up); a.up.b.quaternion.copy(a.up.P).multiply(a.up.R).multiply(a.up.W);
      if (a.fore) { turn(a.fore); a.fore.b.quaternion.copy(a.fore.P).multiply(_q.copy(a.up.R).invert()).multiply(a.fore.R).multiply(a.fore.W); }
    }
    const lean = (o, v) => o.b.quaternion.copy(o.P).multiply(_q.setFromAxisAngle(X, v)).multiply(o.W);
    for (const o of this.back) lean(o, (bow * 1.25) / this.back.length); if (this.neck) lean(this.neck, bow * 0.5);
    const step = act === 'walk' ? 1 : 0; this.stride = (this.stride || 0) + (step - (this.stride || 0)) * e;
    for (const l of this.legs) { const c = Math.sin(p * this.pace) * l.s, v = Math.cos(p * this.pace) * l.s; lean(l.up, -24 * RAD * c * this.stride); if (l.low) lean(l.low, (8 + 34 * Math.max(v, 0)) * RAD * this.stride); }
    return k;
  }
}

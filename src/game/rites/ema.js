// 絵馬：願いごとを書く → 両手で持つ → 掛ける。書いたことは、この端末の中だけに残す
import * as THREE from 'three';
import { emaPicture, emaShape, EMA_W } from '../../world/grounds.js';
import { toon, put, box } from '../../world/kit.js';
import { clip } from '../../shiori/poses.js';
import { reading, between } from './omikuji.js';
import { fold, drawEma } from '../emaView.js';

/** 絵馬を 1 枚作る */
export function makeEma({ text, name }) { const G = new THREE.Group(), m = put(G, emaShape(), toon(0xffffff, { map: emaPicture(fold(text), 3, name || '') }), 0, 0, 0); m.castShadow = true; put(G, box(0.012, 0.075, 0.006), toon(0xcf3b27), 0, 0.165, 0.006); return G; }
/** 絵馬掛けの、あいている所 */
export function hangAt(ema) { const q = new THREE.Vector3(...ema.userData.slot); ema.updateWorldMatrix(true, false); return ema.localToWorld(q); }

export function* ema(g) {
  const p = g.player, girl = p.girl, m = g.screens.modals.ema, q = hangAt(g.world.ema);
  yield* g.walkTo({ at: [-7.30, 6.2], turn: -90 });
  p.aim = { yaw: -90, pitch: 8, fov: 58, rate: 3 };
  yield 0.25;
  const area = m.querySelector('textarea'), by = m.querySelector('input'), view = m.querySelector('.view'), old = g.save.data.ema;
  area.value = old?.text || ''; by.value = old?.name || '';
  const draw = () => { const x = view.getContext('2d'); x.clearRect(0, 0, view.width, view.height); drawEma(x, { text: area.value, name: by.value.trim() }, 0, 0, view.width, view.height); };
  area.oninput = by.oninput = draw; draw();
  let pick = null; g.choose = (v) => { if (v === 'ema.write' && !area.value.trim()) { area.focus(); return; } if (v.startsWith('ema.')) pick = v; };
  yield () => { if (!pick && !g.screens.isOpen('ema')) g.screens.open('ema'); return pick; };
  g.choose = null; document.activeElement?.blur?.(); g.screens.closeAll();
  if (pick === 'ema.cancel') { g.skip.ema = true; return; }
  const data = { text: area.value.trim(), name: by.value.trim() }, E = makeEma(data); g.scene.add(E);
  let k = 0, kTo = 0, kept = false; const to = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), a = new THREE.Vector3(), b = new THREE.Quaternion();
  g.cleanup = () => { g.props = null; girl.leanTo = 0; girl.take('rest'); if (!kept) E.removeFromParent(); };
  g.props = (dt) => { k += (kTo - k) * (1 - Math.exp(-5 * dt)); between(girl, E, -0.035, -0.04); E.rotateX(0.02); a.copy(E.position); b.copy(E.quaternion); E.position.lerp(q, k); E.quaternion.slerp(to, k); void a; void b; };
  const half = EMA_W / 2 - 0.011; for (const s of 'LR') girl.want[s] = reading(s, { up: 0.075, half }); g.sfx('wood'); p.aim = { yaw: -90, pitch: 13, fov: 50, rate: 3 };
  g.card({ key: 'rite.ema', act: 'act.hang' }); yield 0.5; yield () => g.go; g.card(null);
  p.bowTo = 5; girl.leanTo = 0.14; p.aim = { yaw: -90, pitch: 12, fov: 52, rate: 3 }; kTo = 1;
  for (const s of 'LR') { const k = s === 'L' ? 1 : -1; girl.want[s] = clip(s, [q.x + 0.006, q.y + 0.035, q.z + k * half], [-0.80, 0.42, -0.43 * k], [0.36, 0.05, -0.93 * k], { pole: [0.3, -0.7, 0.6 * k], rate: 6 }); }
  yield 0.95; g.sfx('ema'); kept = true; g.props = null; E.position.copy(q); E.quaternion.copy(to);
  g.myEma?.removeFromParent(); g.myEma = E; g.save.data.ema = data; g.finish('ema'); g.fx.star([q.x + 0.05, q.y + 0.07, q.z], 14, { r: 0.14, size: 0.012 }); g.guide.toast('toast.ema', 3.2);
  p.bowTo = 0; girl.leanTo = 0; girl.take('rest'); yield 1.0;
}

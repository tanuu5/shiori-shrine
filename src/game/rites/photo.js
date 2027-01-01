// 記念写真：拝殿の前に、みんなで並ぶ。ポーズを選んで、撮って、残す
import { savePicture, prepare } from '../picture.js';
import { framed } from '../frame.js';
import { t } from '../../core/i18n.js';

const POSES = [['rest', [-2, 0]], ['wave', [-2, 4]], ['peace', [-1, 6]], ['pray', [4, 0]]];
const ACTS = [['cheer', 'wave', 'hop', 'wave', 'cheer', 'idle'], ['wave', 'wave', 'cheer', 'idle', 'wave', 'hop'], ['hop', 'cheer', 'cheer', 'wave', 'hop', 'cheer'], ['pray', 'idle', 'pray', 'idle', 'pray', 'pray']];

export function* photo(g) {
  const p = g.player, girl = p.girl, C = g.crowd;
  if (Math.hypot(p.x, p.z + 9.7) > 2.2) yield* g.walkTo({ at: [0.6, -8.9], turn: 180 }, { near: 0.4 });
  g.fadeRate = 2.6; g.fadeTo = 1; yield () => g.fade >= 1;
  let k = 0, time = 0, tall = false;
  const pose = () => { const [n, look] = POSES[k]; girl.take(n); girl.look = look; C.photo(ACTS[k], (tall = g.camera.aspect < 1)); };
  g.cleanup = () => { g.sleep = false; g.shotCam = null; C.release(); girl.take('rest'); girl.look = [0, 0]; g.fadeTo = 0; g.guide.el.classList.remove('photo'); g.props = null; };
  p.place(0, -10.92, 0); p.first = false; g.girlView(true); pose(); girl.settle(); g.guide.el.classList.add('photo');
  g.props = (dt) => { time += dt; if (tall !== g.camera.aspect < 1) C.photo(ACTS[k], (tall = !tall)); if (POSES[k][0] === 'wave') for (const s of 'LR') girl.want[s] = g.pose.wave(s, { t: time }); };
  g.shotCam = () => { const a = g.camera.aspect, s = Math.sin(g.time * 0.25) * 0.05; return a < 1 ? { from: [s, 2.15, -11.2 + 6.7 * Math.min(1.1, 0.462 / a)], to: [0, 0.97, -11.2], fov: 40 } : { from: [s, 1.34, -6.25], to: [0, 1.02, -12], fov: 36 }; };
  g.card(null); yield 0.15; g.fadeTo = 0; g.guide.toast('rite.photo.text', 3); yield 0.4;
  let end = false, next = null; const choose = (v) => { next = v; };   // ポーズを変えている 0.25 秒のあいだに押した分も、次に回す
  while (!end) {
    g.choose = choose;
    g.guide.choices(['shot', 'pose', 'end'].map((v) => ({ v, html: `<b data-i18n="photo.${v}">${t('photo.' + v)}</b>` })), 'photo');
    yield () => next;
    const pick = next; next = null;
    if (pick === 'end') break;
    if (pick === 'pose') { k = (k + 1) % POSES.length; time = 0; pose(); g.sfx('cloth', { vel: 0.7 }); for (const c of C.list) if (Math.random() < 0.4) c.hopT = 0; yield 0.25; continue; }
    // 撮る
    g.guide.choices(null); g.card(null); g.guide.toast('photo.cheese', 1.0); g.sfx('chirp', { who: 'shika' }); g.sleep = true; girl.lid = 0; yield 1.15;   // 撮るあいだ、まばたきしない
    const shot = framed(g.capture()); g.sleep = false; g.flash = 1; g.sfx('shutter'); g.fx.petals([0, 3.1, -10.6], 70, { r: 2.8, up: 0.3, size: 0.06, life: 4.5 }); yield 0.75;
    const m = g.screens.modals.photo, box = m.querySelector('.print'); box.replaceChildren(shot); prepare(shot, 'hatsumoude-2027.png'); if (!g.done.photo) g.finish('photo');
    let after = null; g.choose = (v) => { if (v === 'photo.save') savePicture(shot, 'hatsumoude-2027.png', t('game.title')); else if (v.startsWith('photo.')) after = v; };
    yield () => { if (!after && !g.screens.isOpen('photo')) g.screens.open('photo'); return after; };
    g.screens.closeAll(); end = after === 'photo.end';
  }
  g.choose = null; g.guide.choices(null); g.card(null);
  g.fadeTo = 1; yield () => g.fade >= 1;
  g.shotCam = null; g.firstPerson(); p.place(0.7, -9.0, 20, { pitch: 2 }); C.release(); g.guide.el.classList.remove('photo'); yield 0.1; g.fadeTo = 0; yield 0.5;
  if (g.done.photo) g.guide.toast('toast.photo', 4.5); else g.skip.photo = true;
}

// 栞神社の初詣。状態は STATES の表に書く：title（鳥居の前のしおり）→ walk（境内を歩く）⇄ rite（お作法・おみくじ・写真）。
// お作法の中身は rites/ に 1 つずつ。どれも「g を受け取るジェネレーター」で、Script が 1 コマずつ進める。
import * as THREE from 'three';
import { clamp, damp } from '../core/math.js';
import { events } from '../core/events.js';
import { createStore } from '../core/save.js';
import { asset } from '../core/assets.js';
import { t, getLang } from '../core/i18n.js';
import { lights } from '../world/shrine.js';
import { buildPrecinct, PLACES, freeAt, gapAt, floorAt } from '../world/precinct.js';
import { loadFigure } from '../shiori/figure.js';
import { loadCast } from '../cast/Cast.js';
import { Crowd } from '../cast/Crowd.js';
import { linesOf, voiceOf } from '../cast/roster.js';
import { aboutHtml, fillAbout } from '../ui/about.js';
import { reportText, copyText } from '../agent/report.js';
import { slowScript } from '../core/pace.js';
import { Player } from './Player.js';
import { Script } from './Script.js';
import { Fx } from './Fx.js';
import { torii } from './rites/torii.js';
import { temizu } from './rites/temizu.js';
import { haiden } from './rites/haiden.js';
import { omikuji, showPaper, savePaper } from './rites/omikuji.js';
import { ema, makeEma, hangAt } from './rites/ema.js';
import { photo } from './rites/photo.js';
import { Attendant } from '../cast/Attendant.js';

const D = Math.PI / 180;
export const SUN = new THREE.Vector3(0.42, 0.36, 0.83).normalize();
export const STATES = {
  title: { title: true, input: 'menu', music: 'title' },
  walk: { hud: true, touch: true, input: 'play', music: 'walk' },
  rite: { hud: true, input: 'actions', music: 'walk' },
  paused: { input: 'menu', modal: 'pause', duck: true },
};
// 行き先：marker は札を出す所、zone はさわれる範囲 [x0, y0, z0, x1, y1, z1]、rite は着いてから始まる所作
export const SPOTS = {
  torii: { marker: [0, 3.0, 8.5], place: PLACES.torii },
  temizu: { marker: [7.7, 3.55, 1.6], place: PLACES.temizu, zone: [5.9, 0, -0.9, 9.8, 3.6, 4.1] },
  haiden: { marker: [0, 4.3, -15.2], place: PLACES.haiden, zone: [-6.5, 0, -25, 6.5, 8, -14.6] },
  juyosho: { marker: [-7.5, 3.15, -1.44], place: PLACES.juyosho, zone: [-10.8, 0, -4.8, -7.1, 4, 1.2] },
  ema: { marker: [-7.9, 2.6, 6.2], place: PLACES.ema, zone: [-8.5, 0, 4.5, -7.4, 2.6, 7.9] },
  photo: { marker: [0, 2.3, -9.7], place: PLACES.photo },
};
const near = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));

export class Game {
  constructor({ renderer, input, audio, screens, touch, guide }) {
    Object.assign(this, { renderer, input, audio, screens, touch, guide });
    this.save = createStore('hatsumoude.save', { done: {}, fortune: null, ema: null, visits: 0 }, 1);
    this.time = 0; this.state = 'title'; this.before = 'walk'; this.done = {}; this.skip = {}; this.just = null; this.shown = '';
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xf4dcc0, 30, 210);
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.06, 700);
    this.script = new Script();
    this.lid = 0; this.lidTo = 0; this.lidRate = 2.6;
    this.shotCam = null;                                                      // 三人称のカメラ：(dt) => { from, to, fov }
    this.press = false; this.tap = null; this.drag = { x: 0, y: 0 }; this.ptr = new Map();
    this.frame = 0; this.asked = this.turnAt = -9; this.holdT = this.heldT = 0;
    this.fade = this.fadeTo = 0; this.fadeRate = 2; this.bars = this.barsTo = 0;
    this.flash = 0; this.blinkT = 2.4; this.blink = 0;
    this.pointer(renderer.domElement);
  }

  async init() {
    const { scene, renderer, camera } = this;
    renderer.setScene(scene, camera);
    renderer.setLook({ exposure: 1, bloomStrength: 0.22, bloomRadius: 0.7, bloomThreshold: 0.92, vignette: 0.16, saturation: 1.04, contrast: 1.02 });
    const small = Math.min(innerWidth, innerHeight) < 500;
    const [figure, cast] = await Promise.all([loadFigure(asset('shiori/shiori.glb'), { haregi: true }), loadCast(asset('cast/')), Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 2500))])]);
    this.world = buildPrecinct(scene, SUN);
    this.light = lights(scene, SUN);
    renderer.onQuality = (p) => { const s = this.light.dir.shadow; s.mapSize.set(p.shadowSize, p.shadowSize); s.map?.dispose(); s.map = null; };
    renderer.onQuality(renderer.preset);
    this.figure = figure; scene.add(figure.group);
    this.player = new Player(figure, camera, { detail: small ? 0.5 : 1, lite: slowScript() });
    this.world.lite = slowScript();
    this.crowd = new Crowd(scene, cast);
    this.crowd.onMeet = (p) => this.greet(p);
    this.attendant = new Attendant(scene, cast);
    this.pose = POSE;
    this.modals();
    // 前に結んだおみくじ・掛けた絵馬
    const S = this.save.data; if (S.fortune?.tied) this.world.knots.userData.mine.visible = true;
    if (S.ema?.text) { const e = (this.myEma = makeEma(S.ema)); e.position.copy(hangAt(this.world.ema)); e.rotation.y = Math.PI / 2; scene.add(e); }
    this.fx = new Fx(scene);
    this.player.walker.onStep = (s, k) => { if (this.state !== 'title') this.audio.sfx(this.ground() === 'gravel' ? 'step_gravel' : 'step_stone', { vel: 0.35 + 0.5 * k, pan: s === 'L' ? -0.15 : 0.15 }); };
    this.reset();
    this.setState('title');
  }

  /** 作品の画面：おみくじの紙、絵馬を書く、写真 */
  modals() {
    const s = this.screens, b = (act, key, cls = '') => `<button data-act="${act}" class="${cls}" data-i18n="${key}">${t(key)}</button>`;
    // 下に小さく説明の付いたボタン（key.note。読み上げの名前は key.aria）
    const b2 = (act, key, cls = '') => `<button data-act="${act}" class="${cls}" data-i18n-aria="${key}.aria" aria-label="${t(key + '.aria')}"><span data-i18n="${key}">${t(key)}</span><small data-i18n="${key}.note">${t(key + '.note')}</small></button>`;
    s.addModal('kuji', `<section id="m-kuji" class="modal hidden"><div class="card kuji"><div class="paper"></div><div class="gloss hidden"></div><div class="btns">${b2('kuji.keep', 'kuji.keep', 'main')}${b2('kuji.tie', 'kuji.tie')}${b2('kuji.save', 'kuji.save')}${b('back', 'ui.close')}</div></div></section>`);
    { const m = s.modals.kuji, fit = () => m.style.setProperty('--below', `${m.querySelector('.btns').offsetHeight + (m.querySelector('.gloss').offsetHeight || -12) + 24}px`), R = new ResizeObserver(fit); R.observe(m.querySelector('.btns')); R.observe(m.querySelector('.gloss')); }
    s.addModal('ema', `<section id="m-ema" class="modal hidden"><div class="card ema"><h2 data-i18n="ema.title">${t('ema.title')}</h2><canvas class="view" width="384" height="272"></canvas><textarea rows="2" maxlength="40" data-i18n-placeholder="ema.ph" placeholder="${t('ema.ph')}"></textarea><input type="text" maxlength="12" data-i18n-placeholder="ema.name" placeholder="${t('ema.name')}"><p data-i18n="ema.hint">${t('ema.hint')}</p><div class="btns">${b('ema.write', 'ema.write', 'main')}${b('ema.cancel', 'ema.cancel')}</div></div></section>`);
    s.addModal('about', aboutHtml());
    s.addModal('report', `<section id="m-report" class="modal hidden"><div class="card report" data-scroll><h2 data-i18n="report.title">${t('report.title')}</h2><pre class="text"></pre><p data-i18n="report.hint">${t('report.hint')}</p><div class="btns"><button data-act="report.copy" class="main" data-i18n="agent.copy.short">${t('agent.copy.short')}</button>${b('back', 'ui.close')}</div></div></section>`);
    s.addModal('agent', `<section id="m-agent" class="modal hidden"><div class="card agent" data-scroll><h2 data-i18n="agent.title">${t('agent.title')}</h2>${['lead', 'daisan', 'how1', 'how2', 'how3', 'safe'].map((k) => `<p class="${k}" data-i18n="agent.${k}">${t('agent.' + k)}</p>`).join('')}<a href="./llms.txt" target="_blank" rel="noopener" data-i18n="agent.link">${t('agent.link')}</a><h3 data-i18n="agent.ask">${t('agent.ask')}</h3><textarea class="ask" rows="3" readonly></textarea><div class="btns">${b('agent.copy', 'agent.copy', 'main')}${b('back', 'ui.close')}</div></div></section>`);
    s.addModal('photo', `<section id="m-photo" class="modal hidden"><div class="card photo"><div class="print"></div><div class="btns">${b2('photo.save', 'kuji.save', 'main')}${b('photo.again', 'photo.again')}${b('photo.end', 'photo.end')}</div></div></section>`);
  }
  /** 画面のボタン（Screens が知らないもの） */
  onAction(act, el) {
    if (act === 'fortune') { const f = this.save.data.fortune; if (f) showPaper(this, f.n, { own: true }); return; }
    if (act === 'leave') { this.resume(); this.leave(); return; }
    if (act === 'about') { fillAbout(this.screens.modals.about); this.screens.open('about'); return; }
    if (act === 'report.copy') { const p = this.screens.modals.report.querySelector('.text'); copyText(p.textContent, p).then((ok) => { el.textContent = t(ok ? 'agent.copied' : 'agent.copyFail'); }); return; }
    if (act === 'agent') { const u = location.href.split(/[?#]/)[0], a = this.screens.modals.agent.querySelector('.ask'); a.value = t('agent.request', { url: `${u}?lang=${getLang()}`, llms: new URL('llms.txt', u).href }); this.screens.open('agent'); a.style.height = 'auto'; a.style.height = `${a.scrollHeight + 2}px`; return; }
    if (act === 'agent.copy') { this.copyAsk(el); return; }
    if (this.choose) this.pick(act); else if (act === 'kuji.save') savePaper(this, +el.closest('[data-n]').dataset.n);
  }
  /** お参りのまとめを、画面で読む（JavaScript を動かせない AI エージェントも、ここから写せる） */
  openReport() {
    const d = this.save.data; this.screens.modals.report.querySelector('.text').textContent = reportText({ visitor: this.visitor || (this.done.ema && d.ema?.name) || '', done: this.done, coin: this.offered ? t('coin.' + this.offered) : '', fortune: d.fortune, ema: d.ema }); this.screens.open('report'); this.audio.sfx('paper');
  }
  /** AI に代参を頼む文を、コピーする */
  async copyAsk(b) {
    const a = this.screens.modals.agent.querySelector('.ask'), ok = await copyText(a.value, a);
    b.textContent = t(ok ? 'agent.copied' : 'agent.copyFail'); setTimeout(() => { b.textContent = t('agent.copy'); }, 2600);
  }
  /** 選んだ（お賽銭・写真・紙のボタン）。押したぶんは、次の所作に持ちこさない */
  pick(v) { this.pressT = 0; this.choose?.(v); }
  /** いまの眺めを、絵にする */
  capture() {
    const R = this.renderer, was = R.pixelRatio, f = this.flash, c = R.domElement, o = document.createElement('canvas');
    R.setScale(R.maxPixelRatio); this.flash = 0; this.render(0);   // 写真は、ふだんの細かさによらず、いちばん細かく
    o.width = c.width; o.height = c.height; o.getContext('2d').drawImage(c, 0, 0); this.flash = f; R.setScale(was); return o;
  }

  reset() {
    this.script.stop(); this.guide.hush(); this.guide.card(null); this.guide.choices(null); this.guide.toast(null); this.guide.agent(null); this.waving = 0; this.offered = 0;
    this.done = {}; this.skip = {}; this.just = null; for (const s of ['torii', 'temizu', 'saisen', 'suzu', 'hairei', 'omikuji', 'photo']) this.guide.stamp(s, false);
    this.crowd.release(); this.crowd.hush = false; this.crowd.keep();
    this.lid = this.lidTo = 0; this.shotCam = null; this.fade = this.fadeTo = 0; this.bars = this.barsTo = 0; this.calm(false);
  }
  /** 音楽と案内を、静かにする */
  calm(on) { this.quiet = on; this.guide.el.classList.toggle('calm', on); if (this.state === 'rite' || this.state === 'walk') this.audio.music(on ? 'calm' : 'walk'); }

  /** 状態を変える。画面・案内・タッチ・入力・曲の出し入れは、STATES の表と、ここだけで行う */
  setState(s) {
    const S = STATES[s];
    if (!S) throw new Error('状態がありません: ' + s);
    const prev = this.state; this.state = s;
    this.screens.showTitle(!!S.title);
    this.guide.show(!!S.hud || s === 'paused');
    this.touch.setVisible(!!S.touch);
    this.input.mode = S.input || 'menu';
    if (!S.modal) this.screens.closeAll(); else if (!this.screens.isOpen(S.modal)) this.screens.open(S.modal);
    if (S.music) this.audio.music(this.quiet && S.music === 'walk' ? 'calm' : S.music);
    this.audio.duck(!!S.duck);
    this.press = false; this.tap = null; this.pressT = 0; this.holdT = 0;
    this[`enter_${s}`]?.(prev);
    if (prev !== s) events.emit('state', { from: prev, to: s });
  }
  enter_title() {
    this.screens.title.querySelector('.fortune').classList.toggle('hidden', !this.save.data.fortune);
    const p = this.player; p.first = false; this.girlView(true); this.crowd.hush = true; this.crowd.keep(9.4); this.titleT = 0; this.stand();
  }
  /** タイトルの立ち位置（横長・縦長で変わる） */
  stand() { const p = this.player, g = p.girl, tall = (this.tallTitle = innerWidth < innerHeight); if (tall) p.place(-0.46, 11.7, 4); else p.place(0.66, 12.7, -12); g.take('rest'); g.look = tall ? [-2, 2] : [-3, -8]; g.settle(); }
  enter_walk(prev) { this.crowd.hush = false; this.grace = 0.25; this.player.aim = null; this.guide.card(null); if (prev === 'rite') this.just = this.nearby(); this.suggest(); }
  enter_paused(prev) { this.before = prev === 'paused' ? this.before : prev; this.screens.modals.pause.querySelector('[data-act="leave"]').classList.toggle('hidden', this.before !== 'rite' || this.script.name === 'opening'); this.audio.sfx('pause'); }
  pause() { if (this.state === 'walk' || this.state === 'rite') this.setState('paused'); }
  resume() { if (this.state === 'paused') this.setState(this.before); }

  /** お参りを始める。opts.at：途中から（確かめ用）、opts.done：済んだことにするもの */
  start(opts = {}) {
    this.reset();
    for (const k of opts.done || []) this.finish(k, true);
    this.save.data.visits++; this.save.save();
    if (opts.at) { this.firstPerson(); const P = PLACES[opts.at] || PLACES.start; this.player.place(P.at[0], P.at[1], P.turn); this.just = opts.here ? null : this.nearby(); if (opts.rite) this.rite(opts.rite); else this.setState('walk'); return; }
    const self = this;
    this.setState('rite');
    this.screens.showTitle(false);
    this.script.run((function* () { yield* self.shut(); self.firstPerson(); self.player.place(...PLACES.torii.at, 180, { pitch: -6 }); yield 0.15; self.lidTo = 0; yield 0.4; yield* torii(self, { here: true }); self.setState('walk'); })(), 'opening');
  }

  // ---- 所作から使うもの
  *shut(rate = 2.6) { this.lidRate = rate; this.lidTo = 1; yield () => this.lid >= 1; }
  *open(rate = 2.2) { this.lidRate = rate; this.lidTo = 0; yield () => this.lid <= 0; }
  /** 押された？（動きの途中で早めに押したぶんも、0.45 秒は覚えている。読むと消える） */
  get go() { this.asked = this.frame; const v = this.pressT > 0; this.pressT = 0; if (v) this.turnAt = this.frame; return v; }
  get held() { return this.holdT > 0 || this.input.down('act') || [...this.ptr.values()].some((p) => p.down); }
  /** ひと区切りついて、人（か AI）が押すのを待っている？ */
  get settled() {
    if (this.state === 'walk') return !this.player.path || !!this.player.path.done;
    return this.state !== 'rite' || this.waiting || this.guide.choosing || !!(this.choose && this.screens.top);
  }
  /** 画面が、暗転かまぶたで隠れている？ */
  get covered() { return this.fade > 0.98 || this.lid > 0.98; }
  /** まだ動いている途中？ */
  get busy() { return this.pressed || !!this.tap || !this.settled; }
  /** 所作が、次に押されるのを待っている？（いま押されたばかりのコマと、長押しの札を押しているあいだは、数えない） */
  get waiting() { return this.asked >= this.frame - 1 && this.asked > this.turnAt && !(this.guide.now?.hold && this.held); }
  sfx(name, p) { this.audio.sfx(name, p); }
  card(c) { if (c) this.holdT = 0; this.guide.card(c); }
  /** そこまで歩いて、向きをそろえる */
  *walkTo(place, o = {}) { const a = this.player.go(place.at, { yaw: place.turn, ...o }); yield () => a.done; this.player.halt(); }
  /** おじぎを 1 回。押しているあいだ深く、はなすと起きる */
  *bowOnce(deg, { stay = 0.32, wait = true } = {}) {
    const p = this.player;
    if (wait) yield () => this.go;
    this.sfx('cloth', { vel: 0.8 }); p.bowTo = deg;
    yield () => p.bow > deg * 0.94;
    let s = 0; yield (dt) => (s += dt) > stay && !this.held;
    p.bowTo = 0; this.sfx('cloth', { vel: 0.5 });
    yield () => p.bow < deg * 0.10 + 0.6;
  }
  finish(id, silent = false) { this.done[id] = true; this.guide.stamp(id); if (!silent) { this.sfx('stamp'); } this.save.data.done[id] = true; this.save.save(); }
  /** 一人称にする（頭を消す） */
  firstPerson() { const p = this.player; p.first = true; this.girlView(false); this.shotCam = null; p.girl.lid = 0; p.girl.look = [0, 0]; p.fov = 66; }
  girlView(on) { this.player.girl.hide = !on; }
  /** 所作を始める */
  rite(name) {
    const R = RITES[name]; if (!R) return;
    const self = this;
    this.setState('rite'); this.player.halt(); this.crowd.hush = true; this.card(null);
    if (this.waving > 0) { this.waving = 0; this.player.girl.take('rest'); }
    this.script.run((function* () { try { yield* R(self); } finally { self.tidy(); } self.setState('walk'); })(), name);
  }
  /** 所作を途中でやめる（札の ×） */
  /** いまの所作をやめる。歩いているときは、次のおすすめ（絵馬・写真）をとばす */
  leave() { if (this.state === 'walk') { if (this.guide.now?.skip) { this.skip[this.suggestion()] = true; this.sfx('ui_back'); this.suggest(); } return; } if (this.state !== 'rite' || !this.script.name || this.script.name === 'opening') return; if (this.script.name === 'ema' || this.script.name === 'photo') this.skip[this.script.name] = true; this.sfx('ui_back'); this.script.stop(); this.lidTo = 0; this.fadeTo = 0; this.barsTo = 0; this.calm(false); this.firstPerson(); this.player.girl.take('rest'); this.crowd.release(); this.setState('walk'); }
  tidy() { const p = this.player; p.aim = null; p.bowTo = 0; p.girl.rate = 9; this.guide.card(null); this.guide.choices(null); const c = this.cleanup; this.cleanup = null; c?.(); this.choose = null; }
  visit(id) { if (this.state !== 'walk' || !SPOTS[id]) return; this.sfx('ui_ok'); this.player.halt(); this.rite(id); }

  /** 次に行く所。絵馬と写真は、やめておいたら、もうすすめない（自分で行けば、できる） */
  suggestion() { const d = this.done, k = this.skip; return !d.torii ? 'torii' : !d.temizu ? 'temizu' : !d.hairei ? 'haiden' : !d.omikuji ? 'juyosho' : !d.ema && !k.ema ? 'ema' : !d.photo && !k.photo ? 'photo' : null; }
  /** いま居る所のお作法。おえたばかりの所は、いちど離れるまで数えない */
  get here() { const n = this.nearby(); return n !== this.just ? n : null; }
  /** 札のボタンと、スペースキー・A ボタンの行き先。札に書いてあることと、いつも同じ */
  get target() { return this.here || this.suggestion(); }
  suggest() {
    const n = this.suggestion(), d = this.done;
    this.guide.next(n === 'haiden' ? (!d.saisen ? 'saisen' : !d.suzu ? 'suzu' : 'hairei') : n === 'juyosho' ? 'omikuji' : n);
    const h = this.here; this.shown = this.target;
    if (h) this.card({ key: 'here.' + h, act: 'act.here' }); else if (n) this.card({ key: 'go.' + n, act: 'act.go', skip: n === 'ema' || n === 'photo' }); else this.card({ key: 'go.free', act: 'act.report' });
  }

  greet(p) {
    const L = linesOf(p.who), k = (p.turnOf = (p.turnOf ?? p.i) + 1) % L.length;
    this.guide.say(p, L[k], 3.2);
    this.sfx('chirp', { who: voiceOf(p.who), pos: p.g.root.position, minGap: 0 });
  }

  ground() { const { x, z } = this.player; return Math.abs(x) < 2.3 || (x > 2.3 && x < 9.4 && z > 0.5 && z < 2.7) || (x < -2.3 && x > -7.3 && z < -0.4 && z > -2.6) || (x < -5.4 && x > -7.3 && z < 7.6 && z > -4.4) || floorAt(x, z) > 0.09 ? 'stone' : 'gravel'; }

  // ---- 画面をさわる
  pointer(dom) {
    const down = (e) => { if (e.button > 0) return; this.ptrT = performance.now(); this.ptr.set(e.pointerId, { down: true, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), far: 0, from: this.state, card: this.guide.onCard(e.clientX, e.clientY) }); this.pressed = true; };
    dom.addEventListener('pointerdown', down); this.guide.doEl.addEventListener('pointerdown', down);
    dom.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') dom.style.cursor = this.state === 'walk' && this.guide.now?.act && this.guide.onCard(e.clientX, e.clientY) ? 'pointer' : ''; });
    addEventListener('pointermove', (e) => { const p = this.ptr.get(e.pointerId); if (!p) return; this.drag.x += e.clientX - p.x; this.drag.y += e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.far = Math.max(p.far, Math.hypot(p.x - p.sx, p.y - p.sy)); });
    const up = (e) => { const p = this.ptr.get(e.pointerId); if (!p) return; this.ptr.delete(e.pointerId); if (e.type !== 'pointerup' || p.from !== this.state) return; if (p.card) { if (this.guide.onCard(e.clientX, e.clientY)) this.tap = { card: true }; } else if (p.far < 12 && performance.now() - p.t < 380) this.tap = { x: e.clientX, y: e.clientY }; };
    addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', () => this.ptr.clear());
  }
  /** 札のボタンを、指もマウスもキーも使わずに押す（読み上げの道具、AI エージェント）。hold：長押しの所で、押しつづける秒 */
  act(hold = 6) {
    if (this.state === 'walk') this.tap = { card: true };
    else if (this.state === 'rite') { this.pressed = true; if (this.guide.now?.hold) this.holdT = hold; }
  }
  /** 景色の点 → 画面の場所 */
  project = (pos) => { const v = (this._v ||= new THREE.Vector3()).set(pos[0], pos[1], pos[2]).applyMatrix4(this.camera.matrixWorldInverse), behind = v.z > -0.1; v.applyMatrix4(this.camera.projectionMatrix); return { x: ((behind ? -v.x : v.x) * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight, behind }; };
  tapped({ x, y }) {
    // だれかをさわった？
    let hit = null, best = Infinity;
    for (const p of this.crowd.list) { const a = this.project([p.x, p.y + p.tall * 0.5, p.z]), d = Math.hypot(p.x - this.player.x, p.z - this.player.z); if (a.behind || d > 14) continue; const r = Math.max(26, (p.tall * 0.62 * innerHeight) / (2 * Math.tan((this.camera.fov * D) / 2) * d)); if (Math.hypot(a.x - x, a.y - y) < r && d < best) { best = d; hit = p; } }
    const ray = new THREE.Ray(); const o = this.camera.position, v = new THREE.Vector3((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(this.camera).sub(o).normalize(); ray.set(o, v);
    let zone = null, zd = Infinity; const q = new THREE.Vector3(), B = new THREE.Box3();
    for (const [id, s] of Object.entries(SPOTS)) { if (!s.zone) continue; B.min.set(...s.zone.slice(0, 3)); B.max.set(...s.zone.slice(3)); if (ray.intersectBox(B, q)) { const d = q.distanceTo(o); if (d < zd) { zd = d; zone = id; } } }
    if (hit && best < zd + 0.8) { this.crowd.poke(hit); this.greet(hit); this.wave(); return; }
    const g = v.y < -0.02 ? (o.y - 0.03) / -v.y : Infinity;
    if (zone && zd < g + 0.2) { this.visit(zone); return; }
    if (g < 34) { const px = o.x + v.x * g, pz = o.z + v.z * g; if (Math.abs(px) < 12.2 && pz > -15 && pz < 17) { const to = freeAt(px, pz); this.player.go(to); this.fx.star([to[0], floorAt(...to) + 0.05, to[1]], 5, { r: 0.16, color: 0xffffff, size: 0.02, up: 0.25 }); this.sfx('ui_move'); } }
  }
  /** 手をふる（一人称） */
  wave(sec = 1.5) { this.waving = sec; this.waveT = 0; }

  // ---- 進める
  step(dt) {
    const input = this.input;
    input.update(dt);
    this.time += dt; this.frame++; this.holdT = Math.max(0, this.holdT - dt);
    this.press = (this.pressed || input.pressed('act')) && !(this.grace > 0); this.pressed = false; this.grace = Math.max(0, (this.grace || 0) - dt);
    // 長押しの札を、ちょんと押しただけなら、そのまま続ける（長く押すのがむずかしい人や、クリックしかできない AI エージェントのため）
    if (input.down('act') || [...this.ptr.values()].some((p) => p.down)) this.heldT += dt;
    else { if ((this.press || (this.heldT > 0 && this.heldT < 0.3)) && this.state === 'rite' && this.guide.now?.hold) this.holdT = Math.max(this.holdT, 4); this.heldT = 0; }
    this.pressT = this.press ? 0.45 : Math.max(0, (this.pressT || 0) - dt);
    this[`update_${this.state}`]?.(dt);
    this.updateWorld(dt);
    this.audio.listen(this.camera);
    this.audio.tick(dt);
    this.press = false; this.tap = null; this.drag.x = this.drag.y = 0;
    input.endFrame();
  }

  update_title(dt) {
    if (this.input.menu.back && this.screens.back()) this.audio.sfx('ui_back');
    this.titleT += dt; if (this.tallTitle !== innerWidth < innerHeight) this.stand();
    this.player.step(dt);
  }
  update_paused() {
    if (!this.screens.isOpen('pause')) { this.resume(); return; }
    const i = this.input;
    if (i.menu.back || i.menu.start || i.pressed('pause')) { if (this.screens.top !== this.screens.modals.pause) { this.screens.back(); this.audio.sfx('ui_back'); } else this.resume(); }
  }
  update_walk(dt) {
    const { input, player: p } = this;
    if (this.screens.top) { if (input.menu.back || input.menu.start || input.pressed('pause')) { this.screens.back(); this.audio.sfx('ui_back'); } p.step(dt); return; }   // まとめを読んでいるあいだ
    if (input.pressed('pause') || input.menu.start) { this.pause(); return; }
    if (input.move.x || input.move.y) p.halt();
    if (this.just && this.nearby() !== this.just) this.just = null;
    if (this.target !== this.shown) this.suggest();
    if (this.tap?.card) { if (this.target) this.visit(this.target); else this.openReport(); } else if (this.tap) this.tapped(this.tap);   // 札（「歩いていく」）を押したら、次の所へ。それ以外は、景色をさわった
    if (this.state !== 'walk') return;
    // スペース・A も、札のボタンと同じ
    if (input.pressed('act') && !(this.grace > 0)) { if (this.target) this.visit(this.target); else this.openReport(); return; }
    if (this.waving > 0) { this.waving -= dt; this.waveT += dt; const g = p.girl; for (const s of 'LR') g.want[s] = POSE.wave(s, { t: this.waveT, fp: true }); if (this.waving <= 0) g.take('rest'); }
    p.step(dt, { move: input.move, look: input.look });
  }
  nearby() { const { x, z } = this.player; let b = null, m = 1.5; for (const [id, s] of Object.entries(SPOTS)) { if ((id === 'torii' && this.done.torii) || (id === 'photo' && !this.done.hairei)) continue; const d = Math.hypot(s.place.at[0] - x, s.place.at[1] - z); if (d < m) { m = d; b = id; } } return b; }
  update_rite(dt) {
    if (this.input.pressed('pause') || this.input.menu.start) { this.pause(); return; }
    this.script.step(dt);
    if (this.state === 'rite') this.player.step(dt);
  }

  updateWorld(dt) {
    const { player: p, world, crowd, camera } = this, g = p.girl;
    world.update(this.time, dt); this.attendant.update(this.time, dt);
    const f = this._f ||= new THREE.Vector3(); camera.getWorldDirection(f);
    if (this.state !== 'paused') crowd.update(dt, { x: p.x, z: p.z, sees: (q) => { const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1; return (dx * f.x + dz * f.z) / d > 0.80; } });
    this.fx.update(dt, camera);
    this.props?.(dt);
    // まばたき（三人称のときだけ見える）
    if (!p.first && !this.sleep) { this.blinkT -= dt; if (this.blinkT < 0) { this.blinkT = 1.8 + ((this.time * 7.3) % 3.4); this.blink = 0.16; } this.blink = Math.max(0, this.blink - dt); g.lid = near(g.lid, this.blink > 0 ? 1 : 0, 34, dt); }
    // まぶた
    if (this.lid !== this.lidTo) this.lid = this.lid < this.lidTo ? Math.min(this.lidTo, this.lid + dt * this.lidRate) : Math.max(this.lidTo, this.lid - dt * this.lidRate);
    this.guide.lids(this.lid);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.fade += clamp(this.fadeTo - this.fade, -this.fadeRate * dt, this.fadeRate * dt); this.bars = damp(this.bars, this.barsTo, 3, dt);
    this.aim(dt); this.sounds(dt);
    // 札とふきだし
    if (this.state === 'walk') { const n = this.suggestion(), d = this.done; this.guide.places(Object.entries(SPOTS).filter(([id, s]) => (id === 'torii' ? !d.torii : id === 'photo' ? d.hairei : d.torii || id === n) && Math.hypot(s.place.at[0] - p.x, s.place.at[1] - p.z) > 1.8).map(([id, s]) => ({ id, pos: s.marker, next: id === n, done: id === 'juyosho' ? d.omikuji : id === 'haiden' ? d.hairei : d[id], far: Math.hypot(s.place.at[0] - p.x, s.place.at[1] - p.z) })), this.project); }
    else this.guide.places([], this.project);
    this.guide.update(dt, this.project);
  }

  /** 境内の音：人のざわめきと、手水舎の水は、いる所で変わる。鳥の声、遠くの鈴も、ときどき */
  sounds(dt) {
    if ((this.ambT = (this.ambT || 0) - dt) < 0) { this.ambT = 0.3; const c = this.camera.position, d = Math.hypot(c.x - 7.7, c.z - 1.6), q = this.quiet ? 0.15 : 1; this.audio.setAmbience({ wind: 0.5, people: (this.state === 'title' ? 0.45 : 0.8) * q, water: Math.min(1, Math.max(0, 1 - (d - 0.8) / 9)) ** 2 * q }); }
    if ((this.birdT = (this.birdT ?? 2) - dt) < 0) { this.birdT = 3.5 + Math.random() * 6; const s = Math.random() < 0.5 ? -1 : 1; this.audio.sfx('chirp', { who: 'bird', pos: { x: s * (9 + Math.random() * 8), y: 7, z: -14 + Math.random() * 24 }, minGap: 0 }); }
    if ((this.farT = (this.farT ?? 14) - dt) < 0) { this.farT = 20 + Math.random() * 20; if (this.state === 'walk') this.audio.sfx('bell', { vel: 0.4, pos: { x: 0, y: 3, z: -15 } }); }
  }

  /** カメラと、影を落とす明かり */
  aim(dt) {
    const { camera: c, player: p } = this;
    c.aspect = innerWidth / Math.max(1, innerHeight);
    let cx = p.x, cz = p.z;
    if (this.state === 'title' && !this.shotCam) this.shot(this.titleCam(this.titleT || 0));
    else if (this.shotCam) this.shot(this.shotCam(dt));
    else p.see(dt);
    if (!p.first) { cx = c.position.x; cz = c.position.z; }
    // 影の範囲は、いる所を追う。影のふちが泳がないように、影の絵の 1 マスの倍数で、2 m ほどずつ動かす（動かない物の影の写しが、長くもつように：ShadowCache）
    const L = this.light.dir, S = L.shadow, w = Math.round((2 * S.mapSize.x) / (S.camera.right - S.camera.left)) * ((S.camera.right - S.camera.left) / S.mapSize.x), f = this._f ||= new THREE.Vector3(); c.getWorldDirection(f);
    const u = (this._u ||= new THREE.Vector3(0, 1, 0).cross(SUN).normalize()), v = (this._w ||= SUN.clone().cross(u)), T = (this._t ||= new THREE.Vector3()).set(cx + f.x * 9, 0, cz + f.z * 9);
    const a = Math.round(T.dot(u) / w) * w, b = Math.round(T.dot(v) / w) * w, k = Math.round(T.dot(SUN) / 4) * 4;
    L.target.position.set(0, 0, 0).addScaledVector(u, a).addScaledVector(v, b).addScaledVector(SUN, k); L.position.copy(L.target.position).addScaledVector(SUN, 60); L.target.updateMatrixWorld(); L.updateMatrixWorld();
  }
  shot({ from, to, fov, roll = 0 }) {
    const c = this.camera, tall = c.aspect < 1; c.rotation.order = 'YXZ';
    c.position.set(...from); c.up.set(0, 1, 0); c.lookAt(...to); if (roll) c.rotateZ(roll * D);
    c.fov = tall ? Math.min(fov * 1.25, 84) : fov; c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  titleCam(time) {
    const tall = this.camera.aspect < 1, s = Math.sin(time * 0.16);
    return tall ? { from: [-0.40 + 0.06 * s, 1.14, 14.75], to: [-0.66, 1.80, 9.5], fov: 44 } : { from: [-0.45 + 0.12 * s, 0.98, 15.7], to: [-0.18, 1.72, 9.0], fov: 50 };
  }

  render(dt) {
    const r = this.renderer;
    this.figure?.light(SUN, this.camera, r.renderer.domElement.height, 1.5 * Math.min(devicePixelRatio, 2));
    r.setFx({ flash: this.flash, fade: this.fade, fadeColor: 0x2a1a1c, bars: this.bars });
    r.render(dt);
  }

  snapshot() {
    const p = this.player;
    return { state: this.state, rite: this.script.name, done: Object.keys(this.done), at: p ? [+p.x.toFixed(2), +p.z.toFixed(2)] : null, yaw: p ? +p.yaw.toFixed(1) : 0, pitch: p ? +p.pitch.toFixed(1) : 0, card: this.guide.now?.key || null, lid: +this.lid.toFixed(2) };
  }
}
import { POSES as POSE } from '../shiori/poses.js';
export const RITES = { torii, temizu, haiden, juyosho: omikuji, ema, photo };
export { gapAt };

// タイトル・一時停止・設定・あそびかたの画面。上に重なる画面（モーダル）は積み重ねで管理し、
// いちばん上の画面を MenuNav が操作する。文言はすべて i18n のキー（data-i18n）で書く。
//
//   const screens = new Screens(uiRoot, { onStart, onResume, onRetry, onToTitle, onSettings });
//   screens.showTitle(true)  screens.open('pause')  screens.back()  screens.current()
//   screens.addModal('report', html)   作品の画面を足す（<section id="m-report" class="modal hidden">…）。
//                                      中の data-act のボタンのうち、ここで知らないものは cb.onAction(act, el) に届く。
//                                      ゲームの状態（STATES の modal）が持つ画面なら、閉じるボタンを data-act="back" にしない（back() の注意）
import { t, applyDom, onLangChange, LANGS } from '../core/i18n.js';
import { settings, overrides, QUALITIES, TONES, PAD_TYPES } from '../core/settings.js';
import { refreshIn } from './glyphs.js';
import { hasFans } from './about.js';

// 版表記。中身はビルド時に vite.config.js が埋める。?debug のときは時刻とハッシュも足す
const B = __BUILD__;
const BUILD_FULL = [`v${B.version}`, `${B.date} ${B.time}`, B.hash].filter(Boolean).join(' · ');
const BUILD_LINE = overrides.debug ? BUILD_FULL : `v${B.version} · ${B.date}`;

const opt = (v, key) => `<option value="${v}" data-i18n="${key}">${t(key)}</option>`;
const slider = (k) => `<label class="row"><span data-i18n="settings.${k}">${t('settings.' + k)}</span>
  <input type="range" min="0" max="100" step="5" data-vol="${k}" value="${Math.round(settings.volume[k] * 100)}"></label>`;

export class Screens {
  constructor(root, cb) {
    this.cb = cb;
    this.root = root;
    this.stack = [];
    root.insertAdjacentHTML('beforeend', `
<section id="title" class="screen hidden">
  <h1 aria-label="${t('game.title')}"><span class="name" data-i18n="game.name">${t('game.name')}</span><span class="sub" data-i18n="game.sub">${t('game.sub')}</span></h1>
  <div class="side">
  <p class="tagline" data-i18n="game.tagline">${t('game.tagline')}</p>
  <div class="menu">
    <button data-act="start" class="main" data-i18n="title.start">${t('title.start')}</button>
    <button data-act="fortune" class="sub fortune hidden" data-i18n="title.fortune">${t('title.fortune')}</button>
    <button data-act="howto" class="sub" data-i18n="title.howto">${t('title.howto')}</button>
    <button data-act="settings" class="sub" data-i18n="title.settings">${t('title.settings')}</button>
    <div class="links"><button data-act="agent" class="txt" data-i18n="title.agent">${t('title.agent')}</button><button data-act="about" class="txt" data-i18n="title.about">${t('title.about')}</button></div>
  </div></div>
  <footer class="copyright">© 2027 たぬ${hasFans() ? `<span class="fan" data-i18n="title.fan">${t('title.fan')}</span>` : ''}<small class="build" title="${BUILD_FULL}">${BUILD_LINE}</small></footer>
</section>
<section id="m-pause" class="modal hidden"><div class="card">
  <h2 data-i18n="pause.title">${t('pause.title')}</h2>
  <button data-act="resume" data-i18n="pause.resume">${t('pause.resume')}</button>
  <button data-act="leave" class="hidden" data-i18n="act.leave">${t('act.leave')}</button>
  <button data-act="retry" data-i18n="pause.retry">${t('pause.retry')}</button>
  <button data-act="settings" data-i18n="title.settings">${t('title.settings')}</button>
  <button data-act="toTitle" data-i18n="pause.toTitle">${t('pause.toTitle')}</button>
</div></section>
<section id="m-settings" class="modal hidden"><div class="card">
  <h2 data-i18n="settings.title">${t('settings.title')}</h2>
  ${slider('master')}${slider('music')}${slider('sfx')}
  <label class="row"><span data-i18n="settings.tone">${t('settings.tone')}</span>
    <select data-set="tone">${TONES.map((q) => opt(q, 'settings.tone.' + q)).join('')}</select></label>
  <label class="row"><span data-i18n="settings.quality">${t('settings.quality')}</span>
    <select data-set="quality">${QUALITIES.map((q) => opt(q, 'settings.quality.' + q)).join('')}</select></label>
  <label class="row"><span data-i18n="settings.lang">${t('settings.lang')}</span>
    <select data-set="lang">${LANGS.map((l) => `<option value="${l.id}">${l.label}</option>`).join('')}</select></label>
  <label class="row"><span data-i18n="settings.pad">${t('settings.pad')}</span>
    <select data-set="padType">${PAD_TYPES.map((p) => opt(p, 'settings.pad.' + p)).join('')}</select></label>
  <button data-act="back" data-i18n="ui.back">${t('ui.back')}</button>
</div></section>
<section id="m-howto" class="modal hidden"><div class="card" data-scroll>
  <h2 data-i18n="howto.title">${t('howto.title')}</h2>
  <p data-i18n="howto.body">${t('howto.body')}</p>
  <dl class="keys">
    <dt data-glyph="act"></dt><dd data-i18n="howto.act">${t('howto.act')}</dd>
    <dt data-glyph="move"></dt><dd data-i18n="howto.move">${t('howto.move')}</dd>
    <dt data-glyph="look"></dt><dd data-i18n="howto.look">${t('howto.look')}</dd>
    <dt data-glyph="pause"></dt><dd data-i18n="howto.pause">${t('howto.pause')}</dd>
  </dl>
  <p data-i18n="howto.tap">${t('howto.tap')}</p>
  <button data-act="back" data-i18n="ui.back">${t('ui.back')}</button>
</div></section>`);
    this.title = root.querySelector('#title');
    this.modals = { pause: root.querySelector('#m-pause'), settings: root.querySelector('#m-settings'), howto: root.querySelector('#m-howto') };
    // 閉じている画面は、ページから外しておく（読み上げの道具や AI エージェントが、いま見えている物だけを読めるように）。end は、画面を置く場所の目印
    this.end = document.createComment('screens'); this.title.after(this.end); this.title.remove(); for (const m of Object.values(this.modals)) m.remove();

    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const act = b.dataset.act;
      cb.onClick?.(act);
      if (act === 'start') cb.onStart?.();
      else if (act === 'continue') cb.onContinue?.();
      else if (act === 'howto') this.open('howto');
      else if (act === 'settings') this.open('settings');
      else if (act === 'resume') cb.onResume?.();
      else if (act === 'retry') cb.onRetry?.();
      else if (act === 'toTitle') cb.onToTitle?.();
      else if (act === 'back') this.back();
      else cb.onAction?.(act, b);
    });
    const s = this.modals.settings;
    for (const r of s.querySelectorAll('[data-vol]')) {
      r.addEventListener('input', () => { settings.volume[r.dataset.vol] = +r.value / 100; cb.onSettings?.('volume'); });
    }
    for (const sel of s.querySelectorAll('[data-set]')) {
      sel.addEventListener('change', () => { settings[sel.dataset.set] = sel.value; cb.onSettings?.(sel.dataset.set); });
    }
    onLangChange(() => this._labelContinue());
  }

  /** 作品の画面を足す。html は <section id="m-名前" class="modal hidden"> … </section>。開くのは open('名前')。 */
  addModal(name, html) {
    const box = document.createElement('div'); box.innerHTML = html;
    return (this.modals[name] = box.querySelector('#m-' + name));
  }

  /** 設定画面の表示を、今の設定にそろえる（開くたびに呼ぶ）。 */
  syncSettings() {
    const s = this.modals.settings;
    for (const r of s.querySelectorAll('[data-vol]')) r.value = Math.round(settings.volume[r.dataset.vol] * 100);
    for (const sel of s.querySelectorAll('[data-set]')) sel.value = settings[sel.dataset.set];
  }

  /** 画面を、ページに置く（文言とボタン表示は、置いたときに今のものへそろえる） */
  put(el) { if (!el.isConnected) this.end.before(el); applyDom(el); refreshIn(el); }

  showTitle(on) { this.title.classList.toggle('hidden', !on); if (on) { this.put(this.title); this._labelContinue(); } else this.title.remove(); }

  /** タイトルの「つづきから」を出すか（セーブのある作品で。main.js の onContinue とつなぐ）。
   *  label で文言を差し替えられる（「つづきから（火曜日）」など）。関数で渡すと、言語を切り替えたときも作り直す：
   *    screens.setContinue(true, () => t('title.continue.at', { day: t('day.tue') }))   // 辞書は 'つづきから（{day}）' */
  setContinue(on, label = null) {
    this.title.querySelector('.continue')?.classList.toggle('hidden', !on);
    this._continueLabel = label;
    this._labelContinue();
  }

  _labelContinue() {
    const b = this.title.querySelector('.continue'), L = this._continueLabel;
    if (!b) return;
    // 差し替えた文言は、applyDom() で元に戻されないよう data-i18n を外しておく
    if (L) { delete b.dataset.i18n; b.textContent = typeof L === 'function' ? L() : L; }
    else { b.dataset.i18n = 'title.continue'; b.textContent = t('title.continue'); }
  }

  open(name) {
    const m = this.modals[name];
    if (name === 'settings') this.syncSettings();
    this.put(m);
    m.classList.remove('hidden');
    // 同じ画面を 2 回積まない（2 回積むと、もどる 1 回では閉じきらず、状態がその画面のまま戻れなくなる）。開いていれば、いちばん上へ
    const i = this.stack.indexOf(m);
    if (i >= 0) this.stack.splice(i, 1);
    this.stack.push(m);
    this.stack.forEach((e, k) => { e.style.zIndex = 10 + k; });   // 後から開いた画面を、かならず上に（HTML の並びの順だと、作品の画面が一時停止の上に残る）
    if (i < 0) this.cb.onModal?.(name, true);
  }

  /** いちばん上の画面を閉じる。閉じたら true。
   *  画面を閉じるだけで、ゲームの状態（Game.js の STATES）は変えない。設定・あそびかたのように、状態を持たない画面の「もどる」用。
   *  状態が持つ画面（STATES の modal）をこれで閉じると、状態が残って固まる（入力は menu・タッチのボタンなしのまま）。
   *  その閉じるボタンは作品の動作（data-act="noteClose" など → cb.onAction で setState）にする */
  back() {
    const m = this.stack.pop();
    if (!m) return false;
    m.classList.add('hidden'); m.remove();
    this.cb.onModal?.(m.id.slice(2), false);
    return true;
  }

  closeAll() { while (this.back()); }

  get top() { return this.stack[this.stack.length - 1] || null; }
  isOpen(name) { return this.stack.includes(this.modals[name]); }

  /** MenuNav が操作する画面：いちばん上のモーダル、なければ（出ていれば）タイトルのメニュー。 */
  current() {
    if (this.top) return this.top;
    return this.title.classList.contains('hidden') ? null : this.title.querySelector('.menu');
  }
}

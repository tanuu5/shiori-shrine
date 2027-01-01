// 画面の案内：所作の札（下）、行き先の札（景色の上）、ふきだし、お知らせ、まぶた、お参りの手順（左上）。
import { t, onLangChange } from '../core/i18n.js';
import { refreshIn } from './glyphs.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** 言葉の途中で折り返さないように、読点・句点の所で分けて置く（1 行に入りきらない切れ目だけ、ふつうに折る）。\n は改行 */
const phrase = (s) => String(s).split('\n').map((l) => (l.match(/[^、。！？]+[、。！？」）]*|[、。！？]+/g) || []).map((c) => { const m = c.match(/^(\s*)(.*?)(\s*)$/); return `${m[1]}<span>${esc(m[2])}</span>${m[3]}`; }).join('')).join('<br>');
export const STEPS = ['torii', 'temizu', 'saisen', 'suzu', 'hairei', 'omikuji', 'photo'];

export class Guide {
  constructor(root, { onVisit, onChoice, onMenu, onLeave, onAct } = {}) {
    root.insertAdjacentHTML('beforeend', `
<div id="guide" class="hidden">
  <div class="lid top"></div><div class="lid bottom"></div>
  <div class="marks"></div><div class="bubbles"></div>
  <ol class="steps" aria-hidden="true">${STEPS.map((s) => `<li data-s="${s}"><i></i><span data-i18n="step.${s}">${t('step.' + s)}</span></li>`).join('')}</ol>
  <div class="agent hidden"></div>
  <div class="toast" role="status"></div>
  <div class="card-step hidden"><div class="no"></div><div class="body" aria-live="polite"><h3></h3><p></p></div><div class="do" role="button"><span class="ring"></span><b></b></div><div class="dots"></div><button class="quit" data-nav-skip data-i18n-aria="act.leave" aria-label="${t('act.leave')}">×</button></div>
  <div class="choices hidden"></div>
  <button class="menu-btn" data-i18n-aria="pause.title" aria-label="${t('pause.title')}"><i></i><i></i><i></i></button>
</div>`);
    const q = (s) => this.el.querySelector(s);
    this.el = root.querySelector('#guide');
    Object.assign(this, { marksEl: q('.marks'), bubblesEl: q('.bubbles'), cardEl: q('.card-step'), toastEl: q('.toast'), choicesEl: q('.choices'), doEl: q('.do'), agentEl: q('.agent'), stepsEl: q('.steps'), lidT: q('.lid.top'), lidB: q('.lid.bottom') });
    this.marks = new Map(); this.bubbles = []; this.now = null; this.toastT = 0; this.key = '';
    this.marksEl.addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) onVisit?.(b.dataset.id); });
    this.choicesEl.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) onChoice?.(b.dataset.v); });
    q('.menu-btn').addEventListener('click', () => onMenu?.());
    // 札のボタン：指やマウスで押したことは Game.pointer が受ける。ここに来る detail が 0 の click は、読み上げの道具や AI エージェントが、ボタンそのものを押したもの
    this.doEl.addEventListener('mousedown', (e) => e.preventDefault());
    this.doEl.addEventListener('click', (e) => { if (e.detail === 0) onAct?.(); });
    q('.quit').addEventListener('click', (e) => { e.stopPropagation(); onLeave?.(); });
    onLangChange(() => { this.card(this.now, true); for (const [id, m] of this.marks) { m.el.querySelector('b').textContent = t('place.' + id); m.w = m.el.offsetWidth / 2 + 8; } });
  }
  show(on) { this.el.classList.toggle('hidden', !on); }

  /** 所作の札。c：{ key, no（何番目の所作か）, act（ボタンの言葉のキー）, dots: [済み, 全部], hold, skip（× で、とばせる） } */
  card(c, force = false) {
    this.now = c;
    const k = c ? JSON.stringify(c) : '';
    if (k === this.key && !force) return;
    const was = this.key; this.key = k;
    this.cardEl.classList.toggle('hidden', !c);
    if (!c) { for (const q of ['.no', 'h3', 'p', '.do b', '.dots']) this.cardEl.querySelector(q).textContent = ''; return; }   // 隠すときは文も消す（古い札を、読み上げの道具や AI が読まないように）
    const el = this.cardEl;
    el.querySelector('.no').textContent = c.no || ''; el.querySelector('.no').classList.toggle('hidden', !c.no);
    el.querySelector('h3').innerHTML = phrase(t(c.key + '.title')); el.querySelector('p').innerHTML = phrase(t(c.key + '.text'));
    const d = el.querySelector('.do'); d.classList.toggle('hidden', !c.act);
    if (c.act) { d.querySelector('b').innerHTML = `<i data-glyph="act"></i>${esc(t(c.act))}${c.dots ? `<small>${esc(t('card.left', { n: c.dots[1] - c.dots[0] }))}</small>` : ''}`; refreshIn(d); }
    d.classList.toggle('hold', !!c.hold); { const x = el.querySelector('.quit'), k = c.skip ? 'act.skip' : 'act.leave'; x.classList.toggle('hidden', !c.skip && (!c.key.startsWith('rite.') || !!c.stay)); x.dataset.i18nAria = k; x.setAttribute('aria-label', t(k)); x.title = c.skip ? t(k) : ''; }
    el.querySelector('.dots').innerHTML = c.dots ? Array.from({ length: c.dots[1] }, (_, i) => `<i class="${i < c.dots[0] ? 'on' : ''}"></i>`).join('') : '';
    if (!was || JSON.parse(was).key !== c.key) { el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); }
  }
  /** 札の上か（ボタンのほかの所は、さわったことを下の画面が受けるので、場所で見分ける） */
  onCard(x, y) { if (!this.now || this.el.classList.contains('hidden')) return false; const r = this.cardEl.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }
  /** 長押しの進み具合（0〜1） */
  ring(p) { this.cardEl.querySelector('.do').style.setProperty('--p', Math.max(0, Math.min(1, p)).toFixed(3)); }

  toast(key, sec = 3.2, p, low = false) { if (!key) { this.toastT = 0; this.toastEl.classList.remove('on'); return; } this.toastEl.innerHTML = phrase(t(key, p)); this.onTell?.('toast', t(key, p)); this.toastEl.classList.toggle('low', low); this.toastEl.classList.add('on'); this.toastT = sec; }

  /** AI エージェントが動かしているあいだ、見ている人に分かるように、上のほうに出す（src/agent/omairi.js） */
  agent(text) { this.agentEl.textContent = text || ''; this.agentEl.classList.toggle('hidden', !text); this.el.classList.toggle('has-agent', !!text); }

  stamp(id, on = true) { const e = this.stepsEl.querySelector(`[data-s="${id}"]`); if (e) { const had = e.classList.contains('done'); e.classList.toggle('done', on); if (on && !had) { e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); } } }
  next(id) { for (const e of this.stepsEl.children) e.classList.toggle('next', e.dataset.s === id); }

  /** 選ぶもの（お賽銭など）。list：[{ v, html, label }]。asks：たずねた回数（選んだあと、次の問いになったかを、AI の口が見分けるため） */
  choices(list, cls = '') { this.asks = (this.asks || 0) + 1; this.choicesEl.className = 'choices ' + cls + (list ? '' : ' hidden'); this.choicesEl.innerHTML = list ? list.map((c) => `<button data-v="${esc(c.v)}" ${c.label ? `aria-label="${esc(c.label)}"` : ''}>${c.html}</button>`).join('') : ''; }
  get choosing() { return !this.choicesEl.classList.contains('hidden') && !this.el.classList.contains('hidden'); }

  /** ふきだし。who は .head（three の座標）を持つもの */
  say(who, text, sec = 3) {
    let b = this.bubbles.find((q) => q.who === who);
    if (!b) { if (this.bubbles.length >= 3) { const o = this.bubbles.shift(); o.el.remove(); } const el = document.createElement('div'); el.className = 'bubble'; this.bubblesEl.append(el); b = { who, el }; this.bubbles.push(b); }
    b.el.innerHTML = phrase(text); b.text = text; this.onTell?.('say', text, who); b.t = sec; b.half = b.el.offsetWidth / 2 + 8; b.el.classList.remove('in'); void b.el.offsetWidth; b.el.classList.add('in');
  }
  hush() { for (const b of this.bubbles) b.el.remove(); this.bubbles = []; }

  /** 行き先の札。list：[{ id, pos, next, done, far }] */
  places(list, project) {
    const seen = new Set();
    for (const p of list) {
      seen.add(p.id);
      let m = this.marks.get(p.id);
      if (!m) { const el = document.createElement('button'); el.dataset.id = p.id; el.dataset.navSkip = ''; el.innerHTML = `<b>${t('place.' + p.id)}</b><small></small><u></u>`; this.marksEl.append(el); m = { el, on: null, w: el.offsetWidth / 2 + 8 }; this.marks.set(p.id, m); }
      const s = project(p.pos), W = innerWidth, H = innerHeight, mx = Math.max(Math.min(64, W * 0.14), m.w), top = Math.min(92, H * 0.15), low = H * 0.60;
      let { x, y } = s, edge = '';
      if (s.behind) { x = s.x < W / 2 ? W + 999 : -999; y = H * 0.45; }
      if (x < mx) { x = mx; edge = 'l'; } else if (x > W - mx) { x = W - mx; edge = 'r'; }
      if (edge) y = Math.max(Math.min(y, H * 0.56), H * 0.30);
      y = Math.max(top, Math.min(low, y));
      const show = !(edge && !p.next);                                         // 画面の外の札は、次に行く所だけ、端に出す
      if (m.on !== show) { m.el.classList.toggle('off', !show); m.on = show; }
      m.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      const cls = `${show ? '' : 'off '}${p.next ? 'next ' : ''}${p.done ? 'done ' : ''}${edge ? 'edge-' + edge : ''}`;
      if (m.cls !== cls) { m.el.className = cls; m.cls = cls; }
      const d = p.far === undefined ? '' : `${Math.round(p.far)} m`; if (m.d !== d) { m.el.querySelector('small').textContent = d; m.d = d; }
    }
    for (const [id, m] of this.marks) if (!seen.has(id)) { m.el.remove(); this.marks.delete(id); }
  }

  /** まぶた（0 開いている 〜 1 閉じている） */
  lids(k) { if (this._lid === k) return; this._lid = k; const e = k * k * (3 - 2 * k); this.lidT.style.transform = `translateY(${-101 + 101 * e}%)`; this.lidB.style.transform = `translateY(${101 - 101 * e}%)`; }

  update(dt, project) {
    if (this.toastT > -0.7) { const was = this.toastT; this.toastT -= dt; if (was > 0 && this.toastT <= 0) this.toastEl.classList.remove('on'); else if (this.toastT <= -0.7) this.toastEl.textContent = ''; }   // 消えたあとは文も消す（読み上げの道具や AI が、古い知らせを読まないように）
    this.bubbles = this.bubbles.filter((b) => {
      b.t -= dt; if (b.t <= 0) { b.el.remove(); return false; }
      const s = project(b.who.head), W = innerWidth;
      b.el.style.opacity = s.behind || s.x < -80 || s.x > W + 80 ? 0 : Math.min(1, b.t * 4);
      const x = Math.max(b.half, Math.min(W - b.half, s.x)), y = Math.max(70, s.y);
      b.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      return true;
    });
  }
}

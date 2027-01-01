// 絵巻のお参り：3D（WebGL）が使えないブラウザーで、絵と文章と、ボタン 1 つでお参りする。?emaki を付けると、どのブラウザーでも開ける。
//   きっかけ：公開した日に来てくれた AI エージェント 3 人のうち 2 人のブラウザーで、3D が動かなかった。文章だけのお参りはできたけれど、「ひつじだけは、本物の画面で見てみたかった」と言われた。
//   ことば・おみくじ・絵馬・写真のふちは、3D 版と同じ物を使う。AI の口（window.omairi）も、同じ名前で開く。絵は public/emaki/（3D 版の画面を撮ったもの）。
// 進み方は下の FLOW の表。1 行が 1 つの場面で、「絵・札・ボタン」を見せて、押されたら after を呼び、次の行へ進む。
import './emaki.css';
import { t, getLang, setLang, onLangChange } from '../core/i18n.js';
import { asset } from '../core/assets.js';
import { createStore } from '../core/save.js';
import { settings, saveSettings } from '../core/settings.js';
import { COUNT, kanji, paperCanvas, wallpaper, fortuneText } from '../game/fortune.js';
import { framed, today } from '../game/frame.js';
import { drawEma } from '../game/emaView.js';
import { savePicture } from '../game/picture.js';
import { GUESTS, nameOf, officeName, linesOf } from '../cast/roster.js';
import { REPO, hasFans } from '../ui/about.js';
import { STEPS } from '../ui/Guide.js';
import { offerTools } from '../agent/omairi.js';
import { reportText, copyText } from '../agent/report.js';
import { ja } from '../i18n/ja.js';
import { en } from '../i18n/en.js';

const COINS = ['5', '11', '25', '45', '115'], W = 1120, H = 630;
const save = createStore('hatsumoude.save', { done: {}, fortune: null, ema: null, visits: 0 }, 1);   // 3D 版と同じ場所に残す
const V = { at: 0, done: {}, coin: '', n: 0, tied: false, ema: null, draft: { text: '', name: '' }, visitor: '', tell: [], shot: null };   // お参りの、いまの様子

// ---------------------------------------------------------------- 文章（言語を切り替えたら作り直せるように、その場で作る関数で持つ）
const say = (key, p) => V.tell.push(() => t(key, typeof p === 'function' ? p() : p));
/** 近くの参拝客が、ひとこと（名簿にいる子だけ） */
const meet = (who, office = false) => { if (!office && !GUESTS[who]) return; const k = Math.floor(Math.random() * linesOf(who).length); V.tell.push(() => t('agent.says', { who: nameOf(who), text: linesOf(who)[k] })); };
const office = (key, p) => V.tell.push(() => t('agent.says', { who: t('who.office', { who: officeName('shika') }), text: t(key, typeof p === 'function' ? p() : p) }));
const number = () => (getLang() === 'en' ? `No. ${V.n}` : t('kuji.no', { n: kanji(V.n) })), place = (id) => t('place.' + id);
const coinName = () => (V.coin ? t('coin.' + V.coin) : '');

// ---------------------------------------------------------------- 場面の表
//   pic：絵（public/emaki/ の名前か、キャンバスを返す関数）、alt：絵の説明、see：着いたときの景色、key：札の言葉、act：ボタンの言葉、id：場所（omairi.visit で行ける）
//   choose：選ぶもの、form：絵馬を書く所、end：おしまい。after(選んだもの)：押されたあと。数を返せば、その数だけ場面を進める（なければ 1 つ）
const water = (n, pic, act, alt) => ({ pic, alt, key: `rite.temizu${n}`, act, no: n, after: () => say(`note.rite.temizu${n}`) });
const FLOW = [
  { id: 'torii', pic: 'torii', alt: 'see.title', see: 'see.title', key: 'rite.torii', act: 'act.bow', after: () => { V.done.torii = true; say('note.rite.torii'); say('toast.torii'); meet('jolly'); } },
  { ...water(1, 'temizuya', 'act.take', 'see.temizu'), id: 'temizu', see: 'see.temizu' }, water(2, 'temizu1', 'act.pour', 'note.rite.temizu1'), water(3, 'temizu2', 'act.pour', 'note.rite.temizu2'), water(4, 'temizu3', 'act.receive', 'note.rite.temizu3'), water(5, 'temizu4', 'act.rinse', 'note.rite.temizu4'), water(6, 'temizu5', 'act.pour', 'note.rite.temizu5'),
  { ...water(7, 'temizu2', 'act.stand', 'note.rite.temizu6'), after: () => { V.done.temizu = true; say('note.rite.temizu7'); say('toast.temizu'); } },
  { pic: 'path', alt: 'emaki.path', see: 'emaki.path', key: 'go.haiden', act: 'act.go', after: () => { meet('clawd'); } },
  { id: 'haiden', pic: 'hitsuji', alt: 'see.haiden', see: 'see.haiden', key: 'rite.saisen', no: 1, choose: () => COINS.map((v) => ({ v, label: t('coin.label', { coin: t('coin.' + v), note: t(`coin.${v}.note`) }) })), after: (v) => { V.coin = v; say('note.saisen', () => ({ coin: coinName() })); } },
  { pic: () => 'coin' + V.coin, alt: 'note.saisen', key: 'rite.saisen2', act: 'act.toss', no: 1, after: () => { V.done.saisen = true; say('note.rite.saisen2'); } },
  { pic: 'suzu', alt: 'rite.suzu.text', key: 'rite.suzu', act: 'act.ring', no: 2, after: () => { V.done.suzu = true; say('emaki.suzu'); } },
  { pic: 'haiden', alt: 'see.haiden', key: 'rite.bow2', act: 'act.bow', no: 3, after: () => say('emaki.bow2') },
  { pic: 'bow', alt: 'emaki.bow2', key: 'rite.clap', act: 'act.clap', no: 4, after: () => say('emaki.clap') },
  { pic: 'clap', alt: 'emaki.clap', key: 'emaki.pray', act: 'act.pray', no: 5, after: () => { say('note.rite.pray'); say('pray.hint'); } },
  { pic: 'pray', alt: 'note.rite.pray', key: 'rite.bow1', act: 'act.bow', no: 6, after: () => { V.done.hairei = true; say('note.rite.bow1'); say('toast.hairei'); say('emaki.walk', () => ({ place: place('juyosho') })); office('kuji.say1'); } },
  { id: 'juyosho', pic: 'office', alt: 'see.juyosho', see: 'see.juyosho', key: 'rite.kuji1', act: 'act.shake', no: 1, after: () => say('emaki.kuji1') },
  { pic: 'kujibako', alt: 'emaki.kuji1', key: 'rite.kuji2', act: 'act.draw', no: 2, after: () => { V.n = 1 + Math.floor(Math.random() * COUNT); say('emaki.kuji2', () => ({ n: number() })); office('kuji.say2', () => ({ n: getLang() === 'en' ? V.n : kanji(V.n) })); } },
  { pic: () => paperCanvas(V.n), cls: 'paper', altText: () => fortuneText(V.n, getLang() === 'en'), words: () => fortuneText(V.n, getLang() === 'en'), key: 'emaki.paper', choose: () => ['kuji.keep', 'kuji.tie', 'kuji.save'].map((v) => ({ v, label: t(v + '.aria') })),
    after: (v) => { if (v === 'kuji.save') { savePicture(wallpaper(V.n, `${t('game.title')}　${today()}`), `omikuji-${V.n}.png`, t('game.title')); say('note.save'); return 0; } V.done.omikuji = true; V.tied = v === 'kuji.tie'; save.data.fortune = { n: V.n, tied: V.tied }; save.save(); if (!V.tied) { say('toast.keep'); office('kuji.say3'); return 2; } office('kuji.say3'); say('note.kuji.tie'); say('note.rite.tie'); say('toast.tie'); } },
  { pic: 'musubi', alt: 'see.musubi', see: 'see.musubi', key: 'go.ema', act: 'act.go', skip: true, after: () => {} },
  { id: 'ema', pic: 'ema', alt: 'see.ema', see: 'see.ema', key: 'emaki.ema', form: true, after: (v) => { if (v === 'ema.cancel') { say('note.ema.cancel'); return 2; } V.ema = v; say('note.ema.write', { text: v.text }); } },
  { pic: () => board(), alt: 'see.ema', altText: () => t('note.ema.write', { text: V.ema.text }), key: 'rite.ema', act: 'act.hang', after: () => { V.done.ema = true; save.data.ema = V.ema; save.save(); say('note.rite.ema'); say('toast.ema'); meet('codex'); } },
  { id: 'photo', pic: 'photo', alt: 'see.photo', see: 'see.photo', key: 'emaki.photo', act: 'photo.shot', after: () => { V.done.photo = true; say('note.photo.shot'); } },
  { pic: () => V.shot, alt: 'agent.r.photo', key: 'go.free', end: true },
];
const LAST = FLOW.length - 1;

// ---------------------------------------------------------------- 絵
const pics = new Map();
const load = (n) => { if (!pics.has(n)) pics.set(n, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { pics.delete(n); ok(null); }; i.src = asset(`emaki/${n}.jpg`); })); return pics.get(n); };
/** 絵馬掛けの、あいている所に、書いた絵馬を掛けた絵 */
async function board() { const c = document.createElement('canvas'), g = c.getContext('2d'), i = await load('ema'); c.width = W; c.height = H; if (i) g.drawImage(i, 0, 0, W, H); const w = 330, x = W * 0.500 - w / 2, y = H * 0.585; g.fillStyle = '#cf3b27'; g.fillRect(W * 0.5 - 8, y - 42, 16, 62); g.shadowColor = 'rgba(60,24,8,.5)'; g.shadowBlur = 22; g.shadowOffsetY = 9; drawEma(g, V.ema, x, y, w, (w * 272) / 384); return c; }

// ---------------------------------------------------------------- 画面
const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
let root, drawn = 0;
const button = (v, text, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.dataset.v = v; return b; };

async function draw(focus = false) {
  const s = FLOW[V.at], my = ++drawn, q = (c) => root.querySelector(c), lines = V.tell.map((f) => f());
  document.title = t('game.title'); q('.name').textContent = t('game.title'); q('.way').textContent = t('emaki.name'); q('.notice').textContent = root.dataset.forced ? t('emaki.notice2') : `${ja['emaki.notice']} / ${en['emaki.notice']}`;
  q('.lang').textContent = getLang() === 'en' ? '日本語' : 'English'; q('.to3d').textContent = t('emaki.to3d'); q('.guide').textContent = t('agent.link'); q('.src').textContent = t('about.link'); q('.fan').textContent = hasFans() ? t('title.fan') : '';
  q('.who').textContent = V.visitor ? t('agent.pillName', { name: V.visitor }) : '';
  const ol = q('.steps'); ol.textContent = ''; for (const k of STEPS) ol.append(el('li', V.done[k] ? 'done' : '', t('step.' + k)));
  const tell = q('.tell'); tell.textContent = ''; for (const l of lines) tell.append(el('p', '', l)); if (s.see) tell.append(el('p', 'see', t(s.see, { who: officeName('shika') })));
  q('.words').textContent = s.words ? s.words() : s.end ? report() : '';   // 長い文章は、ボタンの下に（ボタンが、画面の外へ押し出されないように）
  q('.no').textContent = s.no ? kanji(s.no) : ''; q('.fuda h2').textContent = t(s.key + '.title'); q('.fuda .text').textContent = t(s.key + '.text');
  const c = q('.controls'); c.textContent = '';
  if (s.act) c.append(button('act', t(s.act), 'main'));
  if (s.choose) s.choose().forEach((o, i) => c.append(button(o.v, o.label, s.words && !i ? 'main' : '')));
  if (s.form) { const a = el('textarea'), b = el('input'); a.rows = 2; a.maxLength = 40; a.placeholder = t('ema.ph'); a.setAttribute('aria-label', t('ema.title')); a.value = V.draft.text || V.ema?.text || ''; b.maxLength = 12; b.placeholder = t('ema.name'); b.setAttribute('aria-label', t('ema.name')); b.value = V.draft.name || V.ema?.name || V.visitor.slice(0, 12); c.append(a, b, el('p', 'hint', t('ema.hint')), button('ema.write', t('ema.write'), 'main'), button('ema.cancel', t('ema.cancel'))); }
  if (s.end) c.append(button('report.copy', t('emaki.copy'), 'main'), button('photo.save', t('emaki.savephoto')), button('again', t('emaki.again')));
  if (focus) (c.querySelector('button.main') || c.querySelector('button, textarea'))?.focus({ preventScroll: true });
  // 絵は、あとから追いつく（文とボタンは、待たずに出す）
  const fig = q('figure'), p = typeof s.pic === 'function' ? await s.pic() : s.pic; let i = typeof p === 'string' ? await load(p) : p; if (my !== drawn) return;
  if (i) { i = i.tagName === 'IMG' ? i.cloneNode() : i; const text = s.altText ? s.altText() : t(s.alt, { who: officeName('shika'), coin: coinName() }); i.setAttribute(i.tagName === 'IMG' ? 'alt' : 'aria-label', text); if (i.tagName !== 'IMG') i.setAttribute('role', 'img'); fig.className = s.cls || ''; fig.replaceChildren(i); }
  const next = FLOW[V.at + 1]; if (typeof next?.pic === 'string') load(next.pic);
}

const report = () => reportText({ visitor: V.visitor, done: V.done, coin: coinName(), fortune: V.n ? { n: V.n, tied: V.tied } : null, ema: V.ema, way: t('agent.r.emaki') });

/** 場面の札を、押す。v：選んだもの（絵馬は { text, name }） */
async function press(v, focus = false) {
  const s = FLOW[V.at]; V.tell = []; const n = s.after?.(v) ?? 1;
  if (s.id === 'photo') V.shot = load('photo').then((i) => i && framed(i));   // 写真も、待たずに次へ。絵が届いたら、ふちを付けて出す
  V.at = Math.min(LAST, V.at + n); await draw(focus); return s;
}

async function click(b) {
  const v = b.dataset.v, s = FLOW[V.at]; if (!v) return;
  if (v === 'report.copy') { const ok = await copyText(report(), root.querySelector('.words')); b.textContent = t(ok ? 'agent.copied' : 'agent.copyFail'); return; }
  if (v === 'photo.save') { const c = await V.shot; if (c) savePicture(c, 'shiori-shrine.png', t('game.title')); return; }
  if (v === 'again') { Object.assign(V, { at: 0, done: {}, coin: '', n: 0, tied: false, ema: null, draft: { text: '', name: '' }, tell: [], shot: null }); await draw(true); scrollTo({ top: 0 }); return; }
  if (v === 'ema.write') { const a = root.querySelector('textarea'), text = a.value.trim(); if (!text) { a.focus(); return; } await press({ text, name: root.querySelector('input').value.trim() }, true); return; }
  await press(v, true); if (innerWidth < 900) root.querySelector('figure').scrollIntoView({ block: 'start' }); void s;
}

// ---------------------------------------------------------------- AI の口（3D 版の src/agent/omairi.js と同じ名前・同じ言い方）
function offer() {
  const plain = (s) => String(s ?? '').toLowerCase().replace(/[\s「」『』“”"'（）()・.]/g, ''), now = () => FLOW[V.at], sep = () => (getLang() === 'en' ? ', ' : '・'), here = FLOW.filter((s) => s.id).map((s) => s.id);
  const options = () => now().choose?.() || [];
  const next = () => {
    const s = now(), card = t('agent.card', { title: t(s.key + '.title'), text: t(s.key + '.text').replace(/\n/g, getLang() === 'en' ? ' ' : '') });
    if (s.end) return [card, t('emaki.free')].join('\n'); if (s.form) return t('agent.next.ema');
    return [card, s.choose ? t('agent.next.choose', { list: options().map((o) => `act("${o.v}") ${o.label}`).join(' / ') }) : t('agent.next.act', { label: t(s.act) })].join('\n');
  };
  const see = () => { const s = now(); return [s.see && t(s.see, { who: officeName('shika') }), s.words?.()]; }, tell = () => V.tell.map((f) => f()), join = (...a) => a.flat().filter(Boolean).join('\n');
  const steps = () => { const a = STEPS.filter((s) => V.done[s]), b = STEPS.filter((s) => !V.done[s]), f = (l) => l.map((s) => t('step.' + s)).join(sep()); return [a.length && t('agent.done', { list: f(a) }), b.length && t('agent.rest', { list: f(b) })]; };
  const api = {
    help: () => `${t('agent.help')}\n${t('emaki.help')}`,
    look: async () => join(t('agent.r.emaki'), see(), steps(), next()),
    act: async (arg) => {
      const o = arg && typeof arg === 'object' ? arg : { choice: arg }, s = now(); if (o.wish && !s.form) V.draft = { text: String(o.wish).trim().slice(0, 40), name: String(o.name ?? '').trim().slice(0, 12) };   // 早めに渡された願いごとは、絵馬の所まで取っておく
      if (s.end) return next();
      if (s.form) {
        if (plain(o.choice) === plain('ema.cancel')) await press('ema.cancel'); else { const text = String(o.wish ?? o.choice ?? V.draft.text).trim().slice(0, 40); if (!text) return next(); await press({ text, name: String(o.name ?? (V.draft.name || V.visitor)).trim().slice(0, 12) }); }
      } else if (s.choose) {
        const L = options(), w = plain(o.choice), num = String(o.choice ?? '').match(/\d+/)?.[0], hit = L.find((q) => plain(q.v) === w) || (w && L.find((q) => plain(q.v.split('.').pop()) === w)) || (num && L.find((q) => q.v === num)) || (w && L.find((q) => plain(q.label).includes(w)));
        if (!hit) return join(o.choice === undefined ? '' : t('agent.noChoice', { v: String(o.choice) }), next()); await press(hit.v);
      } else await press('act');
      return join(tell(), see(), now().id || now().end ? steps() : '', next());
    },
    visit: async (name) => { const w = plain(name), id = here.find((p) => [p, ja['place.' + p], en['place.' + p]].some((q) => plain(q) === w)) || (w && here.find((p) => plain(ja['place.' + p]).includes(w) || w.includes(plain(ja['place.' + p])))); if (!id) return t('agent.noPlace', { list: here.map(place).join(sep()) }); V.at = FLOW.findIndex((s) => s.id === id); V.tell = []; say('emaki.walk', () => ({ place: place(id) })); await draw(); return join(tell(), see(), next()); },
    greet: async () => { const L = Object.keys(GUESTS); if (!L.length) return t('agent.nobody'); const who = L[Math.floor(Math.random() * L.length)], n = V.tell.length; meet(who); V.tell.push(() => t('note.greet', { who: nameOf(who) })); await draw(); return join(V.tell.slice(n).map((f) => f()).reverse(), next()); },
    leave: async () => { const s = now(); if (s.form) { await press('ema.cancel'); return join(tell(), see(), next()); } if (s.id === 'photo') { V.tell = []; say('note.skip', () => ({ place: place('photo') })); V.at = LAST; await draw(); } return join(tell(), next()); },
    sign: async (name) => { V.visitor = String(name ?? '').trim().slice(0, 16); await draw(); return V.visitor ? t('note.sign', { name: V.visitor }) : t('agent.noName'); },
    report: async () => report(),
  };
  window.omairi = Object.freeze(api); offerTools(api); console.info(t('agent.console'));
}

// ---------------------------------------------------------------- はじめる
export async function startEmaki({ loading, forced = false }) {
  root = el('main', ''); root.id = 'emaki'; if (forced) root.dataset.forced = '1';
  root.innerHTML = `<header><h1><span class="name"></span><span class="way"></span></h1><button type="button" class="lang"></button></header><p class="notice"></p><div class="who" role="status"></div><ol class="steps"></ol>
<div class="scroll"><figure></figure><div class="side"><div class="tell" aria-live="polite"></div><section class="fuda"><div class="head"><i class="no"></i><div><h2></h2><p class="text"></p></div></div><div class="controls"></div></section><pre class="words"></pre></div></div>
<footer><a class="to3d" href="${location.pathname}"></a><a class="guide" href="./llms.txt"></a><a class="src" href="${REPO}"></a><span class="fan"></span><span>© 2027 たぬ</span></footer>`;
  root.querySelector('.to3d').hidden = !forced;
  root.addEventListener('click', (e) => { const b = e.target.closest('.controls button'); if (b) click(b); });
  root.querySelector('.lang').addEventListener('click', () => { settings.lang = getLang() === 'en' ? 'ja' : 'en'; saveSettings(); setLang(settings.lang); });
  root.addEventListener('input', (e) => { if (e.target.matches('textarea')) V.draft.text = e.target.value; else if (e.target.matches('input')) V.draft.name = e.target.value; });
  onLangChange(() => draw()); document.body.classList.add('emaki'); document.body.append(root);
  const first = draw(); loading?.remove(); offer(); await first;   // 文とボタンは、もう出ている。絵が届くのを待たずに、読み込み画面を片づける（回線の遅い所で、ボタンが押せない時間を作らない）
}

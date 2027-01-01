// AI エージェントの参拝口。人が画面でするのと同じお参りを、文章のやりとりでできるようにする（window.omairi と、ブラウザーの WebMCP）。
// 画面のボタンと同じ道（Game.start・visit・act・pick・leave）だけを通るので、できることも、起きることも、人と同じ。
//   omairi.help()                 この神社の説明と、使い方（文章）
//   await omairi.look()           いまいる所・下の札・選べるもの・近くの参拝客
//   await omairi.act(choice?)     下の札のボタンを 1 回押して、次に押すまで待つ。返すのは、起きたことと、次の札
//   await omairi.visit('拝殿')     そこまで歩いて、お作法をはじめる
//   await omairi.greet()          近くの参拝客に、あいさつする
//   await omairi.sign('名前')      記帳する
//   await omairi.leave()          いまのお作法をやめる
//   await omairi.report()         お参りのまとめ
// AI に向けた説明は、かならず人にも見える所（タイトルの「AI エージェントの方へ」、llms.txt）に置く。見えない指示は入れない。
import { nameOf, officeName } from '../cast/roster.js';
import { t, getLang } from '../core/i18n.js';
import { STEPS } from '../ui/Guide.js';
import { SPOTS } from '../game/Game.js';
import { PLACES as AT } from '../world/precinct.js';
import { fortuneText } from '../game/fortune.js';
import { today } from '../game/frame.js';
import { ja } from '../i18n/ja.js';
import { en } from '../i18n/en.js';

const PLACES = Object.keys(SPOTS);
const plain = (s) => String(s ?? '').toLowerCase().replace(/[\s「」『』“”"'（）()・.]/g, '');
const tail = (s) => plain(String(s ?? '').split('.').pop());   // 'photo.shot' でも 'shot' でも、通じるように
const SEEN = { opening: 'torii', torii: 'torii', temizu: 'temizu', haiden: 'haiden', juyosho: 'juyosho', ema: 'ema', photo: 'photo' };

export function installOmairi(game) {
  const G = game.guide, S = game.screens, sep = () => (getLang() === 'en' ? ', ' : '・');
  let heard = [], visitor = '', shown = '', line = Promise.resolve();
  const spot = (id) => t(id === 'photo' ? 'agent.spot.photo' : 'place.' + id);
  const who = (p) => (p === game.attendant ? t('who.office', { who: officeName(p.who) }) : nameOf(p.who));
  G.onTell = (kind, text, p) => { heard.push(kind === 'say' ? t('agent.says', { who: who(p), text }) : text); if (heard.length > 14) heard.shift(); };

  // ---- いまの様子
  const coin = () => (game.offered ? t('coin.' + game.offered) : '');
  /** 押されるのを待っている所まで来た？ */
  const ready = () => game.state !== 'paused' && game.settled;
  const options = () => {
    const el = G.choosing ? G.choicesEl : S.top; if (!el || !game.choose) return [];
    return [...el.querySelectorAll('[data-v], .btns [data-act]')].filter((b) => !b.classList.contains('hidden')).map((b) => ({ v: b.dataset.v || b.dataset.act, label: (b.getAttribute('aria-label') || b.textContent).trim() }));
  };
  const place = () => {
    if (game.state === 'title') return 'title';
    if (game.state === 'rite' || game.state === 'paused') { const n = SEEN[game.script.name]; if (n) return n; }
    const { x, z } = game.player; let b = 'sando', m = 2.6; for (const id of PLACES) { if (id === 'photo') continue; const d = Math.hypot(SPOTS[id].place.at[0] - x, SPOTS[id].place.at[1] - z); if (d < m) { m = d; b = id; } } if (Math.hypot(AT.musubi.at[0] - x, AT.musubi.at[1] - z) < Math.min(m, 1.8)) b = 'musubi'; return b;
  };
  /** 下の札と、次にできること */
  const next = () => {
    const c = G.now, o = options(), L = [];
    if (game.state === 'title') return t('agent.next.start');
    if (game.state === 'paused') return t('agent.paused');
    if (S.top === S.modals.ema) return t('agent.next.ema');
    if (c) L.push(t('agent.card', { title: t(c.key + '.title'), text: t(c.key + '.text').replace(/\n/g, getLang() === 'en' ? ' ' : '') }) + (c.dots ? t('agent.dots', { a: c.dots[0], b: c.dots[1] }) : ''));
    if (o.length) L.push(t('agent.next.choose', { list: o.map(({ v, label }) => `act("${v}") ${label}`).join(' / ') }));
    else if (game.state === 'walk') { const n = game.target; L.push(n ? t(game.here ? 'agent.next.here' : c?.skip ? 'agent.next.goSkip' : 'agent.next.go', { place: spot(n) }) : t('agent.next.free')); }
    else if (c?.act) L.push(t('agent.next.act', { label: t(c.act) }));
    return L.join('\n');
  };
  const scene = (always) => { const p = place(); if (!always && p === shown) return ''; shown = p; return t('see.' + p, { who: officeName(game.attendant.who) }); };
  /** 開いているおみくじの中身 */
  const paper = () => (S.top === S.modals.kuji ? fortuneText(+S.modals.kuji.dataset.n, getLang() === 'en') : '');
  const people = () => {
    if (game.state === 'title') return '';
    if (game.crowd.mode === 'line') return t('agent.line', { n: game.crowd.list.length });
    if (game.crowd.mode === 'photo') return '';
    const { x, z } = game.player, L = game.crowd.list.map((p) => ({ p, d: Math.hypot(p.x - x, p.z - z) })).filter((q) => q.d < 7).sort((a, b) => a.d - b.d).slice(0, 4);
    return L.length ? t('agent.people', { list: L.map(({ p, d }) => t('agent.person', { who: who(p), d: Math.max(1, Math.round(d)) })).join(sep()) }) : '';
  };
  const steps = () => { const a = STEPS.filter((s) => game.done[s]), b = STEPS.filter((s) => !game.done[s] && !game.skip[s]), f = (l) => l.map((s) => t('step.' + s)).join(sep()); return [a.length && t('agent.done', { list: f(a) }), b.length && t('agent.rest', { list: f(b) })].filter(Boolean).join('\n'); };
  const tell = (...a) => { const h = heard.filter((x) => x !== t('photo.cheese')); heard = []; return [...a.slice(0, 1), ...new Set(h), ...a.slice(1)].flat().filter(Boolean).join('\n'); };

  // ---- 進める
  /** 条件がそろうまで待つ。画面が裏にあるとブラウザーは絵を進めないので、そのぶんは、ここで進める。人が一時停止したら、待つのをやめる */
  const wait = (cond, sec = 45) => new Promise((done) => {
    const t0 = performance.now(), g0 = game.time, ch = new MessageChannel();   // 裏にある画面の setTimeout は間引かれるので、そのときは MessageChannel で回す
    const tick = () => {
      if (game.state === 'paused' && document.hidden) game.resume();
      const late = document.hidden ? 8 : (performance.now() - t0) / 1000 - (game.time - g0) - 0.3;
      for (let k = Math.min(240, Math.ceil(late * 30)); k > 0 && !cond() && game.state !== 'paused'; k--) game.step(1 / 30);
      if (cond()) done(true); else if (game.state === 'paused' || game.time - g0 > sec) done(false); else if (document.hidden) ch.port2.postMessage(0); else setTimeout(tick, 50);
    };
    ch.port1.onmessage = tick; tick();
  });
  /** 順番に 1 つずつ（前のお願いが終わってから、次へ） */
  const turn = (f) => (...a) => { const r = line.then(() => { G.agent(visitor ? t('agent.pillName', { name: visitor }) : t('agent.pill')); return f(...a); }); line = r.catch(() => {}); return r; };
  const after = async (f0, more = () => true) => { const ok = await wait(() => game.frame > f0 + 3 && ready() && more()); return ok || game.state === 'paused' ? '' : t('agent.slow'); };

  /** そこまで歩いて、最初の札が出るまで */
  async function walk(id) { const near = Math.hypot(SPOTS[id].place.at[0] - game.player.x, SPOTS[id].place.at[1] - game.player.z) < 1.5, f0 = game.frame; game.visit(id); const slow = await after(f0); return tell(near ? '' : t(ready() ? 'note.go' : 'note.walking', { place: spot(id) }), slow, ready() ? scene() : '', next()); }

  async function act(arg) {
    const o = arg && typeof arg === 'object' ? arg : { choice: arg };
    if (game.state === 'paused') game.resume();
    await wait(ready);
    const f0 = game.frame, key = G.now?.key, L = options(), want = plain(o.choice ?? o.wish);
    if (game.state === 'title') { shown = ''; game.start(); return tell(t('note.start'), await after(f0), scene(), next()); }
    let came = '';
    if (game.state === 'walk' && o.wish) { const r = await walk('ema'); if (S.top !== S.modals.ema) return r; came = r.split('\n').slice(0, -1).map((x) => x + '\n').join(''); }   // 願いごとを渡されたら、絵馬掛けまで行って、書く
    else if (game.state === 'walk') return game.target ? walk(game.target) : next();
    if (o.wish && S.top !== S.modals.ema) return [t('agent.busy'), next()].join('\n');
    if (S.top === S.modals.ema) {
      if (want === plain('ema.cancel') || want === plain(t('ema.cancel'))) { game.pick('ema.cancel'); return tell(t('note.ema.cancel'), await after(f0), scene(), next()); }
      const text = String(o.wish ?? o.choice ?? '').trim().slice(0, 40), name = String(o.name ?? visitor).trim().slice(0, 12); if (!text) return next();
      const m = S.modals.ema, a = m.querySelector('textarea'), b = m.querySelector('input'); a.value = text; b.value = name; a.dispatchEvent(new Event('input', { bubbles: true })); const f1 = game.frame; await wait(() => game.frame > f1 + 20); game.pick('ema.write');
      return came + tell(t('note.ema.write', { text }) + (String(o.wish ?? o.choice).trim().length > 40 ? t('agent.cut') : ''), await after(f1 + 20), next());
    }
    if (L.length) {
      const num = String(o.choice ?? '').match(/\d+/)?.[0], hit = L.find((q) => plain(q.v) === want) || (want && L.find((q) => tail(q.v) === tail(o.choice))) || (num && L.find((q) => q.v === num)) || (want && L.find((q) => plain(q.label).includes(want)));
      if (!hit) return [o.choice === undefined ? '' : t('agent.noChoice', { v: String(o.choice) }), next()].filter(Boolean).join('\n');
      const n = G.asks, asked = G.choosing; game.pick(hit.v);
      const ok = await after(f0, () => !asked || G.asks !== n), k = 'note.' + (hit.v === 'photo.save' || hit.v === 'kuji.save' ? 'save' : /^\d+$/.test(hit.v) ? 'saisen' : hit.v.includes('.') ? hit.v : 'photo.' + hit.v);
      return tell(k in ja ? t(k, { coin: coin() }) : '', ok, scene(), next());
    }
    game.act(key === 'rite.pray' ? 7 : 6);
    const ok = await after(f0), opened = paper();
    return tell(key && 'note.' + key in ja ? t('note.' + key) : '', opened, ok, scene(), game.state === 'walk' ? steps() : '', next());
  }

  async function visit(name) {
    const w = plain(name), id = PLACES.find((p) => [p, ja['place.' + p], en['place.' + p]].some((q) => plain(q) === w)) || (w && PLACES.find((p) => plain(ja['place.' + p]).includes(w) || w.includes(plain(ja['place.' + p]))));
    if (!id) return t('agent.noPlace', { list: PLACES.map((p) => t('place.' + p)).join(sep()) });
    if (game.state === 'paused') game.resume();
    await wait(ready);
    if (game.state === 'title') { shown = ''; game.start(); await after(game.frame); }
    let first = ''; if (game.state === 'rite' && game.script.name === 'opening') { const f0 = game.frame; game.act(); await after(f0); first = tell(t('note.rite.torii')) + '\n'; if (id === 'torii') return first + next(); }   // まだ鳥居の前なら、一礼をしてから
    if (game.state === 'rite') return [t('agent.busy'), next()].join('\n');
    return first + (await walk(id));
  }

  async function greet() {
    await wait(ready); if (game.state !== 'walk') return [t('agent.noGreet'), next()].join('\n');
    const pl = game.player, q = game.crowd.list.map((p) => ({ p, d: Math.hypot(p.x - pl.x, p.z - pl.z) })).sort((a, b) => a.d - b.d)[0];
    if (!q || q.d > 8) return t('agent.nobody');
    pl.aim = { yaw: (Math.atan2(q.p.x - pl.x, q.p.z - pl.z) * 180) / Math.PI, pitch: 12, rate: 5 }; const g0 = game.time; await wait(() => game.time - g0 > 0.5);
    heard = []; game.crowd.poke(q.p); game.greet(q.p); game.wave(); await wait(() => game.time - g0 > 2.4); if (game.state === 'walk') pl.aim = null;
    return tell(t('note.greet', { who: who(q.p) }), next());
  }

  async function report() {
    const d = game.done, F = d.omikuji && game.save.data.fortune, E = d.ema && game.save.data.ema, L = [t('game.title') + (getLang() === 'en' ? ', ' : '　') + today()];
    L.push(t('agent.r.who', { name: visitor || t('agent.anon') }));
    const a = STEPS.filter((s) => d[s] && s !== 'omikuji' && s !== 'photo'); L.push(a.length ? t('agent.r.steps', { list: a.map((s) => (s === 'saisen' && coin() ? t('agent.coin', { step: t('step.saisen'), coin: coin() }) : t('step.' + s))).join(sep()) }) : t('agent.r.none'));
    if (F) L.push(t(F.tied ? 'agent.r.tied' : 'agent.r.kept'), fortuneText(F.n, getLang() === 'en')); if (E) L.push(t('agent.r.ema', { text: E.text + (E.name ? ` — ${E.name}` : '') })); if (d.photo) L.push(t('agent.r.photo'));
    return L.join('\n');
  }

  const api = {
    help: () => t('agent.help'),
    look: turn(async () => tell(scene(true), people(), paper(), steps(), next())),
    act: turn(act), visit: turn(visit), greet: turn(greet), report: turn(report),
    leave: turn(async () => { if (game.state === 'paused') game.resume(); const f0 = game.frame, n = game.suggestion(); if (game.state === 'walk' && G.now?.skip) { game.leave(); return tell(t('note.skip', { place: t('place.' + n) }), next()); } if (game.state !== 'rite' || game.script.name === 'opening') return next(); game.leave(); return tell(t('note.leave'), await after(f0), scene(), next()); }),
    sign: turn(async (name) => { visitor = String(name ?? '').trim().slice(0, 16); if (visitor) G.agent(t('agent.pillName', { name: visitor })); return visitor ? t('note.sign', { name: visitor }) : t('agent.noName'); }),
  };
  // 人が自分でさわったら、「AI がお参りしています」の札はしまう（また呼ばれたら出す）
  for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => G.agent(null), { passive: true });
  window.omairi = Object.freeze(api);
  console.info(t('agent.console'));

  // ---- WebMCP（ページの機能を、AI エージェントが道具として呼べるブラウザーの仕組み。2027 年 1 月の時点では、Chrome で試験中）。無いブラウザーでは、何もしない
  const mcp = document.modelContext || navigator.modelContext;
  if (mcp?.registerTool) {
    const none = { type: 'object', properties: {} }, str = (k) => ({ type: 'string', description: t(k) });
    const tools = [
      { name: 'omairi_look', description: t('mcp.look'), inputSchema: none, annotations: { readOnlyHint: true }, execute: () => api.look() },
      { name: 'omairi_act', description: t('mcp.act'), inputSchema: { type: 'object', properties: { choice: str('mcp.act.choice'), wish: str('mcp.act.wish'), name: str('mcp.act.name') } }, execute: (o = {}) => api.act(o.wish || o.choice ? o : undefined) },
      { name: 'omairi_visit', description: t('mcp.visit'), inputSchema: { type: 'object', properties: { place: { type: 'string', enum: PLACES, description: PLACES.map((p) => `${p}=${t('place.' + p)}`).join(', ') } }, required: ['place'] }, execute: (o = {}) => api.visit(o.place) },
      { name: 'omairi_report', description: t('mcp.report'), inputSchema: none, annotations: { readOnlyHint: true }, execute: () => api.report() },
    ];
    (async () => { for (const x of tools) await mcp.registerTool(x); })().catch((e) => console.info('WebMCP:', e?.message || e));
  }
  return api;
}

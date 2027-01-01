// 起動：部品を組み立て、ループを回す。作品ごとに変えるのは主に game/Game.js。
import './ui.css';    // 構造（どの作品でもほぼそのまま）
import './theme.css'; // 見た目（作品ごとに書き換える）
import { Renderer } from './core/Renderer.js';
import { Input } from './core/Input.js';
import { settings, effective, overrides, saveSettings } from './core/settings.js';
import { setLang, onLangChange, applyDom, t, missingKeys } from './core/i18n.js';
import { GameAudio } from './audio/Audio.js';
import { Screens } from './ui/Screens.js';
import { MenuNav } from './ui/MenuNav.js';
import { TouchControls } from './ui/TouchControls.js';
import { Guide } from './ui/Guide.js';
import { refreshGlyphs } from './ui/glyphs.js';
import { preventZoom } from './ui/noZoom.js';
import { Game } from './game/Game.js';
import { installOmairi } from './agent/omairi.js';
import { installDevHarness } from '../dev/devHarness.js';

// 一人称・肩越しのカメラなら true：遊んでいるあいだマウスを画面に閉じ込める（クリックで閉じ込め、外れたら一時停止）
const POINTER_LOCK = false;
// キャンバスに Web フォントで描くもの（看板・名札のテクスチャ）があれば、[フォント, 描く文字] を書く。Game を作る前に読みこむ。
// document.fonts.ready は、まだ画面で使っていないフォントを待たない。日本語の Web フォントは文字の範囲ごとにファイルが分かれていて、
// 渡した文字を含むぶんしか読まないので、描く文字（かな・漢字・英字）を渡す。例：[['64px "Mochiy Pop One"', 'アイスクリーム ICE CREAM']]
const CANVAS_FONTS = [];

const app = document.getElementById('app');
const ui = document.getElementById('ui');
const loading = document.getElementById('loading');

const retitle = () => { document.title = t('game.title'); };   // タブの題も、画面の言語に合わせる
onLangChange(retitle); setLang(effective.lang);
preventZoom();
// 見えている画面の高さ。iPhone の Safari の 100vh は、アドレスバーのぶんだけ、見えている範囲より大きい
const fitHeight = () => document.documentElement.style.setProperty('--h', `${innerHeight}px`);
addEventListener('resize', fitHeight); fitHeight();
// キャンバス用の Web フォントを待つ（オフラインなどで来なくても 2.5 秒で先へ）
if (CANVAS_FONTS.length) {
  await Promise.race([
    Promise.all(CANVAS_FONTS.map(([font, text]) => document.fonts.load(font, text))),
    new Promise((r) => setTimeout(r, 2500)),
  ]).catch(() => {});
}

let game;
let dev = null;
let started = false;   // 読み込みが終わった
/** 3D（WebGL 2）が使えるか。AI エージェントのブラウザーには、使えないものがある */
const canDraw = () => { try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } };
/** 絵巻のお参り（3D なしで、絵と文章で）。?emaki を付けると、どのブラウザーでも開ける */
const forced = new URLSearchParams(location.search).has('emaki'), emaki = () => import('./emaki/Emaki.js').then((m) => m.startEmaki({ loading, forced })).catch((e) => { console.error(e); loading.querySelector('.ld-text').textContent = t('boot.noWebgl'); loading.querySelector('.ld-again').hidden = false; });
if (forced || !canDraw()) emaki(); else try {
  const renderer = new Renderer(app, { quality: effective.quality });
  const input = new Input(renderer.domElement);
  const audio = new GameAudio(settings.volume, { muted: overrides.mute }); audio.tone = settings.tone;
  const guide = new Guide(ui, { onVisit: (id) => game.visit(id), onChoice: (v) => game.pick(v), onMenu: () => game.pause(), onLeave: () => game.leave(), onAct: () => { if (performance.now() - Math.max(input.keyT, game.ptrT || 0) > 700) game.act(); } });
  // 画面のタップ・ドラッグを作品が使う（見下ろし・パズルなど）なら { stick: false } を足す（仮想スティックと視点のドラッグを出さない）
  const touch = new TouchControls(ui, renderer.domElement, input, {});
  const lock = () => { if (POINTER_LOCK) input.lockPointer(); };
  const screens = new Screens(ui, {
    onClick: (act) => audio.sfx(act === 'back' ? 'ui_back' : 'ui_ok'),
    onStart: () => { if (!started) return; game.start(); lock(); },   // 読み込みの途中では、はじめない
    onContinue: () => { game.continueGame?.(); lock(); },   // セーブのある作品：screens.setContinue(true) で「つづきから」を出す
    onResume: () => { game.resume(); lock(); },
    onRetry: () => { game.start(); lock(); },
    onToTitle: () => { game.reset(); game.setState('title'); },
    // 作品の画面（screens.addModal）の data-act のボタンは Game.onAction(act, el) へ。状態を持つ画面の「とじる」もここで setState する
    onAction: (act, el) => game.onAction?.(act, el),
    onSettings: (what) => {
      if (what === 'volume') audio.setVolume(settings.volume);
      if (what === 'tone') audio.setTone(settings.tone);
      if (what === 'quality' && !overrides.quality) renderer.setQuality(settings.quality);
      if (what === 'lang') setLang(settings.lang);
      if (what === 'padType' || what === 'lang') refreshGlyphs(input, settings);
      saveSettings();
    },
  });
  const nav = new MenuNav(() => screens.current() || (guide.choosing ? guide.choicesEl : null), () => audio.sfx('ui_move'));
  input.mouseNeedsLock = POINTER_LOCK; // 一人称：閉じ込めるためのクリックで、動作（剣を振るなど）をしない
  game = new Game({ renderer, input, audio, screens, touch, guide });
  input.onDevice = () => refreshGlyphs(input, settings);
  if (POINTER_LOCK) {
    renderer.domElement.addEventListener('click', () => { if (game.state === 'play') input.lockPointer(); });
    input.onPointerLock = (locked) => { if (!locked && game.state === 'play' && input.device === 'kb') game.setState('paused'); };
  }
  applyDom();
  refreshGlyphs(input, settings);

  // 最初の操作で音を出せるようにする（ブラウザの決まり）
  const unlock = () => audio.unlock();
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, unlock, { passive: true });

  // Mac の Safari は、ウィンドウの入力の受け手（ファーストレスポンダ）がページになっているときだけゲームパッドの入力を渡す。
  // アドレスバーから開いた直後やシークレットウィンドウではページがまだ受け手になっておらず、一度クリックするまでパッドが効かない。
  // ページ側から受け手を奪う手はないので、その状態（document.hasFocus() が false）のあいだ、クリックを促す案内を出す。
  // 音も最初の操作が要るので、同じ案内でまとめる。撮影用の ?dev・タッチが主の端末・遊んでいる最中は出さない。
  // 操作を止めてクリックを待つ画面は足さない（Chrome のように開いてすぐ遊べるブラウザまで遊べなくなる）
  const focusHint = document.createElement('div');
  focusHint.id = 'focus-hint';
  focusHint.className = 'hidden';
  focusHint.setAttribute('data-i18n', 'boot.focus');
  focusHint.textContent = t('boot.focus');
  ui.append(focusHint);
  const coarse = !!window.matchMedia?.('(pointer: coarse)').matches;
  let hintShown = false;
  const updateFocusHint = () => {
    const show = !dev && !coarse && !document.hasFocus() && game.state === 'title' && input.device !== 'touch';
    if (show === hintShown) return;
    hintShown = show;
    focusHint.classList.toggle('hidden', !show);
  };

  // ?paddiag：ゲームパッドとフォーカスの状態を画面に出す（Safari の実機で原因を見るため）
  const diag = overrides.paddiag ? installPadDiag(ui, { input, audio, game: () => game }) : null;

  const step = (dt) => {
    game.step(dt);
    // メニュー（タイトル・一時停止・設定）はゲームパッドとキーボードでも操作できる
    if (screens.top || (game.state !== 'walk' && (game.state !== 'rite' || guide.choosing || screens.current()))) nav.update(input.menu);
  };

  dev = installDevHarness({
    renderer: renderer.renderer,
    scene: () => game.scene,
    camera: () => game.camera,
    step,
    render: () => game.render(1 / 60),
    resize: (w, h) => renderer.resize(w, h),
    state: () => game.snapshot(),
    input: input.devInput(),
    // __dev.goto('play', { stage: 3 }) のように、作品ごとの指定（opts）も渡ってくる。途中の場面から確かめ・撮影するときに使う
    goto: (name, opts = {}) => {
      if (name === 'title') { game.reset(); game.setState('title'); }
      else if (name === 'play') game.start(opts);   // opts を使う作品は Game.start(opts) で受ける
      else if (name === 'paused') { if (game.state === 'title') game.start(); game.setState('paused'); }
      return game.state;
    },
    extra: { game, audio, i18nMissing: missingKeys },
  });

  let last = performance.now(), slow = 0, cost = 0.004;   // cost：1 回の計算（step）にかかる時間（秒。ならした値）
  const tick = (dt) => { const t = performance.now(); step(dt); cost += ((performance.now() - t) / 1000 - cost) * 0.25; };
  /** 前のコマからたった分だけ進める。ふつうは 1 コマ（長い間があいても、一度に大きくは進めない）。
   *  画面がずっと間引かれているとき（裏にある AI エージェントのブラウザーなど、1 秒に 1 コマしか来ないことがある）は、たった分を細かく刻んで、追いつく。
   *  ただし、追いつくのは「計算は速いのに、コマが来ない」ときだけ。計算そのものが重くて遅れているときに何回も計算すると、次のコマがもっと遅れて、止まったようになる
   *  （実機の iPhone で、1 コマに 50 回 × 60 ミリ秒 ＝ 4 秒かかっていた）。たった時間の 3 割で計算し終わる回数までにする */
  const go = (now) => {
    const gone = Math.max(0, (now - last) / 1000), room = Math.floor((gone * 0.3) / Math.max(cost, 1e-4)); last = now; slow = gone > 0.25 ? slow + 1 : 0;
    if (slow < 2 || room < 4) { const dt = Math.min(cost > 0.012 ? 0.08 : 0.05, gone); tick(dt); return dt; }
    const sec = Math.min(2, gone), n = Math.min(Math.ceil(sec / 0.04), room); for (let k = 0; k < n; k++) tick(Math.min(0.05, sec / n)); return 0.05;
  };
  let drawn = last;   // 前に描いた時刻
  // 画面が裏にあるあいだ（AI エージェントのブラウザーなど）は、コマが来ない。そのあいだは、ふわっと出る・消える動きを止めておく（.no-frames）。
  // 止めないと、スクリーンショットのためだけに来た 1 コマに、出かけの（透けた）札や、消えかけの読み込み画面が写る
  let seen = performance.now(), flow = 0; const root = document.documentElement;   // seen：最後にコマが来た時刻、flow：続けて来た数
  const frame = (now) => {
    const t = performance.now(); flow = t - seen < 250 ? flow + 1 : 0; seen = t; if (flow > 4) root.classList.remove('no-frames');
    if (started) {
      const dt = dev?.paused ? 0.016 : go(now);
      renderer.adapt((now - drawn) / 1000, game.covered); drawn = now;
      game.render(dt);
      updateFocusHint();
      diag?.(now);
    }
    requestAnimationFrame(frame);
  };
  // 裏に回って、コマがまったく来ないときも、動いている途中の分（歩く・お作法）だけは進める。押すのを待っているあいだは、何もしない
  setInterval(() => { const now = performance.now(); if (now - seen > 900) root.classList.add('no-frames'); if (!started || dev?.paused || now - last < 900 || !game.busy) return;
    if (document.hidden) { for (let k = 0; k < 600 && game.busy; k++) step(1 / 30); last = now; } else { slow = Math.max(slow, 1); go(now); } }, 500);   // 隠れたタブでは、次に押す所まで、いっきに（20 秒分まで）
  requestAnimationFrame(frame);
  // 読み込み（game.init）が終わってから回し始め、最初の数コマを描いてから読み込み画面を消す
  game.init().then(() => {
    installOmairi(game);   // AI エージェントの参拝口（window.omairi）
    if (new URLSearchParams(location.search).has('perf')) import('../dev/perf.js').then((m) => m.installPerf({ game, renderer, audio }));   // 実機の重さを測る
    started = true;
    last = performance.now();
    let open = false; const show = () => {
      if (open) return; open = true;
      const m = renderer.measure(); if (m) console.info('画質（自動）：', JSON.stringify(m));   // 端末の力を測って、描く細かさを決める（読み込み画面のうしろで、1 秒ほど）
      last = drawn = seen = performance.now();
      loading.classList.add('done');
      // 読み込み画面が消えきってから「準備完了」にする（撮影ツールは ready を合図に撮り始めるので）
      setTimeout(() => { loading.remove(); dev?.markReady(); }, 600);
    };
    requestAnimationFrame(() => requestAnimationFrame(show)); setTimeout(show, 1500);   // コマが来ないとき（裏にある画面）も、時計で片づける
  }).catch((e) => {
    loading.querySelector('.ld-text').textContent = t('boot.loadFailed'); loading.querySelector('.ld-again').hidden = false;
    console.error(e);
  });
} catch (e) {
  console.error(e); emaki();   // 3D を始められなかった
}

// ゲームパッド・フォーカスの診断表示（?paddiag）。毎フレーム呼ぶ。0.25 秒ごとに書き換える
function installPadDiag(ui, { input, audio, game }) {
  const box = document.createElement('pre');
  box.id = 'paddiag';
  ui.append(box);
  let connected = 0;
  const events = [];
  const log = (s) => { events.push(s); if (events.length > 6) events.shift(); };
  addEventListener('gamepadconnected', (e) => { connected++; log('connected: ' + (e.gamepad?.id || '?')); });
  addEventListener('gamepaddisconnected', (e) => log('disconnected: ' + (e.gamepad?.id || '?')));
  addEventListener('focus', () => log('window focus'));
  addEventListener('blur', () => log('window blur'));
  addEventListener('pointerdown', () => log('pointerdown'), { capture: true });
  let next = 0;
  return (now) => {
    if (now < next) return;
    next = now + 250;
    let pads = [];
    try { pads = [...(navigator.getGamepads?.() || [])]; } catch (e) { pads = ['error: ' + e]; }
    const lines = [
      `hasFocus=${document.hasFocus()} visibility=${document.visibilityState} active=${document.activeElement?.tagName || '-'}`,
      `userActivation=${navigator.userActivation?.hasBeenActive ?? 'n/a'} gamepadconnected=${connected}`,
      `input.device=${input.device} padType=${input.padType} game.state=${game()?.state} audio=${audio.ctx?.state || 'none'}`,
      `getGamepads: ${pads.length} slot(s)`,
      ...pads.map((gp, i) => {
        if (!gp) return `  [${i}] null`;
        if (typeof gp === 'string') return `  [${i}] ${gp}`;
        const pressed = [...gp.buttons].map((b, j) => (b?.pressed ? j : -1)).filter((j) => j >= 0);
        const axes = [...gp.axes].map((a) => a.toFixed(2)).join(',');
        return `  [${i}] ${gp.id.slice(0, 40)} map=${gp.mapping || '""'} conn=${gp.connected} btn=[${pressed}] axes=[${axes}]`;
      }),
      ...events.map((e) => '  ' + e),
    ];
    box.textContent = lines.join('\n');
  };
}

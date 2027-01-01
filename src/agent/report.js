// お参りのまとめ（文章）：AI の口の report()、画面の「まとめを読む」、絵巻のお参りの終わりで使う
import { t, getLang } from '../core/i18n.js';
import { today } from '../game/frame.js';
import { fortuneText } from '../game/fortune.js';
import { STEPS } from '../ui/Guide.js';

/** visitor：記帳した名前（なければ、絵馬に書いた名前を使う）、done：すんだお作法、coin：お賽銭の呼び名、fortune：{ n, tied }、ema：{ text, name }、way：お参りのしかた（ふつうの 3D なら書かない） */
export function reportText({ visitor = '', done = {}, coin = '', fortune = null, ema = null, way = '' }) {
  const en = getLang() === 'en', sep = en ? ', ' : '・', L = [t('game.title') + (en ? ', ' : '　') + today(), t('agent.r.who', { name: visitor || (done.ema && ema?.name) || t('agent.anon') })]; if (way) L.push(way);
  const a = STEPS.filter((s) => done[s] && s !== 'omikuji' && s !== 'photo'); L.push(a.length ? t('agent.r.steps', { list: a.map((s) => (s === 'saisen' && coin ? t('agent.coin', { step: t('step.saisen'), coin }) : t('step.' + s))).join(sep) }) : t('agent.r.none'));
  if (done.omikuji && fortune) L.push(t(fortune.tied ? 'agent.r.tied' : 'agent.r.kept'), fortuneText(fortune.n, en));
  if (done.ema && ema?.text) L.push(t('agent.r.ema', { text: ema.text + (ema.name ? ` — ${ema.name}` : '') }));
  if (done.photo) L.push(t('agent.r.photo')); return L.join('\n');
}
/** 文章をコピーする。だめなら el の文字を選んだ状態にして false（https でない所では clipboard が使えない） */
export async function copyText(text, el) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 下の手で */ }
  if (el.select) { el.focus(); el.select(); } else { const r = document.createRange(), s = getSelection(); r.selectNodeContents(el); s.removeAllRanges(); s.addRange(r); } return document.execCommand?.('copy') ?? false;
}

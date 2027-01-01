// この神社について（クレジット）。参拝客の行は、名簿（cast/roster.js）から作る：名簿から外した子は、ここからも消える
import { t } from '../core/i18n.js';
import { GUESTS, OWN, nameOf } from '../cast/roster.js';

/** ソースコードの場所 */
export const REPO = 'https://github.com/tanuu5/shiori-shrine';

const p = (k, cls = '') => `<p class="${cls}" data-i18n="about.${k}">${t('about.' + k)}</p>`, h = (k) => `<h3 data-i18n="about.${k}">${t('about.' + k)}</h3>`;
export const aboutHtml = () => `<section id="m-about" class="modal hidden"><div class="card about" data-scroll><h2 data-i18n="about.title">${t('about.title')}</h2>${p('lead', 'lead')}
  <div class="fans">${h('fan')}${p('fan.note')}<dl></dl></div>
  ${h('girl')}${p('girl.note')}${h('make')}${p('make.note')}
  <a href="${REPO}" target="_blank" rel="noopener" data-i18n="about.link">${t('about.link')}</a>
  <button data-act="back" data-i18n="ui.close">${t('ui.close')}</button></div></section>`;

/** 開く前に、参拝客の行をいまの言語で書く */
export function fillAbout(el) {
  const rows = new Map(), dl = el.querySelector('dl'); dl.textContent = '';
  for (const [who, g] of Object.entries(GUESTS)) rows.set(g.of, [...(rows.get(g.of) || []), nameOf(who)]);
  const row = (from, names) => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = from; for (const n of names) { const s = document.createElement('span'); s.textContent = n; b.append(s); } dl.append(a, b); };
  for (const [of, names] of rows) row(t('about.of.' + of), names);
  for (const [who, o] of Object.entries(OWN)) row(o.by || t('about.own'), [nameOf(who)]);
  el.querySelector('.fans').hidden = !dl.childElementCount; el.querySelector('.fans p').hidden = !rows.size;
}
/** 題の画面の、下の一行（非公式の二次創作がいるとき） */
export const hasFans = () => Object.keys(GUESTS).length > 0;

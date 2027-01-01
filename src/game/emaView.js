// 絵馬を、画面の絵（2D のキャンバス）として描く：書いているあいだの見本と、絵巻のお参りで使う。3D の絵馬は rites/ema.js の makeEma
import { emaPicture } from '../world/grounds.js';

/** 言葉の切れ目で分ける（分けられない環境では 1 字ずつ）。「を」「、」などは、前の言葉につける */
function words(l) { if (!Intl.Segmenter) return [...l]; const o = []; for (const { segment: s } of new Intl.Segmenter('ja', { granularity: 'word' }).segment(l)) { const c = [...s].length > 8 ? [...s] : [s]; for (const w of c) if (o.length && /^[ぁ-ん、。！？!?ー]{1,2}$/.test(w) && [...(o[o.length - 1] + w)].length <= 8) o[o.length - 1] += w; else o.push(w); } return o; }
/** 1 行に入る長さで折る（書いた人の改行は残す） */
export function fold(text) {
  const L = []; for (const l of text.trim().split(/\n/)) { const wide = /^[\x00-\x7f\s]*$/.test(l), c = wide ? [...l] : words(l), len = [...l].length, per = wide ? 16 : len > 24 ? 11 : len > 16 ? 9 : 8; if (wide && c.length > per) { let s = ''; for (const w of l.split(/\s+/)) { if ((s + ' ' + w).trim().length > per && s) { L.push(s); s = w; } else s = (s + ' ' + w).trim(); } if (s) L.push(s); } else { let s = ''; for (const w of c) { if ([...(s + w)].length > per && s) { L.push(s); s = ''; } s += w; } L.push(s); } }
  return L.filter((l, i, a) => l || (i && i < a.length - 1)).slice(0, 5).join('\n') || ' ';
}
/** 絵馬を、x・y の所に w × h で描く */
export function drawEma(c, { text, name = '' }, x = 0, y = 0, w = 384, h = 272) {
  const e = emaPicture(fold(text), 3, name).image, k = w / 384, m = 6 * k; c.save(); c.translate(x, y); c.beginPath(); c.moveTo(m, h - m); c.lineTo(m, h * 0.31); c.lineTo(w / 2, m); c.lineTo(w - m, h * 0.31); c.lineTo(w - m, h - m); c.closePath();
  c.save(); c.clip(); c.drawImage(e, 0, 0, w, h); c.restore(); c.strokeStyle = '#6b3f24'; c.lineWidth = 7 * k; c.lineJoin = 'round'; c.stroke(); c.restore();
}

// 写真のふち：白い紙に、神社の名前と日付、栞の朱印
import { asanoha } from './wagara.js';
import { kanji } from './fortune.js';
import { getLang } from '../core/i18n.js';

/** きょうの日付（正月のあいだは「元旦」など、縁起のよい言い方で） */
export function today(d = new Date()) {
  const y = d.getFullYear(), m = d.getMonth() + 1, k = d.getDate();
  if (getLang() === 'en') return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  return `令和${kanji(y - 2018)}年 ${m === 1 && k === 1 ? '元旦' : `${kanji(m)}月${kanji(k)}日`}`;
}
export function framed(shot) {
  // 縦長の画面は、まん中を 3:4 に切り取る
  if (shot.height > shot.width * 1.34) { const o = document.createElement('canvas'); o.width = shot.width; o.height = Math.round((shot.width * 4) / 3); o.getContext('2d').drawImage(shot, 0, -Math.round((shot.height - o.height) * 0.5)); shot = o; }
  // 長い辺を 2000 までにそろえる
  const s = Math.min(1, 2000 / Math.max(shot.width, shot.height)), w = Math.round(shot.width * s), h = Math.round(shot.height * s), u = Math.sqrt(w * h) / 100, m = Math.round(u * 3.2), low = Math.round(u * 13);
  const c = document.createElement('canvas'); c.width = w + 2 * m; c.height = h + m + low; const g = c.getContext('2d');
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, c.width, c.height); asanoha(g, 0, m + h, c.width, low, u * 9, 'rgba(207,59,39,.13)', Math.max(1, u * 0.16));
  g.imageSmoothingQuality = 'high'; g.drawImage(shot, m, m, w, h); g.strokeStyle = 'rgba(201,151,58,.9)'; g.lineWidth = Math.max(1.5, u * 0.22); g.strokeRect(m - u * 0.7, m - u * 0.7, w + u * 1.4, h + u * 1.4);
  const F = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP",serif', y = m + h + low * 0.53, z = u * 5.4; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#2b1a16'; g.font = `800 ${z}px ${F}`; g.fillText('栞神社 初詣', m, y);
  const q = z * 1.5, x = c.width - m - q; g.font = `600 ${z * 0.62}px ${F}`; g.textAlign = 'right'; g.fillText(today(), x - z * 0.45, y + z * 0.08);
  g.save(); g.translate(x + q / 2, y); g.rotate(-0.07); g.fillStyle = '#cf3b27'; g.beginPath(); g.roundRect(-q / 2, -q / 2, q, q, q * 0.13); g.fill(); g.strokeStyle = '#fffaf0'; g.lineWidth = q * 0.035; g.beginPath(); g.roundRect(-q * 0.43, -q * 0.43, q * 0.86, q * 0.86, q * 0.09); g.stroke(); g.fillStyle = '#fffaf0'; g.textAlign = 'center'; g.font = `800 ${q * 0.62}px ${F}`; g.fillText('栞', 0, q * 0.03); g.restore();
  return c;
}

// 晴れ着の生地（キャンバスに描く）。青緑の地に、椿・梅・菊・松と金の霞。すそと袖の下のほうは、ぼかして明るくする。
// 寸法は Kimono.js の型紙に合わせてある（袖：左半分が表、右半分が裏側の面／すそ：横が体をひと回り＋重なり、縦が腰からすそまで）。
import { ume, bud, tsubaki, kiku, matsu, take, kasumi, ground, leafOf, branch, nanten } from '../art/motif.js';
import { rng } from '../world/kit.js';

export const COLOR = { base: '#1f7480', deep: '#175a68', pale: '#f8e7c8', mid: '#7fb9ae', gold: '#e9b84a', red: '#dc3b30', pink: '#f4a3ab', white: '#fff8ec', lining: 0xd8402f, collar: 0xfffaf0, accent: 0xe0482f };

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

/** 地の色：上は青緑、下へぼかして明るく。境目は雲の形にゆらす */
function dye(g, x, y, w, h, from, to, seed) {
  const q = g.createLinearGradient(0, y, 0, y + h);
  q.addColorStop(0, COLOR.base); q.addColorStop(from * 0.7, COLOR.base); q.addColorStop(from, '#2f8790'); q.addColorStop((from + to) / 2, COLOR.mid); q.addColorStop(to, COLOR.pale); q.addColorStop(1, '#fbeed6');
  g.fillStyle = q; g.fillRect(x, y, w, h);
  void seed;
}

const PAL = {
  red: { fill: '#dc3b30', deep: '#a71f2b', light: '#f0664f' }, white: { fill: '#fff6ea', deep: '#f3c9bd', light: '#ffffff', line: '#e59a8f' }, pink: { fill: '#f6a7ae', deep: '#e0697c', light: '#ffd3d2' },
};
/** 花の並び：[種類, x, y, 大きさ, 回転, 色]。x・y は 0〜1 */
function flowers(g, x0, y0, w, h, unit, list) {
  for (const [k, x, y, r, rot = 0, c = 'red'] of list) {
    const X = x0 + x * w, Y = y0 + y * h, R = r * unit;
    if (k === 't') tsubaki(g, X, Y, R, { ...PAL[c], rot, leaves: 2 });
    else if (k === 'u') ume(g, X, Y, R, { rot, ...(c === 'white' ? { fill: '#fff6ea', deep: '#f6b9b4', line: '#e59a8f' } : c === 'red' ? { fill: '#e2483c', deep: '#b3252c' } : {}) });
    else if (k === 'k') kiku(g, X, Y, R, { rot, ...(c === 'pink' ? { fill: '#ffdcd6', deep: '#f08f93', line: '#d9707c' } : {}) });
    else if (k === 'm') matsu(g, X, Y, R, { rot });
    else if (k === 'b') take(g, X, Y, R, { rot });
    else if (k === 'o') bud(g, X, Y, R, { rot, fill: c === 'pink' ? '#f4a3ab' : '#dc3b30' });
    else if (k === 'l') leafOf(g, X, Y, R, rot);
    else if (k === 'n') nanten(g, X, Y, R);
    else if (k === 'g') kasumi(g, X, Y, R * 5, R * 0.62, { seed: rot + 1, fill: c === 'white' ? '#fff6e2' : COLOR.gold, alpha: 0.95 });
  }
}

/** 地紋のように、小さな梅を散らす */
function sprinkle(g, x, y, w, h, n, r, seed) { const R = rng(seed); for (let i = 0; i < n; i++) { const a = R(); ume(g, x + R() * w, y + R() * h, r * (0.7 + 0.5 * R()), { rot: R() * 6, line: null, fill: a < 0.5 ? '#3f97a0' : '#5aa9ab', deep: '#2c8490', heart: '#8fd0c8' }); } }

export function fabric(scale = 1) {
  const S = (v) => Math.round(v * scale), out = {};
  { // 袖：1 枚 1024 × 1280（0.33 m × 0.80 m）
    const [c, g] = canvas(S(2048), S(1280)), W = 1024, H = 1280;
    g.scale(scale, scale);
    for (const k of [0, 1]) {
      const x = k * W;
      g.save(); g.beginPath(); g.rect(x, 0, W, H); g.clip();
      dye(g, x, 0, W, H, 0.44, 0.80, 3 + k);
      sprinkle(g, x, 0, W, H * 0.5, 26, 34, 7 + k);
      flowers(g, x, 0, W, H, 100, k ? [
        ['g', 0.30, 0.50, 1.7, 3], ['g', 0.80, 0.66, 1.9, 5], ['g', 0.25, 0.86, 1.6, 2, 'white'], ['m', 0.16, 0.66, 1.5, 0.1], ['m', 0.90, 0.88, 1.4, -0.2],
        ['t', 0.58, 0.63, 1.9, 0.5], ['t', 0.30, 0.79, 1.6, 2.0, 'white'], ['k', 0.80, 0.52, 1.35, 0.2], ['t', 0.72, 0.84, 1.75, 1.2, 'pink'], ['u', 0.44, 0.92, 0.95, 0.3], ['u', 0.44, 0.47, 0.8, 0.8], ['u', 0.10, 0.90, 0.9, 1.1, 'red'], ['o', 0.60, 0.43, 0.5, 0.4], ['u', 0.90, 0.38, 0.62, 0.4, 'white'], ['n', 0.13, 0.52, 0.55],
      ] : [
        ['g', 0.68, 0.47, 1.9, 1], ['g', 0.20, 0.62, 1.8, 4], ['g', 0.66, 0.90, 1.8, 6, 'white'], ['m', 0.86, 0.60, 1.5, -0.1], ['m', 0.14, 0.86, 1.55, 0.2],
        ['t', 0.40, 0.60, 2.0, 0.2], ['t', 0.70, 0.74, 1.85, 1.6, 'white'], ['t', 0.32, 0.86, 1.8, 2.6, 'pink'], ['k', 0.62, 0.47, 1.3, 0.1], ['k', 0.55, 0.94, 1.2, 0.3, 'pink'], ['u', 0.14, 0.47, 0.95, 0.5], ['u', 0.90, 0.88, 1.0, 0.2, 'red'], ['u', 0.24, 0.36, 0.7, 0.9, 'white'], ['o', 0.84, 0.40, 0.5, 0.2], ['u', 0.80, 0.28, 0.6, 0.1], ['n', 0.10, 0.70, 0.5],
      ]);
      g.restore();
    }
    out.sleeve = c;
  }
  { // すそ：ひと回り＋重なり（0.94 m）× 腰からすそ（0.97 m）。右の端（u = 1）が、いちばん上に重なる前の端
    const [c, g] = canvas(S(2048), S(2048)), W = 2048, H = 2048;
    g.scale(scale, scale);
    dye(g, 0, 0, W, H, 0.50, 0.90, 1);
    sprinkle(g, 0, 0, W, H * 0.55, 90, 36, 21);
    flowers(g, 0, 0, W, H, 100, [
      ['g', 0.78, 0.50, 2.4, 1], ['g', 0.93, 0.63, 2.4, 2], ['g', 0.70, 0.72, 2.5, 3], ['g', 0.50, 0.80, 2.6, 4], ['g', 0.28, 0.76, 2.5, 5], ['g', 0.86, 0.90, 2.3, 6, 'white'], ['g', 0.38, 0.93, 2.3, 7, 'white'], ['g', 0.60, 0.95, 2.0, 8, 'white'],
      ['m', 0.735, 0.585, 1.9, 0.05], ['m', 0.965, 0.78, 1.9, -0.1], ['m', 0.25, 0.88, 1.9, 0.1], ['m', 0.52, 0.72, 1.7, 0], ['m', 0.66, 0.90, 1.7, 0.1],
      ['k', 0.84, 0.60, 1.75, 0.1], ['k', 0.945, 0.50, 1.3, 0.3, 'pink'], ['k', 0.32, 0.84, 1.7, 0.2, 'pink'], ['k', 0.58, 0.84, 1.6, 0],
      ['t', 0.80, 0.73, 2.35, 0.3], ['t', 0.91, 0.70, 2.0, 1.7, 'white'], ['t', 0.89, 0.85, 2.3, 2.5, 'pink'], ['t', 0.73, 0.84, 2.0, 1.0, 'white'], ['t', 0.975, 0.92, 1.9, 0.6], ['t', 0.22, 0.76, 2.0, 1.1], ['t', 0.42, 0.86, 2.1, 0.4], ['t', 0.50, 0.92, 1.8, 2.2, 'pink'], ['t', 0.63, 0.76, 1.9, 1.3], ['t', 0.34, 0.94, 1.7, 0.2, 'white'], ['t', 0.10, 0.82, 1.9, 0.9],
      ['u', 0.765, 0.655, 1.0, 0.2], ['u', 0.86, 0.515, 0.9, 0.5, 'white'], ['u', 0.955, 0.605, 1.0, 1.0, 'red'], ['u', 0.82, 0.935, 1.2, 0.1, 'red'], ['u', 0.70, 0.955, 1.1, 0.9], ['u', 0.465, 0.79, 1.0, 0.4, 'white'], ['u', 0.28, 0.69, 0.9, 0.7], ['u', 0.57, 0.68, 0.9, 0.2, 'red'], ['u', 0.19, 0.93, 1.1, 0.5], ['u', 0.90, 0.40, 0.75, 0.5], ['u', 0.79, 0.41, 0.65, 0.1, 'white'], ['u', 0.97, 0.36, 0.6, 0.6, 'red'],
      ['o', 0.825, 0.46, 0.6, 0.3], ['o', 0.93, 0.44, 0.55, 0.9, 'pink'], ['o', 0.40, 0.73, 0.6, 0.1], ['n', 0.985, 0.66, 0.6], ['n', 0.545, 0.88, 0.6],
    ]);
    // 前の重なりの端と、たての折り目の影（絵として描く。青緑を少し暗く）
    g.globalCompositeOperation = 'multiply';
    for (const [u, w, a] of [[0.955, 26, 0.30], [0.84, 30, 0.22], [0.765, 22, 0.26], [0.69, 30, 0.28], [0.60, 24, 0.2], [0.44, 26, 0.2], [0.335, 24, 0.26], [0.235, 20, 0.22]]) {
      const x = u * W, q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, `rgba(70,80,140,${a})`); q.addColorStop(0.45, `rgba(70,80,140,${a * 0.8})`); q.addColorStop(0.85, 'rgba(70,80,140,0)');
      g.fillStyle = q; g.beginPath(); g.moveTo(x - w * 0.2, 0); g.quadraticCurveTo(x + w * 0.7, H * 0.4, x + w * 0.1, H * 0.86); g.quadraticCurveTo(x - w * 0.5, H * 0.4, x + w * 0.25, 0); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    out.lower = c;
  }
  { // 胴：ひと回り（u 0.5 が前の真ん中、0.25 が本人の右、0.75 が左）× 衿から帯の下まで
    const [c, g] = canvas(S(2048), S(1024)), W = 2048, H = 1024;
    g.scale(scale, scale);
    g.fillStyle = COLOR.base; g.fillRect(0, 0, W, H);
    sprinkle(g, 0, 0, W, H, 60, 36, 31);
    flowers(g, 0, 0, W, H, 100, [
      ['g', 0.66, 0.40, 2.0, 2], ['g', 0.31, 0.50, 1.7, 5], ['m', 0.72, 0.24, 1.5, 0.1], ['t', 0.655, 0.32, 1.9, 0.4], ['t', 0.71, 0.45, 1.6, 1.5, 'white'], ['u', 0.60, 0.47, 0.95, 0.2], ['u', 0.69, 0.15, 0.85, 0.6, 'red'], ['k', 0.77, 0.36, 1.2, 0.2, 'pink'],
      ['t', 0.30, 0.42, 1.5, 2.1, 'pink'], ['u', 0.26, 0.28, 0.9, 0.3, 'white'], ['u', 0.35, 0.54, 0.8, 0.9], ['o', 0.37, 0.36, 0.5, 0.2], ['t', 0.02, 0.35, 1.8, 0.3], ['k', 0.93, 0.42, 1.5, 0.1], ['u', 0.09, 0.45, 1.0, 0.4],
    ]);
    out.torso = c;
  }
  { // 帯：金地に亀甲、朱の帯に七宝。u はひと回り（0.5 が前）
    const [c, g] = canvas(S(2048), S(512)), W = 2048, H = 512;
    g.scale(scale, scale);
    g.fillStyle = '#edbf57'; g.fillRect(0, 0, W, H);
    ground(g, 'kikko', 0, 0, W, H, 92, { line: '#c98f2c', alt: '#f6d98d', width: 0.05 });
    for (const [y, h] of [[0, 46], [H - 46, 46]]) { g.fillStyle = '#d23a2e'; g.fillRect(0, y, W, h); ground(g, 'shippo', 0, y, W, h, 46, { line: '#f3c96a', width: 0.06 }); }
    g.fillStyle = '#fff3d6'; g.fillRect(0, 46, W, 7); g.fillRect(0, H - 53, W, 7);
    for (let i = 0; i < 10; i++) { const x = (i + 0.5) * (W / 10), y = H / 2; if (i & 1) { tsubaki(g, x, y, 92, { ...PAL.red, rot: 0.3 * i }); ume(g, x + 78, y + 88, 38, { rot: i }); ume(g, x - 84, y - 84, 36, { rot: i, fill: '#fff6ea', deep: '#f6b9b4', line: '#e59a8f' }); } else { kiku(g, x, y, 84, { rot: 0.1 * i, fill: '#fff6e6', deep: '#f0a9a2', line: '#cf6e66' }); matsu(g, x + 84, y - 84, 50); matsu(g, x - 82, y + 90, 46); } }
    out.obi = c;
  }
  return out;
}
export { branch };

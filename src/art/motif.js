// 和の柄をキャンバスに描く道具：椿・梅・菊・松・竹・霞・地紋。晴れ着の生地、おみくじ、絵馬、画面の飾りで使い回す。
// 友禅の「糸目」にならって、どの形にも細い明るい線を回してある（line を null にすると引かない）。
const TAU = Math.PI * 2;
export const LINE = '#fff1d6';

function inkOf(g, r, line, k = 0.045) { if (!line) return false; g.strokeStyle = line; g.lineWidth = Math.max(r * k, 1); g.lineJoin = g.lineCap = 'round'; return true; }
function shade(g, r, a, b, c = null) { const q = g.createRadialGradient(0, 0, r * 0.05, 0, 0, r); q.addColorStop(0, a); if (c) q.addColorStop(0.55, c); q.addColorStop(1, b); return q; }
const put = (g, x, y, rot, s, f) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s); f(); g.restore(); };

/** 梅。丸い花びら 5 枚 */
export function ume(g, x, y, r, { fill = '#f6a3ac', deep = '#e0566c', rot = 0, line = LINE, heart = '#f7cf62' } = {}) {
  put(g, x, y, rot, r, () => {
    g.fillStyle = shade(g, 1, deep, fill, fill);
    const on = inkOf(g, 1, line, 0.05); g.lineWidth = 0.05;
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU - Math.PI / 2; g.beginPath(); g.arc(Math.cos(a) * 0.54, Math.sin(a) * 0.54, 0.44, 0, TAU); g.fill(); if (on) g.stroke(); }
    g.beginPath(); g.arc(0, 0, 0.34, 0, TAU); g.fill();
    g.strokeStyle = heart; g.lineWidth = 0.045; g.fillStyle = heart;
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + 0.3, l = i % 2 ? 0.44 : 0.56; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); g.stroke(); g.beginPath(); g.arc(Math.cos(a) * l, Math.sin(a) * l, 0.055, 0, TAU); g.fill(); }
    g.beginPath(); g.arc(0, 0, 0.12, 0, TAU); g.fill();
  });
}

/** つぼみ */
export function bud(g, x, y, r, { fill = '#e0566c', rot = 0, line = LINE } = {}) {
  put(g, x, y, rot, r, () => { g.fillStyle = fill; g.beginPath(); g.arc(0, 0, 0.5, 0, TAU); g.fill(); if (inkOf(g, 1, line)) { g.lineWidth = 0.07; g.stroke(); } g.fillStyle = '#7a4a3a'; g.beginPath(); g.ellipse(0, 0.42, 0.24, 0.16, 0, 0, TAU); g.fill(); });
}

/** 椿。重なった厚い花びらと、黄色いしべ */
export function tsubaki(g, x, y, r, { fill = '#d9382f', deep = '#a61f2a', light = '#f0664f', rot = 0, line = LINE, leaves = 2, leaf = '#2f6b4d' } = {}) {
  put(g, x, y, rot, r, () => {
    for (let i = 0; i < leaves; i++) { const a = [0.5, 2.5, -1.2, 3.9][i]; leafOf(g, Math.cos(a) * 0.72, Math.sin(a) * 0.72, 1.05, a, leaf, line); }
    const on = (w) => { if (line) { g.strokeStyle = line; g.lineWidth = w; g.lineJoin = 'round'; g.stroke(); } };
    const P = (a, d, w, h, c) => { g.save(); g.rotate(a); g.translate(0, -d); g.fillStyle = c; g.beginPath(); g.moveTo(0, h * 0.62); g.bezierCurveTo(-w, h * 0.5, -w * 1.1, -h * 0.55, -w * 0.28, -h * 0.55); g.quadraticCurveTo(0, -h * 0.42, w * 0.28, -h * 0.55); g.bezierCurveTo(w * 1.1, -h * 0.55, w, h * 0.5, 0, h * 0.62); g.closePath(); g.fill(); on(0.045); g.restore(); };
    const A = g.createLinearGradient(0, -0.5, 0, 0.5); A.addColorStop(0, light); A.addColorStop(0.5, fill); A.addColorStop(1, deep);
    for (let i = 0; i < 5; i++) P((i / 5) * TAU + 0.2, 0.50, 0.50, 0.92, A);
    const B = g.createLinearGradient(0, -0.4, 0, 0.4); B.addColorStop(0, fill); B.addColorStop(1, deep);
    for (let i = 0; i < 3; i++) P((i / 3) * TAU + 0.9, 0.26, 0.38, 0.62, B);
    g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(0, 0, 0.2, 0, TAU); g.fill();
    g.strokeStyle = '#f4d98a'; g.lineWidth = 0.035; g.fillStyle = '#f3b52e';
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, l = i % 2 ? 0.2 : 0.27; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); g.stroke(); g.beginPath(); g.arc(Math.cos(a) * l, Math.sin(a) * l, 0.045, 0, TAU); g.fill(); }
  });
}

export function leafOf(g, x, y, s, rot, fill = '#2f6b4d', line = LINE) {
  put(g, x, y, rot, s, () => { g.fillStyle = fill; g.beginPath(); g.moveTo(-0.15, 0); g.bezierCurveTo(0.1, -0.34, 0.62, -0.30, 0.95, 0); g.bezierCurveTo(0.62, 0.30, 0.1, 0.34, -0.15, 0); g.closePath(); g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 0.035; g.stroke(); g.beginPath(); g.moveTo(-0.1, 0); g.quadraticCurveTo(0.4, 0.05, 0.86, 0); for (let i = 1; i < 5; i++) { const t = i * 0.17; g.moveTo(t, 0.02); g.lineTo(t + 0.15, -0.15); g.moveTo(t, 0.02); g.lineTo(t + 0.15, 0.17); } g.lineWidth = 0.022; g.stroke(); } });
}

/** 菊 */
export function kiku(g, x, y, r, { fill = '#fff4dc', deep = '#f4c86a', rot = 0, line = '#d99c3a', n = 16, heart = '#e9a93a' } = {}) {
  put(g, x, y, rot, r, () => {
    const ring = (m, d, w, h, off) => { for (let i = 0; i < m; i++) { g.save(); g.rotate((i / m) * TAU + off); g.beginPath(); g.moveTo(0, -d * 0.2); g.bezierCurveTo(-w, -d * 0.5, -w, -d - h * 0.2, 0, -d - h * 0.3); g.bezierCurveTo(w, -d - h * 0.2, w, -d * 0.5, 0, -d * 0.2); g.closePath(); const q = g.createLinearGradient(0, 0, 0, -d - h * 0.3); q.addColorStop(0, deep); q.addColorStop(0.6, fill); g.fillStyle = q; g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 0.022; g.stroke(); } g.restore(); } };
    ring(n, 0.82, 0.13, 0.5, 0); ring(n, 0.56, 0.11, 0.4, Math.PI / n); ring(Math.round(n * 0.7), 0.32, 0.09, 0.3, 0);
    g.fillStyle = heart; g.beginPath(); g.arc(0, 0, 0.13, 0, TAU); g.fill();
  });
}

/** 松。針の扇を重ねた、雲のような形 */
export function matsu(g, x, y, r, { fill = '#3f7d5c', deep = '#25573f', rot = 0, line = LINE } = {}) {
  put(g, x, y, rot, r, () => {
    const lobe = (cx, cy, q) => { g.beginPath(); g.moveTo(cx - q, cy); for (let i = 0; i < 5; i++) { const a = Math.PI + ((i + 0.5) / 5) * Math.PI; g.arc(cx + Math.cos(a) * q * 0.72, cy + Math.sin(a) * q * 0.58, q * 0.34, a - 1.5, a + 1.5); } g.lineTo(cx + q, cy); g.closePath(); const k = g.createLinearGradient(0, cy - q, 0, cy); k.addColorStop(0, fill); k.addColorStop(1, deep); g.fillStyle = k; g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 0.035; g.lineJoin = 'round'; g.stroke(); g.lineWidth = 0.018; g.beginPath(); for (let i = -4; i <= 4; i++) { const a = -Math.PI / 2 + i * 0.3; g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * q * 0.78, cy + Math.sin(a) * q * 0.66); } g.stroke(); } };
    lobe(0, -0.34, 0.46); lobe(-0.46, 0.12, 0.52); lobe(0.48, 0.16, 0.5); lobe(0, 0.5, 0.6);
  });
}

/** 竹の葉 */
export function take(g, x, y, r, { fill = '#7fae5e', rot = 0, line = LINE } = {}) {
  put(g, x, y, rot, r, () => { for (const a of [-0.75, 0, 0.75]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-0.2, 0.3, -0.14, 0.75, 0, 1.05); g.bezierCurveTo(0.14, 0.75, 0.2, 0.3, 0, 0); g.fillStyle = fill; g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 0.035; g.stroke(); g.beginPath(); g.moveTo(0, 0.05); g.lineTo(0, 0.9); g.lineWidth = 0.018; g.stroke(); } g.restore(); } });
}

/** 枝（梅など）。点の並びを、先細りの太い線で */
export function branch(g, pts, w, color = '#6b4636', line = LINE) {
  for (const [c, k] of line ? [[line, 1.35], [color, 1]] : [[color, 1]]) { g.strokeStyle = c; g.lineCap = g.lineJoin = 'round'; for (let i = 0; i + 1 < pts.length; i++) { g.lineWidth = w * (1 - (0.75 * i) / pts.length) * k; g.beginPath(); g.moveTo(...pts[i]); g.lineTo(...pts[i + 1]); g.stroke(); } }
}

/** 霞（すやり霞）：丸い端の帯を段々に重ねる */
export function kasumi(g, x, y, w, h, { fill = '#e9bd5a', line = null, alpha = 1, seed = 1 } = {}) {
  g.save(); g.globalAlpha *= alpha; g.fillStyle = fill;
  const r = h / 2, bar = (a, b, yy) => { g.beginPath(); g.roundRect(a, yy, b - a, h, r); g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = h * 0.07; g.stroke(); } };
  const q = (i) => ((Math.sin(seed * 12.9 + i * 78.2) * 43758.5) % 1 + 1) % 1;
  bar(x - w * 0.5, x + w * (0.22 + 0.2 * q(1)), y - h); bar(x - w * (0.30 + 0.15 * q(2)), x + w * 0.5, y); bar(x - w * 0.42, x + w * (0.12 + 0.2 * q(3)), y + h);
  g.restore();
}

/** くり返しの地紋。kind：shippo（七宝）・kikko（亀甲）・asanoha（麻の葉）・seigaiha（青海波）・ichimatsu（市松）・yabane（矢絣） */
export function ground(g, kind, x0, y0, W, H, s, { line = '#fff1d6', fill = null, alt = null, width = 0.06 } = {}) {
  g.save(); g.beginPath(); g.rect(x0, y0, W, H); g.clip();
  if (fill) { g.fillStyle = fill; g.fillRect(x0, y0, W, H); }
  g.strokeStyle = line; g.lineWidth = s * width; g.lineJoin = 'round';
  if (kind === 'shippo') for (let y = y0 - s; y < y0 + H + s; y += s) for (let x = x0 - s; x < x0 + W + s; x += s) for (const o of [0, 0.5]) { g.beginPath(); g.arc(x + o * s, y + o * s, s * 0.5, 0, TAU); g.stroke(); }
  else if (kind === 'kikko') { const h = s * 0.8660254; for (let r = -1, y = y0; y < y0 + H + s; r++, y += s * 0.75) for (let x = x0 - s + (r & 1 ? h / 2 : 0); x < x0 + W + s; x += h) { const P = (k) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + Math.PI / 6; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * s * 0.5 * k, y + Math.sin(a) * s * 0.5 * k); } g.closePath(); }; P(1); g.stroke(); if (alt) { P(0.5); g.fillStyle = alt; g.fill(); } } }
  else if (kind === 'seigaiha') for (let r = 0, y = y0; y < y0 + H + s; r++, y += s * 0.25) for (let x = x0 - s + (r & 1 ? s / 2 : 0); x < x0 + W + s; x += s) { g.beginPath(); g.arc(x, y, s * 0.5, 0, TAU); g.fillStyle = alt || fill || '#000'; g.fill(); for (const k of [0.47, 0.33, 0.19]) { g.beginPath(); g.arc(x, y, s * k, Math.PI, TAU); g.stroke(); } }
  else if (kind === 'ichimatsu') { g.fillStyle = alt || line; for (let j = 0; j * s < H; j++) for (let i = 0; i * s < W; i++) if ((i + j) & 1) g.fillRect(x0 + i * s, y0 + j * s, s, s); }
  else if (kind === 'yabane') for (let i = 0; i * s < W; i++) for (let j = -2; j * s < H + s; j += 2) { const x = x0 + i * s, y = y0 + j * s + (i & 1 ? s : 0); g.fillStyle = alt || line; g.beginPath(); g.moveTo(x, y); g.lineTo(x + s / 2, y + s * 0.5); g.lineTo(x + s, y); g.lineTo(x + s, y + s); g.lineTo(x + s / 2, y + s * 1.5); g.lineTo(x, y + s); g.closePath(); g.fill(); }
  else if (kind === 'asanoha') { const h = s * 0.8660254, tri = (a, b, c) => { const m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.closePath(); for (const p of [a, b, c]) { g.moveTo(...m); g.lineTo(...p); } g.stroke(); }; for (let r = -1, y = y0 - h; y < y0 + H + h; r++, y += h) for (let x = x0 - s * 1.5 + (r & 1 ? s / 2 : 0); x < x0 + W + s; x += s) { tri([x, y], [x + s, y], [x + s / 2, y + h]); tri([x + s, y], [x + s * 1.5, y + h], [x + s / 2, y + h]); } }
  g.restore();
}

/** 南天の実 */
export function nanten(g, x, y, r, { fill = '#d8352c', line = LINE } = {}) {
  const P = [[0, 0], [0.5, 0.16], [-0.46, 0.2], [0.2, 0.55], [-0.24, 0.62], [0.62, 0.66], [0.02, 1.02]];
  for (const [a, b] of P) { g.fillStyle = fill; g.beginPath(); g.arc(x + a * r, y + b * r, r * 0.26, 0, TAU); g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = r * 0.06; g.stroke(); } g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(x + a * r - r * 0.08, y + b * r - r * 0.09, r * 0.06, 0, TAU); g.fill(); }
}

/** 栞（リボンの付いた、切れ込みのある札） */
export function shiori(g, x, y, w, h, { fill = '#e0482f', ribbon = '#e9b84a', line = LINE, rot = 0 } = {}) {
  put(g, x, y, rot, 1, () => { g.fillStyle = fill; g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2, -h / 2); g.lineTo(w / 2, h / 2); g.lineTo(0, h / 2 - w * 0.34); g.lineTo(-w / 2, h / 2); g.closePath(); g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = w * 0.06; g.lineJoin = 'round'; g.stroke(); } g.fillStyle = ribbon; g.beginPath(); g.arc(0, -h / 2 + w * 0.26, w * 0.11, 0, TAU); g.fill(); });
}

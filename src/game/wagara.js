/** 麻の葉の線（キャンバス）。size：六角形の幅 */
export function asanoha(g, x0, y0, w, h, size, color, width) {
  const a = size / 2, H = a * Math.sqrt(3); g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'butt'; g.beginPath();
  for (let r = -1, y = y0 - H; y < y0 + h + H; r++, y += H) for (let x = x0 - size + (r & 1 ? a : 0); x < x0 + w + size; x += size) for (const s of [1, -1]) {
    // 正三角形（上向き・下向き）：3 辺と、中心へ向かう線、中心から頂点への折れ線
    const A = [x, y], B = [x + size, y], C = [x + a, y + s * H], M = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3];
    g.moveTo(...A); g.lineTo(...C); if (s > 0) { g.moveTo(...A); g.lineTo(...B); } for (const P of [A, B, C]) { g.moveTo(...P); g.lineTo(...M); }
  }
  g.stroke(); g.restore();
}

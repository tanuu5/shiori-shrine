// 腕と指の形。場所は、立ち姿のときの m（胸の骨に付いて動く。前が -Y、本人の左が +X）。g ＝ 左は 1、右は -1。
//   at 手首、finger 指の向き、palm 手のひらの向き、pole ひじの出る向き、fingers 指の曲げ（度）、flat 合わせた手の指（0〜1）
//   pair 両手がまん中で重なる形。向きが大きく変わるあいだ、手を左右へ開いて、すれ違って交差しないようにする（Girl.reachFor）
export const SOFT = { thumb: [-2, 4, 6, 8], index: [14, 20, 12, 1], middle: [18, 26, 14, 0], ring: [20, 30, 16, 0], pinky: [20, 30, 16, -2] };
export const FLAT = { thumb: [2, 6, 6, 10], index: [1, 3, 2, 0], middle: [0, 2, 2, 0], ring: [1, 3, 2, 0], pinky: [2, 5, 3, 0] };
export const FOLD = { thumb: [4, 10, 10, 2], index: [6, 10, 6, 0], middle: [8, 12, 6, 0], ring: [10, 14, 8, 0], pinky: [12, 16, 8, 0] };
/** 棒をにぎる形。fingers と、棒の通り道（手首から指のほうへ along、手のひらから外へ out、斜めに横切る角度 slant）は、ひと組。
 *  指の骨・皮の厚みを測り、「棒に食い込まず、すき間なく巻きつく」を条件に、計算で探した値。
 *  片方だけ変えると、棒が指を貫いたり、親指が小指の側へ突き出たりする */
export const ROD = { along: 0.0448, out: 0.0225, slant: 29.5, fingers: { thumb: [-22, 20, 21, -9], index: [72, 78, 40, 0], middle: [74, 84, 47, 0], ring: [74, 79, 54, 0], pinky: [63, 69, 50, 0] } };   // 細い柄（半径 7 mm）
export const CORD = { along: 0.0704, out: 0.0581, slant: 22.4, fingers: { thumb: [-2, 1, -2, 26], index: [0, 18, 16, 0], middle: [-5, 28, 14, 0], ring: [-8, 24, 14, 0], pinky: [-10, 11, 15, 0] } };   // 太い緒（半径 4.7 cm）
// 元の形（ぜんぶ 0）で、親指は手のひらの上に来ている。正に曲げると、手のひらを横切って小指の側へ行く。わきへ出すには、負に曲げて、開く（4 つめ）
/** 水をうける：浅くくぼめて、親指はわきへ */
export const CUP = { thumb: [-10, 4, 8, 16], index: [12, 8, 4, -1], middle: [12, 8, 4, 0], ring: [14, 10, 5, 1], pinky: [18, 12, 6, 3] };
/** 小銭をのせる：ほとんど平らな手のひら */
export const DISH = { thumb: [-14, 2, 6, 26], index: [2, -4, -4, -1], middle: [2, -4, -4, 0], ring: [4, -3, -3, 1], pinky: [7, -2, -2, 3] };
/** 紙や板の端を、親指と人さし指のよこではさむ */
export const CARD = { thumb: [5, 5, 8, -2], index: [20, 24, 10, 0], middle: [28, 34, 14, 0], ring: [36, 42, 18, 0], pinky: [40, 46, 20, 0] };
export const PEACE = { thumb: [8, 12, 28, -8], index: [0, 0, 0, -11], middle: [0, 2, 0, 11], ring: [74, 86, 46, 0], pinky: [76, 86, 46, 0] };
export const PINCH = { thumb: [20, 16, 14, 0], index: [44, 42, 22, 0], middle: [50, 50, 26, 0], ring: [56, 58, 30, 0], pinky: [58, 60, 32, 0] };
const side = (s) => (s === 'L' ? 1 : -1);
const D = Math.PI / 180;
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** 棒 a をにぎる手の、指の向き。deg：棒のまわりに手を回す角度（0 ＝ 手の甲が真上、90 ＝ 手のひらが体の内側を向く） */
function around(s, a, up, deg) {
  const d = a[0] * up[0] + a[1] * up[1] + a[2] * up[2], e = norm(up.map((x, i) => x - a[i] * d)), q = cross(a, e), g = side(s), t = deg * D, n = e.map((x, i) => -x * Math.cos(t) + q[i] * g * Math.sin(t));
  return s === 'R' ? cross(n, a) : cross(a, n);
}
/** 棒をにぎる：P ＝ 棒の上の点（にぎりの中心）、finger ＝ 指の向き（数なら、棒のまわりに手を回す角度 → around）、axis ＝ 棒の向き（親指の側が正）、of ＝ 棒の種類（ROD・CORD）。
 *  Blender の座標（前が -Y）でも、world: true で three の座標でも、同じ書き方でよい（どちらも右手系） */
export function fist(s, P, finger, axis, { pole, rate, world = true, of = ROD } = {}) {
  const a = norm(axis), f0 = typeof finger === 'number' ? around(s, a, world ? [0, 1, 0] : [0, 0, 1], finger) : norm(finger), d = a[0] * f0[0] + a[1] * f0[1] + a[2] * f0[2], f = norm(f0.map((x, i) => x - a[i] * d)), c = Math.cos(of.slant * D), n = Math.sin(of.slant * D);
  const u = f.map((v, i) => v * c + a[i] * n), palm = s === 'R' ? cross(a, f) : cross(f, a);
  return { at: P.map((v, i) => v - u[i] * of.along - palm[i] * of.out), finger: u, palm, pole: pole || [side(s) * 0.7, 0.25, -0.65], fingers: of.fingers, rate, world };
}

/** はさむ所（親指の先と、人さし指のよこの、あいだ）を P に置く（世界の座標）。finger：指の向き、palm：手のひらの向き。指は CARD の形 */
export const clip = (s, P, finger, palm, o = {}) => {
  const f = norm(finger), d = f[0] * palm[0] + f[1] * palm[1] + f[2] * palm[2], n = norm(palm.map((v, i) => v - f[i] * d)), k = cross(f, n).map((v) => v * (s === 'L' ? -1 : 1));
  return { world: true, at: P.map((v, i) => v - f[i] * 0.090 - n[i] * 0.039 + k[i] * 0.006), finger: f, palm: n, fingers: CARD, ...o };
};

export const POSES = {
  /** 帯の前で手を重ねる（着物の立ち方）。左が上 */
  rest: (s) => { const g = side(s); return { at: [g * 0.072, s === 'L' ? -0.206 : -0.184, s === 'L' ? 1.040 : 1.030], finger: [-g * 0.86, -0.06, -0.50], palm: [0, 1, -0.10], pole: [g * 0.80, 0.30, -0.50], fingers: FOLD, pair: true }; },
  /** 手を合わせる。raise：目の前まで上げる（一人称）、gap：手のひらのすき間（打つとき） */
  pray: (s, { raise = 0, gap = 0 } = {}) => {
    const g = side(s), lean = (12 - 4 * raise) * D, palm = 0.024 + gap / 2, close = (8 - Math.min(Math.max(gap * 80, 0), 14)) * D, k = (a, b) => a + (b - a) * raise;
    return { at: [g * palm, k(-0.272, -0.365), k(1.150, 1.255)], finger: [-g * Math.sin(close), -Math.sin(lean), Math.cos(lean)], palm: [-g, 0, 0], pole: [g * 0.62, 0.17, -0.80], fingers: FLAT, flat: 1, pair: true };
  },
  /** ピース（右手）。左手は、帯の前 */
  peace: (s) => (s === 'R' ? { at: [-0.225, -0.225, 1.285], finger: [-0.10, -0.12, 1], palm: [0.20, -1, -0.1], pole: [-0.22, 0.25, -1], fingers: PEACE } : POSES.rest('L')),
  /** 手をふる（右手）。左手は、右の袖口をそっと押さえる */
  wave: (s, { t = 0, fp = false } = {}) => (fp ? (s === 'R'
    ? { at: [-0.205 - 0.018 * Math.sin(t * 8), -0.400, 1.315], finger: [-0.06 - 0.36 * Math.sin(t * 8), -0.16, 1], palm: [0.12, -1, 0], pole: [-0.70, 0.1, -0.7], fingers: FLAT, rate: 14 }
    : POSES.rest('L')) : s === 'R'
    ? { at: [-0.205 - 0.016 * Math.sin(t * 7), -0.205, 1.345], finger: [-0.10 - 0.34 * Math.sin(t * 7), -0.10, 1], palm: [0.05, -1, 0], pole: [-0.75, 0.1, -0.66], fingers: FLAT }
    : { at: [-0.085, -0.225, 1.165], finger: [-0.90, -0.15, 0.30], palm: [0, 0.9, 0.3], pole: [0.8, 0.1, -0.6], fingers: SOFT }),
};

// アセット（public/ に置いた画像・音・モデル）の URL を 1 か所で決める。
//   loader.load(asset('tex/wall.jpg'))
//
// なぜ要るか：'./tex/wall.jpg' のような相対パスは「開いているページ」から解決されるので、
// ゲーム（/index.html）では動いても、確認台（/dev/viewer.html）から同じモジュールを読むと /dev/tex/… を探してしまう。
// - 開発サーバー：public/ はサイトの根（/）にあるので、どのページからでも '/tex/…' で届く
// - 公開ビルド：base: './' なので index.html からの相対（GitHub Pages のサブパスでも動く）
// ほかの場所に置くとき（CDN など）は setAssetBase() で変える。
//
// src/ の中に置いて import するアセット（new URL('./x.png', import.meta.url)）は、Vite がどのページからでも解決するので、これは要らない。

let base = (() => {
  try {
    if (import.meta.env?.DEV) return '/';
    if (import.meta.env?.BASE_URL) return import.meta.env.BASE_URL;
  } catch { /* Vite 以外 */ }
  return './';
})();

export function setAssetBase(url) { base = url.endsWith('/') ? url : url + '/'; }
export const assetBase = () => base;
export const asset = (path) => base + String(path).replace(/^\.?\//, '');

/** 読み込みを、うまくいくまで 4 回までやり直す（0.4・0.8・1.6 秒あけて）。電波の弱い所で、1 つ読み損ねただけで始まらなくなるのを防ぐ。
 *  ファイルそのものが無い（404）ときは、くり返さない */
export async function again(load, times = 4) {
  for (let i = 1; ; i++) { try { return await load(); } catch (e) { if (i >= times || e?.response?.status === 404 || e?.status === 404) throw e; await new Promise((r) => setTimeout(r, 200 * 2 ** i)); } }
}

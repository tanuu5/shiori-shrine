// 端末の計算（JavaScript）の速さ。
// iPhone・iPad の Safari（iOS 27 で確かめた）は、http:// のページ（localhost を除く）と「ロックダウンモード」では、安全のために JavaScript の高速化（JIT）を止める。
// 計算が 20〜30 倍遅くなり、布や髪の計算だけで 1 コマ 60 ミリ秒かかった（https:// なら 2 ミリ秒）。絵を描く速さは変わらないので、解像度を下げても軽くならない。
// そういう端末と、古いスマホのために、起動のときに 1 回だけ測って、遅ければ軽い計算に切り替える（?pace=lite / ?pace=full で固定できる）。
let slow = null, took = 0;
export function slowScript() {
  if (slow !== null) return slow;
  const q = new URLSearchParams(globalThis.location?.search || '').get('pace'), a = new Float64Array(4096).fill(0.5), run = (n) => { let s = 0; for (let k = 0; k < n; k++) for (let i = 0; i < 4096; i++) { a[i] = a[i] * 0.999 + 0.0005; s += a[i]; } return s; };
  run(40); const t = []; for (let i = 0; i < 3; i++) { const t0 = performance.now(); run(50); t.push(performance.now() - t0); } took = Math.min(...t);   // 速い端末で 0.3 ミリ秒、高速化が止まっていると 15 ミリ秒以上
  slow = q === 'lite' || (q !== 'full' && took > 3); if (slow) console.info(`計算の遅い端末（${took.toFixed(1)}）：軽い計算にします`); return slow;
}
export const paceInfo = () => ({ slow, took });

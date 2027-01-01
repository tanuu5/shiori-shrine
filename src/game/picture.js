// できた絵（おみくじ・写真）を、端末に残す。スマホは共有の画面（写真に保存・送る）、パソコンはダウンロード
/** 先にファイルにしておく。スマホの共有の画面は、さわった直後でないと開けないことがあるため */
export function prepare(canvas, name) { return (canvas._file ||= new Promise((r) => canvas.toBlob((b) => r((canvas._ready = b && new File([b], name, { type: 'image/png' }))), 'image/png'))); }
export async function savePicture(canvas, name, title) {
  const file = canvas._ready || (await prepare(canvas, name)); if (!file) return false;
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
}

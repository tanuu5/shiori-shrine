// 曲の「録音の楽器」版（public/music/*.m4a。pipeline/music_gb.py が作る）を、継ぎ目なくくり返す。使い方は Sequencer と同じ（start / stop）。
// ファイルは「輪の終わりの 0.25 秒 ＋ 輪 1 周 ＋ 輪のはじめの 0.6 秒」。圧縮した音は、頭に短い無音が入ることがあり、その長さもブラウザーで違う。
// 輪の途中で、ちょうど 1 周ぶん戻れば、無音の長さによらず、継ぎ目が出ない。
import { SONGS } from './songs.js';
import { asset, again } from '../core/assets.js';

const PRE = 0.25, sounds = new Map();   // 読み込んだ音（曲の id → Promise）
/** 曲 1 周の長さ（秒） */
export const lapOf = (s) => (Math.max(...Object.values(s.tracks).map((t) => t.bars.length)) * 16 * 60) / s.bpm / 4;
/** 曲を読み込む（同じ曲は 1 回だけ）。読めなければ null */
export function load(ctx, id) {
  if (!sounds.has(id)) sounds.set(id, again(async () => { const r = await fetch(asset(`music/${id}.m4a`)); if (!r.ok) throw Object.assign(new Error(String(r.status)), { status: r.status }); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)).catch((e) => { console.warn('[audio] 録音の曲が読めない', id, e); sounds.delete(id); return null; }));
  return sounds.get(id);
}

export class Recorded {
  constructor(ctx, out, id, sound) {
    const lap = lapOf(SONGS[id]), s = (this.s = ctx.createBufferSource()); this.ctx = ctx; this.gain = ctx.createGain(); this.gain.gain.value = 0;
    s.buffer = sound; s.loop = true; s.loopStart = PRE + 0.2; s.loopEnd = PRE + 0.2 + lap; s.connect(this.gain).connect(out.dry);   // 響きは、録音のほうに入っている
  }
  start(at, fadeIn = 0.3) { const g = this.gain.gain; g.setValueAtTime(0.0001, at); g.linearRampToValueAtTime(1, at + Math.max(0.01, fadeIn)); this.s.start(at, PRE); }
  stop(fadeOut = 0.5) { const t = this.ctx.currentTime, g = this.gain.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + Math.max(0.02, fadeOut)); try { this.s.stop(t + fadeOut + 0.1); } catch { /* まだ始まっていない */ } setTimeout(() => this.gain.disconnect(), (fadeOut + 0.5) * 1000); }
}

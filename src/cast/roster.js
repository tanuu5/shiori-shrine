// 参拝客の名簿。ここに書いてある子だけが、境内に来る。
//
// ■ 外す　その子の行を消す（先頭に // を付けてもよい）。立っていた所には、のこりの子が立ち、アプリの中のクレジットからも消える。
//         モデルのファイル（public/cast/<名前>.glb）も、いっしょに消してよい。絵巻のお参りの絵（public/emaki/）と、リンクのカード（public/ogp.jpg）には写ったままなので、いっしょに撮り直す。
// ■ 足す　モデル（.glb か .vrm）を public/cast/ に置いて、下の OWN に書く。くわしくは docs/uchinoko.md
import { getLang, t } from '../core/i18n.js';

/** はじめからいる子。モデルは public/cast/<名前>.glb。of：もとのキャラクター（クレジットの行。i18n の about.of.<of>） */
export const GUESTS = {
  spark: { of: 'minis' },    // 青い星
  cat: { of: 'minis' },      // 赤い、ねこ耳
  heart: { of: 'minis' },    // 黄色いハート
  blob: { of: 'minis' },     // 緑のしずく
  jolly: { of: 'muse' },     // クリーム色の、もふもふ
  goma: { of: 'muse' },      // ぶどう色の着ぐるみ
  shika: { of: 'muse' },     // しかの着ぐるみ（授与所にも座っている）
  nui: { of: 'muse' },       // 茶色いずきんの、ぬいぐるみ
  clawd: { of: 'clawd' },    // オレンジ色の、四角いカニ
  codex: { of: 'codex' },    // 青い雲の、画面の顔
};

/** 自分の子。書くこと：
 *    file：public/cast/ に置いたファイルの名前　tall：背の高さ（m。ここのみんなは 0.4〜0.8、しおりは 1.6）
 *    name：呼び名（AI エージェントへの案内に出る）　say：近くに行くと話す、ひとこと（いくつでも）
 *    なくてもよい物… by：作った人（クレジットに出る）、turn：うしろ向きに立つときに 180、voice：声（GUESTS の名前のどれか）、
 *                    at：立つ所 [x, z] と deg：向き（書かなければ、参道のわきの空いた所）
 *    英語の画面でことばを変えるなら、name: { ja: '…', en: '…' }、say: { ja: ['…'], en: ['…'] } */
export const OWN = {
  // ↓ 見本のうさぎ。先頭の // を外すと、境内に来る
  // usagi: { file: 'usagi.glb', tall: 0.7, name: '白い、うさぎの子', say: ['あけましておめでとう', 'ぴょん'], by: 'たぬ' },
};

const say = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v[getLang()] ?? v.ja ?? Object.values(v)[0] : v);
/** 呼び名 */
export const nameOf = (who) => (OWN[who] ? say(OWN[who].name) || who : t(who ? 'who.' + who : 'who.none'));
/** 授与所に座っている子の呼び名 */
export const officeName = (who) => (who === 'shika' ? t('who.shika.office') : nameOf(who));
/** 近くに行くと話す、ひとこと */
export const linesOf = (who) => { const L = OWN[who] ? [say(OWN[who].say)].flat().filter(Boolean) : GUESTS[who] ? [1, 2, 3, 4].map((n) => t(`say.${who}.${n}`)) : []; return L.length ? L : [t('say.any.1'), t('say.any.2')]; };
/** 声（audio/synth.js の VOICE） */
export const voiceOf = (who) => OWN[who]?.voice || who;

// おみくじ：中身（歌と言葉は、この作品のために書いたもの）と、栞の形の紙の絵。
import { asanoha } from './wagara.js';

const HI = 0, MID = 1, LOW = 2;
export const RANKS = { 大吉: ['Great blessing', HI, '#cf3b27'], 吉: ['Blessing', HI, '#cf3b27'], 中吉: ['Middle blessing', MID, '#c8562a'], 小吉: ['Small blessing', MID, '#b8742a'], 末吉: ['Future blessing', LOW, '#3f7d5c'], 凶: ['Bad luck (for now)', LOW, '#3d4f7c'] };
// 歌は五・七・五・七・七。msg は読みとき、mark は「今年の栞」
export const FORTUNES = [
  { rank: '大吉', poem: ['あたらしき', '頁をひらく', '朝の日に', '栞のひもの', '風にかがやく'], msg: 'まっさらな一年の、いちばん良いはじまり。思い立ったことは、今日ひらいて大丈夫です。', mark: '金色のひも', en: 'The best possible start to a blank new year. Whatever you have in mind, today is a fine day to open it.', enMark: 'a golden ribbon' },
  { rank: '吉', poem: ['読みさしの', 'ところにはさむ', '梅ひとつ', 'つづきはきっと', '花のころまで'], msg: '途中で止まっていたことが、春にはまた動きだします。しるしを付けて、待ちましょう。', mark: '梅の押し花', en: 'Something you left half-finished will move again in spring. Mark the page and wait.', enMark: 'a pressed plum blossom' },
  { rank: '中吉', poem: ['ゆっくりと', 'めくればひらく', '物語', 'いそがぬ人に', '山場きたりて'], msg: 'いそがなくて大丈夫。自分の速さでめくる人のところへ、いちばんの見せ場が来ます。', mark: '亀の絵のしおり', en: 'No need to hurry. The best scene comes to those who turn the pages at their own pace.', enMark: 'a turtle bookmark' },
  { rank: '小吉', poem: ['ちいさな字', 'ひとつひとつを', 'たどりゆき', 'ふと顔あげる', '窓に初雪'], msg: '小さなことを、ひとつずつ。顔を上げたとき、思いがけない景色が待っています。', mark: '雪の切り紙', en: 'One small thing at a time. When you look up, an unexpected view will be waiting.', enMark: 'a paper snowflake' },
  { rank: '大吉', poem: ['鈴の音の', '三つひびいて', '晴れわたる', '空の青さを', '栞にしたり'], msg: '迷いが晴れて、遠くまで見わたせる年。きれいだと思ったものは、覚えておきましょう。', mark: '空の写真', en: 'The clouds lift and you can see far this year. Remember the things you find beautiful.', enMark: 'a photo of the sky' },
  { rank: '末吉', poem: ['とじたまま', '棚にねむれる', '一冊の', '背をなでてみる', '春は背中に'], msg: 'まだひらいていないものが、そばにあります。手をのばすだけで、季節が変わります。', mark: '古い図書カード', en: 'Something near you is still unopened. Just reaching for it will change the season.', enMark: 'an old library card' },
  { rank: '吉', poem: ['道ばたの', '石に腰かけ', 'ひらく本', '知らない町も', '三行で好き'], msg: '知らない所へ行くほど、良いことがあります。はじめの三行だけでも、読んでみて。', mark: '旅先の切符', en: 'Good things are in places you do not know yet. Try at least the first three lines.', enMark: 'a train ticket' },
  { rank: '中吉', poem: ['二度よめば', '二度めの声が', '聞こえだす', '知ったつもりの', '友のひとこと'], msg: '知っているつもりのことを、もう一度。なつかしい人の言葉が、今年の助けになります。', mark: '友だちのメモ', en: 'Go back to what you think you know. Words from an old friend will help you this year.', enMark: 'a note from a friend' },
  { rank: '大吉', poem: ['手をあわせ', '願いし言葉', '風にのり', '羊のむれの', '雲になりゆく'], msg: 'ひつじ年の、大きな追い風。願いごとは、ふわふわと遠くまで届いていきます。', mark: 'ひつじの毛糸', en: 'A strong tailwind for the Year of the Sheep. Your wish floats far on fluffy clouds.', enMark: 'a strand of wool' },
  { rank: '小吉', poem: ['なくしたと', '思いし栞', 'ひょっこりと', '去年の本の', '中よりいでて'], msg: 'さがしものは、いつもの所から出てきます。去年の自分が、ちゃんと残してくれています。', mark: '去年のレシート', en: 'What you are looking for is somewhere familiar. Last year’s you has kept it safe.', enMark: 'last year’s receipt' },
  { rank: '吉', poem: ['湯気のたつ', '茶わんのとなり', '本ひらく', 'なにも起こらぬ', 'ことのしあわせ'], msg: 'なんでもない一日が、いちばんの宝もの。あたたかい飲みものを、忘れずに。', mark: '茶葉の包み紙', en: 'An ordinary day is the greatest treasure. Do not forget a warm drink.', enMark: 'a tea wrapper' },
  { rank: '凶', poem: ['いちばんの', '底のページに', 'いるならば', 'あとはめくれば', '日のさすところ'], msg: 'いまが、いちばん下のページ。あとは、めくるほど明るくなります。結んでいくのも、よいですよ。', mark: 'まっ白な紙', en: 'You are on the lowest page right now, so every page after this one is brighter. Tying it here is a good idea.', enMark: 'a blank sheet' },
  { rank: '末吉', poem: ['雪どけの', 'しずくのように', '一字ずつ', '覚えたことは', '川になるまで'], msg: '少しずつ覚えたことが、やがて大きな流れに。今年は、ためる年です。', mark: '単語カード', en: 'What you learn drop by drop becomes a river. This is a year for gathering.', enMark: 'a flash card' },
  { rank: '中吉', poem: ['貸した本', 'かえってきたる', '夕ぐれに', '手紙のような', '押し花ひとつ'], msg: 'だれかに渡したものが、姿を変えて返ってきます。惜しまず貸すと、なお吉。', mark: '四つ葉', en: 'What you gave to someone comes back in another form. Lend freely.', enMark: 'a four-leaf clover' },
  { rank: '大吉', poem: ['初春の', '鳥居をくぐる', '足音に', '千のはなしが', 'はじまりており'], msg: '会う人、行く所、ぜんぶが新しい物語のはじまり。良い道づれに、めぐまれます。', mark: 'このおみくじ', en: 'Everyone you meet and everywhere you go begins a new story, in good company.', enMark: 'this very fortune' },
  { rank: '吉', poem: ['たずねれば', '答えてくれる', '人のいて', '辞書よりさきに', '声をえらびぬ'], msg: 'わからないことは、人に聞くのが近道。聞かれた人も、うれしい年になります。', mark: '名刺のうら', en: 'Ask a person first; it is the shortest way. Those you ask will be glad, too.', enMark: 'the back of a business card' },
];
// 項目：[高い運, 中くらい, 低い] ごとの言葉
const ITEMS = [
  ['願望', [['かなう。口に出すと早い', '思うより早く、整う', '手を合わせた分、近づく'], ['あせらず進めば、かなう', '人の助けで、かなう'], ['いまは、仕込みのとき', '春を待てば、ひらく']]],
  ['待人', [['来る。笑って来る', 'たよりあり、すぐ来る', '思わぬ所で会う'], ['おくれて来る。お茶を', 'むこうも待っている'], ['自分から会いにゆけ', '来ないが、本がとどく']]],
  ['失物', [['出る。高い所', 'もう見つけている', '人が持ってきてくれる'], ['本のあいだを見よ', '近くにあり。明るくせよ'], ['わすれたころに出る', '新しい物と、縁あり']]],
  ['学問', [['おもしろいほど進む', 'よく身につく', '好きなことから、のびる'], ['くり返せば、のびる', '朝に読むとよい'], ['一日一頁で、足りる', 'むずかしい所は後回し']]],
  ['仕事', [['手をあげれば、通る', '良い仲間にめぐまれる', '思いつきを書き留めよ'], ['早めの相談が、吉', 'だんどり八分で、よし'], ['休むことも、仕事のうち', '急ぐときほど、保存']]],
  ['旅行', [['どこへ行っても良い景色', '海の見える所が、吉', '寄り道に、宝あり'], ['近い所に、発見あり', '荷物は、かるく'], ['雨の日の図書館が、吉', '地図を持ってゆけ']]],
  ['健康', [['よく寝て、よく食べ、よし', '体が、かるい', '朝の散歩が、吉'], ['目を、休めよ', '首と肩を、まわせ'], ['あたたかくして寝よ', '白湯が、よい']]],
  ['読書', [['一生の一冊に、会う', '夜ふかしに、注意', '続きものが、吉'], ['人にすすめられた本が吉', '表紙で選んで、よし'], ['積んだ本も、財産', '読みかけで、よし']]],
];
export const COUNT = FORTUNES.length;
const KAN = '〇一二三四五六七八九';
export const kanji = (n) => (n < 10 ? KAN[n] : n < 20 ? '十' + (n % 10 ? KAN[n % 10] : '') : KAN[(n / 10) | 0] + '十' + (n % 10 ? KAN[n % 10] : ''));
/** おみくじの中身を、文章で（画像の読み上げと、AI の口で使う） */
export const fortuneText = (n, en = false) => {
  const F = fortune(n);
  return en ? `No. ${n} — ${F.rankEn} (${F.rank})\n${F.en}\nBookmark of the year: ${F.enMark}\nPoem (Japanese): ${F.poem.join(' / ')}`
    : `第${kanji(n)}番　${F.rank}\n歌：${F.poem.join('／')}\n読みとき：${F.msg}\n${F.items.map(([k, v]) => `${k}：${v}`).join('　')}\n今年の栞：${F.mark}`;
};
export const fortune = (n) => { const F = FORTUNES[(n - 1) % COUNT], tier = RANKS[F.rank][1]; return { ...F, n, color: RANKS[F.rank][2], rankEn: RANKS[F.rank][0], items: ITEMS.map(([k, T], i) => [k, T[tier][(n * 5 + i * 3 + ((n * i) >> 1)) % T[tier].length]]) }; };

const MIN = (w, s) => `${w} ${s}px "Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP","Noto Serif CJK JP",serif`;
/** 縦書き。句読点は右上へ、のばす棒とかっこは回して置く */
function tate(g, text, x, y, size, pitch = 1.10) {
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const ch of text) {
    const c = size * pitch;
    if ('、。'.includes(ch)) { g.fillText(ch, x + size * 0.60, y - size * 0.50); y += c * 0.66; continue; }
    if ('ー〜…「」（）'.includes(ch)) { g.save(); g.translate(x, y); g.rotate(Math.PI / 2); g.fillText(ch, 0, 0); g.restore(); } else if ('ぁぃぅぇぉっゃゅょァィゥェォッャュョ'.includes(ch)) g.fillText(ch, x + size * 0.09, y - size * 0.09); else g.fillText(ch, x, y);
    y += c;
  }
  return y;
}
export const PAPER = [680, 1480];
/** 栞の形の、おみくじの紙 */
export function drawPaper(g, n) {
  const F = fortune(n), [W, H] = PAPER, top = 46;
  const shape = (d) => { g.beginPath(); const c = 70 - d * 0.42; g.moveTo(d, top + c); g.lineTo(c, top + d); g.lineTo(W - c, top + d); g.lineTo(W - d, top + c); g.lineTo(W - d, H - d); g.lineTo(d, H - d); g.closePath(); };
  // 紙
  g.save(); shape(2); g.fillStyle = '#fffaf0'; g.fill(); g.clip();
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(255,214,190,.50)'); gr.addColorStop(0.22, 'rgba(255,244,226,0)'); gr.addColorStop(1, 'rgba(250,224,180,.35)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  asanoha(g, 0, 0, W, 330, 92, 'rgba(207,59,39,.13)', 2); asanoha(g, 0, H - 120, W, 120, 92, 'rgba(207,59,39,.13)', 2);
  g.restore();
  g.strokeStyle = F.color; g.lineWidth = 6; shape(18); g.stroke(); g.lineWidth = 2; shape(29); g.stroke();
  // 穴とひも
  const hx = W / 2, hy = top + 52; g.strokeStyle = '#cf3b27'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(hx - 6, hy); g.bezierCurveTo(hx - 34, hy - 50, hx - 10, 30, hx - 44, 4); g.moveTo(hx + 6, hy); g.bezierCurveTo(hx + 30, hy - 50, hx + 6, 30, hx + 36, 4); g.stroke();
  g.fillStyle = '#8f2018'; g.beginPath(); g.arc(hx, hy, 19, 0, 7); g.fill(); g.strokeStyle = '#d9a441'; g.lineWidth = 7; g.beginPath(); g.arc(hx, hy, 21, 0, 7); g.stroke();
  // 見出し
  const ink = '#2b1a16'; g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = MIN(600, 30); g.fillText('栞 神 社', W / 2, top + 108); g.font = MIN(800, 58); g.fillText('お み く じ', W / 2, top + 162);
  g.fillStyle = F.color; g.beginPath(); g.roundRect(W / 2 - 96, top + 206, 192, 46, 23); g.fill(); g.fillStyle = '#fffaf0'; g.font = MIN(700, 29); g.fillText(`第 ${kanji(n)} 番`, W / 2, top + 231);
  g.fillStyle = F.color; g.font = MIN(800, 138); const R = [...F.rank]; if (R.length > 1) { g.fillText(R[0], W / 2 - 84, top + 344); g.fillText(R[1], W / 2 + 84, top + 344); } else g.fillText(R[0], W / 2, top + 344);
  // 歌：右から左へ
  g.fillStyle = ink; g.font = MIN(600, 38); F.poem.forEach((l, i) => tate(g, l, W / 2 + 2 * 92 - i * 92, top + 462 + (i % 2 ? 22 : 0), 38, 1.10));
  // 読みとき
  let y = top + 800; g.strokeStyle = 'rgba(43,26,22,.35)'; g.lineWidth = 2; for (const q of [y - 16, y + 156]) { g.beginPath(); g.moveTo(64, q); g.lineTo(W - 64, q); g.stroke(); }
  g.font = MIN(600, 30); g.textAlign = 'left'; g.textBaseline = 'middle'; const per = 18, L = []; let s = ''; for (const ch of F.msg) { if ([...s].length >= per && !'、。'.includes(ch)) { L.push(s); s = ''; } s += ch; } if (s) L.push(s);
  L.forEach((l, i) => g.fillText(l, 68, y + 70 + (i - (L.length - 1) / 2) * 44));
  // 項目
  y = top + 992; F.items.forEach(([k, v], i) => { const x = W - 88 - i * 72; g.fillStyle = F.color; g.beginPath(); g.roundRect(x - 23, y - 24, 46, 78, 8); g.fill(); g.fillStyle = '#fffaf0'; g.font = MIN(700, 29); g.textAlign = 'center'; g.fillText(k[0], x, y - 2); g.fillText(k[1], x, y + 32); g.fillStyle = ink; g.font = MIN(600, 25); tate(g, v, x, y + 80, 25, 1.08); });
  g.fillStyle = F.color; g.font = MIN(700, 29); g.textAlign = 'center'; g.fillText(`今年の栞　${F.mark}`, W / 2, H - 66);
}
export function paperCanvas(n) { const c = document.createElement('canvas'); [c.width, c.height] = PAPER; drawPaper(c.getContext('2d'), n); return c; }

/** 保存する絵：和柄の上に紙を置いたもの（スマホの壁紙の大きさ） */
export function wallpaper(n, sign) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const g = c.getContext('2d'), F = fortune(n);
  g.fillStyle = F.rank === '凶' ? '#33456f' : '#b8301f'; g.fillRect(0, 0, 1080, 1920); asanoha(g, 0, 0, 1080, 1920, 150, 'rgba(255,236,200,.20)', 3);
  const k = 1620 / PAPER[1], w = PAPER[0] * k; g.save(); g.translate((1080 - w) / 2, 96); g.scale(k, k); g.shadowColor = 'rgba(40,8,0,.45)'; g.shadowBlur = 40; g.shadowOffsetY = 14; g.fillStyle = '#fffaf0'; g.fillRect(40, 130, PAPER[0] - 80, PAPER[1] - 170); g.shadowColor = 'transparent'; drawPaper(g, n); g.restore();
  g.fillStyle = '#ffe9c4'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = MIN(600, 36); g.fillText(sign, 540, 1812);
  return c;
}

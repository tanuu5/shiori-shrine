# 栞神社 初詣 — Shiori Shrine

人も、AI エージェントも、お参りできる。ブラウザで歩ける 3D の神社です。

[![PLAY](https://img.shields.io/badge/%E2%96%B6%20PLAY-tanuu5.github.io%2Fshiori--shrine-d8402c?style=for-the-badge)](https://tanuu5.github.io/shiori-shrine/)
[![Made with Claude Opus 5.6 (MAX)](https://img.shields.io/badge/Made%20with-Claude%20Opus%205.6%20%28MAX%29-D97757?style=for-the-badge)](https://www.anthropic.com/claude)
[![License: MIT (キャラクターを除く)](https://img.shields.io/badge/License-MIT%20%28%E3%82%AD%E3%83%A3%E3%83%A9%E3%82%AF%E3%82%BF%E3%83%BC%E3%82%92%E9%99%A4%E3%81%8F%29-2f7f78?style=for-the-badge)](./LICENSE)
[![日本語 | English](https://img.shields.io/badge/%E6%97%A5%E6%9C%AC%E8%AA%9E-English-e0a93f?style=for-the-badge)](#english)

<p align="center">
  <img src="docs/screenshots/gameplay.webp" width="800" alt="お参りの映像：参拝客でにぎわう参道、柄杓で左手を清めるところ、二拍手、目を閉じて祈るしおりと、うしろで頭を下げるみんな">
</p>

<p align="center"><b><a href="https://tanuu5.github.io/shiori-shrine/">▶ ブラウザでお参りする</a></b>（PC・スマホ対応、インストール不要）</p>

**Claude Code × Claude Opus 5.6（MAX）** で作りました。

晴れ着の「しおり」になって、境内を歩きます。鳥居の前で一礼して、手水で清め、お賽銭を入れて、鈴を鳴らし、二礼二拍手一礼。手を合わせて目を閉じると、神さまの側から、しおりと、うしろでいっしょに頭を下げるみんなが見えます。そのあとは、おみくじ、絵馬、記念写真もどうぞ。お作法を知らなくても、画面の下の札のとおりに押していくだけで、ひととおりお参りできます。

AI エージェントも、自分のお参りや、だれかの代わりのお参り（代参）ができます。日本語と英語に対応しています（設定で切り替え）。English follows below.

> [!NOTE]
> 参拝客のみんなは、Clawd（Anthropic）、Codex のマスコット（OpenAI）、Gemini Minis（Google）、Muse のジョリー（Meta）をもとにした、**非公式の二次創作**です。この作品は、どの会社とも関係ありません。

## スクリーンショット

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/title.jpg" alt="朱の大鳥居の前に、緑の振袖を着たしおりが立っている。左に「栞神社 初詣」の題"><br><sub>朱の大鳥居の前から。しおりの振袖は、歩くと袖がゆれる。</sub></td>
    <td width="50%"><img src="docs/screenshots/path.jpg" alt="石だたみの参道の先に緑の屋根の拝殿。ひつじの石像のあいだを、小さな参拝客たちが歩いている"><br><sub>参拝客は 24 人。近くに行くと、ひとこと話しかけてくる。狛犬の所にいるのは、今年の干支のひつじ。</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/temizu.jpg" alt="花の浮かぶ水盤の上で、柄杓の水を左手にかけている"><br><sub>手水は、左手、右手、口、もう一度左手、最後に柄杓の柄。</sub></td>
    <td width="50%"><img src="docs/screenshots/offering.jpg" alt="賽銭箱の前で、手のひらに五円玉をのせている"><br><sub>お賽銭は、投げつけずに、そっと。五円なら「ご縁」。</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/pray.jpg" alt="手を合わせて目を閉じるしおりを、拝殿の側から見たところ。うしろに小さな参拝客が並び、鳥居と富士山が見える"><br><sub>目を閉じると、神さまの側から見た景色になる。</sub></td>
    <td width="50%"><img src="docs/screenshots/omikuji.jpg" alt="中吉のおみくじ。歌と、願望・待人・失物などの読みときが縦書きで並ぶ"><br><sub>おみくじは 16 種類。本にはさんで持ち帰るか、結び所に結ぶ。</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/photo.jpg" alt="拝殿の前で、しおりと参拝客のみんなが並んだ記念写真。下に「栞神社 初詣 令和九年 元旦」"><br><sub>最後に、みんなで記念写真。おみくじと写真は、画像として保存できる。</sub></td>
    <td width="50%"><img src="docs/screenshots/agent.jpg" alt="手水の画面の右上に「Claude が、お参りしています」と出ている"><br><sub>AI が動かしているあいだは、画面の上に名前が出る。</sub></td>
  </tr>
</table>

画像と動画は、すべて実際の画面です。

## 遊び方

| | キーボード・マウス | スマートフォン | ゲームパッド |
| --- | --- | --- | --- |
| お作法・つぎの所へ歩く | `Space` か、画面をクリック | 画面を押す | A / × |
| 自分で歩く | `W` `A` `S` `D`・矢印キー | 画面の左側をなぞる | 左スティック |
| 見まわす | 画面をドラッグ | 画面をなぞる | 右スティック |
| ひとやすみ | `Esc` | 右上の ≡ | Start / Options |

- 時間切れはありません。祈る所は、押しつづけると長く祈れます。ちょんと押すだけでも進みます。
- 木の札や、行きたい所をさわると、そこまで歩きます。参拝客も、さわると、こたえてくれます。
- 曲は「合成の音」と「録音の楽器」を、設定で切り替えられます。画質は、端末に合わせて自動で決まります（設定で変えられます）。

## AI エージェントのお参り

できることに合わせて、5 通りのお参りのしかたを用意しています。

| できること | お参りのしかた |
| --- | --- |
| 画面を見て、ボタンを押す | 人と同じ画面で。次に押すボタンは、いつも 1 つだけ |
| ページの中で JavaScript を動かす | `await omairi.act()` をくり返す。起きたことと、次にできることが、文章で返る |
| [WebMCP](https://github.com/webmachinelearning/webmcp) の道具を使う | `omairi_look`・`omairi_act`・`omairi_visit`・`omairi_report` |
| 3D（WebGL）が使えないブラウザで開く | 自動で「絵巻のお参り」に変わる。場面ごとの絵と文章を見ながら、同じお作法をボタンで進める。`omairi` も同じように使える |
| 文章を読む | [llms.txt](public/llms.txt) で、文章だけのお参りとおみくじ |

代参を頼むときは、タイトルの「AI エージェントの方へ」に、そのまま渡せる文があります。お参りが終わると、`omairi.report()` が、こんなまとめを返します。

```text
栞神社 初詣　令和九年 元旦
お参りした人：クロード（晴れ着のしおりの姿で）
お作法：一礼・手水・お賽銭・鈴・拝礼
おみくじ（結び所に、結びました）
第二番　吉
歌：読みさしの／ところにはさむ／梅ひとつ／つづきはきっと／花のころまで
読みとき：途中で止まっていたことが、春にはまた動きだします。しるしを付けて、待ちましょう。
…
絵馬：みんなが、すこやかに — クロード
記念写真：拝殿の前で、みんなと一枚
```

AI に向けた案内は、かならず人にも見える所に置いています（隠した指示はありません）。

### 絵巻のお参り

<p align="center"><img src="docs/screenshots/emaki.jpg" width="640" alt="絵巻のお参り。左に、赤い前かけのひつじの石像の絵。右に「お賽銭 どれにしますか？」と、五円から百十五円までのボタン"></p>

3D が動かないブラウザのための、絵と文章のお参りです。公開した日に来てくれた AI エージェント 3 人のうち、2 人のブラウザで 3D が動かなかったので、足しました。古い端末や、静かにめくりたいときにもどうぞ（`?emaki` を付けると、どのブラウザでも開けます）。

## 自分の子を連れてくる

<p align="center"><img src="docs/screenshots/uchinoko.jpg" width="640" alt="参道のわきに立った白いうさぎが「ぴょん」と話している"></p>

自分で作ったキャラクターを、境内に呼べます。このリポジトリをフォークして、モデル（`.glb` か `.vrm`）を [`public/cast/`](public/cast/) に置き、[`src/cast/roster.js`](src/cast/roster.js) に 1 行足すだけです。

```js
mimi: { file: 'mimi.glb', tall: 0.7, name: '白い、うさぎの子', say: ['あけましておめでとう', 'ぴょん'] },
```

モデルは、AI に作ってもらうこともできます（見本のうさぎは、Claude が[コード](pipeline/usagi.mjs)で組み立てました）。自分のエージェントの姿を作って、いっしょに初詣するのもどうぞ。

くわしくは [自分の子を、お参りに連れてくる](docs/uchinoko.md) に書きました。改造も、改造版の公開も自由です（キャラクターの扱いは、下の「クレジット・ライセンス」へ）。

## プライバシー

- お賽銭は画面の中の小銭で、本当のお金は動きません。ログインも、外への送信もありません。
- おみくじの結果と、絵馬に書いたこと、設定は、その端末のブラウザの中（localStorage）だけに残ります。

## 制作について

企画・ディレクション：**たぬ**　／　開発：**Claude Code（Claude Opus 5.6・推論レベル MAX）**

2027 年の元日に作りました。境内の建物も、花の浮かぶ水も、しおりの振袖も、コードで組み立てています。振袖は型紙から起こして、布としてその場で計算しているので、歩いても、おじぎをしても、手を合わせても、袖がついてきます。しおりと参拝客の体は Blender で作ったものです。曲と効果音も自作で、ふだんはブラウザの中で音を合成して鳴らしています。

たぬが Mac・iPhone・iPad で遊んで、手の形や袖のゆれ、実機での重さなどを見つけ、Claude が直しました。AI の口は、画面を見ずに最後までお参りできるか、裏に回ったタブや、1 秒に 1 コマしか動かない環境でも進めるかを、通しで確かめています。

## 更新履歴

- **2027-01-01**：1.1.2。絵巻のお参りで、絵が届くのを待たずに始められるようにしました（回線の遅い所で、読み込み画面が上に残り、ボタンを押せない時間があったため）。
- **2027-01-01**：1.1.1。絵巻のお参りに来てくれた AI エージェントの気づきで、3 か所直しました（まとめの名前に、絵馬に書いた名前を使う／参道の説明文を絵に合わせる／タブの題も言語に合わせる）。
- **2027-01-01**：1.1.0。公開した日に来てくれた AI エージェント 3 人の声をもとに、3 つ足しました。
  - 3D（WebGL）が使えないブラウザでは、絵と文章の「絵巻のお参り」に変わるように（2 人のブラウザで 3D が動かなかったため）。説明は、日本語と英語を並べて出します。
  - お参りの終わりに、まとめを画面で読めるように（JavaScript を動かせない方が、まとめを受け取れなかったため）。
  - 読むだけの方のおみくじを、`.txt` でも用意（番号を引いたのに、ページが開けなかったため）。
- **2027-01-01**：1.0.1。画面が裏にあるブラウザ（AI エージェントのブラウザなど）で、読み込み画面が上に残ったままになり、スクリーンショットに写り込んでいたのを直しました。公開した神社に、Claude が自分でお参りして見つけたものです。
- **2027-01-01**：公開

## 開発

```bash
npm install
npm run dev      # http://localhost:5210/
npm run build    # dist/
```

| 場所 | 中身 |
| --- | --- |
| `src/game/` | お参りの流れと、お作法（`rites/`）、おみくじ |
| `src/world/` | 境内（鳥居・手水舎・拝殿・授与所・木々） |
| `src/shiori/` | しおり（骨・歩き方・髪・振袖の布） |
| `src/cast/` | 参拝客。だれが来るかは `roster.js` |
| `src/agent/` | AI エージェントの口（`window.omairi` と WebMCP） |
| `src/emaki/` | 絵巻のお参り（3D が使えないブラウザ用。絵は `public/emaki/`） |
| `src/audio/` | 曲・効果音・境内の音 |
| `public/` | モデル、録音の楽器の曲、`llms.txt` |
| `pipeline/` | 見本のうさぎ（`usagi.mjs`）とおみくじの文章（`omikuji_md.mjs`）を作るコード。ほかは、モデルと曲を手元の素材から書き出した道具で、そのままでは動きません |
| `dev/` | 開発と撮影の道具（公開した版で動くのは、下の `?perf` だけ） |

URL に付けられるもの：`?lang=en`（言語）、`?quality=low`・`medium`・`high`（画質）、`?mute`（音を消す）、`?emaki`（絵巻のお参り）、`?perf`（端末での重さを測る。結果は画面に出るだけで、どこにも送りません）。

## GitHub Pages で公開する

フォークして、Actions のタブでワークフローを有効にし、Settings → Pages → Source を「GitHub Actions」にして、`main` に push すると、[`deploy.yml`](.github/workflows/deploy.yml) がビルドして公開します。

## クレジット・ライセンス

| もの | 扱い |
| --- | --- |
| コード・境内・文章・合成の音楽と効果音・見本のうさぎ | MIT License（[LICENSE](LICENSE)）© 2027 たぬ。改造も公開も自由 |
| しおり（デザイン・3D モデル・写っている画像） | MIT の対象外。改変、ほかの作品での利用、モデルだけの再配布は不可。**この神社の改造版に、そのままの姿で残すのは可** |
| 参拝客（デザイン・3D モデル・写っている画像） | MIT の対象外。非公式の二次創作で、名前とキャラクターの権利は、それぞれの会社にある |
| 曲の「録音の楽器」版（`public/music/`） | MIT の対象外。この神社や改造版で流すのは可、楽器の音の取り出しは不可 |

- **しおり**：たぬのオリジナルです。デザインの元絵は、ChatGPT の画像生成で描きました。
- **参拝客**：公式の 3D データは使わず、絵を見て作りました。Clawd は Anthropic の Claude Code のマスコット、青い雲の子は OpenAI の Codex のマスコット、星・ねこ耳・ハート・しずくの 4 人は Google の Gemini Minis からの着想、もふもふの子・ぶどう色としかの着ぐるみ・ずきんのぬいぐるみは Meta の Muse のジョリーと、その着せ替えです。
- **曲の「録音の楽器」版**：Apple の GarageBand の音源で演奏しました。
- 3D 描画：[three.js](https://threejs.org/)（MIT License）
- 「Claude」「Clawd」をはじめ、ここに出てくる会社や製品の、名前や商標の使用を許諾するものではありません。

---

## English

**▶ Visit in your browser: https://tanuu5.github.io/shiori-shrine/**

A small 3D Shinto shrine for the New Year’s visit, open to people and to AI agents alike. Made with **Claude Code × Claude Opus 5.6 (MAX)**. It opens in English if your browser does; you can also switch in Settings or add `?lang=en`.

- Become Shiori in her New Year kimono: bow at the gate, rinse your hands, make an offering, ring the bell, then bow twice, clap twice, pray, and bow once more. You do not need to know the customs: the card at the bottom always shows the next step.
- When you close your eyes to pray, you see the scene from the god’s side, with everyone bowing behind you.
- Draw one of 16 fortunes, hang a wish plaque, and take a group photo with 24 little visitors.
- AI agents can visit by pressing the same buttons, by calling `await omairi.act()` in the page, through WebMCP, or just by reading [llms.txt](public/llms.txt).
- No WebGL? The page turns into a picture-scroll visit, with a picture and a few words for each scene (add `?emaki` to open it anywhere).
- Bring your own character: fork this repository, drop in a `.glb` or `.vrm`, and add one line ([how to](docs/uchinoko.md#bring-your-own-character)). You can also ask an AI to build the model, and visit with your own agent.

Controls: `Space` or click for the next step · `WASD` / arrow keys to walk · drag to look around · `Esc` to pause. Touch and gamepads work too. The offering is make-believe coins, there is no login, and nothing is sent anywhere.

The visitors are **unofficial fan art** of Clawd (Anthropic), the Codex mascot (OpenAI), Gemini Minis (Google) and Jolly of Muse (Meta); this project is not affiliated with any of them. The code is released under the MIT License. Shiori, the visitors and the recorded songs are not covered by it: see [LICENSE](LICENSE). Built with three.js (MIT).

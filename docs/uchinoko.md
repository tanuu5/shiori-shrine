# 自分の子を、お参りに連れてくる

自分で作ったキャラクター（うちの子）を、境内に呼べます。参道のわきに立って、近くに行くとひとこと話し、拝むときはうしろに並んで、記念写真では前の列に入ります。

![見本のうさぎが、参道のわきに立っている](screenshots/uchinoko.jpg)

English follows below.

## やり方

1. このリポジトリをフォークします（GitHub の右上の Fork）。
2. モデルのファイル（`.glb` か `.vrm`）を、[`public/cast/`](../public/cast/) に置きます。
3. [`src/cast/roster.js`](../src/cast/roster.js) の `OWN` に、1 行足します。

   ```js
   export const OWN = {
     mimi: { file: 'mimi.glb', tall: 0.7, name: '白い、うさぎの子', say: ['あけましておめでとう', 'ぴょん'] },
   };
   ```

4. 手元で見るなら `npm install` と `npm run dev`。
   公開するなら、フォークの Actions のタブで、はじめに 1 度だけワークフローを有効にし（フォークした直後は止まっています）、Settings → Pages → Source を「GitHub Actions」にして、`main` に push します。GitHub の画面だけでもできます（ファイルは「Add file」、名簿は鉛筆のボタン）。

まず試すだけなら、`OWN` に書いてある見本の行の、先頭の `//` を外してください。うさぎが来ます。

## AI に作ってもらう

3D のソフトを使ったことがなくても、コードを書ける AI エージェント（Claude Code など）に頼めます。見本のうさぎも、Claude が球を組み合わせてコードで作り、`.glb` に書き出したものです。画像や、もとになる素材は要りません。作ったコードは [`pipeline/usagi.mjs`](../pipeline/usagi.mjs) にあります（`node pipeline/usagi.mjs` で書き出せます）。ひな形にどうぞ。

- フォークしたリポジトリを AI に開いてもらい、このページと `pipeline/usagi.mjs` を読んでもらってください。下の「モデルの決まり」と「書けること」に合わせて、モデルの用意から名簿への 1 行まで任せられます。
- 伝えるとよいのは、姿（色・形・持ち物）、背の高さ、呼び名、話すひとことです。絵があれば、いっしょに見せると近づきます。
- できたら `npm run dev` で開き、正面を向いているか、足が地面に付いているか、記念写真に入っているかを見てください。

## 書けること

| 項目 | 中身 | 例 |
| --- | --- | --- |
| `file` | `public/cast/` に置いたファイルの名前（必ず書く） | `'mimi.glb'` |
| `tall` | 背の高さ（m）。ここのみんなは 0.4〜0.8、しおりは 1.6。書かなければ、モデルの大きさのまま | `0.7` |
| `name` | 呼び名。AI エージェントへの案内と、クレジットに出ます | `'白い、うさぎの子'` |
| `say` | 近くに行くと話す、ひとこと。いくつでも | `['あけましておめでとう']` |
| `by` | 作った人。クレジットに出ます | `'あなたの名前'` |
| `turn` | うしろ向きに立ってしまうときに、回す角度（度） | `180` |
| `voice` | 声。`roster.js` の `GUESTS` の名前のどれか | `'shika'` |
| `at`・`deg` | 立つ所 `[x, z]` と、向き（度）。書かなければ、参道のわきの空いた所 | `[2.7, 4.3]`・`-50` |

英語の画面でことばを変えるときは、`name: { ja: '…', en: '…' }`、`say: { ja: ['…'], en: ['…'] }` と書きます。

## モデルの決まり

- **向き**：正面が +Z、足もとのまん中が原点。Blender なら、正面を -Y に向けて、ふつうに glTF（`.glb`）で書き出せば、こうなります。
- **重さ**：スマートフォンでも遊べるように、三角形は 3 万くらいまで、ファイルは 5 MB くらいまでが目安です。
- **圧縮**：書き出しの Draco 圧縮は、切っておいてください（読めません）。
- **塗り**：色と絵（テクスチャ）は残して、境内と同じアニメ調の影と、輪郭の線を付けます。光沢などは、なくなります。

## どう動くか

| モデル | 動き |
| --- | --- |
| 形だけ（骨なし） | 体ごと、ゆれる・はねる・おじぎをする |
| 人の形の骨がある（VRM、または `LeftArm`・`upper_arm.L` のような名前の骨） | 両腕を広げた元の姿から腕を下ろして、手をふる・手を合わせる。VRM は、足も動かして歩く |
| アニメーション入りの GLB | 名前に `idle`・`walk`・`wave`・`pray` などが入っていれば、それを流す |

形だけの GLB、VRM 1.0 と 0.x の形式に合わせて作った人形、アニメーション入りの GLB で確かめました。VRoid Studio などで作った実物の VRM では、まだ試していません。髪や服の揺れものと、表情の切り替えには対応していません。

来ないときは、ブラウザの開発者ツールのコンソールを見てください。読めたときは三角形の数と背の高さが、読めなかったときはその理由が出ます。

## ほかの子を外す

`roster.js` の `GUESTS` から、その子の行を消します。立っていた所には、のこりの子が立ち、アプリの中のクレジットからも消えます。全員を外しても、お参りはできます。

「絵巻のお参り」（3D が使えないブラウザ用）の絵は、`public/emaki/` に置いた画像です。連れてきた子や、外した子に合わせるときは、同じ名前の画像（1120×630）に差し替えてください。

## 公開するときに

- 連れてくる子の利用条件（VRM の利用許諾など）を守ってください。
- リンクを貼ったときに出るカードは、[`index.html`](../index.html) の `og:` と `canonical` の URL、`public/ogp.jpg` です。ご自分の URL と絵に変えてください。アプリの「クレジット」から開くリンクは、[`src/ui/about.js`](../src/ui/about.js) の `REPO` です。
- しおりは、そのままの姿なら、改造版に残してかまいません。参拝客のみんなは、ほかの会社のキャラクターの二次創作なので、残すかどうかはご自身で決めてください。くわしくは [LICENSE](../LICENSE) にあります。

---

## Bring your own character

1. Fork this repository.
2. Put your model (`.glb` or `.vrm`) in [`public/cast/`](../public/cast/).
3. Add one line to `OWN` in [`src/cast/roster.js`](../src/cast/roster.js):

   ```js
   mimi: { file: 'mimi.glb', tall: 0.7, name: 'a white rabbit', say: ['Happy New Year', 'Hop'] },
   ```

4. Run `npm install` and `npm run dev`. To publish, enable workflows once in the Actions tab of your fork (they are off right after forking), set Settings → Pages → Source to “GitHub Actions”, and push to `main`. Please also change the `og:` and `canonical` URLs in `index.html` to your own.

No 3D skills? Ask a coding agent (such as Claude Code) to read this page and [`pipeline/usagi.mjs`](../pipeline/usagi.mjs), build the model in code, export it as `.glb` and add the line for you. That script is how the sample rabbit was made, so it works as a template.

To try it at once, remove the `//` in front of the sample line in `OWN`: a rabbit will come.

Your character stands beside the path, says a line when you come close, lines up behind you when you pray, and takes a front place in the group photo. The model should face +Z with its feet at the origin (in Blender, facing -Y, exported as plain glTF), without Draco compression, and ideally under 30,000 triangles and 5 MB. Plain meshes sway, hop and bow as a whole; humanoid rigs (VRM, or bones named like `LeftArm` / `upper_arm.L`) lower their arms, wave and join their hands; GLB files with clips named `idle`, `walk`, `wave` or `pray` play them. This was checked with a plain GLB, with dolls built to the VRM 1.0 and 0.x formats, and with an animated GLB, but not yet with real VRM files from tools such as VRoid Studio.

To remove a visitor, delete its line from `GUESTS`. When you publish, please follow the terms of the characters you bring, and see [LICENSE](../LICENSE) for Shiori and the others.

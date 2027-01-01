// おみくじ 16 枚の文章版（public/omikuji/1.txt … 16.txt と、同じ中身の .md）を、src/game/fortune.js から作る。読むだけの AI エージェントが、llms.txt からたどって引く。
// .txt も置くのは、.md を「ダウンロード」とみなして開けないブラウザーがあるため（2027-01-01 に、来てくれた AI エージェントのひとりが、番号を引いたのに中身を読めなかった）。
// npm run build の前に、自動で動く（package.json の prebuild）。手で直さず、fortune.js を直して作り直す。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { COUNT, fortune, kanji } from '../src/game/fortune.js';

const dir = new URL('../public/omikuji/', import.meta.url); mkdirSync(dir, { recursive: true });
const page = (n) => {
  const F = fortune(n);
  return `# 栞神社 おみくじ 第${kanji(n)}番

**${F.rank}**

> ${F.poem.join('／')}

${F.msg}

${F.items.map(([k, v]) => `- ${k}：${v}`).join('\n')}
- 今年の栞：${F.mark}

English — No. ${n}, **${F.rankEn}**. ${F.en} Bookmark of the year: ${F.enMark}.

[案内にもどる / Back to the guide](../llms.txt)
`;
};
let changed = 0;
for (let n = 1; n <= COUNT; n++) for (const kind of ['txt', 'md']) {
  const f = new URL(`${n}.${kind}`, dir), s = page(n); let old = ''; try { old = readFileSync(f, 'utf8'); } catch { /* まだない */ }
  if (old !== s) { writeFileSync(f, s); changed++; }
}
console.log(`おみくじの文章版：${COUNT} 枚（書き直したファイル ${changed}）`);

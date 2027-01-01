// 見本のうさぎ（public/cast/usagi.glb）を、コードだけで作る。自分の子を作るときの、ひな形にどうぞ（MIT）。
//   node pipeline/usagi.mjs [書き出す先]
// 決まり：背の高さは 1（境内での大きさは、名簿の tall で決まる）。正面は +z、足もとのまん中が原点、左手は +x。くわしくは docs/uchinoko.md
import { writeFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// 色（境内では、2 段のアニメ調の影と、輪郭の線が付く）
const paint = (name, color) => Object.assign(new THREE.MeshStandardMaterial({ color, roughness: 0.9 }), { name });
const fur = paint('毛', 0xfdf6ee), pink = paint('桃', 0xf3b3b0), eye = paint('目', 0x3a2430), red = paint('赤', 0xc9382c), gold = paint('金', 0xe6b04a), light = paint('光', 0xffffff);

const usagi = new THREE.Group(); usagi.name = 'usagi';
/** つぶした球を 1 つ置く。at：場所、size：半径 [横, 縦, 奥行き]、turn：回す角度（ラジアン） */
const ball = (color, at, size, turn = [0, 0, 0]) => { const big = size[0] + size[1] + size[2] > 0.3, m = new THREE.Mesh(new THREE.SphereGeometry(1, big ? 22 : 12, big ? 15 : 8), color); m.position.set(...at); m.scale.set(...size); m.rotation.set(...turn); usagi.add(m); return m; };

ball(fur, [0, 0.245, 0], [0.205, 0.235, 0.19]);                                    // 体
ball(fur, [0, 0.56, 0.01], [0.235, 0.20, 0.205]);                                  // 頭
ball(fur, [0, 0.17, -0.195], [0.062, 0.062, 0.055]);                               // しっぽ
ball(pink, [0, 0.535, 0.212], [0.016, 0.011, 0.010]);                              // 鼻
for (const s of [1, -1]) {                                                         // 左（+x）と右
  ball(fur, [s * 0.085, 0.83, -0.02], [0.062, 0.185, 0.038], [-0.10, 0, s * -0.16]);      // 耳
  ball(pink, [s * 0.086, 0.825, 0.004], [0.036, 0.145, 0.026], [-0.10, 0, s * -0.16]);
  ball(eye, [s * 0.092, 0.575, 0.192], [0.026, 0.036, 0.018], [0, s * 0.42, 0]);          // 目と、目の光
  ball(light, [s * 0.098, 0.588, 0.210], [0.009, 0.011, 0.006]);
  ball(pink, [s * 0.150, 0.520, 0.165], [0.034, 0.020, 0.012], [0, s * 0.72, 0]);         // ほお
  ball(fur, [s * 0.185, 0.30, 0.07], [0.048, 0.095, 0.05], [-0.5, 0, s * 0.42]);          // 手
  ball(fur, [s * 0.092, 0.035, 0.075], [0.072, 0.040, 0.115]);                            // 足
  ball(red, [s * 0.052, 0.372, 0.152], [0.050, 0.030, 0.018], [0, 0, s * 0.35]);          // 首の飾り（結び目）
}
const ring = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.030, 8, 28), red); ring.position.set(0, 0.392, 0.005); ring.rotation.x = Math.PI / 2 - 0.08; ring.scale.set(1.08, 1, 1); usagi.add(ring);
ball(gold, [0, 0.362, 0.168], [0.024, 0.024, 0.020]);                              // 鈴

// 書き出し（GLTFExporter はブラウザー用なので、Node に足りない FileReader だけ補う）
globalThis.FileReader ??= class { readAsArrayBuffer(blob) { blob.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); } };
const out = process.argv[2] || fileURLToPath(new URL('../public/cast/usagi.glb', import.meta.url));
const glb = await new Promise((ok, no) => new GLTFExporter().parse(usagi, ok, no, { binary: true }));
writeFileSync(out, Buffer.from(glb)); let tris = 0; usagi.traverse((m) => { if (m.isMesh) tris += m.geometry.index.count / 3; });
console.log(`${out}：三角形 ${tris.toLocaleString()}、${(statSync(out).size / 1024).toFixed(0)} KB`);

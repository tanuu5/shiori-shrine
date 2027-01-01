// 影の地図を、「動かない物」と「動く物」に分けて描く。
//   動かない物（境内の建物・木・石）は、三角形の 6 割を占めるのに、影は毎コマ同じ。影の範囲が動いたときだけ描いて、写しを取っておく。
//   ふだんは、写しを敷いて（奥行きのコピー 1 回）、その上に動く物（人・シオリ・鈴の緒）だけを描く。
// 分け方は three の層（layers）：
//   STILL：動かない物（場面のカメラにも写す。Renderer.setScene）　0：動く物（何もしなければ、こちら）　ONLY：影だけを落とす粗い形（画面には写らない。coarse）
// 動かない物を、あとから出し入れしたら dirty() を呼ぶ。影の範囲は、大またに（数 m ずつ）動かすと、写しが長くもつ（Game.aim）。
import * as THREE from 'three';

export class ShadowCache {
  static STILL = 1;
  static ONLY = 2;

  constructor(renderer) {
    const r = this.r = renderer, sm = r.shadowMap, draw = sm.render, still = new THREE.Camera(), move = new THREE.Camera();
    still.layers.set(ShadowCache.STILL); move.layers.set(0); move.layers.enable(ShadowCache.ONLY);
    this.every = 1; this.n = 0; this.key = ''; this.map = this.tex = this.fbo = null; this.redrawn = 0;
    sm.autoUpdate = false;
    sm.render = (lights, scene) => {                                             // 場面を描きはじめるときに、three が呼ぶ
      if (!sm.enabled || !sm.needsUpdate || !lights.length) return;
      const L = lights[0], S = L.shadow, P = L.target.position, key = [S.mapSize.x, sm.type, P.x.toFixed(3), P.y.toFixed(3), P.z.toFixed(3)].join(), fresh = key !== this.key || !S.map || S.map !== this.map;
      if (!fresh && this.n++ % this.every) { sm.needsUpdate = false; return; }
      if (fresh) { draw.call(sm, lights, scene, still); this.save(S.map); this.key = key; this.map = S.map; this.redrawn++; }
      const clear = r.clear; r.clear = () => this.lay(S.map); sm.needsUpdate = true;      // three は、描く前に地図を消す。そこで、消すかわりに写しを敷く
      try { draw.call(sm, lights, scene, move); } finally { r.clear = clear; }
    };
  }

  /** コマの頭で呼ぶ */
  ready() { this.r.shadowMap.needsUpdate = true; }
  dirty() { this.key = ''; }

  copy(from, to, size) {
    const gl = this.r.getContext(), st = this.r.state; st.bindFramebuffer(gl.READ_FRAMEBUFFER, from); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.blitFramebuffer(0, 0, size, size, 0, 0, size, size, gl.DEPTH_BUFFER_BIT, gl.NEAREST); st.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
  save(map) {
    const gl = this.r.getContext(), st = this.r.state, n = map.width;
    if (this.size !== n) {
      if (this.tex) { gl.deleteTexture(this.tex); gl.deleteFramebuffer(this.fbo); }
      this.size = n; this.tex = gl.createTexture(); this.fbo = gl.createFramebuffer();
      st.bindTexture(gl.TEXTURE_2D, this.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tex, 0);
    }
    this.copy(this.r.properties.get(map).__webglFramebuffer, this.fbo, n);
  }
  lay(map) { this.copy(this.fbo, this.r.properties.get(map).__webglFramebuffer, map.width); }
}

/** 影のための粗い形：近い点をひとつにまとめて、三角形を減らした並び（index）を返す。点そのものは元のままなので、骨もポーズの差も、そのまま効く。
 *  at(i)：点の場所（m）、cell：まとめる大きさ（m）、part(i)：別々に残したい部分の番号（骨など） */
export function coarse(index, count, at, cell, part = () => 0) {
  const seen = new Map(), to = new Uint32Array(count), out = [], had = new Set(), q = (v) => Math.round(v / cell) + 512;
  for (let i = 0; i < count; i++) { const [x, y, z] = at(i), k = q(x) + q(y) * 1024 + q(z) * 1048576 + part(i) * 1073741824; let r = seen.get(k); if (r === undefined) seen.set(k, r = i); to[i] = r; }
  for (let t = 0; t + 2 < index.length; t += 3) {
    const a = to[index[t]], b = to[index[t + 1]], c = to[index[t + 2]]; if (a === b || b === c || a === c) continue;
    const [p, m, n] = [a, b, c].sort((x, y) => x - y), k = p * 1e10 + m * 1e5 + n; if (had.has(k)) continue; had.add(k); out.push(a, b, c);
  }
  return new THREE.BufferAttribute(count < 65536 ? new Uint16Array(out) : new Uint32Array(out), 1);
}
/** 影だけを落とす分身：同じ点・同じ材質で、並びだけが粗い（geometry は coarseGeometry で作って、同じ形の子どうしで使い回せる）。元の形は、影を落とさなくする */
export function coarseGeometry(g, index) { const o = new THREE.BufferGeometry(); Object.assign(o.attributes, g.attributes); o.morphAttributes = g.morphAttributes; o.morphTargetsRelative = g.morphTargetsRelative; o.index = index; o.boundingSphere = g.boundingSphere; return o; }
export function shadowTwin(mesh, geometry) {
  const o = mesh.isSkinnedMesh ? new THREE.SkinnedMesh(geometry, mesh.material) : new THREE.Mesh(geometry, mesh.material);
  if (mesh.isSkinnedMesh) { o.bind(mesh.skeleton, mesh.bindMatrix); o.boundingSphere = mesh.boundingSphere; }
  if (mesh.customDepthMaterial) o.customDepthMaterial = mesh.customDepthMaterial;
  if (mesh.morphTargetInfluences) { o.morphTargetInfluences = mesh.morphTargetInfluences; o.morphTargetDictionary = mesh.morphTargetDictionary; }
  o.position.copy(mesh.position); o.quaternion.copy(mesh.quaternion); o.scale.copy(mesh.scale); o.frustumCulled = mesh.frustumCulled;
  o.name = mesh.name + '影'; o.castShadow = true; o.receiveShadow = false; o.layers.set(ShadowCache.ONLY); mesh.castShadow = false; return o;
}

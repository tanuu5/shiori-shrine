// 場面の奥行きだけを見て、絵の線（輪郭と、面の折れ目）を引く仕上げ。
// 平らな面では、奥行きの生の値（1/距離に比例）が画面の上でまっすぐに変わる。そこから外れた所＝段差か折れ目。
// アルファが 0 の画素（シオリ。自分の線を持っている）には引かない。0.6 の画素（小さなキャラ）には、輪郭だけを引いて、面の折れ目は引かない。
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export class InkPass extends Pass {
  constructor() {
    super();
    this.uniforms = {
      tDiffuse: { value: null }, tDepth: { value: null }, uPx: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 100 }, uWidth: { value: 1 },
      uInk: { value: new THREE.Color(0x2a1f2b) }, uStrength: { value: 0.82 }, uFold: { value: 1 }, uPixel: { value: 0.001 },
    };
    this.material = new THREE.ShaderMaterial({
      name: 'InkPass', uniforms: this.uniforms, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse, tDepth;
        uniform vec2 uPx;
        uniform float uNear, uFar, uWidth, uStrength, uFold, uPixel;
        uniform vec3 uInk;
        varying vec2 vUv;
        // 1/距離（遠いほど 0）。生の奥行きから、まっすぐな式で出る
        float inv(vec2 uv) { return 1.0 / uNear - texture2D(tDepth, uv).r * (uFar - uNear) / (uFar * uNear); }
        void main() {
          vec4 c = texture2D(tDiffuse, vUv);
          vec2 p = uPx * uWidth;
          float o = inv(vUv), e = 0.0;
          float dist = 1.0 / max(o, 1e-5);
          if (c.a > 0.5 && dist < uFar * 0.9) {
            vec2 D[4];
            D[0] = vec2(p.x, 0.0); D[1] = vec2(0.0, p.y); D[2] = p * 0.707; D[3] = vec2(p.x, -p.y) * 0.707;
            float jump = 0.0, fold = 0.0, skip = 0.0;
            for (int i = 0; i < 4; i++) {
              vec4 A = texture2D(tDiffuse, vUv + D[i]), B = texture2D(tDiffuse, vUv - D[i]);
              skip = max(skip, step(A.a, 0.5) + step(B.a, 0.5));
              float a = inv(vUv + D[i]), b = inv(vUv - D[i]);
              float l = (a + b - 2.0 * o) * dist;                       // まっすぐからの外れ（距離で割った、割合）
              float s = abs(a - b) * dist;                              // 傾き。床のように寝た面では大きい
              jump = max(jump, abs(l) / (0.02 + s * 0.55));
              fold = max(fold, abs(l) / (uPixel * uWidth) / (1.0 + s * 26.0));
            }
            fold *= smoothstep(0.65, 0.95, c.a);
            float calm = 1.0 - smoothstep(10.0, 46.0, dist);
            e = max(smoothstep(0.45, 0.95, jump) * (1.0 - 0.55 * smoothstep(18.0, 90.0, dist)), smoothstep(0.42, 0.95, fold) * 0.62 * calm * uFold);
            e *= 1.0 - min(skip, 1.0);
          }
          vec3 ink = mix(c.rgb * 0.22, uInk * uInk, 0.55);
          gl_FragColor = vec4(mix(c.rgb, ink, clamp(e, 0.0, 1.0) * uStrength), 1.0);
        }`,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  setSize(w, h) { this.uniforms.uPx.value.set(1 / w, 1 / h); this.h = h; }

  render(renderer, writeBuffer, readBuffer) {
    const U = this.uniforms, c = this.camera;
    U.tDiffuse.value = readBuffer.texture;
    U.tDepth.value = readBuffer.depthTexture;
    U.uNear.value = c.near;
    U.uFar.value = c.far;
    U.uPixel.value = (2 * Math.tan(THREE.MathUtils.degToRad(c.fov) / 2)) / Math.max(this.h, 1);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() { this.material.dispose(); this.quad.dispose(); }
}

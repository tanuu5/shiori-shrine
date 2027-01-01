// 境内の配置を見る（手元だけ）
import * as THREE from 'three';
import { Renderer } from '../src/core/Renderer.js';
import { buildPrecinct, PLACES, gapAt } from '../src/world/precinct.js';
import { lights } from '../src/world/shrine.js';
import { installDevHarness } from './devHarness.js';
const renderer = new Renderer(document.getElementById('app'), { quality: 'high' }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.06, 700), SUN = new THREE.Vector3(0.42, 0.36, 0.83).normalize();
scene.fog = new THREE.Fog(0xf4dcc0, 30, 210); const W = buildPrecinct(scene, SUN), light = lights(scene, SUN); light.dir.target.position.set(0, 0, -3); light.dir.position.copy(SUN).multiplyScalar(60).add(light.dir.target.position);
renderer.setScene(scene, camera); renderer.setLook({ exposure: 1, bloomStrength: 0.22, bloomRadius: 0.7, bloomThreshold: 0.92, vignette: 0.16, saturation: 1.04, contrast: 1.02 });
let time = 0; function step(dt) { time += dt; W.update(time, dt); } function render(dt = 1 / 60) { renderer.render(dt); }
window.L = (from, to, fov = 60) => { light.dir.target.position.set(from[0] * 0.4, 0, (from[2] + to[2]) / 2); light.dir.position.copy(SUN).multiplyScalar(60).add(light.dir.target.position); camera.position.set(...from); camera.lookAt(...to); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); render(); return JSON.stringify(W.merged); };
const dev = installDevHarness({ renderer: renderer.renderer, scene: () => scene, camera: () => camera, step, render, resize: (w, h) => renderer.resize(w, h), state: () => ({}), extra: { W, PLACES, gapAt } });
L([0, 1.48, 13.2], [0, 1.9, -10]); let last = performance.now(); (function loop(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!dev?.paused) step(Math.max(dt, 0)); render(); requestAnimationFrame(loop); })(last); dev?.markReady();

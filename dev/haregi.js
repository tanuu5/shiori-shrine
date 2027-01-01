// 晴れ着の確認（手元だけ）。V({ yaw, pitch, dist, at, fov, pose… }) で向きを変える
import * as THREE from 'three';
import { Renderer } from '../src/core/Renderer.js';
import { loadFigure } from '../src/shiori/figure.js';
import { Girl } from '../src/shiori/Girl.js';
import { lights, sky } from '../src/world/shrine.js';
import { toon } from '../src/world/kit.js';
import { installDevHarness } from './devHarness.js';

const renderer = new Renderer(document.getElementById('app'), { quality: 'high' });
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.05, 700);
const SUN = new THREE.Vector3(0.42, 0.36, 0.83).normalize();
scene.fog = new THREE.Fog(0xf4dcc0, 30, 210);
const heaven = sky(SUN), light = lights(scene, SUN); scene.add(heaven);
light.dir.target.position.set(0, 0, 0); light.dir.position.copy(SUN).multiplyScalar(60);
const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 48), toon(0xe9dcc6)); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
renderer.setScene(scene, camera);
renderer.setLook({ exposure: 1, bloomStrength: 0.22, bloomRadius: 0.7, bloomThreshold: 0.92, vignette: 0.1, saturation: 1.04, contrast: 1.02 });
const figure = await loadFigure('/shiori/shiori.glb', { haregi: true });
scene.add(figure.group);
const girl = new Girl(figure);
const view = { yaw: 25, pitch: 4, dist: 3.6, at: [0, 0.8, 0], fov: 28 };
let time = 0;
function aim() {
  if (view.eye) { const e = girl.eye(); camera.position.set(...e); camera.lookAt(...view.eye); camera.fov = view.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); return; }
  const a = THREE.MathUtils.degToRad(view.yaw), b = THREE.MathUtils.degToRad(view.pitch), [x, y, z] = view.at;
  camera.position.set(x + Math.sin(a) * Math.cos(b) * view.dist, y + Math.sin(b) * view.dist, z + Math.cos(a) * Math.cos(b) * view.dist); camera.lookAt(x, y, z); camera.fov = view.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}
function step(dt) { time += dt; girl.step(dt); aim(); }
function render(dt = 1 / 60) { figure.light(SUN, camera, renderer.renderer.domElement.height, 1.5 * Math.min(devicePixelRatio, 2)); renderer.render(dt); }
/** 姿と向きを変えて、落ち着くまで進める */
Object.assign(window, { girl, figure, THREE });
window.V = (o = {}, sec = 0) => { const { pose, ...v } = o; Object.assign(view, { eye: null }, v); if (pose) { Object.assign(girl, pose); girl.settle(); } for (let t = 0; t < sec; t += 1 / 60) step(1 / 60); aim(); render(); return 'ok'; };
Object.assign(girl, { at: [0, 0], turn: 0 }); girl.settle();
const dev = installDevHarness({ renderer: renderer.renderer, scene: () => scene, camera: () => camera, step, render, resize: (w, h) => renderer.resize(w, h), state: () => ({ view }), extra: { girl, camera, figure } });
let last = performance.now();
(function loop(now) { const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; if (!dev?.paused) step(dt); aim(); render(dt); requestAnimationFrame(loop); })(last);
dev?.markReady();

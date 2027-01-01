// 境内の部品を 1 つずつ見る（手元だけ）。?m=temizuya など
import * as THREE from 'three';
import { Renderer } from '../src/core/Renderer.js';
import * as P from '../src/world/grounds.js';
import { lights, sky } from '../src/world/shrine.js';
import { toon } from '../src/world/kit.js';
import { installDevHarness } from './devHarness.js';
const renderer = new Renderer(document.getElementById('app'), { quality: 'high' }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.05, 700), SUN = new THREE.Vector3(0.42, 0.36, 0.83).normalize();
scene.fog = new THREE.Fog(0xf4dcc0, 30, 210); scene.add(sky(SUN)); const light = lights(scene, SUN); light.dir.target.position.set(0, 0, 0); light.dir.position.copy(SUN).multiplyScalar(60);
const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 48), toon(0xe3dccd)); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
renderer.setScene(scene, camera); renderer.setLook({ exposure: 1, bloomStrength: 0.22, bloomRadius: 0.7, bloomThreshold: 0.92, vignette: 0.1, saturation: 1.04, contrast: 1.02 });
let now = null; const view = { yaw: 25, pitch: 10, dist: 8, at: [0, 1.2, 0], fov: 30 };
window.M = (name, ...a) => { if (now) scene.remove(now); now = typeof name === 'string' ? P[name](...a) : name; scene.add(now); return 'ok'; };
window.V = (o = {}) => { Object.assign(view, o); const a = THREE.MathUtils.degToRad(view.yaw), b = THREE.MathUtils.degToRad(view.pitch), [x, y, z] = view.at; camera.position.set(x + Math.sin(a) * Math.cos(b) * view.dist, y + Math.sin(b) * view.dist, z + Math.cos(a) * Math.cos(b) * view.dist); camera.lookAt(x, y, z); camera.fov = view.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); render(); return 'ok'; };
Object.assign(window, { P, THREE, scene }); function render(dt = 1 / 60) { renderer.render(dt); }
const dev = installDevHarness({ renderer: renderer.renderer, scene: () => scene, camera: () => camera, step() {}, render, resize: (w, h) => renderer.resize(w, h), state: () => ({ view }) });
M(new URLSearchParams(location.search).get('m') || 'temizuya'); V(); (function loop() { render(); requestAnimationFrame(loop); })(); dev?.markReady();

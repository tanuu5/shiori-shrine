// 参拝客を並べて見る（手元だけ）
import * as THREE from 'three';
import { Renderer } from '../src/core/Renderer.js';
import { lights, sky } from '../src/world/shrine.js';
import { toon } from '../src/world/kit.js';
import { loadCast, Guest, NAMES } from '../src/cast/Cast.js';
import { installDevHarness } from './devHarness.js';
const renderer = new Renderer(document.getElementById('app'), { quality: 'high' }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.05, 700), SUN = new THREE.Vector3(0.42, 0.36, 0.83).normalize();
scene.add(sky(SUN)); const light = lights(scene, SUN); light.dir.target.position.set(0, 0, 0); light.dir.position.copy(SUN).multiplyScalar(60);
const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 48), toon(0xe3dccd)); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
renderer.setScene(scene, camera); renderer.setLook({ exposure: 1, bloomStrength: 0.22, bloomRadius: 0.7, bloomThreshold: 0.92, vignette: 0.1, saturation: 1.04, contrast: 1.02 });
const cast = await loadCast('/cast/'), G = NAMES.map((n, i) => { const g = new Guest(cast[n], { act: 'idle', phase: i }); g.root.position.set((i % 5 - 2) * 1.0, 0, -Math.floor(i / 5) * 1.6); scene.add(g.root); return g; });
let time = 0; camera.position.set(0, 2.4, 8.2); camera.lookAt(0, 0.35, -0.8);
window.A = (act) => { for (const g of G) g.act = act; return JSON.stringify(G.map((g) => [Object.keys(g.model.poses).join('/'), +g.model.tall.toFixed(2)])); };
function step(dt) { time += dt; for (const g of G) g.update(time); } function render(dt = 1 / 60) { camera.updateMatrixWorld(); renderer.render(dt); }
const dev = installDevHarness({ renderer: renderer.renderer, scene: () => scene, camera: () => camera, step, render, resize: (w, h) => renderer.resize(w, h), state: () => ({}), extra: { G } });
let last = performance.now(); (function loop(now) { const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; if (!dev?.paused) step(dt); render(); requestAnimationFrame(loop); })(last); dev?.markReady();

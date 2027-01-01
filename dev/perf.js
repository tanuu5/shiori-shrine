// 実機の重さを測る（?perf のときだけ読み込む）。1 回タップすると、条件を 1 つずつ変えながら自動で測り、結果を画面に出す。手元のサーバー（http）で開いたときだけ、/__perf へも送る（公開した版では、どこにも送らない）。
//   間隔：画面が書き換わる間隔（実際の滑らかさ）　まとめ描き：続けて描いて、終わりまで待った 1 コマの時間（上限に隠れない、本当の重さ）
const post = async (body) => { if (location.protocol !== 'http:') return false; try { return (await fetch('/__perf', { method: 'POST', body })).ok; } catch { return false; } };   // 手元のサーバーの受け口
const wait = (ms) => new Promise((f) => setTimeout(f, ms));
const mid = (a, p = 0.5) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(2) : null; };

export function installPerf({ game: g, renderer: r, audio }) {
  const gl = r.renderer.getContext(), px = new Uint8Array(4), box = document.createElement('div'), q = new URLSearchParams(location.search), log = { resize: 0, hidden: 0 };
  box.style.cssText = 'position:fixed;inset:0;z-index:99;display:grid;place-content:center;text-align:center;background:rgba(20,12,16,.62);color:#fff;font:600 17px/1.7 system-ui;padding:24px;white-space:pre-wrap;overflow:auto;-webkit-user-select:text;user-select:text';
  box.textContent = '重さの計測\n\n画面を 1 回タップしてください\n（40 秒ほど。終わるまで、さわらずに待ちます）'; document.body.append(box);
  addEventListener('resize', () => log.resize++); document.addEventListener('visibilitychange', () => log.hidden++);
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  /** sec 秒、ふつうに回して、間隔と CPU の時間をとる */
  const watch = async (sec) => {
    const T = [], s0 = g.step, r0 = g.render; let cs = 0, cr = 0, n = 0, on = true, last = 0;
    g.step = function (dt) { const t = performance.now(); s0.call(g, dt); cs += performance.now() - t; }; g.render = function (dt) { const t = performance.now(); r0.call(g, dt); cr += performance.now() - t; n++; };
    const f = (now) => { if (last) T.push(now - last); last = now; if (on) requestAnimationFrame(f); }; requestAnimationFrame(f); await wait(sec * 1000); on = false; delete g.step; delete g.render;
    return { 間隔: mid(T), 遅いほう: mid(T, 0.95), 最大: mid(T, 1), コマ: T.length, 進める: +(cs / Math.max(1, n)).toFixed(2), 描く命令: +(cr / Math.max(1, n)).toFixed(2), 倍率: +r.pixelRatio.toFixed(2) };
  };
  /** 続けて描いて、1 コマの本当の時間を出す。GPU は、暇だと自分で速度を落とす（短く測ると、同じ条件で 3 ms にも 12 ms にもなった）。全力で回しはじめて、落ち着いてからの分だけを数える */
  const batch = (fn, ms = 800) => { const t0 = performance.now(); let n = 0, t1 = 0, n1 = 0; for (;;) { fn(); fn(); fn(); sync(); n += 3; const t = performance.now(); if (!t1 && t - t0 > ms * 0.5) { t1 = t; n1 = n; } else if (t - t0 > ms && n > n1) return +((t - t1) / (n - n1)).toFixed(2); } };
  const draw = () => g.render(1 / 60);
  /** JavaScript の高速化（JIT）が効いているか。iPhone・iPad の Safari は、http:// のページ（localhost を除く）や「ロックダウンモード」では、高速化を止める。計算が 20〜30 倍遅くなる */
  const speed = () => { const a = new Float64Array(4096).fill(0.5), f = (n) => { let s = 0; for (let k = 0; k < n; k++) for (let i = 0; i < 4096; i++) { a[i] = a[i] * 0.999 + 0.0005; s += a[i]; } return s; }; f(60); const t = performance.now(); f(200); return +(performance.now() - t).toFixed(1); };
  /** 1 回分の計算の内訳（ミリ秒） */
  const parts = () => {
    const P = g.player.girl, K = P.kimono, S = K.sleeves[0], dt = 1 / 60, me = { x: 0, z: 0, sees: () => false }, one = (f) => { const T = []; for (let i = 0; i < 5; i++) { const t = performance.now(); f(); T.push(performance.now() - t); } return mid(T, 0.3); };
    return { ぜんぶ: one(() => g.step(dt)), シオリ: one(() => P.step(dt)), 骨: one(() => P.pose(dt)), 着物: one(() => K.update(P.D, dt, P.hide)), すそ: one(() => K.lower.update(dt)), 袖ひとつ: one(() => S.update(dt)), 袖の揺れ: one(() => S.sim(1 / 60)), 袖の形: one(() => S.draw()), 人々: one(() => g.crowd.update(dt, me)), 境内: one(() => g.world.update(1, dt)) };
  };
  /** 線の段が重い理由を、切り分ける（?perf&ink） */
  async function ink() {
    const out = { いつ: new Date().toISOString(), 端末: navigator.userAgent, 画面: [innerWidth, innerHeight, devicePixelRatio], キャンバス: [r.domElement.width, r.domElement.height], GPU: gl.getParameter(gl.RENDERER), 版: (q.get('perf') || '') + '-ink', 結果: {} }, R = out.結果, THREE = g.THREE || (await import('three'));
    g.start?.(); for (let i = 0; i < 400 && g.state !== 'walk' && g.state !== 'rite'; i++) await wait(20); await wait(1200); r.adaptive = false; const P = r.preset;
    const re = (msaa, type) => { r._build({ ...P, msaa }); if (type !== undefined) for (const t of [r.composer.renderTarget1, r.composer.renderTarget2]) { t.depthTexture.dispose(); t.depthTexture = new THREE.DepthTexture(1, 1, type); } r.renderPass.scene = r.scene; r.renderPass.camera = r.camera; r.ink.camera = r.camera; r.resize(); };
    const one = async (name, on, off) => { box.textContent = `計測中… ${name}`; on(); draw(); draw(); sync(); await wait(300); const a = [1, 2].map(() => batch(draw)); R[name] = { まとめ描き: mid(a, 0), 遅いほう: mid(a, 1) }; off?.(); draw(); sync(); };
    await one('もとのまま（MSAA 4・32F）', () => re(4)); await one('線なし', () => { r.ink.enabled = false; }, () => { r.ink.enabled = true; });
    await one('MSAA 0・32F', () => re(0)); await one('MSAA 0・24 ビット', () => re(0, THREE.UnsignedIntType)); await one('MSAA 0・16 ビット', () => re(0, THREE.UnsignedShortType)); await one('MSAA 4・24 ビット', () => re(4, THREE.UnsignedIntType)); re(0);
    const M = r.ink.material, f0 = M.fragmentShader, sh = (name, f) => one(name, () => { M.fragmentShader = f; M.needsUpdate = true; }, () => { M.fragmentShader = f0; M.needsUpdate = true; });
    await sh('何もしない線の段（色を写すだけ）', 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDiffuse, vUv); }');
    await sh('奥行きを 1 回だけ読む', 'uniform sampler2D tDiffuse, tDepth; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDiffuse, vUv) * (0.999 + 0.001 * texture2D(tDepth, vUv).r); }');
    await sh('奥行きを 9 回読む', 'uniform sampler2D tDiffuse, tDepth; uniform vec2 uPx; varying vec2 vUv; void main() { float s = 0.0; for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) s += texture2D(tDepth, vUv + uPx * vec2(float(i), float(j))).r; gl_FragColor = texture2D(tDiffuse, vUv) * (0.999 + 0.0001 * s); }');
    await sh('奥行きのかわりに色を読む', f0.replace(/tDepth, uv\)\.r/, 'tDiffuse, uv).r'));
    await one('線あり・にじみなし', () => { r.bloom.enabled = false; }, () => { r.bloom.enabled = true; });
    const sent = await post(JSON.stringify(out, null, 1)); box.textContent = (sent ? '送りました\n' : '') + Object.entries(R).map(([k, v]) => `${k}：${v.まとめ描き}`).join('\n');
  }
  async function run() {
    if (q.has('ink')) return ink();
    const out = { いつ: new Date().toISOString(), 端末: navigator.userAgent, 画面: [innerWidth, innerHeight, devicePixelRatio], キャンバス: [r.domElement.width, r.domElement.height], GPU: gl.getParameter(gl.RENDERER), 版: q.get('perf') || '', 結果: {} }, R = out.結果;
    const say = (t) => { box.textContent = `計測中… ${t}\n\nさわらずに、お待ちください`; box.style.background = 'rgba(20,12,16,.18)'; };
    try { audio.unlock(); } catch { /* 音が出ない端末 */ }
    g.start?.(); for (let i = 0; i < 400 && g.state !== 'walk' && g.state !== 'rite'; i++) await wait(20); await wait(1500);
    say('そのまま'); R.そのまま = await watch(4); R.そのまま.まとめ描き = batch(draw); R.そのまま.進めるだけ = batch(() => g.step(1 / 60), 300); out.音 = audio.ctx?.state || 'なし'; out.大きさの変化 = { ...log };
    out.計算の速さ = speed(); out.高速化 = out.計算の速さ < 12 ? 'あり' : 'なし'; out.内訳 = parts();
    say('音なし'); await Promise.race([audio.ctx?.suspend?.(), wait(400)]); R.音なし = await watch(2.5); await Promise.race([audio.ctx?.resume?.(), wait(400)]);
    const auto = r.adaptive; r.adaptive = false;
    const S = r.renderer.shadowMap, sh = [S.autoUpdate, g.light?.dir], P = r.preset, girl = g.figure?.group;
    const rebuild = (p) => { if (!r.rebuild) { r._build(p); r.renderPass.scene = r.scene; r.renderPass.camera = r.camera; r.ink.camera = r.camera; r.resize(); } else r.rebuild(p); };
    const test = async (name, on, off, sec = 1.6) => { say(name); try { on(); draw(); sync(); await wait(250); const o = await watch(sec); o.まとめ描き = batch(draw); R[name] = o; } catch (e) { R[name] = String(e).slice(0, 160); } off(); draw(); sync(); };
    await test('ぎざぎざ取りなし', () => rebuild({ ...P, msaa: 0 }), () => rebuild(P));
    const px0 = r.pixelRatio; await test('倍率 1', () => r.setScale(1), () => r.setScale(px0)); await test('ぎざぎざ取りなし・倍率 1', () => { rebuild({ ...P, msaa: 0 }); r.setScale(1); }, () => { rebuild(P); r.setScale(px0); });
    await test('影なし', () => { sh[1].castShadow = false; }, () => { sh[1].castShadow = true; });
    await test('シオリなし', () => { girl.visible = false; }, () => { girl.visible = true; });
    await test('線なし', () => { r.ink.enabled = false; }, () => { r.ink.enabled = true; }); if (r.bloom) await test('にじみなし', () => { r.bloom.enabled = false; }, () => { r.bloom.enabled = true; });
    const r1 = r.render; await test('仕上げなし（じかに描く）', () => { r.render = function () { const k = r.renderer; k.setRenderTarget(null); S.needsUpdate = true; k.render(r.scene, r.camera); }; }, () => { delete r.render; void r1; });
    await test('何も描かない', () => { r.render = function () { r.renderer.setRenderTarget(null); r.renderer.clear(); }; }, () => { delete r.render; });
    r.adaptive = auto; R.さいごに = await watch(2.5);
    const body = JSON.stringify(out, null, 1); const sent = await post(body);
    box.style.cssText += ';background:rgba(20,12,16,.9);place-content:start center;text-align:left;font:12px/1.5 ui-monospace,monospace'; box.textContent = (sent ? '計測できました。結果を Mac に送りました。ありがとうございます！\n\n' : '計測できました。この画面を写真に撮って、送ってください。\n\n') + Object.entries(R).map(([k, v]) => `${k}： ${typeof v === 'string' ? v : `間隔 ${v.間隔} / 描く ${v.まとめ描き ?? '-'} / 進める ${v.進める} ms`}`).join('\n') + `\n\nJS の高速化：${out.高速化}（${out.計算の速さ}）\n${Object.entries(out.内訳).map(([k, v]) => `${k} ${v}`).join(' / ')}\n\n${out.キャンバス} ×${out.画面[2]} 音:${out.音} 大きさの変化:${out.大きさの変化?.resize}\n${out.GPU}`;
  }
  box.addEventListener('click', () => { if (!box.dataset.on) { box.dataset.on = '1'; run().catch((e) => { box.textContent = '計測できませんでした\n' + e; }); } });
  if (q.has('go')) { box.dataset.on = '1'; run(); }
}

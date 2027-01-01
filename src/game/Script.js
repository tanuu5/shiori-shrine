// 所作の進行役。ジェネレーターを 1 コマずつ進める（実時間のタイマーは使わない。コマ送りの撮影でも同じに動く）。
//   yield 0.5            0.5 秒待つ
//   yield (dt) => 条件    毎コマ呼んで、true になるまで待つ
//   yield* ほかの所作()    続けて行う
export class Script {
  constructor() { this.gen = null; this.wait = null; this.name = ''; }
  get busy() { return !!this.gen; }
  run(gen, name = '') { this.stop(); this.gen = gen; this.wait = null; this.name = name; this.step(0); }
  /** 途中でやめる（finally の後片づけは行われる） */
  stop() { const g = this.gen; this.gen = null; this.wait = null; this.name = ''; g?.return(); }
  step(dt) {
    for (let n = 0; this.gen && n < 60; n++) {
      if (typeof this.wait === 'number') { this.wait -= dt; if (this.wait > 1e-6) return; }
      else if (this.wait && !this.wait(dt)) return;
      dt = 0;                                                                  // 同じコマの中では、時間は 1 度だけ進める
      const g = this.gen, r = g.next();
      if (this.gen !== g) return;                                              // 中で、別の所作に替わった
      if (r.done) { this.gen = null; this.wait = null; this.name = ''; return; }
      this.wait = r.value ?? 0;
    }
  }
}

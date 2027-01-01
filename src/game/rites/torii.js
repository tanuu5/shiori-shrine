// 鳥居の前の一礼
import { PLACES } from '../../world/precinct.js';
export function* torii(g, { here = false } = {}) {
  const p = g.player;
  if (!here) yield* g.walkTo(PLACES.torii);
  p.aim = { yaw: 180, pitch: -5, rate: 3 };
  g.card({ key: 'rite.torii', no: '一', act: 'act.bow', stay: true });
  yield* g.bowOnce(34);
  g.finish('torii');
  g.guide.toast('toast.torii', 4.5);
  g.card(null); p.aim = null;
  yield 0.4;
}

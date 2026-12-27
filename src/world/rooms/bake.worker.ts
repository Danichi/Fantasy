import { Solver, type RoomPlan, type Sky } from './bake';

// Works out a room's light away from the game's own thread, and remembers the
// last few rooms so going back in costs nothing.
const kept = new Map<string, Solver>();
onmessage = (e: MessageEvent<{ id: number; key: string; plan?: RoomPlan; sky: Sky; again?: boolean }>) => {
  const { id, key, plan, sky, again } = e.data, t0 = performance.now();
  let s = kept.get(key), solved = 0;
  if (!s) {
    if (!plan) return postMessage({ id, missing: true });
    s = new Solver(plan);
    solved = performance.now() - t0;
    kept.set(key, s);
    if (kept.size > 3) kept.delete(kept.keys().next().value!);
  }
  const l = s.light(sky, again), took = performance.now() - t0;
  postMessage({ id, ...l, solved, took }, { transfer: [l.day.buffer, l.probes.buffer, l.air.buffer, ...(l.lamp ? [l.lamp.buffer] : [])] });
};

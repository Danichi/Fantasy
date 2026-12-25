import { test, expect, SLOW } from './fixtures';

// The rebuilt skiff (docs/design/sailing.md): she sails by forces, ties up from any
// angle, can't be left stuck, and hands back where she was hired.

const hire = () => {
  const g = (window as any).__game, s = g.sailing;
  if (g.weather) g.weather.forced = 'clear';
  g.player.invulnerable = true;
  g.player.prog.addGold(500);
  const b = s.rent('skiff');
  g.stepSim(40); s.board(b); g.stepSim(5);
  (window as any).__put = (u: number, v: number, yaw: number, speed: number) => { b.pos.set(4080 + u, 0, -1200 + v); b.yaw = yaw; b.speed = speed; g.stepSim(1); };
  (window as any).__hold = (keys: string[], n: number) => { for (const k of keys) g.input.press(k); g.stepSim(n); for (const k of keys) g.input.release(k); };
  (window as any).__offers = (re: string) => s.interactables.some((i: any) => i.enabled() && new RegExp(re).test(i.label()));
  /** a steady wind for her alone, blowing toward (x, z) */
  (window as any).__blow = (x: number, z: number, speed: number) => { b.windOverride = { dir: new g.THREE.Vector2(x, z).normalize(), speed }; };
};

test('she sails: across the wind beats close-hauled, she carries her way, and a tack goes through the wind', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  await game.page.evaluate(hire);
  const r = await game.page.evaluate(() => {
    const w = window as any, b = w.__game.sailing.current, h = b.boat.hull;
    w.__hold(['KeyW'], 30);
    const run = (yaw: number) => { w.__blow(0, 1, 8); w.__put(900, 300, yaw, 2); w.__hold(['KeyW'], 780); return h.speed; };
    // (The wind blows south: north is into it.)
    const close = run(Math.PI - 0.75), across = run(Math.PI / 2 - 0.2), off = Math.abs(h.heel);
    w.__hold(['KeyS'], 90);
    const v0 = h.speed; w.__game.stepSim(120); const v1 = h.speed;
    // From one side of the wind, round and let go just past it: she falls off and sails away on the other.
    w.__put(900, 300, Math.PI - 0.9, 2.6); w.__hold(['KeyW'], 200);
    const before = Math.sign(Math.sin(h.yaw)); let n = 0;
    w.__game.input.press('KeyA'); while (Math.sign(Math.sin(h.yaw)) === before && n++ < 600) w.__game.stepSim(1); w.__game.input.release('KeyA');
    w.__game.stepSim(600);
    return { close, across, off, v0, v1, turned: n, after: Math.sign(Math.sin(h.yaw)), before, speed: h.speed, sank: b.sunk, over: b.capsized };
  });
  expect(r.close).toBeGreaterThan(1.8);
  expect(r.across).toBeGreaterThan(r.close + 0.3);
  expect(r.across).toBeLessThan(9);
  expect(r.v1).toBeGreaterThan(r.v0 * 0.35);
  expect(r.turned).toBeLessThan(600);
  expect(r.after).toBe(-r.before);
  expect(r.speed).toBeGreaterThan(1.8);
  expect(r.over).toBe(false);
  expect(game.errors).toEqual([]);
});

test('left head to wind she finds her own way out, and is shoved off a wall she is pinned on', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  await game.page.evaluate(hire);
  const r = await game.page.evaluate(() => {
    const w = window as any, b = w.__game.sailing.current, h = b.boat.hull;
    w.__hold(['KeyW'], 30); w.__blow(0, 1, 8);
    w.__put(900, 300, Math.PI, 0); w.__hold(['KeyW'], 60); w.__game.stepSim(840);
    const irons = h.speed;
    // Against the east quay with the wind square onto it.
    w.__blow(1, 0, 7); w.__put(137.8, 92, 0, 0); w.__game.stepSim(120);
    const x0 = b.pos.x; w.__hold(['KeyW', 'KeyD'], 420);
    return { irons, off: x0 - b.pos.x, moved: Math.hypot(b.pos.x - 4217.8, b.pos.z + 1108), hull: b.sections.map((v: number) => v / (b.stats.hull)) };
  });
  expect(r.irons).toBeGreaterThan(1.8);
  expect(r.moved).toBeGreaterThan(3); // 3.5 to 6 m, as the waves catch her; a stuck boat stays put
  expect(Math.min(...r.hull)).toBeGreaterThan(0.15);
  expect(game.errors).toEqual([]);
});

test('gliding in nose-first she is hauled round and tied up; stepping ashore hands her back', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  await game.page.evaluate(hire);
  const r = await game.page.evaluate(() => {
    const w = window as any, g = w.__game, s = g.sailing, b = s.current, h = b.boat.hull;
    const berthed = h.moored; w.__hold(['KeyW'], 30); w.__hold(['KeyS'], 40);
    w.__blow(0.4, -1, 3);
    w.__put(114, 60.5, 2.36, 1.6);
    let n = 0; while (!w.__offers('Throw a line') && n++ < 600) g.stepSim(1);
    const yaw0 = h.yaw; w.__hold(['KeyE'], 4); g.stepSim(900);
    const tied = h.moored, lines = h.lines.length, speed = Math.hypot(h.vel.x, h.vel.z), hp = Math.min(...b.sections) / Math.max(...b.sections);
    const offer = w.__offers('Step ashore'); w.__hold(['KeyE'], 4); g.stepSim(60);
    const P = g.player.pos;
    return { berthed, n, swung: Math.abs(Math.atan2(Math.sin(h.yaw - yaw0), Math.cos(h.yaw - yaw0))), tied, lines, speed, hp, offer, aboard: !!s.current, high: P.y, at: Math.hypot(P.x - b.pos.x, P.z - b.pos.z) };
  });
  expect(r.berthed).toBe(true);
  expect(r.n).toBeLessThan(600);
  expect(r.tied).toBe(true);
  expect(r.lines).toBe(2);
  expect(r.swung).toBeGreaterThan(0.2);
  expect(r.speed).toBeLessThan(0.3);
  expect(r.hp).toBeGreaterThan(0.97);
  expect(r.offer).toBe(true);
  expect(r.aboard).toBe(false);
  expect(r.high).toBeGreaterThan(0.5);
  expect(r.at).toBeLessThan(5);
  expect(game.errors).toEqual([]);
});

test('hitting a quay at speed holes her; touching it does not', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  await game.page.evaluate(hire);
  const r = await game.page.evaluate(() => {
    const w = window as any, b = w.__game.sailing.current, sum = () => b.sections.reduce((a: number, v: number) => a + v, 0);
    w.__hold(['KeyW'], 30); w.__hold(['KeyS'], 40); w.__blow(1, 0, 0.5);
    const full = sum(); w.__put(134, 92, Math.PI / 2, 1.2); w.__game.stepSim(240); const kiss = sum();
    w.__put(130, 92, Math.PI / 2, 6); w.__game.stepSim(240);
    return { full, kiss, crash: sum() };
  });
  expect(r.kiss).toBe(r.full);
  expect(r.crash).toBeLessThan(r.full * 0.97);
  expect(game.errors).toEqual([]);
});

test('capsized, she lies on her side within reach, and comes up again when righted', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  await game.page.evaluate(hire);
  const r = await game.page.evaluate(() => {
    const w = window as any, g = w.__game, s = g.sailing, b = s.current, h = b.boat.hull;
    w.__hold(['KeyW'], 30); w.__blow(0, 1, 8); w.__put(500, 200, 1.5, 3);
    b.capsized = true; b.onEvent('capsize'); g.stepSim(900);
    const P = g.player.pos, down = { heel: Math.abs(h.heel), y: h.pos.y, gap: Math.hypot(P.x - b.pos.x, P.z - b.pos.z), swimming: !s.current, offer: w.__offers('^Right the') };
    w.__hold(['KeyE'], 4); g.stepSim(240);
    return { down, up: Math.abs(h.heel), aboard: s.current === b, capsized: b.capsized };
  });
  expect(r.down.heel).toBeGreaterThan(1.3);
  expect(r.down.heel).toBeLessThan(2.1);
  expect(Math.abs(r.down.y)).toBeLessThan(1.5);
  expect(r.down.gap).toBeLessThan(8);
  expect(r.down.swimming).toBe(true);
  expect(r.down.offer).toBe(true);
  expect(r.capsized).toBe(false);
  expect(r.up).toBeLessThan(0.4);
  expect(r.aboard).toBe(true);
  expect(game.errors).toEqual([]);
});

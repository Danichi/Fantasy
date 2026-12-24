import { test, expect, SLOW } from './fixtures';

// The decked ships (docs/design/sailing.md §7): they sail by the same forces as the
// skiff, you walk aboard by the gangplank and about their decks, the crew do the
// work, and they come alongside on their lines.

const buy = async (kind: string) => {
  const w = window as any, g = w.__game, s = g.sailing, T = g.THREE;
  if (g.weather) g.weather.forced = 'clear';
  g.player.invulnerable = true; g.player.prog.addGold(100000); s.xp = 1e6;
  const { dayCrew } = await import('/src/world/sea/crew.ts' as string);
  s.buy(kind);
  const c = w.__ship = [...s.ships.values()].at(-1), plan = c.boat.plan;
  s.crew.push(...dayCrew(6, 3).map((m: any) => ({ ...m, hire: 'permanent' })));
  w.__walk = (x: number, z: number, n = 600) => {
    g.input.press('KeyW');
    let near = false;
    for (let i = 0; i < n && !near; i += 4) {
      const l = c.toLocal(g.player.pos), to = c.toWorld(new T.Vector3(x, l.y, z));
      near = Math.hypot(x - l.x, z - l.z) < 0.4; g.cam.yaw = Math.atan2(to.x - g.player.pos.x, to.z - g.player.pos.z); if (!near) g.stepSim(4);
    }
    g.input.releaseAll(); g.stepSim(8); return near;
  };
  w.__offer = (re: string) => s.interactables.find((i: any) => i.enabled() && new RegExp(re).test(i.label()));
  // On the quay, abreast of her gate.
  const at = c.toWorld(new T.Vector3(c.beam / 2 + 6, 0, plan.gate)); at.y = 1.4;
  g.player.vehicle = null; g.player.teleport(at); g.stepSim(60);
};

test('up the gangplank, along the deck, up the stairs to the wheel, and ashore again on foot', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  await game.page.evaluate(buy, 'brigantine');
  const r = await game.page.evaluate(async () => {
    const w = window as any, g = w.__game, s = g.sailing, c = w.__ship, p = c.boat.plan, T = g.THREE;
    const { wayTo } = await import('/src/sail/plan.ts' as string);
    const lying = { moored: c.boat.hull.moored, lines: c.boat.hull.lines.length };
    const aboard = w.__walk(1.4, p.gate) && s.current === c;
    const ways = wayTo(p, c.toLocal(g.player.pos), new T.Vector3(0.1, p.wheel[1], p.wheel[2] - 0.7)).map((q: any) => w.__walk(q.x, q.z));
    const up = c.toLocal(g.player.pos), wheel = !!w.__offer('Take the helm');
    const back = wayTo(p, up, new T.Vector3(1.4, p.decks[0].y, p.gate)).map((q: any) => w.__walk(q.x, q.z));
    w.__walk(c.beam / 2 + 4, p.gate, 240);
    return { lying, aboard, ways, height: up.y - p.wheel[1], wheel, back, ashore: !s.current, wet: g.player.swimming, port: s.records.at(-1).port };
  });
  expect(r.lying).toEqual({ moored: true, lines: 2 });
  expect(r.aboard).toBe(true);
  expect(r.ways).not.toContain(false);
  expect(Math.abs(r.height)).toBeLessThan(0.3);
  expect(r.wheel).toBe(true);
  expect(r.back).not.toContain(false);
  expect(r.ashore).toBe(true);
  expect(r.wet).toBe(false);
  expect(r.port).toBe('portAurelle');
  expect(game.errors).toEqual([]);
});

test('the crew do the work: sail goes up faster with hands, someone takes the wheel, and you can haul a rope yourself', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  await game.page.evaluate(buy, 'cutter');
  await game.page.evaluate(async () => {
    const w = window as any, g = w.__game, s = g.sailing, c = w.__ship;
    const { HARBOUR_ROADS } = await import('/src/world/portCity.ts' as string);
    s.board(c); c.boat.hull.lines.length = 0; c.pos.set(HARBOUR_ROADS[0], 0, HARBOUR_ROADS[1]); c.yaw = Math.PI / 2; c.place(); c.place();
    c.windOverride = { dir: new g.THREE.Vector2(0, 1), speed: 8 };
  });
  await game.page.waitForFunction(() => (window as any).__game.sailing.hands?.mates.length === 6, null, { timeout: 60_000 * SLOW });
  const r = await game.page.evaluate(() => {
    const w = window as any, g = w.__game, s = g.sailing, c = w.__ship, T = g.THREE, p = c.boat.plan, jobs = () => s.hands.mates.map((m: any) => m.job?.key ?? '');
    s.takeHelm(); g.stepSim(200);
    const out: any = { down: c.boat.aweigh, wheelHands: !!g.player.vehicle?.grip };
    s.ctl.anchor = false; g.stepSim(60); out.bars = jobs().filter((k: string) => k.startsWith('bar')).length;
    g.stepSim(400); out.up = c.boat.aweigh;
    s.ctl.sail = 1; g.stepSim(60); out.ropes = jobs().filter((k: string) => k.startsWith('rope')).length;
    g.stepSim(1080); out.set = c.boat.hull.hoist; out.speed = c.speed;
    const yaw = c.yaw; s.leaveHelm(); g.stepSim(480);
    out.helmsman = s.hands.helmsman; out.swing = Math.abs(Math.atan2(Math.sin(c.yaw - yaw), Math.cos(c.yaw - yaw))); out.still = c.speed;
    // Take the ropes and bring her sail in.
    const [x, , z] = p.pins[0]; g.player.teleport(c.toWorld(c.spot(x, z + s.pinSide(c, 0) * 0.9, 0.2))); g.stepSim(10);
    const rope = w.__offer('rope|halyard'); out.offered = !!rope; rope?.action();
    g.input.press('KeyS'); g.stepSim(240); g.input.releaseAll(); out.after = s.ctl.sail; out.holding = !!g.player.vehicle?.grip;
    w.__offer('Let go')?.action(); g.stepSim(5); out.free = !g.player.vehicle; out.onDeck = c.onDeck(g.player.pos);
    return out;
  });
  expect(r.down).toBeLessThan(0.05);
  expect(r.wheelHands).toBe(true);
  expect(r.bars).toBeGreaterThan(1);
  expect(r.up).toBe(1);
  expect(r.ropes).toBeGreaterThan(1);
  expect(r.set).toBeGreaterThan(0.95);
  expect(r.speed).toBeGreaterThan(2.5);
  expect(r.helmsman).toBeTruthy();
  expect(r.swing).toBeLessThan(0.12);
  expect(r.still).toBeGreaterThan(2.5);
  expect(r.offered).toBe(true);
  expect(r.after).toBeLessThan(0.1);
  expect(r.holding).toBe(true);
  expect(r.free).toBe(true);
  expect(r.onDeck).toBe(true);
  expect(game.errors).toEqual([]);
});

test('a galleon warps in on her lines and puts a gangplank across', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  await game.page.evaluate(buy, 'galleon');
  const r = await game.page.evaluate(() => {
    const w = window as any, g = w.__game, s = g.sailing, c = w.__ship, h = c.boat.hull;
    const side = Math.sign(c.toLocal(h.lines[0].to.clone()).x), hp = c.sections[0];
    s.board(c); s.takeHelm(); s.skipper.castOff(c, s.ctl);
    c.pos.x += Math.cos(c.yaw) * -side * 8; c.pos.z -= Math.sin(c.yaw) * -side * 8; c.yaw += 0.12; c.speed = 0; c.place(); c.place(); g.stepSim(20);
    const adrift = !h.moored, line = w.__offer('Throw the lines'); line?.action();
    let n = 0; while (!h.moored && n++ < 30) g.stepSim(60);
    g.stepSim(60);
    const foot = s.skipper.planks.get(c)?.to;
    return { adrift, thrown: !!line, secs: n, gap: foot ? Math.abs(c.toLocal(foot.clone()).x) - c.beam / 2 : 99, dock: !!w.__offer('Dock at Port Aurelle'), unhurt: c.sections[0] === hp };
  });
  expect(r.adrift).toBe(true);
  expect(r.thrown).toBe(true);
  expect(r.secs).toBeLessThan(28);
  expect(r.gap).toBeLessThan(5);
  expect(r.dock).toBe(true);
  expect(r.unhurt).toBe(true);
  expect(game.errors).toEqual([]);
});

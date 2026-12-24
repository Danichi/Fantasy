import { test, expect, SLOW } from './fixtures';

// Battle at sea (docs/design/sailing.md §8): guns you lay yourself, holes where the
// shot struck, water by how deep they lie, masts that go over the side, and the work
// of making it all good.

/** A brigantine of yours with six-pounders, and an enemy lying off her right side who does nothing. */
const fight = async ([off, crew]: number[]) => {
  const w = window as any, g = w.__game, s = g.sailing, T = g.THREE;
  if (g.weather) g.weather.forced = 'clear';
  g.player.invulnerable = true; g.player.prog.addGold(100000); s.xp = 1e6; s.learn('quickLoad'); s.learn('chainShot');
  const r = s.buy('brigantine'); r.fit = { ...r.fit, guns: 2 };
  const c = w.__ship = s.ships.get(r.id); c.refit(r.fit);
  if (crew) { const { dayCrew } = await import('/src/world/sea/crew.ts' as string); s.crew.push(...dayCrew(crew, 3).map((m: any) => ({ ...m, hire: 'permanent' }))); }
  c.pos.set(4200, 0, 700); c.yaw = 0; c.place(); s.board(c); s.takeHelm(); s.ctl.anchor = false;
  const p = w.__foe = s.spawnPirate(new T.Vector3(4200 - off, 0, 703), 2.5);
  p.update = (dt: number) => p.ship.update(dt, { rudder: 0, sail: 0, reef: false, anchor: true, sheet: null, row: 0 }, { skill: 1, assisted: true });
  w.__lay = () => { c.pos.set(4200, 0, 700); c.yaw = 0; c.speed = 0; p.ship.pos.set(4200 - off, 0, 703); p.ship.yaw = 0; g.cam.yaw = -Math.PI / 2; g.cam.pitch = 0.03; };
  /** Look from the helm at a height above the sea where she lies, with the button held as told. */
  w.__aim = (high: number, n = 90, dz = 0) => { for (let i = 0; i < n; i += 6) { const k = g.cam.camera.position, q = p.ship.pos; g.cam.yaw = Math.atan2(q.x - k.x, q.z + dz - k.z); g.cam.pitch = Math.atan2(k.y - (-1.2 + high), Math.hypot(q.x - k.x, q.z + dz - k.z)); g.cam.update(0.1, g.player.pos, false); g.stepSim(6); } };
  w.__lay(); g.stepSim(20); w.__lay();
};

test('hold to lay the guns, let go to fire: the shot goes where you look, holes her there, and she fills', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  await game.page.evaluate(fight, [60, 0]);
  const r = await game.page.evaluate(() => {
    const w = window as any, g = w.__game, s = g.sailing, p = w.__foe.ship, out: any = {};
    g.input.press('Mouse0'); w.__aim(0.6, 180);
    const a = s.battery.aim; out.aim = { side: a.side, bears: a.bears, range: Math.round(a.range), on: a.mark?.ship === p, held: s.gunnery.flying };
    g.input.release('Mouse0'); g.stepSim(2); out.first = s.gunnery.shots.length; out.all = s.gunnery.flying; out.reload = s.reload[1];
    g.stepSim(120);
    out.holes = p.wounds.holes.map((h: any) => ({ side: h.side, y: h.y, z: h.z })); out.hull = p.hullFrac; out.mine = w.__ship.hullFrac;
    // Again at once: not loaded.
    g.input.press('Mouse0'); g.stepSim(2); g.input.release('Mouse0'); g.stepSim(2); out.again = s.gunnery.flying;
    // Opening a menu while you aim is no order to fire.
    s.reload[1] = 0; w.__lay(); g.input.press('Mouse0'); w.__aim(0.6, 12); g.input.uiMode = true; g.input.releaseAll(); g.stepSim(3); g.input.uiMode = false; g.stepSim(3); out.menu = s.gunnery.flying;
    // Look ahead: nothing bears.
    s.reload[1] = 0; g.cam.yaw = 0; g.cam.update(0.1, g.player.pos, false); g.input.press('Mouse0'); g.stepSim(3); g.input.release('Mouse0'); g.stepSim(2); out.ahead = s.gunnery.flying;
    // The holes she has let the sea in; patched, they all but stop.
    for (const z of [-4, 0, 4]) p.damage(p.sectionOf(new g.THREE.Vector3(0, 0, z)), p.stats.hull * 0.25, new g.THREE.Vector3(3, -0.6, z)); for (const h of p.wounds.holes) h.y = -0.6; g.stepSim(240); out.leak = p.wounds.leak; out.water = p.water;
    for (const h of [...p.wounds.holes]) p.wounds.patch(h, 9); g.stepSim(30); out.patched = p.wounds.leak; out.open = p.wounds.open.length;
    return out;
  });
  expect(r.aim).toMatchObject({ side: 1, bears: true, on: true, held: 0 });
  expect(Math.abs(r.aim.range - 57)).toBeLessThan(8);
  expect(r.first).toBeGreaterThan(0);
  expect(r.all).toBeGreaterThanOrEqual(3);
  expect(r.reload).toBeGreaterThan(3);
  // On the side that faces you, low down where you looked.
  expect(r.holes.length).toBeGreaterThanOrEqual(2);
  for (const h of r.holes) { expect(h.side).toBe(1); expect(h.y).toBeLessThan(2.6); }
  expect(r.hull).toBeLessThan(1);
  expect(r.mine).toBe(1);
  expect(r.again).toBe(0);
  expect(r.menu).toBe(0);
  expect(r.ahead).toBe(0);
  expect(r.leak).toBeGreaterThan(0.003);
  expect(r.water).toBeGreaterThan(0);
  expect(r.open).toBe(0);
  expect(r.patched).toBeLessThan(r.leak * 0.2);
  expect(game.errors).toEqual([]);
});

test('a mast goes over the side, drags her round, is cut away and jury rigged; and a save remembers it', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  await game.page.evaluate(fight, [900, 0]);
  const r = await game.page.evaluate(async () => {
    const w = window as any, g = w.__game, s = g.sailing, c = w.__ship, W = c.wounds, T = g.THREE, out: any = {};
    const { placeOf } = await import('/src/sail/chores.ts' as string), { shipMotion, restoreMotion } = await import('/src/world/sea/shipState.ts' as string);
    const pole = c.boat.rig.poles[0].g, stand = (k: any) => { const at = placeOf(c, k, new T.Vector3()); s.letGo(); g.player.teleport(c.toWorld(at.add(new T.Vector3(0, 0.1, 0)))); g.stepSim(10); };
    const offer = (re: RegExp) => s.interactables.find((i: any) => i.enabled() && re.test(i.label()) && i.pos.distanceTo(g.player.pos) < i.radius);
    W.shake(0, 1e4, -1); out.falling = W.masts[0].state; g.stepSim(300); out.over = W.masts[0].state; out.lies = pole.quaternion.angleTo(new T.Quaternion()); out.tow = W.tow; out.left = W.sailing;
    s.ctl.sail = 1; g.stepSim(600); const yaw = c.yaw; out.swung = Math.abs(yaw) + 0;
    const kept = shipMotion(c); W.heal(); out.healed = W.masts[0].state; restoreMotion(c, structuredClone(kept)); out.back = W.masts[0].state;
    // A save from before masts could fall, with a sprung one: hurt, and still standing.
    const old = { ...structuredClone(kept), mastCap: 0.6 }; delete old.wounds; W.heal(); restoreMotion(c, old); out.sprung = [W.masts[0].state, W.masts[0].hp < 0.5]; restoreMotion(c, structuredClone(kept));
    s.leaveHelm(); stand({ kind: 'cut', mast: 0 }); const cut = offer(/Cut away the foremast/); out.offered = !!cut; cut?.action(); out.at = !!g.player.vehicle; g.stepSim(60); out.half = W.masts[0].state; g.stepSim(420); out.cut = W.masts[0].state; out.free = !g.player.vehicle; out.adrift = pole.parent !== c.boat.rig.group;
    w.__foe.ship.pos.set(9000, 0, 9000); stand({ kind: 'jury', mast: 0 }); offer(/Rig a spare spar/)?.action(); g.stepSim(800); out.jury = W.masts[0].state; out.some = W.sailing;
    c.repairAll(); g.stepSim(10); out.sound = [W.masts[0].state, W.sailing, pole.parent === c.boat.rig.group, pole.quaternion.angleTo(new T.Quaternion())];
    return out;
  });
  expect(r).toMatchObject({ falling: 'falling', over: 'over', healed: 'up', back: 'over', offered: true, at: true, half: 'over', cut: 'gone', free: true, adrift: true, jury: 'jury' });
  expect(r.sprung).toEqual(['up', true]);
  expect(r.lies).toBeGreaterThan(1.4);
  expect(Math.abs(r.tow)).toBeGreaterThan(0.4);
  expect(r.left).toBeLessThan(0.7);
  expect(r.some).toBeGreaterThan(r.left);
  expect(r.sound[0]).toBe('up'); expect(r.sound[1]).toBeCloseTo(1); expect(r.sound[2]).toBe(true); expect(r.sound[3]).toBeLessThan(0.01);
  expect(game.errors).toEqual([]);
});

test('chain brings down canvas and masts; you can serve one gun yourself; the crew plug holes and pump', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  await game.page.evaluate(fight, [45, 6]);
  const r = await game.page.evaluate(async () => {
    const w = window as any, g = w.__game, s = g.sailing, c = w.__ship, f = w.__foe.ship, T = g.THREE, out: any = {};
    const { placeOf } = await import('/src/sail/chores.ts' as string);
    w.__foe.update = (dt: number) => f.update(dt, { rudder: 0, sail: 1, reef: false, anchor: false, sheet: null, row: 0 }, { skill: 1, assisted: true });
    g.stepSim(240); w.__lay(); s.shot = 'chain'; g.input.press('Mouse0'); w.__aim(9, 120); w.__lay(); w.__aim(9, 12); g.input.release('Mouse0'); g.stepSim(120);
    out.sails = f.sailHp / f.stats.sails; out.mast = Math.min(...f.wounds.masts.map((m: any) => m.hp)); out.hull = f.hullFrac; s.shot = 'ball';
    // One gun, by hand.
    s.leaveHelm(); const gun = { kind: 'gun', side: 1, k: 1 }; g.player.teleport(c.toWorld(placeOf(c, gun, new T.Vector3()).add(new T.Vector3(0, 0.1, 0)))); g.stepSim(8);
    const it = s.interactables.find((i: any) => i.enabled() && /Man this gun/.test(i.label())); out.offered = !!it; it?.action(); s.reload[1] = 0; g.cam.update(1, g.player.pos, false); w.__lay(); g.cam.yaw = c.yaw - Math.PI / 2; g.cam.update(1, g.player.pos, false); g.stepSim(20);
    g.input.press('Mouse0'); g.stepSim(20); g.input.release('Mouse0'); g.stepSim(3); out.one = s.gunnery.flying; out.waits = s.battery.wait[1].filter((v: number) => v > 0).length; g.stepSim(60); out.stay = s.labour?.c.kind; s.letGo();
    // Holed low, with hands aboard.
    f.pos.set(9000, 0, 9000); c.damage(1, 60, new T.Vector3(-2.8, -0.2, 0)); c.damage(2, 60, new T.Vector3(2.8, 0, -6)); c.water = 0.35; out.open = c.wounds.open.length;
    for (let i = 0; i < 40 && c.wounds.open.length; i++) { g.stepSim(60); await new Promise((ok) => setTimeout(ok, 10)); } out.left = c.wounds.open.length; g.stepSim(600); out.water = c.water;
    return out;
  });
  expect(r.sails).toBeLessThan(0.95);
  expect(r.mast).toBeLessThan(1);
  expect(r.hull).toBeGreaterThan(0.9);
  expect(r.offered).toBe(true);
  expect(r.one).toBe(1);
  expect(r.waits).toBe(1);
  expect(r.stay).toBe('gun');
  expect(r.open).toBe(2);
  expect(r.left).toBe(0);
  expect(r.water).toBeLessThan(0.3);
  expect(game.errors).toEqual([]);
});

import { test, expect, SLOW } from './fixtures';

// The sea beyond your own rail (docs/design/sailing.md §9): weather you can see coming,
// land you find by looking, and other ships about their own business.

/** Your brigantine, under way, where you say; toasts kept; no weather but what the test sends. */
const sail = async ([x, z, yaw, crew]: number[]) => {
  const w = window as any, g = w.__game, s = g.sailing;
  if (g.weather) g.weather.forced = 'clear';
  g.player.invulnerable = true; g.player.prog.addGold(5000); s.xp = 1e6; s.pirateT = s.monsterT = s.eventT = 1e9; g.seaState.STORMS.length = 0;
  const r = s.buy('brigantine'); r.fit = { ...r.fit, guns: 2 }; const c = (w.__ship = s.ships.get(r.id)); c.refit(r.fit);
  if (crew) { const { dayCrew } = await import('/src/world/sea/crew.ts' as string); s.crew.push(...dayCrew(crew, 3).map((m: any) => ({ ...m, hire: 'permanent' }))); }
  c.pos.set(x, 0, z); c.yaw = yaw; c.place(); s.board(c); s.takeHelm(); s.ctl.anchor = false; s.offshore = true;
  w.__said = []; const was = s.hooks.toast; s.hooks.toast = (m: string) => { w.__said.push(m); was(m); };
  /** Put a voyager on her road as near as she comes to `d` metres from you. */
  w.__bring = (id: string, d: number) => { const t = s.company.traffic, v = t.voyagers.find((q: any) => q.id === id); let best = 1e9, al = 0; for (let q = 0; q < t.length(v); q += 10) { v.along = q; t.place(v); const e = Math.abs(Math.hypot(v.x - c.pos.x, v.z - c.pos.z) - d); if (e < best) { best = e; al = q; } } v.along = al; v.wait = 0; t.place(v); t.buildT = 0; return v; };
  g.stepSim(5);
};

test('a squall is seen, called, and felt before it lands: first the lull, then the gust front', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  await game.page.evaluate(sail, [5600, -200, 0, 4]);
  const r = await game.page.evaluate(() => {
    const w = window as any, g = w.__game, S = g.seaState, c = w.__ship, out: any = {};
    const cell = S.sendWeather('squall', c.pos.x, c.pos.z); out.from = Math.hypot(cell.x - c.pos.x, cell.z - c.pos.z) - cell.r;
    Object.assign(cell, { x: c.pos.x, z: c.pos.z + 1250, vx: 0, vz: -9, r: 300, power: 0.9, age: 60, life: 900 });
    out.clear = S.cellStormAt(c.pos.x, c.pos.z); g.stepSim(400); out.call = w.__said.find((t: string) => /Squall/.test(t));
    const at = (d: number) => { cell.x = c.pos.x; cell.z = c.pos.z + d; const v = S.windAt(c.pos.x, c.pos.z), o = S.localWeather({ cloud: 0, rain: 0, fog: 0, wind: 0.3, storm: 0 }, c.pos.x, c.pos.z); return { speed: v.speed, rain: o.rain, cloud: o.cloud }; };
    out.far = at(900); out.lull = at(500); out.gust = at(345); out.under = at(60);
    at(500); g.stepSim(320); at(345); g.stepSim(200); out.dropped = w.__said.some((t: string) => /wind's dropped/.test(t)); out.comes = w.__said.some((t: string) => /Here it comes/.test(t)); out.times = w.__said.filter((t: string) => /Squall/.test(t)).length;
    // A bank of fog takes the wind and the sight of anything.
    S.STORMS.length = 0; const f = S.sendWeather('fog', c.pos.x, c.pos.z); Object.assign(f, { x: c.pos.x, z: c.pos.z, vx: 0, vz: 0, r: 400, power: 1, age: 60, life: 900 });
    out.fog = S.fogAt(c.pos.x, c.pos.z); out.calm = S.cellStormAt(c.pos.x, c.pos.z);
    return out;
  });
  expect(r.from).toBeGreaterThan(1200);
  expect(r.clear).toBe(0);
  expect(r.call).toMatch(/masthead: "Squall dead ahead! On us in about .*minutes?\. Reef, or run for it!"/);
  expect(r.lull.speed).toBeLessThan(r.far.speed * 0.8);
  expect(r.gust.speed).toBeGreaterThan(r.far.speed * 1.25);
  expect(r.gust.rain).toBeLessThan(0.2);
  expect(r.under.rain).toBeGreaterThan(0.6);
  expect([r.dropped, r.comes, r.times]).toEqual([true, true, 1]);
  expect(r.fog).toBeGreaterThan(0.9);
  expect(r.calm).toBe(0);
  expect(game.errors).toEqual([]);
});

test('land is raised on the horizon, pencilled in with no name, and named through the glass', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  // Gull Lantern's neighbour Longreef, from a mile and a bit off.
  await game.page.evaluate(sail, [9700, -1500, -2.42, 0]);
  const r = await game.page.evaluate(() => {
    const w = window as any, g = w.__game, s = g.sailing, L = s.lookout, c = w.__ship, out: any = {}, at = [8314, -3076];
    const face = () => { const k = g.cam.camera.position; g.cam.yaw = Math.atan2(at[0] - k.x, at[1] - k.z); g.cam.pitch = 0.02; g.cam.update(1 / 60, g.player.pos, false); c.pos.set(9700, 0, -1500); };
    const mark = () => s.seaMarkers().find((m: any) => m.kind === 'isle' && Math.hypot(m.x - at[0], m.z - at[1]) < 5)?.label ?? null;
    out.before = mark();
    g.cam.yaw += Math.PI; L.seen.clear();
    for (let i = 0; i < 180; i++) { face(); g.stepSim(1); } out.raised = mark(); out.said = w.__said.filter((t: string) => /Land/.test(t));
    // Pointed at the water under it, the glass tells you nothing; and it comes up level, and stays where it's put.
    g.cam.pitch = 0.3; g.input.press('KeyB'); g.stepSim(1); out.level = g.cam.pitch; out.steady = g.cam.steady;
    for (let i = 0; i < 120; i++) { face(); g.cam.pitch = 0.3; g.cam.update(1 / 60, g.player.pos, false); g.stepSim(1); } out.water = mark(); out.under = L.subject?.id ?? null;
    g.input.release('KeyB'); g.stepSim(2); out.lowered = g.cam.steady;
    g.input.press('KeyB'); for (let i = 0; i < 150; i++) { face(); g.stepSim(1); } s.frame(0.016); out.caption = L.caption(c); out.view = (document.querySelector('.spyglass') as HTMLElement).style.opacity; out.words = document.querySelector('.spyglass-words')!.textContent; g.input.release('KeyB');
    g.stepSim(3); s.frame(0.016); out.closed = (document.querySelector('.spyglass') as HTMLElement).style.opacity; out.named = mark();
    const kept = JSON.parse(JSON.stringify(s.toJSON())); s.reset(); out.wiped = L.seen.size; L.fromJSON(kept.sights); out.back = mark();
    return out;
  });
  expect(r.before).toBeNull();
  expect(r.level).toBe(0);
  expect(r.steady).toBe(true);
  expect(r.lowered).toBe(false);
  expect(r.water).toBe('Unknown land');
  expect(r.under).toBeNull();
  expect(r.raised).toBe('Unknown land');
  expect(r.said.length).toBeGreaterThan(0);
  expect(r.view).toBe('1');
  expect(r.caption.title).toBe('Longreef');
  expect(r.words).toContain('Longreef');
  expect(r.closed).toBe('0');
  expect(r.named).toBe('Longreef');
  expect(r.wiped).toBe(0);
  expect(r.back).toBe('Longreef');
  expect(game.errors).toEqual([]);
});

test('every road at sea is deep water, and the ships on them sail it', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  await game.page.evaluate(sail, [7000, -2010, 1.2, 0]);
  const r = await game.page.evaluate(async () => {
    const w = window as any, g = w.__game, s = g.sailing, t = s.company.traffic, out: any = { shoal: [] };
    const { heightAt } = await import('/src/world/terrainHeight.ts' as string);
    for (const v of t.voyagers) { const was = v.along, draft = { sloop: 1, cutter: 1.5, brigantine: 2.4, galleon: 3.6 }[v.hull as string]!; for (let q = 0; q < t.length(v); q += 25) { v.along = q; t.place(v); const b = v.round ? 0 : t.berth(v); if (!v.round && (q < b - 20 || q > t.length(v) - b + 20)) continue; const deep = -1.2 - heightAt(v.x, v.z); if (deep < draft + 0.6) out.shoal.push([v.id, Math.round(v.x), Math.round(v.z), +deep.toFixed(1)]); } v.along = was; t.place(v); }
    // Far off she's only a sail, but she gets on with it.
    const far = t.voyagers.find((v: any) => !v.ship && v.wait <= 0 && Math.hypot(v.x - w.__ship.pos.x, v.z - w.__ship.pos.z) > 900), a = far.along; g.stepSim(120); out.far = Math.abs(far.along - a) / 2 / far.speed;
    // Near you she's a real ship, on the same wind and water as yours.
    const v = w.__bring('hind', 260); g.stepSim(20); out.real = !!v.ship; const b = v.along; let shoal = 0;
    for (let i = 0; i < 900; i++) { t.update(1 / 15, w.__ship.pos.set(v.x + 200, 0, v.z), s.current, true); if (v.ship?.grounded) shoal++; } out.way = (v.along - b) * v.way; out.grounded = shoal; out.stuck = v.stuck;
    w.__ship.pos.set(v.x + 1500, 0, v.z + 900); g.stepSim(4); out.gone = !v.ship; out.kept = Math.abs(v.along) > 0;
    return out;
  });
  expect(r.shoal.slice(0, 12)).toEqual([]);
  expect(r.far).toBeGreaterThan(0.9);
  expect(r.real).toBe(true);
  expect(r.way).toBeGreaterThan(120);
  expect(r.grounded).toBe(0);
  expect(r.gone).toBe(true);
  expect(game.errors).toEqual([]);
});

test('hail a trader for news and cargo; rob her and it gets about; save one and it pays', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  await game.page.evaluate(sail, [7000, -2010, 1.2, 0]);
  const r = await game.page.evaluate(() => {
    const w = window as any, g = w.__game, s = g.sailing, C = s.company, c = w.__ship, out: any = {}, shown: any = {};
    s.hooks.talk = (_w: string, title: string, text: string, opts: any[]) => { shown.title = title; shown.text = text; shown.opts = opts; }; s.hooks.close = () => { shown.opts = null; };
    const say = (re: RegExp) => { const o = shown.opts.find((q: any) => re.test(q.label)); o.run(); return o.label; };
    const v = w.__bring('hind', 120); g.stepSim(20); out.near = C.hailable()?.name; g.input.press('KeyV'); g.stepSim(2); g.input.release('KeyV'); out.title = shown.title;
    const gold = g.player.prog.gold; out.buy = say(/^Buy/); out.paid = gold - g.player.prog.gold; out.hold = s.holdUsed(c); say(/news/); out.news = shown.text; out.once = shown.opts.some((q: any) => /news/.test(q.label));
    for (let i = 0; i < 3; i++) c.sections[i] = c.stats.hull * 0.4; C.menu(v, ''); say(/carpenter/); out.mended = c.hullFrac; say(/Fair winds/); out.shut = shown.opts;
    // Guns out.
    C.menu(v, ''); const n = s.pirates.length; say(/Heave to/); const pr = s.pirates[n]; out.chase = [pr.flies, ['flee', 'struck'].includes(pr.state), pr.ship.name, C.infamy, v.lost > 0];
    pr.state = 'flee'; for (let i = 0; i < 3; i++) pr.ship.sections[i] = pr.ship.stats.hull * 0.6; g.stepSim(2); out.strikes = pr.state; const beaten = s.stats.pirates; s.parley(pr); out.fate = shown.opts.map((q: any) => q.label); say(/strongbox/); out.counted = s.stats.pirates - beaten;
    s.pirates.length = 0; pr.dispose();
    // They know your sails now.
    C.infamy = 2.2; const u = w.__bring('prince', 130); g.stepSim(15); shown.title = ''; C.hail(u); out.refused = shown.title === '' && w.__said.some((t: string) => /No answer/.test(t));
    // Drive a pirate off her, though.
    C.infamy = 1; const pi = s.spawnPirate(new g.THREE.Vector3(u.x + 60, 0, u.z), 2); C.chase(pi, u); g.stepSim(3); out.after = pi.quarry === u; const purse = g.player.prog.gold; pi.ship.sunk = true; g.stepSim(3); out.reward = g.player.prog.gold - purse; out.forgiven = C.infamy;
    const kept = JSON.parse(JSON.stringify(s.toJSON().company)), al = C.traffic.voyagers.map((q: any) => Math.round(q.along)); C.reset(); C.fromJSON(kept); out.same = C.traffic.voyagers.every((q: any, i: number) => Math.abs(q.along - al[i]) <= 1); out.infamy = C.infamy;
    return out;
  });
  expect(r.near).toBe('Golden Hind');
  expect(r.title).toContain('Golden Hind');
  expect(r.buy).toMatch(/^Buy 5 /);
  expect(r.hold).toBe(5);
  expect(r.paid).toBe(Number(r.buy.match(/\((\d+)g\)/)[1]));
  expect(r.news.length).toBeGreaterThan(20);
  expect(r.once).toBe(false);
  expect(r.mended).toBeGreaterThan(0.6);
  expect(r.shut).toBeNull();
  expect(r.chase[0]).toBe('trader');
  expect(r.chase.slice(1, 3)).toEqual([true, 'Golden Hind']);
  expect(r.chase[3]).toBeGreaterThan(0.9);
  expect(r.chase[4]).toBe(true);
  expect(r.strikes).toBe('struck');
  expect(r.fate.length).toBeGreaterThanOrEqual(3);
  expect(r.counted).toBe(0);
  expect(r.refused).toBe(true);
  expect(r.after).toBe(true);
  expect(r.reward).toBeGreaterThan(100);
  expect(r.forgiven).toBeLessThan(0.1);
  expect(r.same).toBe(true);
  expect(game.errors).toEqual([]);
});

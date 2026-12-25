import { test, expect, SLOW } from './fixtures';

// The Drowned Coast (docs/design/drowned-coast.md): the road between Gull Ridge
// and Port Aurelle, its seven places, and the story that runs through them.

const HELPERS = `
  const g = window.__game, T = g.THREE, S = g.sites, p = g.player;
  const { heightAt } = await import('/src/world/terrainHeight.ts');
  const kill = (t) => t.takeHit({ damage: 1e6, poise: 0, dir: new T.Vector3(0, 0, 1), at: t.center.clone(), crit: false, source: 'melee' });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const go = (x, z, y = heightAt(x, z)) => { p.teleport(new T.Vector3(x, y + 0.6, z)); g.stepSim(30); };
  // Stand by a site's action, as a player would, and take it.
  const act = (id, re) => {
    const a = S.live(id)?.actions.find((q) => re.test(q.label()) && (!q.enabled || q.enabled()));
    if (!a) return 'no action ' + re;
    p.teleport(a.at.clone().add(new T.Vector3(0.5, 1.1, 0.5))); g.stepSim(50);
    const got = S.action(p.pos);
    if (!got || !re.test(got.label())) return 'out of reach ' + re + ': ' + p.pos.toArray().map((v) => v.toFixed(1)) + ' for ' + a.at.toArray().map((v) => v.toFixed(1));
    got.act();
    return 'ok';
  };
  const walk = async (pts) => {
    go(...pts[0]); await sleep(300); g.stepSim(20); g.input.press('KeyW');
    let left = 0;
    for (const [x, z] of pts.slice(1)) {
      for (let i = 0; i < 700; i++) {
        left = Math.hypot(p.pos.x - x, p.pos.z - z);
        if (left < 0.3) break;
        g.cam.yaw = Math.atan2(x - p.pos.x, z - p.pos.z); p.stamina = p.maxStamina; g.stepSim();
      }
      if (left >= 0.3) break;
    }
    g.input.release('KeyW');
    return left < 0.3;
  };
  const wake = async (id, n) => { for (let i = 0; i < 80 && S.foesFor(id).filter((f) => f.alive).length < n; i++) { g.stepSim(4); await sleep(25); } for (let i = 0; i < 60 && S.foesFor(id).some((f) => f.alive && f.body.risen === false); i++) { g.stepSim(10); await sleep(10); } return S.foesFor(id).filter((f) => f.alive); };
  p.invulnerable = true; S.enabled = true;
`;
const run = <R,>(page: import('@playwright/test').Page, body: string): Promise<R> => page.evaluate(`(async () => { ${HELPERS} ${body} })()`) as Promise<R>;

test('the road runs dry past seven places, the stag is cut in the hill, and every beacon can be climbed', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  const res = await run<Record<string, any>>(game.page, `
    const { COAST_ROAD } = await import('/src/world/port/coast.ts');
    const { lavenderRows } = await import('/src/world/coast/figures.ts');
    const F = await import('/src/world/glen/fields.ts');
    const { BEACONS } = await import('/src/world/coast/places.ts');
    const { platform } = await import('/src/world/coast/build/beacons.ts');
    S.enabled = false;
    const out = { wet: 0, bumps: 0, tops: [] };
    // (for its first 20 m the ground is still coming down off the King's Road)
    for (const [x, z, y] of COAST_ROAD) { if (heightAt(x, z) < 0.6) out.wet++; if (Math.hypot(x - 2404, z - 118) > 20 && Math.abs(heightAt(x, z) - y) > 0.8) out.bumps++; }
    out.kinds = ['coastBeacon', 'ledge', 'saltreach', 'hulks', 'oldAurelle', 'wreckers', 'chalkStag'].map((k) => S.of(k).length);
    const mark = (x, z) => [F.grainAt(F.fieldIndex(x, z)), F.roadMask(F.fieldIndex(x, z)) > 0.9];
    out.stag = mark(3345, -1309); out.turf = mark(3345, -1268);
    const ours = new Set(['coastBeacon', 'ledge', 'saltreach', 'hulks', 'oldAurelle', 'wreckers', 'chalkStag']);
    out.crowded = S.sites.filter((s) => ours.has(s.kind)).flatMap((s) => S.sites.filter((o) => !ours.has(o.kind) && Math.hypot(o.x - s.x, o.z - s.z) < 60).map((o) => s.id + ' ' + o.id));
    const rows = lavenderRows();
    out.rows = rows.length; out.low = rows.filter((r) => heightAt(r.x, r.z) < 4).length;
    for (const [n, b] of BEACONS.entries()) {
      const at = (a, c) => [b.x + a * Math.cos(b.yaw) + c * Math.sin(b.yaw), b.z - a * Math.sin(b.yaw) + c * Math.cos(b.yaw)];
      const up = await walk([at(-3.45, 8.2), at(-3.45, 6.2), at(-3.45, 4.6), at(-3.35, -2), at(-1.6, -1.6)]);
      out.tops.push(up && Math.abs(p.pos.y - platform(n).y) < 1.6 ? 'up' : p.pos.toArray().map((v) => +v.toFixed(1)).concat(platform(n).toArray().map((v) => +v.toFixed(1))));
    }
    return out;
  `);
  expect(res.wet).toBe(0);
  expect(res.bumps).toBe(0);
  expect(res.kinds).toEqual([4, 1, 1, 1, 1, 1, 1]);
  expect(res.crowded).toEqual([]);
  expect(res.stag).toEqual([true, true]);
  expect(res.turf).toEqual([false, false]);
  expect(res.rows).toBeGreaterThan(3000);
  expect(res.low).toBe(0);
  expect(res.tops).toEqual(['up', 'up', 'up', 'up']);
  expect(game.errors).toEqual([]);
});

test('after dark the drowned walk an unlit stretch; a lit beacon sends them back, and four make the road safe', async ({ game }) => {
  const res = await run<Record<string, any>>(game.page, `
    const { BEACONS } = await import('/src/world/coast/places.ts');
    const W = g.drownedWalk, out = { lights: [] };
    g.time.skipTo(12); go(2524, -470); g.stepSim(60 * 20); out.noon = W.out.length;
    g.time.skipTo(22); g.stepSim(60 * 25); out.night = W.out.length;
    for (let n = 0; n < 4; n++) { go(BEACONS[n].x + 14, BEACONS[n].z); await sleep(50); out.lights.push(act('coastBeacon' + n, /^Light/)); g.stepSim(5); }
    out.state = g.coast.state.lit.slice();
    out.lamp = p.equip.items.some((i) => i.def.id === 'beaconKeepersLamp');
    // Those that came for the new fires are dealt with; nothing else comes.
    S.enabled = false; W.clear(); S.enabled = true;
    go(2524, -470); g.stepSim(60 * 30); out.safe = W.out.filter((f) => f.alive).length;
    return out;
  `);
  expect(res.noon).toBe(0);
  expect(res.night).toBeGreaterThan(0);
  expect(res.lights).toEqual(['ok', 'ok', 'ok', 'ok']);
  expect(res.state).toEqual([true, true, true, true]);
  expect(res.lamp).toBe(true);
  expect(res.safe).toBe(0);
  expect(game.errors).toEqual([]);
});

test('the Ledge ambush leads to Wreckers’ Head, whose captain wears the stag’s eye, which opens the barrow', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  const res = await run<Record<string, any>>(game.page, `
    const out = {}; g.time.skipTo(12);
    go(2447, -185); g.stepSim(20); go(2447, -222);
    const band = await wake('ledge0', 4); out.band = band.length;
    // Run off, and they are waiting again next time; nothing is left behind to break.
    go(2447, 20); g.stepSim(60); out.gone = S.foesFor('ledge0').filter((f) => f.alive).length;
    go(2447, -222); const again = await wake('ledge0', 4); out.again = again.length;
    for (const f of again) kill(f.body);
    g.stepSim(30); out.search = act('ledge0', /bundle/); document.querySelector('.dialogue-choice, .choice')?.click?.(); g.dialogue.close?.();
    out.marked = !!S.st('wreckers0').seen;
    // By the smugglers' tunnel.
    go(2529, -403); const way = g.realm.overworldInteractables.find((i) => /tunnel/.test(i.label())); out.way = !!way; way?.action(); g.stepSim(40);
    out.top = p.pos.y > 100;
    const gang = await wake('wreckers0', 6); out.gang = gang.length;
    out.lampFirst = (act('wreckers0', /false light/), !S.st('wreckers0').k?.out);
    for (const f of gang) kill(f.body);
    g.stepSim(30);
    out.eye = !!S.st('wreckers0').k?.eye;
    out.light = act('wreckers0', /false light/); out.chest = act('wreckers0', /chest/); g.stepSim(3);
    out.down = g.coast.state.wreckersDown;
    go(3262, -1196); out.stag = act('chalkStag0', /eye/);
    out.amulet = p.equip.items.some((i) => i.def.id === 'chalkStagAmulet');
    return out;
  `);
  expect(res).toEqual({ band: 4, gone: 0, again: 4, search: 'ok', marked: true, way: true, top: true, gang: 6, lampFirst: true, eye: true, light: 'ok', chest: 'ok', down: true, stag: 'ok', amulet: true });
  expect(game.errors).toEqual([]);
});

test('Saltreach comes home at night and is laid to rest; the Hulks give up their chests', async ({ game }) => {
  const res = await run<Record<string, any>>(game.page, `
    const out = {}; g.time.skipTo(12);
    go(2776, -668); out.book = act('saltreach0', /harbour book/); g.dialogue.close?.();
    out.rest = act('saltreach0', /rest a while/);
    g.time.skipTo(22); go(2790, -650); const home = await wake('saltreach0', 7); out.home = home.length;
    out.noSleep = act('saltreach0', /Sleep/);
    for (const f of home) kill(f.body); g.stepSim(30);
    out.peace = !!S.st('saltreach0').done; g.stepSim(3); out.state = g.coast.state.peace;
    out.chest = act('saltreach0', /wedding/); out.ring = p.equip.items.some((i) => i.def.id === 'brideweedRing');
    g.time.skipTo(12); go(3100, -815); out.hulks = [];
    for (let i = 0; i < 3; i++) {
      const b = S.live('hulks0').actions[i];
      const take = () => { p.teleport(b.at.clone().add(new T.Vector3(0.6, 1, 0.6))); g.stepSim(50); const a = S.action(p.pos); if (a !== b) return 'far ' + p.pos.toArray().map((v) => v.toFixed(1)) + ' / ' + b.at.toArray().map((v) => v.toFixed(1)); a.act(); return 'ok'; };
      const one = take(), crew = await wake('hulks0', 2); for (const f of crew) kill(f.body); g.stepSim(30);
      out.hulks.push(one, crew.length, take());
    }
    out.done = !!S.st('hulks0').done; out.cutlass = p.equip.items.some((i) => i.def.id === 'sovereignsCutlass');
    return out;
  `);
  expect(res).toEqual({
    book: 'ok', rest: 'ok', home: 7, noSleep: expect.stringContaining('no action'), peace: true, state: true, chest: 'ok', ring: true,
    hulks: ['ok', 3, 'ok', 'ok', 2, 'ok', 'ok', 2, 'ok'], done: true, cutlass: true,
  });
  expect(game.errors).toEqual([]);
});

test('the bell of Old Aurelle opens the Drowned Exchange, and Orrin Vale can be beaten in it', async ({ game }) => {
  test.setTimeout(300_000 * SLOW);
  const res = await run<Record<string, any>>(game.page, `
    const out = { waves: [] }; g.time.skipTo(12);
    const door = () => g.realm.overworldInteractables.find((i) => /Drowned Exchange/.test(i.label()) && (!i.enabled || i.enabled()));
    out.shut = !door();
    go(2660, 222); out.bell = act('oldAurelle0', /bell rope/);
    for (let w = 0; w < 3; w++) { const up = await wake('oldAurelle0', 4 + w); out.waves.push(up.length); for (const f of up) kill(f.body); g.stepSim(170); }
    out.rung = !!S.st('oldAurelle0').k?.bell; out.open = !!door();
    S.enabled = false;
    door()?.action();
    for (let i = 0; i < 200 && (g.realm.busy || g.realm.mode !== 'dungeon'); i++) await sleep(100);
    const inst = g.realm.instance; out.name = inst.def.name;
    for (const m of inst.mobs) m.obj.dispose(); inst.mobs = [];
    const bz = inst.puzzles; for (const k of bz.answer) bz.ring(k);
    out.room = inst.doors.find((d) => d.d.id === 'dx-long-room').open;
    const arena = inst.fg.rooms.find((r) => r.role === 'boss');
    p.teleport(inst.centreOf(arena).add(new T.Vector3(0, 0.3, 6)));
    for (let i = 0; i < 60 && !inst.boss.started; i++) await sleep(50);
    const o = inst.bossTarget; out.kind = o.kind;
    kill2(o, o.maxHp * 0.5); for (let i = 0; i < 40 && inst.boss.phase < 1; i++) await sleep(50); out.clerks = inst.boss.phase;
    kill2(o, o.maxHp * 0.25); for (let i = 0; i < 40 && inst.boss.phase < 2; i++) await sleep(50); out.tide = inst.boss.phase;
    kill(o); await sleep(500);
    out.reward = inst.doors.find((d) => d.d.kind === 'reward').open;
    await g.realm.leave(); g.stepSim(30);
    out.home = Math.hypot(p.pos.x - 2706, p.pos.z - 246) < 12;
    return out;
  `.replace('const out', "const kill2 = (t, damage) => t.takeHit({ damage, poise: 0, dir: new T.Vector3(0, 0, 1), at: t.center.clone(), crit: false, source: 'melee' }); const out"));
  expect(res).toEqual({ waves: [4, 5, 6], shut: true, bell: 'ok', rung: true, open: true, name: 'The Drowned Exchange', room: true, kind: 'harbourmaster', clerks: 1, tide: 2, reward: true, home: true });
  expect(game.errors).toEqual([]);
});

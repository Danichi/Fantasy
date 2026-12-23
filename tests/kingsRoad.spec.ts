import { test, expect, SLOW } from './fixtures';

// World Expansion phase 4: the King's Road network, encounters, caravans
// and foraging.

test('the King\'s Road and the coast road are painted, signed and reach Port Aurelle; closed roads are barred', async ({ game }) => {
  const { page } = game;
  const errors = game.errors;
  const res = await page.evaluate(async () => {
    const g = (window as any).__game;
    const N = await import('/src/world/roadNetwork.ts' as string);
    const kr = N.road('kings');
    const { CITY_STREETS } = await import('/src/world/portCity.ts' as string);
    const end = kr.pts[kr.pts.length - 1];
    const coast = N.road('coast'), gate = coast.pts[coast.pts.length - 1];
    const painted = (r: any, at: number[]) => at.map((s) => { const p = N.pointAlong(r, s); return N.roadCoverage(p.x, p.z); });
    return {
      startsAtGlen: Math.hypot(kr.pts[0][0], kr.pts[0][1]) < 120,
      // The coast road takes over where the King's Road meets the sea, and runs on into the city's first street.
      joined: Math.hypot(end[0] - coast.pts[0][0], end[1] - coast.pts[0][1]) < 2,
      reachesPort: Math.hypot(gate[0] - CITY_STREETS[0][0][0], gate[1] - CITY_STREETS[0][0][1]) < 12,
      painted: [...painted(kr, [500, 1000, 1500, 2000, 2500]), ...painted(coast, [300, 900, 1500, 2000])],
      offRoad: N.roadCoverage(1000, 300),
      gates: g.roads.gates.map((x: any) => x.road).sort(),
    };
  });
  expect(res.startsAtGlen).toBe(true);
  expect(res.joined).toBe(true);
  expect(res.reachesPort).toBe(true);
  for (const c of res.painted) expect(c).toBeGreaterThan(0.6);
  expect(res.offRoad).toBe(0);
  expect(res.gates).toEqual(['capital', 'forest', 'south']);
  expect(errors).toEqual([]);
});

test('encounters spawn beside the road and are dropped far behind; caravans appear near the player', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  const { page } = game;
  const errors = game.errors;
  const res = await page.evaluate(async () => {
    const g = (window as any).__game;
    const T = g.THREE;
    const { heightAt } = await import('/src/world/terrainHeight.ts' as string);
    const N = await import('/src/world/roadNetwork.ts' as string);
    Object.assign((await import('/src/world/parked.ts' as string)).PARKED, { encounters: true, caravans: true }); // (parked until the roads have people again)
    const settle = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const kr = N.road('kings');
    const p = N.pointAlong(kr, 1200);
    g.player.teleport(new T.Vector3(p.x, heightAt(p.x, p.z) + 0.5, p.z));
    await settle(1500);
    g.encounters.force('traveller', 1230);
    g.encounters.force('wolves', 1300);
    await settle(3000);
    const spawned = g.encounters.groupCount;
    const wolves = g.slimes.slimes.filter((b: any) => b.alive && b.kind === 'green' && Math.abs(b.position.x - N.pointAlong(kr, 1300).x) < 60).length;
    // Walk away: far groups are dropped and their beasts disposed.
    const far = N.pointAlong(kr, 2500);
    g.player.teleport(new T.Vector3(far.x, heightAt(far.x, far.z) + 0.5, far.z));
    await settle(2000);
    const after = g.encounters.groupCount;
    // A caravan: go to where one is on the road right now.
    const c = g.caravans.positions().find((x: any) => !x.resting) ?? g.caravans.positions()[0];
    g.player.teleport(new T.Vector3(c.x + 20, heightAt(c.x + 20, c.z) + 0.5, c.z));
    await settle(2500);
    const wagons = g.caravans['wagons'].size;
    // Leave again: the wagon and its riders are released without breaking the frame loop.
    g.player.teleport(new T.Vector3(0, heightAt(0, 4) + 0.5, 4));
    const steps0 = g.steps;
    await settle(2500);
    return { spawned, wolves, after, wagons, resting: c.resting, left: g.caravans['wagons'].size, stepped: g.steps - steps0 };
  });
  expect(res.spawned).toBe(2);
  expect(res.wolves).toBeGreaterThanOrEqual(2);
  expect(res.after).toBe(0);
  if (!res.resting) expect(res.wagons).toBeGreaterThanOrEqual(1);
  expect(res.left).toBe(0);
  expect(res.stepped).toBeGreaterThan(30);
  expect(errors).toEqual([]);
});

test('foraged herbs regrow on the world clock', async ({ game }) => {
  const { page } = game;
  const errors = game.errors;
  const res = await page.evaluate(async () => {
    const g = (window as any).__game;
    const T = g.THREE;
    const { heightAt } = await import('/src/world/terrainHeight.ts' as string);
    // The roadside Sungrass patch just past the bridge.
    g.player.teleport(new T.Vector3(132, heightAt(132, 18) + 0.5, 18));
    await new Promise((r) => setTimeout(r, 1500));
    const f = g.foraging;
    f.update(0.1, new T.Vector3(132, heightAt(132, 18), 18));
    const label = f.interactable.label();
    const count = () => g.player.equip.items.filter((i: any) => i.def.id === 'sungrass').reduce((n: number, i: any) => n + i.qty, 0);
    const before = count();
    f.interactable.action();
    f.update(0.1, new T.Vector3(132, heightAt(132, 18), 18));
    const pickedLabel = f.interactable.label();
    g.time.skipTo((g.time.hour + 7) % 24);
    f.update(0.1, new T.Vector3(132, heightAt(132, 18), 18));
    return { label, gained: count() - before, pickedLabel, regrown: f.interactable.label() };
  });
  expect(res.label).toBe('Gather Sungrass');
  expect(res.gained).toBeGreaterThanOrEqual(1);
  expect(res.pickedLabel).toBe('');
  expect(res.regrown).toBe('Gather Sungrass');
  expect(errors).toEqual([]);
});

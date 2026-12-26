import { test, expect, boot, SLOW } from './fixtures';

// Elder Glen's Dark is a city of three terraces, a hill of stone wheat and a
// crater with a lake in it. A real player walks all of it, both ways.

test('the river city, the stone wheat and the First Wound can be walked, and the living valley comes back unchanged', async ({ page }) => {
  test.setTimeout(400_000 * SLOW);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, j = g.darkJourney, p = g.player,
      H = await import('/src/world/terrainHeight.ts' as string),
      W = await import('/src/world/waterLevel.ts' as string),
      L = await import('/src/world/dark/landform/glenLand.ts' as string);
    g.pause(true);
    g.sleep(true);
    p.invulnerable = true;
    g.worldFlags.gravewoodCleared = true;
    j.instant = true;
    const spots = [[20, -5], [-30, -10], [-65, 0], [266, -170]], heights = () => spots.map(([x, z]) => H.heightAt(x, z)), lake = () => W.waterSurfaceAt(266, -170), living = heights(), livingLake = lake();
    const wheel = g.wheels.wheel.nodes().find((n: any) => n.id === 'dawn-glen'), by = wheel.pos.clone().add(new g.THREE.Vector3(2.6, 0, 2.4));
    by.y = H.heightAt(by.x, by.z) + 0.2;
    g.terrain.warm(by);
    p.teleport(by);
    const entered = j.enter('dawn-glen');
    await j.prepare().ready;
    const dark = heights(), darkLake = lake();
    /** the dead leave the walker alone */
    const calm = () => {
      for (const k of [...j.world.packs.keys()]) { j.world.cleared.add(k); j.world.packs.delete(k); }
      for (const [k, f] of j.world.foes) { f.dispose(); j.world.foes.delete(k); }
    };
    const go = (x: number, z: number) => {
      const at = j.world.at(x, z, 0.4);
      g.input.releaseAll();
      p.act = null;
      p.clearCombatInput();
      g.terrain.warm(at);
      j.world.warm(at);
      calm();
      p.teleport(at);
      g.stepSim(10);
    };
    const walk = (points: [number, number][]) => {
      const ys: number[] = [];
      for (const [k, [x, z]] of points.entries()) {
        let last = 1e9, still = 0, jumps = 0;
        for (let n = 0; ; n++) {
          const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
          if (d < 0.7) break;
          if (n > 400 || jumps > 6) return { ok: false, at: `${k} of ${points.length}`, pos: p.pos.toArray(), want: [x, z], ys };
          j.tether.run.left = 90;
          g.dialogue.close();
          g.input.uiMode = false;
          if (n % 40 === 0) calm();
          g.cam.yaw = Math.atan2(dx, dz);
          g.input.down.add('KeyW');
          still = d > last - 0.03 ? still + 1 : 0;
          last = d;
          if (still > 5) {
            g.input.pressed.add('KeyC');
            still = 0;
            jumps++;
          }
          g.stepSim(3);
          g.input.pressed.delete('KeyC');
        }
        ys.push(p.pos.y);
      }
      g.input.releaseAll();
      g.stepSim(20);
      return { ok: true, at: '', pos: p.pos.toArray(), want: null, ys };
    };
    // From the Sunwheel up the western stair, down through the city, out over the bridge; and back.
    const through: [number, number][] = [[-112, 0], [-86, 0], [-78, 0], [-66, 4], [-52, 3], [-50, -20], [-46, -24], [-28, -24], [-26.5, -10], [-26.5, 12], [-10, 12], [12, 12], [36, 12], [47, 12], [80, 12], [91, 12], [112, 12]];
    go(-120, 2);
    const out = walk(through), back = walk([...through].reverse());
    // Down into the threshing court by one stair and out by the other.
    const C = L.COURT, at = (a: number, d: number): [number, number] => [C.x + Math.cos(a) * d, C.z + Math.sin(a) * d];
    go(...at(0.35, 13.5));
    const court = walk([at(0.35, 10), at(0.35, 5), at(1.2, 3), at(0.35 + Math.PI, 4), at(0.35 + Math.PI, 11)]);
    // Up the lane into the wheat, a stretch of the rim, a spoke to the hub.
    go(6, 54);
    const wheat = walk([[6, 78.5], [14.9, 83], [2, 114]]);
    // Down into the crater and out along the bar to the stone that remembers.
    const O = L.WOUND, way = (d: number): [number, number] => [O.x + Math.cos(L.WOUND_WAY) * d, O.z + Math.sin(L.WOUND_WAY) * d];
    go(...way(66));
    const wound = walk([54, 42, 32, 22, 13, 4].map(way)), memory = j.world.memoryAt('first-impact').toArray(), stands = j.scenery.glen.wheat.count;
    j.recall();
    return { entered, living, dark, after: heights(), livingLake, darkLake, afterLake: lake(), active: j.active, out, back, court, wheat, wound, memory, stands, LEVELS: L.LEVELS, WOUND: L.WOUND };
  });
  expect(r.entered).toBe(true);
  for (let i = 0; i < 4; i++) expect(Math.abs(r.dark[i]! - r.living[i]!)).toBeGreaterThan(3);
  expect(r.active).toBe(false);
  expect(r.after).toEqual(r.living);
  expect(r.darkLake).toBe(r.WOUND.level);
  expect(r.livingLake).not.toBe(r.WOUND.level);
  expect(r.afterLake).toBe(r.livingLake);
  expect(r.out, JSON.stringify(r.out)).toMatchObject({ ok: true });
  // (it stood on every terrace on the way: the highest, the second, the lowest)
  expect(r.out.ys[2]).toBeCloseTo(r.LEVELS[2], 0);
  expect(r.out.ys[8]).toBeCloseTo(r.LEVELS[1], 0);
  expect(r.out.ys[11]).toBeCloseTo(r.LEVELS[0], 0);
  expect(r.back, JSON.stringify(r.back)).toMatchObject({ ok: true });
  expect(r.court).toMatchObject({ ok: true });
  expect(Math.min(...r.court.ys)).toBeLessThan(r.LEVELS[0] - 2);
  expect(r.wheat).toMatchObject({ ok: true });
  expect(r.stands).toBeGreaterThan(3000);
  expect(r.wound).toMatchObject({ ok: true });
  expect(Math.hypot(r.memory[0] - r.WOUND.x, r.memory[2] - r.WOUND.z)).toBeLessThan(1);
  expect(errors).toEqual([]);
});

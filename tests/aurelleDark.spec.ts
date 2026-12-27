import { test, expect, boot, SLOW } from './fixtures';

// Port Aurelle's Dark is a harbour dug in a dry sea bed: five quays one under
// another, and a wall that keeps the sea out. A real player walks it.

test('the dry harbour can be walked from the Sunwheel to its floor and up the sea wall, and the living port comes back unchanged', async ({ page }) => {
  test.setTimeout(500_000 * SLOW);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, j = g.darkJourney, p = g.player,
      H = await import('/src/world/terrainHeight.ts' as string),
      W = await import('/src/world/waterLevel.ts' as string),
      A = await import('/src/world/dark/landform/aurelleLand.ts' as string);
    g.pause(true);
    g.sleep(true);
    p.invulnerable = true;
    g.worldFlags.gravewoodCleared = true;
    j.instant = true;
    const spots = [A.world(150, 0), A.world(20, 0), A.world(-90, 5), A.round(300, 180)] as [number, number][],
      heights = () => spots.map(([x, z]) => H.heightAt(x, z)), water = () => spots.map(([x, z]) => W.waterSurfaceAt(x, z));
    const wheel = g.wheels.wheel.nodes().find((n: any) => n.id === 'dawn-aurelle'), by = wheel.pos.clone().add(new g.THREE.Vector3(2.6, 0, 2.4));
    by.y = H.heightAt(by.x, by.z) + 0.2;
    g.terrain.warm(by);
    p.teleport(by);
    const living = heights(), livingWater = water();
    const entered = j.enter('dawn-aurelle');
    await j.prepare().ready;
    const dark = heights(), darkWater = water(), made = !!j.scenery.aurelle;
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
    // From the Sunwheel along the road to the head of the great stair, and down it: five walls, five quays, the floor.
    const at = A.world, round = A.round, E = [0, 1, 2, 3, 4].map((i) => A.edge(i, 0));
    go(3706, -1062);
    const road = walk([...A.CUTTING.slice(1), round(240, -68), round(238, -54), round(245, -40), round(245, -24), round(241, -10), at(E[0] + 16, 0)]);
    const steps: [number, number][] = [at(E[0] + 14, 0)];
    for (const e of E) steps.push(at(e + 2, 0), at(e - 18, 0));
    go(...at(E[0] + 16, 0));
    const down = walk(steps);
    // Across the floor between the lamplighters, and over the rift by its bridge.
    go(...at(80, 0));
    const floor = walk([at(40, 0), at(0, 0), at(-33, 0), at(-51, -1.5), at(-70, 0), at(-112, 0)]);
    go(...at(E[4] - 18, 0));
    const up = walk([...steps].reverse());
    // The long stair up the back of the sea wall, and along the top of it.
    const climb = (k: number): [number, number] => round(A.WALL.r - 0.13 * 45 * (1 - k) - 2.1, 143.5 + (k > 0.98 ? 0.985 : k) * 25.5);
    go(...round(204, 141.6));
    const wall = walk([climb(0.02), climb(0.12), climb(0.24), climb(0.37), climb(0.495), climb(0.62), climb(0.75), climb(0.87), climb(0.99), round(217, 169.4), round(218, 160), round(218, 146)]);
    const above = W.waterSurfaceAt(...(round(240, 160) as [number, number]));
    j.recall();
    return { entered, made, living, dark, after: heights(), livingWater, darkWater, afterWater: water(), active: j.active, road, down, floor, up, wall, above, QUAYS: A.QUAYS, FLOOR: A.FLOOR, WALL: A.WALL.level };
  });
  expect(r.entered).toBe(true);
  expect(r.made).toBe(true);
  for (let i = 0; i < 4; i++) expect(Math.abs(r.dark[i]! - r.living[i]!)).toBeGreaterThan(3);
  // The harbour is dry, the sea outside it is not.
  expect(r.darkWater[1]).toBeNull();
  expect(r.darkWater[3]).not.toBeNull();
  expect(r.active).toBe(false);
  expect(r.after).toEqual(r.living);
  expect(r.afterWater).toEqual(r.livingWater);
  expect(r.road, JSON.stringify(r.road)).toMatchObject({ ok: true });
  expect(r.down, JSON.stringify(r.down)).toMatchObject({ ok: true });
  for (let i = 0; i < 4; i++) expect(Math.abs(r.down.ys[2 + i * 2]! - r.QUAYS[i + 1])).toBeLessThan(0.8);
  expect(Math.abs(r.down.ys[10]! - r.FLOOR)).toBeLessThan(1.2);
  expect(r.floor, JSON.stringify(r.floor)).toMatchObject({ ok: true });
  expect(r.up, JSON.stringify(r.up)).toMatchObject({ ok: true });
  expect(r.wall, JSON.stringify(r.wall)).toMatchObject({ ok: true });
  // You stand on the wall over a sea that stands far over the floor.
  expect(Math.abs(r.wall.ys.at(-1)! - r.WALL)).toBeLessThan(1);
  expect(r.above).toBeGreaterThan(r.FLOOR + 25);
  expect(errors).toEqual([]);
});

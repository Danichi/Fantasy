import { test, expect, boot, SLOW } from './fixtures';

// The Gravewood's Dark has land of its own: a shaft with a stair, a canyon
// with a path, terraces with a stair up every tier. A real player walks it all.

test('the shaft, the canyon and the terraces can be walked, and the living land comes back unchanged', async ({ page }) => {
  test.setTimeout(400_000 * SLOW);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, j = g.darkJourney, p = g.player,
      H = await import('/src/world/terrainHeight.ts' as string),
      L = await import('/src/world/dark/landform/gravewoodLand.ts' as string);
    g.pause(true);
    g.sleep(true);
    p.invulnerable = true;
    g.worldFlags.gravewoodCleared = true;
    j.instant = true;
    const { x: GX, y: GZ } = H.GRAVEWOOD, spots = [[41, 13], [-153, -180], [-39, 140]].map(([x, z]) => [GX + x!, GZ + z!] as const), heights = () => spots.map(([x, z]) => H.heightAt(x, z)), living = heights();
    const wheel = g.wheels.wheel.nodes().find((n: any) => n.id === 'gravewood');
    const by = wheel.pos.clone().add(new g.THREE.Vector3(2.6, 0, 2.4));
    by.y = H.heightAt(by.x, by.z) + 0.2;
    g.terrain.warm(by);
    p.teleport(by);
    const entered = j.enter('gravewood');
    await j.prepare().ready;
    const dark = heights();
    const go = (x: number, z: number) => {
      const at = j.world.at(x, z, 0.4);
      g.input.releaseAll();
      p.act = null;
      p.clearCombatInput();
      g.terrain.warm(at);
      j.world.warm(at);
      p.teleport(at);
      g.stepSim(10);
    };
    /** Walk through these points ([x, z, jump there?]), jumping when stuck. */
    const walk = (points: [number, number, number?][]) => {
      let lowest = 1e9;
      for (const [k, [x, z, jump]] of points.entries()) {
        let last = 1e9, still = 0;
        for (let n = 0; ; n++) {
          const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
          lowest = Math.min(lowest, p.pos.y);
          if (d < 0.7) break;
          if (n > 150) return { ok: false, at: `${k} of ${points.length}`, pos: p.pos.toArray(), want: [x, z], lowest };
          j.tether.run.left = 90;
          g.dialogue.close();
          g.input.uiMode = false;
          g.cam.yaw = Math.atan2(dx, dz);
          g.input.down.add('KeyW');
          still = d > last - 0.03 ? still + 1 : 0;
          last = d;
          if ((jump && n === 0) || still > 5) {
            g.input.pressed.add('KeyC');
            still = 0;
          }
          g.stepSim(3);
          g.input.pressed.delete('KeyC');
        }
      }
      g.input.releaseAll();
      g.stepSim(20);
      return { ok: true, at: '', pos: p.pos.toArray(), want: null, lowest };
    };
    // Down the shaft's stair, over the lost treads, and back up.
    const round = (a: number, r: number): [number, number] => [GX + 41 + Math.cos(a) * r, GZ + 13 + Math.sin(a) * r], tread = (i: number) => round(0.95 - (i + 0.5) * ((Math.PI * 2 * 1.32) / 112), 8);
    const down: [number, number, number?][] = [round(0.78, 12), round(0.84, 9.8)], up: [number, number, number?][] = [tread(120)];
    for (let i = 1; i < 116; i += 2) if (i !== 31) down.push([...tread(i), i === 33 ? 1 : 0]);
    for (let i = 115; i > 0; i -= 2) if (i !== 31) up.push([...tread(i), i === 29 ? 1 : 0]);
    go(...round(0.74, 15));
    const brink = p.pos.y, descent = walk([...down, round(3, 5)]), climb = walk([...up, round(0.82, 9.8), round(0.74, 13)]);
    // The canyon path from end to end.
    const { canyon, terraces } = L.lands(), path: [number, number][] = [];
    for (let u = canyon.length * 0.03; u < canyon.length * 0.985; u += 2.5) {
      const v = canyon.point(u, L.pathOut(u));
      path.push([v.x, v.z]);
    }
    go(...path[0]!);
    const canyonWalk = walk(path);
    // Up the terraces, tier by tier: each stair, then along the ledge to the next.
    const climbTo: [number, number][] = [], on = (u: number, d: number) => { const v = terraces.point(u, d); climbTo.push([v.x, v.z]); };
    for (let i = 0; i < L.TIERS; i++) {
      const { u, from, to } = L.flight(i); // (the first seven stairs are the way up)
      for (let d = from - 1; d < to + 2; d += 1.5) on(u, d);
      if (i + 1 < L.TIERS) for (let k = 0; k <= 16; k++) { const v = u + ((L.flight(i + 1).u - u) * k) / 16, face = L.tierFoot(v, i) + 2; on(v, k === 0 ? to + 1.8 : k === 16 ? L.flight(i + 1).from - 1.2 : face + (L.tierFoot(v, i + 1) - face) * 0.55); }
    }
    go(...climbTo[0]!);
    const foot = p.pos.y, terraceWalk = walk(climbTo);
    j.recall();
    return { entered, living, dark, after: heights(), active: j.active, brink, descent, climb, canyonWalk, foot, terraceWalk };
  });
  expect(r.entered).toBe(true);
  // (all three spots are somewhere else in the Dark, and themselves again afterwards)
  for (let i = 0; i < 3; i++) expect(Math.abs(r.dark[i]! - r.living[i]!)).toBeGreaterThan(3);
  expect(r.active).toBe(false);
  expect(r.after).toEqual(r.living);
  expect(r.descent, JSON.stringify(r.descent)).toMatchObject({ ok: true });
  expect(r.descent.lowest).toBeLessThan(r.brink - 25);
  expect(r.climb, JSON.stringify(r.climb)).toMatchObject({ ok: true });
  expect(r.climb.pos[1]).toBeGreaterThan(r.brink - 1.5);
  expect(r.canyonWalk, JSON.stringify(r.canyonWalk)).toMatchObject({ ok: true });
  expect(r.canyonWalk.lowest).toBeLessThan(2); // (the living land there is 14 and more)
  expect(r.terraceWalk, JSON.stringify(r.terraceWalk)).toMatchObject({ ok: true });
  expect(r.terraceWalk.pos[1]).toBeGreaterThan(r.foot + 22);
  expect(errors).toEqual([]);
});

import { test, expect } from './fixtures';
test('terrain dressing is seeded, protects complete footprints, uses three batches and releases collision on travel', async ({ page }) => {
  await page.route('**/life-audit.html', (r) => r.fulfill({ body: '<!doctype html><html></html>', contentType: 'text/html' }));
  await page.goto('/life-audit.html');
  const r = await page.evaluate(async () => {
    const W = await import('/src/world/worldMap.ts' as string);
    await W.loadWorldMap();
    const T = await import('/src/world/terrainHeight.ts' as string),
      D = await import('/src/world/landscape/dressing.ts' as string),
      N = await import('/src/world/wildwood.ts' as string),
      L = await import('/src/world/landscape/landscape.ts' as string),
      E = await import('/src/world/elves/layout.ts' as string),
      P = await import('/src/physics/physics.ts' as string),
      THREE = await import('/node_modules/three/build/three.module.js' as string);
    const S = await import('/src/player/traversalSurfaces.ts' as string);
    await P.physics.init();
    // Use the production nature protection queries without loading render assets.
    const nature = Object.create(N.Wildwood.prototype);
    Object.assign(nature, {
      clearings: [
        ...new L.Landscape({ scene: new THREE.Scene(), flags: {}, toast: () => {}, save: () => {} }).clearings,
        ...Object.values(E.FOREST_NODES).map((p: any) => [...p, 90]),
      ],
      clearGrid: new Map(),
      clearGridOf: null,
      clearGridLen: -1,
    });
    const allow = (x: number, z: number, r: number) => nature.canPlace(x, z, r),
      scene = new THREE.Scene(),
      dressing = new D.TerrainDressing(scene, allow),
      start = P.physics.world.bodies.len();
    const locations = [
        [-550, -700],
        [4100, -4950],
        [4460, -5250],
        [3200, -4900],
        [-3200, -3500],
        [7800, -4700],
      ],
      counts = [];
    let deterministic = true,
      blocked = 0,
      total = 0,
      tall = 0;
    let anchors = 0,
      climbable = 0;
    for (const [x, z] of locations) {
      const i = Math.floor(x / D.DRESSING_CELL),
        j = Math.floor(z / D.DRESSING_CELL),
        a = D.formationsForCell(i, j, allow),
        b = D.formationsForCell(i, j, allow);
      deterministic &&= JSON.stringify(a) === JSON.stringify(b);
      dressing.warm(new THREE.Vector3(x, T.heightAt(x, z), z));
      P.physics.step(1 / 60);
      dressing.update(0.4, new THREE.Vector3(x, T.heightAt(x, z), z));
      anchors = Math.max(anchors, S.grappleAnchors.size);
      climbable = Math.max(climbable, S.traversalSurfaceCount());
      counts.push({ ...dressing.stats });
      for (const l of dressing.active.values())
        for (const f of l.formations) {
          total++;
          if (!allow(f.x, f.z, f.radius)) blocked++;
          for (const s of f.stones) if (s.height > 8) tall++;
        }
    }
    const formation = [...dressing.active.values()].flatMap((l) => l.formations).find((f) => allow(f.x, f.z, 10))!;
    nature.clearings.push([formation.x + 3, formation.z + 2, 0.2]);
    const enclosedClearing = !allow(formation.x, formation.z, 10);
    nature.clearings.pop();
    dressing.setVisible(false);
    const hidden = dressing.stats.instances === 0 && dressing.stats.colliders === 0;
    dressing.setVisible(true);
    dressing.reset();
    // Grass by the lie of the land: thick on a meadow, none on city paving, at sea or in a clearing cut for something.
    const cover = await import('/src/world/groundCover.ts' as string),
      port = (await import('/src/world/portCity.ts' as string)).AURELLE;
    const most = (x: number, z: number, r: number) => {
      const at = cover.coverOver(x - r, z - r, r * 2);
      let top = 0;
      for (let a = -r; a <= r; a += r / 4) for (let b = -r; b <= r; b += r / 4) top = Math.max(top, at(x + a, z + b)[0]);
      return top;
    };
    const turf = { meadow: most(-1050, -700, 40), market: most(port.marketBoard[0], port.marketBoard[1], 12), sea: most(5200, 300, 60), cut: 0 };
    cover.GRASS_MASKS.push({ x: -1050, z: -700, r: 60, amount: 1 });
    turf.cut = most(-1050, -700, 40);
    cover.GRASS_MASKS.pop();
    return {
      anchors,
      climbable,
      anchorsLeft: S.grappleAnchors.size,
      tagsLeft: S.traversalSurfaceCount(),
      counts,
      enclosedClearing,
      hidden,
      deterministic,
      blocked,
      total,
      tall,
      bodies: P.physics.world.bodies.len() - start,
      turf,
      reserved: [nature.canPlace(0, 0, 10), nature.canPlace(-2842, -2931, 20), nature.canPlace(...((await import('/src/world/portCity.ts' as string)).AURELLE.marketBoard as [number, number]), 20)],
    };
  });
  console.log('living terrain', r);
  expect(r.deterministic).toBe(true);
  expect(r.enclosedClearing).toBe(true);
  expect(r.hidden).toBe(true);
  expect(r.blocked).toBe(0);
  expect(r.total).toBeGreaterThan(30);
  expect(r.tall).toBeGreaterThan(10);
  expect(r.bodies).toBe(0);
  expect(r.anchors).toBeGreaterThan(0);
  expect(r.climbable).toBeGreaterThan(0);
  expect(r.anchorsLeft).toBe(0);
  expect(r.tagsLeft).toBe(0);
  expect(r.reserved).toEqual([false, false, false]);
  for (const c of r.counts) {
    expect(c.cells).toBeLessThan(110);
    expect(c.draws).toBeLessThanOrEqual(3);
    expect(c.instances).toBeGreaterThan(20);
  }
  expect(r.turf.meadow).toBeGreaterThan(0.6);
  expect([r.turf.market, r.turf.sea, r.turf.cut]).toEqual([0, 0, 0]);
});

import { test, expect } from './fixtures';
test('Hazelwood has a clear walk, deterministic edges and streamed tree collision', async ({ page }) => {
  await page.route('**/wood.html', (r) => r.fulfill({ body: '<title>Woodland</title>', contentType: 'text/html' }));
  await page.goto('/wood.html');
  const data = await page.evaluate(async () => {
    const W = await import('/src/world/worldMap.ts' as string);
    await W.loadWorldMap();
    const F = await import('/src/world/glen/fields.ts' as string),
      P = await import('/src/world/glen/woodlot.ts' as string);
    const { makeWood } = await import('/src/world/glen/woodland.ts' as string);
    const { RockContacts } = await import('/src/world/glen/rockCollision.ts' as string);
    const { physics } = await import('/src/physics/physics.ts' as string);
    const { traversalSurfaceCount } = await import('/src/player/traversalSurfaces.ts' as string);
    const T = await import('/node_modules/three/build/three.module.js' as string);
    const H = await import('/src/world/terrainHeight.ts' as string);
    await physics.init();
    H.initTerrainData();
    const { shade, finish } = F.prepareFields();
    const root = new T.Group(),
      contacts = new RockContacts();
    const allowed = (x: number, z: number) => F.roadMask(F.fieldIndex(x, z)) < 0.08 && Math.hypot(x - 330, z + 21) > 38;
    const trees = P.planWood(allowed);
    const update = makeWood(root, contacts, allowed, shade);
    finish();
    const p = new T.Vector3();
    let blocked = 0,
      worst = 0;
    for (let i = -50; i < 70; i++) {
      const x = P.woodPath(i);
      p.set(x, 0, i);
      root.userData.woodWalk(p);
      if (Math.abs(p.x - x) > 0.001 || Math.abs(p.z - i) > 0.001) blocked++;
      worst = Math.max(worst, Math.abs(H.surveyHeightAt(x, i) - H.surveyHeightAt(P.woodPath(i + 1), i + 1)));
    }
    const tree = trees[0];
    p.set(tree.x, H.surveyHeightAt(tree.x, tree.z) + 1, tree.z);
    update(p, 1, 0);
    contacts.update(p);
    const bodies = traversalSurfaceCount();
    root.userData.woodWalk(p);
    const distance = Math.hypot(p.x - tree.x, p.z - tree.z);
    contacts.update(p.set(1600, 4, 800));
    function density() {
      let sprays = 0,
        triangles = 0;
      root.traverse((mesh: any) => {
        if (mesh.name !== 'Folded leaf sprays') return;
        sprays += mesh.count;
        triangles += (mesh.count * mesh.geometry.index.count) / 3;
      });
      return { sprays, triangles };
    }
    const near = density();
    update(p.set(500, 40, 200), 0.5, 0);
    const far = density();
    const counts: Record<string, number> = {};
    root.traverse((o: any) => {
      if (o.isMesh) {
        counts[o.name] = (counts[o.name] ?? 0) + 1;
        if (!Number.isFinite(o.geometry.boundingSphere?.radius)) throw Error(o.name);
      }
    });
    return {
      near,
      far,
      counts,
      blocked,
      worst,
      distance,
      bodies,
      remaining: traversalSurfaceCount(),
      repeat: JSON.stringify(trees) === JSON.stringify(P.planWood(allowed)),
      outside: trees.filter((t: any) => !P.woodland(t.x, t.z)).length,
    };
  });
  console.log('Hazelwood survey', data);
  expect(data.near.sprays).toBeGreaterThan(4000);
  expect(data.far.sprays).toBe(data.near.sprays);
  expect(data.far.triangles).toBeLessThan(data.near.triangles * 0.2);
  expect(data.repeat).toBe(true);
  expect(data.outside).toBe(0);
  expect(data.blocked).toBe(0);
  expect(data.worst).toBeLessThan(0.65);
  expect(data.bodies).toBeGreaterThan(2);
  expect(data.remaining).toBe(0);
  expect(data.distance).toBeGreaterThan(0.4);
  for (const species of ['oak', 'beech', 'birch']) expect(data.counts[species]).toBeGreaterThan(4);
});

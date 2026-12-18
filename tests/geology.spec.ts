import { test, expect } from './fixtures';
test('jointed rock shapes share their visual faces with streamed climbing contacts', async ({ page }) => {
  await page.route('**/geology.html', (r) => r.fulfill({ body: '<title>Geology</title>', contentType: 'text/html' }));
  await page.goto('/geology.html');
  const report = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js' as string);
    const { physics } = await import('/src/physics/physics.ts' as string);
    const { RockContacts } = await import('/src/world/glen/rockCollision.ts' as string);
    const { cragModel } = await import('/src/world/glen/limestone.ts' as string);
    const { traversalSurfaceCount } = await import('/src/player/traversalSurfaces.ts' as string);
    const { erodedRise } = await import('/src/world/landscape/geology.ts' as string);
    await physics.init();
    const manager = new RockContacts(),
      shape = cragModel(12, true);
    const mesh = new T.Mesh(shape, new T.MeshBasicMaterial({ side: T.DoubleSide }));
    mesh.position.set(820, 7, 15);
    mesh.rotation.y = 0.73;
    mesh.scale.set(9, 8, 6);
    mesh.updateMatrixWorld();
    manager.add(shape, mesh.matrixWorld);
    manager.update(mesh.position);
    physics.step(1 / 60);
    let max = 0,
      hits = 0;
    for (let i = -5; i <= 5; i++) {
      const origin = new T.Vector3(820 + i * 0.46, 20, 15),
        dir = new T.Vector3(0, -1, 0);
      const visual = new T.Raycaster(origin, dir).intersectObject(mesh)[0];
      const solid = physics.world.castRay(new physics.R.Ray(origin, dir), 50, true);
      if (Boolean(visual) !== Boolean(solid)) throw Error('Mismatched silhouette');
      if (solid) {
        hits++;
        max = Math.max(max, Math.abs(visual.distance - solid.timeOfImpact));
      }
    }
    const count = traversalSurfaceCount();
    manager.update(new T.Vector3(0, 0, 0));
    const profile = Array.from({ length: 120 }, (_, i) => erodedRise(800 + i, 52, 66));
    return {
      hits,
      max,
      count,
      remaining: traversalSurfaceCount(),
      range: Math.max(...profile) - Math.min(...profile),
      flat: erodedRise(840, 27, 0),
    };
  });
  expect(report.hits).toBeGreaterThan(6);
  expect(report.max).toBeLessThan(0.001);
  expect(report.count).toBe(1);
  expect(report.remaining).toBe(0);
  expect(report.range).toBeGreaterThan(1);
  expect(report.flat).toBe(0);
});

import { test, expect } from './fixtures';

test('Horse teams pass in separate lanes, yield to the player and resume travel', async ({ page }) => {
  await page.route('**/freight.html', (r) => r.fulfill({ body: '<!doctype html>', contentType: 'text/html' }));
  await page.goto('/freight.html');
  const report = await page.evaluate(async () => {
    const W = await import('/src/world/worldMap.ts' as string);
    await W.loadWorldMap();
    const P = await import('/src/physics/physics.ts' as string);
    await P.physics.init();
    const H = await import('/src/world/terrainHeight.ts' as string);
    H.initTerrainData();
    const T = await import('/node_modules/three/build/three.module.js' as string);
    const { freight } = await import('/src/world/glen/freight.ts' as string);
    const root = new T.Group(),
      tick = freight(root),
      observer = new T.Vector3(294, 21, 76);
    const wagon = root.getObjectByName('Covered freight wagon'),
      dray = root.getObjectByName('Cooper’s dray');
    for (let i = 0; i < 150 && !wagon.visible; i++) {
      await new Promise((resolve) => setTimeout(resolve, 40));
      tick(0, observer);
    }
    if (!wagon.visible || !dray.visible) throw Error('Missing horse team');
    const start = wagon.position.clone(),
      wheel = wagon.children[1];
    const step = (n: number, p: unknown) => {
      for (let j = 0; j < n; j++) tick(1 / 30, p);
    };
    step(60, observer);
    const travel = start.distanceTo(wagon.position),
      gap = dray.position.distanceTo(wagon.position);
    const stop = wagon.position.clone();
    const player = new T.Vector3(0, 1.5, 7.8).applyQuaternion(wagon.quaternion).add(stop);
    step(90, player);
    const stopped = wagon.position.clone();
    step(60, observer);
    return { gap, travel, creep: stop.distanceTo(stopped), resume: stopped.distanceTo(wagon.position), turn: wheel.rotation.x };
  });
  expect(report.travel).toBeGreaterThan(3);
  expect(report.gap).toBeGreaterThan(3.5);
  expect(report.gap).toBeLessThan(4.5);
  expect(report.creep).toBeLessThan(0.6);
  expect(report.resume).toBeGreaterThan(2.5);
  expect(report.turn).toBeGreaterThan(6);
});

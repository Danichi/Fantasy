import { test, expect } from './fixtures';

test('habitat overrides respect the water and roads, and tree forks survive all detail levels', async ({ page }) => {
  await page.route('**/cover-check.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('/cover-check.html');
  const report = await page.evaluate(async () => {
    const { classify, habitats } = await import('/src/world/glen/habitat.ts' as string);
    const { treeModel } = await import('/src/world/glen/botany.ts' as string);
    const patch = [{ x: 401, z: 46, rx: 12, rz: 10, kind: 'grove' }];
    const kinds = [
      [0.14, 19, 27],
      [0.1, -1, 21],
      [0.18, 12, 5],
      [1, 21, 22],
    ].map(([s, b, r]) => classify(401, 46, 9, s, b, r, patch));
    const counts = [];
    for (const type of [0, 1, 2, 7]) {
      const limbs = (level: number) => {
        const g = treeModel(type, level),
          p = g.attributes.position,
          q = g.attributes.botany;
        const core = [];
        for (let i = 0; i < p.count; i++) {
          if (q.getY(i) === 0) core.push(p.getX(i), p.getY(i), p.getZ(i));
        }
        counts.push(g.index.count / 3);
        if (!p.array.every(Number.isFinite) || !g.index.array.every((i: number) => i < p.count))
          throw Error('Invalid tree geometry');
        return JSON.stringify(core);
      };
      const base = limbs(0);
      if (base !== limbs(1) || base !== limbs(2)) throw Error('Tree crown moved between levels');
    }
    return { kinds, counts, short: habitats.verge.grass < habitats.meadow.grass };
  });
  expect(report.kinds).toEqual(['grove', 'water', 'verge', 'scree']);
  expect(report.short).toBe(true);
  for (let i = 0; i < report.counts.length; i += 3) {
    expect(report.counts[i]).toBeLessThan(report.counts[i + 1]);
    expect(report.counts[i + 1]).toBeLessThan(report.counts[i + 2]);
    expect(report.counts[i + 2]).toBeLessThan(25000);
  }
});

test('shade keeps an understory and does not erode the carriageway into squares', async ({ page }) => {
  await page.route('**/verge.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('/verge.html');
  const report = await page.evaluate(async () => {
    const W = await import('/src/world/worldMap.ts' as string);
    await W.loadWorldMap();
    const H = await import('/src/world/terrainHeight.ts' as string);
    H.initTerrainData();
    const { prepareFields, countrySoil } = await import('/src/world/glen/fields.ts' as string);
    const { roadZ } = await import('/src/world/glen/country.ts' as string);
    const { grassScale } = await import('/src/world/glen/habitat.ts' as string);
    const fields = prepareFields();
    const x = 477.5,
      z = roadZ(x),
      lawn = z + 34;
    const flat = () => 10;
    const open = countrySoil(x, lawn, flat);
    fields.shade(x, lawn, 7, 0.86);
    const shade = countrySoil(x, lawn, flat);
    const road = countrySoil(x, z, flat);
    const profile = Array.from({ length: 101 }, (_, i) => countrySoil(x, z + 0.1 * i, flat)[3]);
    const step = Math.max(...profile.slice(1).map((v, i) => Math.abs(v - profile[i])));
    const sunHeight = grassScale(x, lawn, 0, open[3], open[4]);
    const shadeHeight = grassScale(x, lawn, 0, shade[3], shade[4]);
    return { open, shade, road, step, ratio: shadeHeight / sunHeight, river: countrySoil(820, 137, flat)[3] };
  });
  expect(report.shade[3]).toBe(report.open[3]);
  expect(report.shade[3]).toBeLessThan(0.12);
  expect(report.shade[4]).toBeLessThan(0.3);
  expect(report.ratio).toBeGreaterThan(0.45);
  expect(report.ratio).toBeLessThan(0.75);
  expect(report.step).toBeLessThan(0.11);
  expect(report.road[3]).toBeGreaterThan(0.9);
  expect(report.river).toBeGreaterThan(0.9);
});

test('limestone detail retains every coarse shelf vertex and closes each face', async ({ page }) => {
  await page.route('**/ledges.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('/ledges.html');
  await page.evaluate(async () => {
    const { cragModel } = await import('/src/world/glen/limestone.ts' as string);
    for (const seed of [11, 12, 13]) {
      const low = cragModel(seed, false),
        high = cragModel(seed, true);
      const positions = (g: typeof low) =>
        Array.from({ length: g.attributes.position.count }, (_, i) =>
          g.attributes.position.array.slice(3 * i, 3 * i + 3).join(','),
        );
      const vertices = new Set(positions(high));
      if (!positions(low).every((p) => vertices.has(p))) throw Error('Ledge moved');
      for (const g of [low, high]) {
        if (!g.attributes.normal.array.every(Number.isFinite)) throw Error('Bad normal');
        const edges = new Map<string, number>(),
          idx = g.index.array;
        for (let i = 0; i < idx.length; i++) {
          const a = idx[i],
            b = idx[i % 3 === 2 ? i - 2 : i + 1];
          const key = Math.min(a, b) + '/' + Math.max(a, b);
          edges.set(key, (edges.get(key) ?? 0) + 1);
        }
        if ([...edges.values()].some((n) => n !== 2)) throw Error('Non-manifold edge');
        g.dispose();
      }
    }
  });
});

test('Gull Ridge posts meet the ground and seeded roadside flowers stay out of the wheel tracks', async ({ page }) => {
  await page.route('**/lookout.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('/lookout.html');
  const report = await page.evaluate(async () => {
    const W = await import('/src/world/worldMap.ts' as string);
    await W.loadWorldMap();
    const H = await import('/src/world/terrainHeight.ts' as string);
    H.initTerrainData();
    const { physics } = await import('/src/physics/physics.ts' as string);
    await physics.init();
    const T = await import('/node_modules/three/build/three.module.js' as string);
    const { wayboard } = await import('/src/world/glen/wayboard.ts' as string);
    const { watchtower } = await import('/src/world/glen/overlook.ts' as string);
    const { prepareFields, countrySoil } = await import('/src/world/glen/fields.ts' as string);
    const { foxgloves } = await import('/src/world/glen/foxglove.ts' as string);
    const scene = new T.Scene();
    prepareFields().finish();
    wayboard(scene, 'GULL RIDGE', 'Port Aurelle · the Grand Ocean', 2233, 114, Math.PI / 2 + 0.3, 3.4);
    const footings: number[] = [];
    physics.world.forEachCollider((c: { translation(): { x: number; y: number; z: number }; halfExtents(): { y: number } }) => {
      const { x, y, z } = c.translation();
      footings.push(y - c.halfExtents().y - H.heightAt(x, z));
    });
    watchtower(scene, 2228, 104);
    const tower = scene.getObjectByName('Gull Ridge watchtower');
    const floral = foxgloves();
    let stems = 0,
      highestWear = 0;
    for (let i = 14; i < 155; i += 5) {
      const mesh = floral(i);
      const again = floral(i);
      if (!mesh.instanceMatrix.array.every((n: number, k: number) => n === again.instanceMatrix.array[k]))
        throw Error('Colony moved');
      for (let j = 0; j < mesh.count; j++) {
        const matrix = new T.Matrix4();
        mesh.getMatrixAt(j, matrix);
        const { x, z } = new T.Vector3().setFromMatrixPosition(matrix);
        highestWear = Math.max(highestWear, countrySoil(x, z, H.heightAt)[3]);
        stems++;
      }
      mesh.dispose();
      again.dispose();
    }
    return { footings, stems, highestWear, valid: !!tower && tower.geometry.attributes.position.array.every(Number.isFinite) };
  });
  expect(report.valid).toBe(true);
  expect(report.footings).toHaveLength(2);
  for (const h of report.footings) expect(h).toBeCloseTo(-0.16, 2);
  expect(report.stems).toBeGreaterThan(50);
  expect(report.highestWear).toBeLessThan(0.32);
});

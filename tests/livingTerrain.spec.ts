import { test, expect } from './fixtures';
test('ground survey, shoreline vegetation, road clearance and contact recovery', async ({ page }) => {
  await page.route('**/land.html', (r) => r.fulfill({ body: '<title>Terrain</title>', contentType: 'text/html' }));
  await page.goto('/land.html');
  const result = await page.evaluate(async () => {
    const W = await import('/src/world/worldMap.ts' as string);
    await W.loadWorldMap();
    const H = await import('/src/world/terrainHeight.ts' as string);
    H.initTerrainData();
    const T = await import('/node_modules/three/build/three.module.js' as string);
    const E = await import('/src/world/glen/environment.ts' as string);
    const F = await import('/src/world/glen/fields.ts' as string);
    const { roadZ } = await import('/src/world/glen/country.ts' as string);
    const { margins } = await import('/src/world/glen/margins.ts' as string);
    const { contactField } = await import('/src/world/glen/tracks.ts' as string);
    const field = F.prepareFields();
    field.finish();
    const root = new T.Group(),
      eye = new T.Vector3(),
      matrix = new T.Matrix4();
    const update = margins(root, { value: 0 }, false);
    const report = [];
    for (const [x, z] of [
      [989, 365],
      [905, 345],
      [852, 139],
      [473, roadZ(473) + 5.55],
      [327, roadZ(327) + 1.4],
    ]) {
      const y = H.surveyHeightAt(x, z);
      eye.set(x, y + 1.6, z);
      update(eye);
      const counts: Record<string, number> = {};
      for (const mesh of root.children) {
        if (!mesh.visible) continue;
        counts[mesh.name] = (counts[mesh.name] || 0) + mesh.count;
        for (let j = 0; j < mesh.count; j++) {
          mesh.getMatrixAt(j, matrix);
          const [a, b, c] = matrix.elements.slice(12);
          if (
            !matrix.elements.every(Number.isFinite) ||
            F.grainAt(F.fieldIndex(a, c)) ||
            F.roadMask(F.fieldIndex(a, c)) > 0.34
          )
            throw Error('invalid margin');
          if (Math.abs(F.countrySoil(a, c, H.surveyHeightAt)[0] - b) > 0.001) throw Error('detached gravel');
        }
      }
      report.push({ x, z, y, counts, shore: E.shoreline(x, z).distance, kind: E.landAt(x, z).soil });
    }
    update(eye.set(5000, 0, 0));
    const recovery = (wet: number) => {
      const t = contactField(),
        p = new T.Vector3(50, 0, -60);
      t.begin(0.1, p, wet);
      t.press(50, -60, 0.45, 1);
      const max = () => Math.max(...t.map.image.data);
      const fresh = max();
      t.begin(7, p, wet);
      const aged = max();
      t.begin(0.1, p.set(98, 0, -60), wet);
      return { fresh, aged, travel: max() };
    };
    return {
      report,
      dry: recovery(0),
      wet: recovery(1),
      released: root.children.length,
      water: E.landAt(940, 350).shore,
      grass: [E.shoreGrowth(982, 365), E.shoreGrowth(1001, 365)],
      coast: E.landAt(2460, 135).geology,
      inland: E.landAt(327, roadZ(327)).geology,
      traffic: E.siteAt(327, roadZ(327)).traffic,
      finite: F.surveyMap.value.image.data.length,
    };
  });
  console.log(JSON.stringify(result));
  expect(result.grass).toEqual([0, 1]);
  expect(result.coast).toBe('sandstone');
  expect(result.inland).toBe('limestone');
  expect(result.traffic).toBe(1);
  expect(result.report[0].shore).toBeGreaterThan(0);
  expect(result.report[0].y).toBeGreaterThan(1);
  expect(result.water).toBeLessThan(0);
  expect(result.finite).toBe(432 * 392 * 4);
  expect(result.dry.fresh).toBeGreaterThan(200);
  expect(result.dry.aged).toBe(0);
  expect(result.wet.aged).toBeGreaterThan(60);
  expect(result.wet.travel).toBe(0);
  expect(result.released).toBe(0);
  expect(result.report[0].counts['Bank reeds']).toBeGreaterThan(0);
  expect(result.report[3].counts['Verge sedges']).toBeGreaterThan(0);
});

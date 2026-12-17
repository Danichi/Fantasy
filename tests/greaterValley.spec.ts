import { test, expect } from './fixtures';

test('The King’s Road stays above water and under a walkable grade from the Glen to Aurelle', async ({ page }) => {
  await page.route('**/grade.html', (r) => r.fulfill({ body: '<html></html>', contentType: 'text/html' }));
  await page.goto('/grade.html');
  const result = await page.evaluate(async () => {
    const W = await import('/src/world/worldMap.ts' as string);
    await W.loadWorldMap();
    const H = await import('/src/world/terrainHeight.ts' as string);
    const C = await import('/src/world/glen/country.ts' as string);
    const A = await import('/src/world/waterLevel.ts' as string);
    const S = await import('/src/world/landscape/surfaces.ts' as string);
    const F = await import('/src/world/glen/fields.ts' as string);
    F.prepareFields().finish();
    H.initTerrainData();
    let worst = 0,
      gradeAt = 0,
      previous = null;
    const submerged = [],
      missing = [],
      dry = [];
    for (let x = 36; x <= 2700; x += 0.5) {
      const z = C.roadZ(x),
        floor = S.walkHeightAt(x, z),
        water = A.waterSurfaceAt(x, z);
      if (water !== null && floor <= water) submerged.push(x);
      if (x > 180 && x < 2548 && F.roadMask(F.fieldIndex(x, z)) < 0.8) missing.push(x);
      if (previous !== null && Math.abs(floor - previous) > worst) {
        worst = Math.abs(floor - previous);
        gradeAt = x;
      }
      previous = floor;
    }
    for (let z = -540; z <= 465; z++) if (A.waterSurfaceAt(H.riverX(z), z) === null) dry.push(z);
    const ridge = H.heightAt(2234, 108),
      gate = H.heightAt(2700, 150);
    return { worst, gradeAt, submerged, missing, dry, ridge, gate, fields: F.plots.length };
  });
  expect(result.dry).toEqual([]);
  expect(result.submerged).toEqual([]);
  expect(result.missing).toEqual([]);
  expect(result.worst, 'half-metre rise at x=' + result.gradeAt).toBeLessThan(0.35);
  expect(result.ridge - result.gate).toBeGreaterThan(30);
  expect(result.fields).toBeGreaterThan(40);
});

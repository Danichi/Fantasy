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
    let length = 0,
      worst = 0,
      gradeAt = 0,
      previous = null;
    const submerged = [],
      missing = [],
      dry = [];
    for (let x = 36; x <= 2700; x += 0.5) {
      const z = C.roadZ(x),
        floor = S.walkHeightAt(x, z),
        water = A.waterSurfaceAt(x, z);
      if (x > 36 && x <= 2690) length += Math.hypot(0.5, z - C.roadZ(x - 0.5));
      if (x >= 205 && x < 2550) {
        const slope = C.roadZ(x + 0.5) - C.roadZ(x - 0.5);
        for (const sign of [-1, 1]) {
          const offset = (sign * 1.94) / Math.hypot(1, slope);
          const a = x - slope * offset,
            b = z + offset,
            level = A.waterSurfaceAt(a, b);
          if (level !== null && S.walkHeightAt(a, b) <= level) submerged.push(a);
        }
      }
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
    const clearance = S.walkHeightAt(820, 112.9) - A.waterSurfaceAt(820, 112.9);
    const lastField = Math.max(...F.plots.flatMap((p: { edge: number[][] }) => p.edge.map(([x]) => x)));
    return { length, clearance, lastField, worst, gradeAt, submerged, missing, dry, ridge, gate, fields: F.plots.length };
  });
  expect(result.dry).toEqual([]);
  expect(result.submerged).toEqual([]);
  expect(result.missing).toEqual([]);
  expect(result.worst, 'half-metre rise at x=' + result.gradeAt).toBeLessThan(0.35);
  expect(result.ridge - result.gate).toBeGreaterThan(30);
  expect(result.length).toBeGreaterThan(2850);
  expect(result.clearance).toBeGreaterThan(10);
  expect(result.lastField).toBeLessThan(780);
  // (one plot below the Scar is an orc camp now)
  expect(result.fields).toBeGreaterThanOrEqual(40);
});

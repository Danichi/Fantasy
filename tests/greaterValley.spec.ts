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
    const N = await import('/src/world/roadNetwork.ts' as string);
    const { AURELLE } = await import('/src/world/portCity.ts' as string);
    F.prepareFields().finish();
    H.initTerrainData();
    let length = 0,
      worst = 0,
      gradeAt = 0,
      previous = null;
    const submerged = [],
      missing = [],
      dry = [];
    for (let x = 36; x <= C.ROAD_END; x += 0.5) {
      const z = C.roadZ(x),
        floor = S.walkHeightAt(x, z),
        water = A.waterSurfaceAt(x, z);
      if (x > 36) length += Math.hypot(0.5, z - C.roadZ(x - 0.5));
      if (x >= 205 && x < C.ROAD_END) {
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
      if (x > 180 && x < C.ROAD_END - 12 && F.roadMask(F.fieldIndex(x, z)) < 0.8) missing.push(x);
      if (previous !== null && Math.abs(floor - previous) > worst) {
        worst = Math.abs(floor - previous);
        gradeAt = x;
      }
      previous = floor;
    }
    // The coast road carries on from there, up the shore to the city.
    const coast = N.road('coast'), coastLength = N.roadLength(coast);
    let coastWorst = 0, coastAt = 0;
    previous = null;
    for (let s = 0; s <= coastLength; s += 0.5) {
      const { x, z } = N.pointAlong(coast, s), floor = S.walkHeightAt(x, z), water = A.waterSurfaceAt(x, z);
      if (water !== null && floor <= water) submerged.push(x);
      if (previous !== null && Math.abs(floor - previous) > coastWorst) {
        coastWorst = Math.abs(floor - previous);
        coastAt = s;
      }
      previous = floor;
    }
    for (let z = -540; z <= 465; z++) if (A.waterSurfaceAt(H.riverX(z), z) === null) dry.push(z);
    const ridge = H.heightAt(2234, 108),
      gate = H.heightAt(...(AURELLE.waystone as [number, number]));
    const clearance = S.walkHeightAt(820, 112.9) - A.waterSurfaceAt(820, 112.9);
    const lastField = Math.max(...F.plots.flatMap((p: { edge: number[][] }) => p.edge.map(([x]) => x)));
    return { length, coast: coastLength, coastWorst, coastAt, clearance, lastField, worst, gradeAt, submerged, missing, dry, ridge, gate, fields: F.plots.length };
  });
  expect(result.dry).toEqual([]);
  expect(result.submerged).toEqual([]);
  expect(result.missing).toEqual([]);
  expect(result.worst, 'half-metre rise at x=' + result.gradeAt).toBeLessThan(0.35);
  expect(result.ridge - result.gate).toBeGreaterThan(30);
  expect(result.coastWorst, 'half-metre rise ' + result.coastAt + ' m along the coast road').toBeLessThan(0.35);
  expect(result.length).toBeGreaterThan(2550);
  expect(result.length + result.coast).toBeGreaterThan(4600);
  expect(result.clearance).toBeGreaterThan(10);
  expect(result.lastField).toBeLessThan(780);
  // (one plot below the Scar is an orc camp now)
  expect(result.fields).toBeGreaterThanOrEqual(40);
});

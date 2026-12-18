import { test, expect } from './fixtures';
import bake from '../src/world/glen/lanternBake.json' with { type: 'json' };

test('Lantern light chart matches the live arch, river height and daylight falloff', async ({ page }) => {
  await page.route('**/lantern.html', (r) =>
    r.fulfill({ body: '<title>Light chart</title>', contentType: 'text/html' }),
  );
  await page.goto('/lantern.html');
  const shape = await page.evaluate(async () => {
    const { CROSSINGS, landscapeWaterAt } = await import('/src/world/landscape/layout.ts' as string);
    const { arches, radiusRatio, crownDepth } = await import('/src/world/glen/narrows.ts' as string);
    const c = CROSSINGS.find((c: { id: string }) => c.id === 'lantern-bridge');
    const radius = ((2 * c.half) / arches) * radiusRatio;
    const water = landscapeWaterAt(c.at[0], c.at[1], true, 'lantern').level;
    return { radius, depth: c.width - 0.2, leg: c.level - crownDepth - radius - water };
  });
  expect(shape.radius).toBeCloseTo(bake.radius);
  expect(shape.leg).toBeCloseTo(bake.leg);
  expect(shape.depth).toBeCloseTo(bake.depth);
  const bytes = Buffer.from(bake.rgba, 'base64');
  expect(bytes.length).toBe(4 * bake.width * bake.rows);
  const rim = 4 * (bake.width / 2);
  const centre = rim + 4 * bake.width * (bake.rows / 2);
  for (let i = 0; i < 3; i++) {
    expect(bytes[centre + i]).toBeGreaterThan(bytes[centre + 3]);
    expect(bytes[centre + i]).toBeLessThan(bytes[rim + i]);
  }
});

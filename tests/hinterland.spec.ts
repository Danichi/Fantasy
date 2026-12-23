import { test, expect } from './fixtures';

// The Glen's own country: the Scar and its crypt, the orc camps, the Gravewood and the Grey Beck.
test('Elder Glen district: level camps, walkable ways, a running beck, a deep dead wood', async ({ page }) => {
  await page.route('**/glen-audit.html', (r) => r.fulfill({ body: '<!doctype html><title>Glen audit</title>', contentType: 'text/html' }));
  await page.goto('/glen-audit.html');
  const report = await page.evaluate(async () => {
    const at = (p: string) => import(('/src/world/' + p) as string);
    await (await at('worldMap.ts')).loadWorldMap();
    const { worldHeightFn: h, CRYPT, GRAVEWOOD, GRAVEWOOD_R } = await at('terrainHeight.ts');
    const G = await at('glen/glenlands.ts'), { planWoods } = await at('glen/woods.ts'), { road } = await at('roadNetwork.ts');
    const { landscapeWaterAt } = await at('landscape/layout.ts');
    const grade = (line: number[][]) => {
      let max = 0;
      for (let i = 1; i < line.length; i++) {
        const [x, z] = line[i - 1], dx = line[i][0] - x, dz = line[i][1] - z, d = Math.hypot(dx, dz), n = Math.ceil(d / 2);
        for (let k = 1; k <= n; k++) max = Math.max(max, (Math.abs(h(x + (dx * k) / n, z + (dz * k) / n) - h(x + (dx * (k - 1)) / n, z + (dz * (k - 1)) / n)) * n) / d);
      }
      return max;
    };
    const stems = planWoods(() => true).filter((s: any) => s.dead && Math.hypot(s.x - GRAVEWOOD.x, s.z - GRAVEWOOD.y) < GRAVEWOOD_R);
    let dry = 0;
    for (let i = 1; i < G.greyBeck.length; i++)
      for (let k = 0; k < 10; k++) {
        const [ax, az] = G.greyBeck[i - 1], [bx, bz] = G.greyBeck[i], x = ax + ((bx - ax) * k) / 10, z = az + ((bz - az) * k) / 10, w = landscapeWaterAt(x, z);
        if (!w || h(x, z) > w.level) dry++;
      }
    return {
      camps: G.campShelves.map((c: any) => {
        const y = Array.from({ length: 24 }, (_, i) => h(c.x + 0.8 * c.r * Math.cos(i), c.z + 0.8 * c.r * Math.sin(i)));
        return Math.max(...y) - Math.min(...y);
      }),
      campGap: G.campShelves.filter((c: any) => c.id !== 'court').map((c: any) => Math.hypot(c.x - CRYPT.x, c.z - CRYPT.y)),
      crypt: { out: Math.hypot(CRYPT.x, CRYPT.y), scar: h(CRYPT.x, CRYPT.y - 60) - h(CRYPT.x, CRYPT.y + 14) },
      roads: ['crypt', 'forest', 'gravewood'].map((id) => grade(road(id).pts.slice(0, 9))),
      paths: G.orcPaths.map(grade),
      lane: grade([[-14, 210], [-8, 312]]),
      pools: [...G.fenPools].map((p: any) => p.level - h(p.at[0], p.at[1])),
      radius: GRAVEWOOD_R, dead: stems.length, dry,
    };
  });
  console.log(JSON.stringify(report));
  expect(Math.max(...report.camps)).toBeLessThan(1.2);
  // Six round the crypt within reach of its road; only the court's own band is on the doorstep.
  expect(report.campGap).toHaveLength(6);
  for (const d of report.campGap) { expect(d).toBeGreaterThan(60); expect(d).toBeLessThan(170); }
  expect(report.crypt.out).toBeGreaterThan(400);
  expect(report.crypt.scar).toBeGreaterThan(25);
  expect(Math.max(...report.roads)).toBeLessThan(0.3);
  expect(Math.max(...report.paths)).toBeLessThan(0.55);
  expect(report.lane).toBeLessThan(0.5);
  expect(Math.min(...report.pools)).toBeGreaterThan(0.8);
  expect(report.radius).toBeGreaterThan(150);
  expect(report.dead).toBeGreaterThan(4000);
  expect(report.dry).toBe(0);
});

import { test, expect } from './fixtures';

// The Glen's own country: the Scar and the woods with their orc camps, the crypt behind them,
// the Beck Meadow, and the Gravewood behind the north-east hills.
test('Elder Glen district: level camps, walkable ways, a running beck, a deep dead wood', async ({ page }) => {
  await page.route('**/glen-audit.html', (r) => r.fulfill({ body: '<!doctype html><title>Glen audit</title>', contentType: 'text/html' }));
  await page.goto('/glen-audit.html');
  const report = await page.evaluate(async () => {
    const at = (p: string) => import(('/src/world/' + p) as string);
    await (await at('worldMap.ts')).loadWorldMap();
    const { worldHeightFn: h, CRYPT, GRAVEWOOD, GRAVEWOOD_R } = await at('terrainHeight.ts');
    const G = await at('glen/glenlands.ts'), { planWoods } = await at('glen/woods.ts'), { road } = await at('roadNetwork.ts');
    const { deadwoodAt, woodAt } = await at('glen/woods.ts');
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
    for (const beck of [G.greyBeck, G.blackBeck]) for (let i = 1; i < beck.length; i++)
      for (let k = 0; k < 10; k++) {
        const [ax, az] = beck[i - 1], [bx, bz] = beck[i], x = ax + ((bx - ax) * k) / 10, z = az + ((bz - az) * k) / 10, w = landscapeWaterAt(x, z);
        if (!w || h(x, z) > w.level) dry++;
      }
    return {
      camps: G.campShelves.map((c: any) => {
        const y = Array.from({ length: 24 }, (_, i) => h(c.x + 0.8 * c.r * Math.cos(i), c.z + 0.8 * c.r * Math.sin(i)));
        return Math.max(...y) - Math.min(...y);
      }),
      wooded: Object.fromEntries(['hanger', 'downs', 'pines'].map((id) => { const c = G.campShelves.find((k: any) => k.id === id); return [id, Array.from({ length: 16 }, (_, i) => woodAt(c.x + (c.r + 14) * Math.cos(i * 0.393), c.z + (c.r + 14) * Math.sin(i * 0.393))).filter((w) => w > 0.4).length]; })),
      woods: ['hanger', 'downs', 'pines'].map((id) => G.campShelves.find((c: any) => c.id === id)).map((c: any) => Math.hypot(c.x, c.z)),
      meadow: { dead: deadwoodAt(-340, 330), trees: planWoods(() => true).filter((s: any) => Math.hypot(s.x + 340, s.z - 330) < 140).length, tall: Math.max(...Array.from({ length: 40 }, (_, i) => h(-340 + 120 * Math.cos(i), 330 + 120 * Math.sin(i * 1.7)))) },
      gravewood: { out: Math.hypot(GRAVEWOOD.x, GRAVEWOOD.y), hills: Math.max(...Array.from({ length: 60 }, (_, i) => h((GRAVEWOOD.x * i) / 60, (GRAVEWOOD.y * i) / 60))) - h(GRAVEWOOD.x, GRAVEWOOD.y) },
      crypt: { out: Math.hypot(CRYPT.x, CRYPT.y), scar: h(CRYPT.x, CRYPT.y - 45) - h(CRYPT.x, CRYPT.y + 14) },
      roads: ['crypt', 'forest', 'gravewood'].map((id) => grade(road(id).pts.slice(0, id === 'forest' ? 10 : 99))),
      paths: G.orcPaths.map(grade),
      lane: grade([[-14, 210], [-8, 312]]),
      pools: [...G.fenPools].map((p: any) => p.level - h(p.at[0], p.at[1])),
      radius: GRAVEWOOD_R, dead: stems.length, dry,
    };
  });
  console.log(JSON.stringify(report));
  expect(Math.max(...report.camps)).toBeLessThan(1.2);
  // A band in each of the western woods, and the crypt behind them all.
  expect(report.camps).toHaveLength(10);
  for (const n of Object.values(report.wooded)) expect(n).toBeGreaterThan(6);
  expect(report.crypt.out).toBeGreaterThan(Math.max(...report.woods) + 100);
  expect(report.meadow.dead).toBe(0);
  expect(report.meadow.trees).toBeLessThan(60);
  expect(report.meadow.tall).toBeLessThan(16);
  expect(report.gravewood.out).toBeGreaterThan(850);
  expect(report.gravewood.hills).toBeGreaterThan(60);
  expect(report.crypt.scar).toBeGreaterThan(25);
  expect(Math.max(...report.roads)).toBeLessThan(0.45);
  expect(Math.max(...report.paths)).toBeLessThan(0.55);
  expect(report.lane).toBeLessThan(0.5);
  expect(Math.min(...report.pools)).toBeGreaterThan(0.8);
  expect(report.radius).toBeGreaterThan(150);
  expect(report.dead).toBeGreaterThan(4000);
  expect(report.dry).toBe(0);
});

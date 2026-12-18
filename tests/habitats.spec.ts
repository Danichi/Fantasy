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

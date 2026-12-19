import { test, expect } from './fixtures';

test('all nine tree studies build with stable timber and independent ground cover', async ({ page }) => {
  await page.route('**/study-check.html', (r) => r.fulfill({ contentType: 'text/html', body: '<title>Study</title>' }));
  await page.goto('/study-check.html');
  const result = await page.evaluate(async () => {
    const { kinds } = await import('/src/world/glen/species.ts' as string);
    const { treeModel, skeleton } = await import('/src/world/glen/specimen.ts' as string);
    const { litterModels } = await import('/src/world/glen/litter.ts' as string);
    const valid = (g: any) =>
      g.index.count > 0 &&
      g.index.array.every((i: number) => i < g.attributes.position.count) &&
      Object.values(g.attributes).every((a: any) => a.array.every(Number.isFinite));
    return {
      trees: kinds.filter(
        (k: number) =>
          valid(skeleton(k)) &&
          [0, 1, 2].every((level) => {
            const tree = treeModel(k, level);
            return valid(tree) && tree.attributes.speciesId.array.every((v: number) => v === k);
          }),
      ),
      floor: litterModels().filter(valid).length,
    };
  });
  expect(result.trees).toEqual([0, 1, 2, 7, 14, 15, 16, 17, 18]);
  expect(result.floor).toBe(10);
});

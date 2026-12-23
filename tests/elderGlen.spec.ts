import { test, expect, boot, SLOW } from './fixtures';
import type { Page } from '@playwright/test';

// World Expansion phase 3: Elder Glen's farm life.

test('the player plot tills, plants, waters, grows on the clock and harvests', async ({ game }) => {
  const { page } = game;
  const errors = game.errors;
  const res = await page.evaluate(async () => {
    const g = (window as any).__game;
    const count = (id: string) => g.player.equip.items.filter((i: any) => i.def.id === id).reduce((n: number, i: any) => n + i.qty, 0);
    const bed = () => g.realm.overworldInteractables.find((i: any) => /Till the soil|Plant|Water the|growing|Harvest/.test(i.label()) && i.pos.distanceTo(g.THREE ? i.pos : i.pos) >= 0 && i.pos.x > 12 && i.pos.x < 28 && i.pos.z > 115 && i.pos.z < 127);
    const b = bed();
    const labels: string[] = [b.label()];
    b.action(); // till
    labels.push(b.label()); // needs seeds
    g.player.equip.add('wheatSeed', 2);
    labels.push(b.label());
    b.action(); // plant
    const seedsLeft = count('wheatSeed');
    labels.push(b.label());
    b.action(); // water
    labels.push(b.label());
    const enabledWhileGrowing = b.enabled();
    g.time.skipTo((g.time.hour + 13) % 24); // 13 game hours later
    g.farmLife.update(0.1);
    labels.push(b.label());
    const before = count('wheat');
    b.action(); // harvest
    return { labels, seedsLeft, enabledWhileGrowing, gained: count('wheat') - before, after: b.label(), save: g.farmLife.toJSON().beds[0] };
  });
  expect(res.labels[0]).toBe('Till the soil');
  expect(res.labels[1]).toContain('Need seeds');
  expect(res.labels[2]).toBe('Plant Wheat Seed');
  expect(res.seedsLeft).toBe(1);
  expect(res.labels[3]).toContain('Water');
  expect(res.labels[4]).toContain('growing');
  expect(res.enabledWhileGrowing).toBe(false);
  expect(res.labels[5]).toContain('Harvest');
  expect(res.gained).toBeGreaterThanOrEqual(3);
  expect(res.after).toMatch(/Plant|Need seeds/);
  expect(errors).toEqual([]);
});

test('the plot persists across a reload', async ({ page }) => {
  test.setTimeout(240_000 * SLOW);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.clear();
  });
  await boot(page, '?test&save');
  await page.evaluate(async () => {
    const g = (window as any).__game;
    const bed = g.realm.overworldInteractables.find((i: any) => i.label() === 'Till the soil');
    bed.action();
    g.save();
  });
  await page.reload();
  await page.waitForFunction(() => (window as any).__game?.steps > 60, null, { timeout: 180_000 * SLOW });
  const res = await page.evaluate(() => {
    const g = (window as any).__game;
    return { tilled: g.farmLife.toJSON().beds.filter((b: any) => b.stage === 'tilled').length };
  });
  expect(res.tilled).toBe(1);
});

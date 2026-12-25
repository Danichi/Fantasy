import { test, expect, boot, SLOW } from './fixtures';

// Creative mode in the Dark: cross from wherever you fly, fly with the Dark
// loading under you, land there, and come back.
test('creative mode crosses into the Dark, flies there and lands', async ({ page }) => {
  test.setTimeout(300_000 * SLOW);
  const errors = await boot(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, j = g.darkJourney, c = g.creative, p = g.player, out: any = {};
    const H = await import('/src/world/terrainHeight.ts' as string);
    g.pause(true);
    g.sleep(true);
    j.instant = true;
    const key = (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
    const start = p.pos.toArray(), wheels = Object.keys(g.worldFlags).filter((k) => /^(way|dark:wheel):/.test(k)).length;
    const fly = (x: number, z: number, up: number) => { c.eye.set(x, H.heightAt(x, z) + up, z); c.update(0.001); g.stepSim(4); };
    c.toggle(true);
    out.open = c.active;
    await j.prepare().ready;
    fly(60, -20, 60);
    key('KeyV');
    out.crossed = j.active;
    out.still = c.active;
    out.tag = document.getElementById('creative-tag')!.textContent;
    const left = j.tether.run.left;
    // Off to the other end of the land: its ruins load under the camera, not round your body.
    fly(700, -500, 80);
    out.near = j.world.dressedAt.distanceTo(c.focus);
    g.stepSim(120);
    out.foes = j.world.foes.size;
    out.held = j.tether.run.left === left;
    key('KeyG');
    out.landed = Math.hypot(p.pos.x - 700, p.pos.z + 500);
    out.walking = !c.active && j.active;
    g.stepSim(30);
    out.runs = j.tether.run.left < left;
    out.standing = p.pos.y - H.heightAt(p.pos.x, p.pos.z);
    // And from the Dark, on foot: up again, and home.
    key('F8');
    out.again = c.active;
    key('KeyV');
    out.back = !j.active && c.active;
    key('F8');
    out.home = Math.hypot(p.pos.x - start[0], p.pos.z - start[2]);
    out.earned = Object.keys(g.worldFlags).filter((k) => /^(way|dark:wheel):/.test(k)).length - wheels;
    out.shown = p.char.root.visible;
    return out;
  });
  expect(r).toMatchObject({ open: true, crossed: true, still: true, tag: 'CREATIVE · THE DARK', foes: 0, held: true, walking: true, runs: true, again: true, back: true, earned: 0, shown: true });
  expect(r.near).toBeLessThan(25);
  expect(r.landed).toBeLessThan(1);
  expect(Math.abs(r.standing)).toBeLessThan(1.5);
  expect(r.home).toBeLessThan(2);
  expect(errors).toEqual([]);
});

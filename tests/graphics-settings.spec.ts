import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

// The Graphics settings (core/settings.ts), and what they do to the picture while playing.
// Rendered on purpose here: most tests never draw.

// The game is shared with other tests: put its settings back.
let before: unknown;
test.beforeEach(async ({ game }) => void (before = await game.page.evaluate(() => ({ ...(window as any).__game.graphics.G }))));
test.afterEach(async ({ game }) => {
  await game.page.evaluate((b) => ((window as any).drawAgain?.(), (window as any).__game.graphics.set(b, false)), before);
});

/** Run frames without the graphics card doing anything (drawing is slow in software; these tests ask what would be drawn). */
const undrawn = (page: Page) =>
  page.evaluate(() => {
    const gl = (window as any).__game.r.renderer.getContext(), own = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'];
    for (const k of own) gl[k] = () => {};
    (window as any).drawAgain = () => own.forEach((k) => delete gl[k]);
  });

/** Draw a few frames; what the last one cost. */
const DRAW = `(() => {
  const g = window.__game, info = g.r.renderer.info, gl = g.r.renderer.getContext();
  for (let i = 0; i < 3; i++) g.r.render(1 / 60, null);
  info.autoReset = false; info.reset(); g.r.render(1 / 60, null);
  const out = { calls: info.render.calls, triangles: info.render.triangles, error: gl.getError() };
  info.autoReset = true;
  return out;
})()`;

test('each preset draws, and lighter ones draw less', async ({ game }) => {
  const { page, errors } = game;
  const cost: { triangles: number; error: number }[] = [];
  for (const p of ['verylow', 'low', 'balanced', 'medium', 'high']) {
    await page.evaluate((p) => {
      const g = (window as any).__game;
      g.graphics.preset(p, false);
      g.stepSim(4);
    }, p);
    cost.push(await page.evaluate(DRAW));
  }
  expect(cost.map((c) => c.error)).toEqual([0, 0, 0, 0, 0]);
  expect(cost[0].triangles).toBeLessThan(cost[2].triangles);
  expect(cost[2].triangles).toBeLessThan(cost[4].triangles);
  expect(errors).toEqual([]);
});

test('no preset changes the hero; only the player can', async ({ game }) => {
  const seen = await game.page.evaluate(() => {
    const { graphics } = (window as any).__game, out: string[] = [];
    for (const hero of ['full', 'light']) {
      graphics.set({ hero }, false);
      for (const p of ['verylow', 'high']) (graphics.preset(p, false), out.push(graphics.G.hero));
    }
    return out;
  });
  expect(seen).toEqual(['full', 'full', 'light', 'light']);
});

test('things out of sight are only out of the picture while it is drawn', async ({ game }) => {
  await undrawn(game.page);
  const same = await game.page.evaluate(() => {
    const g = (window as any).__game, list: [any, boolean][] = [];
    for (let i = 0; i < 70; i++) g.r.render(1 / 60, null); // (long enough to learn what stands still)
    g.r.scene.traverse((o: any) => list.push([o, o.visible]));
    const seen = list.filter(([, v]) => v).length;
    g.cam.yaw += 2;
    g.stepSim(1);
    let hidden = 0;
    const was = g.r.renderer.render.bind(g.r.renderer);
    g.r.renderer.render = (s: any, c: any) => {
      if (s === g.r.scene) for (const o of s.children) if (!o.visible) hidden++;
      was(s, c);
    };
    g.r.render(1 / 60, null);
    g.r.renderer.render = was;
    return { seen, hidden, after: list.filter(([o]) => o.visible).length };
  });
  expect(same.hidden).toBeGreaterThan(50);
  expect(Math.abs(same.after - same.seen)).toBeLessThan(200); // (a few follow the camera by themselves)
});

test('something that stood still is drawn where it has moved to', async ({ game }) => {
  // Something still is not looked at every frame, but once moved it is drawn in its new place.
  await undrawn(game.page);
  const x = await game.page.evaluate(() => {
    const g = (window as any).__game, T = g.THREE, m = new T.Mesh(new T.BoxGeometry(4, 4, 4), new T.MeshBasicMaterial());
    m.position.copy(g.r.camera.position).add(new T.Vector3(90, 0, 0));
    g.r.scene.add(m);
    for (let i = 0; i < 100; i++) g.r.render(1 / 60, null);
    m.position.x += 25;
    for (let i = 0; i < 40; i++) g.r.render(1 / 60, null);
    const at = m.matrixWorld.elements[12] - m.position.x;
    m.removeFromParent();
    return at;
  });
  expect(x).toBe(0);
});

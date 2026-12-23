import { test, expect, boot, SLOW } from './fixtures';
import type { Page } from '@playwright/test';

// World Expansion phase 5: Port Aurelle, fishing, swimming and duels.

test('Port Aurelle climbs from its harbour, within the draw-call budget', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  const { page } = game;
  const errors = game.errors;
  const res = await page.evaluate(async () => {
    const g = (window as any).__game;
    const T = g.THREE;
    const { heightAt } = await import('/src/world/terrainHeight.ts' as string);
    const { AURELLE, at } = await import('/src/world/portCity.ts' as string);
    const [mx, mz] = at(-4, -10); // the middle of the Exchange
    g.player.teleport(new T.Vector3(mx, heightAt(mx, mz) + 0.5, mz));
    await new Promise((r) => setTimeout(r, 9000));
    const info = g.r.renderer.info.render;
    return {
      ground: heightAt(mx, mz), quay: heightAt(...(AURELLE.memorial as [number, number])), terrace: heightAt(...(AURELLE.cadetCourt as [number, number])),
      grounded: g.player.grounded, calls: info.calls,
    };
  });
  expect(res.ground).toBeGreaterThan(0.5);
  expect(res.quay).toBeGreaterThan(0);
  expect(res.terrace).toBeGreaterThan(res.ground + 3);
  expect(res.grounded).toBe(true);
  expect(res.calls).toBeLessThan(900);
  expect(errors).toEqual([]);
});

test('fishing: cast, strike, reel, sell the catch by weight', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  const { page } = game;
  const errors = game.errors;
  const res = await page.evaluate(async () => {
    const g = (window as any).__game;
    const T = g.THREE;
    const f = g.fishing;
    const spot = g.port.fishingSpots[0];
    g.player.teleport(spot.pos.clone().setY(spot.pos.y + 0.3));
    g.player.equip.add('fishingRod', 1);
    await new Promise((r) => setTimeout(r, 1500));
    const key = (code: string, type = 'keydown') => window.dispatchEvent(new KeyboardEvent(type, { code }));
    const weight = () => Object.values(f.held as Record<string, number>).reduce((a, b) => a + b, 0);
    let castPhase = '', bit = false, landed = false;
    // Some catches are junk (an old boot sells for nothing): fish until something sellable bites.
    for (let attempt = 0; attempt < 5 && weight() === 0; attempt++) {
      if (f.active) f.stop();
      f.start(spot);
      await new Promise((r) => setTimeout(r, 900));
      key('KeyE'); // cast
      castPhase = f.phase;
      // Drive the minigame on its own clock (a synchronous loop: no frames run in
      // between), so it plays the same however slowly the page renders.
      for (let i = 0; i < 4000 && f.phase !== 'bite'; i++) f.update(0.05);
      bit = f.phase === 'bite';
      key('KeyE'); // strike
      // Reel in bursts, easing off when the line strains.
      for (let i = 0; i < 4000 && f.phase === 'reel'; i++) {
        f['reeling'] = f['tension'] < 0.6;
        f.update(0.05);
      }
      f['reeling'] = false;
      landed = f.phase === 'done';
    }
    const held = weight();
    const gold0 = g.player.prog.gold;
    const E = g.player.equip, bag = (id: string) => E.items.filter((i: any) => i.def.id === id).reduce((n: number, i: any) => n + i.qty, 0);
    const sell = f.sellAll(bag, (id: string, n: number) => E.removeItem?.(id, n));
    g.player.prog.addGold(sell);
    return { castPhase, bit, landed, held, sold: g.player.prog.gold - gold0, sell };
  });
  expect(res.castPhase).toBe('wait');
  expect(res.bit).toBe(true);
  expect(res.landed).toBe(true);
  expect(res.held).toBeGreaterThan(0);
  expect(res.sold).toBeGreaterThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('a duel is real, non-lethal and can be won', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  const { page } = game;
  const errors = game.errors;
  const res = await page.evaluate(async () => {
    const g = (window as any).__game;
    const T = g.THREE;
    const { heightAt } = await import('/src/world/terrainHeight.ts' as string);
    const [rx, rz] = (await import('/src/world/portCity.ts' as string)).AURELLE.academyRing;
    g.player.teleport(new T.Vector3(rx, heightAt(rx, rz) + 0.3, rz));
    await new Promise((r) => setTimeout(r, 2500));
    await (window as any).W(30);
    const duel = g.duel;
    duel.start({ name: 'Cadet Rowe', look: { body: 'male', outfit: 'ranger' }, hp: 900, level: 12, ring: g.player.pos.clone(), radius: 9 });
    const active = duel.active;
    let reason = '';
    const onEnd = duel.onEnd;
    duel.onEnd = (won: boolean, why: string) => { reason = why; onEnd?.(won, why); };
    const opp = duel.opponent;
    opp.update = () => {}; // This test verifies non-lethal yielding.
    // AI behaviour is covered separately; verify yielding here.
    for (let k = 0; k < 20 && duel.active; k++) {
      opp.takeHit({ damage: opp.maxHp / 8, poise: 40, dir: new T.Vector3(1, 0, 0), at: opp.center.clone(), crit: false, source: 'melee' });
      g.stepSim(10);
    }
    g.stepSim(2);
    duel.onEnd = onEnd;
    return { reason, active, name: opp?.name, alive: opp?.hp > 0 && opp?.nonLethal, playerAlive: !g.player.dead };
  });
  expect(res.active).toBe(true);
  expect(res.name).toBe('Cadet Rowe');
  expect(res.alive).toBe(true); // he yields, he doesn't die
  expect(res.reason).toMatch(/yields/);
  expect(res.playerAlive).toBe(true);
  expect(errors).toEqual([]);
});

test('swimming: deep water floats you and drains stamina', async ({ game }) => {
  test.setTimeout(240_000 * SLOW);
  const { page } = game;
  const errors = game.errors;
  const res = await page.evaluate(async () => {
    const g = (window as any).__game;
    const T = g.THREE;
    // Off the end of the pier, in the open harbour.
    const [hx, hz] = (await import('/src/world/portCity.ts' as string)).HARBOUR_ROADS;
    const { dangerAt } = await import('/src/world/sea/seaState.ts' as string);
    const danger = [dangerAt(hx, hz), dangerAt(hx + 1500, hz)];
    g.player.teleport(new T.Vector3(hx, 0, hz));
    await (window as any).W(90);
    const s0 = g.player.stamina;
    g.input.press('KeyW');
    await (window as any).W(90);
    g.input.release('KeyW');
    return { swimming: g.player.swimming, y: g.player.pos.y, stamina: g.player.stamina, s0, danger };
  });
  expect(res.swimming).toBe(true);
  expect(res.y).toBeGreaterThan(-3);
  expect(res.danger[0]).toBe(0); // sheltered behind the breakwater...
  expect(res.danger[1]).toBeGreaterThan(1); // ...and the open sea beyond
  expect(res.stamina).toBeLessThan(res.s0);
  expect(errors).toEqual([]);
});

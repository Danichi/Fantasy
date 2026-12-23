import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

// The sword styles: sane cooldowns, and their meters (Flow, Tempo, Focus) switched
// off while combat is rebuilt (CLASS_METERS in src/combat/rules.ts).

const LEARN = `(disc, name, rank = 1) => {
  const g = window.__game, P = g.player.paths;
  P.lv[disc] = Math.max(P.lv[disc], 25);
  const tree = window.__trees[disc];
  const n = tree.nodes.find((n) => n.name === name || n.name.split('|').includes(name));
  P.nodes[disc][n.id] = { r: rank, pick: n.type === 'choice' ? n.name.split('|').indexOf(name) : undefined };
  g.skillRt.recompute();
  return 'skill:' + disc + ':' + n.id;
}`;

async function setup(page: Page) {
  await page.evaluate(async () => {
    const paths = await import('/src/paths/paths.ts');
    const data = await import('/src/paths/data.ts');
    (window as any).__trees = Object.fromEntries(data.DISCIPLINES.map((d: any) => [d.id, paths.treeOf(d)]));
  });
}

test('every sword-style technique has a cooldown of at least 5 seconds, and no wind is thrown', async ({ game }) => {
  const { page, errors } = game;
  const res = await page.evaluate(async () => {
    const { SKILLS } = await import('/src/paths/skills.ts');
    const short: string[] = [];
    let n = 0;
    for (const [k, d] of Object.entries(SKILLS) as [string, any][]) {
      if (!/^(gale|boundary|cross):/.test(k)) continue;
      n++;
      if (d.cd < 5) short.push(`${k} ${d.cd}`);
    }
    const src = (await (await fetch('/src/paths/classes/gale.ts')).text());
    return { n, short, windBlades: /windBlade|projectile\(/.test(src) };
  });
  expect(res.n).toBeGreaterThan(25);
  expect(res.short).toEqual([]);
  expect(res.windBlades).toBe(false);
  expect(errors).toEqual([]);
});

test('class meters are switched off: nothing builds, nothing costs one, and holding parry raises no ring', async ({ game }) => {
  const { page, errors } = game;
  await setup(page);
  const res = await page.evaluate(async () => {
    const g = (window as any).__game, pl = g.player, rt = g.skillRt, W = (window as any).waitSteps;
    const { SKILLS } = await import('/src/paths/skills.ts');
    pl.paths.teach('gale');
    await W(2);
    pl.startAction('roll');
    pl.act.t = (pl.act.def.iframes[0] + pl.act.def.iframes[1]) / 2;
    const rolled = pl.receiveAttack({ damage: 30, from: pl.pos.clone().addScaledVector(pl.forward, 2), parryable: true, poise: 30 });
    pl.act = null;
    const s = g.slimes.spawn('blue', pl.pos.x + 2, pl.pos.z);
    s.cooldown = 1e9;
    for (const action of ['slash1', 'slash2', 'slash3']) g.events.emit('meleeHit', { target: s, amount: 1, crit: false, action });
    await W(3);
    const gale = { flow: rt.flow, shown: rt.resources().length };
    pl.paths.teach('boundary');
    pl.paths.setActive('boundary');
    await W(5);
    g.input.press('KeyF');
    await W(120);
    const ring = rt.cc.domainOn;
    g.input.release('KeyF');
    const need = Object.keys(SKILLS).filter((k) => /^(gale|boundary|cross):/.test(k)).map((k) => rt.blocked('skill:' + k)).filter((w) => /Flow|Focus|Tempo/.test(String(w)));
    return { rolled, gale, ring, need };
  });
  expect(res).toEqual({ rolled: 'dodged', gale: { flow: 0, shown: 0 }, ring: false, need: [] });
  expect(errors).toEqual([]);
});

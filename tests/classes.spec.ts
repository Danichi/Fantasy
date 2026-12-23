import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

// The reworked magic classes: Pyromancer Heat
// (build, overheat, vent), Lightbinder Radiance and Verdict, Halo Ward
// against arrows, and gateways that stay "???" until their class is found.
// Waits are simulation steps, not wall-clock time.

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

test('Pyromancer: with the meters off, fire builds no Heat, never overheats, and Vent still bursts', async ({ game }) => {
  const { page, errors } = game;
  await setup(page);
  const res = await page.evaluate(async (learnSrc) => {
    const learn = eval(learnSrc);
    const g = (window as any).__game, rt = g.skillRt, pl = g.player, W = (window as any).waitSteps;
    const kindle = learn('pyromancer', 'Kindle');
    const vent = learn('pyromancer', 'Vent');
    pl.mana = pl.maxMana = 999;
    const ready = async () => { for (let i = 0; i < 600 && !pl.canAct; i++) await W(1); };
    await ready();
    const why = rt.use(kindle);
    await W(5);
    const heat = rt.heat;
    rt.addHeat(150);
    const over = { heat: rt.heat, blocked: rt.blocked(kindle) === 'You are overheated' };
    await W(80);
    const s = g.slimes.spawn('blue', pl.pos.x + Math.sin(pl.yaw) * 2, pl.pos.z + Math.cos(pl.yaw) * 2);
    s.cooldown = 1e9;
    await W(20);
    await ready();
    const hp = s.hp, vwhy = rt.use(vent);
    await W(90);
    return { why, heat, over, vwhy, left: rt.heat, damage: hp - Math.max(0, s.hp) };
  }, LEARN);
  expect(res).toMatchObject({ why: null, heat: 0, over: { heat: 0, blocked: false }, vwhy: null, left: 0 });
  expect(res.damage).toBeGreaterThan(20);
  expect(errors).toEqual([]);
});

test('Lightbinder Verdict, Sentence and Halo Ward', async ({ game }) => {
  const { page, errors } = game;
  await setup(page);
  const res = await page.evaluate(async (learnSrc) => {
    const learn = eval(learnSrc);
    const g = (window as any).__game, rt = g.skillRt, pl = g.player, W = (window as any).waitSteps;
    const ready = async () => { for (let i = 0; i < 600 && !pl.canAct; i++) await W(1); };
    const brand = learn('lightbinder', 'Brand');
    const sentence = learn('lightbinder', 'Sentence');
    const halo = learn('lightbinder', 'Halo Ward');
    const mote = learn('lightbinder', 'Mote of Light');
    pl.mana = pl.maxMana = 999;
    const s = g.slimes.spawn('blue', pl.pos.x + Math.sin(pl.yaw) * 4, pl.pos.z + Math.cos(pl.yaw) * 4);
    s.hp = 2000;
    s.cooldown = 1e9; // a punching bag: it never attacks back
    await W(20);
    pl.lock = s;
    await ready();
    const bwhy = rt.use(brand);
    await W(80);
    const branded = rt.branded(s);
    // Hits on a branded enemy lay Verdict.
    for (let i = 0; i < 4; i++) rt.hit(s, 1);
    const verdict = rt.statusOf(s)?.verdict;
    // Sentence cashes the stacks in.
    const hp0 = s.hp;
    await ready();
    const swhy = rt.use(sentence);
    await W(80);
    const sentenced = { dmg: hp0 - s.hp, left: rt.statusOf(s)?.verdict ?? 0 };
    // Halo Ward stops arrows from any side.
    s.takeHit({ damage: 99999, poise: 0, dir: new g.THREE.Vector3(0, 0, 1), at: s.center.clone(), crit: false, source: 'melee' });
    await W(30);
    await ready();
    const hwhy = rt.use(halo);
    await W(120);
    const hpA = pl.hp;
    const arrow = () => pl.receiveAttack({ damage: 20, from: pl.pos.clone().add(new g.THREE.Vector3(0, 1, -6)), parryable: true, poise: 30, projectile: true });
    const r1 = arrow(), r2 = arrow(), r3 = arrow();
    const haloHp = hpA - pl.hp;
    // Mote of Light heals you while you stand near it.
    pl.hp = pl.maxHp - 30;
    await ready();
    rt.use(mote);
    await W(240);
    const healed = pl.hp - (pl.maxHp - 30);
    return { bwhy, hwhy, halo: rt.halo, branded, verdict, swhy, sentenced, r: [r1, r2, r3], haloHp, healed, mote: !!rt.mote };
  }, LEARN);
  expect(res.bwhy).toBeNull();
  expect(res.branded).toBe(true);
  expect(res.verdict).toBe(4);
  expect(res.swhy).toBeNull();
  expect(res.sentenced.dmg).toBeGreaterThan(50); // 15 + 12 x 4, before spell power
  expect(res.sentenced.left).toBe(0);
  expect(res.hwhy).toBeNull();
  expect(res.r.slice(0, 2)).toEqual(['blocked', 'blocked']);
  expect(res.r[2]).not.toBe('blocked');
  expect(res.mote).toBe(true);
  expect(res.healed).toBeGreaterThan(3);
  expect(errors).toEqual([]);
});

test('gateways stay ??? and need ten nodes in their branch, one per tree', async ({ game }) => {
  const { page, errors } = game;
  await setup(page);
  const res = await page.evaluate(async () => {
    const g = (window as any).__game, P = g.player.paths, tree = (window as any).__trees.pyromancer;
    P.teach('pyromancer');
    P.lv.pyromancer = 25;
    g.player.prog.addXp(0);
    const cap0 = tree.map['0-cap'], cap1 = tree.map['1-cap'];
    const name = P.displayName('pyromancer', cap0);
    // Walk straight up to the gateway: only 5 nodes in the branch.
    for (let id = cap0.parent; id && id !== 'c'; id = tree.map[id].parent) P.nodes.pyromancer[id] = tree.map[id].type === 'choice' ? { r: 1, pick: 0 } : { r: 1 };
    const early = P.whyNot('pyromancer', cap0);
    // Fill branch 0 (Flame) without its gateway.
    for (const n of tree.nodes) if (n.branch === 0 && n.type !== 'cap') P.nodes.pyromancer[n.id] = n.type === 'choice' ? { r: 1, pick: 0 } : { r: 1 };
    for (const n of tree.nodes) if (n.branch === 1 && n.type !== 'cap') P.nodes.pyromancer[n.id] = n.type === 'choice' ? { r: 1, pick: 0 } : { r: 1 };
    const count = P.branchCount('pyromancer', 0);
    P.nodes.pyromancer['0-cap'] = { r: 1 };
    const second = P.whyNot('pyromancer', cap1);
    const hiddenShown = P.visible((await import('/src/paths/data.ts')).DISC.sunbreaker);
    return { name, early, count, second, hiddenShown };
  });
  expect(res.name).toBe('???');
  expect(res.early).toMatch(/Needs 10 nodes in Flame/);
  expect(res.count).toBeGreaterThanOrEqual(10);
  expect(res.second).toBe('You have already opened a gateway in this tree');
  expect(res.hiddenShown).toBe(false);
  expect(errors).toEqual([]);
});

import { test, expect } from './fixtures';

// Conversations, shops and shields. Waits are simulation steps.

test('a click while an NPC is still talking finishes the sentence instead of choosing a reply', async ({ game }) => {
  const { page, errors } = game;
  const res = await page.evaluate(async () => {
    const g = (window as any).__game, d = g.dialogue;
    let ran = 0;
    d.show('Tester', 'Talker', 'This is a long sentence that takes a good while to type itself out on the page, word by word by word.', [{ label: 'Farewell.', run: () => ran++ }]);
    const typingAtStart = d.typing;
    (document.querySelector('.dialogue .opts button') as HTMLElement).click(); // mid-sentence
    const afterFirst = { open: d.open, ran, typing: d.typing, text: document.querySelector('.dialogue .say')!.textContent };
    (document.querySelector('.dialogue .opts button') as HTMLElement).click(); // now it's a real choice
    const afterSecond = { ran };
    d.close();
    return { typingAtStart, afterFirst, afterSecond };
  });
  expect(res.typingAtStart).toBe(true);
  expect(res.afterFirst.open).toBe(true);
  expect(res.afterFirst.ran).toBe(0);
  expect(res.afterFirst.typing).toBe(false);
  expect(res.afterFirst.text).toContain('word by word by word.');
  expect(res.afterSecond.ran).toBe(1);
  expect(errors).toEqual([]);
});

test('shops: buy five, buy and equip, sell a stack, and buy it back', async ({ game }) => {
  const { page, errors } = game;
  const res = await page.evaluate(async () => {
    const g = (window as any).__game, p = g.player, ui = g.shopUI;
    const count = (id: string) => p.equip.items.filter((i: any) => i.def.id === id).reduce((n: number, i: any) => n + i.qty, 0);
    p.prog.addGold(2000 - p.prog.gold);
    ui.show({ speaker: 'Test', title: 'Shop', intro: 'Hello.', stock: [['healthPotion', 20], ['bastardSword', 150]] });
    const click = (sel: string) => (document.querySelector('.shop2 ' + sel) as HTMLElement).click();
    const chips = document.querySelectorAll('.shop2 .sc-chips button').length;
    // No "all" list: one section at a time, so pick Supplies for the potions, then Weapons.
    const opensOn = document.querySelector('.shop2 .sc-chips button.on')?.textContent;
    const section = (f: string) => click(`[data-act=filter][data-f=${f}]`);
    const pots0 = count('healthPotion');
    section('supplies');
    click('[data-act=buy][data-id=healthPotion][data-n="5"]');
    section('weapons');
    const pots1 = count('healthPotion');
    click('[data-act=buy][data-id=bastardSword][data-equip="1"]');
    const wielding = p.equip.mainWeapon?.def.id;
    const gold1 = p.prog.gold;
    click('[data-tab=sell]');
    section('supplies');
    const potName = (await import('/src/items/itemDefs.ts')).ITEMS.healthPotion.name;
    const potCard = [...document.querySelectorAll('.shop2 .sc')].find((c) => c.querySelector('.sc-name')?.textContent === potName)!;
    (potCard.querySelector('[data-all="1"]') as HTMLElement).click();
    const potsSold = count('healthPotion');
    const gold2 = p.prog.gold;
    click('[data-tab=back]');
    const backCards = document.querySelectorAll('.shop2 .sc').length;
    click('[data-act=buyback]');
    const potsBack = count('healthPotion');
    ui.close();
    return { chips, opensOn, pots0, pots1, wielding, gold1, potsSold, gold2, backCards, potsBack };
  });
  expect(res.chips).toBe(2);
  expect(res.opensOn).toBe('Weapons');
  expect(res.pots1 - res.pots0).toBe(5);
  expect(res.wielding).toBe('bastardSword');
  expect(res.gold1).toBe(2000 - 100 - 150);
  expect(res.potsSold).toBe(0);
  expect(res.gold2).toBeGreaterThan(res.gold1);
  expect(res.backCards).toBe(1);
  expect(res.potsBack).toBe(1);
  expect(errors).toEqual([]);
});

test('a raised shield covers your front, and you keep facing the threat', async ({ game }) => {
  const { page, errors } = game;
  const res = await page.evaluate(async () => {
    const g = (window as any).__game, pl = g.player, W = (window as any).waitSteps;
    const s = g.slimes.spawn('blue', pl.pos.x + 3, pl.pos.z);
    s.cooldown = 1e9;
    g.input.press('Mouse2');
    await W(30);
    const toThreat = Math.atan2(s.position.x - pl.pos.x, s.position.z - pl.pos.z);
    const facing = Math.cos(pl.yaw - toThreat);
    const st0 = pl.stamina;
    const front = pl.receiveAttack({ damage: 25, from: pl.pos.clone().addScaledVector(pl.forward, 2), parryable: true, poise: 40 });
    const cost = st0 - pl.stamina;
    const side = pl.receiveAttack({ damage: 5, from: pl.pos.clone().add(new g.THREE.Vector3(pl.forward.z, 0, -pl.forward.x).multiplyScalar(2)), parryable: true, poise: 5 });
    g.input.release('Mouse2');
    return { facing, front, cost, side };
  });
  expect(res.facing).toBeGreaterThan(0.8);
  expect(res.front).toBe('blocked');
  expect(res.cost).toBeLessThan(25);
  expect(res.side).toBe('hit');
  expect(errors).toEqual([]);
});

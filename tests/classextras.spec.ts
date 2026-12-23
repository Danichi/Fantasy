import { test, expect } from './fixtures';

// The rest of the classes plan (docs/design/classes.md): Ascensions,
// guild jobs that suit a class, and the Loadout.

test('the Ascension is chosen from the class tree, once, at level 30', async ({ game }) => {
  const { page, errors } = game;
  const res = await page.evaluate(async () => {
    const g = (window as any).__game, P = g.player.paths;
    const buttons = () => [...document.querySelectorAll('[data-ascend]')] as HTMLElement[];
    P.setLevelFromRenown('gale', 29);
    g.skills.show('gale');
    const early = buttons().length;
    g.skills.toggle(false);
    P.setLevelFromRenown('gale', 31);
    g.skills.show('gale');
    const labels = buttons().map((b) => b.textContent);
    buttons().find((b) => /Still Blade/.test(b.textContent!))?.click();
    const panel = document.querySelector('.sk-panel')?.textContent ?? '';
    const after = buttons().length;
    g.skills.toggle(false);
    return { early, labels, asc: P.ascension('gale'), panel: /Ascension: Still Blade/.test(panel), after };
  });
  expect(res.early).toBe(0);
  expect(res.labels).toEqual(['Ascend: Tempest', 'Ascend: Still Blade']);
  expect(res.asc).toBe(1);
  expect(res.panel).toBe(true);
  expect(res.after).toBe(0);
  expect(errors).toEqual([]);
});

test('guild jobs suit some classes, and the Loadout changes at a Registrar', async ({ game }) => {
  const { page, errors } = game;
  const res = await page.evaluate(async () => {
    const g = (window as any).__game, P = g.player.paths, G = g.guild;
    const { makeContract, HALLS, seeded } = await import('/src/guild/contracts.ts');
    P.setLevelFromRenown('ranger', 5);
    P.setLevelFromRenown('lancer', 5);
    P.setActive('ranger');
    // A hunt of beasts suits a Ranger, and pays a quarter more for one.
    let spec: any = null;
    for (let s = 1; s < 400 && !spec; s++) {
      const c = makeContract(HALLS.glen, 0, 1, seeded(s));
      if (c.kind === 'hunt' && c.targetFamily === 'beast' && c.suits?.includes('ranger')) spec = c;
    }
    const fits = G.classFits(spec.suits);
    const gold0 = g.player.prog.gold;
    G.complete({ id: 'guild-x', templateId: 'glen:hunt', title: 't', description: '', objective: 'hunt', progress: 0, rewardGold: 100, rewardXp: 0, rewardRep: 0, minRank: 0, suits: spec.suits });
    const paid = g.player.prog.gold - gold0;
    // The Loadout: read-only on its own, changeable at a Registrar's desk.
    g.skills.setTab('load');
    g.skills.toggle(true);
    const locked = document.querySelectorAll('[data-primary]').length;
    g.skills.toggle(false);
    g.skills.showLoadout();
    (document.querySelector('[data-primary="lancer"]') as HTMLElement)?.click();
    const active = P.active;
    (document.querySelector('[data-second2="ranger"]') as HTMLElement)?.click();
    g.skills.toggle(false);
    return { fits, paid, locked, active, second: P.secondary };
  });
  expect(res.fits).toBe('Ranger');
  expect(res.paid).toBe(125);
  expect(res.locked).toBe(0);
  expect(res.active).toBe('lancer');
  expect(res.second).toBe('ranger');
  expect(errors).toEqual([]);
});

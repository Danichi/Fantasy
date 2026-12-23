import { test, expect, type Page } from '@playwright/test';

// Phase 2: the crypt instance, the labyrinth, hand-drawn maps, XP and saving.

async function boot(page: Page, query = '?test') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/' + query);
  await page.waitForFunction(() => (window as any).__game?.steps > 60, null, { timeout: 180_000 });
  return errors;
}

test('enter the crypt from the overworld and leave again', async ({ page }) => {
  const errors = await boot(page);
  const res = await page.evaluate(async () => {
    const g = (window as any).__game;
    // Walk up to the crypt door and use it. (Its orc guard is dead: orcCamps.spec.ts has the way in.)
    g.worldFlags['orcs:door'] = true;
    const door = g.realm.cryptDoor;
    g.player.teleport(door.clone().add(new g.THREE.Vector3(0, 0.3, 1.5)));
    await new Promise((r) => setTimeout(r, 400));
    const prompt = document.querySelector('.prompt')!.textContent;
    const it = g.realm.interactables.find((i: any) => i.label() === 'Enter the crypt');
    it.action();
    await new Promise((r) => setTimeout(r, 100));
    while (g.realm.busy) await new Promise((r) => setTimeout(r, 100));
    const inside = { mode: g.realm.mode, x: g.player.pos.x, grounded: g.player.grounded, map: !document.querySelector('.dmap-mini')!.classList.contains('hidden') };
    await g.realm.leave();
    await new Promise((r) => setTimeout(r, 300));
    return { prompt, inside, after: { mode: g.realm.mode, x: g.player.pos.x - door.x } }; // (back out at the door)
  });
  expect(res.prompt).toContain('Enter the crypt');
  expect(res.inside.mode).toBe('dungeon');
  expect(res.inside.x).toBeGreaterThan(2900);
  expect(res.inside.grounded).toBe(true);
  expect(res.inside.map).toBe(true);
  expect(res.after.mode).toBe('overworld');
  expect(Math.abs(res.after.x)).toBeLessThan(50);
  expect(errors).toEqual([]);
});


test('Old King\'s Road Mine can be entered, opened and completed', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const g = (window as any).__game;
    await g.realm.enterMine();
    // Still standing in the mine a moment later (the spawn once sat past the
    // entrance wall: you fell through and woke up in Elder Glen).
    await new Promise((r) => setTimeout(r, 1500));
    const standing = g.player.pos.x > 4900 && g.player.pos.y > -1;
    const entered = {
      standing,
      mode: g.realm.mode,
      active: g.realm.active,
      insideMine: g.realm.mode === 'dungeon' && g.realm.active === 'mine' && !!g.realm.mineInstance,
      hasWinch: g.realm.interactables.some((i: any) => i.label() === 'Pull the mine winch'),
    };

    const winch = g.realm.interactables.find((i: any) => i.label() === 'Pull the mine winch');
    winch?.action();
    for (let i = 0; i < 20 && !g.realm.mineProgress.gateOpen; i++) await new Promise((r) => setTimeout(r, 50));

    const opened = {
      gateOpen: g.realm.mineProgress.gateOpen,
      winchGone: !g.realm.interactables.some((i: any) => i.label() === 'Pull the mine winch'),
    };

    const boss = g.realm.mineInstance.boss;
    const p = g.player;
    if (boss) {
      boss.takeHit({
        damage: 99999,
        poise: 0,
        dir: new g.THREE.Vector3(0, 0, -1),
        at: boss.center.clone(),
        crit: true,
        source: 'melee',
      });
      for (let i = 0; i < 120 && !g.realm.mineProgress.guardianDead; i++) await new Promise((r) => setTimeout(r, 50));
    }

    const defeated = {
      guardianDead: g.realm.mineProgress.guardianDead,
      reward: p.equip.items.some((i: any) => i.def.id === 'knightSword'),
    };

    await g.realm.leave();
    for (let i = 0; i < 20 && g.realm.busy; i++) await new Promise((r) => setTimeout(r, 50));

    return {
      entered,
      opened,
      defeated,
      after: { mode: g.realm.mode, active: g.realm.active, nearMine: Math.abs(g.player.pos.x - 330) < 10 && Math.abs(g.player.pos.z + 25) < 10 }, // back out at the outcrop (MINE_ENTRANCE)
    };
  });

  expect(res.entered.mode).toBe('dungeon');
  expect(res.entered.active).toBe('mine');
  expect(res.entered.insideMine).toBe(true);
  expect(res.entered.hasWinch).toBe(true);
  expect(res.entered.standing).toBe(true);
  expect(res.opened.gateOpen).toBe(true);
  expect(res.opened.winchGone).toBe(true);
  expect(res.defeated.guardianDead).toBe(true);
  expect(res.defeated.reward).toBe(true);
  expect(res.after.mode).toBe('overworld');
  expect(res.after.active).toBe(null);
  expect(res.after.nearMine).toBe(true);
});

test('the labyrinth is connected and the gate guards the stairs', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const g = (window as any).__game;
    await g.realm.enter(1, 'entrance');
    const inst = g.realm.instance;
    const L = inst.layout, grid = inst.grid;
    const all = grid.bfs(L.entrance).dist;
    const reachable = Array.from(all as Int32Array).every((d: number) => d >= 0);
    const [gi, gj] = L.gate.cell;
    const dir = L.gate.dir;
    const dx = dir === 'e' ? 1 : dir === 'w' ? -1 : 0, dy = dir === 's' ? 1 : dir === 'n' ? -1 : 0;
    const opp: any = { n: 's', s: 'n', e: 'w', w: 'e' };
    const blocked = (i: number, j: number, d: string) => (i === gi && j === gj && d === dir) || (i === gi + dx && j === gj + dy && d === opp[dir]);
    const closed = grid.bfs(L.entrance, blocked).dist;
    const stairsBlocked = closed[L.exit[1] * L.w + L.exit[0]] < 0;
    const keyReachable = closed[L.key[1] * L.w + L.key[0]] >= 0;
    // Unlocking with the key removes the gate.
    g.player.equip.add('cryptKey');
    inst.interactables.find((i: any) => i.label() === 'Unlock the gate').action();
    return { reachable, stairsBlocked, keyReachable, gateOpen: g.realm.progress.gateOpen };
  });
  expect(res.reachable).toBe(true);
  expect(res.stairsBlocked).toBe(true);
  expect(res.keyReachable).toBe(true);
  expect(res.gateOpen).toBe(true);
});

test('killing an enemy awards XP and gold that fly to the player', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const g = (window as any).__game;
    const W = async (n: number) => { const s0 = g.steps; while (g.steps < s0 + n) await new Promise((r) => setTimeout(r, 15)); };
    const p = g.player;
    const s = g.slimes.spawn('blue', p.pos.x, p.pos.z - 3);
    await W(12);
    const xp0 = p.prog.xp, gold0 = p.prog.gold;
    s.takeHit({ damage: 999, poise: 0, dir: new g.THREE.Vector3(0, 0, -1), at: s.center.clone(), crit: false, source: 'melee' });
    await W(150);
    return { dXp: p.prog.xp - xp0, dGold: p.prog.gold - gold0 };
  });
  expect(res.dXp).toBeGreaterThanOrEqual(26);
  expect(res.dGold).toBeGreaterThanOrEqual(6);
});

// (The crypt is held by orcs now; the Living Armour guards the Old King's Road Mine.)
test('a crypt orc attacks and can be killed', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const g = (window as any).__game;
    await g.realm.enter(1, 'entrance');
    const inst = g.realm.instance;
    for (const o of inst.orcs.slice(1)) o.dispose();
    inst.orcs = inst.orcs.slice(0, 1);
    const a = inst.orcs[0];
    const p = g.player;
    await a.ready;
    // Two metres off, on open floor (the maze puts him by a wall on some sides).
    const { physics } = await import('/src/physics/physics.ts');
    const open = (yaw: number) => physics.castRay(a.center, new g.THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), 3) === null;
    const yaw = [...Array(16).keys()].map((i) => (i / 16) * Math.PI * 2).find((y) => open(y - 0.3) && open(y) && open(y + 0.3)) ?? 0;
    p.teleport(a.position.clone().add(new g.THREE.Vector3(Math.sin(yaw) * 2, 0.3, Math.cos(yaw) * 2)));
    const hp0 = p.hp;
    // (game time, so a slow machine still gives the orc its turn)
    for (let i = 0; i < 150 && p.hp === hp0; i++) {
      g.stepSim(6);
      await new Promise((r) => setTimeout(r, 5));
    }
    const hurt = hp0 - p.hp;
    a.takeHit({ damage: 999, poise: 0, dir: new g.THREE.Vector3(0, 0, -1), at: a.center.clone(), crit: true, source: 'melee' });
    return { hurt, alive: a.alive };
  });
  expect(res.hurt).toBeGreaterThan(0);
  expect(res.alive).toBe(false);
});

test('hand-drawn maps and progress survive a reload', async ({ page }) => {
  test.setTimeout(420_000 * Number(process.env.PW_SLOW ?? '1')); // boots the game twice
  await boot(page, '?test&save');
  await page.evaluate(async () => {
    localStorage.clear();
    const g = (window as any).__game;
    await g.realm.enter(1, 'entrance');
    const d = g.mapUI.current;
    d.hw[3] = 1;
    d.icons['2,2'] = 'chest';
    d.notes.push({ i: 1, j: 1, t: 'mind the spikes' });
    g.player.prog.addGold(123);
    g.save();
  });
  await page.reload();
  await page.waitForFunction(() => (window as any).__game?.steps > 60, null, { timeout: 180_000 });
  const res = await page.evaluate(() => {
    const g = (window as any).__game;
    const m = g.realm.maps[g.realm.mapKey(1)];
    const out = { wall: m?.hw[3], icon: m?.icons['2,2'], note: m?.notes[0]?.t, gold: g.player.prog.gold };
    localStorage.clear();
    return out;
  });
  expect(res.wall).toBe(1);
  expect(res.icon).toBe('chest');
  expect(res.note).toBe('mind the spikes');
  expect(res.gold).toBe(123);
});

test('the Orc Warlord fights with blade and bow, and drops his loot', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const g = (window as any).__game;
    const T = g.THREE;
    await g.realm.enter(2, 'entrance');
    const inst = g.realm.instance;
    for (const m of inst.orcs) m.dispose();
    inst.orcs = [];
    const o = inst.bossTarget;
    const p = g.player;
    const pooled: any[] = [];
    g.events.on('poolDrop', (e: any) => pooled.push(e));
    const f = new T.Vector3(Math.sin(o.yaw), 0, Math.cos(o.yaw));
    // Melee: stand close and wait to be hit.
    p.teleport(o.position.clone().addScaledVector(f, 2.2).setY(0.3));
    let hp0 = p.hp;
    for (let i = 0; i < 100 && p.hp === hp0; i++) await new Promise((r) => setTimeout(r, 100));
    const melee = hp0 - p.hp;
    // Ranged: back off and let him use the bow.
    p.hp = p.maxHp;
    hp0 = p.hp;
    o.cooldown = 0;
    o.setState('recover');
    p.teleport(o.position.clone().addScaledVector(f, 11).setY(0.3));
    o.startMove('bow', p);
    let sawArrow = false;
    for (let i = 0; i < 60 && p.hp === hp0; i++) {
      await new Promise((r) => setTimeout(r, 100));
      if (o.arrows.length) sawArrow = true;
    }
    const ranged = hp0 - p.hp;
    // Kill him.
    o.takeHit({ damage: 99999, poise: 0, dir: f.clone().negate(), at: o.center.clone(), crit: true, source: 'melee' });
    await new Promise((r) => setTimeout(r, 300));
    const ids = p.equip.items.map((i: any) => i.def.id);
    void ids;
    return { melee, ranged, sawArrow, bossDead: g.realm.progress.bossDead, grukkDrops: pooled.filter((d) => d.kind === 'grukk').length, hoard: pooled[0]?.total ?? 0, portal: inst.interactables.some((i: any) => i.label().includes('portal')) };
  });
  expect(res.melee).toBeGreaterThan(0);
  expect(res.sawArrow).toBe(true);
  expect(res.ranged).toBeGreaterThan(0);
  expect(res.bossDead).toBe(true);
  // One piece of his hoard a kill (it lands on the floor, glowing), not the whole hoard at once.
  expect(res.grukkDrops).toBe(1);
  expect(res.hoard).toBeGreaterThan(3);
  expect(res.portal).toBe(true);
});

test('bosses hold their halls again on every visit; each kill drops one piece of their hoard', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const g = (window as any).__game;
    const T = g.THREE;
    const pooled: any[] = [];
    g.events.on('poolDrop', (e: any) => pooled.push(e));
    // Walk over whatever he dropped, so it's in the bag before the next run.
    const pickUp = () => g.reagentDrops.clear();
    const killGrukk = async () => {
      await g.realm.enter(2, 'entrance');
      await g.realm.instance.ready;
      const o = g.realm.instance.bossTarget;
      const there = !!o && o.alive;
      o?.takeHit({ damage: 99999, poise: 0, dir: new T.Vector3(0, 0, 1), at: o.center.clone(), crit: true, source: 'melee' });
      await new Promise((r) => setTimeout(r, 300));
      await g.realm.leave();
      return there;
    };
    const first = await killGrukk();
    pickUp();
    const drops1 = pooled.length;
    const again = await killGrukk();
    pickUp();
    const drops2 = pooled.length;
    const distinct = new Set(pooled.map((d) => d.item)).size;
    const owned = pooled.every((d) => g.player.equip.items.some((i: any) => i.def.id === d.item));
    // The mine: the Warden is back too, and from the entrance you can walk on into the tunnels.
    g.realm.mineProgress.guardianDead = true;
    await g.realm.enterMine();
    const warden = !!g.realm.mineInstance.boss?.alive;
    g.player.yaw = Math.PI; g.cam.yaw = Math.PI;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    const z0 = g.player.pos.z;
    for (let i = 0; i < 60 && g.player.pos.z > -9; i++) await new Promise((r) => setTimeout(r, 100));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    const walkedOut = g.player.pos.z < -9 && g.player.pos.y > -1;
    await g.realm.leave();
    return { first, again, drops1, drops2, distinct, owned, bossDead: g.realm.progress.bossDead, warden, walkedOut, z0 };
  });
  expect(res.first).toBe(true);
  expect(res.again).toBe(true);
  // One piece of the hoard per kill, a different one each time, and never lost.
  expect(res.drops1).toBe(1);
  expect(res.drops2).toBe(2);
  expect(res.distinct).toBe(2);
  expect(res.owned).toBe(true);
  expect(res.bossDead).toBe(true);
  expect(res.warden).toBe(true);
  expect(res.walkedOut).toBe(true);
});

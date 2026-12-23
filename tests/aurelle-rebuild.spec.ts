import { test, expect, boot, SLOW } from './fixtures';

test('Aurelle has distinct districts, purposeful interiors and two safe harbour basins', async ({
  game,
}) => {
  const r = await game.page.evaluate(async () => {
    const g = (window as any).__game;
    const { PORT_DISTRICTS, PORT_BERTHS, quayAt, LIGHTHOUSE } = await import(
      '/src/world/portCity.ts' as string
    );
    const { heightAt } = await import('/src/world/terrainHeight.ts' as string);
    return {
      districts: PORT_DISTRICTS.map((d: any) => d.name),
      doors: g.doors
        .filter((d: any) => d.pos.x > 2690 && d.pos.x < 3000)
        .map((d: any) => [d.name, d.kind]),
      depths: PORT_BERTHS.map(([x, z]: number[]) => heightAt(x, z)),
      light: heightAt(...LIGHTHOUSE),
      curvature: [quayAt(110), quayAt(200), quayAt(286)],
    };
  });
  expect(r.districts).toHaveLength(8);
  expect(new Set(r.doors.map((d: any) => d[0])).size).toBeGreaterThanOrEqual(
    15,
  );
  expect(r.doors.some((d: any) => d[1] === 'lighthouse')).toBe(true);
  for (const depth of r.depths) expect(depth).toBeLessThan(-2);
  expect(r.light).toBeGreaterThan(0.5);
  expect(r.curvature[1] - r.curvature[0]).toBeGreaterThan(20);
  expect(game.errors).toEqual([]);
});

test('discoveries, daily work and room storage cannot duplicate rewards or lose item quality', async ({
  game,
}) => {
  const r = await game.page.evaluate(async () => {
    const g = (window as any).__game,
      life = g.portLife;
    const secret = life.interactables.find((i: any) =>
      i.label().includes('Discover: The Salt Roses'),
    );
    const gold0 = g.player.prog.gold;
    secret.action();
    const gold1 = g.player.prog.gold;
    secret.action();
    const gold2 = g.player.prog.gold;
    g.time.hour = 10;
    const work = life.interactables.find((i: any) =>
      i.label().includes('repair the hoist'),
    );
    const original = g.dialogue.show.bind(g.dialogue);
    let menu: any = [];
    g.dialogue.show = (_a: any, _b: any, _t: any, o: any) => (menu = o);
    work.action();
    const manual = menu.find((o: any) => o.label.includes('by hand'));
    const before = g.player.prog.gold;
    manual.run();
    manual.run();
    const paid = g.player.prog.gold - before;
    g.player.prog.gold = 1000;
    life.interactables.find((i: any) => /Salty Anchor/.test(i.label())).action();
    menu.find((o: any) => o.label.includes('Take the room')).run();
    const roomGold = g.player.prog.gold;
    const item = g.player.equip.add('armingSword', 1, 3);
    const uid = item.uid;
    life.storage();
    let store = menu.find((o: any) => o.label.includes(item.def.name));
    for (let page = 0; !store && page < 10; page++) {
      const next = menu.find((o: any) => o.label === 'Next page.');
      if (!next) break;
      next.run();
      store = menu.find((o: any) => o.label.includes(item.def.name));
    }
    if (!store) throw new Error('Storage entry missing');
    store.run();
    const removed = !g.player.equip.get(uid);
    const encoded = g.worldFlags['pa:stash'];
    life.storage('withdraw');
    menu.find((o: any) => o.label.startsWith('Take ')).run();
    const restored = g.player.equip.items.some(
      (i: any) => i.q === 3 && i.def.id === 'armingSword',
    );
    g.dialogue.show = original;
    return {
      gold0,
      gold1,
      gold2,
      paid,
      roomGold,
      room: g.worldFlags['pa:room'],
      removed,
      encoded,
      restored,
      empty: g.worldFlags['pa:stash'],
    };
  });
  expect(r.gold1 - r.gold0).toBe(15);
  expect(r.gold2).toBe(r.gold1);
  expect(r.paid).toBe(30);
  expect(r.roomGold).toBe(880);
  expect(r.room).toBe(true);
  expect(r.removed).toBe(true);
  expect(r.encoded).toContain('"q":3');
  expect(r.restored).toBe(true);
  expect(r.empty).toBe('[]');
});

test('legacy saves relocate only the rebuilt port and retain ships, cargo and quest progress', async ({
  game,
}) => {
  const r = await game.page.evaluate(async () => {
    const { migrateAurelle } = await import(
      '/src/world/port/migration.ts' as string
    );
    const save: any = {
      world: {
        pos: [2800, 4, 240],
        flags: { ladder: 4, quietFavour: true },
        quests: { 'academy-oath': { status: 'done', stage: 1, progress: [1] } },
        sailing: {
          ships: [
            {
              id: 'mine',
              port: 'portAurelle',
              x: 3010,
              z: 196,
              yaw: 0,
              cargo: { spices: 7 },
            },
            { id: 'away', port: null, x: 5500, z: 4800, yaw: 1 },
          ],
          rental: null,
        },
      },
    };
    migrateAurelle(save);
    const first = JSON.stringify(save);
    migrateAurelle(save);
    const away: any = { world: { pos: [100, 4, 90], flags: {} } };
    migrateAurelle(away);
    return {
      pos: save.world.pos,
      ships: save.world.sailing.ships,
      flags: save.world.flags,
      quest: save.world.quests['academy-oath'],
      idempotent: first === JSON.stringify(save),
      away: away.world.pos,
    };
  });
  expect(r.pos).toEqual([2710, 2, 150]);
  expect(r.ships[0].cargo.spices).toBe(7);
  expect(r.ships[1].x).toBe(5500);
  expect(r.flags.ladder).toBe(4);
  expect(r.flags.quietFavour).toBe(true);
  expect(r.quest.status).toBe('done');
  expect(r.idempotent).toBe(true);
  expect(r.away).toEqual([100, 4, 90]);
});

test('the public arrival, harbour loop and Academy approach can be walked without clipping buildings', async ({
  game,
}) => {
  const result = await game.page.evaluate(async () => {
    const g = (window as any).__game,
      { heightAt } = await import('/src/world/terrainHeight.ts' as string);
    if (g.realm.interior) await g.realm.leaveInterior(); // (the test before this one ends indoors)
    const routes = [
      [
        [2708, 150],
        [2734, 150],
        [2762, 160],
        [2786, 164],
        [2802, 170],
        [2840, 176],
        [2886, 176],
        [2924, 176],
        [2928, 194],
        [2928, 201],
        [2886, 201],
        [2886, 224],
        [2894, 238],
        [2924, 238],
        [2924, 280],
        [2918, 288],
        [2912, 308],
      ],
      [
        [2786, 164],
        [2795, 132],
        [2800, 104],
        [2822, 96],
        [2822, 84],
        [2826, 74],
        [2826, 55],
      ],
    ];
    const blocked: any[] = [];
    for (const route of routes) {
      g.player.teleport(
        new g.THREE.Vector3(
          route[0][0],
          heightAt(...route[0]) + 0.25,
          route[0][1],
        ),
      );
      await new Promise((r) => setTimeout(r, 2500));
      g.stepSim(20);
      g.input.press('KeyW');
      for (const [x, z] of route.slice(1)) {
        let distance = Infinity;
        for (let i = 0; i < 1100; i++) {
          distance = Math.hypot(g.player.pos.x - x, g.player.pos.z - z);
          if (distance < 1.3) break;
          g.cam.yaw = Math.atan2(x - g.player.pos.x, z - g.player.pos.z);
          g.player.stamina = g.player.maxStamina;
          g.stepSim();
          if (i % 60 === 59) await new Promise((r) => setTimeout(r, 15));
        }
        if (distance >= 1.3) {
          blocked.push({
            target: [x, z],
            position: g.player.pos.toArray(),
            distance,
          });
          break;
        }
      }
      g.input.release('KeyW');
    }
    return blocked;
  });
  expect(result).toEqual([]);
});

test('a rented room, and stored equipment quality survive a real reload', async ({
  page,
}) => {
  test.setTimeout(420_000 * SLOW);
  await boot(page, '?test&save');
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.player.prog.gold = 1000;
    g.portLife.interactables.find((i: any) => /Salty Anchor/.test(i.label())).action();
    g.dialogue.options.find((o: any) => o.label.includes('Take the room')).run();
    const item = g.player.equip.add('armingSword', 1, 3),
      eq = g.player.equip;
    const eligible = eq.items.filter(
      (i: any) =>
        !Object.values(eq.equipped).includes(i.uid) &&
        !eq.quick.includes(i.uid) &&
        !eq.moves.includes(i.uid) &&
        eq.activeSpell !== i.uid,
    );
    g.portLife.storage('deposit', Math.floor(eligible.indexOf(item) / 8));
    g.dialogue.options.find((o: any) => o.label.includes(item.def.name)).run();
    g.dialogue.close();
    g.save();
  });
  await page.reload();
  await page.waitForFunction(() => (window as any).__game?.steps > 60, null, {
    timeout: 180_000 * SLOW,
  });
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    return {
      room: g.worldFlags['pa:room'],
      stash: JSON.parse(g.worldFlags['pa:stash']),
      revision: g.worldFlags['pa:revision'],
    };
  });
  expect(r.room).toBe(true);
  expect(r.stash).toEqual([{ id: 'armingSword', qty: 1, q: 3 }]);
  expect(r.revision).toBe(2);
});

test('large fleets use separate moorings and leave the rental berth clear', async ({
  game,
}) => {
  const r = await game.page.evaluate(async () => {
    const g = (window as any).__game;
    const { PORT_BERTHS, portOwnedBerth } = await import(
      '/src/world/portCity.ts' as string
    );
    const { heightAt } = await import('/src/world/terrainHeight.ts' as string);
    const { migrateAurelle } = await import(
      '/src/world/port/migration.ts' as string
    );
    const owned = Array.from({ length: 6 }, () => g.sailing.buy('sloop'));
    const rented = g.sailing.rent('skiff');
    const coords = owned.map((r: any) => [r.x, r.z]);
    const save: any = {
      world: {
        flags: {},
        sailing: {
          ships: owned.map((r: any) => ({ ...r })),
          rental: { port: 'portAurelle', x: 3010, z: 318 },
        },
      },
    };
    migrateAurelle(save);
    return {
      unique: new Set(coords.map((c: any) => c.join(','))).size,
      clear: coords.every(
        ([x, z]: number[]) =>
          Math.hypot(x - rented.pos.x, z - rented.pos.z) > 18,
      ),
      depths: coords.map(([x, z]: number[]) => heightAt(x, z)),
      migrated: save.world.sailing.ships.map((r: any) => [r.x, r.z, r.yaw]),
      expected: owned.map((_: any, i: number) => portOwnedBerth(i)),
      hire: [save.world.sailing.rental.x, save.world.sailing.rental.z],
      hireExpected: PORT_BERTHS[PORT_BERTHS.length - 1].slice(0, 2),
    };
  });
  expect(r.unique).toBe(6);
  expect(r.clear).toBe(true);
  for (const depth of r.depths) expect(depth).toBeLessThan(-2);
  expect(r.migrated).toEqual(r.expected);
  expect(r.hire).toEqual(r.hireExpected);
});

test('migration brings a hero off a moved berth and leaves hired boats on voyages alone', async ({
  game,
}) => {
  const r = await game.page.evaluate(async () => {
    const { migrateAurelle } = await import(
      '/src/world/port/migration.ts' as string
    );
    const docked: any = {
      world: {
        pos: [3010, 5, 196],
        flags: {},
        sailing: {
          ships: [
            { port: 'portAurelle', x: 3010, z: 196, cargo: { spices: 7 } },
          ],
          rental: null,
        },
      },
    };
    const voyage: any = {
      world: {
        pos: [5500, 3, 4800],
        flags: {},
        sailing: {
          ships: [],
          rental: {
            port: 'portAurelle',
            x: 5500,
            z: 4800,
            yaw: 1,
            cargo: { grain: 4 },
          },
        },
      },
    };
    migrateAurelle(docked);
    migrateAurelle(voyage);
    return {
      docked: docked.world.pos,
      cargo: docked.world.sailing.ships[0].cargo,
      voyage: voyage.world.pos,
      rental: voyage.world.sailing.rental,
    };
  });
  expect(r.docked).toEqual([2710, 2, 150]);
  expect(r.cargo).toEqual({ spices: 7 });
  expect(r.voyage).toEqual([5500, 3, 4800]);
  expect(r.rental).toMatchObject({
    x: 5500,
    z: 4800,
    yaw: 1,
    cargo: { grain: 4 },
  });
});

import { test, expect, boot, SLOW } from './fixtures';
import type { Page } from '@playwright/test';

// The player's side of combat (docs/design/combat.md): the light chain, held
// heavies, the run, roll and jump attacks, the roll itself, blocking, parrying,
// criticals, staggers, drinking and the one technique on T. Real key presses
// in the Sandbox, the simulation stepped by hand so nothing depends on timing.

/** Helpers put in the page: `K.setup(scenario, distance)`, `K.tap(key)`, `K.watch(frames)` (each new move by name)... */
async function install(page: Page) {
  await page.evaluate(async () => {
    const g = (window as any).__game, p = g.player, s = g.sandbox, I = g.input, T = g.THREE;
    const core = await import('/src/combat/core.ts' as string);
    g.pause(true);
    g.sleep(true); // no drawing: only the simulation matters here
    const seen: any[] = [];
    for (const k of ['strike', 'critical', 'charged', 'stanceBreak', 'attackDodged', 'guardCounter', 'parrySuccess', 'blockImpact', 'grabbed', 'playerDamaged'])
      g.events.on(k, (e: any) => seen.push({ k, ...e }));
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.stepSim(1); };
    const id = () => p.act?.def.id ?? null;
    const K = {
      core, seen, step, id,
      count: (k: string) => seen.filter((e) => e.k === k).length,
      tap(key: string, hold = 2) { I.press(key); step(hold); I.release(key); },
      async setup(scenario: string, distance: number, o: { ai?: boolean; drill?: string; hp?: number } = {}) {
        I.releaseAll();
        Object.assign(s.settings, { scenario, drill: o.drill ?? 'free', enemyAI: !!o.ai, targetHp: o.hp ?? 5000, unlimited: false, immortal: false, instantCooldowns: false, autoReset: false });
        s.resetFight();
        const t = s.actors[0];
        await t.ready;
        p.teleport(t.position.clone().add(new T.Vector3(0, 0.1, distance)));
        p.yaw = g.cam.yaw = Math.PI;
        p.lock = t;
        step(15);
        p.hp = p.maxHp;
        p.stamina = p.maxStamina;
        seen.length = 0;
        return t;
      },
      watch(n: number) {
        const out: string[] = [];
        let last = id();
        for (let i = 0; i < n; i++) {
          step();
          const x = id();
          if (x !== last && x) out.push(x);
          last = x;
        }
        return out;
      },
      hit: (t: any, o = {}) => p.receiveAttack({ damage: 20, poise: 26, from: t.position.clone(), parryable: true, attacker: t, ...o }),
    };
    (window as any).K = K;
  });
}

test('the player: chain, charge, run, roll and jump attacks, rolling, guarding, parrying, criticals and drinking', async ({ page }) => {
  test.setTimeout(420_000 * SLOW);
  const errors = await boot(page, '?test&sandbox&save&quality=low');
  await install(page);

  await test.step('lights run one chain, and a swing once begun is finished', async () => {
    const r = await page.evaluate(async () => {
      const K = (window as any).K, g = (window as any).__game, p = g.player;
      await K.setup('dummy', 1.6);
      const chain: string[] = [];
      K.tap('Mouse0');
      chain.push(K.id());
      for (let i = 0; i < 3; i++) {
        for (let n = 0; n < 120 && p.act && p.act.t < p.act.def.combo.from - 0.1; n++) K.step();
        K.tap('Mouse0');
        for (let n = 0; n < 30 && K.id() === chain[chain.length - 1]; n++) K.step();
        chain.push(K.id());
      }
      const hits = K.count('strike');
      // Rolling mid-swing waits for the recovery.
      await K.setup('dummy', 1.6);
      K.tap('Mouse0');
      const def = p.act.def;
      g.input.press('KeyA');
      K.step(4);
      K.tap('Space');
      const during = K.id();
      let swungFor = 0;
      for (let n = 0; n < 120 && K.id() !== 'roll' && p.act; n++) (swungFor = p.act.t), K.step();
      const queued = K.id();
      g.input.releaseAll();
      return { chain, hits, during, queued, swungFor, hitEnds: def.hit.to, cancel: def.cancel };
    });
    expect(r.chain).toEqual(['slash1', 'slash2', 'slash3', 'slash1']);
    expect(r.hits).toBe(3);
    expect(r.during).toBe('slash1');
    expect(r.swungFor).toBeGreaterThan(r.hitEnds);
  });

  await test.step('heavy: a tap swings, a hold charges and hits harder', async () => {
    const r = await page.evaluate(async () => {
      const K = (window as any).K, g = (window as any).__game;
      let t = await K.setup('iron', 1.6);
      K.tap('KeyR');
      K.watch(130);
      const tap = { lost: t.maxHp - t.hp, wear: K.core.combatOf(t).stanceMax - K.core.combatOf(t).stance, charged: K.count('charged') };
      t = await K.setup('iron', 1.6);
      g.input.press('KeyR');
      K.step(150);
      g.input.release('KeyR');
      K.step(60);
      const held = { lost: t.maxHp - t.hp, wear: K.core.combatOf(t).stanceMax - K.core.combatOf(t).stance, charged: K.count('charged') };
      return { tap, held };
    });
    expect(r.tap.lost).toBeGreaterThan(0);
    expect(r.tap.charged).toBe(0);
    expect(r.held.charged).toBe(1);
    expect(r.held.lost).toBeGreaterThan(r.tap.lost * 1.25);
    expect(r.held.wear).toBeGreaterThan(r.tap.wear * 1.4);
  });

  await test.step('one attack each out of a run, a roll and a jump, and all three connect', async () => {
    const r = await page.evaluate(async () => {
      const K = (window as any).K, g = (window as any).__game, I = g.input;
      const out: Record<string, { move: string; hits: number }> = {};
      const end = (k: string, move: string) => { K.step(80); I.releaseAll(); out[k] = { move, hits: K.count('strike') }; };
      await K.setup('dummy', 6);
      I.press('ShiftLeft'); I.press('KeyW');
      K.step(28);
      K.tap('Mouse0');
      end('run', K.id());
      await K.setup('dummy', 6);
      I.press('KeyW');
      K.step(4);
      K.tap('Space');
      K.step(30);
      K.tap('Mouse0');
      for (let i = 0; i < 20 && K.id() === 'roll'; i++) K.step();
      end('roll', K.id());
      await K.setup('dummy', 2.6);
      I.press('KeyW');
      K.tap('KeyC');
      K.step(8);
      K.tap('Mouse0');
      end('jump', K.id());
      return out;
    });
    expect(r).toEqual({ run: { move: 'sprintAttack', hits: 1 }, roll: { move: 'rollAttack', hits: 1 }, jump: { move: 'airAttack', hits: 1 } });
  });

  await test.step('Space rolls the way you push, locked on or not; standing still it steps back', async () => {
    const r = await page.evaluate(async () => {
      const K = (window as any).K, g = (window as any).__game, p = g.player, I = g.input;
      const roll = async (key: string | null, locked: boolean) => {
        await K.setup('dummy', 6);
        if (!locked) p.lock = null;
        if (key) I.press(key);
        K.step(2);
        const from = p.pos.clone(), stamina = p.stamina;
        K.tap('Space', 1);
        const move = K.id(), cost = stamina - p.stamina;
        let safe = 0;
        for (let i = 0; i < 90 && p.act && p.act.t < p.act.def.cancel; i++) { K.step(); if (p.inIframes()) safe++; }
        I.releaseAll();
        const d = p.pos.clone().sub(from);
        return { move, cost, safe: safe / 60, x: d.x, z: d.z, dist: Math.hypot(d.x, d.z) };
      };
      return { left: await roll('KeyA', true), free: await roll('KeyA', false), right: await roll('KeyD', true), back: await roll('KeyS', true), still: await roll(null, true) };
    });
    for (const k of ['left', 'free', 'right', 'back'] as const) {
      expect(r[k].move).toBe('roll');
      expect(r[k].dist).toBeGreaterThan(2.8);
      expect(r[k].safe).toBeGreaterThan(0.28);
      expect(r[k].safe).toBeLessThan(0.55);
      expect(r[k].cost).toBeGreaterThan(7);
    }
    expect(r.left.x).toBeLessThan(-2.5);
    expect(r.right.x).toBeGreaterThan(2.5);
    expect(r.back.z).toBeGreaterThan(2.5);
    expect(r.still.move).toBe('backstep');
    expect(r.still.z).toBeGreaterThan(0.8);
    expect(r.still.dist).toBeLessThan(r.back.dist);
  });

  await test.step('a roll goes through a blow; standing in it staggers you, a great one floors you', async () => {
    const r = await page.evaluate(async () => {
      const K = (window as any).K, g = (window as any).__game, p = g.player;
      let t = await K.setup('dummy', 1.5);
      g.input.press('KeyA');
      K.step(3);
      K.tap('Space', 6);
      const rolled = K.hit(t), rolledHp = p.hp === p.maxHp, slipped = K.count('attackDodged');
      t = await K.setup('dummy', 1.5);
      const stood = K.hit(t), hurt = p.hp < p.maxHp;
      K.step();
      const flinch = K.id();
      t = await K.setup('dummy', 1.5);
      K.step(60);
      K.hit(t, { poise: 95 });
      K.step();
      const floored = K.id();
      // Nothing more lands until you are nearly up.
      K.step(40);
      const onTheGround = K.hit(t);
      K.step(100);
      t = await K.setup('dummy', 1.5);
      K.step(60);
      g.input.press('Mouse2');
      K.step(12);
      const grab = K.hit(t, { kind: 'grab' }), grabbed = K.count('grabbed');
      g.input.releaseAll();
      K.step(130);
      return { rolled, rolledHp, slipped, stood, hurt, flinch, floored, onTheGround, grab, grabbed };
    });
    expect(r).toEqual({ rolled: 'dodged', rolledHp: true, slipped: 1, stood: 'hit', hurt: true, flinch: 'stagger', floored: 'knockdown', onTheGround: 'dodged', grab: 'hit', grabbed: 1 });
  });

  await test.step('blocking costs stamina, leads to a guard counter, and breaks when the bar is empty', async () => {
    const r = await page.evaluate(async () => {
      const K = (window as any).K, g = (window as any).__game, p = g.player;
      let t = await K.setup('dummy', 1.5);
      g.input.press('Mouse2');
      K.step(12);
      const before = p.stamina, blocked = K.hit(t), cost = before - p.stamina;
      K.step(2);
      K.tap('KeyR');
      const counter = K.id();
      K.step(70);
      const landed = K.count('strike');
      g.input.releaseAll();
      t = await K.setup('dummy', 1.5);
      g.input.press('Mouse2');
      K.step(12);
      p.stamina = 4;
      const broke = K.hit(t);
      K.step();
      const reel = K.id();
      g.input.releaseAll();
      return { blocked, cost, counter, landed, broke, reel };
    });
    expect(r.blocked).toBe('blocked');
    expect(r.cost).toBeGreaterThan(5);
    expect(r.counter).toBe('guardCounter');
    expect(r.landed).toBe(1);
    expect(r.broke).toBe('guardBroken');
    expect(r.reel).toBe('guardBreak');
  });

  await test.step('criticals: a parry, an unguarded back, a big enemy on its knee', async () => {
    const r = await page.evaluate(async () => {
      const K = (window as any).K, g = (window as any).__game;
      const one = (n = 110) => { K.tap('Mouse0'); K.step(n); return K.seen.filter((e: any) => e.k === 'critical').map((e: any) => e.kind); };
      let t = await K.setup('dummy', 1.5);
      K.tap('KeyF');
      K.step(5);
      const parry = K.hit(t);
      K.step(18);
      const riposte = one(), riposteLost = t.maxHp - t.hp;
      // Too late: the same press after the window is simply a blow taken.
      t = await K.setup('dummy', 1.5);
      K.tap('KeyF');
      K.step(32);
      const late = K.hit(t);
      t = await K.setup('melee', 1.4);
      t.yaw = Math.PI;
      const backstab = one();
      t = await K.setup('dummy', 1.4);
      const plain = one(), plainLost = t.maxHp - t.hp;
      t = await K.setup('iron', 1.6);
      let blows = 0;
      while (!K.core.combatOf(t).broken && blows < 9) { K.tap('KeyR'); K.step(105); blows++; }
      const knelt = K.core.combatOf(t).broken, open = K.core.criticalOpen(t);
      const critical = one();
      const again = K.core.criticalOpen(t);
      return { parry, late, riposte, riposteLost, backstab, plain, plainLost, blows, knelt, open, critical, again };
    });
    expect(r.parry).toBe('parried');
    expect(r.late).not.toBe('parried');
    expect(r.riposte).toEqual(['riposte']);
    expect(r.backstab).toEqual(['backstab']);
    expect(r.plain).toEqual([]);
    expect(r.riposteLost).toBeGreaterThan(r.plainLost * 2.5);
    expect(r.blows).toBeGreaterThan(1);
    expect(r.blows).toBeLessThan(7);
    expect(r.knelt).toBe(true);
    expect(r.open).toBe(true);
    expect(r.critical).toEqual(['critical']);
    expect(r.again).toBe(false); // spent: one critical per opening
  });

  await test.step('stamina: about seven rolls to a full bar at the start of the game, and none of it returns mid-roll', async () => {
    const r = await page.evaluate(async () => {
      const K = (window as any).K, g = (window as any).__game, p = g.player;
      await K.setup('dummy', 6);
      const { ACTIONS } = await import('/src/combat/actions.ts' as string);
      const rolls = 100 / ACTIONS.roll.stamina;
      g.input.press('KeyA');
      K.step(2);
      K.tap('Space', 1);
      const low = p.stamina;
      K.step(20);
      const mid = p.stamina;
      K.step(120);
      return { rolls, low, mid, max: p.maxStamina, after: p.stamina };
    });
    expect(r.rolls).toBeGreaterThan(6);
    expect(r.rolls).toBeLessThan(9);
    expect(r.mid).toBe(r.low);
    expect(r.after).toBe(r.max);
    expect(r.max).toBeLessThanOrEqual(260); // even a maxed character has to mind it
  });

  await test.step('a potion is a drink: it heals partway through, and a blow first wastes the moment, not the potion', async () => {
    const r = await page.evaluate(async () => {
      const K = (window as any).K, g = (window as any).__game, p = g.player;
      const t = await K.setup('dummy', 1.5);
      const pot = p.equip.items.find((i: any) => i.def.stats.heal);
      const qty = () => p.equip.items.find((i: any) => i.uid === pot.uid)?.qty ?? 0;
      const had = qty();
      const half = (p.hp = Math.round(p.maxHp / 2)); // low enough to need it, not so low that a last-stand passive steps in
      p.drink(pot.uid);
      K.step(10);
      const early = { move: K.id(), hp: p.hp, qty: qty() };
      K.hit(t);
      K.step(90);
      const interrupted = { qty: qty(), hp: p.hp };
      p.hp = half;
      p.drink(pot.uid);
      K.step(110);
      return { had, half, early, interrupted, healed: p.hp, left: qty() };
    });
    expect(r.early).toEqual({ move: 'drink', hp: r.half, qty: r.had });
    expect(r.interrupted.qty).toBe(r.had);
    expect(r.interrupted.hp).toBeLessThan(r.half);
    expect(r.healed).toBeGreaterThan(r.half);
    expect(r.left).toBe(r.had - 1);
  });

  await test.step('T uses the one equipped technique', async () => {
    const r = await page.evaluate(async () => {
      const K = (window as any).K, g = (window as any).__game, p = g.player;
      await K.setup('dummy', 2);
      g.skillRt.reset();
      const e = g.techniques.equipped;
      const before = p.stamina + p.mana;
      K.tap('KeyT');
      const move = K.id(), paid = before - p.stamina - p.mana;
      K.step(120);
      return { ref: e?.ref, move, paid, cooldown: g.techniques.cooldown(e) };
    });
    expect(r.ref).toBeTruthy();
    expect(r.move).toMatch(/^sk_/);
    expect(r.paid).toBeGreaterThan(0);
    expect(r.cooldown).toBeGreaterThan(0);
  });

  await test.step('the same blow lands the same at any frame rate, and weapons differ in reach', async () => {
    const r = await page.evaluate(async () => {
      const K = (window as any).K, g = (window as any).__game, p = g.player;
      const random = Math.random;
      const lost: number[] = [];
      for (const fps of [0, 30, 60, 120]) {
        const t = await K.setup('dummy', 1.6);
        Math.random = () => 0.5;
        try {
          g.input.press('Mouse0');
          for (let i = 0; i < 100; i++) {
            if (i === 3) g.input.release('Mouse0');
            K.step();
            if (fps === 30 && i % 2 === 0) p.present(0.5, 1 / fps);
            if (fps === 60) p.present(0.5, 1 / fps);
            if (fps === 120) p.present(0.25, 1 / fps), p.present(0.75, 1 / fps);
          }
        } finally {
          Math.random = random;
        }
        lost.push(t.maxHp - t.hp);
      }
      const reach: Record<string, number> = {};
      const held = p.equip.mainWeapon;
      for (const family of ['dagger', 'spear']) {
        p.equip.equip(p.equip.items.find((i: any) => i.def.kind === family).uid, 'main');
        reach[family] = 0;
        for (const d of [1.2, 1.8, 2.4, 3, 3.6]) {
          await K.setup('dummy', d);
          p.lock = null;
          K.tap('Mouse0');
          K.step(90);
          if (K.count('strike')) reach[family] = d;
        }
      }
      p.equip.equip(held.uid, 'main');
      return { lost, reach };
    });
    expect(r.lost[0]).toBeGreaterThan(0);
    expect(new Set(r.lost).size).toBe(1);
    expect(r.reach.dagger).toBeGreaterThan(0);
    expect(r.reach.spear).toBeGreaterThan(r.reach.dagger);
  });

  await test.step('the swordsman shows every swing for long enough to answer it, holds its line, and leaves an opening', async () => {
    const r = await page.evaluate(async () => {
      const K = (window as any).K, g = (window as any).__game, p = g.player, T = g.THREE;
      const { UAL_MOVES } = await import('/src/combat/ai.ts' as string);
      const out: Record<string, any> = {};
      for (const m of UAL_MOVES.filter((x: any) => x.weight !== 0)) {
        const t = await K.setup('melee', 2.4, { ai: true, drill: m.id });
        let start = -1, active = -1, recovery = -1, end = -1, yaw: number | null = null, turn = 0;
        for (let i = 0; i < 480 && end < 0; i++) {
          K.step();
          const read = t.brain.move ? K.core.peekCombat(t)?.read : null;
          if (read && start < 0) start = i;
          if (start < 0) continue;
          if (read?.phase === 'active' && active < 0) active = i;
          // Committed: step round it, and it swings where you were.
          if (read?.phase === 'commit' && yaw === null && read.blow === 1) {
            yaw = t.yaw;
            p.teleport(t.position.clone().add(new T.Vector3(0, 0.1, -3.5)));
          } else if (yaw !== null && active < 0) turn = Math.max(turn, Math.abs(t.yaw - yaw));
          if (read?.phase === 'recovery' && recovery < 0) recovery = i;
          if (!read) end = i;
        }
        out[m.id] = { tell: (active - start) / 60, opening: (end - recovery) / 60, turn };
      }
      return out;
    });
    console.log('the swordsman', JSON.stringify(r));
    for (const [, m] of Object.entries(r) as [string, any][]) {
      expect(m.tell).toBeGreaterThan(0.6);
      expect(m.opening).toBeGreaterThan(0.6);
      expect(m.turn).toBeLessThan(0.02);
    }
  });
  expect(errors).toEqual([]);
});

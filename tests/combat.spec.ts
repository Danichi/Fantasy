import { test, expect } from './fixtures';

// The rules every blow goes through (src/combat/core.ts, ai.ts; docs/design/combat.md):
// damage types, the hidden stance that light and heavy blows wear down, what opens
// an enemy to a critical, parrying and blocking, attack turns, and the humanoid
// brain. Checked on stand-in targets, the real player and a real bandit. The
// player's own moves are in player-combat.spec.ts.

/** A stand-in target: records the last blow it took. */
const FAKE = `(over = {}) => {
  const T = window.__game.THREE;
  const t = {
    id: 900000 + Math.floor(Math.random() * 99999), kind: 'bandit', alive: true, lockable: true, stunned: false,
    hp: 110, maxHp: 110, radius: 0.4, halfHeight: 0.5, yaw: 0,
    position: new T.Vector3(0, 0, 0), center: new T.Vector3(0, 1, 0), last: null, breaks: 0,
    takeHit(h) { this.hp -= h.damage; this.last = h; if (this.hp <= 0) this.alive = false; },
    onBreak() { this.breaks++; },
    ...over,
  };
  return t;
}`;

test('damage types: blunt shatters bone, slash glances off it; pierce finds the gaps in plate', async ({ game }) => {
  const { page } = game;
  const res = await page.evaluate(async (fakeSrc) => {
    const fake = eval(fakeSrc);
    const g = (window as any).__game, T = g.THREE;
    const { strike } = await import('/src/combat/core.ts');
    const from = new T.Vector3(0, 0, -2);
    const hit = (kind: string, type: string) => strike(fake({ kind, hp: 9999, maxHp: 9999 }), { base: 100, type: type as any, poise: 0, from, source: 'melee', steady: true, noCrit: true }).damage;
    return {
      boneSlash: hit('skeleton', 'slash'), boneBlunt: hit('skeleton', 'blunt'),
      plateSlash: hit('livingArmour', 'slash'), platePierce: hit('livingArmour', 'pierce'),
      slimeBlunt: hit('slime', 'blunt'), slimeFire: hit('slime', 'fire'),
    };
  }, FAKE);
  expect(res.boneBlunt).toBeGreaterThan(res.boneSlash * 2);
  expect(res.platePierce).toBeGreaterThan(res.plateSlash * 1.8);
  expect(res.slimeFire).toBeGreaterThan(res.slimeBlunt * 2);
  expect(game.errors).toEqual([]);
});

test('stance: a small enemy flinches when it runs out, a big one drops to its knee, and it comes back when left alone', async ({ game }) => {
  const { page } = game;
  const res = await page.evaluate(async (fakeSrc) => {
    const fake = eval(fakeSrc);
    const T = (window as any).__game.THREE;
    const { strike, combat, combatOf, criticalOpen } = await import('/src/combat/core.ts');
    const from = new T.Vector3(0, 0, 2);
    const blow = (poise: number) => ({ base: 5, type: 'slash' as const, poise, from, source: 'melee' as const, noCrit: true });
    const small = fake({ hp: 9999, maxHp: 110, stance: 40, big: false });
    const light = [1, 2, 3].map(() => strike(small, blow(16)).react);
    const big = fake({ hp: 9999, maxHp: 600, stance: 120, big: true });
    const heavy = [1, 2].map(() => strike(big, blow(50)).react);
    const st = combatOf(big);
    const worn = st.stance;
    const before = criticalOpen(big);
    strike(big, blow(50));
    const knelt = { broken: st.broken, open: criticalOpen(big), acts: combat.canAct(big), breaks: big.breaks };
    for (let i = 0; i < 60 * 8; i++) st.update(1 / 60);
    const up = { broken: st.broken, open: criticalOpen(big), acts: combat.canAct(big) };
    // Worn but not broken, then left alone: it recovers.
    const rested = fake({ hp: 9999, maxHp: 600, stance: 120, big: true });
    strike(rested, blow(60));
    const low = combatOf(rested).stance;
    for (let i = 0; i < 60 * 20; i++) combatOf(rested).update(1 / 60);
    return { light, heavy, worn, before, knelt, up, low, full: combatOf(rested).stance };
  }, FAKE);
  expect(res.light).toEqual(['none', 'none', 'stagger']);
  expect(res.heavy).toEqual(['none', 'none']);
  expect(res.worn).toBeLessThan(40);
  expect(res.before).toBe(false);
  expect(res.knelt).toEqual({ broken: true, open: true, acts: false, breaks: 1 });
  expect(res.up).toEqual({ broken: false, open: false, acts: true });
  expect(res.low).toBeLessThan(80);
  expect(res.full).toBe(120);
  expect(game.errors).toEqual([]);
});

test('parry and block: all or nothing in the window, no parrying what cannot be, and a riposte once it lands', async ({ game }) => {
  const { page } = game;
  const res = await page.evaluate(async (fakeSrc) => {
    const fake = eval(fakeSrc);
    const g = (window as any).__game, T = g.THREE, P = g.player;
    const { criticalOpen } = await import('/src/combat/core.ts');
    if (!P.equip.offItem) P.equip.equip(P.equip.add('roundShield').uid, 'off');
    const from = P.pos.clone().addScaledVector(P.forward, 1.5);
    const make = () => fake({ position: from.clone(), center: from.clone().setY(from.y + 1), hp: 300, maxHp: 300, person: true });
    const parryAt = (dt: number, kind?: string) => {
      const foe = make();
      P.act = null;
      P.staggerCd = 0;
      P.stamina = P.maxStamina;
      P.hp = P.maxHp;
      P['startAction']('parryShield');
      const [a, b] = P.act.def.parry;
      P.act.t = dt < 0.5 ? a + 0.01 : b + 0.05;
      const r = P.receiveAttack({ damage: 10, from: from.clone(), parryable: kind !== 'unblockable', poise: 20, kind, attacker: foe });
      return { r, open: criticalOpen(foe) };
    };
    const out = { inTime: parryAt(0), late: parryAt(1), grab: parryAt(0, 'grab') };
    P.act = null;
    P.hp = P.maxHp;
    void T;
    return out;
  }, FAKE);
  expect(res.inTime).toEqual({ r: 'parried', open: true });
  expect(res.late.r).not.toBe('parried');
  expect(res.late.open).toBe(false);
  expect(res.grab.r).toBe('hit');
  expect(game.errors).toEqual([]);
});

test('attack turns: only two swing at once, more while the player turtles', async ({ game }) => {
  const { page } = game;
  const res = await page.evaluate(async (fakeSrc) => {
    const fake = eval(fakeSrc);
    const { director } = await import('/src/combat/ai.ts');
    const a = fake(), b = fake(), c = fake();
    const r1 = [director.request(a), director.request(b), director.request(c)];
    director.release(a);
    const r2 = director.request(c);
    const solo = director.request(fake(), true);
    director.release(b);
    director.release(c);
    return { r1, r2, solo };
  }, FAKE);
  expect(res.r1).toEqual([true, true, false]);
  expect(res.r2).toBe(true);
  expect(res.solo).toBe(true);
  expect(game.errors).toEqual([]);
});

test('a bandit fights with the brain: it holds its distance, winds up before every swing and takes its turn', async ({ game }) => {
  const { page } = game;
  const res = await page.evaluate(async () => {
    const g = (window as any).__game, T = g.THREE, P = g.player;
    const { Bandit, Bolts } = await import('/src/enemies/bandit.ts');
    const { heightAt } = await import('/src/world/terrain.ts');
    const x = P.pos.x + 5, z = P.pos.z + 5;
    const b = new Bandit('sword', new T.Vector3(x, heightAt(x, z) + 0.3, z), g.r.scene, new Bolts(g.r.scene));
    await b.ready;
    b.alerted = true;
    const tells: string[] = [];
    const off = (e: any) => e.target === b && tells.push(e.kind);
    g.events.on('telegraph', off);
    let hurt = 0;
    g.events.on('playerDamaged', ({ amount }: { amount: number }) => (hurt += amount));
    P.hp = P.maxHp;
    const hp0 = P.hp;
    let minDist = 99;
    for (let i = 0; i < 60 * 14; i++) {
      g.stepSim(1);
      b.update(1 / 60, P);
      minDist = Math.min(minDist, b.position.distanceTo(P.pos));
      if (P.hp < P.maxHp * 0.3) P.hp = P.maxHp;
    }
    const attacked = tells.length;
    b.dispose();
    P.hp = P.maxHp;
    return { attacked, kinds: [...new Set(tells)], minDist, hurt: hurt > 0 || P.hp < hp0 };
  });
  expect(res.attacked).toBeGreaterThanOrEqual(2);
  expect(res.minDist).toBeLessThan(3);
  expect(res.hurt).toBe(true);
  expect(game.errors).toEqual([]);
});

test('balance: every weapon family kills every armour within reason (light strings, time to kill)', async ({ game }) => {
  const { page } = game;
  const res = await page.evaluate(async () => {
    const g = (window as any).__game, P = g.player;
    const { FAMILIES } = await import('/src/items/weapons/index.ts');
    const { ITEMS } = await import('/src/items/itemDefs.ts');
    const { RESIST, FAMILY_DMG } = await import('/src/combat/core.ts');
    const { resolveAction, ACTIONS } = await import('/src/combat/actions.ts');
    const table: Record<string, Record<string, number>> = {};
    const armours = ['flesh', 'leather', 'hide', 'bone', 'plate', 'chitin', 'slime', 'stone'];
    for (const [id, fam] of Object.entries(FAMILIES) as [string, any][]) {
      if (id === 'bow' || id === 'crossbow') continue; // ranged: shots, not strings
      // The plainest weapon of the family.
      const items = Object.values(ITEMS).filter((d: any) => d.kind === id && d.stats?.damage) as any[];
      items.sort((a, b) => a.stats.damage - b.stats.damage);
      const w = items[0];
      if (!w) continue;
      let dmg = 0, time = 0;
      for (const mv of ['slash1', 'slash2', 'slash3']) {
        const raw = fam.moves[mv] ?? (id === 'sword' ? ACTIONS[mv] : null); // the sword is the original moveset
        if (!raw?.hit) continue;
        const d = resolveAction(raw, !!raw.clip && P.char.has(raw.clip));
        const speed = (w.stats.speed ?? 1) * (raw.clip && P.char.has(raw.clip) ? d.clipTiming?.speed ?? raw.clipTiming?.speed ?? 1 : 1);
        dmg += w.stats.damage * d.hit.dmg;
        time += (d.combo?.from ?? d.cancel ?? d.dur) / speed;
      }
      table[id] = {};
      for (const a of armours) {
        const k = (RESIST as any)[a][FAMILY_DMG[id]] ?? 1;
        const dps = (dmg * k) / time;
        table[id][a] = Math.round((300 / dps) * 10) / 10;
      }
    }
    return table;
  });
  console.log('time to kill 300 hp with light strings (s):\n' + JSON.stringify(res, null, 1));
  const all = Object.values(res).flatMap((r) => Object.values(r));
  const sorted = [...all].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  // Every family is viable against every armour (the wrong tool is slower, never hopeless).
  for (const v of all) {
    expect(v).toBeGreaterThan(median * 0.3);
    expect(v).toBeLessThan(median * 3.2);
  }
  expect(game.errors).toEqual([]);
});

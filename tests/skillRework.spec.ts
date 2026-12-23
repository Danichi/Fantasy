import { test, expect } from './fixtures';
import type { ProbeResult } from '../src/dev/skillProbe';

// The skills rework (docs/design/skill-rework.md): no two techniques of a class
// move the same way, no motion or mechanic takes over the roster, and every
// technique in the game does what its kind promises.

// (The parts don't lean on each other: workers may share them.)
test.describe.configure({ mode: 'parallel' });

test('techniques differ: one motion each within a class, and no kind or motion dominates', async ({ game }) => {
  const { page, errors } = game;
  const res = await page.evaluate(async () => {
    const { allTechniques } = await import('/src/dev/skillProbe.ts');
    const { SKILLS } = await import('/src/paths/skills.ts');
    const { ACTIONS } = await import('/src/combat/actions.ts');
    const { MOTIONS, motionOf } = await import('/src/combat/skillMotions.ts');
    const repeated: string[] = [], missing: string[] = [], motions: Record<string, number> = {}, kinds: Record<string, number> = {};
    const seen = new Map<string, string>();
    let n = 0;
    for (const t of allTechniques()) {
      const d = SKILLS[t.key];
      if (!d.action) continue; // toggles and passives said with a word
      n++;
      if (!ACTIONS[d.action]) missing.push(t.key);
      const act = d.action.split('~')[0], at = `${t.disc}|${act}`;
      if (seen.has(at)) repeated.push(`${t.key} moves like ${seen.get(at)}`);
      seen.set(at, t.name);
      motions[act] = (motions[act] ?? 0) + 1;
      if (d.kind) kinds[d.kind] = (kinds[d.kind] ?? 0) + 1;
      if (/^sk_m_/.test(act) && !motionOf(d.action)) missing.push(`${t.key}: ${d.action}`);
    }
    const unused = Object.keys(MOTIONS).filter((m) => !motions[`sk_m_${m}`]);
    return { n, repeated, missing, unused, motions: Object.keys(motions).length, topMotion: Math.max(...Object.values(motions)), kinds: Object.keys(kinds).length, topKind: Math.max(...Object.values(kinds)) };
  });
  expect(res.missing).toEqual([]);
  expect(res.repeated).toEqual([]);
  expect(res.unused).toEqual([]);
  expect(res.n).toBeGreaterThan(700);
  expect(res.motions).toBeGreaterThan(80);
  expect(res.kinds).toBeGreaterThan(45);
  expect(res.topMotion / res.n).toBeLessThan(0.05);
  expect(res.topKind / res.n).toBeLessThan(0.15);
  expect(errors).toEqual([]);
});

// Four parts, so workers can share them.
const PARTS = 4;
const HELPS = new Set(['buff', 'ward', 'shell', 'mend', 'heal', 'spring', 'counter', 'blink', 'summon', 'spirit']);
for (let part = 0; part < PARTS; part++) {
  test(`every technique does its job (${part + 1} of ${PARTS})`, async ({ game }) => {
    test.slow();
    const { page, errors } = game;
    const res: ProbeResult[] = await page.evaluate(async ([i, n]) => {
      const m = await import('/src/dev/skillProbe.ts');
      const keys = m.allTechniques().map((t: { key: string }) => t.key);
      return m.probe(keys.filter((_: string, j: number) => j % n === i));
    }, [part, PARTS]);
    expect(res.filter((r) => r.error).map((r) => `${r.key}: ${r.error}`)).toEqual([]);
    expect(res.filter((r) => r.why).map((r) => `${r.key}: ${r.why}`)).toEqual([]);
    const idle = res.filter((r) => r.kind && (HELPS.has(r.kind) ? !(r.buffs.length || r.healed > 0 || r.allies || r.moved > 3 || r.dmg > 0) : !(r.dmg > 0)));
    expect(idle.map((r) => `${r.key} (${r.kind})`)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('a counter waits, turns the next blow aside and answers it; a leap reaches its mark; a throw hurls', async ({ game }) => {
  const { page, errors } = game;
  const res = await page.evaluate(async () => {
    const { treeOf } = await import('/src/paths/paths.ts');
    const { DISC } = await import('/src/paths/data.ts');
    const g = (window as any).__game, pl = g.player, rt = g.skillRt, P = pl.paths;
    const use = (disc: string, name: string) => {
      if (!P.learned(disc)) P.teach(disc);
      P.lv[disc] = 25;
      P.setActive(disc);
      const n = treeOf(DISC[disc])!.nodes.find((x: any) => x.name === name)!;
      P.nodes[disc][n.id] = { r: 1 };
      rt.recompute();
      rt.clearCooldowns();
      pl.stamina = pl.maxStamina;
      pl.act = null;
      return rt.use(`skill:${disc}:${n.id}`);
    };
    g.pause(true);
    const f = pl.forward.clone(), home = pl.pos.clone();
    // A stand-in that never strikes by itself, and flies and falls when thrown.
    const { targets } = await import('/src/combat/targets.ts');
    const foe: any = {
      id: 987654, kind: 'bandit', alive: true, lockable: true, stunned: false, hp: 1e5, maxHp: 1e5, big: false, boss: false, stance: 20, radius: 0.4, halfHeight: 0.5, yaw: 0, grounded: true,
      position: home.clone().addScaledVector(f, 1.8), vel: new g.THREE.Vector3(),
      get center() { return this.position.clone().setY(this.position.y + 1); },
      takeHit(h: any) { this.hp -= h.damage; },
    };
    targets.add(foe);
    const step = (n: number) => {
      for (let i = 0; i < n; i++) {
        g.stepSim(1);
        if (foe.grounded) continue;
        foe.vel.y -= 18 / 60;
        foe.position.addScaledVector(foe.vel, 1 / 60);
        if (foe.position.y < home.y && foe.vel.y < 0) (foe.position.y = home.y), foe.vel.set(0, 0, 0), (foe.grounded = true);
      }
    };
    step(20);
    // Counter: nothing happens until something strikes.
    const whyC = use('monk', 'Counter Stance');
    step(20);
    const calm = foe.hp;
    const hp = pl.hp;
    const got = pl.receiveAttack({ damage: 40, from: pl.pos.clone().addScaledVector(pl.forward, 1.5), parryable: true, poise: 30 });
    const counter = { whyC, got, hurt: hp - pl.hp, answered: calm - foe.hp };
    step(90);
    // Leap: from ten metres off, he lands beside it.
    pl.act = null;
    pl.teleport(home.clone().addScaledVector(f, -8));
    pl.yaw = Math.atan2(f.x, f.z);
    pl.lock = foe;
    step(4);
    const d0 = pl.pos.distanceTo(foe.position);
    const whyL = use('dragoon', 'Jump');
    step(70);
    const leap = { whyL, d0, d1: pl.pos.distanceTo(foe.position) };
    // Throw: grabbed, then gone.
    pl.act = null;
    pl.teleport(foe.position.clone().addScaledVector(f, -1.6));
    step(4);
    const whyT = use('brawler', 'Grab and Throw');
    const at = foe.position.clone();
    let far = 0;
    for (let i = 0; i < 130; i++) (step(1), (far = Math.max(far, foe.position.distanceTo(at))));
    pl.lock = null;
    targets.delete(foe);
    g.pause(false);
    return { counter, leap, thrown: { whyT, far } };
  });
  expect(res.counter.whyC).toBeNull();
  expect(res.counter.got).toBe('parried');
  expect(res.counter.hurt).toBe(0);
  expect(res.counter.answered).toBeGreaterThan(5);
  expect(res.leap.whyL).toBeNull();
  expect(res.leap.d0).toBeGreaterThan(6);
  expect(res.leap.d1).toBeLessThan(3.2);
  expect(res.thrown.whyT).toBeNull();
  expect(res.thrown.far).toBeGreaterThan(2);
  expect(errors).toEqual([]);
});

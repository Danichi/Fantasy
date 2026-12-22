import { test, expect } from './fixtures';

// The camps round the Old Crypt fill as you come near, stay broken for a while
// once beaten, and leave the crypt road itself open.
test('orc camps by the crypt: a chief at the Coombe, watchers at the Gap, and a beaten camp stays empty', async ({ game }) => {
  const { page } = game;
  const res = await page.evaluate(async () => {
    const g = window.__game, T = g.THREE, camps = g.orcCamps, out: Record<string, any> = {};
    const { heightAt } = await import('/src/world/terrainHeight.ts' as string);
    const { CRYPT } = await import('/src/world/terrainHeight.ts' as string);
    const tp = async (x: number, z: number) => { g.player.teleport(new T.Vector3(x, heightAt(x, z) + 1, z)); await (window as any).waitSteps(20); };
    // On the crypt's own forecourt nobody has noticed you.
    await tp(CRYPT.x, CRYPT.y + 14);
    out.near = camps.stats();
    // The camp behind the Scar only wakes for someone who goes round there.
    await tp(-120, -600);
    out.back = camps.stats().dip;
    await tp(CRYPT.x, CRYPT.y + 14);
    const door = new T.Vector3(CRYPT.x, 0, CRYPT.y + 14);
    out.closest = Math.min(...camps.camps.flatMap((c: any) => c.orcs.map((o: any) => Math.hypot(o.position.x - door.x, o.position.z - door.z))));
    const coombe = camps.camps.find((c: any) => c.at.id === 'coombe');
    const chief = coombe.orcs.find((o: any) => o.kind === 'scarChief');
    out.chief = chief && { hp: chief.maxHp, dmg: chief.hitDamage };
    out.grounded = camps.camps.every((c: any) => c.orcs.every((o: any) => Math.abs(o.position.y - heightAt(o.position.x, o.position.z)) < 1.5));
    const xp = g.progression?.xp ?? g.save?.xp;
    for (let round = 0; round < 40 && coombe.orcs.length; round++) {
      for (const o of [...coombe.orcs]) if (o.alive) o.takeHit({ damage: 90, poise: 30, dir: new T.Vector3(1, 0, 0), at: o.center.clone(), crit: false, source: 'melee' });
      g.stepSim(40);
    }
    out.beaten = coombe.orcs.length;
    // Leaving and coming straight back does not raise them.
    await tp(0, 60);
    await tp(CRYPT.x, CRYPT.y + 14);
    out.still = coombe.orcs.length;
    camps.clear();
    out.cleared = Object.values(camps.stats());
    return out;
  });
  console.log(JSON.stringify(res));
  expect(res.near).toEqual({ coombe: 7, gap: 3, dip: 0 });
  expect(res.back).toBe(4);
  expect(res.closest).toBeGreaterThan(35);
  expect(res.chief).toEqual({ hp: 300, dmg: 23 });
  expect(res.grounded).toBe(true);
  expect(res.beaten).toBe(0);
  expect(res.still).toBe(0);
  expect(res.cleared).toEqual([0, 0, 0]);
  expect(game.errors).toEqual([]);
});

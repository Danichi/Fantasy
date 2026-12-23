import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

// Orc country (src/world/glen/orcCamps.ts, orcRaids.ts): ten bands on the
// Scar, the West Downs, in the pines and round the Old Crypt behind them, that have to notice you, the horns that join them up, the war gate
// and the barred door on the way to Grukk, and the raids on the north field.

const setup = (page: Page) => page.evaluate(async () => {
  const g = window.__game, T = g.THREE;
  const { heightAt } = await import('/src/world/terrainHeight.ts' as string);
  g.slimes.enabled = false;
  g.player.maxHp = g.player.hp = 1e6;
  const o = {
    camp: (id: string) => g.orcCamps.camps.find((c: any) => c.at.id === id),
    put: (x: number, z: number, y = heightAt(x, z) + 0.2) => { g.player.teleport(new T.Vector3(x, y, z)); g.player.vel.set(0, 0, 0); },
    // (an orc stirs only once his body has loaded)
    fill: () => { g.orcCamps.fillAll(); return Promise.all(g.orcCamps.camps.flatMap((c: any) => c.orcs).map((q: any) => q.ready)); },
    slay: (list: any[]) => {
      for (let n = 0; n < 60 && list.some((q) => q.alive); n++) {
        for (const q of [...list]) if (q.alive) q.takeHit({ damage: 200, poise: 10, dir: new T.Vector3(1, 0, 0), at: q.center.clone(), crit: false, source: 'melee' });
        g.stepSim(2);
      }
      g.stepSim(4);
    },
    use: (label: RegExp) => { const i = g.orcCamps.interactables.find((k: any) => k.enabled() && label.test(k.label()) && k.pos.distanceTo(g.player.pos) < 14); i?.action(); return i?.label(); },
  };
  (window as any).orc = o;
});

test('orc camps: the bands take their posts, sleepers sleep, and nobody stirs for someone who keeps away', async ({ game }) => {
  const { page } = game;
  await setup(page);
  const res = await page.evaluate(async () => {
    const g = window.__game, o = (window as any).orc, { heightAt } = await import('/src/world/terrainHeight.ts' as string);
    g.time.hour = 12;
    const out: Record<string, any> = { stats: {}, asleep: 0, roused: 0, walked: 0, adrift: [], slid: [] };
    // A camp far behind the player is emptied, so look at them a district at a time.
    for (const [x, z, ...ids] of [[-150, -478, 'coombe', 'gap', 'dip', 'den'], [-420, -410, 'pines', 'hanger'], [-600, -205, 'toll', 'perch', 'downs', 'court']] as [number, number, ...string[]][]) {
      g.orcCamps.clear();
      o.put(x, z);
      await o.fill();
      const all = ids.flatMap((id) => o.camp(id).orcs);
      await Promise.all(all.map((q: any) => q.ready));
      const from = all.map((q: any) => q.position.clone());
      // (a beat has rests in it: how far each gets, not where he is at the end)
      const went = all.map(() => 0);
      for (let k = 0; k < 8; k++) { g.stepSim(100); all.forEach((q: any, i: number) => (went[i] = Math.max(went[i], q.position.distanceTo(from[i])))); }
      for (const id of ids) out.stats[id] = g.orcCamps.stats()[id];
      out.asleep += all.filter((q: any) => q.asleep).length;
      out.roused += all.filter((q: any) => q.alerted).length;
      out.walked += all.filter((q: any, i: number) => q.duty.round && went[i] > 2).length;
      // Everyone stands on the ground, on a lookout or on the crypt's terrace.
      out.adrift.push(...all.filter((q: any) => { const lift = q.position.y - heightAt(q.position.x, q.position.z); return lift < -0.4 || lift > (q.duty.perch ? 6.9 : 0.8); }).map((q: any) => [q.duty.role, q.position.toArray().map(Math.round), +(q.position.y - heightAt(q.position.x, q.position.z)).toFixed(1)]));
      out.slid.push(...all.filter((q: any, i: number) => !q.duty.round && q.position.distanceTo(from[i]) > 0.7).map((q: any) => [q.duty.role, q.duty.home, q.position.toArray().map(Math.round)]));
      for (const q of all) if (q.duty.role === 'chief') out[q.kind] = q.maxHp;
    }
    return out;
  });
  console.log(JSON.stringify(res));
  expect(res.stats).toEqual({ coombe: 7, gap: 3, dip: 4, toll: 3, perch: 3, den: 4, hanger: 4, downs: 4, pines: 7, court: 7 });
  expect(res.asleep).toBe(11);
  expect(res.roused).toBe(0);
  expect(res.walked).toBe(5);
  expect(res.adrift).toEqual([]);
  expect(res.slid).toEqual([]);
  expect([res.scarChief, res.scarHewer, res.scarWarden]).toEqual([300, 340, 420]);
  expect(game.errors).toEqual([]);
});

test('orc camps: they see what is in front of them, hear a runner, and a horn brings the next camp', async ({ game }) => {
  const { page } = game;
  await setup(page);
  const res = await page.evaluate(async () => {
    const g = window.__game, o = (window as any).orc, out: Record<string, any> = {};
    g.time.hour = 12;
    o.put(-600, -205);
    await o.fill();
    const den = o.camp('den'), toll = o.camp('toll');
    // Standing still behind the toll's watchman is not noticed; standing before him is.
    const guard = toll.orcs.find((q: any) => q.duty.role === 'grunt' && q.duty.pose === 'stand'), s = Math.sin(guard.duty.yaw), c = Math.cos(guard.duty.yaw);
    for (const q of toll.orcs) if (q !== guard) q.dispose();
    toll.orcs = [guard];
    toll.due = [];
    o.put(guard.position.x - s * 5, guard.position.z - c * 5);
    g.stepSim(90);
    out.behind = guard.alerted;
    o.put(guard.position.x + s * 9, guard.position.z + c * 9);
    g.stepSim(120);
    out.before = guard.alerted;
    // The horn-blower: cut short he wakes nobody else; left alone he brings the Coombe down.
    o.put(-150, -300);
    g.orcCamps.clear();
    await o.fill();
    const horn = den.orcs.find((q: any) => q.duty.role === 'horn');
    o.put(-150, -300);
    g.stepSim(10);
    horn.spot();
    g.stepSim(30);
    out.blowing = horn.state;
    const others = () => [...o.camp('coombe').orcs, ...o.camp('gap').orcs].filter((q: any) => q.alerted).length;
    horn.takeHit({ damage: 1000, poise: 10, dir: new g.THREE.Vector3(1, 0, 0), at: horn.center.clone(), crit: false, source: 'melee' });
    g.stepSim(200);
    out.cut = others();
    g.orcCamps.clear();
    await o.fill();
    const again = den.orcs.find((q: any) => q.duty.role === 'horn');
    again.spot();
    let most = 0;
    for (let k = 0; k < 30; k++) { g.stepSim(10); most = Math.max(most, o.camp('coombe').orcs.filter((q: any) => q.alerted).length); }
    out.den = den.orcs.filter((q: any) => q.asleep).length;
    out.answered = most;
    return out;
  });
  console.log(JSON.stringify(res));
  expect(res).toMatchObject({ behind: false, before: true, blowing: 'horn', cut: 0, den: 0 });
  expect(res.answered).toBeGreaterThan(0);
  expect(game.errors).toEqual([]);
});

test('orc camps: a band inside its palisade comes out by the gate, and goes home when you are gone', async ({ game }) => {
  const { page } = game;
  await setup(page);
  const res = await page.evaluate(async () => {
    const g = window.__game, o = (window as any).orc, out: Record<string, any> = {};
    g.time.hour = 12;
    o.put(-66, -430);
    await o.fill();
    const camp = o.camp('gap'), q = camp.orcs.find((k: any) => k.duty.pose === 'sit');
    // Outside the fence, on the side away from the gaps.
    let best = 0, far = -1;
    for (let a = 0; a < 6.28; a += 0.1) { const d = Math.min(...camp.ways.map((w: number) => Math.abs(Math.atan2(Math.sin(a - w), Math.cos(a - w))))); if (d > far) (far = d), (best = a); }
    const px = camp.at.x + Math.cos(best) * (camp.wall + 5), pz = camp.at.z + Math.sin(best) * (camp.wall + 5);
    o.put(px, pz);
    q.alert(0, true);
    let near = 99;
    for (let k = 0; k < 130 && near > 3.4; k++) { o.put(px, pz); g.stepSim(10); near = Math.min(near, Math.hypot(q.position.x - px, q.position.z - pz)); }
    out.reached = +near.toFixed(1);
    q.provoked = 0;
    o.put(-66, -400);
    for (let k = 0; k < 150 && (q.away || q.alerted || k < 10); k++) g.stepSim(20);
    out.home = +q.position.distanceTo(q.duty.post).toFixed(1);
    out.calm = !q.alerted;
    return out;
  });
  console.log(JSON.stringify(res));
  expect(res.reached).toBeLessThan(4.5);
  expect(res.calm).toBe(true);
  expect(res.home).toBeLessThan(1.6);
  expect(game.errors).toEqual([]);
});

test('orc camps: a broken camp gives up its chest, stays empty three days, then fills again', async ({ game }) => {
  const { page } = game;
  await setup(page);
  const res = await page.evaluate(async () => {
    const g = window.__game, o = (window as any).orc, out: Record<string, any> = {}, f = g.worldFlags;
    o.put(-590, -240);
    await o.fill();
    const toll = o.camp('toll'), gold = g.player.prog.gold;
    o.put(toll.chest.pos.x + 1, toll.chest.pos.z + 1);
    out.locked = o.use(/chest/i);
    out.stillShut = !f['orcs:loot:toll'];
    o.slay(toll.orcs);
    out.broken = typeof f['orcs:broken:toll'];
    out.strength = g.orcCamps.strength;
    out.opened = o.use(/chest/i);
    out.gold = g.player.prog.gold - gold;
    g.stepSim(300);
    o.put(-600, -215);
    g.stepSim(60);
    out.empty = g.orcCamps.stats().toll;
    out.fire = toll.kit.fires[0].flame.visible;
    g.time.day += 4;
    g.stepSim(60);
    out.back = g.orcCamps.stats().toll;
    out.chest = !f['orcs:loot:toll'];
    return out;
  });
  console.log(JSON.stringify(res));
  expect(res).toMatchObject({ locked: 'War chest (the band still holds it)', stillShut: true, broken: 'number', strength: 9, opened: 'Open the war chest', empty: 0, fire: false, back: 3, chest: true });
  expect(res.gold).toBeGreaterThan(60);
  expect(game.errors).toEqual([]);
});

test('orc camps: the way to Grukk is the war gate, then Morg Ironjaw, then the door; his death empties the Scar', async ({ game }) => {
  const { page } = game;
  await setup(page);
  const res = await page.evaluate(async () => {
    const g = window.__game, o = (window as any).orc, out: Record<string, any> = {}, f = g.worldFlags;
    const { CRYPT } = await import('/src/world/terrainHeight.ts' as string);
    const crypt = g.world.crypt, enter = g.realm.overworldInteractables.find((i: any) => i.pos === crypt.door);
    // Walk at the shut gate: it holds. Force it, and walk through.
    const walk = (n: number) => { for (let k = 0; k < n; k++) { g.player.vel.z = -5; g.player.vel.x = 0; g.stepSim(1); } return +(g.player.pos.z - CRYPT.y).toFixed(1); };
    o.put(CRYPT.x, CRYPT.y + 49);
    g.stepSim(20);
    out.shut = walk(150);
    out.gate = o.use(/gate/i);
    g.stepSim(60);
    out.flag = f['orcs:gate'];
    out.through = walk(150);
    out.label = enter.label();
    enter.action();
    await new Promise((r) => setTimeout(r, 300));
    out.kept = g.realm.mode;
    out.bar = crypt.barred;
    const court = o.camp('court');
    await o.fill();
    out.court = court.orcs.length;
    g.stepSim(60);
    out.alarmed = court.orcs.filter((q: any) => q.alerted).length;
    o.slay(court.orcs.filter((q: any) => q.kind === 'scarWarden'));
    g.stepSim(3);
    out.door = [enter.label(), crypt.barred, f['orcs:broken:court'] ?? null];
    o.slay(court.orcs);
    out.taken = typeof f['orcs:broken:court'];
    // The stair can be climbed to the door.
    o.put(CRYPT.x, CRYPT.y + 17);
    walk(340);
    out.terrace = [+(g.player.pos.y - 28).toFixed(1), g.player.pos.distanceTo(crypt.door) < 3.2, g.player.pos.toArray().map((v: number) => +v.toFixed(1)), crypt.door.toArray()];
    g.realm.progress.bossDead = true;
    g.stepSim(5);
    out.over = [f['orcs:over'], crypt.held, g.orcCamps.strength, Object.values(g.orcCamps.stats()).reduce((a: any, b: any) => a + b, 0)];
    o.put(-212, -340);
    g.stepSim(60);
    out.coombe = g.orcCamps.stats().coombe;
    return out;
  });
  console.log(JSON.stringify(res));
  expect(res.shut).toBeGreaterThan(44);
  expect(res).toMatchObject({ gate: 'Force the war gate', flag: true, label: 'Barred from outside', kept: 'overworld', bar: true, court: 7, door: ['Enter the crypt', false, null], taken: 'number', over: [true, false, 0, 0], coombe: 0 });
  expect(res.through).toBeLessThan(41);
  expect(res.alarmed).toBeGreaterThan(3);
  expect(res.terrace[0]).toBeGreaterThan(3.9);
  expect(res.terrace[1]).toBe(true);
  expect(game.errors).toEqual([]);
});

test('orc raids: a party comes down for the ricks, burns one if let, is paid for if stopped, and shrinks with the camps', async ({ game }) => {
  const { page } = game;
  await setup(page);
  const res = await page.evaluate(async () => {
    const g = window.__game, o = (window as any).orc, out: Record<string, any> = {}, f = g.worldFlags, raids = g.orcRaids;
    g.time.hour = 22;
    o.put(60, -110);
    out.start = raids.raid();
    out.band = raids.stats().band;
    out.twice = raids.raid();
    for (let k = 0; k < 90 && !raids.stats().burning; k++) g.stepSim(60);
    out.burning = raids.stats().burning;
    for (let k = 0; k < 90 && raids.active; k++) g.stepSim(60);
    out.left = raids.active;
    out.burnt = raids.stats().burnt;
    out.beatenBefore = f['orcs:raidsBeaten'] ?? 0;
    g.time.day += 5;
    g.stepSim(60);
    out.rebuilt = raids.stats().burnt;
    for (const id of ['coombe', 'gap', 'dip', 'toll', 'den', 'hanger', 'downs']) f['orcs:broken:' + id] = g.time.day + g.time.hour / 24;
    raids.raid();
    out.fewer = raids.stats().band;
    const gold = g.player.prog.gold;
    o.slay(raids.band.map((b: any) => b.o));
    g.stepSim(300);
    out.beaten = [f['orcs:raidsBeaten'], raids.active, g.player.prog.gold - gold];
    g.realm.progress.bossDead = true;
    g.stepSim(40);
    out.over = raids.raid();
    return out;
  });
  console.log(JSON.stringify(res));
  expect(res).toMatchObject({ start: true, band: 4, twice: false, left: false, beatenBefore: 0, rebuilt: 0, fewer: 2, over: false });
  expect(res.burning).toBeGreaterThan(0);
  expect(res.burnt).toBeGreaterThan(0);
  expect(res.beaten[0]).toBe(1);
  expect(res.beaten[1]).toBe(false);
  expect(res.beaten[2]).toBeGreaterThanOrEqual(100);
  expect(game.errors).toEqual([]);
});

test('orc war-bands of the wilds: the same orcs as the camps, on the move together, and all of them come when one sees you', async ({ game }) => {
  const { page } = game;
  await setup(page);
  const res = await page.evaluate(async () => {
    const g = window.__game, o = (window as any).orc, T = g.THREE, R = g.wilds.roamers;
    const { OrcMob } = await import('/src/enemies/orcMob.ts' as string);
    const { heightAt } = await import('/src/world/terrainHeight.ts' as string);
    // Open fields under the capital, in the Dark Marches.
    const at = new T.Vector3(-2040, heightAt(-2040, -360), -360);
    g.time.hour = 12;
    R.clear();
    o.put(at.x + 70, at.z);
    R.enabled = true;
    R.timer = 1e9; // (nothing else turns up)
    R.force(at, 'orc war-band');
    g.player.invulnerable = true; // (they would have killed him before the last had turned round)
    const grp = R.groups[0], orcs = grp.members.map((m: any) => m.t).filter((t: any) => t.kind.startsWith('wildOrc'));
    await Promise.all(orcs.map((q: any) => q.ready));
    const from = orcs.map((q: any) => q.position.clone());
    grp.restT = 0;
    g.stepSim(60 * 14);
    const walked = orcs.map((q: any) => q.position.distanceTo(from[orcs.indexOf(q)]));
    const quiet = orcs.every((q: any) => !q.alerted);
    const lift = orcs.map((q: any) => q.position.y - heightAt(q.position.x, q.position.z));
    const q = orcs[0], f = new T.Vector3(Math.sin(q.yaw), 0, Math.cos(q.yaw));
    o.put(q.position.x + f.x * 7, q.position.z + f.z * 7);
    g.stepSim(60 * 4);
    const out = { mine: orcs.every((k: any) => k instanceof OrcMob && k.body?.kind === 'orc'), n: orcs.length, hp: orcs.map((k: any) => k.maxHp), names: orcs.map((k: any) => k.name), walked, quiet, lift, up: orcs.filter((k: any) => k.alerted).length };
    o.slay(orcs);
    g.stepSim(60 * 5);
    return { ...out, left: R.groups.flatMap((k: any) => k.members).filter((m: any) => m.t.kind.startsWith('wildOrc')).length };
  });
  console.log(JSON.stringify(res));
  expect(res.mine).toBe(true);
  expect(res.n).toBeGreaterThan(1);
  expect(Math.min(...res.hp)).toBeGreaterThan(300);
  expect(res.quiet).toBe(true);
  expect(Math.min(...res.walked)).toBeGreaterThan(4);
  for (const l of res.lift) expect(Math.abs(l)).toBeLessThan(0.8);
  expect(res.up).toBe(res.n);
  expect(res.left).toBe(0);
  expect(game.errors).toEqual([]);
});

test('the country round the Glen: its wolves wear the wolf model, and an orc from the camps watches from the north-west', async ({ game }) => {
  const { page } = game;
  await setup(page);
  const res = await page.evaluate(async () => {
    const g = window.__game, o = (window as any).orc, T = g.THREE, R = g.wilds.roamers, B = g.slimes;
    const { OrcMob } = await import('/src/enemies/orcMob.ts' as string);
    const { WolfVisual } = await import('/src/creatures/wolf/visual.ts' as string);
    const { heightAt } = await import('/src/world/terrainHeight.ts' as string);
    g.player.invulnerable = true;
    // The lookout.
    o.put(-330, -205 + 60);
    B.enabled = true;
    g.stepSim(60 * 6);
    const s = B.scout;
    await s?.ready;
    const scout = { mine: s instanceof OrcMob && s.body?.kind === 'orc', quiet: s && !s.alerted, lift: s ? s.position.y - heightAt(s.position.x, s.position.z) : 9 };
    if (s) o.slay([s]);
    g.stepSim(60 * 8);
    const gone = B.scout === null;
    B.enabled = false;
    // One of each wolf that lives out there.
    const at = new T.Vector3(-2040, heightAt(-2040, -360), -360);
    o.put(at.x + 60, at.z);
    B.clear();
    R.clear();
    R.enabled = true;
    R.timer = 1e9;
    const wolves: any[] = [B.spawn('green', at.x, at.z), B.spawn('dire', at.x + 8, at.z)];
    R.force(at.clone().add(new T.Vector3(0, 0, 14)), 'wolves');
    wolves.push(...R.groups.flatMap((k: any) => k.members.map((m: any) => m.t)).filter((t: any) => t.kind.startsWith('wildWolf')));
    await Promise.all(wolves.map((w) => w.ready));
    g.stepSim(60 * 2);
    const seen = wolves.map((w) => ({ kind: w.kind, mine: w.wolf?.visual instanceof WolfVisual, shown: !!w.wolf?.visual.root.visible && w.wolf.visual.root.position.distanceTo(w.position) < 0.3 }));
    o.slay(wolves);
    g.stepSim(60 * 8);
    return { scout, gone, seen, left: wolves.filter((w) => w.wolf.visual.root.parent).length };
  });
  console.log(JSON.stringify(res));
  expect(res.scout.mine).toBe(true);
  expect(res.scout.quiet).toBe(true);
  expect(Math.abs(res.scout.lift)).toBeLessThan(0.8);
  expect(res.gone).toBe(true);
  expect(res.seen.length).toBeGreaterThan(3);
  for (const w of res.seen) expect(w, w.kind).toMatchObject({ mine: true, shown: true });
  expect(res.left).toBe(0);
  expect(game.errors).toEqual([]);
});

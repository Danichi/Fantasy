import { test, expect } from './fixtures';

// The main story (src/story): the opening, Act I end to end, the Sunwheel
// network, the champions of the ages and the Powers & Champions page, Act II
// and Act III part one. Scenes run in fast mode (no waiting) and choices are
// answered by `director.autoChoice`.

const HELPERS = `(() => {
  const g = window.__game, q = g.quests, T = g.THREE, S = g.story;
  // (Software rendering is slow: an idle player would be cut down mid-test. Scenes lift
  // invulnerability when they end, so tick() puts it back every step.)
  g.player.invulnerable = true;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const tick = async (n = 10) => { for (let i = 0; i < n; i++) { g.player.invulnerable = true; g.player.hp = Math.max(g.player.hp, g.player.maxHp * 0.5); g.stepSim(1); g.mainStory.frame(0.05); await sleep(15); } };
  const settle = async (ms = 4000) => { const end = Date.now() + ms; while (Date.now() < end) { await tick(4); if (!S.director.active) { await tick(4); if (!S.director.active) return; } } };
  const kill = async () => { for (let i = 0; i < 60 && S.foes.some((f) => f.alive && !f.risen); i++) await tick(4); for (const f of S.foes) if (f.alive) f.takeHit({ damage: 99999, poise: 0, dir: new T.Vector3(1, 0, 0), at: f.center.clone(), crit: false, source: 'melee' }); };
  const talk = (npc) => { const o = q.options(npc, () => {}, () => {}).find((o) => !o.label.startsWith('❗')); if (o) o.run(); return !!o; };
  const tp = async (x, z) => { const { heightAt } = await import('/src/world/terrainHeight.ts'); g.player.teleport(new T.Vector3(x, heightAt(x, z) + 0.4, z)); await tick(6); };
  const wheel = (id) => g.mainStory.wheels().find((w) => w.id === id);
  const rite = (id) => { const n = wheel(id) ?? { id, name: id, pos: g.player.pos.clone(), kind: 'ruin' }; for (const r of S.rites.values()) { const o = r(n); if (o) { o.run(); return o.label; } } return null; };
  const say = (npc) => { const o = S.optionsFor(npc)[0]; if (o) o.run(); return o?.label ?? null; };
  /** A decision in conversation (a 'choose' objective): open it, then take answer \`pick\`. */
  const choose = (npc, pick) => { let opts = []; const o = q.options(npc, (_t, os) => { opts = os; }, () => {}).find((o) => !o.label.startsWith('❗')); if (!o) return false; o.run(); const c = opts[pick]; if (c) c.run(); return !!c; };
  const stage = (id) => (q.state[id] ? q.state[id].status + '@' + q.state[id].stage : 'none');
  /** Take up the next chapter someone puts to you (their ❗ offer, then yes). */
  const take = (npc) => { let opts = []; const o = q.options(npc, (_t, os) => { opts = os; }, () => {}).find((o) => o.label.startsWith('❗')); if (!o) return false; o.run(); if (opts[0]) opts[0].run(); return true; };
  return { g, q, T, S, sleep, tick, settle, kill, talk, tp, wheel, rite, say, stage, choose, take };
})()`;

test('the opening: you fall into the wheat, the Dark comes, Kaela and Brannoc come over the wall, and Maud takes you in', async ({ game }) => {
  test.setTimeout(300_000);
  const { page, errors } = game;
  const res = await page.evaluate(async (src) => {
    const h = eval(src), { g, q, S } = h;
    // tick() owns simulation and story frames in this test. A slow software
    // render must not run a second batch of steps between its wave snapshots.
    g.pause(true);
    g.sleep(true);
    q.state = {};
    S.reset();
    q.accept('mq-fall');
    await h.settle();
    const fight = { pos: [g.player.pos.x, g.player.pos.z].map(Math.round), foes: S.foes.length, at: Math.hypot(g.player.pos.x - 14, g.player.pos.z - 168) < 8, dark: S.darkness };
    // Fall in the fight: it clears, and plays again (here, at once: the test player never died).
    S.playerFell();
    await h.tick(1);
    for (let i = 0; i < 20 && (!S.foes.length || S.director.active); i++) { await h.settle(); await h.tick(2); }
    const fell = { again: S.foes.length, at: Math.hypot(g.player.pos.x - 14, g.player.pos.z - 168) < 8 };
    await h.kill();
    await h.tick(20);
    const second = { allies: S.allies.length, wave: S.flags.fallWave, foes: S.foes.length };
    await h.kill();
    await h.tick(20);
    await h.settle();
    const morning = { stage: h.stage('mq-fall'), nearMaud: Math.hypot(g.player.pos.x - 10, g.player.pos.z + 10) < 12, allies: S.allies.length };
    h.talk('maud');
    await h.tick(4);
    // (Maud puts the next chapter to you; it doesn't start by itself.)
    const offered = h.stage('mq-stranger');
    h.take('maud');
    g.sleep(false);
    g.pause(false);
    return { fight, fell, second, morning, offered, after: [h.stage('mq-fall'), h.stage('mq-stranger')], log: S.state.log.length };
  }, HELPERS);
  expect(res.fight.foes).toBe(3);
  expect(res.fight.at, String(res.fight.pos)).toBe(true);
  expect(res.fell).toEqual({ again: 3, at: true });
  expect(res.second.allies).toBe(2);
  expect(res.second.wave).toBe(2); // (the allies may already have cut some down)
  expect(res.second.foes).toBeGreaterThanOrEqual(1);
  expect(res.morning.stage).toBe('active@1');
  expect(res.morning.nearMaud).toBe(true);
  expect(res.morning.allies).toBe(0);
  expect(res.offered).toBe('none');
  expect(res.after).toEqual(['done@1', 'active@0']);
  expect(res.log).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Act I: trust, the wheel wakes and carries you, the crypt and the Wheelbreaker, the Dark mirror, and the Night of Bells', async ({ game }) => {
  test.setTimeout(480_000);
  const { page, errors } = game;
  const res = await page.evaluate(async (src) => {
    const h = eval(src), { g, q, S, T } = h;
    g.director = S.director;
    S.director.autoChoice = 1; // ask Malric about the fourth
    const out: Record<string, unknown> = {};
    // (A test game's reset empties the journal: start where a new game is after the fall.)
    q.state = { 'mq-fall': { status: 'done', stage: 1, progress: [] } };
    S.reset();
    q.accept('mq-stranger');
    // ---- A Stranger: two of the Glen's troubles, Maud, Orren, the waystone.
    q.signal('glen-trust'); q.signal('glen-trust');
    h.talk('maud'); h.talk('magus');
    out.beforeWake = { awake: S.wheelAwake, stage: h.stage('mq-stranger') };
    await h.tp(126, -10);
    out.riteLabel = h.rite('glen');
    await h.settle();
    out.afterWake = { awake: S.wheelAwake, crypt: h.stage('mq-crypt'), stranger: h.stage('mq-stranger') };
    // Back to Orren with what the wheel said; then Maud has the next chapter (and the tracker says so).
    h.talk('magus');
    out.reported = { stranger: h.stage('mq-stranger'), lead: q.leads().map((l) => l.npc), crypt: h.stage('mq-crypt') };
    out.tookCrypt = h.take('maud') && h.stage('mq-crypt');
    // Travel: attune Millbrook, then touch the east gate's wheel again.
    g.worldFlags['way:millbrook'] = true;
    S.wheel.touch(h.wheel('glen'));
    out.travelOpts = g.dialogue.options.map((o) => o.label);
    g.dialogue.options.find((o) => /Millbrook/.test(o.label)).run();
    await h.tick(4);
    out.atMillbrook = g.player.pos.distanceTo(new T.Vector3(600, 0, 104)) < 8;
    // ---- Lights on the Hill.
    h.talk('rook');
    // (The crypt stands under the Scar now; meet everyone on its forecourt.)
    const cz = g.crypt.door.z, cx = g.crypt.door.x;
    await h.tp(cx, cz + 11);
    await h.tick(10);
    out.wardens = S.allies.length;
    await h.settle();
    await h.kill();
    await h.tick(10);
    out.door = h.stage('mq-crypt');
    g.realm.progress.bossDead = true;
    for (let i = 0; i < 20 && h.stage('mq-crypt') !== 'active@3'; i++) { g.mainQuest?.update?.(1); await h.tick(4); }
    await h.tp(cx, cz + 6);
    await h.tick(10);
    await h.settle();
    const m = S.champions.find((c) => c.def.id === 'malric');
    out.malric = m ? { age: m.def.age, hp: m.maxHp, floor: m.floor, overwhelm: m.overwhelm } : null;
    // (A blow barely marks him now: the fight ends when he has made his point.)
    if (m) m.onShown?.();
    await h.settle();
    out.malricChoice = S.flags.malricChoice;
    out.clues = [...S.state.clues];
    h.talk('maud');
    out.crypt = h.stage('mq-crypt');
    // Maud sends you to Orren; the Dead Wood is his to put to you.
    h.take('magus');
    // ---- The Dead Wood.
    out.ringRite = h.rite('ring');
    await h.settle();
    q.signal('gravewood-cleared');
    await h.tick(4);
    out.mirrorRite = h.rite('gravewood');
    await h.settle();
    out.mirrorFoes = S.foes.length;
    await h.kill();
    await h.tick(10);
    await h.settle();
    h.talk('magus');
    out.gravewood = h.stage('mq-gravewood');
    out.bellsLead = q.leads().some((l) => l.npc === 'brannoc');
    h.take('brannoc');
    out.bells = h.stage('mq-bells');
    // ---- The Night of Bells.
    h.talk('brannoc');
    // A day of preparation: spears for the militia, fire for the walls.
    q.setFlag('mq-bells', 'bells:spears');
    q.setFlag('mq-bells', 'bells:fire');
    g.time.hour = 22;
    for (let i = 0; i < 10 && h.stage('mq-bells') !== 'active@1'; i++) { q.update(1, g.player.pos); await h.tick(2); }
    await h.tp(10, 40);
    await h.settle();
    out.siege = { raid: g.raids.state, allies: S.allies.length, prep: { ...g.raids.prep }, militia: S.allies.filter((x) => /with a Spear/.test(x.name)).length };
    g.raids.state = 'done';
    S.flags.bellsT = 60; // (the night has gone on long enough)
    for (let i = 0; i < 40 && h.stage('mq-bells') !== 'active@2'; i++) await h.tick(4);
    await h.settle();
    h.talk('brannoc');
    const roadBefore = h.stage('road-to-port');
    h.take('maud');
    out.after = { bells: h.stage('mq-bells'), roadBefore, road: h.stage('road-to-port') };
    out.log = S.state.log.length;
    return out;
  }, HELPERS);
  expect(res.beforeWake).toEqual({ awake: false, stage: 'active@3' });
  expect(res.riteLabel).toContain('hand');
  expect(res.afterWake).toEqual({ awake: true, crypt: 'none', stranger: 'active@4' });
  expect(res.reported).toMatchObject({ stranger: 'done@4', crypt: 'none' });
  expect(res.reported.lead).toContain('maud'); // Parallel regional chapters can offer leads too.
  expect(res.tookCrypt).toBe('active@0');
  expect(res.travelOpts.some((o: string) => /Millbrook/.test(o))).toBe(true);
  expect(res.atMillbrook).toBe(true);
  expect(res.wardens).toBe(3);
  expect(res.door).toBe('active@2');
  expect(res.malric).toEqual({ age: 4, hp: 3750, floor: 0.3, overwhelm: true });
  expect(res.malricChoice).toBe('ask');
  expect(res.clues).toEqual(expect.arrayContaining(['malricIron', 'malricEye']));
  expect(res.crypt).toBe('done@4');
  expect(res.ringRite).toContain('wheel');
  expect(res.mirrorRite).toContain('Dark');
  expect(res.mirrorFoes).toBe(6);
  expect(res.gravewood).toBe('done@3');
  expect(res.bellsLead).toBe(true);
  expect(res.bells).toBe('active@0');
  expect(res.siege.allies).toBeGreaterThanOrEqual(2);
  expect(res.siege.militia).toBe(2);
  expect(res.siege.prep).toEqual({ fewer: 0.25, watchHp: 1, watchPower: 1.35 });
  expect(res.after).toEqual({ bells: 'done@2', roadBefore: 'none', road: 'active@0' });
  expect(res.log).toBeGreaterThanOrEqual(5);
  expect(errors).toEqual([]);
});

test('champions of the ages: each older age is far stronger, the First is all but untouchable; you can read who serves whom', async ({ game }) => {
  const { page, errors } = game;
  const res = await page.evaluate(async (src) => {
    const h = eval(src), { g, S, T } = h;
    const { AGE_STATS, CHAMPIONS } = await import('/src/story/champions.ts');
    const ages = [5, 4, 3, 2, 1].map((a) => AGE_STATS[a]);
    const ws = S.champion('wheelShield', g.player.pos.clone().add(new T.Vector3(30, 0, 0)), { intro: false });
    const before = ws.hp;
    ws.takeHit({ damage: 500, poise: 400, dir: new T.Vector3(1, 0, 0), at: ws.center.clone(), crit: false, source: 'melee' });
    const firstAge = { lost: before - ws.hp, max: ws.maxHp };
    S.clearFight();
    // Master Veyr (whom Dorian writes to): two clues, a wrong name, then the right one.
    S.state.clue('veyrStyle');
    S.state.clue('veyrLetters');
    const codex = S.state.codex();
    const wrong = S.state.nameAs('veyr', 'ironBelow');
    const right = S.state.nameAs('veyr', 'dragonKing');
    // The census of the ages, once Mell has told you how the Game is counted.
    const count = (html: string) => [...html.matchAll(/(\d) of 7 still walk/g)].map((m) => Number(m[1]));
    const unread = { census: count(codex).length, powers: (codex.match(/class="codex-power"/g) ?? []).length };
    S.flags.censusKnown = true;
    S.state.meet('malric');
    const census = count(S.state.codex());
    S.state.slay('hesk');
    const afterHesk = count(S.state.codex());
    const chips = (S.state.codex().match(/class="unknown"/g) ?? []).length;
    return {
      hp: ages.map((s) => s.hp), dmg: ages.map((s) => s.dmg), poise: ages.map((s) => s.poiseK),
      firstAge, wrong, right, patron: S.state.patronOf('veyr'), naming: /data-name="veyr"/.test(codex),
      unread, census, afterHesk, chips, dorianIsChampion: 'dorian' in CHAMPIONS, ages: Object.values(CHAMPIONS).map((c) => c.age),
    };
  }, HELPERS);
  for (let i = 1; i < 5; i++) {
    expect(res.hp[i]).toBeGreaterThan(res.hp[i - 1] * 2);
    expect(res.dmg[i]).toBeGreaterThan(res.dmg[i - 1]);
    expect(res.poise[i]).toBeLessThan(res.poise[i - 1]);
  }
  expect(res.firstAge.max).toBeGreaterThanOrEqual(60000);
  expect(res.firstAge.lost).toBeLessThan(res.firstAge.max * 0.01);
  expect(res.naming).toBe(true);
  expect(res.wrong).toBe(false);
  expect(res.right).toBe(true);
  expect(res.patron).toBe('dragonKing');
  expect(res.unread).toEqual({ census: 0, powers: 7 });
  expect(res.census).toEqual([2, 3, 4, 5, 7]); // fewer from every older age
  expect(res.afterHesk).toEqual([2, 3, 4, 4, 7]);
  expect(res.chips).toBeGreaterThan(10); // most of them are still unknown to you
  expect(res.dorianIsChampion).toBe(false);
  expect([...new Set(res.ages)].sort()).toEqual([1, 2, 3, 4]); // (no Fifth Age champion to meet yet: they are in their masters' halls)
  expect(errors).toEqual([]);
});

test('Act II and Act III part one: the index, Dorian, the ledger, the Feast, the Wheelbreaker, the four, and the First Age', async ({ game }) => {
  test.setTimeout(480_000);
  const { page, errors } = game;
  const res = await page.evaluate(async (src) => {
    const h = eval(src), { g, q, S, T } = h;
    const out: Record<string, unknown> = {};
    const done = (id) => (q.state[id] = { status: 'done', stage: 0, progress: [] });
    for (const id of ['mq-fall', 'mq-stranger', 'mq-crypt', 'mq-gravewood', 'mq-bells', 'road-to-port', 'academy-trial', 'academy-lessons', 'academy-rival', 'academy-oath', 'crown-summons']) done(id);
    // The index.
    q.accept('mq-archive');
    out.archiveSay = h.say('mell');
    await h.settle();
    h.talk('mell');
    out.archive = { stage: h.stage('mq-archive'), met: ['elin', 'oswald', 'hallam', 'tobin'].every((id) => S.state.met.has(id)) };
    out.census = S.flags.censusKnown;
    // Dorian, claw-sworn: he writes to Master Veyr.
    S.state.clue('veyrStyle');
    q.accept('mq-dorian');
    g.time.hour = 12;
    for (let i = 0; i < 6; i++) { q.update(1, g.player.pos); await h.tick(2); }
    h.say('dorian');
    await h.settle();
    S.state.nameAs('veyr', 'dragonKing');
    S.director.autoChoice = 0;
    h.say('dorian');
    await h.settle();
    h.talk('mell');
    out.dorian = { stage: h.stage('mq-dorian'), flag: S.flags.dorian };
    // The ledger (accepted when the Oldest Prayer is done).
    q.accept('oldest-prayer');
    q.state['oldest-prayer'] = { status: 'active', stage: 2, progress: [0] };
    h.talk('king');
    h.take('king');
    out.ledger0 = h.stage('mq-ledger');
    h.talk('twig');
    S.director.autoChoice = 1;
    h.say('chancellor');
    await h.settle();
    // Tell the King, and spare the Chancellor (the story remembers).
    out.vaun = h.choose('king', 0) && q.flag('mq-ledger', 'vaun');
    h.take('king');
    out.ledger = { stage: h.stage('mq-ledger'), feast: h.stage('mq-feast'), clue: S.state.clues.has('heskLedger') };
    // The Feast: shield the King.
    g.time.hour = 20;
    for (let i = 0; i < 6; i++) { q.update(1, g.player.pos); await h.tick(2); }
    const { PALACE } = await import('/src/world/capitalCity.ts');
    S.director.autoChoice = 0;
    await h.tp(PALACE[0] + 46, PALACE[1] + 8);
    await h.tick(10);
    await h.settle();
    for (let i = 0; i < 20 && h.stage('mq-feast') !== 'active@2'; i++) await h.tick(4);
    h.talk('king');
    h.take('king');
    out.feast = { stage: h.stage('mq-feast'), choice: S.flags.feast, varro: S.state.met.has('varro'), clue: S.state.clues.has('heskIron'), slain: S.state.slain.has('hesk') };
    // The Wheelbreaker at dawn.
    g.time.hour = 6;
    for (let i = 0; i < 6; i++) { q.update(1, g.player.pos); await h.tick(2); }
    const { PLAZA } = await import('/src/world/capitalCity.ts');
    await h.tp(PLAZA[0], PLAZA[1] + 4);
    await h.tick(10);
    await h.settle();
    const m = S.champions.find((c) => c.def.id === 'malric');
    if (m) m.takeHit({ damage: m.maxHp, poise: 0, dir: new T.Vector3(1, 0, 0), at: m.center.clone(), crit: false, source: 'melee' });
    await h.settle();
    h.talk('king');
    h.take('librarian');
    out.duel = { stage: h.stage('mq-wheelbreaker'), box: g.player.equip.items.some((i) => i.def.id === 'blackIronBox'), four: h.stage('mq-four') };
    // The four.
    g.sites.state.championCamp2 = { k: { read: true } };
    g.bosses.state.rustKnight = { kills: 1 };
    g.realm.progress.kit = { ...(g.realm.progress.kit ?? {}), hollowRidge: { ...(g.realm.progress.kit?.hollowRidge ?? {}), boss: true } };
    h.talk('ingrid'); h.talk('corvin');
    await h.tick(20);
    await h.settle();
    const { HARROW_FORD } = await import('/src/story/act3.ts');
    await h.tp(HARROW_FORD.x + 2, HARROW_FORD.z);
    h.rite('harrow');
    await h.settle();
    await h.tick(10);
    out.spokes = g.player.equip.items.filter((i) => i.def.id === 'sunwheelSpoke').reduce((n, i) => n + i.qty, 0);
    out.fourStage = h.stage('mq-four');
    h.talk('librarian');
    out.turning = h.stage('mq-turning');
    // The turning, and the First Age.
    out.turnLabel = h.rite('ring');
    await h.settle();
    const ws = S.champions.find((c) => c.def.id === 'wheelShield');
    out.wheelShield = ws ? { age: ws.def.age } : null;
    S.flags.turningT = 40;
    await h.tick(10);
    await h.settle();
    for (let i = 0; i < 20 && h.stage('mq-turning') !== 'active@1'; i++) await h.tick(4);
    out.ysra = S.state.met.has('ysra');
    h.talk('maud');
    out.end = h.stage('mq-turning');
    out.alive = !g.player.dead;
    return out;
  }, HELPERS);
  expect(res.archiveSay).toContain('index');
  expect(res.archive).toEqual({ stage: 'done@1', met: true });
  expect(res.census).toBe(true);
  expect(res.dorian).toEqual({ stage: 'done@4', flag: 'friend' });
  expect(res.ledger0).toBe('active@0');
  expect(res.ledger).toEqual({ stage: 'done@2', feast: 'active@0', clue: true });
  expect(res.vaun).toBe('mercy');
  expect(res.feast).toEqual({ stage: 'done@2', choice: 'shield', varro: true, clue: true, slain: true });
  expect(res.duel).toEqual({ stage: 'done@2', box: true, four: 'active@0' });
  expect(res.spokes).toBe(4);
  expect(res.fourStage).toBe('active@1');
  expect(res.turning).toBe('active@0');
  expect(res.turnLabel).toContain('five spokes');
  expect(res.wheelShield).toEqual({ age: 1 });
  expect(res.ysra).toBe(true);
  expect(res.end).toBe('done@1');
  expect(res.alive).toBe(true);
  expect(errors).toEqual([]);
});

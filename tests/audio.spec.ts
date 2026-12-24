import { test, expect } from './fixtures';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Sound (src/audio). Tests run with the engine off, but it still counts what it
// is asked to play (audio.heard), so what makes a noise can be checked in silence.

const ROOT = process.cwd();
const bank = JSON.parse(readFileSync(join(ROOT, 'src/audio/bank.json'), 'utf8')) as { sfx: Record<string, number[]>; beds: Record<string, number>; music: Record<string, number> };
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));

test('every recording the game can ask for is there, and none is there for nothing', () => {
  const dir = join(ROOT, 'public/assets/audio'), wanted = new Set<string>();
  for (const [k, takes] of Object.entries(bank.sfx)) {
    const [g, n] = k.split('.');
    takes.forEach((_, i) => wanted.add(join(dir, 'sfx', g, `${n ?? g}-${i + 1}.ogg`)));
  }
  for (const k of Object.keys(bank.beds)) wanted.add(join(dir, 'beds', `${k}.ogg`));
  for (const k of Object.keys(bank.music)) wanted.add(join(dir, 'music', `${k}.ogg`));
  expect([...wanted].filter((f) => !existsSync(f))).toEqual([]);
  expect(walk(dir).filter((f) => f.endsWith('.ogg') && !wanted.has(f))).toEqual([]);
  // The desktop app has to be able to hand them over (electron/main.cjs).
  const main = readFileSync(join(ROOT, 'electron/main.cjs'), 'utf8');
  expect(main).toMatch(/stream: true/);
  expect(main).toMatch(/'\.ogg': 'audio\/ogg'/);
});

test('blows, guards, steps, spells, finds and deaths are all heard', async ({ game }) => {
  const res = await game.page.evaluate(async () => {
    const g = window.__game, { audio } = await import('/src/audio/engine.ts' as string), { events } = await import('/src/core/events.ts' as string);
    const at = g.player.pos.clone(), orc = { kind: 'orc', id: 9e6, maxHp: 85, center: at, position: at, alive: true };
    const hears = (fire: () => void) => {
      const was = { ...audio.heard };
      fire();
      return Object.keys(audio.heard).filter((k) => audio.heard[k] > (was[k] ?? 0));
    };
    const strike = (armour: string, more = {}) => hears(() => events.emit('strike', { target: orc, at, damage: 9, crit: false, react: 'none', broke: false, armour, type: 'slash', heavy: false, typeMult: 1, killed: false, ...more } as any));
    return {
      swing: hears(() => events.emit('swing', { heavy: true })),
      flesh: strike('flesh'), plate: strike('plate'), bone: strike('bone', { heavy: true }), slime: strike('slime'), fire: strike('flesh', { type: 'fire' }),
      parry: hears(() => events.emit('parrySuccess', { at } as any)),
      block: hears(() => events.emit('blockImpact', { at, guardBroken: false } as any)),
      broken: hears(() => events.emit('blockImpact', { at, guardBroken: true } as any)),
      step: hears(() => events.emit('footstep', { at } as any)),
      roll: hears(() => events.emit('moved', { kind: 'roll' })),
      spell: hears(() => events.emit('spellCast', { spell: 'fireball', at } as any)),
      gold: hears(() => events.emit('pickup', { kind: 'gold', at } as any)),
      level: hears(() => events.emit('levelUp', { level: 2 } as any)),
      orcDies: hears(() => events.emit('enemyDied', { at, enemyId: 9e6, kind: 'orc' })),
      grukkDies: hears(() => events.emit('enemyDied', { at, enemyId: 9e6 + 1, kind: 'grukk' })),
      wolfDies: hears(() => events.emit('enemyDied', { at, enemyId: 9e6 + 2, kind: 'wolf' })),
    };
  });
  const has = (list: string[], re: RegExp) => expect(list.some((k) => re.test(k)), `${re} in ${list}`).toBe(true);
  has(res.swing, /^swing\./);
  has(res.flesh, /^hit\.flesh$/);
  has(res.flesh, /^hit\.cut$/);
  has(res.plate, /^hit\.armour$/);
  has(res.bone, /^hit\.bone$/);
  has(res.slime, /^hit\.slime$/);
  has(res.fire, /^fire\.hit$/);
  has(res.parry, /^guard\.perfect$/);
  has(res.block, /^guard\.(block|metal)$/);
  has(res.broken, /^guard\.break$/);
  has(res.step, /^step\./);
  has(res.roll, /^move\.roll$/);
  has(res.spell, /^fire\.cast$/);
  has(res.gold, /^coin$/);
  has(res.level, /^sting\.level$/);
  has(res.orcDies, /^orc\.die$/);
  has(res.grukkDies, /^warlord\.die$/);
  has(res.wolfDies, /^wolf\.die$/);
});

test('the world sounds like where you are, the music follows what happens, and the ground answers your feet', async ({ game }) => {
  const res = await game.page.evaluate(async () => {
    const T = window.__game.THREE, at = (p: string) => import(`/src/${p}.ts` as string);
    const [{ audio }, { WorldSound }, { moodOf, MOODS }, bank] = await Promise.all([at('audio/engine'), at('audio/world'), at('audio/score'), fetch('/src/audio/bank.json?raw').then((r) => r.text())]);
    const calm = { cloud: 0, rain: 0, snow: 0, fog: 0, wind: 0, storm: 0, heat: 0, wet: 0 }, far = { near: 0, x: 0, z: 0 };
    const here = { ear: { x: 0, y: 0, z: 0 }, right: { x: 1, z: 0 }, mode: 'overworld', biome: 'meadow', night: 0, hour: 12, weather: calm, woods: 0, height: 0, underwater: false, sea: far, river: far, wild: false, camp: false, dust: 0, rush: 0 };
    const ws = new WorldSound(), mix = (more: object) => (ws.mix({ ...here, ...more }), Object.fromEntries([...ws.levels].map(([k, v]: any) => [k, { ...v }])));
    const river = { near: 1, x: 10, z: 0 };
    audio.listen(here.ear, { x: 1, z: 0 });
    const day = mix({}), night = mix({ night: 1 }), bank1 = mix({ river }), wet = mix({ weather: { ...calm, rain: 1 } }), indoors = mix({ mode: 'interior', room: 'home', weather: { ...calm, rain: 1 }, river }), deep = mix({ mode: 'dungeon', river });
    audio.listen(here.ear, { x: -1, z: 0 });
    const turned = mix({ river });
    const going = { title: false, mode: 'overworld', country: 'wild', biome: 'meadow', night: 0, hour: 12, inTown: false, woods: 0, sea: 0, camp: false, feast: false, heat: 0, raid: false, boss: false, dead: false };
    const mood = (more: object) => moodOf({ ...going, ...more });
    const S = (window.__game as any).sound;
    return {
      day, night, bank1, wet, indoors, deep, turned,
      moods: [mood({}), mood({ night: 1 }), mood({ inTown: true, country: 'village' }), mood({ heat: 2 }), mood({ raid: true }), mood({ heat: 2, boss: true }), mood({ mode: 'dungeon' }), mood({ mode: 'dark' }), mood({ mode: 'interior', room: 'tavern' })],
      missing: Object.values(MOODS).flatMap((m: any) => (Array.isArray(m) ? m : m.pieces ?? [])).filter((p: any) => typeof p === 'string' && !bank.includes(`"${p}"`)),
      high: S.groundAt(new T.Vector3(40, 500, 40)), ground: S.groundAt(window.__game.player.pos),
    };
  });
  expect(res.day.birds.level).toBeGreaterThan(0.1);
  expect(res.day.crickets).toBeUndefined();
  expect(res.night.crickets.level).toBeGreaterThan(0.05);
  expect(res.night.birds).toBeUndefined();
  expect(res.bank1.river.level).toBeGreaterThan(0.2);
  expect(res.bank1.river.pan).toBeGreaterThan(0.5);
  expect(res.turned.river.pan).toBeLessThan(-0.5);
  expect(res.wet.rain.level).toBeGreaterThan(0.3);
  // Through the walls: rain on the roof, and the river faint and dull.
  expect(res.indoors.rain).toBeUndefined();
  expect(res.indoors.roof.level).toBeGreaterThan(0.2);
  expect(res.indoors.river.level).toBeLessThan(res.bank1.river.level * 0.4);
  expect(res.deep.river).toBeUndefined();
  expect(res.deep.crypt.level).toBeGreaterThan(0.1);
  expect(new Set(res.moods).size).toBe(res.moods.length);
  expect(res.missing).toEqual([]);
  expect(res.high).toBe('wood');
  expect(['grass', 'dirt', 'stone', 'mud', 'snow']).toContain(res.ground);
});

test('every kind of enemy in the game has a voice of its own kind', async ({ game }) => {
  const res = await game.page.evaluate(async () => {
    const { voiceOf } = await import('/src/audio/voices.ts' as string);
    return Object.fromEntries(['orc', 'grukk', 'wolf', 'boar', 'bat', 'spider', 'slime', 'goblin', 'skeleton', 'zombie', 'golem', 'troll', 'bandit', 'wraith', 'greyjaw', 'ratQueen', 'motherOoze'].map((k) => [k, voiceOf(k).die]));
  });
  expect(Object.values(res).every(Boolean)).toBe(true);
  expect(res).toMatchObject({ orc: 'orc.die', grukk: 'warlord.die', wolf: 'wolf.die', slime: 'slime.die', skeleton: 'bones.die', zombie: 'zombie.die', bat: 'bat.idle' });
});

test('the Sound page has a slider for each part of the mix, and it is remembered', async ({ game }) => {
  const res = await game.page.evaluate(async () => {
    const { soundInto } = await import('/src/ui/soundMenu.ts' as string), { audio } = await import('/src/audio/engine.ts' as string);
    const was = { ...audio.volumes }, el = document.createElement('div');
    soundInto(el);
    const sliders = [...el.querySelectorAll('input')], music = sliders[1];
    music.value = '25';
    music.dispatchEvent(new Event('input'));
    const got = { n: sliders.length, volume: audio.volumes.music, saved: JSON.parse(localStorage.getItem('audio') ?? '{}').music, shown: el.querySelectorAll('output')[1].textContent };
    for (const k in was) audio.setVolume(k, was[k as keyof typeof was]);
    localStorage.removeItem('audio');
    return got;
  });
  expect(res).toEqual({ n: 5, volume: 0.25, saved: 0.25, shown: '25%' });
});

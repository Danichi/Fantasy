// Every creature's voice and tread. Whatever the player can fight is in
// `targets` (combat/targets.ts), so one table gives each kind its sounds: what
// it mutters on its own, its cry as it winds up, how it takes a blow, how it
// dies, and its footsteps. Creatures with something special to say (a howl, a
// roar that turns a fight) play that themselves with audio.play.
import type * as THREE from 'three';
import { events } from '../core/events';
import { targets, type Target } from '../combat/targets';
import { audio, type SoundKey } from './engine';

interface Voice {
  /** said now and then: the sound, and about how often (s) */
  idle?: SoundKey;
  every?: number;
  /** on a wind-up, and how likely */
  attack?: SoundKey;
  shouts?: number;
  hurt?: SoundKey;
  die?: SoundKey;
  /** a second sound under the death (armour falling, bones scattering) */
  falls?: SoundKey;
  pitch?: number;
  /** its tread: metres between steps (none: it does not walk) */
  stride?: number;
  tread?: SoundKey | 'ground';
  heavy?: number;
}
const wolf: Voice = { idle: 'wolf.idle', every: 9, attack: 'wolf.attack', hurt: 'wolf.hurt', die: 'wolf.die', stride: 1.1, tread: 'ground', heavy: 0.45 };
const orc: Voice = { idle: 'orc.idle', every: 14, attack: 'orc.attack', shouts: 0.75, hurt: 'orc.hurt', die: 'orc.die', stride: 0.95, tread: 'ground', heavy: 1.2 };
const grukk: Voice = { idle: 'warlord.idle', every: 11, attack: 'warlord.attack', shouts: 0.85, hurt: 'warlord.hurt', die: 'warlord.die', falls: 'hit.ground', stride: 1.35, tread: 'ground', heavy: 2.4 };
const boar: Voice = { idle: 'boar.idle', every: 8, attack: 'boar.attack', hurt: 'boar.squeal', die: 'boar.squeal', stride: 0.8, tread: 'ground', heavy: 0.8 };
const bones: Voice = { idle: 'bones.idle', every: 10, attack: 'bones.attack', shouts: 0.6, hurt: 'bones.move', die: 'bones.die', stride: 0.85, tread: 'bones.move', heavy: 1 };
const dead: Voice = { idle: 'zombie.idle', every: 7, attack: 'zombie.attack', hurt: 'zombie.hurt', die: 'zombie.die', stride: 0.75, tread: 'ground', heavy: 0.8 };
const ghost: Voice = { idle: 'ghost.idle', every: 10, attack: 'ghost.attack', hurt: 'hit.ghost', die: 'ghost.die' };
const goblin: Voice = { idle: 'goblin.idle', every: 9, attack: 'goblin.attack', hurt: 'goblin.hurt', die: 'goblin.die', stride: 0.7, tread: 'ground', heavy: 0.6 };
const spider: Voice = { idle: 'spider.idle', every: 7, attack: 'spider.attack', hurt: 'spider.idle', die: 'spider.die' };
const slime: Voice = { attack: 'slime.attack', die: 'slime.die' };
const bandit: Voice = { attack: 'bandit.attack', shouts: 0.7, hurt: 'bandit.hurt', die: 'bandit.die', stride: 0.9, tread: 'ground', heavy: 0.9 };
const beast: Voice = { idle: 'beast.idle', every: 10, attack: 'beast.attack', hurt: 'beast.hurt', die: 'beast.die', stride: 1.1, tread: 'ground', heavy: 0.9 };
const giant: Voice = { idle: 'beast.idle', every: 9, attack: 'huge.attack', hurt: 'huge.hurt', die: 'huge.roar', falls: 'hit.ground', stride: 1.9, tread: 'hit.ground', heavy: 0.3, pitch: 0.85 };
const iron: Voice = { idle: 'chain', every: 12, attack: 'swing.heavy', die: 'break.stone', falls: 'gate.iron', stride: 0.95, tread: 'step.armour', heavy: 3 };
const stone: Voice = { attack: 'stone.move', hurt: 'stone.move', die: 'stone.die', stride: 1.8, tread: 'hit.ground', heavy: 0.4 };
const wood: Voice = { idle: 'creak.tree', every: 7, attack: 'creak.tree', hurt: 'break.wood', die: 'tree.fall', stride: 1.6, tread: 'hit.ground', heavy: 0.35 };
const silent: Voice = {};
const at = (v: Voice, pitch: number, more: Partial<Voice> = {}): Voice => ({ ...v, pitch, ...more });

/** First match wins; anything not listed goes by what it is made of. */
const KINDS: [RegExp, Voice][] = [
  [/^(dummy|flowerGirl|edric|post|dragon)$/, silent],
  [/^grukk$/, grukk],
  [/^(varga|ulgra|scarWarden|scarChief)$/, at(grukk, 1.08, { heavy: 1.8 })],
  [/orc$/i, orc],
  [/^greyjaw$|^greymane$|direwolf|^dire$/i, at(wolf, 0.76, { heavy: 0.9 })],
  [/wolf/i, wolf],
  [/^green$/, wolf],
  [/fox/i, at(wolf, 1.45, { heavy: 0.2 })],
  [/snaggletooth/, at(goblin, 0.85)],
  [/warboar|bristleback/i, at(boar, 0.72, { heavy: 1.6 })],
  [/boar/i, boar],
  [/ratqueen/i, { idle: 'rat.squeak', every: 5, attack: 'beast.attack', hurt: 'rat.squeak', die: 'beast.die', pitch: 0.62, stride: 1.2, tread: 'ground', heavy: 0.8 }],
  [/rat$/i, { idle: 'rat.squeak', every: 6, attack: 'rat.squeak', shouts: 0.4, hurt: 'rat.squeak', die: 'rat.squeak' }],
  [/^bat$/, { idle: 'bat.wing', every: 0.7, attack: 'bat.idle', hurt: 'bat.idle', die: 'bat.idle' }],
  [/spider|urchin/i, spider],
  [/crab|scrapshell|brinemaw/i, at(spider, 0.7)],
  [/motherooze/i, at(slime, 0.55, { idle: 'slime.move', every: 3, hurt: 'slime.attack' })],
  [/slime|ooze|jelly|^magma$|^cave$|^blue$/i, slime],
  [/goblin|scavenger/i, goblin],
  [/thornhorn|whitestag/i, at(beast, 0.8, { heavy: 1.4 })],
  [/stag/i, at(beast, 1.15)],
  [/aurochs/i, at(beast, 0.72, { heavy: 1.8 })],
  [/hollowthane|rustknight/i, at(iron, 0.85, { idle: 'moan.far', attack: 'zombie.attack', hurt: 'guard.metal' })],
  [/armour|tidewarden|starwarden/i, iron],
  [/skeleton|hanged/i, bones],
  [/coldhand|zombie|drowned|husk/i, dead],
  [/abomination/i, at(giant, 0.8)],
  [/hollowed|hollowknight/i, at(dead, 0.8, { falls: 'step.armour' })],
  [/wraith|wisp|spirit|hollow|gloam|shade|ghost/i, ghost],
  [/golem/i, stone],
  [/troll|delver|sawtooth/i, giant],
  [/gnarlbark|briar|elder$/i, wood],
  [/shark|ray|eel|angler|serpent/i, { attack: 'splash.big', die: 'splash.big', hurt: 'beast.hurt' }],
  [/guard|bandit|pirate|captain|ishara|vess/i, bandit],
];
export function voiceOf(kind: string, t?: Partial<Target>): Voice {
  for (const [re, v] of KINDS) if (re.test(kind)) return v;
  if (t?.person) return bandit;
  if (t?.armour === 'stone') return stone;
  if (t?.armour === 'wood') return wood;
  if (t?.armour === 'bone') return bones;
  if (t?.armour === 'slime') return slime;
  if (t?.armour === 'spirit') return ghost;
  return beast;
}

interface Heard { voice: Voice; idle: number; x: number; z: number; walked: number; lastHurt: number; size: number }

export class Voices {
  private known = new WeakMap<Target, Heard>();
  /** by id too: the dead are often gone from `targets` before their death is told */
  private byId = new Map<number, Heard>();
  private t = 0;
  /** how much of a fight you are in: 0 calm, past 1 the drums start (score.ts) */
  heat = 0;
  private clock = 0;

  /** `step`: play a footfall on whatever the ground is there. `mine`: summoned friends and the like say less. */
  constructor(private ear: () => THREE.Vector3, private step: (at: THREE.Vector3, weight: number) => void) {
    events.on('telegraph', ({ target }) => {
      const d = target.center.distanceTo(this.ear());
      if (d < 22) this.heat += target.boss ? 0.6 : target.maxHp > 150 ? 0.35 : 0.2;
      const v = this.hear(target).voice;
      if (v.attack && Math.random() < (v.shouts ?? 0.9)) this.say(target, v.attack);
    });
    events.on('strike', ({ target, killed, heavy, crit }) => {
      this.heat += target.maxHp > 150 ? 0.2 : 0.12;
      const h = this.hear(target);
      if (killed || !h.voice.hurt || this.clock - h.lastHurt < 0.45 || (!heavy && !crit && Math.random() < 0.35)) return;
      h.lastHurt = this.clock;
      this.say(target, h.voice.hurt, heavy || crit ? 1.1 : 0.85);
    });
    events.on('playerDamaged', () => (this.heat += 0.3));
    events.on('enemyDied', ({ at: p, enemyId, kind }) => {
      let size = 1, v: Voice | undefined;
      const known = this.byId.get(enemyId);
      if (known) (v = known.voice), (size = known.size), this.byId.delete(enemyId);
      v ??= voiceOf(kind);
      if (v.die) audio.play(v.die, { at: p, pitch: (v.pitch ?? 1) * size });
      if (v.falls) audio.play(v.falls, { at: p, delay: 0.7, vol: 0.8 });
    });
    events.on('slimeLand', ({ at: p, size }) => audio.play('slime.move', { at: p, pitch: 1.25 / Math.max(0.6, Math.sqrt(size)) }));
  }

  private say(t: Target, key: SoundKey, vol = 1) {
    const h = this.hear(t);
    audio.play(key, { at: t.center, vol, pitch: (h.voice.pitch ?? 1) * h.size });
  }
  private hear(t: Target): Heard {
    let h = this.known.get(t);
    if (!h) {
      const voice = voiceOf(t.kind, t);
      // Each has a voice a little its own.
      h = { voice, idle: (voice.every ?? 9) * Math.random(), x: t.position.x, z: t.position.z, walked: 0, lastHurt: -9, size: 0.94 + ((t.id * 0.618) % 1) * 0.12 };
      this.known.set(t, h);
      if (this.byId.size > 400) this.byId.clear();
      this.byId.set(t.id, h);
      // Have its voice ready before it is needed.
      void audio.warm(...[voice.idle, voice.attack, voice.hurt, voice.die].flatMap((k) => (k ? [k.split('.')[0]] : [])));
    }
    return h;
  }

  update(dt: number) {
    this.clock += dt;
    this.heat = Math.min(2.2, Math.max(0, this.heat - dt * 0.09));
    // (ten looks a second are enough to hear feet)
    if ((this.t += dt) < 0.1) return;
    const step = this.t, ear = this.ear();
    this.t = 0;
    for (const t of targets) {
      if (!t.alive) continue;
      const dx = t.position.x - ear.x, dz = t.position.z - ear.z, d2 = dx * dx + dz * dz;
      if (d2 > 45 * 45) continue;
      const h = this.hear(t), v = h.voice;
      if (v.idle && (h.idle -= step) <= 0) {
        h.idle = (v.every ?? 9) * (0.5 + Math.random());
        this.say(t, v.idle);
      }
      if (v.stride && v.tread) {
        const mx = t.position.x - h.x, mz = t.position.z - h.z, m = Math.hypot(mx, mz);
        // (a jump of metres is a teleport, not a stride)
        h.walked = m > 3 ? 0 : h.walked + m;
        if (h.walked >= v.stride && d2 < 26 * 26) {
          h.walked = 0;
          if (v.tread === 'ground') this.step(t.position, v.heavy ?? 1);
          else audio.play(v.tread, { at: t.position, vol: v.heavy ?? 1, pitch: v.pitch });
        }
      }
      h.x = t.position.x;
      h.z = t.position.z;
    }
  }
}

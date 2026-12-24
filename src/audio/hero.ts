// What you do, heard: your blows and the things they strike, your guard, your
// feet and your breath, spells, finds and rewards, making things.
import type * as THREE from 'three';
import { events } from '../core/events';
import type { Armour, DmgType } from '../combat/core';
import type { Player } from '../player/player';
import { audio, type SoundKey } from './engine';

/** What a blow sounds like by what it lands on, light and heavy. */
export const HIT: Record<Armour, [SoundKey, SoundKey]> = {
  flesh: ['hit.flesh', 'hit.heavy'],
  hide: ['hit.flesh', 'hit.heavy'],
  leather: ['hit.flesh', 'hit.heavy'],
  bone: ['hit.bone', 'hit.bone'],
  plate: ['hit.armour', 'hit.armour'],
  chitin: ['hit.bone', 'hit.armour'],
  shell: ['hit.stone', 'hit.armour'],
  slime: ['hit.slime', 'hit.slime'],
  stone: ['hit.stone', 'hit.stone'],
  spirit: ['hit.ghost', 'hit.ghost'],
  wood: ['hit.wood', 'break.wood'],
};
const SWING: Record<string, SoundKey> = { dagger: 'swing.light', sword: 'swing.mid', spear: 'swing.mid', staff: 'swing.mid', axe: 'swing.heavy', mace: 'swing.heavy', greatsword: 'swing.heavy', bow: 'bow.loose', crossbow: 'bow.crossbow' };
const BLADES = new Set(['dagger', 'sword', 'greatsword']);
const WORN: Partial<Record<DmgType, SoundKey>> = { fire: 'fire.hit', frost: 'ice.hit', holy: 'arcane.hit', arcane: 'arcane.hit' };
/** Spells and techniques by the class they belong to (their keys start with it). */
const CAST: [RegExp, SoundKey][] = [
  [/^(fireball|pyromancer|phoenix|ashwalker|sunbreaker|dawnblade)/, 'fire.cast'],
  [/^(cryomancer|moonblade)/, 'ice.cast'],
  [/^(stormdancer)|lightning|thunder/i, 'shock.cast'],
  [/^(windcaller|gale|tidecaller|bladedancer)/, 'wind.cast'],
  [/^(heal|healingLight|lightbinder|lifewarden|inquisitor|lightweaver|swordsaint|stillmind)/, 'holy.cast'],
  [/^(voidwalker|nightblade)/, 'blink'],
  [/^(shadowcaller|reaver|witch|oathbreaker)/, 'dark.cast'],
  [/^(earthshaper|ironwall|warbreaker|shieldwarden|boundary|brawler)/, 'earth.cast'],
];
export const castSound = (spell: string): SoundKey => CAST.find(([re]) => re.test(spell))?.[1] ?? 'arcane.cast';
const DEADLY = new Set(['critical', 'riposte', 'backstab']);

/** A footfall. `ground` is what the world says is under it. */
export type Ground = 'grass' | 'dirt' | 'stone' | 'sand' | 'snow' | 'wood' | 'water' | 'mud';
export function footfall(ground: Ground, at: THREE.Vector3 | null, weight = 1) {
  // (one's own feet are quieter than one thinks; a giant's are lower)
  audio.play(`step.${ground}`, { at, vol: at ? Math.min(2.6, weight) : 0.55 + weight * 0.45, pitch: weight > 1.5 && at ? 0.75 : 1 });
}

export class HeroSound {
  private swam = 0;
  private wet = false;
  private climbed = 0;
  private beat = 0;
  private puff = 0;

  constructor(private p: Player, groundAt: (at: THREE.Vector3) => Ground) {
    const on = events.on.bind(events), play = audio.play.bind(audio);
    // ---- your blows ----
    on('swing', ({ heavy }) => {
      const kind = p.equip?.mainWeapon?.def.kind ?? '';
      play(SWING[kind] ?? 'swing.fist', { vol: heavy ? 1.25 : 1, pitch: heavy ? 0.88 : 1 });
      if (BLADES.has(kind)) play('swing.blade', { vol: heavy ? 1.2 : 0.8 });
      if (heavy) play('hero.heavy');
      else if (Math.random() < 0.4) play('hero.effort');
    });
    on('strike', ({ at, armour, heavy, crit, type, typeMult, reason }) => {
      const [light, hard] = HIT[armour] ?? HIT.flesh, soft = armour === 'flesh' || armour === 'hide' || armour === 'leather';
      play(heavy || crit ? hard : light, { at, vol: typeMult < 0.75 ? 0.7 : 1 });
      if (type === 'slash' && soft) play('hit.cut', { at, vol: 0.7 });
      const magic = WORN[type];
      if (magic) play(magic, { at, vol: 0.8 });
      if (crit && !DEADLY.has(reason ?? '')) play('hit.crit', { at, vol: 0.7 });
    });
    on('critical', ({ at }) => {
      play('hit.crit', { at, vol: 1.2 });
      play('hit.heavy', { at, vol: 1.1, pitch: 0.85 });
      play('hero.heavy');
    });
    on('stanceBreak', ({ target, at }) => play('stance.break', { at, vol: target.big || target.boss ? 1.1 : 0.55, pitch: target.big || target.boss ? 0.85 : 1.1 }));
    on('charged', () => play('weapon.draw', { vol: 1.2, pitch: 1.25 }));
    on('shotHit', ({ target }) => play('arrow.flesh', { at: target.center }));
    // ---- your guard, and what gets past it ----
    on('attackReleased', ({ target, kind }) => play(kind === 'normal' ? 'swing.mid' : 'swing.heavy', { at: target.center, vol: 0.9, pitch: target.maxHp > 300 ? 0.8 : 1 }));
    on('parrySuccess', ({ at }) => {
      play('guard.perfect', { at });
      play('guard.parry', { at, vol: 0.8 });
    });
    on('blockImpact', ({ at, guardBroken }) => {
      play(guardBroken ? 'guard.break' : p.equip.hasShield ? 'guard.block' : 'guard.metal', { at });
    });
    on('attackDodged', () => play('swing.light', { vol: 0.5, pitch: 1.3 }));
    on('playerDamaged', ({ amount, blocked }) => {
      if (blocked || amount <= 0) return;
      play(amount > p.maxHp * 0.18 ? 'hit.heavy' : 'hit.flesh', { vol: 0.8 });
      if (p.hp > 0 && (amount > p.maxHp * 0.04 || Math.random() < 0.4)) play('hero.hurt');
    });
    on('grabbed', () => play('hero.hurt'));
    on('playerDied', () => (audio.silence('hero'), play('hero.die')));
    // ---- moving ----
    on('footstep', ({ at, weight = 1 }) => {
      const g = groundAt(at);
      footfall(g, null, weight);
      if (p.loadClass === 'heavy' || (p.loadClass === 'medium' && Math.random() < 0.5)) play('step.armour', { vol: p.loadClass === 'heavy' ? 1.3 : 0.8 });
      if (weight >= 0.9 && weight !== 1) play('move.land', { vol: weight });
    });
    on('moved', ({ kind }) => {
      if (kind === 'roll') play('move.roll'), Math.random() < 0.5 && play('hero.effort');
      else if (kind === 'backstep') play('move.cloth', { vol: 1.4 });
      else if (kind === 'jump') play('move.jump'), play('hero.jump');
      else if (kind === 'airjump') play('wind.cast', { vol: 0.6, pitch: 1.3 });
      else if (kind === 'vault') play('move.climb'), play('hero.effort');
    });
    on('combatMove', ({ id }) => {
      if (id === 'grappleAnchor' || id === 'hookZip' || id === 'hookYank') play('chain', { vol: 1.6 }), play('bow.loose', { vol: 0.6 });
      else if (id === 'ledgeHang' || id === 'climb') play('move.climb');
      else if (id === 'glide') play('move.cloth', { vol: 2, pitch: 0.7 });
    });
    // ---- the world hits back ----
    on('worldImpact', ({ kind, at }) => {
      if (kind === 'wall' || kind === 'ledge') play('hit.stone', { at }), play('hit.ground', { at, vol: 0.6 });
      else if (kind === 'fence' || kind === 'barrel') play('break.wood', { at });
      else if (kind === 'brazier') play('fire.big', { at, vol: 0.5 });
      else play('splash.big', { at });
    });
    on('bossSlam', ({ at }) => play('quake', { at }));
    // ---- magic ----
    on('spellCast', ({ spell }) => play(castSound(spell)));
    on('spellImpact', ({ at, spell }) => play(spell === 'fireball' ? 'fire.big' : 'arcane.hit', { at, vol: 0.8 }));
    on('originAbility', () => play('arcane.cast'));
    // ---- finds and rewards ----
    on('pickup', ({ kind }) => play(kind === 'gold' ? 'coin' : 'gem', { vol: kind === 'gold' ? 1 : 0.6, pitch: 0.95 + Math.random() * 0.2 }));
    on('herbGathered', ({ source }) => play(source === 'drop' ? 'pickup.soft' : 'herb'));
    on('levelUp', () => play('sting.level'));
    on('disciplineLearned', () => play('sting.learn'));
    on('disciplineLevel', () => play('sting.learn', { vol: 0.6, pitch: 1.1 }));
    on('masteryGained', () => play('ui.confirm', { vol: 0.5 }));
    on('questChanged', ({ status }) => play(status === 'done' ? 'sting.done' : 'sting.quest'));
    on('placeDiscovered', () => play('sting.find', { vol: 0.8 }));
    on('regionEntered', ({ first }) => first && play('sting.mystery', { vol: 0.8 }));
    on('siteDone', () => play('sting.find'));
    on('bossFound', () => play('gong'));
    on('deed', () => play('sting.done'));
    on('equipmentChanged', () => play('ui.leather', { vol: 0.7 }));
    on('lockPicked', () => play('lock.open'));
    on('lockForced', () => (play('break.wood'), play('lock.fail')));
    on('notEnough', ({ stat }) => (stat === 'stamina' ? play('hero.breath') : play('ui.error', { vol: 0.6 })));
    on('needTarget', () => play('ui.error', { vol: 0.6 }));
    // ---- making things ----
    on('crafted', ({ station, temper }) => play(temper || station === 'forge' ? 'smith.hammer' : station === 'loom' ? 'craft.cloth' : station === 'kitchen' || station === 'hearth' ? 'cook' : station === 'alchemy' ? 'brew' : 'craft.wood'));
    on('brewMade', () => (play('brew'), play('glass.clink', { delay: 0.5 })));
    on('mapRevealed', ({ cells }) => cells > 40 && play('ui.map', { vol: 0.5 }));
  }

  /** Drinking, eating, or using something from the belt. */
  use(kind: 'drink' | 'eat' | 'read' | 'other') {
    audio.play(kind === 'drink' ? 'hero.drink' : kind === 'eat' ? 'hero.eat' : kind === 'read' ? 'ui.page' : 'pickup.soft');
  }

  update(dt: number) {
    const p = this.p, going = Math.hypot(p.vel.x, p.vel.z);
    if (p.swimming !== this.wet) {
      this.wet = p.swimming;
      if (this.wet) audio.play(Math.abs(p.vel.y) > 4 ? 'splash.big' : 'splash.small');
      this.swam = 0.4;
    }
    if (p.swimming && going > 0.8 && (this.swam -= dt * (0.6 + going * 0.2)) <= 0) (this.swam = 1.15), audio.play('swim');
    if (p.adventure.busy && Math.abs(p.vel.y) + going > 0.3 && (this.climbed -= dt) <= 0) (this.climbed = 0.75), audio.play('move.climb', { vol: 0.8 });
    // Badly hurt, you hear your own heart; worn out, your breath.
    const hp = p.hp / p.maxHp;
    if (!p.dead && hp > 0 && hp < 0.28 && (this.beat -= dt) <= 0) (this.beat = 0.75 + hp * 1.6), audio.play('hero.heartbeat', { vol: 1 - hp * 1.8 });
    if (!p.dead && p.stamina < p.maxStamina * 0.12 && (this.puff -= dt) <= 0) (this.puff = 1.6), audio.play('hero.breath');
  }
}

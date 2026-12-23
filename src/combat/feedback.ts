import * as THREE from 'three';
import { events } from '../core/events';
import { sfx } from '../audio/sfx';
import type { FX } from '../fx/particles';
import type { Player } from '../player/player';
import type { Armour } from './core';

// What the player sees and hears of the fight: the air a swing moves, what a
// blow strikes, a parry, a block, an enemy dropping to its knee, a critical.
// Enemies' wind-ups get no flash and no sting: you read the body
// (docs/design/combat.md). The core and the player emit; this only presents.

/** Particles thrown off by a blow, by what it hit. */
const SPRAY: Record<Armour, { color: number; color2: number; size: number; gravity: number; sparks?: boolean }> = {
  flesh: { color: 0xa01810, color2: 0x300404, size: 0.05, gravity: 9 },
  hide: { color: 0x8a1a10, color2: 0x2a0604, size: 0.05, gravity: 9 },
  leather: { color: 0x9a2014, color2: 0x2a0604, size: 0.05, gravity: 9 },
  bone: { color: 0xeee6cf, color2: 0x8a826e, size: 0.05, gravity: 11 },
  plate: { color: 0xffe0a0, color2: 0xff7a20, size: 0.035, gravity: 6, sparks: true },
  chitin: { color: 0x7aa04a, color2: 0x223010, size: 0.05, gravity: 9 },
  shell: { color: 0xffd0a0, color2: 0xa04020, size: 0.04, gravity: 8, sparks: true },
  slime: { color: 0x8ad050, color2: 0x2a5010, size: 0.09, gravity: 7 },
  stone: { color: 0xd8c8a8, color2: 0x6a5a48, size: 0.07, gravity: 10, sparks: true },
  spirit: { color: 0xb0d8ff, color2: 0x304070, size: 0.06, gravity: -1 },
  wood: { color: 0xb08850, color2: 0x4a3018, size: 0.06, gravity: 10 },
};

/** How heavy a weapon family sounds (0 dagger .. 1 greatsword). */
const WEIGHT: Record<string, number> = { dagger: 0.05, sword: 0.35, spear: 0.4, staff: 0.4, axe: 0.6, mace: 0.7, greatsword: 0.95 };

/** Critical hits have a look of their own (below). */
const DEADLY = new Set(['critical', 'riposte', 'backstab']);

export function combatFeedback(fx: FX, player: Player) {
  const near = (at: THREE.Vector3) => Math.max(0, 1 - at.distanceTo(player.center) / 40);

  events.on('attackReleased', ({ target, kind }) => {
    const volume = near(target.center);
    if (volume > 0) sfx.whoosh(kind === 'normal' ? 0.25 : 0.7, 0.22 * volume);
  });

  // ---- the player's blows ----
  events.on('swing', ({ heavy }) => {
    const kind = player.equip?.mainWeapon?.def.kind ?? '';
    sfx.whoosh(Math.min(1, (WEIGHT[kind] ?? 0.3) + (heavy ? 0.25 : 0)), heavy ? 0.28 : 0.2);
  });
  events.on('strike', ({ at, armour, heavy, crit, typeMult, reason }) => {
    const sp = SPRAY[armour];
    const n = (heavy ? 14 : 8) + (crit ? 8 : 0);
    fx.add.spawn({ pos: at, spread: heavy ? 3 : 2.2, count: n, life: [0.2, 0.55], size: [sp.size * (heavy ? 1.4 : 1), sp.size * 0.2], color: sp.color, color2: sp.color2, gravity: sp.gravity, upBias: 0.3 });
    if (sp.sparks) fx.sparks(at);
    sfx.impact(armour, heavy || crit, 0.42);
    // Resisted blows dull; a weak spot or the right weapon rings out.
    if (typeMult < 0.75) fx.add.spawn({ pos: at, spread: 0.6, count: 5, life: [0.15, 0.3], size: [0.2, 0.05], color: 0x9a9a9a, color2: 0x404040 });
    if (crit && !DEADLY.has(reason ?? '')) fx.add.spawn({ pos: at, spread: 1.4, count: 14, life: [0.12, 0.3], size: [0.4, 0.05], color: 0xffe8a0, color2: 0xff9020, drag: 5 });
  });
  // Down on its knee: a low crash and a ring of dust, and it is yours for a moment.
  events.on('stanceBreak', ({ target, at }) => {
    const big = !!target.big || !!target.boss, v = Math.max(0.3, near(target.center));
    fx.add.spawn({ pos: at, spread: big ? 5 : 3, count: big ? 34 : 16, life: [0.25, 0.6], size: [0.16, 0.02], color: 0xffe2a0, color2: 0x8a5010, drag: 3 });
    if (big) fx.alpha.spawn({ pos: target.position.clone(), spread: 3.4, count: 16, life: [0.5, 1], size: [0.6, 1.6], color: 0xb8a88a, alpha: 0.3, drag: 3 });
    sfx.breakCrash((big ? 0.6 : 0.3) * v);
  });
  events.on('critical', ({ at }) => {
    fx.add.spawn({ pos: at, spread: 6, count: 46, life: [0.25, 0.8], size: [0.18, 0.02], color: 0xffe8c0, color2: 0xb02008, drag: 2.5, upBias: 0.4 });
    fx.add.spawn({ pos: at, spread: 1.4, count: 10, life: [0.08, 0.16], size: [0.9, 0.3], color: 0xffffff, color2: 0xffb060 });
    sfx.impact('flesh', true, 0.75);
    sfx.breakCrash(0.45);
  });
  events.on('charged', () => {
    const at = player.center.addScaledVector(player.forward, 0.4);
    at.y += 0.5;
    fx.add.spawn({ pos: at, spread: 1.6, count: 16, life: [0.15, 0.4], size: [0.26, 0.03], color: 0xffd890, color2: 0xa06010, drag: 4 });
    sfx.chargeTick(3, true);
  });

  // ---- your defence ----
  events.on('parrySuccess', ({ at }) => {
    fx.add.spawn({ pos: at, spread: 4, count: 30, life: [0.12, 0.4], size: [0.36, 0.03], color: 0xffffff, color2: 0xffc060, drag: 4 });
    fx.sparks(at);
    sfx.clang('perfect', 0.6);
  });
  events.on('blockImpact', ({ at, guardBroken }) => {
    sfx.clang(guardBroken ? 'break' : 'block', 0.45);
    if (!guardBroken) fx.sparks(at);
  });
  events.on('attackDodged', () => sfx.slip(0.16));

  // ---- the world hits back (combat/impacts.ts) ----
  events.on('worldImpact', ({ kind, at }) => {
    const v = Math.max(0.25, near(at));
    if (kind === 'wall' || kind === 'ledge') {
      fx.add.spawn({ pos: at, spread: 3.2, count: 22, life: [0.25, 0.6], size: [0.14, 0.03], color: 0xd8c8a8, color2: 0x5a4a38, gravity: 10, upBias: 0.4 });
      sfx.impact('stone', true, 0.6 * v);
    } else if (kind === 'fence' || kind === 'barrel') {
      fx.add.spawn({ pos: at, spread: 4, count: 26, life: [0.3, 0.8], size: [0.12, 0.04], color: 0xb08850, color2: 0x4a3018, gravity: 11, upBias: 0.6 });
      sfx.impact('wood', true, 0.6 * v);
      sfx.breakCrash(0.25 * v);
    } else if (kind === 'brazier') {
      fx.add.spawn({ pos: at, spread: 2.6, count: 30, life: [0.3, 0.8], size: [0.3, 0.05], color: 0xffd060, color2: 0xff3010, gravity: -2, drag: 2 });
      sfx.whoosh(0.8, 0.3 * v);
    } else if (kind === 'water') {
      fx.alpha.spawn({ pos: at, spread: 3, count: 20, life: [0.3, 0.7], size: [0.3, 0.8], color: 0xbfe0ff, alpha: 0.5, drag: 2 });
      sfx.slip(0.4 * v);
    }
  });
}

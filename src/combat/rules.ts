// The numbers of the fight, in one place (docs/design/combat.md). Tune here.

/**
 * Class meters (Flow, Tempo, Focus, Rage, Heat, Radiance) and the Boundary
 * ring. Off while the core of the fight settles: techniques cost stamina, mana
 * and a cooldown only. The classes, their trees and their saves are untouched.
 */
export const CLASS_METERS = false;

/** A press is remembered this long while you finish what you're doing (seconds). */
export const BUFFER_TIME = 0.4;
/** Holding heavy: seconds until it is fully charged (it swings by itself then). */
export const CHARGE_TIME = 0.85;
export const CHARGE_DAMAGE = 1.55;
export const CHARGE_STANCE = 1.8;
/** Walking off ends an attack this long after its cancel point. */
export const WALK_OUT = 0.1;
/** Out of a roll or a backstep, an attack this soon is the rolling attack. */
export const ROLL_ATTACK = 0.3;
/** After a block, a heavy this soon is the guard counter. */
export const GUARD_COUNTER = 0.75;

/** Stamina: how fast it comes back, and the wait after spending it. It never comes back mid-swing or mid-roll. */
export const STAMINA = { regen: 42, guarding: 13, afterSwing: 0.35, afterRoll: 0.35, afterBlock: 0.7 } as const;

/** Rolls by armour weight (Player.loadClass). Times are multiples of the roll's own. */
export const ROLL_WEIGHT = {
  light: { dist: 1.14, speed: 1.08, iframes: 1, cost: 0.9 },
  medium: { dist: 1, speed: 1, iframes: 1, cost: 1 },
  heavy: { dist: 0.76, speed: 0.8, iframes: 0.72, cost: 1.3 },
} as const;

/** Critical hits: times the weapon's damage, by the opening. */
export const CRITICAL = { critical: 4, riposte: 3.4, backstab: 2.7 } as const;
/** ...and a slice of a big enemy's health on top when it is down on its knee. */
export const CRITICAL_SHARE = 0.05;

/** Your own poise: what armour adds to, and how long until it is whole again. */
export const POISE = { base: 8, perPoint: 1.1, rest: 4, grace: 0.7, heavySwing: 45 } as const;
/** A blow with this much behind it puts you on the floor. */
export const KNOCKDOWN = 88;

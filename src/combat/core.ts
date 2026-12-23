import type { AttackRead } from './readability';
import * as THREE from 'three';
import { events } from '../core/events';
import { targets, type HitInfo, type Target } from './targets';

// The combat core: what every blow the player lands goes through, and the
// state every enemy carries (docs/design/combat.md).
//
//  - Stance: one hidden value per enemy. Every blow wears it down; heavy,
//    charged and jumping blows wear it fastest, and it comes back after a few
//    seconds without a hit. Empty, a small enemy flinches (or is knocked down)
//    and a big one drops to a knee, open to a critical hit.
//  - Super armour: a big swing already coming can't be flinched out of.
//  - Criticals come from an opening, never dice: a big enemy on its knee, one
//    that was just parried, or an unaware back.
//  - Damage types against armour: slash, pierce and blunt (plus the elements)
//    each do more or less against flesh, bone, plate, stone, chitin...

export type DmgType = 'slash' | 'pierce' | 'blunt' | 'fire' | 'frost' | 'holy' | 'arcane';
export type Armour = 'flesh' | 'hide' | 'leather' | 'bone' | 'plate' | 'chitin' | 'shell' | 'slime' | 'stone' | 'spirit' | 'wood';
export type Reaction = 'none' | 'stagger' | 'knockdown';
export type CritReason = 'critical' | 'riposte' | 'backstab' | 'weakpoint' | 'skill';
/**
 * How an enemy attack can be answered. normal: block, parry or roll. heavy: the
 * same, but dear to block. unblockable: a crushing blow, too big to parry and
 * ruinous to block. grab: a guard does nothing, roll or step away.
 */
export type AttackKind = 'normal' | 'heavy' | 'unblockable' | 'grab';

/** Damage multiplier per type against each armour (1 = normal). */
export const RESIST: Record<Armour, Partial<Record<DmgType, number>>> = {
  flesh: { pierce: 1.05 },
  hide: { slash: 0.9, pierce: 1.1, blunt: 1.05, fire: 1.15 },
  leather: { slash: 0.9, pierce: 1.1 },
  bone: { slash: 0.65, pierce: 0.55, blunt: 1.55, holy: 1.6, fire: 0.9 },
  plate: { slash: 0.55, pierce: 1.1, blunt: 1.3, fire: 0.8, frost: 1.1 },
  chitin: { slash: 0.75, pierce: 1.3, blunt: 1.25, fire: 1.2 },
  shell: { slash: 0.6, pierce: 0.8, blunt: 1.45, frost: 1.2 },
  slime: { slash: 1.15, pierce: 0.85, blunt: 0.6, fire: 1.4, frost: 1.3 },
  stone: { slash: 0.45, pierce: 0.6, blunt: 1.6, frost: 0.8, fire: 0.6 },
  spirit: { slash: 0.7, pierce: 0.7, blunt: 0.7, holy: 1.8, fire: 1.2, arcane: 1.3 },
  wood: { slash: 1.25, pierce: 0.8, blunt: 0.9, fire: 1.6 },
};

/** The damage each weapon family deals by default (a move can say otherwise: thrusts pierce). */
export const FAMILY_DMG: Record<string, DmgType> = {
  sword: 'slash', greatsword: 'slash', axe: 'slash', spear: 'pierce', dagger: 'pierce', bow: 'pierce', crossbow: 'pierce', mace: 'blunt', staff: 'blunt',
};

// What each kind of enemy is made of (a Target can also say so itself).
const KIND_ARMOUR: [RegExp, Armour][] = [
  [/skeleton|wight|thane|hollowKnight|drowned|revenant|boneLord/i, 'bone'],
  [/wraith|spirit|ghost|shade/i, 'spirit'],
  [/armour|armor|rustKnight|knight|warden/i, 'plate'],
  [/golem|stone|scrapshell/i, 'stone'],
  [/slime|ooze|jelly/i, 'slime'],
  [/spider|urchin|scorpion|delver/i, 'chitin'],
  [/crab|brineMaw|shell/i, 'shell'],
  [/rootwarden|gnarlbark|treant|wood/i, 'wood'],
  [/wolf|greyjaw|boar|stag|bear|rat|bat|beast|shark|serpent|eel|ray|angler/i, 'hide'],
  [/bandit|pirate|scavenger|edric|morwen|orc|gorrak|goblin|snaggletooth|varga|exile|zombie/i, 'leather'],
];

export function armourOf(t: Target): Armour {
  if (t.armour) return t.armour;
  for (const [re, a] of KIND_ARMOUR) if (re.test(t.kind)) return a;
  return 'flesh';
}

/** A boss (or a boss-sized brute) by its own word or its health. */
export const isBoss = (t: Target) => t.boss ?? t.maxHp >= 700;
/** Kneels (open to a critical) when its stance goes; anything smaller only flinches. */
export const isBig = (t: Target) => t.big ?? isBoss(t);

// ---------------------------------------------------------------------------
// Per-enemy combat state
// ---------------------------------------------------------------------------

/** seconds without a blow before stance starts to come back, and how long a full recovery takes */
const STANCE_REST = 5;
const STANCE_REFILL = 3;
/** seconds a small enemy can't be flinched again (a big one: after it gets up) */
const FLINCH_GRACE = 0.3;
/** ...but the third flinch in a row is the last for a while: it swings back through your blows instead of being held there */
const FLINCH_RUN = 3;
const FLINCH_RUN_TIME = 3.5;
const FED_UP = 2;
const RISE_GRACE = 1.2;

export function stanceOf(t: Target) {
  if (t.stance) return t.stance;
  if (isBoss(t)) return 420;
  if (isBig(t)) return 260;
  return t.maxHp < 70 ? 12 : t.maxHp < 170 ? 20 : t.maxHp < 400 ? 40 : 75;
}

export class CombatState {
  stance: number;
  stanceMax: number;
  /** seconds since a blow last wore it */
  stanceIdle = 99;
  /** seconds left on its knee (0: standing) */
  brokenT = 0;
  /** reeling from a parry: open to a critical */
  reelT = 0;
  /** it has just been struck a critical: not again for this long */
  spentT = 0;
  /** flinches in a row, and since the last one */
  flinches = 0;
  flinchAgo = 99;
  /** can't be moved again for this long */
  immuneT = 0;
  /** in the wind-up of an attack */
  read: AttackRead | null = null;
  windupT = 0;
  /** the kind of the attack it last started, until the blow has had time to land */
  armedKind: AttackKind = 'normal';
  armedT = 0;
  /** shrugs off flinches */
  superArmourT = 0;
  /** last reaction this enemy took, and how long ago */
  lastReact: Reaction = 'none';
  reactAgo = 99;
  /** a hit landed on it recently (enemy brains retaliate) */
  hurtAgo = 99;

  constructor(readonly t: Target) {
    this.stanceMax = stanceOf(t);
    this.stance = this.stanceMax;
  }

  /** on its knee */
  get broken() {
    return this.brokenT > 0;
  }
  /** flinched too often in a row: it is about to swing back */
  get fedUp() {
    return this.flinches >= FLINCH_RUN;
  }
  get superArmour() {
    return this.superArmourT > 0;
  }

  update(dt: number) {
    if (!this.t.alive) this.read = null;
    if (this.read && !this.read.managed) {
      this.read.left = Math.max(0, this.read.left - dt);
      if (this.read.left === 0) this.read = null;
    }
    this.windupT = Math.max(0, this.windupT - dt);
    this.armedT = Math.max(0, this.armedT - dt);
    this.superArmourT = Math.max(0, this.superArmourT - dt);
    this.immuneT = Math.max(0, this.immuneT - dt);
    this.reelT = Math.max(0, this.reelT - dt);
    this.spentT = Math.max(0, this.spentT - dt);
    this.reactAgo += dt;
    this.flinchAgo += dt;
    this.hurtAgo += dt;
    this.stanceIdle += dt;
    if (this.brokenT > 0) {
      this.brokenT -= dt;
      if (this.brokenT <= 0) {
        this.brokenT = 0;
        this.stance = this.stanceMax;
        this.immuneT = RISE_GRACE;
        events.emit('stanceRecover', { target: this.t });
      }
      return;
    }
    if (this.stanceIdle > STANCE_REST) this.stance = Math.min(this.stanceMax, this.stance + (this.stanceMax / STANCE_REFILL) * dt);
  }
}

const states = new WeakMap<Target, CombatState>();
/** The state if this target has fought at all (no allocation: the HUD reads it every frame). */
export function peekCombat(t: object): CombatState | undefined {
  return states.get(t as Target);
}
export function combatOf(t: Target): CombatState {
  let s = states.get(t);
  if (!s) states.set(t, (s = new CombatState(t)));
  return s;
}

/** Seconds a big enemy stays on its knee. */
const KNEEL = 3.6;

export const combat = {
  /** Every simulation step. */
  tick(dt: number) {
    for (const t of targets) states.get(t)?.update(dt);
  },
  /**
   * An enemy starts the wind-up of an attack. Nothing flashes: the swing itself
   * is the warning. `armour` gives it super armour through the swing.
   */
  windup(t: Target, sec: number, kind: AttackKind = 'normal', armour = 0, details: Partial<AttackRead> = {}) {
    const s = combatOf(t);
    s.read = {
      name: 'Attack',
      kind,
      phase: 'windup',
      left: sec,
      total: sec,
      range: 0,
      arc: 0.2,
      yaw: t.yaw ?? 0,
      shape: 'cone',
      managed: false,
      blow: 1,
      blows: 1,
      ...details,
    };
    s.windupT = sec;
    s.armedKind = kind;
    s.armedT = sec + 1.4;
    if (armour > 0) s.superArmourT = Math.max(s.superArmourT, armour);
    events.emit('telegraph', { target: t, kind, sec });
  },
  /** The swing is out. */
  release(t: Target) {
    const s = combatOf(t);
    s.windupT = 0;
    if (s.read && !s.read.managed) s.read = null;
  },
  describe(t: Target, read: AttackRead) {
    const s = combatOf(t);
    const release = read.phase === 'active' && s.read?.phase !== 'active';
    s.read = read;
    s.windupT = read.phase === 'windup' || read.phase === 'commit' ? read.left : 0;
    if (release) events.emit('attackReleased', { target: t, kind: read.kind });
  },
  cancel(t: Target) {
    const s = states.get(t);
    if (s) {
      s.read = null;
      s.windupT = 0;
      s.armedT = 0;
      s.superArmourT = 0;
    }
  },
  superArmour(t: Target, sec: number) {
    const s = combatOf(t);
    s.superArmourT = Math.max(s.superArmourT, sec);
  },
  broken(t: Target) {
    return states.get(t)?.broken ?? false;
  },
  /** Free to attack: not on its knee (enemy brains check this before a swing). */
  canAct(t: Target) {
    return !(states.get(t)?.broken ?? false);
  },
  /**
   * Wear an enemy's stance down. Returns true when it goes: a big one drops to
   * its knee here; how a small one flinches is up to whoever struck it.
   */
  wear(t: Target, amount: number, at?: THREE.Vector3): boolean {
    if (!t.alive || amount <= 0) return false;
    const s = combatOf(t);
    if (s.broken || s.immuneT > 0) return false;
    s.stance -= amount;
    s.stanceIdle = 0;
    if (s.stance > 0) return false;
    s.stance = s.stanceMax;
    if (isBig(t)) combat.kneel(t, KNEEL, at);
    return true;
  },
  /** Down on a knee, open to a critical hit. */
  kneel(t: Target, sec: number, at?: THREE.Vector3) {
    const s = combatOf(t);
    s.brokenT = sec;
    s.read = null;
    s.windupT = s.superArmourT = 0;
    t.onBreak?.(sec);
    events.emit('stanceBreak', { target: t, at: (at ?? t.center).clone() });
  },
  /** Hold an enemy still for `sec` seconds (it is being struck a critical hit). */
  hold(t: Target, sec: number) {
    const s = combatOf(t);
    s.read = null;
    s.windupT = s.superArmourT = 0;
    s.brokenT = Math.max(s.brokenT, sec);
    t.onBreak?.(sec);
  },
  /** The critical has landed: the opening is spent. */
  spend(t: Target, down = 1.1) {
    const s = combatOf(t);
    s.brokenT = s.reelT = 0;
    s.spentT = 4;
    s.stance = s.stanceMax;
    s.immuneT = down + RISE_GRACE;
    t.stunned = false;
    if (t.alive) t.onBreak?.(down);
  },
  /** The player parried this attacker's blow: it reels, open to a critical, and a big one loses a good part of its stance. */
  parried(attacker: Target | undefined) {
    if (!attacker?.alive) return;
    combatOf(attacker).reelT = 2;
    if (isBig(attacker)) combat.wear(attacker, combatOf(attacker).stanceMax * 0.4);
  },
};

// ---------------------------------------------------------------------------
// Striking: every blow the player lands
// ---------------------------------------------------------------------------

export interface StrikeSpec {
  /** damage before type, crit and the roll */
  base: number;
  type: DmgType;
  /** how hard it wears the target's stance */
  poise: number;
  /** where the attacker stands */
  from: THREE.Vector3;
  /** impact point (default the target's middle) */
  at?: THREE.Vector3;
  source: 'melee' | 'spell';
  heavy?: boolean;
  /** crit power from gear and passives (0.25 = crits hit 37% harder) */
  keen?: number;
  /** a skill or brand that always crits */
  forceCrit?: boolean;
  /** never crits (damage over time, splash) */
  noCrit?: boolean;
  /** fraction of an armour's resistance ignored */
  pierce?: number;
  /** a critical hit: what opening it came from (its damage is already in `base`) */
  critical?: 'critical' | 'riposte' | 'backstab';
  /** at least this reaction */
  react?: Reaction;
  /** no damage roll (tests and criticals) */
  steady?: boolean;
  /** batters a raised guard aside */
  guardBreak?: boolean;
}

export interface StrikeResult {
  damage: number;
  crit: boolean;
  reason?: CritReason;
  react: Reaction;
  broke: boolean;
  killed: boolean;
  armour: Armour;
  /** the type's multiplier against this armour (for the "resisted"/"weak" tells) */
  typeMult: number;
}

const CRIT_MULT: Record<CritReason, number> = { critical: 1, riposte: 1, backstab: 1, weakpoint: 1.5, skill: 1.8 };
const REACT_RANK: Record<Reaction, number> = { none: 0, stagger: 1, knockdown: 2 };
const maxReact = (a: Reaction, b: Reaction) => (REACT_RANK[a] >= REACT_RANK[b] ? a : b);

/** Facing of a target that has one (radians, 0 = +Z). */
function facingOf(t: Target): THREE.Vector3 | null {
  return typeof t.yaw === 'number' ? new THREE.Vector3(Math.sin(t.yaw), 0, Math.cos(t.yaw)) : null;
}

/** Is `from` behind the target (within a 100 degree cone at its back)? */
export function behind(t: Target, from: THREE.Vector3) {
  const f = facingOf(t);
  if (!f) return false;
  const to = from.clone().sub(t.position).setY(0);
  if (to.lengthSq() < 1e-4) return false;
  return to.normalize().dot(f) < -0.64;
}

/** Outside bonuses to every blow, shot and spell (the bestiary's hunting lore). */
export const strikeHooks: { mult?: (t: Target) => number } = {};

/** Land a blow on a target: damage type, stance, reaction, then the target's own takeHit. */
export function strike(t: Target, s: StrikeSpec): StrikeResult {
  const st = combatOf(t);
  const armour = armourOf(t);
  const dir = t.position.clone().sub(s.from).setY(0);
  if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
  dir.normalize();
  const at = s.at ?? t.center.clone().addScaledVector(dir, -t.radius * 0.8);

  let reason: CritReason | undefined = s.critical;
  if (!reason && !s.noCrit) {
    if (t.weakPoint?.(at)) reason = 'weakpoint';
    else if (s.forceCrit) reason = 'skill';
  }
  let critMult = reason ? CRIT_MULT[reason] : 1;
  if (reason) critMult *= 1 + (s.keen ?? 0) * 1.5;

  // Damage type against what it's made of.
  let typeMult = RESIST[armour][s.type] ?? 1;
  if (typeMult < 1 && s.pierce) typeMult += (1 - typeMult) * Math.min(1, s.pierce);
  const roll = s.steady || s.critical ? 1 : 0.96 + Math.random() * 0.08;
  const damage = Math.max(1, Math.round(s.base * typeMult * critMult * roll * (strikeHooks.mult?.(t) ?? 1)));

  // Stance: small enemies flinch when it goes, big ones kneel.
  st.hurtAgo = 0;
  let react: Reaction = 'none';
  let broke = false;
  if (s.critical) react = 'knockdown';
  else {
    const big = isBig(t);
    const went = (big || !st.superArmour) && combat.wear(t, s.poise * (s.type === 'blunt' ? 1.2 : 1), at);
    if (went && big) {
      broke = true;
      react = 'knockdown';
    } else if (went) react = s.poise >= 80 ? 'knockdown' : 'stagger';
    if (s.react && !big && !st.superArmour) react = maxReact(react, s.react);
  }
  if (react !== 'none') {
    st.read = null;
    st.windupT = 0;
    st.lastReact = react;
    st.reactAgo = 0;
    if (!broke && !s.critical) {
      st.flinches = st.flinchAgo < FLINCH_RUN_TIME && !st.fedUp ? st.flinches + 1 : 1;
      st.flinchAgo = 0;
      st.immuneT = Math.max(st.immuneT, st.fedUp ? FED_UP : react === 'knockdown' ? 1.1 : FLINCH_GRACE);
    }
  }

  // Enemies read a reaction from the poise that reaches them: none if it held its ground.
  const poise = react === 'none' ? 0 : Math.max(s.poise, 60) * (react === 'knockdown' ? 2 : 1);
  const hit: HitInfo = {
    wear: s.poise, damage, poise, dir, at, crit: !!reason, source: s.source, react, type: s.type, reason, broke, guardBreak: s.guardBreak };
  t.takeHit(hit);
  const killed = !t.alive;
  events.emit('strike', { target: t, at, damage, crit: !!reason, reason, react, broke, armour, type: s.type, heavy: !!s.heavy, typeMult, killed });
  return { damage, crit: !!reason, reason, react, broke, killed, armour, typeMult };
}

/**
 * How a blow moved its target. Blows through strike() say so; a blow that skips
 * the core (afflictions, older code, tests) is read from its poise the old way.
 */
export function reactOf(h: { react?: Reaction; poise: number }, threshold = 30): Reaction {
  return h.react ?? (h.poise >= threshold * 2.5 ? 'knockdown' : h.poise >= threshold ? 'stagger' : 'none');
}

/** On its knee, or reeling from a parry: a critical hit is there to be taken. */
export function criticalOpen(t: Target) {
  const s = peekCombat(t);
  if (!t.alive || (s?.spentT ?? 0) > 0) return false;
  return !!s && (s.broken || s.reelT > 0) ? true : t.stunned && isBig(t);
}

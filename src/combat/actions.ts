import { sampleF, sampleV3, type HandPose, type ProcPose, type V3 } from '../player/rigLayer';
import type { DmgType, Reaction } from './core';

// ---------------------------------------------------------------------------
// Player actions. Times are in seconds at 1x speed. `clip` names a Mixamo clip
// from the manifest; when that clip exists it drives the body and `proc` is
// ignored. Otherwise `proc` poses the arms/spine with IK so every action is
// playable on the placeholder rig. Timing windows (hit, parry, i-frames,
// combo, cancel) always come from here: tune them once real clips arrive.
// ---------------------------------------------------------------------------

export interface ActionDef {
  id: string;
  dur: number;
  stamina: number;
  clip?: string;
  proc?: (t: number) => ProcPose; // t normalised 0..1
  hit?: { from: number; to: number; dmg: number; poise: number; hand: 'main' | 'off' };
  /** damage type of this move's blows (default: the weapon family's) */
  dtype?: DmgType;
  /** posture damage multiplier (shoves and shield bashes break guards and posture) */
  posture?: number;
  /** at least this reaction on every blow */
  react?: Reaction;
  /** batters a raised guard aside */
  guardBreak?: boolean;
  /** hits by reach instead of the blade's sweep: everything within `reach` m in front (cos > arc) */
  sweep?: { reach: number; arc: number };
  /** the player can't be staggered through this move */
  hyper?: boolean;
  /** next in the string; `heavy`: explicit heavy input takes this branch; `delayed`: press late for this one */
  combo?: { next: string; from: number; heavy?: string; delayed?: string };
  heavyFrom?: string; // light attack that turns into this heavy if held
  cancel: number; // dodge may interrupt after this time
  move?: { dist: number; from: number; to: number };
  track: number; // may turn toward target/input until this time
  iframes?: [number, number];
  parry?: [number, number];
  roll?: { dist: number; back?: boolean; step?: boolean };
  event?: { at: number; name: string };
  /** further timed events (skills: each hit of a multi-hit technique, a projectile release...) */
  events?: { at: number; name: string }[];
  /** extra forward travel on top of the clip's own root motion (dashes, charges) */
  boost?: { dist: number; from: number; to: number };
  weaponSpeed?: boolean;
  /** charge: hold the pose at this normalised time while the button is held */
  chargeAt?: number;
  /** start the action at this time (seconds) */
  startAt?: number;
  /** airborne action: gravity keeps acting; lands with a shockwave */
  air?: boolean;
  /** `proc` plays over the clip: the clip moves the legs, the pose the arms and spine (combat/skillMotions.ts) */
  layer?: boolean;
  /** you can keep walking through it, at this share of your speed (spells said on the move) */
  mobile?: number;
  /** procedural flourishes layered over the clip (skills): see Flair */
  flair?: Flair[];
  /** fluid combat (combat/flow.ts): an air cut (you hang in the air while it swings; it keeps a launched foe up) */
  aerial?: boolean;
  /** pops a light foe this many m/s into the air */
  launch?: number;
  /** drives an airborne foe down into the ground */
  spike?: boolean;
  /** knocks the foe back this many m/s (walls, fences, braziers, water, ledges) */
  knock?: number;
  /** timing for the real Mixamo clip (measured from the clip), replacing the procedural timing */
  clipTiming?: Partial<Omit<ActionDef, 'id' | 'clip' | 'proc' | 'clipTiming'>> & { speed?: number };
}

/**
 * A flourish over [from, to] (action seconds):
 *  - spin: `amt` extra whole turns of the body (whirlwinds);
 *  - lean: spine pitch in radians (+ forward into a dash, - arching back);
 *  - hop: the body lifts `amt` metres on an arc (leaps into a slam, levitating casts);
 *  - crouch: hips drop `amt` metres (wind-ups, landings);
 *  - bank: roll the body `amt` radians (carving through a turn).
 * Lean, crouch and bank ease in over the first quarter and out over the last.
 */
export interface Flair {
  kind: 'spin' | 'lean' | 'hop' | 'crouch' | 'bank';
  from: number;
  to: number;
  amt: number;
}

/** The summed flourishes at action time `at`. */
export function flairAt(list: Flair[] | undefined, at: number) {
  const out = { spin: 0, lean: 0, hop: 0, crouch: 0, bank: 0 };
  if (!list) return out;
  for (const f of list) {
    if (at <= f.from) continue;
    const len = Math.max(1e-3, f.to - f.from);
    const u = Math.min(1, (at - f.from) / len);
    if (f.kind === 'spin') {
      // Whole turns, easing in and out so the body settles facing forward.
      out.spin += f.amt * Math.PI * 2 * (u * u * (3 - 2 * u));
      continue;
    }
    if (at >= f.to) continue;
    if (f.kind === 'hop') {
      out.hop += f.amt * Math.sin(Math.PI * u);
      continue;
    }
    const q = 0.25;
    const env = Math.min(1, u / q) * Math.min(1, (1 - u) / q);
    const e = env * env * (3 - 2 * env);
    out[f.kind] += f.amt * e;
  }
  return out;
}

/** The effective definition: real-clip timing when that clip is loaded. */
export function resolveAction(def: ActionDef, hasClip: boolean): ActionDef {
  return hasClip && def.clipTiming ? { ...def, ...def.clipTiming } : def;
}

// ---- pose building blocks (character space: +Z forward, +X left) ----------
const n = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

export const GUARD_R: HandPose = {
  grip: [-0.2, 1.02, 0.3],
  dir: n([0.12, 0.8, 0.6]),
  normal: [1, 0, -0.15],
  w: 1,
};
export const SHIELD_CARRY_L: HandPose = {
  grip: [0.24, 1.0, 0.24],
  dir: n([0, 1, 0.15]),
  normal: n([-0.6, 0, -0.8]),
  w: 1,
  pole: [0.7, 0.6, -0.2],
};
export const SHIELD_BLOCK_L: HandPose = {
  grip: [0.1, 1.24, 0.36],
  dir: n([0, 1, 0.12]),
  normal: n([0.2, -0.05, -1]),
  w: 1,
  pole: [0.8, 0.9, 0.0],
};
export const OFFHAND_GUARD_L: HandPose = {
  grip: [0.22, 1.0, 0.3],
  dir: n([-0.12, 0.8, 0.6]),
  normal: [-1, 0, -0.15],
  w: 1,
};

type Key<T> = [number, T];
interface HandTrack {
  grip: Key<V3>[];
  dir: Key<V3>[];
  normal: Key<V3>[];
  pole?: V3;
}

function hand(track: HandTrack, t: number): HandPose {
  return { grip: sampleV3(track.grip, t), dir: n(sampleV3(track.dir, t)), normal: n(sampleV3(track.normal, t)), w: 1, pole: track.pole };
}

function mirrorV(v: V3): V3 {
  return [-v[0], v[1], v[2]];
}
function mirrorHand(h: HandPose): HandPose {
  return { ...h, grip: mirrorV(h.grip), dir: mirrorV(h.dir), normal: mirrorV(h.normal), pole: h.pole && mirrorV(h.pole) };
}
/** Mirror a right-handed pose onto the left hand (for off-hand attacks). */
export function mirrorPose(p: ProcPose): ProcPose {
  return {
    ...p,
    spineYaw: p.spineYaw && -p.spineYaw,
    spineRoll: p.spineRoll && -p.spineRoll,
    left: p.right && mirrorHand(p.right),
    right: p.left && mirrorHand(p.left),
  };
}

const G = GUARD_R;

// Horizontal forehand: right shoulder -> across the body to the left.
const SLASH1: HandTrack = {
  grip: [[0, G.grip], [0.26, [-0.42, 1.36, -0.02]], [0.36, [-0.44, 1.26, 0.28]], [0.44, [-0.08, 1.2, 0.56]], [0.54, [0.32, 1.1, 0.34]], [0.72, [0.24, 1.0, 0.24]], [1, G.grip]],
  dir: [[0, G.dir], [0.26, [-0.55, 0.35, -0.75]], [0.36, [-0.95, 0.12, 0.1]], [0.44, [0, 0.05, 1]], [0.54, [0.9, -0.05, 0.25]], [0.72, [0.7, 0.3, 0.3]], [1, G.dir]],
  normal: [[0, G.normal], [0.26, [0, 1, 0]], [0.54, [0, 1, 0.1]], [0.72, [0.4, 0.6, -0.2]], [1, G.normal]],
};
// Rising backhand diagonal: low left -> high right.
const SLASH2: HandTrack = {
  grip: [[0, G.grip], [0.24, [0.26, 0.92, 0.18]], [0.38, [0.1, 1.05, 0.52]], [0.48, [-0.28, 1.35, 0.46]], [0.58, [-0.42, 1.52, 0.18]], [0.78, [-0.3, 1.2, 0.2]], [1, G.grip]],
  dir: [[0, G.dir], [0.24, [0.75, -0.45, -0.3]], [0.38, [0.45, -0.3, 0.85]], [0.48, [-0.45, 0.35, 0.8]], [0.58, [-0.7, 0.65, -0.2]], [0.78, [-0.3, 0.9, 0.2]], [1, G.dir]],
  normal: [[0, G.normal], [0.24, n([0.5, 0.6, 0.6])], [0.48, n([0.55, 0.75, -0.1])], [0.78, [0.6, 0.2, -0.5]], [1, G.normal]],
};
// Overhead vertical chop.
const SLASH3: HandTrack = {
  grip: [[0, G.grip], [0.3, [-0.14, 1.72, -0.06]], [0.4, [-0.1, 1.68, 0.28]], [0.5, [-0.06, 1.36, 0.58]], [0.58, [-0.06, 0.96, 0.52]], [0.76, [-0.1, 0.92, 0.44]], [1, G.grip]],
  dir: [[0, G.dir], [0.3, [0, 0.4, -0.9]], [0.4, [0, 1, 0.15]], [0.5, [0, 0.2, 1]], [0.58, [0, -0.7, 0.7]], [0.76, [0, -0.6, 0.8]], [1, G.dir]],
  normal: [[0, G.normal], [0.3, [1, 0, 0]], [0.76, [1, 0, 0]], [1, G.normal]],
};
// Charged overhead (heavy): bigger windup, deeper follow-through.
const HEAVY: HandTrack = {
  grip: [[0, G.grip], [0.3, [-0.2, 1.8, -0.14]], [0.52, [-0.12, 1.78, -0.1]], [0.62, [-0.06, 1.5, 0.52]], [0.7, [-0.04, 0.9, 0.6]], [0.86, [-0.1, 0.86, 0.46]], [1, G.grip]],
  dir: [[0, G.dir], [0.3, [0, 0.2, -1]], [0.52, [0, 0.15, -1]], [0.62, [0, 0.6, 0.8]], [0.7, [0, -0.75, 0.66]], [0.86, [0, -0.7, 0.7]], [1, G.dir]],
  normal: [[0, G.normal], [0.3, [1, 0, 0]], [0.86, [1, 0, 0]], [1, G.normal]],
};
// Spell thrust: draw back, then drive the blade forward as a focus.
const CAST: HandTrack = {
  grip: [[0, G.grip], [0.32, [-0.34, 1.32, 0.02]], [0.48, [-0.14, 1.42, 0.6]], [0.75, [-0.14, 1.4, 0.58]], [1, G.grip]],
  dir: [[0, G.dir], [0.32, [0, 1, -0.1]], [0.48, [0, 0.35, 1]], [0.75, [0, 0.35, 1]], [1, G.dir]],
  normal: [[0, G.normal], [1, G.normal]],
};
// Salute for the healing prayer: blade upright before the face.
const HEAL: HandTrack = {
  grip: [[0, G.grip], [0.3, [-0.06, 1.3, 0.3]], [0.8, [-0.06, 1.32, 0.3]], [1, G.grip]],
  dir: [[0, G.dir], [0.3, [0, 1, 0.02]], [0.8, [0, 1, 0.02]], [1, G.dir]],
  normal: [[0, G.normal], [0.3, [0, 0, 1]], [0.8, [0, 0, 1]], [1, G.normal]],
};
const SHIELD_PARRY: HandTrack = {
  grip: [[0, SHIELD_CARRY_L.grip], [0.14, [0.34, 1.12, 0.3]], [0.3, [-0.06, 1.32, 0.5]], [0.55, [0.0, 1.28, 0.46]], [1, SHIELD_CARRY_L.grip]],
  dir: [[0, SHIELD_CARRY_L.dir], [0.14, [0.3, 1, 0.1]], [0.3, [-0.35, 1, 0.2]], [0.55, [-0.2, 1, 0.2]], [1, SHIELD_CARRY_L.dir]],
  normal: [[0, SHIELD_CARRY_L.normal], [0.14, n([-0.7, 0, -0.6])], [0.3, n([0.45, 0, -0.9])], [0.55, n([0.3, 0, -1])], [1, SHIELD_CARRY_L.normal]],
  pole: [0.8, 0.8, -0.1],
};

const spine = (keys: Key<number>[], t: number) => sampleF(keys, t);

function slashPose(track: HandTrack, yaw: Key<number>[], pitch: Key<number>[], drop: Key<number>[]) {
  return (t: number): ProcPose => ({
    right: hand(track, t),
    spineYaw: spine(yaw, t),
    spinePitch: spine(pitch, t),
    hipsDrop: spine(drop, t),
  });
}

const slash1 = slashPose(SLASH1, [[0, 0], [0.26, -0.6], [0.44, 0.1], [0.56, 0.5], [0.8, 0.15], [1, 0]], [[0, 0], [0.44, 0.15], [1, 0]], [[0, 0], [0.44, 0.06], [1, 0]]);
const slash2 = slashPose(SLASH2, [[0, 0], [0.24, 0.5], [0.46, 0], [0.6, -0.5], [0.85, -0.1], [1, 0]], [[0, 0], [0.24, 0.2], [0.5, 0.05], [1, 0]], [[0, 0], [0.24, 0.07], [0.6, 0.02], [1, 0]]);
const slash3 = slashPose(SLASH3, [[0, 0], [0.3, -0.2], [0.55, 0.05], [1, 0]], [[0, 0], [0.3, -0.22], [0.58, 0.4], [0.8, 0.25], [1, 0]], [[0, 0], [0.3, 0], [0.58, 0.1], [1, 0]]);
const heavy = slashPose(HEAVY, [[0, 0], [0.3, -0.3], [0.62, 0.05], [1, 0]], [[0, 0], [0.3, -0.35], [0.52, -0.35], [0.7, 0.55], [0.86, 0.4], [1, 0]], [[0, 0], [0.52, 0.02], [0.7, 0.16], [0.86, 0.12], [1, 0]]);

export const ACTIONS: Record<string, ActionDef> = {
  // ---- main-hand light combo -------------------------------------------------
  slash1: {
    id: 'slash1', dur: 0.95, stamina: 14, clip: 'attack_light_1', proc: slash1,
    hit: { from: 0.36, to: 0.52, dmg: 1, poise: 20, hand: 'main' },
    combo: { next: 'slash2', from: 0.5 }, cancel: 0.62,
    move: { dist: 0.95, from: 0.18, to: 0.5 }, track: 0.32, weaponSpeed: true,
    clipTiming: { dur: 1.5, hit: { from: 0.5, to: 0.72, dmg: 1, poise: 20, hand: 'main' }, combo: { next: 'slash2', from: 0.7 }, cancel: 0.82, track: 0.42, speed: 1.3, move: { dist: 0.95, from: 0.2, to: 0.62 } },
  },
  slash2: {
    id: 'slash2', dur: 0.95, stamina: 14, clip: 'attack_light_2', proc: slash2,
    hit: { from: 0.36, to: 0.54, dmg: 1.05, poise: 20, hand: 'main' },
    combo: { next: 'slash3', from: 0.52 }, cancel: 0.64,
    move: { dist: 0.85, from: 0.12, to: 0.5 }, track: 0.32, weaponSpeed: true,
    clipTiming: { dur: 1.0, hit: { from: 0.34, to: 0.54, dmg: 1.05, poise: 20, hand: 'main' }, combo: { next: 'slash3', from: 0.55 }, cancel: 0.62, track: 0.27, speed: 1.22, move: { dist: 0.85, from: 0.1, to: 0.46 } },
  },
  slash3: {
    id: 'slash3', dur: 1.15, stamina: 18, clip: 'attack_light_3', proc: slash3,
    hit: { from: 0.5, to: 0.66, dmg: 1.35, poise: 35, hand: 'main' },
    combo: { next: 'slash1', from: 0.78 }, cancel: 0.8,
    move: { dist: 1.2, from: 0.3, to: 0.64 }, track: 0.42, weaponSpeed: true,
    clipTiming: { dur: 1.54, hit: { from: 0.72, to: 0.95, dmg: 1.35, poise: 35, hand: 'main' }, combo: { next: 'slash1', from: 1.02 }, cancel: 1.08, track: 0.6, speed: 1.22, move: { dist: 1.2, from: 0.35, to: 0.86 } },
  },
  heavy: {
    id: 'heavy', dur: 1.55, stamina: 28, clip: 'attack_heavy', proc: heavy,
    hit: { from: 0.94, to: 1.1, dmg: 2.3, poise: 70, hand: 'main' },
    cancel: 1.2, chargeAt: 0.5,
    move: { dist: 1.45, from: 0.72, to: 1.05 }, track: 0.9, weaponSpeed: true,
    clipTiming: { dur: 1.71, hit: { from: 0.55, to: 0.95, dmg: 2.3, poise: 70, hand: 'main' }, chargeAt: 0.26, cancel: 1.15, track: 0.45, move: { dist: 1.45, from: 0.28, to: 0.8 } },
  },
  sprintAttack: {
    id: 'sprintAttack', dur: 1.15, stamina: 20, clip: 'attack_sprint', proc: slash3,
    hit: { from: 0.5, to: 0.66, dmg: 1.5, poise: 45, hand: 'main' },
    cancel: 0.85, move: { dist: 3.2, from: 0.05, to: 0.6 }, track: 0.25, weaponSpeed: true,
    clipTiming: { dur: 1.29, hit: { from: 0.45, to: 0.75, dmg: 1.5, poise: 45, hand: 'main' }, cancel: 0.88, track: 0.25, move: { dist: 3.2, from: 0.08, to: 0.68 } },
  },
  airAttack: {
    id: 'airAttack', dur: 1.55, stamina: 16, clip: 'attack_plunge', proc: heavy, air: true, startAt: 0.75,
    hit: { from: 0.9, to: 1.15, dmg: 1.7, poise: 55, hand: 'main' },
    cancel: 1.3, track: 1.0, weaponSpeed: true,
    clipTiming: { dur: 2.33, startAt: 0.95, hit: { from: 1.0, to: 1.32, dmg: 1.7, poise: 55, hand: 'main' }, cancel: 1.75, track: 1.1 },
  },
  // ---- off-hand (dual wield) -------------------------------------------------
  offslash1: {
    id: 'offslash1', dur: 0.85, stamina: 12, clip: 'attack_off_1', proc: (t) => mirrorPose(slash1(t)),
    hit: { from: 0.32, to: 0.48, dmg: 0.85, poise: 14, hand: 'off' },
    combo: { next: 'offslash2', from: 0.46 }, cancel: 0.55,
    move: { dist: 0.45, from: 0.25, to: 0.46 }, track: 0.3, weaponSpeed: true,
  },
  offslash2: {
    id: 'offslash2', dur: 0.85, stamina: 12, clip: 'attack_off_2', proc: (t) => mirrorPose(slash2(t)),
    hit: { from: 0.32, to: 0.5, dmg: 0.9, poise: 14, hand: 'off' },
    combo: { next: 'offslash1', from: 0.48 }, cancel: 0.56,
    move: { dist: 0.45, from: 0.24, to: 0.46 }, track: 0.3, weaponSpeed: true,
  },
  // ---- defence ----------------------------------------------------------------
  parryShield: {
    id: 'parryShield', dur: 0.75, stamina: 12, clip: 'parry_shield',
    proc: (t) => ({ left: hand(SHIELD_PARRY, t), right: GUARD_R, spineYaw: sampleF([[0, 0], [0.14, -0.25], [0.3, 0.35], [1, 0]], t) }),
    parry: [0.05, 0.32], cancel: 0.5, track: 0.1,
    clipTiming: { dur: 0.62, parry: [0.03, 0.3], cancel: 0.42 },
  },
  parryDual: {
    id: 'parryDual', dur: 0.7, stamina: 12, clip: 'parry_dual',
    proc: (t) => {
      const w = sampleF([[0, 0], [0.18, 1], [0.6, 1], [1, 0]], t);
      return {
        right: { grip: [-0.08, 1.36, 0.42], dir: n([0.6, 0.72, 0.3]), normal: n([0, -0.3, 1]), w },
        left: { grip: [0.08, 1.34, 0.42], dir: n([-0.6, 0.72, 0.3]), normal: n([0, -0.3, 1]), w },
        spinePitch: 0.1 * w,
      };
    },
    parry: [0.07, 0.26], cancel: 0.46, track: 0.1,
  },
  // ---- movement ---------------------------------------------------------------
  roll: {
    id: 'roll', dur: 0.78, stamina: 32, clip: 'roll',
    iframes: [0.06, 0.46], roll: { dist: 4.6 }, cancel: 0.62, track: 0.02,
    // Mixamo "Stand To Roll" (2.33 s) at 1.9x, from 0.22 s in: the slow
    // crouch of the stand-up start is skipped, so the roll starts as you
    // press. Times here are clip seconds; you can act from 1.55 s, before
    // the get-up finishes.
    clipTiming: { dur: 2.33, speed: 1.9, startAt: 0.22, iframes: [0.26, 1.25], cancel: 1.55, track: 0.3 },
  },
  quickstep: {
    id: 'quickstep', dur: 0.38, stamina: 18,
    iframes: [0.045, 0.17], roll: { dist: 1.65, step: true }, cancel: 0.27, track: 0,
    proc: (t) => ({ hipsDrop: Math.sin(t * Math.PI) * 0.1, spinePitch: -Math.sin(t * Math.PI) * 0.08 }),
  },
  backstep: {
    id: 'backstep', dur: 0.5, stamina: 22, clip: 'backstep',
    iframes: [0.04, 0.24], roll: { dist: 1.9, back: true }, cancel: 0.36, track: 0,
    proc: (t) => ({ spinePitch: sampleF([[0, 0], [0.3, -0.2], [1, 0]], t), hipsDrop: sampleF([[0, 0], [0.3, 0.08], [1, 0]], t) }),
  },
  // ---- magic ------------------------------------------------------------------
  castFireball: {
    id: 'castFireball', dur: 1.0, stamina: 0, clip: 'cast_fireball',
    proc: (t) => ({ right: hand(CAST, t), spineYaw: sampleF([[0, 0], [0.32, -0.35], [0.48, 0.12], [1, 0]], t), spinePitch: sampleF([[0, 0], [0.48, 0.12], [1, 0]], t) }),
    event: { at: 0.48, name: 'fireball' }, cancel: 0.7, track: 0.46,
    clipTiming: { dur: 1.0, event: { at: 0.42, name: 'fireball' }, cancel: 0.7, track: 0.42 },
  },
  castHeal: {
    id: 'castHeal', dur: 1.3, stamina: 0, clip: 'cast_heal',
    proc: (t) => ({ right: hand(HEAL, t), headPitch: sampleF([[0, 0], [0.3, 0.25], [0.8, 0.25], [1, 0]], t) }),
    event: { at: 0.45, name: 'heal' }, cancel: 1.0, track: 0,
    clipTiming: { dur: 2.33, event: { at: 0.55, name: 'heal' }, cancel: 1.5, speed: 1.35 },
  },
  // ---- reactions --------------------------------------------------------------
  stagger: {
    id: 'stagger', dur: 0.55, stamina: 0, clip: 'hit_react', cancel: 0.55, track: 0,
    clipTiming: { dur: 0.67, cancel: 0.5 },
    proc: (t) => ({ spinePitch: sampleF([[0, 0], [0.12, -0.35], [0.5, -0.1], [1, 0]], t), spineRoll: sampleF([[0, 0], [0.12, 0.15], [1, 0]], t), hipsDrop: sampleF([[0, 0], [0.12, 0.08], [1, 0]], t) }),
  },
  guardBreak: {
    id: 'guardBreak', dur: 1.1, stamina: 0, clip: 'guard_break', cancel: 1.1, track: 0,
    clipTiming: { dur: 0.95, cancel: 0.95 },
    proc: (t) => ({ spinePitch: sampleF([[0, 0], [0.15, -0.45], [0.7, -0.3], [1, 0]], t), hipsDrop: sampleF([[0, 0], [0.15, 0.12], [1, 0]], t), left: { ...SHIELD_CARRY_L, grip: [0.4, 1.2, 0.0], w: sampleF([[0, 0], [0.15, 1], [0.8, 1], [1, 0]], t) } }),
  },
};

Object.assign(ACTIONS, {
  swordsmanLunge: { ...ACTIONS.slash3, id: 'swordsmanLunge', stamina: 18, hit: { from: 0.42, to: 0.62, dmg: 1.65, poise: 42, hand: 'main' }, move: { dist: 1.75, from: 0.2, to: 0.62 }, track: 0.55 },
  swordsmanRising: { ...ACTIONS.slash2, id: 'swordsmanRising', stamina: 16, hit: { from: 0.34, to: 0.52, dmg: 1.85, poise: 52, hand: 'main' }, move: { dist: 0.9, from: 0.22, to: 0.54 }, track: 0.48 },
  swordsmanCrosscut: { ...ACTIONS.slash1, id: 'swordsmanCrosscut', stamina: 17, hit: { from: 0.32, to: 0.5, dmg: 1.55, poise: 30, hand: 'main' }, move: { dist: 0.65, from: 0.22, to: 0.5 }, track: 0.4 },
  swordsmanExecutioner: { ...ACTIONS.heavy, id: 'swordsmanExecutioner', dur: 1.65, stamina: 30, hit: { from: 0.88, to: 1.16, dmg: 3.15, poise: 92, hand: 'main' }, move: { dist: 1.2, from: 0.72, to: 1.14 }, track: 0.95 },
  swordsmanTempest: { ...ACTIONS.sprintAttack, id: 'swordsmanTempest', dur: 1.25, stamina: 24, hit: { from: 0.44, to: 0.72, dmg: 2.15, poise: 58, hand: 'main' }, move: { dist: 2.8, from: 0.04, to: 0.72 }, track: 0.32 },
  bulwarkBreaker: { ...ACTIONS.heavy, id: 'bulwarkBreaker', dur: 1.72, stamina: 30, hit: { from: 0.92, to: 1.2, dmg: 2.65, poise: 110, hand: 'main' }, move: { dist: 0.9, from: 0.78, to: 1.2 }, track: 1.0 },
  bulwarkCharge: { ...ACTIONS.sprintAttack, id: 'bulwarkCharge', dur: 1.35, stamina: 24, hit: { from: 0.46, to: 0.75, dmg: 2.25, poise: 82, hand: 'main' }, move: { dist: 3, from: 0.04, to: 0.74 }, track: 0.34 },
  bulwarkCounter: { ...ACTIONS.slash3, id: 'bulwarkCounter', stamina: 20, hit: { from: 0.5, to: 0.72, dmg: 2.05, poise: 118, hand: 'main' }, move: { dist: 0.55, from: 0.38, to: 0.72 }, track: 0.6 },
  bulwarkCrush: { ...ACTIONS.heavy, id: 'bulwarkCrush', dur: 1.82, stamina: 34, hit: { from: 0.98, to: 1.28, dmg: 3.35, poise: 128, hand: 'main' }, move: { dist: 0.75, from: 0.82, to: 1.28 }, track: 1.05 },
  bulwarkAdvance: { ...ACTIONS.sprintAttack, id: 'bulwarkAdvance', dur: 1.4, stamina: 28, hit: { from: 0.5, to: 0.82, dmg: 2.85, poise: 140, hand: 'main' }, move: { dist: 2.5, from: 0.05, to: 0.8 }, track: 0.38 },
});

Object.assign(ACTIONS, {
  galeStep: { ...ACTIONS.slash1, id: 'galeStep', dur: 0.72, stamina: 11, hit: { from: 0.28, to: 0.44, dmg: 1.05, poise: 18, hand: 'main' }, move: { dist: 0.95, from: 0.12, to: 0.46 }, track: 0.38 },
  galeRush: { ...ACTIONS.slash2, id: 'galeRush', dur: 0.76, stamina: 12, hit: { from: 0.26, to: 0.46, dmg: 1.1, poise: 20, hand: 'main' }, move: { dist: 1.2, from: 0.1, to: 0.5 }, track: 0.36 },
  galeCrosswind: { ...ACTIONS.slash3, id: 'galeCrosswind', dur: 0.9, stamina: 14, hit: { from: 0.36, to: 0.58, dmg: 1.3, poise: 26, hand: 'main' }, move: { dist: 0.8, from: 0.25, to: 0.62 }, track: 0.46 },
  galeFinish: { ...ACTIONS.heavy, id: 'galeFinish', dur: 1.32, stamina: 24, hit: { from: 0.72, to: 0.98, dmg: 2.6, poise: 70, hand: 'main' }, move: { dist: 1.0, from: 0.62, to: 1.02 }, track: 0.78 },
  galeTempest: { ...ACTIONS.sprintAttack, id: 'galeTempest', dur: 1.05, stamina: 19, hit: { from: 0.36, to: 0.68, dmg: 2.0, poise: 44, hand: 'main' }, move: { dist: 2.4, from: 0.03, to: 0.7 }, track: 0.34 },

  boundaryPulse: { ...ACTIONS.slash3, id: 'boundaryPulse', dur: 0.95, stamina: 15, hit: { from: 0.38, to: 0.62, dmg: 1.4, poise: 64, hand: 'main' }, move: { dist: 0.2, from: 0.35, to: 0.62 }, track: 0.52 },
  boundaryCounter: { ...ACTIONS.heavy, id: 'boundaryCounter', dur: 1.4, stamina: 22, hit: { from: 0.78, to: 1.04, dmg: 2.55, poise: 92, hand: 'main' }, move: { dist: 0.75, from: 0.66, to: 1.08 }, track: 0.86 },

  crossParry: { ...ACTIONS.parryDual, id: 'crossParry', dur: 0.66, stamina: 9, parry: [0.05, 0.34], cancel: 0.45, track: 0.12 },
  crossLunge: { ...ACTIONS.slash1, id: 'crossLunge', dur: 0.78, stamina: 13, hit: { from: 0.28, to: 0.48, dmg: 1.5, poise: 42, hand: 'main' }, move: { dist: 1.3, from: 0.12, to: 0.52 }, track: 0.4 },
  crossFeint: { ...ACTIONS.slash2, id: 'crossFeint', dur: 0.75, stamina: 12, hit: { from: 0.25, to: 0.46, dmg: 1.3, poise: 34, hand: 'main' }, move: { dist: 0.7, from: 0.1, to: 0.5 }, track: 0.34 },
  crossExecution: { ...ACTIONS.heavy, id: 'crossExecution', dur: 1.45, stamina: 25, hit: { from: 0.8, to: 1.08, dmg: 2.9, poise: 96, hand: 'main' }, move: { dist: 0.95, from: 0.64, to: 1.1 }, track: 0.9 },
  crossMaster: { ...ACTIONS.sprintAttack, id: 'crossMaster', dur: 1.0, stamina: 18, hit: { from: 0.34, to: 0.62, dmg: 2.1, poise: 68, hand: 'main' }, move: { dist: 1.9, from: 0.04, to: 0.68 }, track: 0.32 },
});

export const LIGHT_COMBO_START = 'slash1';
export const OFF_COMBO_START = 'offslash1';



// ---------------------------------------------------------------------------
// Combat rework (phase 2): branches, directional moves, shoves, finishers.
//
// These are built at the moment they start from whatever the equipped weapon
// family's own moves are (its clip, its reach, its timing), so a spear's lunge
// is a spear's lunge. Each transform takes the RESOLVED base move (clip timing
// already applied) and returns the new move.
// ---------------------------------------------------------------------------

/** Scale a resolved move's blow. */
function blow(d: ActionDef, dmg: number, poise: number): ActionDef['hit'] {
  return d.hit ? { ...d.hit, dmg, poise } : undefined;
}
/** Slow or quicken a resolved move: every time in it scales by k (k < 1 is faster). */
function retime(d: ActionDef, k: number): ActionDef {
  const sc = (v?: number) => (v === undefined ? v : v * k);
  return {
    ...d,
    dur: d.dur * k,
    hit: d.hit && { ...d.hit, from: d.hit.from * k, to: d.hit.to * k },
    combo: d.combo && { ...d.combo, from: d.combo.from * k },
    cancel: d.cancel * k,
    track: d.track * k,
    move: d.move && { ...d.move, from: d.move.from * k, to: d.move.to * k },
    iframes: d.iframes && [d.iframes[0] * k, d.iframes[1] * k],
    chargeAt: d.chargeAt,
    startAt: sc(d.startAt),
  } as ActionDef;
}

export interface Branch {
  /** the move it's built from (the family's version) */
  base: string;
  name: string;
  build(d: ActionDef): ActionDef;
}

export const BRANCHES: Record<string, Branch> = {
  // ---- strings: press heavy during the next-cut window for its branch ----
  link1: {
    base: 'sprintAttack', name: 'Rising Thrust',
    build: (d) => ({ ...d, id: 'link1', stamina: 18, dtype: 'pierce', hit: blow(d, 1.7, 50), posture: 1.3, move: { dist: 1.2, from: d.hit ? d.hit.from * 0.3 : 0.1, to: d.hit ? d.hit.to : 0.6 }, combo: { next: 'slash3', from: d.cancel * 0.9 } }),
  },
  link2: {
    base: 'slash1', name: 'Whirling Cut',
    build: (d) => ({ ...d, id: 'link2', stamina: 20, hit: blow(d, 1.4, 42), sweep: { reach: 2.4, arc: -1 }, flair: [{ kind: 'spin', from: d.hit ? d.hit.from - 0.12 : 0.2, to: d.hit ? d.hit.to + 0.1 : 0.6, amt: 1 }], combo: { next: 'slash3', from: d.cancel } }),
  },
  link3: {
    base: 'heavy', name: 'Crushing Overhead',
    build: (d) => ({ ...retime({ ...d, chargeAt: undefined }, 0.85), id: 'link3', stamina: 26, hit: blow(d, 2.4, 80), posture: 1.6, hyper: true, react: 'stagger', combo: undefined }),
  },
  delay2: {
    base: 'slash2', name: 'Hesitation Cut',
    build: (d) => ({ ...d, id: 'delay2', stamina: 16, hit: blow(d, 1.4, 34), posture: 1.25, combo: { next: 'slash3', from: d.combo?.from ?? d.cancel, heavy: 'link2' } }),
  },
  // ---- locked on: the direction you push picks the opener ----
  thrust: {
    base: 'sprintAttack', name: 'Lunge',
    build: (d) => ({ ...d, id: 'thrust', stamina: 16, dtype: 'pierce', hit: blow(d, 1.35, 34), move: { dist: 1.7, from: 0.05, to: d.hit ? d.hit.to : 0.6 }, combo: { next: 'slash2', from: d.cancel * 0.9, heavy: 'link2' } }),
  },
  retreatCut: {
    base: 'slash2', name: 'Retreating Cut',
    build: (d) => ({ ...d, id: 'retreatCut', stamina: 15, hit: blow(d, 0.95, 22), move: { dist: -1.6, from: 0.02, to: d.hit ? d.hit.to : 0.5 }, iframes: [0.02, 0.16], combo: { next: 'thrust', from: d.cancel } }),
  },
  sideSweep: {
    base: 'slash1', name: 'Side Sweep',
    build: (d) => ({ ...d, id: 'sideSweep', stamina: 15, hit: blow(d, 1.05, 26), sweep: { reach: 2.3, arc: -0.2 }, flair: [{ kind: 'bank', from: 0.05, to: d.hit ? d.hit.to + 0.1 : 0.6, amt: 0.25 }], combo: { next: 'slash2', from: d.combo?.from ?? d.cancel, heavy: 'link2' } }),
  },
  // ---- out of a guard ----
  guardCounter: {
    base: 'slash3', name: 'Guard Counter',
    build: (d) => ({ ...retime(d, 0.78), id: 'guardCounter', stamina: 14, dtype: 'pierce', hit: blow(d, 1.55, 55), posture: 1.8, hyper: true, combo: { next: 'slash1', from: d.cancel * 0.78 } }),
  },
  // ---- finisher: on a broken or downed enemy ----
  finisher: {
    base: 'heavy', name: 'Finisher',
    build: (d) => ({ ...retime({ ...d, chargeAt: undefined }, 0.9), id: 'finisher', stamina: 0, hit: blow(d, 4, 200), hyper: true, react: 'knockdown', iframes: [0, d.dur * 0.9], combo: undefined, track: d.dur * 0.6 }),
  },
};

// ---- fluid combat (docs/design/combat-flow.md) ----
Object.assign(BRANCHES, {
  // Out of a perfect dodge: a sliding cut that closes the gap (the dash is set when it starts).
  dodgeCounter: {
    base: 'sprintAttack', name: 'Counter Slide',
    build: (d: ActionDef) => ({ ...retime(d, 0.78), id: 'dodgeCounter', stamina: 0, hit: blow(d, 1.7, 60), posture: 1.6, hyper: true, iframes: [0, d.hit ? d.hit.from * 0.78 : 0.3], combo: { next: 'slash2', from: d.cancel * 0.7, heavy: 'link2' } }),
  },
  // Out of a perfect parry: straight in, while they reel.
  riposte: {
    base: 'slash3', name: 'Riposte',
    build: (d: ActionDef) => ({ ...retime(d, 0.66), id: 'riposte', stamina: 0, dtype: 'pierce', hit: blow(d, 2.2, 95), posture: 2.1, hyper: true, move: { dist: 1.1, from: 0.02, to: d.hit ? d.hit.from * 0.66 : 0.3 }, combo: { next: 'slash1', from: d.cancel * 0.6 } }),
  },
  // Out of a roll or step: a cut rising from the ground.
  risingCut: {
    base: 'slash2', name: 'Rising Cut',
    build: (d: ActionDef) => ({ ...retime(d, 0.82), id: 'risingCut', stamina: 12, hit: blow(d, 1.2, 30), move: { dist: 0.9, from: 0.02, to: d.hit ? d.hit.to * 0.82 : 0.4 }, combo: { next: 'slash3', from: (d.combo?.from ?? d.cancel) * 0.82, heavy: 'launcher' } }),
  },
  // Jump during a string: the foe goes up, and you go after it.
  launcher: {
    base: 'slash2', name: 'Launcher',
    build: (d: ActionDef) => ({ ...retime(d, 0.9), id: 'launcher', stamina: 16, hit: blow(d, 1.0, 55), launch: 8.2, posture: 1.3, move: { dist: 0.35, from: 0.05, to: d.hit ? d.hit.to : 0.4 }, combo: undefined, flair: [{ kind: 'crouch', from: 0, to: d.hit ? d.hit.from * 0.9 : 0.3, amt: 0.18 }] }),
  },
  // In the air: three cuts, then you drop (or plunge).
  airSlash1: {
    base: 'slash1', name: 'Air Cut',
    build: (d: ActionDef) => ({ ...retime(d, 0.6), id: 'airSlash1', stamina: 8, hit: blow(d, 0.9, 22), aerial: true, move: { dist: 0.35, from: 0.05, to: 0.35 }, combo: { next: 'airSlash2', from: (d.combo?.from ?? d.cancel) * 0.6 }, track: d.track * 0.6 }),
  },
  airSlash2: {
    base: 'slash2', name: 'Air Cut',
    build: (d: ActionDef) => ({ ...retime(d, 0.6), id: 'airSlash2', stamina: 8, hit: blow(d, 0.95, 22), aerial: true, move: { dist: 0.35, from: 0.05, to: 0.35 }, combo: { next: 'airSlash3', from: (d.combo?.from ?? d.cancel) * 0.6 }, track: d.track * 0.6 }),
  },
  airSlash3: {
    base: 'slash3', name: 'Falling Strike',
    build: (d: ActionDef) => ({ ...retime(d, 0.62), id: 'airSlash3', stamina: 10, hit: blow(d, 1.45, 55), aerial: true, spike: true, posture: 1.4, combo: undefined, flair: [{ kind: 'spin', from: 0.02, to: d.hit ? d.hit.to * 0.62 : 0.4, amt: 1 }] }),
  },
  // Toward another foe a few strides away: a dash that ends in a cut (the distance is set when it starts).
  dashStrike: {
    base: 'sprintAttack', name: 'Dash Strike',
    build: (d: ActionDef) => ({ ...retime(d, 0.8), id: 'dashStrike', stamina: 14, hit: blow(d, 1.3, 36), iframes: [0.02, 0.2], combo: { next: 'slash2', from: d.cancel * 0.7, heavy: 'link2' } }),
  },
  // Sprint and kick: a low slide that takes their legs (further down a slope).
  slideTackle: {
    base: 'barge', name: 'Slide Tackle',
    build: (d: ActionDef) => ({
      ...d, id: 'slideTackle', clip: undefined, clipTiming: undefined, dur: 0.86, stamina: 16, cancel: 0.62, track: 0.08,
      hit: { from: 0.1, to: 0.55, dmg: 0.6, poise: 90, hand: 'main' }, react: 'knockdown', posture: 2, sweep: { reach: 1.5, arc: 0.2 },
      move: { dist: 4.6, from: 0.02, to: 0.66 }, iframes: [0.02, 0.24], knock: 4,
      proc: (t: number) => ({ hipsDrop: sampleF([[0, 0], [0.12, 0.5], [0.66, 0.46], [1, 0]], t), spinePitch: sampleF([[0, 0], [0.12, -0.42], [0.66, -0.38], [1, 0]], t), right: { ...GUARD_R, w: 0.6 } }),
    }),
  },
  // Shield up, walking in: drive it into them.
  shieldPush: {
    base: 'shieldBash', name: 'Shield Drive',
    build: (d: ActionDef) => ({ ...d, id: 'shieldPush', stamina: 14, hit: d.hit && { ...d.hit, poise: 95 }, posture: 2.9, guardBreak: true, knock: 7, move: { dist: 1.7, from: 0.04, to: d.hit ? d.hit.to : 0.4 } }),
  },
});

/** Every move's name for the move feed (branches, and the plain moves people will see). */
export function moveLabel(id: string): string {
  const br = BRANCHES[id];
  if (br) return br.name;
  return ({ slash1: 'Cut', slash2: 'Cut', slash3: 'Cut', heavy: 'Heavy', sprintAttack: 'Charging Strike', airAttack: 'Plunge', offslash1: 'Off-hand Cut', offslash2: 'Off-hand Cut', barge: 'Kick', shieldBash: 'Shield Bash', roll: 'Roll', quickstep: 'Step', backstep: 'Backstep', vault: 'Vault', parryShield: 'Parry', parryDual: 'Parry', parryWeapon: 'Parry' } as Record<string, string>)[id] ?? id.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
}

// Over a reeling or guarding foe and down behind them.
ACTIONS.vault = {
  id: 'vault', dur: 0.62, stamina: 18, iframes: [0, 0.5], cancel: 0.46, track: 0,
  move: { dist: 3.3, from: 0.02, to: 0.5 },
  flair: [{ kind: 'hop', from: 0.02, to: 0.52, amt: 1.5 }, { kind: 'spin', from: 0.05, to: 0.55, amt: 0.5 }],
  proc: (t) => ({ hipsDrop: sampleF([[0, 0.2], [0.15, -0.1], [0.5, 0.1], [0.8, 0.2], [1, 0]], t), spinePitch: sampleF([[0, 0], [0.2, 0.35], [0.5, 0.2], [1, 0]], t), right: GUARD_R }),
};

/** The light string's heavy and delayed branches. */
export const STRING_BRANCH: Record<string, { heavy: string; delayed?: string }> = {
  slash1: { heavy: 'link1', delayed: 'delay2' },
  slash2: { heavy: 'link2' },
  slash3: { heavy: 'link3' },
};

// A shove (G): no weapon needed. Batters guards aside and breaks posture.
ACTIONS.barge = {
  id: 'barge', dur: 0.72, stamina: 14,
  proc: (t) => ({
    right: { ...GUARD_R, grip: [-0.15, 1.1, sampleF([[0, 0.2], [0.3, 0.05], [0.45, 0.42], [0.7, 0.4], [1, 0.3]], t)], w: 1 },
    spinePitch: sampleF([[0, 0], [0.25, -0.15], [0.42, 0.3], [0.7, 0.2], [1, 0]], t),
    spineYaw: sampleF([[0, 0], [0.25, 0.4], [0.42, -0.25], [1, 0]], t),
    hipsDrop: sampleF([[0, 0], [0.25, 0.1], [0.5, 0.04], [1, 0]], t),
  }),
  hit: { from: 0.3, to: 0.46, dmg: 0.35, poise: 62, hand: 'main' }, dtype: 'blunt', posture: 2.2, guardBreak: true, react: 'stagger',
  sweep: { reach: 1.75, arc: 0.45 }, move: { dist: 1.0, from: 0.22, to: 0.46 }, cancel: 0.5, track: 0.28,
  // The hero's Mixamo front kick, when it's loaded.
  clip: 'kick',
  clipTiming: { dur: 1.167, speed: 1.3, hit: { from: 0.4, to: 0.62, dmg: 0.35, poise: 62, hand: 'main' }, cancel: 0.78, track: 0.36 },
};
// The same with a shield: the rim driven into them.
ACTIONS.shieldBash = {
  ...ACTIONS.barge, id: 'shieldBash', stamina: 16,
  proc: (t) => ({
    left: { ...SHIELD_BLOCK_L, grip: [0.08, 1.22, sampleF([[0, 0.3], [0.25, 0.2], [0.42, 0.62], [0.7, 0.55], [1, 0.36]], t)], w: 1 },
    right: GUARD_R,
    spinePitch: sampleF([[0, 0], [0.25, -0.1], [0.42, 0.28], [1, 0]], t),
    spineYaw: sampleF([[0, 0], [0.25, -0.35], [0.42, 0.3], [1, 0]], t),
  }),
  hit: { from: 0.28, to: 0.46, dmg: 0.55, poise: 75, hand: 'main' }, posture: 2.6,
  // The shield's own thrust (the parry clip, played slower and driven forward).
  clip: 'parry_shield',
  clipTiming: { dur: 0.458, speed: 0.7, hit: { from: 0.12, to: 0.32, dmg: 0.55, poise: 75, hand: 'main' }, cancel: 0.4, track: 0.14 },
};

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
  /** at least this reaction on every blow */
  react?: Reaction;
  /** batters a raised guard aside */
  guardBreak?: boolean;
  /** hits by reach instead of the blade's sweep: everything within `reach` m in front (cos > arc) */
  sweep?: { reach: number; arc: number };
  /** the player can't be staggered through this move */
  hyper?: boolean;
  /** the next cut in the chain, and when it may follow */
  combo?: { next: string; from: number };
  cancel: number; // committed until this time: then you may roll, guard, or walk out of it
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
  /** the clip's own time at action time `t` (default: the same): a clip held, or run backwards */
  clipAt?: (t: number) => number;
  /** procedural flourishes layered over the clip (skills): see Flair */
  flair?: Flair[];
  /** drives a small foe back this many m/s (into walls, fences, braziers, water, off ledges) */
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
    hit: { from: 0.9, to: 1.15, dmg: 1.75, poise: 78, hand: 'main' },
    cancel: 1.3, track: 1.0, weaponSpeed: true,
    clipTiming: { dur: 2.33, startAt: 0.95, hit: { from: 1.0, to: 1.32, dmg: 1.75, poise: 78, hand: 'main' }, cancel: 1.75, track: 1.1 },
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
    id: 'roll', dur: 0.78, stamina: 14, clip: 'roll',
    iframes: [0, 0.43], roll: { dist: 4.4 }, cancel: 0.66, track: 0.02,
    // Mixamo "Stand To Roll" (2.33 s) at 1.9x, from 0.22 s in: the slow
    // crouch of the stand-up start is skipped, so the roll starts as you
    // press. Times here are clip seconds: untouchable for the first 0.43 s
    // of real time, free to act from 1.55 s (0.7 s real), before the get-up
    // finishes. Armour weight changes it (rules.ts ROLL_WEIGHT).
    clipTiming: { dur: 2.33, speed: 1.9, startAt: 0.22, iframes: [0.22, 1.04], cancel: 1.55, track: 0.3 },
  },
  backstep: {
    id: 'backstep', dur: 0.55, stamina: 9, clip: 'backstep',
    iframes: [0, 0.2], roll: { dist: 2, back: true }, cancel: 0.4, track: 0,
    proc: (t) => ({ spinePitch: sampleF([[0, 0], [0.3, -0.2], [1, 0]], t), hipsDrop: sampleF([[0, 0], [0.3, 0.08], [1, 0]], t) }),
  },
  // A slow swallow from the hip: you can walk, not fight, and anything can hit you.
  drink: {
    id: 'drink', dur: 1.55, stamina: 0, event: { at: 0.85, name: 'drink' }, cancel: 1.3, track: 0,
    proc: (t) => {
      const up = sampleF([[0, 0], [0.24, 1], [0.74, 1], [1, 0]], t), tip = sampleF([[0, 0], [0.3, 0], [0.46, 1], [0.7, 1], [0.85, 0], [1, 0]], t);
      return {
        left: { grip: [0.24 - 0.2 * up, 0.98 + 0.52 * up + 0.03 * tip, 0.18 + 0.05 * up], dir: n([-0.1 * up, 1 - 0.75 * tip, -0.15 - 0.85 * tip]), normal: n([-0.4, 0, -1]), w: Math.min(1, up * 1.3), pole: [0.8, 0.9, 0.2] },
        headPitch: -0.32 * tip, spinePitch: -0.1 * tip,
      };
    },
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
  // Off your feet: down longer, and nothing more can land until you are nearly up.
  knockdown: {
    id: 'knockdown', dur: 1.8, stamina: 0, clip: 'death', cancel: 1.7, iframes: [0.3, 1.65], track: 0,
    // There is no get-up clip: the fall runs, holds on the ground, then plays back up.
    clipAt: (t) => sampleF([[0, 0.4], [0.42, 1.7], [0.95, 1.9], [1.8, 0.15]], t),
    proc: (t) => ({ spinePitch: sampleF([[0, 0], [0.15, -0.7], [0.6, -0.4], [1, 0]], t), hipsDrop: sampleF([[0, 0], [0.18, 0.5], [0.6, 0.45], [1, 0]], t) }),
  },
};

// ---------------------------------------------------------------------------
// Attacks built from the equipped weapon's own moves (its clip, its reach, its
// pace), so a spear's roll attack is a spear's thrust. Each takes the resolved
// base move (clip timing already applied) and returns the new one.
// ---------------------------------------------------------------------------

export interface BuiltMove {
  /** the weapon's move it is built from */
  base: string;
  /** how much faster than that move it plays */
  rate?: number;
  build(d: ActionDef): ActionDef;
}

export const BUILT: Record<string, BuiltMove> = {
  // Out of a roll or a backstep: straight up into them.
  rollAttack: {
    base: 'sprintAttack', rate: 1.12,
    build: (d) => ({ ...d, stamina: Math.round(d.stamina * 0.75), hit: d.hit && { ...d.hit, dmg: 1.15, poise: Math.max(24, d.hit.poise * 0.6) }, move: { dist: 1.3, from: 0.02, to: d.hit?.from ?? 0.4 }, combo: { next: 'slash2', from: d.cancel * 0.94 } }),
  },
  // Heavy, right after a block: the blow you just caught, returned.
  guardCounter: {
    base: 'slash3', rate: 1.25,
    build: (d) => ({ ...d, stamina: Math.round(d.stamina * 1.1), hit: d.hit && { ...d.hit, dmg: 1.75, poise: Math.max(72, d.hit.poise * 1.9) }, hyper: true, combo: undefined }),
  },
  // An enemy down on its knee: everything you have, brought down on it.
  critical: {
    base: 'heavy',
    build: (d) => ({ ...d, chargeAt: undefined, stamina: 0, weaponSpeed: false, hyper: true, iframes: [0, d.dur], combo: undefined, track: d.hit?.from ?? 0.4 }),
  },
  // Reeling from a parry, or turned away: the point, straight through.
  stab: {
    base: 'sprintAttack',
    build: (d) => ({ ...d, stamina: 0, dtype: 'pierce', weaponSpeed: false, hyper: true, iframes: [0, d.dur], combo: undefined, track: d.hit?.from ?? 0.4 }),
  },
};

/** What a move is called (the Sandbox's move list and read-outs). */
export function moveLabel(id: string): string {
  return ({
    slash1: 'Light attack', slash2: 'Second cut', slash3: 'Third cut', offslash1: 'Off-hand attack', offslash2: 'Off-hand attack',
    heavy: 'Heavy attack', sprintAttack: 'Running attack', rollAttack: 'Rolling attack', airAttack: 'Jump attack', guardCounter: 'Guard counter',
    critical: 'Critical hit', stab: 'Critical hit', roll: 'Roll', backstep: 'Backstep', drink: 'Drink',
    parryShield: 'Parry', parryDual: 'Parry', parryWeapon: 'Parry', stagger: 'Staggered', guardBreak: 'Guard broken', knockdown: 'Knocked down',
    castFireball: 'Spell', castHeal: 'Spell',
  } as Record<string, string>)[id] ?? id;
}

import type { AttackKind } from '../combat/core';
import type { ProcPose, V3 } from '../player/rigLayer';
import { BOW_CARRY, drawPose } from '../items/weapons/bow';
import { curve, hand, n3, type Track } from '../items/weapons/kit';

// What the big fighters do (enemies/orc.ts runs it). Every swing is a slow
// raise you can read, a short beat in which it no longer turns, the blow, and a
// recovery that is yours (docs/design/combat.md). Times are clip seconds unless
// a line says otherwise; the windows are measured from the blade itself.

export interface WarBlow {
  from: number;
  to: number;
  dmg: number;
  poise: number;
  kind?: AttackKind;
  /** struck with the weapon (default), a foot, the open hand, or the ground around the landing */
  by?: 'blade' | 'foot' | 'hand' | 'quake';
  knock?: number;
}

export interface WarMove {
  id: string;
  name: string;
  /** null: held entirely by `pose` over the standing stance */
  clip: string | null;
  speed: number;
  /** real seconds from the first sign to the first blow, the held beat included */
  tell: number;
  /** clip second to begin at */
  start?: number;
  /** the held beat: real seconds, give or take `sway`, at clip second `holdAt` */
  hold?: number;
  sway?: number;
  holdAt?: number;
  /** real seconds before the blow in which it no longer turns */
  commit?: number;
  blows: WarBlow[];
  end?: number;
  /** pace of the recovery (less is a longer opening) */
  settle?: number;
  /** the most it steps in with each blow (metres; less when you are nearer), from `lead` clip seconds before it */
  lunge?: number;
  lead?: number;
  /** a rush instead: real seconds before the first blow it starts, over by the middle of it */
  dash?: number;
  /** leaps onto you: in the air between these clip seconds, at most `max` metres */
  leap?: { from: number; to: number; max: number };
  /** the blade goes all the way round */
  sweep?: boolean;
  /** how fast it turns with you through the raise (radians a second) */
  turn?: number;
  /** distance it is made from */
  reach: number;
  minRange?: number;
  weight: number;
  /** real seconds before it is chosen again */
  cooldown?: number;
  next?: string[];
  /** the chance to go straight on into one of them, in each phase of the fight */
  chain?: [number, number, number];
  /** not before this phase of the fight (0, 1, 2) */
  phase?: number;
  /** good when you are behind it, or hiding behind a shield */
  answers?: 'behind' | 'guard';
  /** the left hand lets go of the sword */
  oneHand?: boolean;
  pose?: (t: number) => ProcPose;
  /** the last blow splits the ground in a line ahead */
  fissure?: boolean;
  /** the war bow (its own sequence, below) */
  bow?: boolean;
}

/** The whole set shares these: big bodies in heavy armour with one weapon. */
const BASIC: WarMove[] = [
  { id: 'cleave', name: 'Shoulder cut', clip: 'attack_light_1', speed: 0.95, tell: 0.95, holdAt: 0.38, blows: [{ from: 0.52, to: 0.72, dmg: 34, poise: 60 }], end: 1.35, lunge: 1.6, reach: 3.2, weight: 3, next: ['backcut', 'held'], chain: [0.35, 0.5, 0.6] },
  { id: 'backcut', name: 'Rising backhand', clip: 'attack_light_3', start: 0.3, speed: 0.95, tell: 0.7, holdAt: 0.62, blows: [{ from: 0.7, to: 0.9, dmg: 30, poise: 55 }], end: 1.4, lunge: 1.5, reach: 3.6, weight: 0 },
  { id: 'held', name: 'Held cut', clip: 'attack_light_1', speed: 1, tell: 1.65, hold: 0.8, holdAt: 0.38, blows: [{ from: 0.52, to: 0.72, dmg: 42, poise: 85, kind: 'heavy' }], end: 1.4, lunge: 1.8, turn: 1.7, reach: 3.2, weight: 1.2, cooldown: 5 },
  { id: 'sweep', name: 'Full-circle cut', clip: 'attack_heavy', speed: 0.9, tell: 1.1, holdAt: 0.42, blows: [{ from: 0.66, to: 0.9, dmg: 36, poise: 80, kind: 'heavy' }], end: 1.6, lunge: 1.2, sweep: true, reach: 3.2, weight: 1.5, cooldown: 4, answers: 'behind' },
  { id: 'combo', name: 'Three-cut string', clip: 'skill_combo', speed: 1, tell: 0.95, holdAt: 0.36, blows: [{ from: 0.58, to: 0.78, dmg: 24, poise: 45 }, { from: 1.13, to: 1.32, dmg: 24, poise: 45 }, { from: 2.36, to: 2.52, dmg: 36, poise: 80, kind: 'heavy' }], end: 3.3, lunge: 1.3, reach: 3.2, weight: 1.6, cooldown: 7 },
  { id: 'slam', name: 'Leaping slam', clip: 'attack_leap', speed: 0.95, tell: 1.35, holdAt: 0.26, leap: { from: 0.33, to: 1.12, max: 11 }, blows: [{ from: 1.12, to: 1.25, dmg: 42, poise: 150, kind: 'unblockable', by: 'quake', knock: 4 }], end: 2.2, reach: 12, minRange: 4.5, weight: 2, cooldown: 6 },
  { id: 'kick', name: 'Guard breaker', clip: 'kick', speed: 1, tell: 0.6, holdAt: 0.24, blows: [{ from: 0.36, to: 0.54, dmg: 14, poise: 90, by: 'foot', knock: 7, kind: 'heavy' }], end: 1, lunge: 1.2, reach: 2.7, weight: 0.8, cooldown: 4, answers: 'guard' },
];

/** Trolls, the Gravewood's abomination, Varga and Ulgra. */
export const BRAWLER_MOVES = BASIC;

// ---- Grukk ---------------------------------------------------------------------

/** The open left hand comes up beside his ear, reaches out and closes. */
const GRAB: Track = {
  grip: [[0, [0.4, 1.0, 0.25]], [0.45, [0.5, 1.5, 0.02]], [0.62, [0.46, 1.52, 0.0]], [0.8, [0.04, 1.32, 0.82]], [1.0, [0.02, 1.28, 0.8]], [1.35, [0.42, 0.98, 0.42]], [1.7, [0.4, 1.0, 0.3]]],
  dir: [[0, n3([0.2, 1, 0.3])], [0.5, n3([-0.2, 1, 0.1])], [0.8, n3([-1, 0.35, 0.2])], [1.05, n3([-1, 0.3, 0.2])], [1.5, n3([0.1, 1, 0.3])]],
  normal: [[0, n3([-1, 0, 0.3])], [0.5, n3([-0.2, 0, 1])], [0.8, n3([0.1, 0.1, 1])], [1.05, n3([0.1, 0, 1])], [1.5, n3([-1, 0, 0.3])]],
  pole: [0.8, 0.9, -0.3],
};
/** The sword held low and wide while the other hand does the work. */
const ASIDE: V3 = [-0.46, 0.88, 0.1];
const grab = (t: number): ProcPose => {
  const w = curve([[0, 0], [0.25, 1], [1.35, 1], [1.7, 0]], t);
  return {
    left: hand(GRAB, t, w),
    right: { grip: ASIDE, dir: n3([-0.35, -0.25, 0.9]), normal: n3([0.9, 0.1, 0.3]), w: w * 0.9, pole: [-0.9, 1.1, -0.4] },
    spineYaw: curve([[0, 0], [0.5, 0.5], [0.62, 0.52], [0.8, -0.6], [1.05, -0.55], [1.7, 0]], t),
    spinePitch: curve([[0, 0], [0.55, -0.12], [0.8, 0.28], [1.05, 0.25], [1.7, 0]], t),
    hipsDrop: curve([[0, 0], [0.5, 0.08], [0.8, 0.14], [1.7, 0]], t),
    curl: { l: curve([[0, 0.6], [0.35, 0.05], [0.8, 0.1], [0.88, 1], [1.4, 0.9], [1.7, 0.6]], t) },
  };
};

/**
 * Grukk, the first true boss: a swordsman who is not in a hurry.
 *
 * From the start he cuts from the shoulder and may answer his own cut, holds
 * the same raise a beat too long for anyone who rolls early, comes full circle
 * on whoever gets behind him, and lowers into the Still Blade: dead still, sword
 * back, then seven metres in one cut. Far off he plants the sword in the ground
 * and takes the war bow off his back; get to him before he is done and he tears
 * the sword out through you. At 60% he adds the kick-and-split, the grab and the
 * blow that splits the floor. At 25% the big cuts run into each other.
 */
export const GRUKK_MOVES: WarMove[] = [
  ...BASIC.map((m): WarMove => (m.id === 'cleave' ? { ...m, next: ['backcut', 'backcut', 'held'], chain: [0.45, 0.6, 0.75] } : m.id === 'slam' ? { ...m, weight: 1.2, cooldown: 9 } : m)),
  { id: 'still', name: 'The Still Blade', clip: 'attack_light_3', start: 0.34, speed: 0.8, tell: 1.75, hold: 1, sway: 0.35, holdAt: 0.63, commit: 0.5, blows: [{ from: 0.71, to: 0.92, dmg: 46, poise: 95, kind: 'heavy' }], end: 1.45, settle: 0.6, lunge: 6, dash: 0.3, turn: 2.2, reach: 7.5, minRange: 3, weight: 2.4, cooldown: 7, next: ['sweep', 'backcut'], chain: [0, 0, 0.6] },
  { id: 'split', name: 'Kick and split', clip: 'skill_spin', speed: 1, tell: 0.95, holdAt: 0.42, blows: [{ from: 0.76, to: 0.92, dmg: 14, poise: 60, by: 'foot', knock: 3 }, { from: 1.29, to: 1.44, dmg: 40, poise: 90, kind: 'heavy' }], end: 2.15, lunge: 1.5, reach: 3, weight: 1.4, cooldown: 6, phase: 1 },
  { id: 'grab', name: 'Iron grip', clip: null, speed: 1, tell: 1, holdAt: 0.62, blows: [{ from: 0.74, to: 0.9, dmg: 38, poise: 0, kind: 'grab', by: 'hand', knock: 3 }], end: 1.7, settle: 0.6, lunge: 1.9, lead: 0.12, reach: 3, weight: 1, cooldown: 8, phase: 1, answers: 'guard', pose: grab, oneHand: true },
  { id: 'earth', name: 'Earthsplitter', clip: 'skill_combo', start: 1.7, speed: 0.95, tell: 1.35, holdAt: 1.84, blows: [{ from: 2.36, to: 2.5, dmg: 40, poise: 110, kind: 'heavy' }], end: 3.35, settle: 0.42, reach: 11, weight: 1.6, cooldown: 8, phase: 1, fissure: true },
  { id: 'bow', name: 'War bow', clip: null, speed: 1, tell: 1.1, blows: [], reach: 40, minRange: 7.5, weight: 3, cooldown: 7, bow: true },
  // Only out of the bow: he takes the planted sword back the hard way.
  { id: 'uproot', name: 'Uprooting cut', clip: 'attack_light_3', start: 0.3, speed: 1, tell: 0.85, holdAt: 0.62, blows: [{ from: 0.7, to: 0.92, dmg: 38, poise: 85, kind: 'heavy' }], end: 1.45, lunge: 1.8, turn: 3.4, reach: 4.5, weight: 0 },
];

/** Ulgra, the exile: the common set, and she splits the ground from the second phase on. */
export const ULGRA_MOVES: WarMove[] = [...BRAWLER_MOVES, GRUKK_MOVES.find((m) => m.id === 'earth')!];

// ---- the war bow (real seconds) --------------------------------------------------

export const BOW = {
  /** the sword goes into the ground */
  planted: 0.55,
  /** the bow comes off his back */
  inHand: 1.05,
  /** ready for the first arrow */
  ready: 1.4,
  draw: 1.1,
  gap: 0.4,
  /** bow back over the shoulder, sword back in the hand */
  stow: 0.35,
  away: 0.95,
};
/** Where he stands the sword, in his own metres (+Z ahead, +X left). */
export const PLANT: { grip: V3; dir: V3; normal: V3 } = { grip: [-0.4, 0.94, 0.44], dir: n3([0.04, -1, 0.1]), normal: n3([1, 0.04, 0]) };

const DRIVE: Track = {
  grip: [[0, [-0.34, 1.1, 0.34]], [0.34, [-0.4, 1.42, 0.4]], [0.55, PLANT.grip], [0.75, PLANT.grip]],
  dir: [[0, n3([-0.2, -0.7, 0.5])], [0.3, PLANT.dir], [0.75, PLANT.dir]],
  normal: [[0, PLANT.normal], [0.75, PLANT.normal]],
  pole: [-0.9, 1.5, -0.2],
};
/** Over the left shoulder to the bow, then out in front with it. */
const REACH: Track = {
  grip: [[0.6, [0.34, 1.0, 0.25]], [0.95, [0.3, 1.52, -0.12]], [1.08, [0.3, 1.52, -0.1]], [1.4, BOW_CARRY.grip]],
  dir: [[0.6, n3([0, 1, 0.2])], [1.08, n3([0.2, 0.95, -0.1])], [1.4, BOW_CARRY.dir]],
  normal: [[0.6, BOW_CARRY.normal], [1.4, BOW_CARRY.normal]],
  pole: [0.9, 1.3, 0.1],
};

/** Planting the sword and taking up the bow. */
export function plantPose(t: number): ProcPose {
  return {
    right: hand(DRIVE, t, curve([[0, 0], [0.2, 1], [0.62, 1], [0.95, 0]], t)),
    left: t < BOW.ready ? hand(REACH, t, curve([[0.55, 0], [0.85, 1]], t)) : BOW_CARRY,
    spinePitch: curve([[0, 0], [0.32, -0.12], [0.55, 0.24], [0.9, 0]], t),
    spineYaw: curve([[0.6, 0], [0.95, 0.3], [1.4, 0]], t),
    hipsDrop: curve([[0, 0], [0.3, 0], [0.55, 0.12], [0.95, 0.02], [1.4, 0]], t),
    curl: { r: curve([[0.55, 1], [0.7, 0.2]], t) },
  };
}

/** One arrow: `t` seconds into the draw. */
export function shotPose(t: number, pitch: number, raised: number): ProcPose {
  const pull = curve([[0.25, 0], [BOW.draw - 0.2, 1], [BOW.draw, 1], [BOW.draw + 0.04, 0.35]], t);
  return drawPose(pull, pitch, raised);
}

/** The bow goes back and the hand finds the hilt (`hilt`: where it stands now, in his own metres). */
export function stowPose(t: number, hilt: V3): ProcPose {
  return {
    left: { ...hand(REACH, BOW.ready - (t / BOW.stow) * (BOW.ready - BOW.inHand), curve([[0, 1], [BOW.stow, 1], [BOW.away, 0]], t)) },
    right: { grip: hilt, dir: PLANT.dir, normal: PLANT.normal, w: curve([[0, 0], [BOW.stow, 1], [0.55, 1], [BOW.away, 0]], t), pole: DRIVE.pole },
    spinePitch: curve([[0, 0], [BOW.stow, 0.16], [0.6, 0.1], [BOW.away, 0]], t),
    hipsDrop: curve([[0, 0], [BOW.stow, 0.08], [BOW.away, 0]], t),
  };
}

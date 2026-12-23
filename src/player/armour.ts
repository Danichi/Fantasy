// Armour: every worn piece turns aside a share of each blow, always. There is
// no second bar to wear down; heavier armour also gives you poise
// (defence.ts) and a slower roll (moves.ts).
//
//   share turned aside = armour / (armour + 30), at most 60%
//   arrows and bolts find the gaps: three quarters of that
//   fire goes through steel: six tenths of it

const K = 30;
const CAP = 0.6;

/** The share of a blow this much armour turns aside. */
export function armourCut(armorValue: number) {
  return armorValue > 0 ? Math.min(CAP, armorValue / (armorValue + K)) : 0;
}

/** What is left of a blow (0..1) once armour has had its share. */
export function armourKeeps(armorValue: number, blow: { projectile?: boolean; burn?: number }) {
  return 1 - armourCut(armorValue) * (blow.projectile ? 0.75 : 1) * (blow.burn ? 0.6 : 1);
}

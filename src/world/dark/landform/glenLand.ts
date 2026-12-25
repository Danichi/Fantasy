import { valleyRiver } from '../../glen/layout.js';
import { noise3 } from '../masonry/mason';
import { mix, smooth, wave } from './strip';

// Elder Glen's own land in the Dark. Where the village stands there was once a
// city: three great terraces, walled, stepping up from the river to the west.
// North-east of it the First Wound is a clean round crater with a black lake in
// it. Both are the living land's own tiles with their heights changed: what is
// steep in them stands behind masonry (glenDark.ts), whose walks are WALK wide
// because the land is only sampled every two metres.

export interface Box { x0: number; x1: number; z0: number; z1: number }

/** Heights of the three terraces, from the river up. */
export const LEVELS = [9, 16.5, 24] as const;
/** how wide the masonry on a terrace's edge is: the land steps up somewhere under it */
export const WALK = 5;
const STEP_AT = 2.5;

type Pt = [number, number];
/** a line given as x at some z's, joined smoothly */
const along = (pts: Pt[]) => (z: number) => {
  if (z <= pts[0]![1]) return pts[0]![0];
  for (let i = 1; i < pts.length; i++) if (z <= pts[i]![1]) return mix(pts[i - 1]![0], pts[i]![0], smooth(pts[i - 1]![1], pts[i]![1], z));
  return pts[pts.length - 1]![0];
};
/** The faces of the three walls that look east, x at z (their tops: they batter outward below). */
export const FACES = [(z: number) => valleyRiver(z) - 10.8 - 1.5 * Math.cos(z * 0.067) - 3.2, along([[-26, -116], [-19, -86], [-13, -50], [-5, -14], [-5, 34], [-9, 46]]), along([[-52, -96], [-46, -62], [-42, -24], [-42, 24]])] as const;
/** z of the south and north ends of each terrace, and x of its west side */
export const SOUTH = [50, 46, 24] as const, NORTH = [-120, -116, -96] as const, WEST = [-60, -66, -84] as const;

/** The threshing court, sunk in the lowest terrace. */
export const COURT = { x: 5.5, z: -38, r: 9.2, deep: 2.8 };
/** where the river wall has gone into the river: how much of it, 0..1 */
export const fallen = (z: number) => smooth(-76, -92, z) * smooth(-126, -112, z);
/** a slide of broken wall from the second terrace down to the first */
export const SLIDE = { z: -70, w: 5.5 };

/** The First Wound. */
export const WOUND = { x: 240, z: -170, isle: 14.5, shore: 38, rim: 54, out: 84, level: 8 };
/** the way down into it, toward the great wheel */
export const WOUND_WAY = Math.atan2(64, -54);
export const GREAT_WHEEL: Pt = [178, -84];

export const GLEN_BOX: Box = { x0: -92, x1: 84, z0: -126, z1: 74 };
export const WOUND_BOX: Box = { x0: WOUND.x - WOUND.out - 2, x1: WOUND.x + WOUND.out + 2, z0: WOUND.z - WOUND.out - 2, z1: WOUND.z + WOUND.out + 2 };
export const inBox = (b: Box, x: number, z: number) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;

/** How far inside terrace i a place is (m; negative outside). */
export function inside(i: number, x: number, z: number) {
  return Math.min(FACES[i]!(z) - x, SOUTH[i]! - z, z - NORTH[i]!, x - WEST[i]!);
}

/** How the ground lies d metres in from a terrace's edge: a hand lower under the masonry, so it never comes up through the paving there. */
const under = (d: number, worn: number) => worn * smooth(WALK - 1, WALK + 2.5, d) - 0.22 * (1 - smooth(WALK - 1.2, WALK + 0.8, d));

function city(x: number, z: number, was: number) {
  const worn = (noise3(x * 0.16, 2, z * 0.16) - 0.5) * 0.34;
  let y = was;
  // The lowest runs out into the fields to the south, with no wall there.
  const d1 = Math.min(FACES[0](z) - x, z - NORTH[0], x - WEST[0]);
  if (d1 > STEP_AT && z < 72) {
    let top = LEVELS[0] + under(d1, worn);
    // (gone into the river: it slopes away to the water)
    const f = fallen(z);
    if (f > 0) top = mix(top, mix(0.4, top, smooth(1, 21, d1 + wave(z / 7, 5) * 3)), f);
    y = z > SOUTH[0] ? Math.max(was, mix(top, was, smooth(SOUTH[0], 70, z))) : top;
    const c = Math.hypot(x - COURT.x, z - COURT.z);
    if (c < COURT.r + STEP_AT) y = LEVELS[0] - COURT.deep;
  }
  const d2 = inside(1, x, z), d3 = inside(2, x, z);
  if (d2 > STEP_AT) y = LEVELS[1] + under(d2, worn);
  if (d3 > STEP_AT) y = LEVELS[2] + under(d3, worn);
  // The slide.
  const s = 1 - smooth(SLIDE.w * 0.55, SLIDE.w * 1.25, Math.abs(z - SLIDE.z + wave(x / 5, 9)));
  if (s > 0) { const e = x - FACES[1](z); if (e > -8 && e < 8) y = mix(y, mix(LEVELS[1], LEVELS[0], smooth(-7.5, 7.5, e)) + worn, s); }
  return y;
}
function wound(x: number, z: number, was: number) {
  const W = WOUND, dx = x - W.x, dz = z - W.z, r0 = Math.hypot(dx, dz);
  if (r0 > W.out) return was;
  const a = Math.atan2(dz, dx), ca = Math.cos(a), sa = Math.sin(a), r = r0 + wave(ca * 2.2 + 5, 3 + sa) * 2.4;
  // Fluted, as if by teeth.
  const flute = Math.sin(a * 23 + noise3(ca * 2, sa * 2, 4) * 7) * 0.9 * smooth(W.shore + 1, W.shore + 11, r) * (1 - smooth(W.rim - 3, W.rim + 5, r));
  const lip = Math.max(was, 16 + noise3(ca * 3, 7, sa * 3) * 5) + 1.8;
  let y: number;
  if (r < W.shore) y = mix(W.level + 2 + (noise3(x * 0.2, 1, z * 0.2) - 0.5) * 0.4, W.level - 3.4, smooth(W.isle, W.isle + 5.5, r)) + 3.6 * smooth(W.shore - 7, W.shore, r);
  else y = mix(W.level + 0.2, lip, smooth(W.shore - 2, W.rim, r) ** 0.85) + flute;
  y = mix(y, was, smooth(W.rim, W.out - 2, r));
  // The way down, and the bar it goes out to the island on.
  let t = a - WOUND_WAY; t = Math.atan2(Math.sin(t), Math.cos(t));
  const off = Math.abs(t) * r0, way = Math.cos(t) > 0 ? 1 - smooth(2.6, 7.5, off) : 0;
  if (way > 0 && r0 > W.isle) y = mix(y, r0 < W.shore ? Math.max(W.level - 0.5, y) : mix(W.level + 0.3, was, smooth(W.shore, W.out - 12, r0)), way);
  return y;
}

/** The land's height here in the Dark, given what it is in the living world. */
export function glenShape(x: number, z: number, was: number) {
  if (inBox(GLEN_BOX, x, z)) return city(x, z, was);
  if (inBox(WOUND_BOX, x, z)) return wound(x, z, was);
  return was;
}
/** Water the living world doesn't have: the lake in the crater. */
export function glenWater(x: number, z: number, ground: number): number | null {
  return ground < WOUND.level && Math.hypot(x - WOUND.x, z - WOUND.z) < WOUND.shore + 9 ? WOUND.level : null;
}

/** The stone wheat: a hill of it south of the city, with a sunwheel trodden in it. */
export const FIELD = { x: 0, z: 119, rx: 74, rz: 58, wheel: 41 };
/** 0 nothing grows .. 1 it stands thick */
export function wheatAt(x: number, z: number) {
  const dx = x - FIELD.x, dz = z - FIELD.z, e = Math.hypot(dx / FIELD.rx, dz / FIELD.rz) + (noise3(x * 0.05, 3, z * 0.05) - 0.5) * 0.22;
  if (e > 1) return 0;
  const r = Math.hypot(dx, dz), R = FIELD.wheel, a = Math.atan2(dz, dx) + Math.PI / 8, w = (noise3(x * 0.3, 8, z * 0.3) - 0.5) * 0.7;
  // Rim, hub and eight spokes, trodden flat; and the lane in from the city, through one of them.
  let bare = Math.max(1 - smooth(1.7, 2.6, Math.abs(r - R + 2) + w), 1 - smooth(5, 6, r + w));
  const s = (a / (Math.PI / 4) - Math.round(a / (Math.PI / 4))) * (Math.PI / 4);
  if (r < R) bare = Math.max(bare, 1 - smooth(1.3, 2.1, Math.abs(Math.sin(s)) * r + w));
  if (dz < 0 && r > R - 4) bare = Math.max(bare, 1 - smooth(2, 2.8, Math.abs(dx - 6) + w));
  return (1 - bare) * smooth(1, 0.9, e) * smooth(0.16, 0.34, noise3(x * 0.09 + 7, 1, z * 0.09));
}

/** How much of a spot the Glen's ruins, lake and fields keep for themselves: 1 all of it. */
export function glenClaims(x: number, z: number) {
  if (inBox(GLEN_BOX, x, z)) {
    const d = Math.max(inside(0, x, z), inside(1, x, z), inside(2, x, z));
    if (d > -4) return 1;
    // (the stairs, the bridge and the foot of the western wall)
    if (x < -84 + 4 || (Math.abs(z - 12) < 7 && x > 40)) return 1;
  }
  if (x > -122 && x < -80 && Math.abs(z) < 9) return 1;
  if (x > 40 && x < 114 && Math.abs(z - 12) < 11) return 1;
  if (wheatAt(x, z) > 0.02 || Math.hypot((x - FIELD.x) / FIELD.rx, (z - FIELD.z) / FIELD.rz) < 0.9) return 1;
  const r = Math.hypot(x - WOUND.x, z - WOUND.z);
  if (r < WOUND.rim + 3) return 1;
  if (r < WOUND.out && noise3(x * 0.2, 1, z * 0.2) < 0.75) return 1;
  return Math.hypot(x - GREAT_WHEEL[0], z - GREAT_WHEEL[1]) < 17 ? 1 : 0;
}

/** Open places in the city where the dead gather. */
export const GLEN_PACKS: Pt[] = [[22, 12], [-24, -18], [-14, 20], [-70, -14]];

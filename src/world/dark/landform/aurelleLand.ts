import { livingHeightAt } from '../../terrainHeight';
import { noise3 } from '../masonry/mason';
import { mix, smooth, Strip, wave, type Knot, type StripSpec } from './strip';
import type { Box } from './glenLand';

// Port Aurelle's land in the Dark, and nothing of today's is in it: no headland,
// no harbour, no hill for a castle. The sea once drew back from here for a
// hundred years, and in the dry bed they dug a harbour for when it came home:
// five quays, one below another, thirty-six metres down from the old shore, and
// across its mouth a wall with a gate in it to let the water in. The gate was
// never opened. The sea came back, and stands against it still.
//
// Everything is laid out round the middle of the basin, on an axis that runs
// from the gate up the great stair to where the sun hangs. `s` is metres along
// it toward the sun, `t` to its right; `r` and `a` the same in the round, a in
// degrees: 0 the stair, 180 the gate, right positive.

const D = Math.PI / 180;
export const MID = { x: 4140, z: -1260 };
const AX = Math.cos(-124 * D), AZ = Math.sin(-124 * D);
export const world = (s: number, t: number): [number, number] => [MID.x + AX * s - AZ * t, MID.z + AZ * s + AX * t];
export const local = (x: number, z: number): [s: number, t: number] => { const dx = x - MID.x, dz = z - MID.z; return [dx * AX + dz * AZ, -dx * AZ + dz * AX]; };
/** a place given round the middle: metres out, degrees from the stair */
export const round = (r: number, a: number): [number, number] => world(Math.cos(a * D) * r, Math.sin(a * D) * r);
/** turn about Y that looks along the axis toward the sun (for things modelled facing +z) */
export const SUNWARD = Math.atan2(AX, AZ);

/** The sea's own level, here as everywhere. */
export const SEA = -1.2;
/** Heights: the old shore, four quays below it, and the harbour's floor. */
export const QUAYS = [25, 12.5, 0.5, -11.5, -23.5] as const;
export const FLOOR = -36;
/** how far out each quay's wall stands (its top edge) */
export const EDGE = [222, 190, 160, 129, 100] as const;
/** the quays run round from here to here */
export const FROM = -80, TO = 58;
export const WALK = 5;
const STEP_AT = 2.5;
/** The sea wall: it spans the mouth from -`MOUTH` round to +`MOUTH`. */
export const MOUTH = 138;
export const WALL = { r: 212, thick: 13, level: 9 };
/** Where the wall's head has gone and the sea comes over: middle, half width (degrees). */
export const BREACH = { a: -157, half: 2.6 };
/** how much of it has gone, 0..1 */
export const breached = (a: number) => smooth(BREACH.half + 1.6, BREACH.half - 0.4, Math.abs(a - BREACH.a));
export const POOL = { s: -158, t: -18, rs: 42, rt: 92, level: -37.2, deep: 4.6 };

/** The quay walls aren't true arcs: each was built in lengths, by different hands. */
export const edgeAt = (i: number, a: number) => EDGE[i]! + wave(a / 17, 31 + i) * 3.4 + 2.2 * Math.sign(wave(a / 9.7, 47 + i * 3));
const edgeSoft = (i: number, a: number) => { let e = 0; for (let k = -2; k <= 2; k++) e += edgeAt(i, a + k * 0.55) / 5; return e; };
const edges = new Map<number, number>();
/** (the same, remembered) */
export function edge(i: number, a: number) {
  const k = Math.round((a + 200) * 8), p = (a + 200) * 8 - k, at = (q: number) => { const key = q * 8 + i; let v = edges.get(key); if (v === undefined) edges.set(key, (v = edgeSoft(i, q / 8 - 200))); return v; };
  return p >= 0 ? mix(at(k), at(k + 1), p) : mix(at(k), at(k - 1), -p);
}
/** the cliffs' lip, and the old shore's */
export const rim = (a: number) => (Math.abs(a) > MOUTH ? WALL.r : edge(0, Math.max(FROM, Math.min(TO, a))) + (a < FROM || a > TO ? wave(a / 9, 71) * 9 * smooth(0, 9, a < FROM ? FROM - a : a - TO) * smooth(MOUTH, MOUTH - 12, Math.abs(a)) : 0));
/** where the land beyond the rim ends in the sea */
function shore(a: number) {
  const n = wave(a / 7, 81) * 14 + wave(a / 2.6, 82) * 5;
  if (a > 0) return a < 30 ? 1e4 : mix(720, 292, smooth(30, 62, a)) - 46 * smooth(112, MOUTH, a) + n;
  return a > -92 ? 1e4 : mix(720, 330, smooth(-92, -114, a)) - 84 * smooth(-114, -MOUTH, a) + n;
}
/** Broken ground: long benches of rock, one on another, the way beds lie where wind has had them. */
function benches(x: number, z: number) {
  const h = (noise3(x / 84, 1, z / 84) * 1 + noise3(x / 31, 4, z / 31) * 0.42 + noise3(x / 12, 6, z / 12) * 0.13) * 15 / 3.1, n = Math.floor(h);
  return (n + smooth(0.34, 0.66, h - n) * 0.86 + (h - n) * 0.14) * 3.1 - 9.5;
}
/** The tableland behind the old shore, bitten through where the sun goes down to it: how far (m) it stands over the ground. */
export const BITE = { r: 415, half: 66, top: 74 };
function tableland(x: number, z: number, r: number, a: number) {
  if (r < 285 || a < -62 || a > 52) return 0;
  const along = a * D * BITE.r, wander = wave(a / 6.3, 101) * 15 + wave(a / 2.1, 102) * 6 + wave(a / 0.8, 103) * 2.2, front = 352 + wander + 26 * smooth(0, 62, Math.abs(a)), d = r - front;
  // Scree, a sheer face, a shelf, another face, the top.
  const lip = BITE.top * (0.86 + 0.2 * noise3(x / 130, 8, z / 130)) + (noise3(x / 26, 9, z / 26) - 0.5) * 6;
  let h = lip * (0.30 * smooth(-46, 0, d) ** 1.7 + 0.34 * smooth(-1.5, 5, d) + 0.05 * smooth(5, 17, d) + 0.31 * smooth(16, 21.5, d));
  h *= smooth(200, 118, d + wave(a / 4, 104) * 14);
  // Its two ends come down in broken steps.
  const end = smooth(-60, -44, a) * smooth(50, 35, a) + (noise3(x / 38, 11, z / 38) - 0.5) * 0.3;
  h *= smooth(0.12, 0.3, end) * 0.35 + smooth(0.42, 0.52, end) * 0.35 + smooth(0.66, 0.74, end) * 0.3;
  // The bite: a clean round one, fluted by whatever took it.
  const flute = Math.sin(along * 0.42 + noise3(x / 19, 3, z / 19) * 5) * 1.3, w = Math.abs(along) / (BITE.half + flute);
  if (w < 1) h = Math.min(h, Math.max(0, lip * (1 - Math.sqrt(1 - w * w) * 1.12)) + (noise3(x / 11, 5, z / 11) - 0.5) * 1.5);
  return h;
}
const crag = (x: number, z: number, k: number) => Math.abs(noise3(x / k, 5.3, z / k) * 2 - 1);

/** The land in here is all its own; within `FADE` of the edges it becomes the living land's. */
export const AURELLE_BOX: Box = { x0: 3696, x1: 4690, z0: -1846, z1: -700 };
const OWNED: Box = { ...AURELLE_BOX, x0: 3746 }, FADE = 105;
/** 0 the living land .. 1 none of it left */
export function own(x: number, z: number) {
  const b = OWNED, w = wave(x / 60, 12) * 9 + wave(z / 60, 13) * 9;
  return smooth(4, FADE, Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z) + w * smooth(0, 40, Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z)));
}

/** The harbour's floor: mud that dried in long low swells, scoured where the leak runs. */
function floor(x: number, z: number, s: number, t: number) {
  let y = FLOOR + (noise3(x / 46, 2, z / 46) - 0.5) * 2.2 + (noise3(x / 15, 7, z / 15) - 0.5) * 0.7;
  // (the way down the middle is made ground)
  y = mix(y, FLOOR + 0.1, smooth(11, 6, Math.abs(t)) * smooth(-150, -120, s));
  const p = Math.hypot((s - POOL.s) / POOL.rs, (t - POOL.t) / POOL.rt) + (noise3(x / 22, 9, z / 22) - 0.5) * 0.4;
  if (p < 1.25) y = Math.min(mix(POOL.level - POOL.deep, y, smooth(0.55, 1.2, p)), y);
  return y;
}

/** The cutting: the way in from the Sunwheel goes through the ridge, not over it. */
export const CUTTING: [number, number][] = [[3705.5, -1064.6], [3728, -1082], [3756, -1104], [3790, -1134], [3826, -1168], [3866, -1197], [3904, -1211]];
/** How far a spot is from the middle of it, and how far along (m). */
export function cutAt(x: number, z: number): [number, number] {
  if (x < 3672 || x > 3940 || z > -1028 || z < -1250) return [1e4, 0];
  let best = 1e4, along = 0, L = 0;
  for (let i = 1; i < CUTTING.length; i++) {
    const [ax, az] = CUTTING[i - 1]!, [bx, bz] = CUTTING[i]!, dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz), k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), d = Math.hypot(x - ax - dx * k, z - az - dz * k);
    if (d < best) { best = d; along = L + k * l; }
    L += l;
  }
  return [best, along];
}
const cutBase = (u: number) => mix(20.6, QUAYS[0], smooth(20, 190, u));
/** (Roughly: its walls are rock of their own, below. This is what the land comes to at the two ends of them, and from afar.) */
function cutThrough(x: number, z: number, y: number) {
  const [d, u] = cutAt(x, z);
  if (d > 26) return y;
  const base = cutBase(u), e = d - 5.6 - noise3(x / 17, 2, z / 17) * 1.5;
  return Math.min(e < 0 ? base : y, base + 60 * smooth(0, 21, e) ** 1.4);
}

export function aurelleShape(x: number, z: number, living: () => number) {
  return cutThrough(x, z, shaped(x, z, living));
}
function shaped(x: number, z: number, living: () => number) {
  const w = own(x, z);
  if (w <= 0) return living();
  const [s, t] = local(x, z), r = Math.hypot(s, t), a = Math.atan2(t, s) / D, R = rim(a);
  let y: number;
  if (Math.abs(a) > MOUTH && r > R - 9) {
    // Under the sea wall, and the bed outside it.
    const d = r - R, head = mix(WALL.level - 0.45, SEA - 1.6, breached(a)), bed = -13 + (noise3(x / 30, 3, z / 30) - 0.5) * 4;
    y = d < 6 ? mix(floor(x, z, s, t), head, smooth(1.2, 5.4, d)) : mix(head, bed, smooth(WALL.thick - 5.6, WALL.thick - 1.6, d));
    // (the arms come down onto its two ends)
    const end = smooth(MOUTH + 7, MOUTH, Math.abs(a));
    if (end > 0 && d > 0) y = Math.max(y, mix(y, WALL.level + 6, end * smooth(26, 12, d)));
  } else if (r > R) {
    const out = r - R, sea = shore(a);
    // The old shore: level by the edge, then broken ground climbing away from it.
    y = QUAYS[0] + smooth(14, 62, out) * benches(x, z) + tableland(x, z, r, a);
    const quay = smooth(FROM - 5, FROM, a) * smooth(TO + 5, TO, a);
    if (quay < 1) y += (1 - quay) * (crag(x, z, 21) * 8 - 2.5 + wave(a / 11, 91) * 4) * smooth(0, 14, out) * smooth(MOUTH, MOUTH - 16, Math.abs(a));
    // Down onto the wall's own head at the two ends.
    y = mix(y, WALL.level - 0.3 + smooth(4, 16, MOUTH - Math.abs(a)) * 4, smooth(MOUTH - 26, MOUTH - 3, Math.abs(a)));
    // A made way round the rim to it.
    const way = smooth(5.5, 2.6, Math.abs(out - 8.5));
    if (way > 0 && quay < 1) y = mix(y, mix(QUAYS[0], WALL.level, smooth(MOUTH - 48, MOUTH - 5, Math.abs(a))), way);
    const cut = smooth(sea - 7, sea + 9, r);
    if (cut > 0) y = mix(y, -11 + (noise3(x / 30, 3, z / 30) - 0.5) * 5 - 3 * smooth(sea, sea + 60, r), cut ** 0.8);
  } else {
    y = floor(x, z, s, t);
    if (a > FROM - 6 && a < TO + 6) {
      const q = Math.max(FROM, Math.min(TO, a)), worn = (noise3(x * 0.16, 2, z * 0.16) - 0.5) * 0.34;
      for (let i = 4; i >= 1; i--) {
        const d = r - edge(i, q);
        if (d > STEP_AT) y = QUAYS[i]! + worn * smooth(WALK - 1, WALK + 2.5, d) - 0.22 * (1 - smooth(WALK - 1.2, WALK + 0.8, d));
      }
      if (R - r < -STEP_AT) y = QUAYS[0];
    } else y = mix(y, QUAYS[0], smooth(44, 0, R - r) ** 1.4 * smooth(MOUTH + 2, MOUTH - 4, Math.abs(a)));
  }
  // The edge of the top quay: its step stands back under the masonry like the others'.
  if (a > FROM - 6 && a < TO + 6 && r > R - 1 && r < R + STEP_AT) y = QUAYS[1] - 0.2;
  return w >= 1 ? y : mix(living(), y, w);
}

/** Inside the rim and the sea wall, where the sea is not. */
export function dryBed(x: number, z: number) {
  const [s, t] = local(x, z);
  return Math.hypot(s, t) < rim(Math.atan2(t, s) / D) + 5;
}
export const inAurelle = (x: number, z: number) => { const b = AURELLE_BOX; return x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1; };
/** Where the water stands in the box (null: none). */
export function aurelleWater(x: number, z: number, ground: number): number | null {
  if (dryBed(x, z)) {
    if (ground >= POOL.level) return null;
    const [s, t] = local(x, z);
    return Math.hypot((s - POOL.s) / (POOL.rs + 22), (t - POOL.t) / (POOL.rt + 24)) < 1 ? POOL.level : null;
  }
  return ground < SEA ? SEA : null;
}

// ---- The cliffs either side of the quays ----
/** Bands where the sea stood still for a while on its way down: 1 pale crust .. 0 bare black. */
export const ring = (y: number) => Math.max(smooth(-1, 2.5, y), 0.85 * smooth(1.6, 0.5, Math.abs(y + 9.5)), 0.7 * smooth(1.3, 0.4, Math.abs(y + 17)), 0.75 * smooth(1.5, 0.4, Math.abs(y + 25.5)));
function cliff(name: string, a0: number, a1: number, seed: number): StripSpec {
  const line: [number, number][] = [], n = 14;
  // (so that inward is to the right of the way it runs, it is walked toward greater a)
  for (let i = 0; i <= n; i++) { const a = mix(a0, a1, i / n); line.push(round(rim(a), a)); }
  return {
    name, line, land: (x, z) => aurelleShape(x, z, () => 0),
    profile(u, len, at) {
      const g = (d: number) => aurelleShape(...at(d), () => 0), w = (n: number, s: number, k: number) => wave(u / n, seed + s) * k;
      const top = g(-7), foot = FLOOR + 5 + w(12, 1, 3.5), H = top - foot, b1 = 0.7 + w(19, 2, 0.13), b2 = 0.36 + w(15, 3, 0.12), out = 3 + w(9, 4, 2.2), l1 = 4.5 + w(13, 5, 3.2), l2 = 6.5 + w(17, 6, 4), scree = 17 + w(10, 7, 7);
      const k: Knot[] = [[-24, g(-24), 0], [-7, top, 0.05], [-1 + w(7, 8, 1.2), top - 0.3, 0.35]];
      let d = out * 0.5 + 0.5;
      k.push([d, foot + H * (b1 + 0.16), 1], [(d += 1.6), foot + H * b1, 0.9], [(d += Math.max(1, l1)), foot + H * b1 - 1.4, 0.3]);
      k.push([(d += 1.4), foot + H * (b2 + 0.17), 1], [(d += 1.7), foot + H * b2, 0.9], [(d += Math.max(1, l2)), foot + H * b2 - 2, 0.3]);
      k.push([(d += 1.5), foot + H * b2 * 0.5, 1], [(d += 2), foot, 0.6], [(d += scree * 0.4), mix(foot, FLOOR, 0.5), 0.25], [(d += scree), g(d + scree), 0], [d + 9, g(d + 9), 0]);
      return k;
    },
    // Hung in flutes, like the walls of a quarry: the sea's own work, seven fathoms at a time.
    carve(x, y, z, c, u) {
      const fold = Math.abs(noise3(x * 0.115, y * 0.012, z * 0.115) * 2 - 1), flute = Math.abs(noise3(x * 0.42, y * 0.03, z * 0.42) * 2 - 1), bed = noise3(u * 0.03, y * 0.55, seed) - 0.5, chip = noise3(x * 1.1, y * 1.3, z * 1.1) - 0.5;
      return [((0.4 - fold) * 5.2 + (0.35 - flute) * 1.9 + bed * 1.5 + chip * 0.55) * c, chip * 0.3 * c];
    },
    paint(u, _d, y, c) {
      const n = noise3(u * 0.21, y * 0.05, seed + 5);
      return [ring(y + (n - 0.5) * 2.2) * mix(0.35, 0.95, c) * smooth(0.15, 0.4, n + c * 0.4), 0, 0, 0];
    },
  };
}

// ---- The cutting ----
const CUT_SPEC: StripSpec = {
  name: 'aurelle-cut', line: CUTTING, land: (x, z) => aurelleShape(x, z, () => livingHeightAt(x, z)),
  profile(u, _len, at) {
    const top = (d: number) => { const [x, z] = at(d); return shaped(x, z, () => livingHeightAt(x, z)); }, base = cutBase(u) + wave(u / 13, 121) * 0.25;
    const side = (q: 1 | -1): Knot[] => {
      const w = (n: number, k: number, by: number) => wave(u / n, 130 + k + q * 5) * by, half = 4.9 + w(15, 1, 1.5) + w(5, 2, 0.7), H = Math.max(0.2, top(q * 16) - base), c = smooth(2, 9, H), b1 = 0.34 + w(13, 3, 0.1), b2 = 0.7 + w(17, 4, 0.1), l1 = 1.6 + w(9, 5, 1.4), l2 = 2 + w(12, 6, 1.6);
      let d = half;
      const k: Knot[] = [[d * 0.3, base, 0], [d * 0.7, base + 0.05, 0], [d, base + 0.5 * c, c]];
      k.push([(d += 1.1), base + H * b1 * 0.8, c], [(d += 0.8), base + H * b1, 0.3 * c], [(d += Math.max(0.6, l1)), base + H * b1 + 0.6 * c, c]);
      k.push([(d += 1.3), base + H * b2 * 0.95, c], [(d += 0.8), base + H * b2, 0.3 * c], [(d += Math.max(0.6, l2)), base + H * b2 + 0.8 * c, c]);
      k.push([(d += 1.5), top(q * d) - 0.6 * c, 0.5 * c], [(d += 2.5), top(q * d), 0.1 * c], ...[0.25, 0.5, 0.75, 1].map((f): Knot => { const e = mix(d, 29, f); return [e, top(q * e), 0]; }));
      return k;
    };
    const left = side(-1).map(([d, y, c]): Knot => [-d, y, c]).reverse(), right = side(1);
    // (how craggy a stretch is, is told at the knot it starts from: on the left they run the other way)
    for (let i = 0; i < left.length - 1; i++) left[i]![2] = left[i + 1]![2];
    left[left.length - 1]![2] = 0;
    return [...left, ...right];
  },
  // Beds lying nearly level, some proud and some eaten back, and split from top to bottom.
  carve(x, y, z, c, u, d) {
    const q = d < 0 ? 1 : -1, bed = noise3(4, y * 0.42 + noise3(u / 23, 1, 7) * 4, 8), split = Math.abs(noise3(u * 0.13, y * 0.03, q * 9) * 2 - 1), bulk = noise3(u * 0.07, y * 0.09, q * 3) - 0.5, chip = noise3(x * 0.9, y * 1.1, z * 0.9) - 0.5;
    return [q * ((bed - 0.45) * 2.3 + bulk * 3 - smooth(0.16, 0, split) * 2.1 + chip * 0.8) * c, chip * 0.4 * c];
  },
  paint(u, _d, y, c) { return [smooth(0.62, 0.85, noise3(u * 0.11, y * 0.09, 77)) * 0.35 * c, 0, 0, smooth(0.45, 0.7, noise3(3, y * 0.21, 5)) * 0.5 * c]; },
};

// ---- The rift in the floor ----
/** It goes under the way down the middle; and it is where the leak ends up. [s, t] */
export const RIFT: [number, number][] = [[-104, 82], [-97, 60], [-86, 41], [-70, 19], [-52, 4], [-34, -13], [-12, -22], [10, -38], [31, -45], [52, -66], [66, -72]];
const riftWide = (u: number, len: number) => mix(0.4, 3.3 + wave(u / 9, 14) * 1.5 + wave(u / 3.7, 15) * 0.5, smooth(0, 0.2, u / len) * smooth(0, 0.16, 1 - u / len));
const RIFT_SPEC: StripSpec = {
  name: 'rift', line: RIFT.map(([s, t]) => world(s, t)), land: (x, z) => aurelleShape(x, z, () => 0),
  profile(u, len, at) {
    const g = (d: number) => aurelleShape(...at(d), () => 0), q = smooth(0, 0.17, u / len) * smooth(0, 0.14, 1 - u / len), w = riftWide(u, len), mid = wave(u / 6, 17) * 1.6, deep = 15 * q, up = (n: number) => (0.7 + wave(u / 7, n) * 0.5) * q;
    return [[-13, g(-13), 0], [mid - w - 4, g(mid - w - 4) + up(3) * 0.3, 0], [mid - w - 0.6, g(mid - w) + up(4), 0.35], [mid - w, g(mid - w) - 0.8, 1], [mid - w * 0.45 - 0.2, FLOOR - deep * 0.6, 1], [mid - w * 0.2 - 0.1, FLOOR - deep, 0.2], [mid + w * 0.2 + 0.1, FLOOR - deep, 0.2], [mid + w * 0.6 + 0.2, FLOOR - deep * 0.55, 1], [mid + w, g(mid + w) - 0.6, 1], [mid + w + 0.6, g(mid + w) + up(5), 0.35], [mid + w + 4, g(mid + w + 4) + up(6) * 0.3, 0], [13, g(13), 0]];
  },
  carve(x, y, z, c) {
    const f = noise3(x * 0.55, y * 0.2, z * 0.55) - 0.5, h = noise3(x * 1.6, y * 1.1, z * 1.6) - 0.5;
    return [(f * 2.1 + h * 0.7) * c, h * 0.3 * c];
  },
  paint: (_u, _d, y) => [0, smooth(FLOOR - 2.5, FLOOR - 13, y) * 0.9, 0, 0],
};

let strips: Strip[] | null = null;
export const aurelleStrips = () => (strips ??= [new Strip(cliff('aurelle-west', -MOUTH + 1, FROM + 4, 200)), new Strip(cliff('aurelle-north', TO - 4, MOUTH - 1, 230)), new Strip(RIFT_SPEC), new Strip(CUT_SPEC)]);

/** Rock fins: beds turned up on edge and left leaning. x, z, half its length, height, half its thickness, which way it points, and how far down it starts. */
export interface Fin { x: number; z: number; long: number; high: number; thick: number; yaw: number; y: number }
export function fins(): Fin[] {
  const f = (s: number, t: number, long: number, high: number, thick: number, yaw: number, y = FLOOR - 7): Fin => { const [x, z] = world(s, t); return { x, z, long, high, thick, yaw: SUNWARD + yaw, y }; };
  return [
    // in the black pool, and round it
    f(-168, 46, 15, 27, 3.6, 1.25), f(-150, 62, 10, 17, 2.7, 1.35), f(-140, 38, 7, 11.5, 2, 1.2), f(-183, 70, 13, 21, 3.2, 1.45), f(-133, 80, 9, 14, 2.4, 1.1), f(-172, -62, 11, 18, 3, 1.3), f(-150, -88, 9, 14, 2.4, 1.15), f(-186, -84, 13, 25, 3.4, 1.4), f(-128, -112, 7, 12, 2, 1.25),
    // under the cliffs
    f(-70, -158, 11, 19, 3, 1.3), f(-44, -172, 8, 13, 2.2, 1.2), f(-96, 156, 12, 20, 3.1, 1.35), f(48, 164, 10, 16, 2.6, 1.2), f(20, 178, 13, 22, 3.2, 1.3),
    // and out in the sea, on both sides of the harbour
    f(-268, -150, 26, 36, 6, 1.3, -18), f(-300, -118, 18, 24, 4.4, 1.2, -18), f(-330, -190, 34, 46, 7.5, 1.35, -19), f(-318, 62, 24, 31, 5.5, 1.25, -18), f(-372, 120, 36, 50, 8, 1.35, -19), f(-296, 176, 20, 27, 5, 1.2, -18), f(-390, -30, 28, 34, 6.5, 1.3, -19), f(-150, 330, 26, 38, 6, 1.35, -18), f(-60, 372, 34, 44, 7.6, 1.25, -19), f(-210, 352, 17, 22, 4.2, 1.15, -18),
  ];
}

/** Whatever is this near the basin belongs to it; the dead forest may have the rest. */
export function aurelleClaims(x: number, z: number) {
  if (!inAurelle(x, z)) return 0;
  if (cutAt(x, z)[0] < 17) return 1;
  const [s, t] = local(x, z), r = Math.hypot(s, t), a = Math.atan2(t, s) / D, out = r - rim(a);
  if (out < 15 || (Math.abs(a) > MOUTH - 14 && out < 46)) return 1;
  return out < 60 ? 1 - smooth(15, 60, out) * noise3(x * 0.11, 1, z * 0.11) * 1.6 : 0;
}

/** Open places where the dead gather: a quay, the way down the middle, under the hulls. */
export const AURELLE_PACKS: [number, number][] = [round(205, -38), round(142, 30), world(66, 6), world(-98, -52)];

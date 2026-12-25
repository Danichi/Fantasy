import * as THREE from 'three';
import { AIR_FLOOR } from '../../render/darkAir';
import { darkHeightAt as heightAt } from './landform';
import { breached, CUTTING, edge, FLOOR, FROM, MID, MOUTH, QUAYS, rim, round, SEA, SUNWARD, TO, WALK, WALL, world } from './landform/aurelleLand';
import { mix, smooth } from './landform/strip';
import { LeakWater } from './leak';
import { DRY_BED, treadGround } from './ground';
import { drift, marker, mound, pillar, rubble, tower } from './masonry/build';
import { drum, E, fallenSlab, framed, house, rampart, steps, type Line } from './masonry/city';
import { anchor, chain, crane, hull, lamplighter, leviathan, pier } from './masonry/harbour';
import { noise3, type Mason, type P3 } from './masonry/mason';
import { layParts, Stones, type Built, type Part } from './masonry/place';
import { greatWheel, pilgrimRoad } from './masonry/relics';
import { shaftFire } from './masonry/stone';

// What Port Aurelle is in the Dark: the harbour that was built before there was
// one. Its land is landform/aurelleLand.ts. Here is what they built on it: five
// quays one under another, the stair down through them that faces the sun, the
// way across the floor between the lamplighters, and the wall with the gate
// that was to have let the sea in. The ships are older than the harbour. They
// were lying there when it was dug.

const D = Math.PI / 180;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const G = (x: number, z: number) => heightAt(x, z);
const n1 = (x: number, s: number) => noise3(x, s, 2.5);
/** tide lines here are told from this height up, over so many metres (mason.ts) */
const SPAN = [-44, 96] as const;

/** A quay's edge, or the sea wall's face, from one bearing to another; out is toward the middle (or away from it). */
function arc(r: (a: number) => number, a0: number, a1: number, away = false): Line {
  const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * 1.4)), pts: [number, number, number][] = [];
  let L = 0;
  for (let i = 0; i <= n; i++) {
    const a = mix(a0, a1, i / n), [x, z] = round(r(a), a), p = pts[i - 1];
    if (p) L += Math.hypot(x - p[0], z - p[1]);
    pts.push([x, z, L]);
  }
  return {
    length: L,
    at(s) {
      let i = 1;
      while (i < n && pts[i]![2] < s) i++;
      const p = pts[i - 1]!, q = pts[i]!, l = q[2] - p[2], t = (s - p[2]) / l, x = mix(p[0], q[0], t), z = mix(p[1], q[1], t);
      // (the normal turns smoothly from one stretch to the next)
      const N = (k: number): [number, number] => { const u = pts[Math.max(0, k - 1)]!, v = pts[Math.min(n, k + 1)]!, d = Math.hypot(v[0] - u[0], v[1] - u[1]); return [-(v[1] - u[1]) / d, (v[0] - u[0]) / d]; };
      const a = N(i - 1), b = N(i), k = Math.max(0, Math.min(1, t));
      let nx = mix(a[0], b[0], k), nz = mix(a[1], b[1], k);
      if ((nx * (MID.x - x) + nz * (MID.z - z) > 0) === away) { nx = -nx; nz = -nz; }
      const d = Math.hypot(nx, nz);
      return [x, z, nx / d, nz / d];
    },
  };
}
const PARTS: Part[] = [];
const add = (name: string, lay: Part['lay'], o: Partial<Part> = {}) => PARTS.push({ name, lay, ...o });

// ---- The quays ----
/** The stairs: which wall, where along it, how wide. The great stair goes down the middle of all five. */
const STAIRS: { i: number; a: number; wide: number }[] = [
  ...[0, 1, 2, 3, 4].map((i) => ({ i, a: 0, wide: 12.5 - i * 0.5 })),
  { i: 0, a: -68, wide: 5.5 }, { i: 1, a: -56, wide: 5 }, { i: 2, a: 41, wide: 5 }, { i: 3, a: -38, wide: 5 }, { i: 4, a: 30, wide: 5 },
];
const RUN = 16.5;
/** Where a length of quay has gone: which wall, where, half how much of it (degrees), how far down. */
const GONE = [{ i: 1, a: 27, half: 5, deep: 9 }, { i: 2, a: -31, half: 6, deep: 10 }, { i: 3, a: 18, half: 5.5, deep: 9 }, { i: 4, a: -34, half: 9, deep: 9 }, { i: 0, a: 46, half: 4, deep: 8 }] as const;
const gone = (i: number, a: number) => { let l = 0; for (const g of GONE) if (g.i === i) l = Math.max(l, g.deep * smooth(g.half, g.half * 0.35, Math.abs(a - g.a) + (n1(a * 1.3, i + 3) - 0.5) * 1.6)); return l; };
const worn = (seed: number) => (s: number) => Math.min(1.8, Math.max(0, n1(s * 0.09 + seed, seed) - 0.68) * 13) + (n1(s * 0.5, seed + 4) > 0.87 ? 0.8 : 0);

for (let i = 0; i < 5; i++) {
  const cuts = i < 2 ? 10 : i < 4 ? 8 : 6, w = worn(i * 7 + 3);
  for (let k = 0; k < cuts; k++) {
    const a0 = mix(FROM - 1.5, TO + 1.5, k / cuts), a1 = mix(FROM - 1.5, TO + 1.5, (k + 1) / cuts), line = arc((a) => edge(i, Math.max(FROM, Math.min(TO, a))), a0, a1), along = (a: number) => ((a - a0) / (a1 - a0)) * line.length;
    add(`quay-${i}-${k}`, (s) => rampart(s, {
      line, level: QUAYS[i]!, walk: WALK, tide: QUAYS[i]! - 6.5 + n1(k, i) * 2, course: 1.12, len: 2.35, piers: i % 2 ? 0 : 19, parapet: i === 0 ? 1.05 : 0.7,
      lost: (d) => { const a = mix(a0, a1, d / line.length), g = gone(i, a); return g > 0.3 ? g + n1(d * 0.4, 6) * 1.6 : w(d + k * 70); },
      open: STAIRS.filter((t) => t.i === i).map((t) => { const m = along(t.a), h = t.wide / 2 + 1.4; return [m - h, m + h] as [number, number]; }).filter(([a, b]) => b > -4 && a < line.length + 4),
    }), { far: 1100 });
  }
}
for (const { i, a, wide } of STAIRS) {
  const y0 = i < 4 ? QUAYS[i + 1]! : FLOOR + 0.1, dir = Math.atan2(...((): [number, number] => { const [x, z] = round(1, a); return [x - MID.x, z - MID.z]; })());
  add(`stair-${i}${a ? '-side' : ''}`, (s) => {
    const [x, z] = round(edge(i, a) - RUN + 0.6, a);
    steps(s, { x, z, turn: dir, wide, y0, y1: QUAYS[i]! + 0.06, run: RUN, tide: y0 + 4.5, cheek: a ? 1 : 1.9 });
    if (a) return;
    // On its cheeks, at foot and head: a block with the wheel on it.
    framed(s, [x, y0, z], dir, () => {
      for (const k of [-1, 1]) {
        const cx = k * (wide / 2 + 2.6);
        tower(s, { x: cx, z: -0.6, y: 0, foot: [1.75, 1.75], head: [1.4, 1.4], h: 5.4, tide: y0 + 2.4, course: 0.86, len: 1.5, crown: true });
        s.sunwheel(new THREE.Matrix4().compose(V(cx, 3.4, -2.24), new THREE.Quaternion().setFromEuler(E(-Math.PI / 2 - 0.06, 0, 0)), V(1, 1, 1)), 0.95, 0.1, { field: true });
      }
    });
  }, { far: 1100 });
}
// Where the walls have come down.
for (const [n, g] of GONE.entries()) add(`fall-${n}`, (s, ash) => {
  const e = edge(g.i, g.a), wide = g.half * D * e;
  for (let k = 0; k < 7; k++) {
    const a = g.a + s.rnd(-0.8, 0.8) * g.half, out = s.rnd(3, 13), [x, z] = round(e - out, a);
    rubble(s, x, z, s.rnd(3, 5.5), 46, s.rnd(1.6, 2.6), Math.max(0.2, 2.6 - out * 0.18));
  }
  for (const o of [-0.95, 0.9]) { const [x, z] = round(e - s.rnd(3.4, 5), g.a + o * g.half), [x1, z1] = round(e, g.a + o * g.half); fallenSlab(s, x, z, G(x, z) - 0.6, Math.atan2(x - x1, z - z1), s.rnd(0.3, 0.62), 6.5, 9.5, 1.2); }
  const [mx, mz] = round(e - 6, g.a);
  mound(ash, mx, mz, wide * 0.7, 6, 1.1, -g.a * D);
}, { far: 700 });

/** What stands on the quays. [quay, bearing, metres in from its edge] */
const onQuay = (i: number, a: number, back: number) => round(edge(i, a) + back, a);
const radial = (a: number) => { const [x, z] = round(1, a); return Math.atan2(z - MID.z, x - MID.x); };
const STORES = [[1, -39], [2, -20], [3, -57], [1, 39], [3, 33], [2, -66], [1, -14], [3, 8.5]] as const;
const clear = (i: number, a: number, m: number) => (m < 8 || STORES.every(([j, b]) => j !== i || Math.abs(b - a) * D * edge(i, a) > 11)) && STAIRS.every((t) => (t.i !== i && t.i !== i - 1) || Math.abs(t.a - a) * D * edge(i, a) > t.wide / 2 + m) && gone(i, a) < 0.5 && gone(i - 1, a) < 3;
{
  let seed = 1;
  for (const [i, step, off, back, m0, m1] of [[1, 9.5, 4, 17, 9, 13], [2, 12, 8, 15.5, 8.5, 12], [3, 13.5, 3, 15, 8, 12]] as const) {
    const at: [number, number][] = [];
    for (let a = FROM + off; a < TO - 5; a += step) if (clear(i, a, 8.5)) at.push([a, seed++]);
    for (let k = 0; k < at.length; k += 3) add(`houses-${i}-${k}`, (s, ash) => {
      for (const [a, sd] of at.slice(k, k + 3)) {
        if (i === 2 && a > 5) continue; // (the colonnade's place)
        if (i === 1 && sd % 5 === 2) {
          const [x, z] = onQuay(i, a, 16);
          drum(s, { x, z, y: G(x, z), r: 5.6, h: 6.4, door: radial(a) + Math.PI, top: sd % 2 ? (b) => 3 + 8.5 * noise3(Math.cos(b) * 1.4 + sd, 2, Math.sin(b) * 1.4) : undefined });
          continue;
        }
        const [x, z] = onQuay(i, a, back + s.rnd(-1.5, 1.5)), w = s.rnd(m0, m1);
        house(s, x, z, w, s.rnd(8, 10.5), radial(a) + s.rnd(-0.07, 0.07) + Math.PI / 2, s.rnd(3.4, 4.8), sd + i * 4);
        mound(ash, ...onQuay(i, a + s.rnd(-3, 3), back + 6), 4, 2.4, 0.6, a);
      }
    }, { far: 520 });
  }
}
// The long porch on the middle quay: where the nets were to have been sold.
add('porch', (s, ash) => {
  const i = 2, y = QUAYS[2], a0 = 8, a1 = 36, n = 17;
  for (const [row, back] of [[0, 11.5], [1, 18.5]] as const) for (let k = 0; k <= n; k++) {
    const a = mix(a0, a1, k / n), [x, z] = onQuay(i, a, back), v = noise3(k * 0.9, row * 5, 3), turn = -radial(a);
    if (v > 0.8) { rubble(s, x, z, 2.4, 22, 1.1, 0.4); continue; }
    const whole = v < 0.56;
    pillar(s, x, z, y, 1.25, whole ? 6.2 : 1.4 + 4 * v, whole, 1, turn);
    if (!whole || k === n) continue;
    const b = mix(a0, a1, (k + 1) / n), [u, w] = onQuay(i, b, back), next = noise3((k + 1) * 0.9, row * 5, 3) < 0.56;
    if (next) { s.tide = y + 2; s.stone([(x + u) / 2, y + 6.62, (z + w) / 2], [Math.hypot(u - x, w - z) + 0.1, 0.95, 1.2], E(0, -Math.atan2(w - z, u - x), s.rnd(-0.008, 0.008)), { rough: 0.05, bevel: 0.08, chip: 0.4, skew: 0.01 }); }
    if (row === 0 && noise3(k * 0.9, 5, 3) < 0.56 && s.r() < 0.6) { const [p, q] = onQuay(i, a, 18.5); s.stone([(x + p) / 2, y + 7.3, (z + q) / 2], [7.8, 0.6, 0.9], E(0, turn, 0), { rough: 0.05, bevel: 0.07, chip: 0.4, skew: 0.01 }); }
  }
  for (let k = 0; k < 5; k++) mound(ash, ...onQuay(i, mix(a0, a1, (k + 0.5) / 5), 20), 5, 2.2, 0.7, k);
}, { far: 700 });
// Store-towers, a storey or two of them left, and the needles that marked the berths.
for (const [n, [i, a, h, whole]] of ([[1, -39, 19, 1], [2, -20, 17, 0], [3, -57, 16, 1], [1, 39, 21, 0], [3, 33, 15, 0], [2, -66, 15, 0], [1, -14, 16, 0], [3, 8.5, 13, 1]] as const).entries()) add(`store-${n}`, (s, ash) => {
  const [x, z] = onQuay(i, a, 21), y = QUAYS[i]!;
  framed(s, [x, y, z], -radial(a) - Math.PI / 2, () => tower(s, { x: 0, z: 0, y: 0, foot: [4.6, 4], head: [3.5, 3], h, tide: y + 5, course: 0.92, len: 1.75, band: 8.5, crown: !!whole, cuts: (sd) => (sd % 2 ? [] : [{ u0: 0.38, u1: 0.62, v0: 0.2, v1: 3.4 }, { u0: 0.42, u1: 0.58, v0: 9.6, v1: 11.6 }]), top: whole ? undefined : (sd, u) => h * (0.55 + 0.5 * noise3(u * 1.8 + sd * 1.3, n, 3)) }));
  if (!whole) rubble(s, ...onQuay(i, a + 2.6, 15), 4.5, 60, 1.6, 0.9);
  mound(ash, ...onQuay(i, a - 2, 15.5), 4, 2.4, 0.7, a);
}, { far: 900 });
add('needles', (s) => {
  for (const [i, a, h] of [[4, -19, 15], [4, 20, 15], [2, 6, 12], [2, -9, 12], [4, 47, 13], [4, -63, 13]] as const) {
    const [x, z] = onQuay(i, a, 7.4), y = QUAYS[i]!, t = -radial(a);
    framed(s, [x, y, z], t, () => { for (const [w, y0, y1] of [[2.6, -0.3, 0.9], [2.1, 0.9, 1.7]] as const) s.stone([0, (y0 + y1) / 2, 0], [w, y1 - y0 - 0.02, w], E(0, 0, 0), { rough: 0.05, bevel: 0.08, chip: 0.4 }); s.tide = y + 4; tower(s, { x: 0, z: 0, y: 1.6, foot: [0.72, 0.72], head: [0.42, 0.42], h, tide: y + 4.5, course: 1.3, len: 1.6, top: (sd, u) => (a % 2 ? h : h * (0.7 + 0.2 * noise3(u * 2 + sd, a, 1))) }); });
  }
}, { far: 700 });
// Bollards along every edge, worn by ropes that were never tied to them.
for (let i = 1; i < 5; i++) add(`bollards-${i}`, (s) => {
  for (let a = FROM + 5; a < TO - 3; a += 760 / edge(i, a)) {
    if (!clear(i, a, 3)) continue;
    const [x, z] = onQuay(i, a, 1.5), y = QUAYS[i]!, tilt = s.r() < 0.15 ? s.rnd(0.2, 0.5) : 0;
    s.tide = y + 0.5;
    s.lathe([[0.95, -0.1], [0.92, 0.2], [0.6, 0.36], [0.55, 0.95], [0.82, 1.2], [0.86, 1.45], [0.66, 1.62], [0, 1.68]], 18, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(E(tilt, a, 0)), V(1, 1, 1)), { wobble: 0.06 });
    s.solid([x, y + 0.8, z], [0.6, 0.85, 0.6]);
  }
}, { far: 260 });
for (const [n, [i, a, h, down]] of ([[3, -20, 15, 0], [2, -48, 14, 0], [4, 14, 15, 0], [3, 45, 14, 1], [1, 16, 13, 0]] as const).entries()) add(`crane-${n}`, (s, _ash, bronze) => {
  const [x, z] = onQuay(i, a, 4.6), [u, w] = round(1, a);
  for (const m of [s, bronze]) m.frame = new THREE.Matrix4().compose(V(x, QUAYS[i]!, z), new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(MID.x - u, MID.z - w) + (n % 2 ? 0.3 : -0.25)), V(1, 1, 1));
  crane(s, bronze, h, down);
  // (what is solid of it is carried into place too)
  for (const q of s.solids) { q.c.applyMatrix4(s.frame!); q.q.premultiply(new THREE.Quaternion().setFromRotationMatrix(s.frame!)); }
  s.frame = bronze.frame = null;
}, { far: 700, big: true });
for (let i = 1; i < 5; i++) add(`paving-${i}`, (s) => {
  // Round the great stair, and thinning out along the quay.
  const e = edge(i, 0);
  for (let row = 0; row < 11; row++) for (let a = -26; a < 26; ) {
    const r = e + WALK + 0.6 + row * 2.05, w = s.rnd(1.6, 2.9), da = (w / r) / D, c = a + da / 2, [x, z] = round(r + 1, c);
    a += da;
    if (r + 2 > edge(i - 1, c) - 2 || n1(c * 0.3, row + i * 5) > 0.92 - Math.abs(c) * 0.024) continue;
    const y = G(x, z);
    if (Math.abs(y - QUAYS[i]!) > 0.8) continue;
    s.tide = s.r() < 0.2 ? 60 : -10;
    s.stone([x, y - 0.16, z], [2.0, 0.46, w - 0.05], E(s.rnd(-0.012, 0.012), -radial(c), s.rnd(-0.012, 0.012)), { bevel: 0.05, chip: 0.35, skew: 0.012, tint: s.tide > 0 ? 1.7 : s.rnd(0.68, 0.9) });
  }
}, { far: 260, shadow: false });

// ---- The head of the stair: a gate for the sun ----
const HEAD = edge(0, 0);
const [FX, FZ] = world(HEAD + 13, 14);
add('sun-gate', (s, ash) => {
  const [x, z] = world(HEAD + 8.5, 0), y = QUAYS[0];
  framed(s, [x, y, z], SUNWARD, () => {
    for (const k of [-1, 1]) {
      const h = 15.5, cx = k * 10.6;
      tower(s, { x: cx, z: 0, y: 0, foot: [3.4, 2.9], head: [2.5, 2.1], h, tide: y + 5, course: 1.0, len: 1.9, band: 10.4, crown: true, top: k > 0 ? undefined : (sd, u) => h - 4.4 * smooth(0.35, 0.8, noise3(u * 1.7 + sd, 4, 2)) });
      s.sunwheel(new THREE.Matrix4().compose(V(cx, 7.4, -2.62), new THREE.Quaternion().setFromEuler(E(-Math.PI / 2 - 0.05, 0, 0)), V(1, 1, 1)), 1.55, 0.14, { field: true });
    }
    // The lintel, and on it a wheel stood on its rim: twice a day, at dawn and at dusk, the sun hangs in it.
    s.tide = -10;
    for (const [w, h, dz, yy] of [[21, 1.7, 3.2, 12.3], [18.4, 1.0, 3.7, 13.65]] as const) for (let k = 0; k < 3; k++) s.stone([(k - 1) * (w / 3), yy, 0], [w / 3 - 0.03, h, dz], E(0, 0, s.rnd(-0.004, 0.004)), { rough: 0.05, bevel: 0.1, chip: 0.4, skew: 0.006 });
    s.solid([0, 12.6, 0], [10, 1.4, 1.6]);
  });
  const f = new THREE.Matrix4().compose(V(x, y + 19.6, z), new THREE.Quaternion().setFromEuler(E(0, SUNWARD, 0)).multiply(new THREE.Quaternion().setFromEuler(E(Math.PI / 2, 0, 0))), V(1, 1, 1));
  greatWheel(s, f, 5.6, { gone: (i, outer) => outer && i >= 20 && i <= 23, ground: y });
  s.tide = y + 1.2;
  s.lathe([[1.9, 0], [1.75, 0.5], [2.3, 0.95], [2.35, 1.15], [2.0, 1.18], [1.7, 0.85], [0, 0.7]], 30, new THREE.Matrix4().makeTranslation(FX, G(FX, FZ), FZ), { wobble: 0.04 });
  s.solid([FX, G(FX, FZ) + 0.55, FZ], [1.8, 0.6, 1.8]);
  const [px, pz] = world(HEAD + 8.5, 20.5);
  // The post with the tally on it.
  s.tide = y + 1;
  s.lathe([[0.95, -0.3], [0.9, 0.3], [0.62, 0.5], [0.6, 1.9], [0.9, 2.15], [0.92, 2.45], [0.6, 2.7], [0, 2.75]], 20, new THREE.Matrix4().makeTranslation(px, G(px, pz), pz), { wobble: 0.05 });
  s.solid([px, G(px, pz) + 1.2, pz], [0.6, 1.5, 0.6]);
  for (const [a, b] of [[HEAD + 15, -15], [HEAD + 18, 9], [HEAD + 4, -21]] as const) { rubble(s, ...world(a, b), 3, 26, 1.1, 0.3); mound(ash, ...world(a + 3, b + 2), 4, 2.6, 0.5, a); }
}, { far: 1300 });
add('rim-colossi', (s) => {
  for (const [a, k] of [[-13, 0], [13, 1], [-30, 2], [31, 3]] as const) {
    const [x, z] = round(edge(0, a) + 9.5, a), [u, w] = round(1, a), h = 13;
    framed(s, [x, QUAYS[0], z], Math.atan2(MID.x - u, MID.z - w), () => lamplighter(s, { h, tide: QUAYS[0] + 3.5, top: k === 2 ? (q) => h * (0.52 + 0.2 * noise3(q * 5, 3, 1)) : k === 3 ? (q) => h * (0.74 + 0.08 * noise3(q * 6, 1, 1)) : undefined }));
    rubble(s, ...round(edge(0, a) + 7, a + 1.6), 3, 24, 1.2, 0.35);
  }
}, { far: 1000 });
// From the Sunwheel down to the harbour's edge, and round its rim.
add('road-in', (s, ash) => pilgrimRoad(s, ash, [...CUTTING, round(240, -68)], 19), { far: 260 });
add('cutting', (s, ash) => {
  // Whoever cut it through set their mark either side of the way, at both its ends.
  for (const [i, h] of [[1, 9.5], [5, 13]] as const) {
    const [x, z] = CUTTING[i]!, [u, w] = CUTTING[i + 1]!, turn = Math.atan2(u - x, w - z);
    for (const k of [-1, 1]) {
      const px = x + Math.cos(turn) * k * 5.4, pz = z - Math.sin(turn) * k * 5.4, y = G(px, pz) - 0.6, whole = (k > 0) === (i > 1);
      framed(s, [px, y, pz], turn, () => {
        tower(s, { x: 0, z: 0, y: 0, foot: [1.9, 1.7], head: [1.4, 1.25], h, tide: y + 3.5, course: 0.86, len: 1.6, band: whole ? h * 0.68 : undefined, crown: whole, top: whole ? undefined : (sd, q) => h * (0.42 + 0.3 * noise3(q * 2 + sd, i, 3)) });
        s.sunwheel(new THREE.Matrix4().compose(V(0, 3.1, -1.72), new THREE.Quaternion().setFromEuler(E(-Math.PI / 2 - 0.05, 0, 0)), V(1, 1, 1)), 0.95, 0.1, { field: true });
      });
      if (!whole) rubble(s, px + Math.sin(turn) * 3, pz + Math.cos(turn) * 3, 2.6, 26, 1.1, 0.4);
      mound(ash, px - Math.sin(turn) * 3, pz - Math.cos(turn) * 3, 3, 1.8, 0.5, turn);
    }
  }
}, { far: 700 });
add('rim-road', (s, ash) => pilgrimRoad(s, ash, [round(232, -66), round(236, -52), round(236, -40), round(236, -24), round(238, -10), world(HEAD + 16, 0)], 26), { far: 260 });

// ---- The floor ----
/** The way down the middle, where the rift crosses it */
const BRIDGE = [-66, -37] as const;
const way = (s: Mason, from: number, to: number) => {
  for (let a = from; a < to; ) {
    const d = s.rnd(1.5, 2.2);
    for (let t = -4.6; t < 4.4; ) {
      const w = s.rnd(1.4, 2.6), c = t + w / 2, [x, z] = world(a + d / 2, c);
      t += w;
      if (s.r() < 0.07 || (Math.abs(c) > 3.6 && s.r() < 0.35)) continue;
      const y = G(x, z);
      s.tide = s.r() < 0.22 ? 60 : -10;
      s.stone([x, y - 0.12, z], [w - 0.05, 0.5, d - 0.05], E(s.rnd(-0.012, 0.012), SUNWARD, s.rnd(-0.014, 0.014)), { bevel: 0.05, chip: 0.4, skew: 0.014, tint: s.tide > 0 ? 1.7 : s.rnd(0.72, 0.95) });
    }
    a += d;
  }
};
add('way-down', (s) => way(s, -34, 82), { far: 420, shadow: false });
add('way-out', (s) => way(s, -128, -68), { far: 420, shadow: false });
add('rift-bridge', (s) => {
  const [a, b] = BRIDGE, L = b - a, y = FLOOR + 0.42, m = 6;
  for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) {
    if (k === 2 && (i === 2 || i === 3)) continue;
    const [x, z] = world(a + (i + 0.5) * (L / m), (k - 1) * 3.1);
    s.tide = s.r() < 0.25 ? 60 : -10;
    s.stone([x, y - 0.55, z], [3.05, 1.2, L / m - 0.04], E(s.rnd(-0.01, 0.01), SUNWARD, s.rnd(-0.012, 0.012)), { rough: 0.06, bevel: 0.1, chip: 0.45, skew: 0.008 });
    s.solid([x, y - 0.55, z], [1.53, 0.6, L / m / 2], new THREE.Quaternion().setFromAxisAngle(UP, SUNWARD));
  }
  for (const e of [a - 0.4, b + 0.4]) for (const t of [-6.2, 6.2]) { const [x, z] = world(e, t); marker(s, x, z, SUNWARD + (e > -50 ? Math.PI : 0), 3.2, 1.9, { lean: s.rnd(-0.06, 0.06) }); }
}, { far: 700 });
// The lamplighters.
const PAIRS = [[62, 0, 0], [30, 0, 1], [-4, 2, 0], [-92, 0, 3]] as const;
for (const [n, [a, l, r]] of PAIRS.entries()) add(`lamplighters-${n}`, (s, ash) => {
  for (const [k, how] of [[-1, l], [1, r]] as const) {
    const [x, z] = world(a, k * 11.5), h = 16.5, y = G(x, z);
    // (each looks across the way at the other, and a little toward the gate)
    framed(s, [x, y, z], SUNWARD + Math.PI + k * -0.62, () => lamplighter(s, { h, tide: FLOOR + 5.5, top: how === 1 ? (q) => h * (0.69 + 0.07 * noise3(q * 6, 1, 4)) : how === 2 ? (q) => h * (0.3 + 0.2 * noise3(q * 4, 6, 4)) : how === 3 ? (q) => h * (0.55 + 0.12 * noise3(q * 5, 2, 4)) : undefined }));
    drift(ash, world(a - 5, k * 11.5 + 3.6), world(a + 5, k * 11.5 + 3.6), -1, 3.4, 1.1);
    if (!how) continue;
    rubble(s, ...world(a + 5, k * 14), 4, 60, 1.9, 0.9);
    // What came off it, lying where it came down.
    if (how === 2) { const [u, w] = world(a + 3, k * 24); framed(s, [u, G(u, w) + 2.0, w], E(Math.PI / 2 - 0.12, SUNWARD + 1.9, 0.3, 'YXZ'), () => lamplighter(s, { h: 13, bowl: false, tide: FLOOR + 3 })); mound(ash, u, w, 9, 5, 1.6, 1); }
  }
}, { far: 1000 });

// ---- The ships, and what was here before them ----
const beach = (s: Mason, a: number, t: number, dy: number, rot: THREE.Euler, build: () => void) => { const [x, z] = world(a, t); framed(s, [x, FLOOR + dy, z], rot, build); };
add('ship-great', (s, ash) => {
  // The biggest of them, over on her side against the pier, her deck to the way.
  beach(s, -30, -106, 1.6, E(-0.035, SUNWARD + 0.22, -0.52, 'YXZ'), () => hull(s, { long: 66, beam: 17, high: 10.5, seed: 3, mast: 21, lost: (u, k, side) => (side > 0 ? 0.55 * smooth(0.42, 0.75, noise3(u * 4, k * 3, 7)) + 0.6 * smooth(0.75, 1, k) * noise3(u * 6, 2, 2) : smooth(0.55, 0.72, noise3(u * 3.4 + 2, k * 2.4, 3)) * 0.95) }));
  for (const [a, t, rx, rz, h] of [[-38, -115, 24, 8, 2.6], [-14, -113, 14, 6, 2.0], [-56, -112, 12, 6, 1.6], [-32, -96, 16, 4, 0.9]] as const) mound(ash, ...world(a, t), rx, rz, h, SUNWARD + Math.PI / 2 + 0.22);
}, { far: 1100 });
add('ship-dock', (s, ash) => {
  // One shored upright on her blocks, half built or half broken up.
  beach(s, -36, 128, 2.7, E(0, SUNWARD + 0.38, 0.03, 'YXZ'), () => {
    hull(s, { long: 52, beam: 13.5, high: 9, seed: 9, lost: (u, k, side) => smooth(0.2, 0.95, k + 0.4 * (noise3(u * 3, side, 4) - 0.5) + (u > 0.1 ? 0.45 : 0)) });
    s.tide = -10;
    for (let i = -5; i <= 5; i++) { s.stone([0, -1.5, i * 4.3], [3, 2.9, 1.7], E(0, s.rnd(-0.03, 0.03), 0), { rough: 0.06, bevel: 0.1, chip: 0.35, skew: 0.02 }); s.solid([0, -1.5, i * 4.3], [1.5, 1.5, 0.85]); }
    s.tide = 60; s.rgb = [1.35, 1.08, 0.9];
    for (let i = -4; i <= 4; i++) for (const k of [-1, 1]) if (noise3(i * 2.1, k * 3, 8) < 0.72) s.limb([[k * 9.5, -2.7, i * 5.1, 0.28, 0.28], [k * 5.2, 5.2, i * 5, 0.24, 0.24]], V(0, 0, 1));
    s.rgb = [1, 1, 1];
  });
  for (let i = 0; i < 5; i++) mound(ash, ...world(-52 + i * 9, 113 + i * 4), 6, 3, 0.7, i);
}, { far: 1100 });
add('ship-broken', (s, ash) => {
  // One that broke her back coming down, her two halves apart; the bow looks at the gate.
  beach(s, -116, -76, 0.3, E(-0.2, SUNWARD + Math.PI - 0.5, 0.22, 'YXZ'), () => hull(s, { long: 56, beam: 14.5, high: 9, seed: 15, from: 0.02, lost: (u, k) => smooth(0.5, 0.75, noise3(u * 4, k * 3, 21)) * 0.8 + (u < 0.14 ? 0.5 : 0) }));
  beach(s, -96, -122, -0.8, E(0.14, SUNWARD + Math.PI - 0.95, -0.34, 'YXZ'), () => hull(s, { long: 56, beam: 14.5, high: 9, seed: 16, to: -0.06, lost: (u, k) => smooth(0.45, 0.72, noise3(u * 4, k * 3, 27)) * 0.9 + (u > -0.2 ? 0.5 : 0) }));
  for (const [a, t, r] of [[-108, -92, 9], [-118, -72, 7], [-92, -124, 8]] as const) { mound(ash, ...world(a, t), r * 1.4, r * 0.8, 1.5, a); rubble(s, ...world(a, t), 5, 30, 1.1, 0.3); }
}, { far: 1000 });
add('leviathan', (s, ash) => {
  leviathan(s, [world(-70, 66), world(-52, 76), world(-28, 82), world(-2, 80), world(20, 70), world(38, 72)].map(([x, z]) => V(x, 0, z)), 12.5, G);
  for (const [a, t, r] of [[-46, 84, 9], [-20, 76, 10], [8, 82, 9], [-66, 72, 6]] as const) mound(ash, ...world(a, t), r * 1.5, r * 0.7, 1.1, a);
}, { far: 1000 });
for (const [n, [a, to]] of ([[-52, [-6, -80]], [36, [24, 52]]] as const).entries()) add(`pier-${n}`, (s) => {
  pier(s, round(edge(4, a) + 1.2, a), world(to[0], to[1]), QUAYS[4], FLOOR, 8.4, (i, m) => (n ? (i === 2 ? 0.05 : i === m - 1 ? 0.4 : 1) : i < 4 ? 1 : i === 4 ? 0.35 : i === m - 1 ? 0 : 0.6));
}, { far: 900 });

// ---- The sea wall ----
/** half of what the gate and its towers take up, in degrees */
const GATE = 8.2;
const BACK = 180 - GATE;
/** The long stair up the back of the wall: from here on the floor to here on its head */
const CLIMB = { from: 143.5, to: 169, wide: 5.2 };
const wallLost = (a: number) => { const b = breached(a) * (WALL.level - SEA + 0.6); return b > 0.3 ? b : Math.max(0, n1(a * 0.7, 9) - 0.72) * 9; };
for (const [n, [a0, a1]] of ([[MOUTH - 1, 154], [154, BACK], [-BACK, -154], [-154, -MOUTH + 1]] as const).entries()) {
  const inner = arc(() => WALL.r, a0, a1), outer = arc(() => WALL.r + WALL.thick, a0, a1, true), top = ((CLIMB.to - a0) / (a1 - a0)) * inner.length;
  add(`sea-wall-${n}`, (s) => rampart(s, { line: inner, level: WALL.level, walk: WALL.thick - 1, tide: -7 - n1(n, 3) * 3, course: 1.85, len: 4.1, parapet: 1.2, lost: (d) => wallLost(mix(a0, a1, d / inner.length)), open: n === 1 ? [[top - 1, top + 6.5]] : [] }), { far: 1400 });
  add(`sea-face-${n}`, (s) => rampart(s, { line: outer, level: WALL.level, walk: 1.1, tide: 2.6, course: 1.5, len: 3.3, parapet: 1.5, lost: (d) => wallLost(mix(a0, a1, d / outer.length)) }), { far: 1100 });
}
add('buttresses', (s) => {
  for (const a of [140.5, -141, -147.5, -165.4]) {
    const [x, z] = round(WALL.r - 1.8, a), [u, w] = round(1, a), h = 40 + n1(a, 3) * 3;
    framed(s, [x, FLOOR - 0.5, z], Math.atan2(MID.x - u, MID.z - w), () => tower(s, { x: 0, z: 0, y: 0, foot: [4.2, 8.4], head: [2.6, 3.2], h, tide: -14, course: 1.6, len: 3, top: (sd, q) => h * (0.93 + 0.1 * noise3(q * 2 + sd, a, 1)) }));
  }
}, { far: 1400 });
add('wall-stair', (s) => {
  // Its treads lie against the wall's own batter, on a bank of masonry that climbs with them.
  const { from, to, wide } = CLIMB, y0 = FLOOR, H = WALL.level + 0.06 - y0, n = Math.round(H / 0.34), face = (y: number) => WALL.r - 0.13 * (WALL.level - y), aAt = (k: number) => mix(from, to, k), yAt = (k: number) => y0 + H * Math.max(0, Math.min(1, k));
  // (three landings on the way)
  const climb = (k: number) => { let y = 0; for (const [a, b, c, d] of [[0, 0.225, 0, 0.25], [0.255, 0.48, 0.25, 0.5], [0.51, 0.735, 0.5, 0.75], [0.765, 0.985, 0.75, 1]] as const) if (k >= a) y = mix(c, d, Math.min(1, (k - a) / (b - a))); return y; };
  const len = (to - from) * D * (WALL.r - 6);
  s.tide = -16;
  s.courses({ F: (u, v) => { const k = u, y = y0 - 1 + v, r = face(yAt(climb(k))) - wide - 0.13 * (yAt(climb(k)) - y); return V(...((q) => [q[0], y, q[1]] as P3)(round(r, aAt(k)))); }, inward: (u) => { const [x, z] = round(1, aAt(u)); return V(x - MID.x, 0, z - MID.z); }, width: len, height: H + 1, course: 1.5, len: 3.1, depth: 1.1, top: (u) => yAt(climb(u)) - y0 + 1.9 });
  for (let i = 0; i < n * 1.35; i++) {
    const k0 = i / (n * 1.35), k1 = (i + 1) / (n * 1.35), y = yAt(climb((k0 + k1) / 2)), r1 = face(y) + 0.4, r0 = face(y) - wide + 0.5;
    for (let j = 0; j < 2; j++) {
      const c: P3[] = [], ra = mix(r0, r1, j / 2) + 0.01, rb = mix(r0, r1, (j + 1) / 2) - 0.01;
      for (let q = 0; q < 8; q++) { const [x, z] = round(q & 4 ? rb : ra, aAt(q & 1 ? k1 + 0.0012 : k0)); c.push([x, q & 2 ? y : y - 0.9, z]); }
      s.tide = -10;
      s.hexa(c, { bevel: 0.05, chip: 0.35, tint: s.rnd(0.78, 0.98) });
    }
  }
  const m = 40;
  for (let i = 0; i < m; i++) {
    const k0 = i / m, k1 = (i + 1) / m, y1 = yAt(climb(k0)), y2 = yAt(climb(k1)), r = face((y1 + y2) / 2) - wide / 2 + 0.5, [x0, z0] = round(r, aAt(k0)), [x1, z1] = round(r, aAt(k1)), l = Math.hypot(x1 - x0, z1 - z0), pitch = Math.atan2(y2 - y1, l), yaw = Math.atan2(x1 - x0, z1 - z0);
    s.solid([(x0 + x1) / 2, (y1 + y2) / 2 - 0.55, (z0 + z1) / 2], [wide / 2 + 0.3, 0.5, Math.hypot(l, y2 - y1) / 2 + 0.12], new THREE.Quaternion().setFromEuler(E(-pitch, yaw, 0, 'YXZ')));
    // the bank under it, and the kerb
    const h = (Math.min(y1, y2) - y0 - 1.1) / 2;
    if (h > 0.3) s.solid([(x0 + x1) / 2, y0 + h, (z0 + z1) / 2], [wide / 2 + 0.6, h, l / 2 + 0.05], new THREE.Quaternion().setFromAxisAngle(UP, yaw));
  }
}, { far: 1400 });

// ---- The gate ----
const gateFrame = () => { const [x, z] = world(-(WALL.r + 5.5), 0); return [x, 0, z] as P3; };
add('gate-towers', (s) => framed(s, gateFrame(), SUNWARD, () => {
  for (const k of [-1, 1]) {
    const h = 84, y = FLOOR - 1;
    tower(s, { x: k * 21.6, z: 0.5, y, foot: [9.4, 12.5], head: [6.2, 7], h, tide: -5, course: 2.1, len: 3.9, crown: true, band: 52,
      top: k > 0 ? (sd, u) => h - 5 * smooth(0.6, 0.85, noise3(u * 2 + sd, 7, 7)) : (sd, u) => 66 + 9 * noise3(u * 2.3 + sd * 2, 5, 3) - (sd === 2 ? 8 * smooth(0.3, 0.8, u) : 0) });
    s.sunwheel(new THREE.Matrix4().compose(V(k * 21.6, 27, 9.35), new THREE.Quaternion().setFromEuler(E(Math.PI / 2 - 0.065, 0, 0)), V(1, 1, 1)), 4.4, 0.42, { field: true });
    // The rings the chains ran through.
    s.tide = 60;
    s.lathe([[2.5, -0.35], [2.9, 0], [2.5, 0.35], [2.1, 0], [2.5, -0.35]], 26, new THREE.Matrix4().compose(V(k * 21.6, -12, 12.2), new THREE.Quaternion().setFromEuler(E(Math.PI / 2 - 0.35, 0, 0)), V(1, 1, 1)));
  }
}), { far: 2200 });
add('gate-leaves', (s) => framed(s, gateFrame(), SUNWARD, () => {
  const y0 = FLOOR - 2, y1 = 10.5, rows = 11, h = (y1 - y0) / rows;
  // Two leaves of black stone, shut; never opened.
  for (const k of [-1, 1]) for (let j = 0; j < rows; j++) for (let i = 0; i < 3; i++) {
    const w = 13.2 / 3, x = k * (0.32 + (i + 0.5) * w), y = y0 + (j + 0.5) * h, out = i === 1 ? 0.5 : 0;
    s.tide = -3 + (i === 1 ? 2 : 0);
    s.stone([x, y, 1.4 + out], [w - 0.06, h - 0.05, 4.4], E(0, 0, 0), { rough: 0.07, bevel: 0.14, chip: 0.25, skew: 0.004, tint: 0.92 });
  }
  s.tide = -1;
  for (const y of [-31, -24, 6]) for (const k of [-1, 1]) s.stone([k * 6.9, y, 4.2], [12.7, 1.15, 0.9], E(0, 0, 0), { rough: 0.05, bevel: 0.14, chip: 0.3, skew: 0.004 });
  s.solid([0, (y0 + y1) / 2, 1.6], [13.5, (y1 - y0) / 2, 2.6]);
  // The seal: a wheel twenty metres across, half of it on each leaf.
  const c = V(0, -9, 3.9), q = new THREE.Quaternion().setFromEuler(E(Math.PI / 2, 0, 0)), at = new THREE.Matrix4().compose(c, q, V(1, 1, 1));
  s.tide = -10;
  s.sunwheel(at, 10.2, 1.25, { tint: 1.08 });
  s.lathe([[12, -0.6], [12, 0.42], [11.6, 0.6], [11.15, 0.6], [10.9, 0.3], [10.9, -0.6]], 72, at, { tint: 0.95 });
  // What the towers carry between them.
  for (const [y, h2, d, z] of [[12.6, 3.9, 9, 1.5], [16.1, 2.6, 10.2, 1.5], [18.5, 1.7, 8.6, 1.5]] as const) { s.tide = -10; for (let i = 0; i < 5; i++) s.stone([(i - 2) * 5.9, y, z], [5.86, h2, d], E(0, 0, s.rnd(-0.003, 0.003)), { rough: 0.07, bevel: 0.16, chip: 0.35, skew: 0.006 }); }
  s.solid([0, 15, 1.5], [14.8, 4.4, 4.6]);
}), { far: 2200 });
add('gate-works', (s, ash, bronze) => {
  // The chains that were to have opened it: one still up, one let go; and the anchor somebody made fast to the end of it.
  const [gx, , gz] = gateFrame(), R = SUNWARD, P = (x: number, y: number, z: number) => V(gx + Math.cos(R) * x + Math.sin(R) * z, y, gz - Math.sin(R) * x + Math.cos(R) * z);
  const [ax, az] = world(-104, -30), y = G(ax, az);
  chain(bronze, [P(21.6, -14.6, 12.6), P(22.5, -24, 20), P(24, -33.5, 31), P(27, FLOOR + 0.1, 47), P(31, FLOOR + 0.4, 62), P(33, FLOOR + 0.9, 78), V(ax, y + 1.4, az)], 1.25);
  chain(bronze, [P(-21.6, -14.6, 12.6), P(-21.8, -24, 13.8), P(-22.4, -34.6, 15.6), P(-26, FLOOR + 0.6, 21), P(-20, FLOOR + 0.6, 30), P(-29, FLOOR + 0.5, 39)], 1.25);
  bronze.frame = new THREE.Matrix4().compose(V(ax, y + 1.35, az), new THREE.Quaternion().setFromEuler(E(0.1, SUNWARD + 0.5, 0.5, 'YXZ')), V(1, 1, 1));
  anchor(bronze, 13);
  for (const q of bronze.solids) { q.c.applyMatrix4(bronze.frame); q.q.premultiply(new THREE.Quaternion().setFromRotationMatrix(bronze.frame)); }
  bronze.frame = null;
  mound(ash, ax, az, 7, 5, 1.2, 1);
  for (const k of [-1, 1]) { rubble(s, ...world(-(WALL.r - 14), k * 33), 7, 80, 2.6, 1.6); fallenSlab(s, ...world(-(WALL.r - 18), k * 41), FLOOR - 1, SUNWARD, 0.5, 9, 13, 2.2, FLOOR + 5); }
}, { far: 1100, big: true });
add('gate-keepers', (s) => {
  // Two of the lamplighters, three times the height of the rest. They face the leaves.
  for (const k of [-1, 1]) { const [x, z] = world(-(WALL.r - 24), k * 24), h = 38; framed(s, [x, FLOOR - 1, z], SUNWARD, () => lamplighter(s, { h, tide: -20, top: k > 0 ? (q) => h * (0.71 + 0.07 * noise3(q * 5, 4, 9)) : undefined })); }
}, { far: 1500 });

// ---- The light that was to have brought them in ----
const LIGHT: [number, number] = round(252, 121);
add('first-light', (s, ash) => {
  const [x, z] = LIGHT, y = G(x, z);
  tower(s, { x, z, y, foot: [10, 10], head: [7.6, 7.6], h: 21, tide: y + 7, course: 1.4, len: 2.6, crown: true, band: 14 });
  drum(s, { x, z, y: y + 21, r: 6, h: 19, dome: 0.2, tide: y + 27, top: (a) => 7 + 13 * smooth(0.25, 0.75, noise3(Math.cos(a) * 0.9 + 4, 1, Math.sin(a) * 0.9)) });
  for (let i = 0; i < 6; i++) { const a = i * 1.05; rubble(s, x + Math.cos(a) * 14, z + Math.sin(a) * 14, 4, 30, 1.8, 0.6); }
  mound(ash, x + 10, z + 8, 7, 4, 1, 1);
}, { far: 1800 });
add('rim-stones', (s, ash) => {
  for (const [a0, a1] of [[64, MOUTH - 3], [-MOUTH + 3, -84]] as const) for (let a = a0; a < a1; a += 5.2) {
    const [x, z] = round(rim(a) + (Math.round(a) % 2 ? 4.6 : 12.6), a), [u, w] = round(rim(a), a + 6);
    if (noise3(a, 2, 2) < 0.7) marker(s, x, z, Math.atan2(u - x, w - z), s.rnd(2.2, 3), s.rnd(1.4, 1.8)); else rubble(s, x, z, 2, 14, 0.9, 0.2);
    if (s.r() < 0.5) mound(ash, x, z, 2.4, 1.5, 0.35, a);
  }
}, { far: 420 });
add('strewn', (s, ash) => {
  // Loose stone and drifted ash about the floor, thickest under the walls.
  for (let i = 0; i < 46; i++) { const a = s.rnd(-180, 180), far = a > FROM && a < TO ? edge(4, a) - 4 : 176, r = Math.sqrt(s.rnd(0.1, 1)) * far, [x, z] = round(r, a); if (G(x, z) < FLOOR - 2 || G(x, z) > FLOOR + 3) continue; if (i % 3) rubble(s, x, z, s.rnd(2, 6), 18, s.rnd(0.5, 1.4), 0.1); else mound(ash, x, z, s.rnd(4, 9), s.rnd(2, 4), s.rnd(0.4, 1.1), a); }
}, { far: 300 });

let built: Promise<Built> | null = null;
/** Lay every stone. Done once; every visit shares it. */
export const buildAurelleDark = () => (built ??= layParts(PARTS, 9100, null, SPAN));

/** What Port Aurelle is in the Dark: the harbour that was built for a sea that had gone. */
export class AurelleDark {
  readonly group = new THREE.Group();
  readonly ready: Promise<unknown>;
  private stones: Stones;
  private leak = new LeakWater();
  private fire = shaftFire();
  constructor() {
    this.group.name = 'aurelle-dark';
    this.stones = new Stones(this.group, buildAurelleDark());
    this.fire.position.set(FX, G(FX, FZ) + 0.75, FZ);
    this.group.add(this.leak.group, this.fire);
    this.ready = this.stones.ready;
  }
  warm() {
    this.stones.warm();
    DRY_BED.value.set(MID.x, MID.z, WALL.r + 4, FLOOR + 3);
    const spot = (s: number, t: number, r: number, k: number): [number, number, number, number] => [...world(s, t), r, k];
    treadGround('aurelle', [spot(HEAD + 12, 0, 26, 0.85), spot(20, 0, 34, 0.8), spot(-90, 0, 32, 0.8), spot(145, 0, 26, 0.7), spot(205, 0, 24, 0.7), [...round(240, -68), 22, 0.8]]);
  }
  leave() {
    this.stones.leave();
    treadGround('aurelle', []);
    AIR_FLOOR.value = 0;
    AIR_FLOOR.mist = 1;
    DRY_BED.value.set(0, 0, 0.001, -100);
  }
  update(dt: number, eye: THREE.Vector3) {
    this.stones.update(eye);
    // The haze lies on the harbour's floor, not on the sea's level far over it.
    const near = smooth(760, 330, Math.hypot(eye.x - MID.x, eye.z - MID.z));
    AIR_FLOOR.value = (FLOOR + 4) * near;
    AIR_FLOOR.mist = 1 - 0.72 * near;
    this.leak.update(dt, eye);
    this.fire.material.uniforms.t!.value += dt;
    this.fire.visible = eye.distanceTo(this.fire.position) < 260;
  }
}
/** Where the fire burns, and the post to read beside it. */
export const AURELLE_HEARTH = { fire: [FX, FZ] as const, post: world(HEAD + 8.5, 20.5) };

import * as THREE from 'three';
import { darkHeightAt as heightAt } from './landform';
import { treadGround } from './ground';
import { COURT, FACES, fallen, GREAT_WHEEL, LEVELS, NORTH, SLIDE, SOUTH, WALK, WEST, WOUND, WOUND_WAY } from './landform/glenLand';
import { mix, smooth } from './landform/strip';
import { drift, marker, mound, pillar, rubble, tower, wall } from './masonry/build';
import { drum, E, eastward, fallenSlab, framed, house, paving, rampart, steps, straight } from './masonry/city';
import { Mason, noise3, type P3 } from './masonry/mason';
import { layParts, Stones, type Built, type Part } from './masonry/place';
import { greatWheel, pilgrimRoad, shield, spear } from './masonry/relics';
import { shaftFire } from './masonry/stone';
import { StoneWheat } from './wheat';

// What Elder Glen is in the Dark: the city that was there first. The land that
// feeds a kingdom fed one then too, under a sun that never set, and this is
// where they kept the grain: three walled terraces above the river, a bridge
// that no longer reaches, granaries, a court where the wheel-stones turned, and
// over it all a keep split to the root. South of it the wheat still stands,
// turned to stone. North-east is the hole the light made.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const G = (x: number, z: number) => heightAt(x, z);
const [T1, T2, T3] = LEVELS;
const [F1, F2, F3] = FACES;
/** the road's own axis: bridge, gate, avenue, stair */
const AXIS = 12;
const GATE_X = 47.5;
/** where the stair from the first terrace to the second, and the second to the third, come up (z) */
const UP2 = AXIS, UP3 = -24;
const WEST_STAIR = { from: -111, z: 0, wide: 8.5 };
/** The fire on the highest terrace, and the stone beside it. */
export const GLEN_FIRE = { x: -63, z: 0 };
export const GLEN_WHEEL: [number, number] = [-125, 0];

const n1 = (x: number, s: number) => noise3(x, s, 2.5);
/** where a wall's head has crumbled: a bite here and there */
const worn = (seed: number, much = 1) => (s: number) => Math.min(1.8, Math.max(0, n1(s * 0.09 + seed, seed) - 0.66) * 14 * much) + (n1(s * 0.5, seed + 4) > 0.86 ? 0.8 : 0);

type HouseAt = [x: number, z: number, w: number, d: number, turn: number, h: number, seed: number];
const houses = (s: Mason, all: HouseAt[]) => all.forEach((h) => house(s, ...h));

const PARTS: Part[] = [];
const add = (name: string, lay: Part['lay'], o: Partial<Part> = {}) => PARTS.push({ name, lay, ...o });

// ---- The river wall ----
{
  const cuts = [NORTH[0], -92, -62, -30, AXIS - 8.6], south = [AXIS + 8.6, SOUTH[0]];
  const lostAt = (z: number) => { const f = fallen(z); return f > 0.04 ? f * 13 + n1(z * 0.4, 6) * 2 * f : worn(3)(z + 200); };
  for (let i = 0; i + 1 < cuts.length; i++) add(`river-wall-${i}`, (s) => rampart(s, { line: eastward(F1, cuts[i]!, cuts[i + 1]!), level: T1, walk: WALK, tide: 6.3, piers: 11, lost: (d) => lostAt(cuts[i]! + d) }), { far: 900 });
  add('river-wall-south', (s) => rampart(s, { line: eastward(F1, south[0]!, south[1]!), level: T1, walk: WALK, tide: 6.3, piers: 12, lost: (d) => worn(11)(d) + smooth(28, 36, d) * 6 }), { far: 900 });
  add('river-fallen', (s, ash) => {
    // Where it went: whole lengths of it leaning out over the water, and the rest in the shallows.
    for (const [z, out, lean, w, h, dy, turn] of [[-79, 0.6, 0.2, 5.4, 9.6, -0.4, 0.05], [-85.5, 2.2, 0.42, 5, 9, -0.8, -0.12], [-92, 4.6, 0.78, 4.6, 8.4, -0.9, 0.2], [-99, 3.2, 0.55, 5.6, 8.8, -1, -0.06], [-105.5, 5.2, 0.98, 4.4, 7.4, -0.6, 0.24], [-111, 1.8, 0.36, 5.2, 9.2, -0.7, -0.15], [-71, 0.2, 0.09, 4.8, 9.4, -0.3, 0.02]] as const) fallenSlab(s, F1(z) + out, z, G(F1(z) + out, z) + dy, Math.PI / 2 + turn, lean, w, h, 1.15, 5.2);
    for (const [z, out, r, n, big, heap] of [[-82, 3, 4, 50, 1.6, 1.1], [-90, 2, 6, 90, 1.9, 1.8], [-97, 5, 5, 80, 2, 1.5], [-104, 1, 6, 90, 1.7, 1.6], [-113, 3, 5, 60, 1.6, 1.0], [-95, -7, 6, 60, 1.3, 0.7], [-106, -9, 5, 40, 1.1, 0.4]] as const) rubble(s, F1(z) + out, z, r, n, big, heap);
    for (const [z, out] of [[-88, -9], [-101, -12], [-110, -8]] as const) mound(ash, F1(z) + out, z, 6, 3.4, 0.6, z);
  }, { far: 700 });
}

// ---- The gate, and the bridge that comes to it ----
add('gate', (s, ash) => {
  // Laid facing north and turned: its own +z looks east, over the river.
  framed(s, [GATE_X, 0, AXIS], Math.PI / 2, () => {
    const sill = T1 + 0.12, y = -0.6, tide = 13.6;
    const slit = (us: number[], v: number, h = 2.6) => us.map((u) => ({ u0: u - 0.028, u1: u + 0.028, v0: v, v1: v + h }));
    const bite = (side: number, u: number, seed: number) => noise3(side * 5 + u * 3.2, seed, 8);
    const T = { y, tide, crown: true, course: 0.72, len: 1.45, band: 19.4 } as const;
    // (its own left hand is north, up the river: that one kept its height)
    tower(s, { ...T, x: 9.3, z: 0, foot: [5.0, 5.3], head: [3.2, 3.3], h: 27.5, cuts: (sd) => (sd % 2 ? slit([0.36, 0.64], 13.4) : slit([0.34, 0.62], 13.4).concat(slit([0.7], 6.6, 2.2))), top: (sd, u) => 27.5 - Math.max(0, bite(sd, u, 13) - 0.55) * 10 });
    tower(s, { ...T, x: -9.3, z: 0, foot: [5.0, 5.3], head: [3.4, 3.5], h: 23, cuts: (sd) => (sd % 2 ? slit([0.5], 13.2) : slit([0.36, 0.66], 13.2).concat(slit([0.3], 6.6, 2.2))), top: (sd, u) => { const along = sd === 0 ? 1 - u : sd === 2 ? u : sd === 3 ? 1 : 0; return 23.6 - along * 5.6 + (bite(sd, u, 21) - 0.5) * 4; } });
    // Between them: a wall down to the water, the door, the wheel over it.
    const half = 5.4, top = sill + 12.6, H = top - y, dw = 2.5, dh = 7, d = 2.5;
    s.tide = tide - 0.6;
    for (const sd of [-1, 1]) {
      s.courses({
        F: (u, v) => V((u * 2 - 1) * half, y + v, sd * (d + (H - v) * 0.03)), inward: () => V(0, 0, -sd), width: half * 2, height: H, depth: 0.85, course: 0.74, len: 1.45,
        cuts: [{ u0: 0.5 - dw / half / 2, u1: 0.5 + dw / half / 2, v0: sill - y, v1: sill - y + dh }], top: (u) => H - Math.max(0, noise3(u * 4, 2, sd + 7) - 0.56) * 4,
      });
      for (const [out, w0, w1, up] of [[0.4, dw, dw + 0.68, dh + 0.85], [0.2, dw + 0.68, dw + 1.35, dh + 1.5]] as const) {
        for (const k of [-1, 1]) for (let v = 0; v < up - 0.1; ) { const c = Math.min(s.rnd(1.1, 1.8), up - v), cc: P3[] = []; for (let i = 0; i < 8; i++) cc.push([k * (i & 1 ? w1 : w0), sill + (i & 2 ? v + c - 0.01 : v + 0.01), sd * (i & 4 ? d + 0.35 + out : d - 0.55)]); s.hexa(cc, { rough: 0.035, bevel: 0.055, chip: 0.2, tint: 1.05 }); v += c; }
        for (let i = 0; i < 3; i++) { const c: P3[] = [], a0 = -w0 + (2 * w0 * i) / 3, a1 = -w0 + (2 * w0 * (i + 1)) / 3; for (let k = 0; k < 8; k++) c.push([k & 1 ? a1 - 0.01 : a0 + 0.01, sill + (k & 2 ? up : up - 0.68), sd * (k & 4 ? d + 0.35 + out : d - 0.55)]); s.hexa(c, { rough: 0.035, bevel: 0.055, chip: 0.2, tint: 1.05 }); }
      }
      for (let i = 0; i < 8; i++) if (!(sd > 0 && i === 2)) s.stone([-half + 0.9 + i * 1.3, top - 0.1 + s.rnd(-0.02, 0.02), sd * (d + 0.1)], [1.28, 0.7, 1.1], E(0, 0, 0), { rough: 0.055, bevel: 0.08, chip: 0.35, skew: 0.012, tint: 1.04 });
      s.sunwheel(new THREE.Matrix4().compose(V(0, sill + 10.55, sd * (d + 0.12)), new THREE.Quaternion().setFromEuler(E((sd * Math.PI) / 2, 0, 0)), V(1, 1, 1)), 1.75, 0.26, { tint: 1.1, field: true });
    }
    for (const k of [-1, 1]) {
      s.courses({ F: (u, v) => V(k * dw, sill - 0.4 + v, (u * 2 - 1) * (d - 0.5)), inward: () => V(k, 0, 0), width: d * 2 - 1, height: dh + 0.4, depth: 0.8, course: 0.74, len: 1.4, look: { tint: 0.8 } });
      const c: P3[] = []; for (let i = 0; i < 8; i++) c.push([k * (i & 1 ? half : dw + 0.5), i & 2 ? top - 0.8 : y, (i & 4 ? 1 : -1) * (d - 0.6)]); s.hexa(c, { tint: 0.5 });
      s.solid([k * (dw + 1.6), (top + y) / 2, 0], [1.55, (top - y) / 2, d]);
    }
    s.tide = 60;
    for (let i = 0; i < 5; i++) s.stone([0, sill + dh + 0.4, -2 + i], [dw * 2 + 1.8, 0.8, 0.98], E(0, 0, 0), { rough: 0.05, bevel: 0.06, tint: 1 });
    for (const [y0, y1] of [[y, sill - 0.35], [sill + dh + 0.8, top - 0.8]] as const) { const c: P3[] = []; for (let i = 0; i < 8; i++) c.push([(i & 1 ? 1 : -1) * dw * 1.2, i & 2 ? y1 : y0, (i & 4 ? 1 : -1) * (d - 0.6)]); s.hexa(c, { tint: 0.5 }); }
    s.solid([0, sill + dh + 2.8, 0], [dw + 0.2, 2.8, d]);
    s.solid([0, (sill + y) / 2, 0], [dw + 0.4, (sill - y) / 2, d + 0.4]);
    // Its threshold.
    s.tide = -10;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) s.stone([-1.68 + i * 1.68, sill - 0.2 + s.rnd(-0.015, 0.015), -2.3 + j * 1.15], [1.65, 0.42, 1.12], E(0, 0, 0), { rough: 0.03, bevel: 0.05, chip: 0.3, skew: 0.01, tint: 0.85 });
    // And the paving inside it. (The gate is thinner than the walls: the land's step comes up behind it, not under it.)
    for (let j = 0; j < 4; j++) for (let x = -8.4; x < 8.3; ) { const l = Math.min(s.rnd(1.3, 2.1), 8.4 - x); s.stone([x + l / 2, T1 - 0.17 + s.rnd(-0.02, 0.02), -3.5 - j * 1.2], [l - 0.03, 0.46, 1.17], E(0, 0, 0), { rough: 0.035, bevel: 0.055, chip: 0.3, skew: 0.012, tint: 0.88 }); x += l; }
    s.solid([0, T1 - 1, -5.2], [8.4, 1.06, 2.5]);
  });
  rubble(s, GATE_X - 7, AXIS + 12, 5, 70, 1.6, 1.9);
  rubble(s, GATE_X + 7, AXIS + 11, 3.6, 50, 1.5, 1.2);
  rubble(s, GATE_X - 9, AXIS - 6, 3, 30, 0.8, 0.2, { solid: false });
  drift(ash, [GATE_X - 5.6, AXIS + 5], [GATE_X - 5.6, AXIS + 15], 1, 3, 1, -0.2);
  drift(ash, [GATE_X - 5.6, AXIS - 15], [GATE_X - 5.6, AXIS - 5], 1, 3, 0.9, -0.2);
}, { far: 1000 });

add('bridge', (s, ash) => {
  const deck = T1 + 0.12, z = AXIS, W = 3.1;
  const slabs = (x0: number, x1: number) => {
    s.tide = -10;
    for (let k = 0; k < 4; k++) for (let x = x0; x < x1 - 0.2; ) { const l = Math.min(s.rnd(2.6, 4.2), x1 - x); s.stone([x + l / 2, deck - 0.34 + s.rnd(-0.03, 0.03), z - W + W * 0.25 + k * W * 0.5], [l - 0.02, 0.68, W * 0.5 - 0.02], E(0, 0, 0), { rough: 0.05, bevel: 0.07, chip: 0.35, skew: 0.006 }); x += l; }
    for (const o of [-1, 1]) for (let x = x0; x < x1 - 0.5; ) { const l = Math.min(s.rnd(1.2, 1.9), x1 - x); if (noise3(x * 0.3, o, 5) > 0.36) { const h = s.r() < 0.3 ? 0.5 : 0.95; s.stone([x + l / 2, deck + h / 2, z + o * (W - 0.32)], [l - 0.03, h, 0.66], E(0, s.rnd(-0.02, 0.02), 0), { rough: 0.05, bevel: 0.08, chip: 0.45, skew: 0.02 }); s.solid([x + l / 2, deck + h / 2, z + o * (W - 0.32)], [l / 2, h / 2, 0.32]); } x += l; }
    s.solid([(x0 + x1) / 2 - 0.3, deck - 0.36, z], [(x1 - x0) / 2 + 0.3, 0.36, W]);
  };
  const pier = (x: number, k = 1) => { const y = Math.min(G(x, z), G(x, z - 3), G(x, z + 3)) - 0.6, h = (deck - 0.68 - y) * k; tower(s, { x, z, y, foot: [2.1, 4.1], head: [1.6, 3.25], h, tide: 4.9, course: 0.66, len: 1.3, top: k < 1 ? (sd, u) => h * (0.62 + 0.75 * noise3(u * 3 + sd * 2, x, 3)) : undefined }); };
  for (const x of [57.5, 65.5, 73.5, 81.5]) pier(x);
  slabs(50.8, 82.6);
  // The span that came down: one end still on its pier, the other on the bank. The way up.
  const lean = (x0: number, y0: number, x1: number, y1: number, o: number, w: number, solid = true) => { const l = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0); s.tide = -10; s.stone([(x0 + x1) / 2, (y0 + y1) / 2 - 0.3, z + o], [l, 0.62, w], E(0, 0, a), { rough: 0.07, bevel: 0.08, chip: 0.5, skew: 0.012 }); if (solid) s.solid([(x0 + x1) / 2, (y0 + y1) / 2 - 0.3, z + o], [l / 2, 0.31, w / 2], new THREE.Quaternion().setFromEuler(E(0, 0, a))); };
  const foot = (x: number) => G(x, z) + 0.15;
  lean(82.4, deck - 0.05, 90.5, foot(90.5), -0.85, 1.5); lean(82.3, deck - 0.1, 91, foot(91), 0.75, 1.55); lean(83.4, 6.2, 89.5, foot(89.5) - 0.3, 2.6, 1.4, false);
  pier(91.5, 0.42);
  rubble(s, 88, z - 5, 4, 60, 1.5, 1.1);
  rubble(s, 87, z + 6, 4.4, 70, 1.6, 1.2);
  rubble(s, 79, z + 6.5, 3.4, 40, 1.4, 0.7);
  rubble(s, 70, z - 6.5, 3, 30, 1.4, 0.8);
  // The abutment on the far side.
  for (const o of [-1, 1]) wall(s, { a: [96, z + o * 3.6], b: [108, z + o * 3.6], h: 1.5, foot: 1.5, head: 1.2, course: 0.6, len: 1.3, ruin: (t) => 0.25 + 0.95 * noise3(t * 5, o, 9), tide: -10 });
  for (const o of [-1, 1]) marker(s, 110, z + o * 5, -Math.PI / 2 + Math.PI, 3.6, 1.9);
  mound(ash, 94, z + 4, 4, 2, 0.5, 0.4);
}, { far: 900 });

// Where two walls meet there was a tower. Some have kept more than others.
add('corner-towers', (s) => {
  const corner = (x: number, z: number, foot: number, up: number, foundation: number, seed: number, whole: boolean) => {
    const y = foundation - 0.8, h = up - y;
    tower(s, { x, z, y, foot: [foot, foot], head: [foot * 0.78, foot * 0.78], h, tide: mix(foundation, up, 0.42), course: 0.78, len: 1.6, crown: whole, top: (sd, u) => h - Math.max(0, noise3(sd * 4 + u * 2.6, seed, 5) - (whole ? 0.7 : 0.3)) * (whole ? 6 : 12) });
    rubble(s, x + foot + 1.6, z + foot * 0.6, 3, 34, 1.4, 0.8);
  };
  corner(F1(SOUTH[0]) - 2.6, SOUTH[0] - 1, 4.6, T1 + 5.5, 0.2, 3, false);
  corner(F2(SOUTH[1]) - 2.4, SOUTH[1] - 2.2, 4.1, T2 + 6.5, T1, 7, true);
  corner(F2(NORTH[1]) - 2.4, NORTH[1] + 2.4, 4.1, T2 + 4, T1, 11, false);
  corner(F3(NORTH[2]) - 2.4, NORTH[2] + 2.4, 3.8, T3 + 7, T2, 13, true);
  corner(F3(SOUTH[2]) - 2.4, SOUTH[2] - 2.4, 3.8, T3 + 3.6, T2, 17, false);
  corner(WEST[2] + 2.6, NORTH[2] + 2.6, 4.3, T3 + 5, 6, 19, false);
}, { far: 1100 });

// ---- The lowest terrace ----
add('avenue', (s) => {
  paving(s, F2(AXIS) + 13, GATE_X - 5.5, AXIS - 5, AXIS + 5, (x) => mix(0.86, 0.66, smooth(20, 40, Math.abs(x - 26))));
  paving(s, -2, 18, -20, AXIS - 6, () => 0.5);
}, { far: 260, shadow: false });
add('avenue-pillars', (s) => {
  // A pillar every so often down both sides, most of them stumps; a wheel on the whole ones.
  for (let i = 0; i < 5; i++) for (const o of [-1, 1]) {
    const x = 36 - i * 6.4, z = AXIS + o * 6.6, k = noise3(i * 1.7, o, 3), whole = k > 0.5;
    s.tide = T1 + 2.6;
    pillar(s, x, z, T1, 1.4, whole ? 5.6 : 0.9 + k * 4, whole);
    if (whole) { s.stone([x, T1 + 5.85, z], [2.1, 0.6, 2.1], E(0, 0, 0), { rough: 0.05, bevel: 0.1, chip: 0.35, skew: 0.02 }); s.sunwheel(new THREE.Matrix4().compose(V(x, T1 + 4, z - o * 0.74), new THREE.Quaternion().setFromEuler(E((-o * Math.PI) / 2, 0, 0)), V(1, 1, 1)), 0.46, 0.07, { tint: 1.12, field: true }); }
    else rubble(s, x + o, z + o * 1.6, 2.2, 18, 0.9, 0.2);
  }
}, { far: 420 });
add('threshing-court', (s, ash, _bronze, grain) => {
  const { x, z, r, deep } = COURT, k = r / 11, y = T1 - deep, top = T1 + 0.08, at = (a: number, d: number): [number, number] => [x + Math.cos(a) * d, z + Math.sin(a) * d];
  const way = [0.35, 0.35 + Math.PI];
  const onWay = (a: number, w: number) => way.some((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * r < w);
  s.tide = y + 1.5;
  s.courses({ F: (u, v) => { const [px, pz] = at(u * Math.PI * 2, r); return V(px, y - 0.5 + v, pz); }, inward: (u) => V(Math.cos(u * Math.PI * 2), 0, Math.sin(u * Math.PI * 2)), width: Math.PI * 2 * r, height: deep + 0.5, depth: 1.1, course: 0.62, len: 1.35, skip: (u) => onWay(u * Math.PI * 2, 1.7) });
  // The kerb: broad slabs right round (the land drops away underneath them), and a low broken wall on it.
  for (const [r0, r1, n] of [[r - 0.15, r + 1.9, 36], [r + 1.92, r + 3.3, 40], [r + 3.32, r + 4.7, 44]] as const) for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2 + 0.0015, a1 = ((i + 1) / n) * Math.PI * 2 - 0.0015;
    if (r0 < r + 3 && onWay((a0 + a1) / 2, 1.5)) continue;
    s.tide = s.r() < 0.2 ? 60 : -10;
    const c: P3[] = [], dy = s.rnd(-0.03, 0.03);
    for (let k = 0; k < 8; k++) { const [px, pz] = at(k & 1 ? a1 : a0, k & 4 ? r1 : r0); c.push([px, k & 2 ? top + dy : y - 0.4, pz]); }
    s.hexa(c, { rough: 0.03, bevel: 0.05, chip: 0.25, tint: s.tide > 0 ? 1.7 : 0.9 });
  }
  for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * Math.PI * 2; if (onWay(a, 2.6)) continue; const [px, pz] = at(a, r + 2.8); s.solid([px, (top + y) / 2, pz], [2.85, (top - y) / 2, 2.85], new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -a)); }
  s.tide = -10;
  for (let i = 0; i < 40; i++) { const a = ((i + 0.5) / 40) * Math.PI * 2, w = noise3(Math.cos(a) * 2, 5, Math.sin(a) * 2); if (onWay(a, 2.8) || w < 0.4) continue; const [px, pz] = at(a, r + 0.75), h = w > 0.62 ? 1.35 : 0.75; s.stone([px, top + h / 2 - 0.02, pz], [0.9, h, 1.5], E(0, -a, 0), { rough: 0.06, bevel: 0.08, chip: 0.4, skew: 0.02 }); s.solid([px, top + h / 2, pz], [0.45, h / 2, 0.77], new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -a)); }
  for (const a of way) { const [px, pz] = at(a, r - 3.4); steps(s, { x: px, z: pz, turn: Math.PI / 2 - a, wide: 3, y0: y, y1: T1 + 0.05, run: 4.8, cheek: 0.6, tide: y + 1 }); const [qx, qz] = at(a, r + 3.4); s.stone([qx, T1 - 0.45, qz], [4.4, 1.1, 5], E(0, -a, 0), { bevel: 0.05, tint: 0.85 }); s.solid([qx, T1 - 0.46, qz], [2.2, 0.55, 2.5], new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -a)); }
  // Its floor is the wheel: a rim, spokes, a hub, and the trough the stones ran in.
  for (const [r0, r1, n, pale] of [[8.2 * k, r - 0.1, 30, 0], [6.6 * k, 8.2 * k - 0.05, 26, 1], [1.7 * k, 6.6 * k - 0.05, 16, 0]] as const) for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2 + 0.003, a1 = ((i + 1) / n) * Math.PI * 2 - 0.003, spoke = n === 16 && i % 2 === 0, c: P3[] = [], dy = pale ? -0.2 : s.rnd(-0.02, 0.03);
    s.tide = pale || spoke ? -10 : 60;
    if (s.r() < 0.06) continue;
    for (let q = 0; q < 8; q++) { const [px, pz] = at(q & 1 ? a1 : a0, q & 4 ? r1 : r0); c.push([px, q & 2 ? y + 0.26 + dy : y - 0.3, pz]); }
    s.hexa(c, { rough: 0.02, bevel: 0.04, chip: 0.2, tint: pale || spoke ? 1.02 : 1.6 });
  }
  s.solid([x, y + 0.02, z], [r * 0.72, 0.22, r * 0.72]);
  s.solid([x, y + 0.02, z], [r * 0.72, 0.22, r * 0.72], new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 4));
  s.tide = -10;
  s.lathe([[1.65, -0.2], [1.65, 0.5], [1.5, 0.62], [0.55, 0.66], [0.5, 2.9], [0.34, 3.2], [0, 3.25]], 28, new THREE.Matrix4().makeTranslation(x, y + 0.1, z), { wobble: 0.03 });
  s.solid([x, y + 1.6, z], [0.7, 1.7, 0.7]);
  // One stone still stands in its trough. One lies where it rolled.
  const mill = (f: THREE.Matrix4, R: number, half: number) => {
    s.lathe([[R, -half], [R + 0.05, 0], [R, half], [R - 0.12, half + 0.08], [0.5, half + 0.08], [0.46, half - 0.1], [0, half - 0.1]], 44, f, { wobble: 0.02 });
    s.lathe([[R - 0.12, half + 0.08], [0.5, half + 0.08], [0, half - 0.1]], 44, f.clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI)), { wobble: 0.02 });
    for (const k of [0, Math.PI]) s.sunwheel(f.clone().multiply(new THREE.Matrix4().makeRotationX(k)).multiply(new THREE.Matrix4().makeTranslation(0, half + 0.05, 0)), R * 0.72, 0.09, { tint: 1.06 });
  };
  { const a = 2.1, R = 1.95, [px, pz] = at(a, 7.35 * k), f = new THREE.Matrix4().compose(V(px, y + R + 0.05, pz), new THREE.Quaternion().setFromEuler(E(0, -a, 0)).multiply(new THREE.Quaternion().setFromEuler(E(0, 0, Math.PI / 2 - 0.05))), V(1, 1, 1)); mill(f, R, 0.52); s.solid([px, y + R, pz], [0.6, R, 1.4], new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -a)); const [bx, bz] = at(a, 3.7 * k); s.stone([bx, y + R + 0.05, bz], [6.6 * k, 0.4, 0.4], E(0, -a, 0), { rough: 0.04, bevel: 0.06, chip: 0.4 }); }
  { const [px, pz] = at(-1.15, 7.4 * k), f = new THREE.Matrix4().compose(V(px, y + 0.98, pz), new THREE.Quaternion().setFromEuler(E(0.26, 0.4, 0.1)), V(1, 1, 1)); mill(f, 1.95, 0.52); s.solid([px, y + 0.9, pz], [1.5, 0.52, 1.5], new THREE.Quaternion().setFromEuler(E(0.26, 0.4, 0.1))); }
  // What they were threshing.
  for (const [a, d, rx, h] of [[2.9, 8.6, 2.2, 0.9], [-0.35, 7.6, 1.7, 0.6], [1.3, 9.2, 1.8, 0.8], [-2.2, 5, 1.5, 0.35]] as const) { const [px, pz] = at(a, d * k); mound(grain, px, pz, rx, rx * 0.8, h + 0.25, a); }
  mound(ash, ...at(-2.5, 8.5 * k), 3, 1.8, 0.7, 0.5);
  rubble(s, ...at(0.9, 9 * k), 1.8, 14, 0.8, 0.3);
}, { far: 420 });
add('lower-houses-south', (s) => { houses(s, [[17, 28, 12, 9, 0.05, 2.8, 2], [33, 28.5, 10, 9, -0.08, 2.2, 5], [47, 32, 9, 9, 0.12, 1.8, 7], [9, 41, 11, 8, 0.1, 3, 9], [27, 43, 10, 8, 0, 2, 12], [44, 44, 9, 7, -0.1, 1.6, 14]]); }, { far: 380 });
add('lower-houses-mid', (s) => { houses(s, [[27, -5, 10, 8.5, 0.04, 3, 3], [10, -9, 10, 8, -0.04, 2.6, 6], [27.5, -17, 7, 8, 0.1, 2.2, 8], [-5.5, -16, 6, 8, 0, 2.4, 11]]); }, { far: 380 });
add('lower-houses-north', (s) => { houses(s, [[-1, -62, 11, 8, 0.05, 2.7, 4], [12, -65, 7, 9, -0.1, 2, 10], [1, -80, 10, 9, 0.12, 2.3, 13], [-9, -96, 10, 9, 0.06, 2.6, 15], [-10, -111, 11, 8, -0.05, 1.8, 16]]); }, { far: 380 });
add('lower-ends', (s, ash) => {
  // North: hardly a wall at all, the land is as high as the terrace. South: open to the fields, but for a stub either side of the lane.
  wall(s, { a: [F1(NORTH[0]) - 14, NORTH[0]], b: [WEST[0] + 4, NORTH[0]], h: 3.2, foot: 2.6, head: 1.9, course: 0.7, len: 1.5, ruin: (t) => 0.15 + 1.05 * noise3(t * 7, 3, 3), tide: T1 + 1.2 });
  for (const [a, b, k] of [[-6, 2.4, 1], [9.6, 30, 2], [36, 54, 3]] as const) wall(s, { a: [a, SOUTH[0]], b: [b, SOUTH[0]], h: 3, foot: 2.2, head: 1.7, course: 0.65, len: 1.4, ruin: (t) => 0.3 + 0.9 * noise3(t * 5 + k * 4, k, 3), tide: T1 + 1.1 });
  for (const x of [1.6, 10.4]) tower(s, { x, z: SOUTH[0], y: T1, foot: [1.35, 1.35], head: [1.0, 1.0], h: 5.2, tide: T1 + 2.4, course: 0.6, crown: x > 5, top: (sd, u) => (x > 5 ? 5.2 : 3.4 + 2 * noise3(u * 2 + sd, 4, 1)) });
  drift(ash, [12, SOUTH[0] - 1.2], [30, SOUTH[0] - 1.2], -1, 2.6, 0.8, -0.1);
}, { far: 500 });

// ---- The second terrace ----
{
  const cuts = [NORTH[1], -84, -50, -18, SOUTH[1]], slide = (z: number) => (1 - smooth(SLIDE.w * 0.5, SLIDE.w * 1.3, Math.abs(z - SLIDE.z))) * 9;
  for (let i = 0; i + 1 < cuts.length; i++) add(`second-wall-${i}`, (s) => rampart(s, { line: eastward(F2, cuts[i]!, cuts[i + 1]!), level: T2, walk: WALK, tide: T1 + 4.6, piers: 10.5, lost: (d) => Math.max(worn(17)(cuts[i]! + d + 200), slide(cuts[i]! + d)), open: [[UP2 - 6 - cuts[i]!, UP2 + 6 - cuts[i]!]] }), { far: 900 });
  add('second-ends', (s) => {
    rampart(s, { line: straight([WEST[1], SOUTH[1]], [F2(SOUTH[1]), SOUTH[1]], 1), level: T2, walk: WALK, tide: 11, piers: 11, lost: worn(23) });
    rampart(s, { line: straight([WEST[1], SOUTH[2]], [WEST[1], SOUTH[1]], 1), level: T2, walk: WALK, tide: 11, piers: 11, lost: worn(29) });
    rampart(s, { line: straight([F2(NORTH[1]), NORTH[1]], [WEST[1], NORTH[1]], 1), level: T2, walk: WALK, tide: 12, piers: 12, lost: worn(31) });
    rampart(s, { line: straight([WEST[1], NORTH[1]], [WEST[1], NORTH[2]], 1), level: T2, walk: WALK, tide: 12, piers: 11, lost: worn(37) });
  }, { far: 900 });
  add('slide', (s, ash) => {
    const x = F2(SLIDE.z), z = SLIDE.z;
    for (const [dx, dz, r, n, big, heap] of [[4, 0, 6, 110, 1.4, 0.5], [-3, 2, 4, 50, 1.1, 0.2], [9, -2, 5, 60, 1.2, 0.3]] as const) rubble(s, x + dx, z + dz, r, n, big, heap, { solid: false });
    mound(ash, x + 6, z + 4, 4, 2.4, 0.5, 0.3);
  }, { far: 300 });
  add('second-stair', (s) => { const x = F2(UP2) + 1; steps(s, { x: x + 11.6, z: UP2, turn: -Math.PI / 2, wide: 7.4, y0: T1, y1: T2 + 0.06, run: 11.8, tide: T1 + 3.2 }); }, { far: 700 });
  add('granaries', (s, ash, _b, grain) => {
    const broken = (y: number, at: number, k: number) => (a: number) => y * (1 - k * Math.max(0, Math.cos(a - at))) + (noise3(Math.cos(a) * 3, y, Math.sin(a) * 3) - 0.5) * 2;
    drum(s, { x: -18, z: 33, y: T2, r: 5.2, h: 6.6, door: -Math.PI / 2 });
    drum(s, { x: -32.5, z: 34, y: T2, r: 5.2, h: 6.6, door: -Math.PI / 2 + 0.2 });
    drum(s, { x: -47.5, z: 33.5, y: T2, r: 5.2, h: 6.6, door: -Math.PI / 2, top: broken(9.5, 0.9, 0.62) });
    drum(s, { x: -59, z: 37, y: T2, r: 4.4, h: 6, door: -2.2, top: broken(4.6, 2.2, 0.5) });
    // (grain still stands in them, and has run out at the doors)
    for (const [gx, gz, r, h] of [[-18, 34.5, 4.2, 2.6], [-32.8, 35.5, 4.2, 3], [-47.5, 34.5, 4.1, 2.2], [-18, 27.2, 2.6, 0.6], [-31.6, 28, 2.2, 0.45], [-43, 28.6, 3.2, 0.8], [-59, 38, 3.4, 1.4]] as const) mound(grain, gx, gz, r, r * 0.9, h, gx);
    rubble(s, -43, 30, 3.6, 44, 1.2, 0.6);
    rubble(s, -61, 32, 3, 34, 1.1, 0.5);
    drift(ash, [-58, 42.4], [-12, 42.4], -1, 3, 0.9, 0);
  }, { far: 700 });
  add('north-granaries', (s, ash, _b, grain) => {
    drum(s, { x: -31, z: -89, y: T2, r: 5.2, h: 6.6, door: 0.4 });
    drum(s, { x: -38, z: -106, y: T2, r: 5.2, h: 6.6, door: 0, top: (a) => 7.6 + 3.2 * Math.cos(a - 2.6) + 1.4 * noise3(Math.cos(a) * 3, 2, Math.sin(a) * 3) });
    drum(s, { x: -53, z: -106.5, y: T2, r: 4.6, h: 6, door: 0.6 });
    for (const [gx, gz, r, h] of [[-31, -89, 4.2, 2.4], [-38, -106, 4.1, 2], [-25, -86.6, 2.4, 0.6], [-31.8, -106, 2, 0.5]] as const) mound(grain, gx, gz, r, r * 0.9, h, gz);
    rubble(s, -43, -101, 3.4, 40, 1.1, 0.5);
    mound(ash, -26, -98, 4, 2.6, 0.5, 1);
  }, { far: 700 });
  add('second-houses', (s) => { houses(s, [[-19, -2, 10, 9, 0.05, 2.9, 3], [-33, 3, 8, 10, 0, 3.3, 6], [-20, -34, 9, 9, 0.04, 2.6, 9], [-33, -42, 9, 8, -0.1, 3, 12], [-25, -52, 9, 7, 0.1, 2.2, 14], [-36, -58, 7, 9, 0.02, 2.5, 5]]); }, { far: 420 });
  add('second-paving', (s) => { paving(s, F3(UP2) + 6, F2(UP2) - 5.2, UP2 - 5, UP2 + 5, () => 0.7); paving(s, F3(UP3) + 13, F2(UP3) - 5.2, UP3 - 4, UP3 + 4, () => 0.6); }, { far: 240, shadow: false });
}

// ---- The highest terrace ----
{
  const cuts = [NORTH[2], -62, -34, SOUTH[2]];
  for (let i = 0; i + 1 < cuts.length; i++) add(`third-wall-${i}`, (s) => rampart(s, { line: eastward(F3, cuts[i]!, cuts[i + 1]!), level: T3, walk: WALK, tide: T2 + 4.4, piers: 10, lost: (d) => worn(41)(cuts[i]! + d + 200), open: [[UP3 - 5.4 - cuts[i]!, UP3 + 5.4 - cuts[i]!], [-8 - cuts[i]!, 8 - cuts[i]!]] }), { far: 900 });
  add('third-stair', (s) => { const x = F3(UP3) + 1; steps(s, { x: x + 11.4, z: UP3, turn: -Math.PI / 2, wide: 6.4, y0: T2, y1: T3 + 0.06, run: 11.6, tide: T2 + 3 }); }, { far: 700 });
  // The great wall that looks west, over the Sunwheel you come by.
  const west = (z0: number, z1: number, seed: number, open: [number, number][] = []) => (s: Mason) => rampart(s, { line: straight([WEST[2], z0], [WEST[2], z1], 1), level: T3, walk: WALK, tide: 15.5, course: 0.95, len: 2.1, piers: 9.5, lost: worn(seed), open });
  add('west-wall-north', west(NORTH[2], -48, 43), { far: 900 });
  add('west-wall-mid', west(-48, SOUTH[2], 47, [[48 - 7.5, 48 + 7.5]]), { far: 900 });
  add('third-ends', (s) => {
    rampart(s, { line: straight([WEST[2], SOUTH[2]], [F3(SOUTH[2]), SOUTH[2]], 1), level: T3, walk: WALK, tide: 16, piers: 10, lost: worn(53) });
    rampart(s, { line: straight([F3(NORTH[2]), NORTH[2]], [WEST[2], NORTH[2]], 1), level: T3, walk: WALK, tide: 16.5, piers: 11, lost: worn(59) });
  }, { far: 900 });
  add('west-stair', (s, ash) => {
    const { from, z, wide } = WEST_STAIR, y0 = G(from, z);
    steps(s, { x: from, z, turn: Math.PI / 2, wide, y0, y1: T3 + 0.06, run: WEST[2] - from - 0.4, cheek: 1.7, tide: 15 });
    // Two pylons at its foot, two at its head.
    for (const o of [-1, 1]) {
      const zz = z + o * (wide / 2 + 2.6);
      tower(s, { x: from + 0.5, z: zz, y: G(from, zz) - 0.3, foot: [2.3, 2.1], head: [1.6, 1.45], h: 10.5, tide: 13, course: 0.7, len: 1.3, crown: true, band: 7.4, top: (sd, u) => (o > 0 ? 10.5 : 7 + 4.6 * noise3(u * 2 + sd * 2, 7, 2)) });
      s.sunwheel(new THREE.Matrix4().compose(V(from - 1.75, G(from, zz) + 4.9, zz), new THREE.Quaternion().setFromEuler(E(0, 0, Math.PI / 2 - 0.066)), V(1, 1, 1)), 1.05, 0.14, { tint: 1.12, field: true });
      tower(s, { x: WEST[2] + 2.2, z: zz + o * 0.4, y: T3, foot: [2.1, 2.1], head: [1.5, 1.5], h: 11, tide: T3 + 4.2, course: 0.7, len: 1.3, crown: o < 0, top: (sd, u) => (o < 0 ? 11 : 6 + 5 * noise3(u * 2 + sd * 2, 3, 6)) });
      rubble(s, from + 6, zz + o * 4, 3.6, 40, 1.3, 0.7);
      drift(ash, [from + 3, zz + o * 0.4], [WEST[2] - 3, zz + o * 0.4], o, 3.4, 1.1, 0);
    }
    // Paving round the Sunwheel, and to the first step.
    const [wx, wz] = GLEN_WHEEL;
    for (let k = 0; k < 4; k++) { const n = [10, 15, 21, 27][k]!, r0 = 1.7 + k * 1.75; for (let i = 0; i < n; i++) { if (s.r() < 0.04 + k * 0.11) continue; const a = ((i + k * 0.4) / n) * Math.PI * 2, r = r0 + 0.88, px = wx + Math.cos(a) * r, pz = wz + Math.sin(a) * r; s.tide = s.r() < 0.18 ? 60 : -10; s.slab([px, G(px, pz) + 0.09, pz], 0.84, ((Math.PI * r) / n) * 0.96, -a, 0.35, { tint: s.tide > 0 ? 1.7 : s.rnd(0.75, 0.95), round: 7, lie: [(G(px + 1, pz) - G(px - 1, pz)) / 2, (G(px, pz + 1) - G(px, pz - 1)) / 2] }); } }
    paving(s, wx + 8, from + 0.6, -4, 4, () => 0.75);
  }, { far: 900 });
  // The keep: split to the root, one half fallen away.
  add('keep', (s, ash) => {
    const x = -64, z = -49, h = 29, F = [8.6, 8.6] as const;
    const top = (sd: number, u: number) => {
      const a = u * 2 - 1, [px, pz] = sd === 0 ? [a, -1] : sd === 1 ? [1, a] : sd === 2 ? [-a, 1] : [-1, -a], k = px! * 0.78 + pz! * 0.62 - 0.22, rough = (noise3(px! * 3, 4, pz! * 3) - 0.5) * 6;
      return k < -0.16 ? h + 1 - Math.max(0, rough) * 0.8 + k * 2 : k < 0.2 ? mix(9, 15, Math.abs(k) * 4) + rough * 0.6 : 18 + rough - k * 4;
    };
    tower(s, { x, z, y: T3, foot: [...F], head: [5.9, 5.9], h, tide: T3 + 9.5, course: 0.86, len: 1.8, band: 19, crown: true, top, cuts: (sd) => (sd === 1 ? [{ u0: 0.44, u1: 0.56, v0: 0, v1: 3.4 }, { u0: 0.2, u1: 0.235, v0: 9, v1: 12 }] : [{ u0: 0.3, u1: 0.33, v0: 9, v1: 12 }, { u0: 0.62, u1: 0.65, v0: 13, v1: 16 }]) });
    for (const [dx, dz, r, n, big, heap, st] of [[12, 5, 7, 120, 2.1, 2.6, 1.2], [8, 13, 6, 90, 1.8, 1.9, 1], [-11, 6, 4, 40, 1.4, 0.8, 1], [3, -11, 4, 40, 1.4, 0.8, 1]] as const) rubble(s, x + dx, z + dz, r, n, big, heap, { stretch: st });
    fallenSlab(s, x + 14, z + 11, T3 - 0.6, 0.9, 1.05, 5, 8, 1.3, T3 - 10);
    for (const o of [-1, 1]) wall(s, { a: [x - 17, z + o * 15], b: [x + 16, z + o * 15], h: 3.4, foot: 1.7, head: 1.3, course: 0.6, len: 1.3, ruin: (t) => 0.2 + noise3(t * 6, o, 5), tide: T3 + 1.5 });
    mound(ash, x + 7, z + 16, 6, 3, 0.8, 0.4);
  }, { far: 1100 });
  add('north-yard', (s) => { house(s, -68, -82, 14, 10, 0.03, 3.4, 8); house(s, -56, -74, 7, 8, 0.1, 2.4, 5); rubble(s, -74, -70, 4, 40, 1.2, 0.5); }, { far: 420 });
  // Who the stair was for: they sat in pairs along the way. Someone has had them down to the shins.
  add('processional', (s, ash) => {
    paving(s, WEST[2] + WALK, -49.5, -5, 5, () => 0.8);
    for (let i = 0; i < 3; i++) for (const o of [-1, 1]) {
      const x = -75 + i * 9.4, z = o * 9.2, y = T3 + 1.5, k = noise3(i * 2.3, o, 7);
      s.tide = T3 + 0.7;
      s.stone([x, T3 + 0.7, z], [3.9, 1.7, 4.4], E(0, 0, 0), { rough: 0.05, bevel: 0.09, chip: 0.35, skew: 0.012 });
      s.stone([x, T3 + 1.7, z + o * 1.1], [3.3, 1.5 + k, 1.9], E(0, 0, 0), { rough: 0.1, bevel: 0.1, chip: 0.6, skew: 0.04 });
      s.solid([x, T3 + 0.8, z], [1.95, 0.8, 2.2]);
      s.solid([x, T3 + 2, z + o * 1.1], [1.6, 0.9, 0.95]);
      s.vary = 0.05;
      s.tide = -10;
      framed(s, [x, y, z], o > 0 ? Math.PI : 0, () => {
        for (const f of [-0.72, 0.72]) {
          const cut = 1.5 + 1.9 * noise3(i + f, o, 1), side = V(1, 0, 0);
          s.limb([[f, 0.22, 1.75, 0.36, 0.2], [f, 0.3, 1.35, 0.46, 0.27], [f, 0.42, 0.6, 0.44, 0.38], [f, 0.6, -0.05, 0.42, 0.5], [f, 0.5, -0.45, 0.36, 0.4]], side);
          s.limb([[f, 0.5, -0.05, 0.4, 0.42], [f, 1.1, -0.08, 0.38, 0.4], [f, 1.12, -0.08, 0.46, 0.48], [f, 1.42, -0.08, 0.46, 0.48], [f, 1.44, -0.08, 0.4, 0.42], [f, 1 + cut, -0.1, 0.5, 0.52]], side);
        }
      });
      s.vary = 0.16;
      rubble(s, x + 1, z - o * 2.9, 2.4, 20, 1, 0.2);
    }
    mound(ash, -70, 14, 7, 3, 0.7, 0.1);
    // Pillars along the south side, and what they held.
    for (let i = 0; i < 6; i++) { const x = -79 + i * 6, h = [5.4, 5.4, 2.2, 5.4, 1.2, 3.4][i]!; s.tide = T3 + 2.4; pillar(s, x, 17, T3, 1.35, h, h === 5.4); if (h === 5.4) s.stone([x, T3 + 5.7, 17], [2, 0.6, 1.6], E(0, 0, 0), { rough: 0.05, bevel: 0.09, chip: 0.35 }); }
    s.stone([-76, T3 + 6.4, 17], [7, 0.85, 1.1], E(0, 0, 0.01), { rough: 0.06, bevel: 0.09, chip: 0.4, skew: 0.01 });
    rubble(s, -64, 16, 3.4, 36, 1.1, 0.4);
    // The bowl the fire stands in.
    s.lathe([[1.9, 0], [1.75, 0.5], [2.3, 0.95], [2.35, 1.15], [2.0, 1.18], [1.7, 0.85], [0, 0.7]], 30, new THREE.Matrix4().makeTranslation(GLEN_FIRE.x, T3, GLEN_FIRE.z), { wobble: 0.04 });
    s.solid([GLEN_FIRE.x, T3 + 0.55, GLEN_FIRE.z], [1.8, 0.6, 1.8]);
    marker(s, GLEN_FIRE.x + 4, GLEN_FIRE.z - 3.4, 2.5, 1.7, 1.5, { wheel: false, lean: -0.12 });
  }, { far: 420 });
  // At the end of the way the wheel stands up on the wall's edge, and the whole city is seen through it.
  add('wheel-window', (s) => {
    const x = F3(0) - 2.4, R = 7.6, y = T3 + R * 0.93, f = new THREE.Matrix4().compose(V(x, y, 0), new THREE.Quaternion().setFromEuler(E(0, 0, -Math.PI / 2)), V(1, 1, 1));
    s.tide = T3 + 4;
    // (its own angle 0 points down; it has lost its north shoulder)
    greatWheel(s, f, R, { gone: (i, outer) => (outer ? i >= 17 && i <= 21 : i >= 18 && i <= 21) || i === 0, short: (i) => i === 3, ground: T3 });
    s.tide = T3 + 1.2;
    for (const o of [-1, 1]) { s.stone([x, T3 + 0.95, o * 3.6], [3.4, 2.3, 3.6], E(0, 0, 0), { rough: 0.06, bevel: 0.1, chip: 0.35, skew: 0.015 }); s.solid([x, T3 + 0.95, o * 3.6], [1.7, 1.15, 1.8]); s.stone([x, T3 + 2.5, o * 5.6], [2.6, 1.6, 2], E(o * -0.5, 0, 0), { rough: 0.07, bevel: 0.1, chip: 0.5, skew: 0.03 }); }
    rubble(s, x - 3, -8, 3, 30, 1.3, 0.7);
    rubble(s, x + 9, -7, 3.4, 40, 1.5, 0.8);
  }, { far: 1100 });
}

// ---- The country round it ----
add('east-road', (s, ash) => pilgrimRoad(s, ash, [[234, 57], [216, 50], [196, 42], [176, 35], [156, 27], [136, 19], [120, 14], [106, AXIS]], 17), { far: 260 });
// (from the Sunwheel on the east bank down to the bridge)
add('bank-path', (s, ash) => pilgrimRoad(s, ash, [[124.5, -7], [120, 1], [113, 8], [107, AXIS - 0.5]], 60), { far: 220 });
add('field-lane', (s, ash) => pilgrimRoad(s, ash, [[6, SOUTH[0] + 2], [6, 60], [6, 70], [6, 80]], 30), { far: 220 });
add('toppled-wheel', (s, ash, bronze) => {
  const [x, z] = GREAT_WHEEL, R = 12.5, y = G(x, z), turn = -2.45, f = new THREE.Matrix4().compose(V(x, y + 7.4, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.38, turn, -0.12, 'YXZ')), V(1, 1, 1));
  s.tide = y + 2.8;
  greatWheel(s, f, R, { gone: (i, outer, half) => (outer ? i === 12 || i === 13 || (i === 25 && !!half) : i === 13 && !!half), short: (i) => i === 5, ground: y });
  const ax = V(1, 0, 0).applyQuaternion(new THREE.Quaternion().setFromRotationMatrix(f));
  for (const [k, r, m, b, h] of [[-10.5, 4.6, 70, 1.9, 1.5], [10.5, 4.6, 66, 1.7, 1.4], [0, 5.4, 60, 1.3, 0.7]] as const) rubble(s, x + ax.x * k, z + ax.z * k, r, m, b, h, { stretch: 1.2, dir: -turn });
  mound(ash, x + ax.x * -8, z + ax.z * -8, 9, 5.5, 1.9, turn);
  mound(ash, x + ax.x * 8, z + ax.z * 8, 9, 5.5, 1.7, turn);
  // The row that walks from it to the crater's lip, smaller as it goes.
  const [ex, ez] = [WOUND.x + Math.cos(WOUND_WAY) * (WOUND.rim + 6), WOUND.z + Math.sin(WOUND_WAY) * (WOUND.rim + 6)], n = 11;
  for (let i = 0; i < n; i++) { const t = (i + 0.9) / n, mx = mix(x, ex, t) + Math.sin(t * 5) * 1.2, mz = mix(z, ez, t); if (Math.hypot(mx - x, mz - z) < 9) continue; marker(s, mx + 2.4, mz + 2.2, Math.PI * 0.9 + s.rnd(-0.1, 0.1), 3.6 - t * 1.7, 1.8 - t * 0.6, { lean: s.rnd(-0.14, 0.08), sink: 0.5 }); }
  for (const [dx, dz, r, tilt, dir, sink] of [[-13, 14, 2.4, 0.42, 0.5, 0.15], [-19, 8, 1.4, -0.3, 1.4, 0.1], [-6, 19, 1.6, 0.5, 2.6, 0.25]] as const) shield(bronze, ash, s, x + dx, z + dz, r, tilt, dir, sink);
  spear(bronze, V(x - 20, G(x - 20, z + 13) + 0.14, z + 13), E(0.1, 0.9, Math.PI / 2 - 0.05), 8, 2.7);
}, { far: 900 });
add('wound', (s, ash) => {
  const { x, z, isle, shore, rim, level } = WOUND, at = (a: number, d: number): [number, number] => [x + Math.cos(a) * d, z + Math.sin(a) * d];
  // Slabs down the way in and out along the bar.
  for (let d = rim + 4; d > isle - 1; d -= 1.75) {
    const w = d < shore ? 1.5 : 2, [px, pz] = at(WOUND_WAY + s.rnd(-0.006, 0.006), d), out = d < shore - 1;
    if (!out && s.r() < 0.14) continue;
    const y = out ? level + 0.22 : G(px, pz) + 0.1;
    s.tide = s.r() < 0.4 ? 60 : -10;
    s.slab([px, y, pz], 0.98, w * s.rnd(0.85, 1.05), -WOUND_WAY + s.rnd(-0.1, 0.1), out ? 1 : 0.45, { tint: s.tide > 0 ? 1.7 : 0.9, tilt: 0.02, lie: out ? [0, 0] : [(G(px + 1, pz) - G(px - 1, pz)) / 2, (G(px, pz + 1) - G(px, pz - 1)) / 2] });
    if (out) s.solid([px, y - 0.4, pz], [0.95, 0.4, w * 0.92], new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -WOUND_WAY));
  }
  // What the light threw up when it landed: black splinters all leaning out from the middle.
  const splinter = (a: number, d: number, h: number, w: number, lean: number) => {
    const [px, pz] = at(a, d), y = G(px, pz);
    framed(s, [px, y - 1.2, pz], E(lean, Math.PI / 2 - a, s.rnd(-0.12, 0.12), 'YXZ'), () => {
      s.tide = 63;
      const c: P3[] = [], tw = s.rnd(-0.3, 0.3);
      for (let i = 0; i < 8; i++) { const up = i & 2 ? 1 : 0, k = up ? s.rnd(0.12, 0.42) : 1; c.push([(i & 1 ? 1 : -1) * w * k + up * tw * w, up * (h + 1.2) * (i & 1 ? 1 : s.rnd(0.72, 0.95)), (i & 4 ? 1 : -1) * w * 0.62 * k]); }
      s.hexa(c, { rough: 0.16, bevel: 0.14, chip: 0.5, tint: 1.15 });
      s.solid([0, h * 0.45, 0], [w * 0.75, h * 0.55, w * 0.45]);
    });
  };
  for (let i = 0; i < 9; i++) { const a = 0.35 + (i / 9) * Math.PI * 2 + s.rnd(-0.12, 0.12); if (Math.abs(Math.sin((a - WOUND_WAY) / 2)) < 0.2) continue; splinter(a, isle - 0.6 + s.rnd(-0.6, 1.5), s.rnd(4, 9), s.rnd(1.0, 1.9), s.rnd(0.18, 0.5)); if (s.r() < 0.8) splinter(a + 0.16, isle + 1.4, s.rnd(2, 4), s.rnd(0.6, 1), s.rnd(0.3, 0.7)); }
  for (let i = 0; i < 26; i++) { const a = s.r() * Math.PI * 2; if (Math.abs(Math.sin((a - WOUND_WAY) / 2)) < 0.12) continue; splinter(a, s.rnd(shore - 1, rim + 2), s.rnd(1.6, 5.5), s.rnd(0.5, 1.3), s.rnd(0.25, 0.8)); }
  for (let i = 0; i < 16; i++) { const a = s.r() * Math.PI * 2; if (Math.abs(Math.sin((a - WOUND_WAY) / 2)) > 0.1) rubble(s, ...at(a, s.rnd(shore, rim)), 4, 34, 1.4, 0.2, { tint: 0.7 }); }
  // The stone that remembers.
  s.tide = -10;
  s.lathe([[1.5, -0.3], [1.5, 0.5], [1.32, 0.66], [1.05, 0.7], [0.9, 0.95], [0, 0.98]], 28, new THREE.Matrix4().makeTranslation(x, G(x, z), z), { wobble: 0.05 });
  mound(ash, ...at(1, 9), 5, 3, 0.4, 1);
}, { far: 700 });

let built: Promise<Built> | null = null;
/** Lay every stone. Done once; every visit shares it. */
export function buildGlenDark() {
  return (built ??= layParts(PARTS, 5200));
}

/** What Elder Glen is in the Dark: the river city, its stone wheat, and the First Wound. */
export class GlenDark {
  readonly group = new THREE.Group();
  readonly ready: Promise<unknown>;
  readonly wheat = new StoneWheat();
  private stones: Stones;
  private fire = shaftFire();
  constructor() {
    this.group.name = 'glen-dark';
    this.stones = new Stones(this.group, buildGlenDark());
    this.fire.position.set(GLEN_FIRE.x, T3 + 0.75, GLEN_FIRE.z);
    this.group.add(this.wheat.group, this.fire);
    this.ready = this.stones.ready;
  }
  warm() {
    this.stones.warm();
    treadGround('glen', [[5, -36, 46, 0.7], [14, 18, 44, 0.8], [-28, -8, 34, 0.75], [-63, -12, 40, 0.85], [WOUND.x, WOUND.z, 60, 0.9], [GREAT_WHEEL[0], GREAT_WHEEL[1], 28, 0.8], [GLEN_WHEEL[0] + 6, 0, 16, 0.8]]);
  }
  leave() {
    this.stones.leave();
    treadGround('glen', []);
  }
  update(dt: number, eye: THREE.Vector3) {
    this.stones.update(eye);
    this.wheat.update(eye);
    this.fire.material.uniforms.t!.value += dt;
    this.fire.visible = eye.distanceTo(this.fire.position) < 260;
  }
}

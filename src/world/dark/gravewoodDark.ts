import * as THREE from 'three';
import { physics } from '../../physics/physics';
import { GRAVEWOOD } from '../terrainHeight';
import { darkHeightAt as heightAt } from './landform';
import { DARK_HOLE, DARK_PLACES } from './ground';
import { landClaims, SHAFT_HOLE, shaftBrink } from './landform';
import { LAND_PARTS } from './landform/works';
import { drift, marker, mound, pillar, rubble, tower, wall } from './masonry/build';
import { Mason, noise3, type P3, type Solid } from './masonry/mason';
import { ashDrift, courtStone, oldBronze, SHAFT, SHAFT_DOWN, shaftFire, shaftLight } from './masonry/stone';

// What the Gravewood is in the Dark. Where the living world has a graveyard in
// a wood, here is what the graves were dug through: the Court of the Sunwheel,
// a walled precinct with its pylon gate, its colonnade, the round shaft that
// something violet still burns at the bottom of, and out along the old road the
// slabs and marker stones that led pilgrims in.

const CX = GRAVEWOOD.x, CZ = GRAVEWOOD.y;
const X = (d: number) => CX + d, Z = (d: number) => CZ + d;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const E = (x: number, y: number, z: number) => new THREE.Euler(x, y, z);
/** The Sunwheel you arrive at. */
const WHEEL: [number, number] = [X(0), Z(1.5)];
const SHAFT_AT: [number, number] = [SHAFT_HOLE.x, SHAFT_HOLE.z], SHAFT_R = SHAFT_HOLE.r, SHAFT_DEEP = SHAFT_HOLE.deep;
// The stair down its wall: from the gap in the parapet, turning north about. A
// few treads are gone: the first gap takes a jump, the others a long step.
const STEPS = 112, STAIR_A = 0.95, STAIR_TURN = (Math.PI * 2 * 1.32) / STEPS, TREAD = 1.95;
const stepGone = (i: number) => (i > 30 && i < 34) || i === 57 || i === 71;
const stepTop = (i: number) => shaftBrink() - 0.2 - i * 0.232;
/** kerb (layer 0) and parapet (layer 1) stones that went over the edge: the gap is the way in */
const KERB = 34, kerbGone = (i: number, l: number) => (l === 1 ? [2, 3, 4, 5, 11, 19, 20, 27] : [3, 4]).includes(i);
const GATE: [number, number] = [X(1), Z(-25)];
const FALLEN: [number, number] = [X(-79), Z(-92)];
/** The road out of the gate, north-north-east, as the living trail runs. */
const ROAD: [number, number][] = [[1, -30], [1.5, -34], [4, -40], [9, -50], [13, -60], [17, -70], [23, -80], [29, -90], [34, -100], [40, -110], [46, -120], [52, -130], [58, -140]].map(([x, z]) => [X(x!), Z(z!)]);
const BRIDGE: [number, number][] = [[X(-27), Z(-37)], [X(-56), Z(-86)]];
const HAND: [number, number] = [X(21), Z(31)];

const segDist = (x: number, z: number, a: [number, number], b: [number, number]) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
};
const fade = (d: number, r: number, soft: number) => Math.max(0, Math.min(1, (r + soft - d) / soft));

/** How much of a spot the Gravewood's ruins claim: 0 the forest may have it, 1 keep off. */
export function gravewoodClaims(x: number, z: number) {
  const dx = x - CX, dz = z - CZ, land = landClaims(x, z);
  if (land > 0.5) return land;
  if (dx < -125 || dx > 75 || dz < -160 || dz > 60) return 0;
  let k = fade(Math.max(Math.abs(dx) - 30, Math.abs(dz) - 27), 0, 6);
  k = Math.max(k, fade(Math.hypot(x - SHAFT_AT[0], z - SHAFT_AT[1]), SHAFT_R + 4.5, 5), fade(Math.hypot(x - GATE[0], z - GATE[1]), 14, 5), fade(Math.hypot(x - FALLEN[0], z - FALLEN[1]), 15, 6), fade(Math.hypot(x - HAND[0], z - HAND[1]), 7, 4));
  for (let i = 0; i + 1 < ROAD.length && k < 1; i++) k = Math.max(k, fade(segDist(x, z, ROAD[i]!, ROAD[i + 1]!), 3.4, 2.5));
  return Math.max(k, fade(segDist(x, z, BRIDGE[0]!, BRIDGE[1]!), 5, 3));
}

type Mat = 'stone' | 'ash' | 'bronze';
interface Chunk {
  name: string;
  mat: Mat;
  geo: THREE.BufferGeometry;
  /** hidden beyond this (m from its edge) */
  far: number;
  shadow: boolean;
}
interface Built {
  chunks: Chunk[];
  solids: Solid[];
}
let built: Promise<Built> | null = null;
/** What you stand on inside the shaft: the stair as one smooth slope (broken where treads are gone), the wall and the floor. */
function shaftSolid(): [Float32Array, Uint32Array] {
  const pos: number[] = [], idx: number[] = [], y = shaftBrink(), foot = y - SHAFT_DEEP, at = (a: number, r: number, h: number) => pos.push(SHAFT_AT[0] + Math.cos(a) * r, h, SHAFT_AT[1] + Math.sin(a) * r) / 3 - 1, quad = (a: number, b: number, c: number, d: number) => idx.push(a, b, c, a, c, d);
  for (let i = 0; i < STEPS; i++) {
    if (stepGone(i)) continue;
    const a0 = STAIR_A - i * STAIR_TURN, a1 = a0 - STAIR_TURN, h = stepTop(i), next = i + 1 < STEPS && !stepGone(i + 1), h0 = h, h1 = next ? stepTop(i + 1) : h, r = SHAFT_R - TREAD, R = SHAFT_R + 0.3;
    quad(at(a0, r, h0), at(a1, r, h1), at(a1, R, h1), at(a0, R, h0));
    quad(at(a0, r, h0 - 0.42), at(a1, r, h1 - 0.42), at(a1, R, h1 - 0.42), at(a0, R, h0 - 0.42));
    quad(at(a0, r, h0), at(a1, r, h1), at(a1, r, h1 - 0.42), at(a0, r, h0 - 0.42));
    if (i === 0 || stepGone(i - 1)) quad(at(a0, r, h0), at(a0, R, h0), at(a0, R, h0 - 0.42), at(a0, r, h0 - 0.42));
    if (!next) quad(at(a1, r, h1), at(a1, R, h1), at(a1, R, h1 - 0.42), at(a1, r, h1 - 0.42));
  }
  const S = 48;
  for (let i = 0; i < S; i++) {
    const a0 = (i / S) * Math.PI * 2, a1 = ((i + 1) / S) * Math.PI * 2, R = SHAFT_R + 0.06;
    quad(at(a0, R, foot - 0.5), at(a1, R, foot - 0.5), at(a1, R, y - 0.05), at(a0, R, y - 0.05));
    // (from the wall's head out under the kerb to the paving)
    quad(at(a0, R, y - 0.05), at(a1, R, y - 0.05), at(a1, R + 1.7, y + 0.06), at(a0, R + 1.7, y + 0.06));
    idx.push(at(a0, R + 0.2, foot + 0.12), at(a1, R + 0.2, foot + 0.12), at(0, 0, foot + 0.12));
  }
  return [new Float32Array(pos), new Uint32Array(idx)];
}

/** Lay every stone, a structure at a time so no frame is held long. Done once; every visit shares it. */
export function buildGravewoodDark() {
  return (built ??= (async () => {
    const chunks: Chunk[] = [], solids: Solid[] = [];
    for (const [i, part] of [...PARTS, ...LAND_PARTS].entries()) {
      const s = new Mason(700 + i * 37), a = new Mason(900 + i * 37), b = new Mason(1100 + i * 37);
      s.keepOff = [SHAFT_AT[0], SHAFT_AT[1], SHAFT_R + 1.9];
      part.lay(s, a, b);
      for (const [m, mat] of [[s, 'stone'], [a, 'ash'], [b, 'bronze']] as const) {
        solids.push(...m.solids);
        if (m.buf.nv) chunks.push({ name: `${part.name}-${mat}`, mat, geo: m.take(), far: mat === 'stone' ? part.far ?? 700 : 160, shadow: mat !== 'ash' && part.shadow !== false });
      }
      await new Promise((r) => setTimeout(r, 0));
    }
    return { chunks, solids };
  })());
}

const G = (x: number, z: number) => heightAt(x, z);
const FLOOR = () => G(WHEEL[0], WHEEL[1]);

interface Part {
  name: string;
  far?: number;
  shadow?: boolean;
  lay(s: Mason, ash: Mason, bronze: Mason): void;
}
const PARTS: Part[] = [
  // ---- The dais: three worn round steps, the wheel's own sign laid in the paving ----
  {
    name: 'dais',
    lay(s) {
      const [x, z] = WHEEL, y = FLOOR();
      const ring = (r0: number, r1: number, top: number, thick: number, n: number, keep: number, rough = 0.035) => {
        s.tide = -10;
        const turn = s.r();
        for (let i = 0; i < n; i++) {
          if (s.r() > keep) continue;
          const a0 = ((i + turn) / n) * Math.PI * 2 + 0.012 / r1, a1 = ((i + 1 + turn) / n) * Math.PI * 2 - 0.012 / r1, dy = s.rnd(-0.022, 0.012), c: P3[] = [];
          for (let k = 0; k < 8; k++) { const a = k & 1 ? a1 : a0, r = (k & 4 ? r1 + s.rnd(-0.06, 0.05) : r0 + 0.015) / Math.cos((a1 - a0) / 2) ** 0.5; c.push([x + Math.cos(a) * r, y + (k & 2 ? top + dy : top - thick), z + Math.sin(a) * r]); }
          s.hexa(c, { rough, bevel: 0.05, chip: 0.22, tint: 0.9 });
        }
      };
      ring(7.4, 9.0, 0.09, 0.6, 26, 0.9);
      ring(5.8, 7.4, 0.13, 0.6, 21, 1);
      ring(4.35, 5.8, 0.24, 0.6, 17, 1);
      // The inlay: spokes of pale stone between dark wedges.
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, c = Math.cos(a), t = Math.sin(a);
        s.tide = -10;
        for (const [r0, r1] of [[1.5, 2.95], [2.98, 4.33]] as const) {
          const q: P3[] = [];
          for (let k = 0; k < 8; k++) { const r = k & 1 ? r1 : r0, w = (k & 4 ? 1 : -1) * (0.17 + r * 0.03); q.push([x + c * r - t * w, y + (k & 2 ? 0.285 : -0.3), z + t * r + c * w]); }
          s.hexa(q, { rough: 0.02, bevel: 0.03, chip: 0.12, tint: 1.12 });
        }
        s.tide = 60;
        for (const [r0, r1] of [[1.5, 2.95], [2.97, 4.33]] as const) {
          const q: P3[] = [], b0 = 0.036 + 0.19 / r0, b1 = 0.036 + 0.19 / r1;
          for (let k = 0; k < 8; k++) { const r = k & 1 ? r1 : r0, b = k & 1 ? b1 : b0, an = a + (k & 4 ? Math.PI / 4 - b : b); q.push([x + Math.cos(an) * r, y + (k & 2 ? 0.262 : -0.3), z + Math.sin(an) * r]); }
          s.hexa(q, { rough: 0.02, bevel: 0.03, chip: 0.15, tint: 1.5 });
        }
      }
      s.tide = -10;
      s.lathe([[1.52, -0.2], [1.52, 0.25], [1.48, 0.285], [0, 0.285]], 32, new THREE.Matrix4().makeTranslation(x, y, z), { tint: 0.95, wobble: 0.02 });
      for (const [r, t] of [[9, 0.09], [7.4, 0.13], [5.8, 0.24]] as const) {
        const n = 12;
        for (let i = 0; i < n / 2; i++) s.solid([x, y + t / 2 - 0.25, z], [r * Math.cos(Math.PI / n), t / 2 + 0.25, r * Math.sin(Math.PI / n)], new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (i / n) * Math.PI * 2));
      }
    },
  },
  // ---- The court's floor ----
  {
    name: 'floor', far: 260, shadow: false,
    lay(s, ash) {
      const y0 = FLOOR();
      for (let z = -22; z < 21; ) {
        const d = s.rnd(1.1, 1.75);
        for (let x = -24 + s.r(); x < 24; ) {
          const w = s.rnd(1.1, 2.5), cx = x + w / 2, cz = z + d / 2, wx = X(cx), wz = Z(cz), r = Math.hypot(wx - WHEEL[0], wz - WHEEL[1]);
          x += w;
          const lost = noise3(cx * 0.16 + 9, 2, cz * 0.16) + (s.r() - 0.5) * 0.22 + Math.max(0, r - 17) * 0.012;
          if (r < 9.2 + w * 0.5 || lost > 0.6) continue;
          const g = G(wx, wz);
          if (g < y0 - 0.5) continue;
          s.tide = s.r() < 0.24 ? 60 : -10;
          const top = g + 0.05 + s.rnd(-0.03, 0.035), c: P3[] = [], tx = s.rnd(-0.02, 0.02), tz = s.rnd(-0.02, 0.02);
          for (let k = 0; k < 8; k++) { const a = (k & 1 ? 1 : -1) * (w / 2 - 0.018) + s.rnd(-0.05, 0.03), b = (k & 4 ? 1 : -1) * (d / 2 - 0.018) + s.rnd(-0.05, 0.03); c.push([wx + a, k & 2 ? top + a * tx + b * tz : top - 0.3, wz + b]); }
          s.hexa(c, r < 19 ? { rough: 0.028, bevel: 0.045, chip: 0.3, tint: s.tide > 0 ? 1.7 : 0.72 } : { bevel: 0.04, chip: 0.25, tint: s.tide > 0 ? 1.7 : 0.72 });
        }
        z += d;
      }
      for (const [x, z, rx, rz, h, t] of [[-15, 12, 6, 3.4, 0.42, 0.4], [14, -13, 5, 3, 0.36, -0.5], [17, 13, 6, 4, 0.5, 0.9], [-9, -17, 4.5, 2.4, 0.3, 0.1]] as const) mound(ash, X(x), Z(z), rx, rz, h, t);
    },
  },
  // ---- The precinct wall ----
  {
    name: 'court',
    lay(s, ash) {
      const y = FLOOR(), tide = y + 2.7, h = 5.4;
      const broken = (seed: number, lo: number, hi: number, gaps: [number, number, number][] = []) => (t: number) => {
        let k = lo + (hi - lo) * (0.25 + 0.75 * noise3(t * 5.2 + seed, seed, 1)) + (noise3(t * 21, seed, 4) - 0.5) * 0.22;
        for (const [at, w, to] of gaps) k = Math.min(k, to + Math.max(0, Math.abs(t - at) - w) * 5);
        return k;
      };
      const W = (a: [number, number], b: [number, number], ruin: (t: number) => number) => wall(s, { a: [X(a[0]), Z(a[1])], b: [X(b[0]), Z(b[1])], h, foot: 2.7, head: 1.6, ruin, tide, course: 0.6, len: 1.2 });
      // North, either side of the gate.
      W([-26, -24], [-10.6, -24], broken(3, 0.62, 1.05, [[0.34, 0.05, 0.42]]));
      W([12.6, -24], [26, -24], broken(8, 0.5, 1.0, [[0.8, 0.08, 0.2]]));
      // West: high enough to hold the colonnade, open where the sun comes through.
      W([-27, 21], [-27, -23], broken(14, 0.72, 1.1, [[0.56, 0.035, 0.1], [0.86, 0.02, 0.5]]));
      // South, fallen outward down the slope.
      W([-26, 22], [-4, 22], broken(23, 0.25, 0.85, [[0.55, 0.12, 0.08]]));
      W([4, 22], [26, 22], broken(29, 0.35, 0.95, [[0.4, 0.05, 0.25]]));
      // East, breached toward the shaft.
      W([27, -23], [27, 3], broken(37, 0.45, 1.0, [[0.45, 0.04, 0.35]]));
      W([27, 17], [27, 21], broken(41, 0.4, 0.8));
      // Corner piers, and buttresses down the long sides.
      const pier = (x: number, z: number, h1: number, w: number, seed: number) => tower(s, { x: X(x), z: Z(z), y: Math.min(y, G(X(x), Z(z))), foot: [w, w], head: [w * 0.74, w * 0.74], h: h1, tide, course: 0.6, top: (side, u) => h1 * (0.74 + 0.5 * noise3(side * 3 + u * 2.4, seed, 2)), len: 1.15 });
      pier(-27, -24, 8.2, 2.5, 1);
      pier(27, -24, 7.0, 2.4, 5);
      pier(-27, 22, 6.6, 2.4, 9);
      pier(27, 22, 7.6, 2.4, 12);
      for (const [x, z, h1, sd] of [[-28.2, -8, 5.8, 21], [-28.2, 8, 5.2, 22], [28.2, -10, 5.4, 23], [-14, 23.2, 4.4, 24], [15, 23.2, 5.0, 25], [-19, -25.2, 5.6, 26], [20, -25.2, 4.9, 27], [-3.4, 22, 4.6, 28], [3.4, 22, 5.6, 29]] as const) pier(x, z, h1, 1.35, sd);
      // What came down.
      for (const [x, z, r, n, big, heap, dir, st] of [[-27.4, -4, 4.2, 60, 1.25, 1.5, 0, 1.2], [25, -20, 3.4, 40, 1.1, 1.0, 0, 1], [-14, 24, 5, 64, 1.3, 1.2, 0, 1.5], [13, 21, 3.6, 40, 1.1, 0.9, 0, 1.2], [26.6, 4.6, 2.8, 44, 1.15, 0.8, 0, 1], [27, 15.6, 2.6, 34, 1.0, 0.6, 0, 1], [-21, -22, 3, 30, 1, 0.7, 0, 1], [24, -12, 2.8, 26, 1, 0.6, 0, 1], [-24, 18, 3, 28, 1, 0.7, 0, 1]] as const) rubble(s, X(x), Z(z), r, n, big, heap, { dir, stretch: st });
      for (const [a, b, side] of [[[-25, -22.6], [-10, -22.6], 1], [[13, -22.6], [25, -22.6], 1], [[25.6, -22], [25.6, 2], 1], [[-25, 20.6], [-4, 20.6], -1], [[4, 20.6], [25, 20.6], -1], [[-28.4, -20], [-28.4, 20], 1], [[-24, -25.4], [-10, -25.4], -1], [[13, -25.4], [24, -25.4], -1]] as const) drift(ash, [X(a[0]), Z(a[1])], [X(b[0]), Z(b[1])], side, 2.4, 0.75, -0.25);
    },
  },
  // ---- The pylon gate ----
  {
    name: 'gate',
    lay(s, ash) {
      const [gx, gz] = GATE, y = FLOOR(), tide = y + 6.6, near = 0;
      const slit = (us: number[], v: number, h = 2.3) => us.map((u) => ({ u0: u - 0.03, u1: u + 0.03, v0: v, v1: v + h }));
      const bite = (side: number, u: number, seed: number) => noise3(side * 5 + u * 3.2, seed, 8);
      tower(s, { x: gx - 8.4, z: gz, y, foot: [4.0, 3.7], head: [2.75, 2.5], h: 15.2, tide, band: 11.6, crown: true, near, cuts: (sd) => (sd % 2 ? slit([0.5], 8.2) : slit([0.32, 0.6], 8.2).concat(slit([0.74], 3.0, 2))), top: (sd, u) => (sd === 0 || sd === 3 ? 30 : 15.2 - Math.max(0, bite(sd, u, 3) - 0.52) * 9) });
      // The east tower lost its shoulder.
      tower(s, { x: gx + 8.4, z: gz, y, foot: [4.0, 3.7], head: [2.75, 2.5], h: 17, tide, band: 11.6, crown: true, near, cuts: (sd) => (sd % 2 ? slit([0.5], 8.4) : slit([0.4, 0.68], 8.2).concat(slit([0.25], 3.0, 2))), top: (sd, u) => { const along = sd === 0 ? u : sd === 2 ? 1 - u : sd === 1 ? 1 : 0; return 18.5 - along * 6.8 + (bite(sd, u, 11) - 0.5) * 4.2 - Math.max(0, noise3(along * 7, 5, 31) - 0.55) * 7; } });
      // Between them: the door, and the wheel over it.
      const half = 5.6, H = 11.2, dw = 2.25, dh = 6.5, d = 2.0;
      s.tide = tide - 0.3;
      for (const sd of [-1, 1]) {
        s.courses({
          F: (u, v) => V(gx + (u * 2 - 1) * half, y - 0.6 + v, gz + sd * (d - v * 0.02)), inward: () => V(0, 0, -sd), width: half * 2, height: H + 0.6, depth: 0.75, course: 0.7, len: 1.3,
          cuts: [{ u0: 0.5 - dw / half / 2, u1: 0.5 + dw / half / 2, v0: 0, v1: dh + 0.6 }], top: (u) => H + 0.6 - (sd > 0 ? Math.max(0, noise3(u * 4, 2, 7) - 0.5) * 3 : Math.max(0, noise3(u * 5, 9, 7) - 0.62) * 3),
        });
        // Architrave in two steps, worn round.
        for (const [out, w0, w1, top] of [[0.34, dw, dw + 0.62, dh + 0.75], [0.17, dw + 0.62, dw + 1.2, dh + 1.35]] as const) {
          for (const k of [-1, 1]) for (let v = -0.4; v < top - 0.1; ) { const c = Math.min(s.rnd(1.0, 1.7), top - v), cc: P3[] = []; for (let i = 0; i < 8; i++) cc.push([gx + k * (i & 1 ? w1 : w0), y + (i & 2 ? v + c - 0.01 : v + 0.01), gz + sd * (i & 4 ? d + out : d - 0.55)]); s.hexa(cc, { rough: 0.035, bevel: 0.055, chip: 0.2, tint: 1.05 }); v += c; }
          for (let i = 0; i < 3; i++) { const c: P3[] = [], a0 = -w0 + (2 * w0 * i) / 3, a1 = -w0 + (2 * w0 * (i + 1)) / 3; for (let k = 0; k < 8; k++) c.push([gx + (k & 1 ? a1 - 0.01 : a0 + 0.01), y + (k & 2 ? top : top - 0.62), gz + sd * (k & 4 ? d + out : d - 0.55)]); s.hexa(c, { rough: 0.035, bevel: 0.055, chip: 0.2, tint: 1.05 }); }
        }
        // Cornice.
        for (let i = 0; i < 8; i++) if (!(sd < 0 && i === 5)) s.stone([gx - half + 1.0 + i * 1.33, y + H - 0.15 + s.rnd(-0.02, 0.02), gz + sd * (d + 0.02)], [1.31, 0.6, 0.95], E(0, 0, 0), { rough: 0.055, bevel: 0.08, chip: 0.35, skew: 0.012, tint: 1.04 });
        s.sunwheel(new THREE.Matrix4().compose(V(gx, y + 9.35, gz + sd * (d + 0.0)), new THREE.Quaternion().setFromEuler(E((sd * Math.PI) / 2, 0, 0)), V(1, 1, 1)), 1.42, 0.2, { tint: 1.1, field: true });
      }
      // The passage: dark jambs and ceiling beams.
      for (const k of [-1, 1]) s.courses({ F: (u, v) => V(gx + k * dw, y - 0.5 + v, gz + (u * 2 - 1) * (d - 0.5)), inward: () => V(k, 0, 0), width: 3, height: dh + 0.5, depth: 0.8, course: 0.7, len: 1.4, look: { tint: 0.8 } });
      s.tide = y + 40;
      for (let i = 0; i < 4; i++) s.stone([gx, y + dh + 0.4, gz - 1.5 + i], [dw * 2 + 1.6, 0.8, 0.97], E(0, 0, 0), { rough: 0.05, bevel: 0.06, tint: 1 });
      for (const k of [-1, 1]) { const c: P3[] = []; for (let i = 0; i < 8; i++) c.push([gx + k * (i & 1 ? half : dw + 0.5), y + (i & 2 ? H - 0.8 : -0.5), gz + (i & 4 ? 1 : -1) * (d - 0.6)]); s.hexa(c, { tint: 0.5 }); s.solid([gx + k * (dw + 1.8), y + 5.2, gz], [1.75, 5.7, d]); }
      s.solid([gx, y + dh + 2.3, gz], [dw + 0.2, 2.3, d]);
      { const c: P3[] = []; for (let i = 0; i < 8; i++) c.push([gx + (i & 1 ? 1 : -1) * dw * 1.2, y + (i & 2 ? H - 0.8 : dh + 0.8), gz + (i & 4 ? 1 : -1) * (d - 0.6)]); s.hexa(c, { tint: 0.5 }); }
      // The shoulder it lost.
      rubble(s, gx + 15, gz - 4, 6, 90, 1.7, 2.4, { stretch: 1.1 });
      rubble(s, gx + 12, gz + 5, 3.4, 40, 1.2, 0.8);
      rubble(s, gx - 13, gz - 5, 4, 34, 1.1, 0.4);
      rubble(s, gx, gz - 6, 7, 40, 0.45, 0, { solid: false });
      drift(ash, [gx - 12, gz - 3.5], [gx - 4.8, gz - 3.5], -1, 2.6, 0.9, -0.2);
      drift(ash, [gx + 4.8, gz - 3.5], [gx + 12, gz - 3.5], -1, 3, 1.1, -0.2);
      drift(ash, [gx - 12, gz + 3.5], [gx - 4.8, gz + 3.5], 1, 2.2, 0.7, -0.2);
      drift(ash, [gx + 4.8, gz + 3.5], [gx + 12, gz + 3.5], 1, 2.4, 0.8, -0.2);
    },
  },
  // ---- The west colonnade, and the low footprints of rooms ----
  {
    name: 'colonnade',
    lay(s, ash, bronze) {
      const y = FLOOR(), tide = y + 2.7, px = -20.2, rows: { z: number; h: number }[] = [];
      for (let i = 0; i < 9; i++) rows.push({ z: -17.5 + i * 4.35, h: [6.1, 6.1, 6.1, 3.1, 6.1, 6.1, 1.7, 6.1, 6.1][i]! });
      const full = (i: number) => rows[i]?.h === 6.1;
      rows.forEach((p, i) => {
        s.tide = tide;
        pillar(s, X(px), Z(p.z), y, 1.45, p.h, full(i));
        if (!full(i)) return;
        s.stone([X(px), y + 6.38, Z(p.z)], [1.5, 0.55, 2.5], E(0, 0, 0), { rough: 0.05, bevel: 0.1, chip: 0.35, skew: 0.03 });
        if (i % 2 === 0) s.sunwheel(new THREE.Matrix4().compose(V(X(px) + 0.765, y + 4.2, Z(p.z)), new THREE.Quaternion().setFromEuler(E(0, 0, -Math.PI / 2)), V(1, 1, 1)), 0.48, 0.07, { tint: 1.12, field: true });
        // The beams along the front, and those that ran back to the wall.
        if (full(i + 1)) s.stone([X(px), y + 7.08, Z(p.z + 2.17)], [1.15, 0.85, 4.32], E(0, 0, s.rnd(-0.01, 0.01)), { rough: 0.06, bevel: 0.09, chip: 0.35, skew: 0.01 });
        else if (i < 8) s.stone([X(px), y + 7.08, Z(p.z + 0.5)], [1.15, 0.85, 2.4], E(-0.02, 0, 0), { rough: 0.1, bevel: 0.1, chip: 0.7, skew: 0.05 });
        if (i !== 4 && i !== 7) s.stone([X(-23.4), y + 7.2, Z(p.z)], [6.6, 0.75, 0.9], E(0, 0, s.rnd(-0.015, 0.015)), { rough: 0.06, bevel: 0.08, chip: 0.4, skew: 0.015, tint: 0.95 });
      });
      // Two beams that came down one end first.
      s.tide = y - 5;
      s.stone([X(px + 0.6), y + 1.55, Z(-3.2)], [1.05, 0.85, 4.4], E(0.62, 0.25, 0.05), { rough: 0.07, bevel: 0.09, chip: 0.6, skew: 0.03 });
      s.solid([X(px + 0.6), y + 1.2, Z(-3.2)], [0.5, 1.1, 1.6]);
      s.stone([X(-23.2), y + 1.1, Z(13)], [6.2, 0.75, 0.95], E(0.05, 0.4, -0.3), { rough: 0.07, bevel: 0.09, chip: 0.6, skew: 0.03 });
      rubble(s, X(-21), Z(-2), 3.6, 54, 1.0, 0.7);
      rubble(s, X(-21), Z(8.8), 3.4, 46, 0.95, 0.8);
      rubble(s, X(-23), Z(-14), 3, 26, 0.6, 0.1, { solid: false });
      // A plinth course the pillars stand on.
      for (let z = -20; z < 20; ) { const l = s.rnd(1.4, 2.3); s.tide = -10; if (s.r() < 0.88) s.stone([X(px + 1.05), y + 0.06, Z(z + l / 2)], [0.75, 0.36, l - 0.02], E(0, 0, 0), { rough: 0.035, bevel: 0.05, chip: 0.3, skew: 0.015, tint: 0.85 }); z += l; }
      // Rooms: a course or three left of them.
      const low = (a: [number, number], b: [number, number], seed: number, h = 1.7) => wall(s, { a: [X(a[0]), Z(a[1])], b: [X(b[0]), Z(b[1])], h, foot: 0.95, head: 0.85, course: 0.42, len: 0.9, tide: y + 0.7, ruin: (t) => 0.15 + 0.85 * noise3(t * 4 + seed, seed, 3) });
      low([13, -20], [13, -9], 2);
      low([13, -9], [18, -9], 5);
      low([21, -9], [25, -9], 8);
      low([19, -20], [19, -13], 11);
      low([12, 11], [19, 11], 14);
      low([12, 11], [12, 19], 17);
      low([22, 11], [22, 19], 20, 2.3);
      s.tide = tide - 0.8;
      pillar(s, X(15.5), Z(-14.5), y, 0.95, 2.6, false);
      pillar(s, X(22.5), Z(-14.5), y, 0.95, 1.2, false);
      pillar(s, X(17), Z(15), y, 0.95, 3.0, false);
      rubble(s, X(16), Z(-15), 3.4, 36, 0.7, 0.2, { solid: false });
      rubble(s, X(17), Z(15), 3.6, 36, 0.7, 0.2, { solid: false });
      drift(ash, [X(-25.4), Z(-20)], [X(-25.4), Z(20)], -1, 2.6, 0.9, -0.1);
      // Pots and spears left where they were leant.
      const pot = (x: number, z: number, k: number, lie = 0) => bronze.lathe([[0.0, 0], [0.2, 0], [0.34, 0.16], [0.4, 0.36], [0.34, 0.56], [0.2, 0.68], [0.19, 0.76], [0.26, 0.82], [0.23, 0.82], [0.16, 0.74], [0.16, 0.6]], 18, new THREE.Matrix4().compose(V(X(x), y + (lie ? 0.32 * k : 0), Z(z)), new THREE.Quaternion().setFromEuler(E(lie, x * 3, 0)), V(k, k, k)), { tint: 0.9, wobble: 0.04 });
      pot(-24.7, -11.8, 1.05); pot(-24.3, -10.7, 0.8); pot(-24.9, 4.2, 1.1); pot(-23.9, 5.0, 0.75, 1.45); pot(-24.8, 16, 0.95);
      for (let i = 0; i < 6; i++) spear(bronze, V(X(-24.35), y + 0.05, Z(-8.4 + i * 0.36 + (i > 3 ? 8 : 0))), E(0, 0, 0.2 + bronze.rnd(-0.03, 0.05)), 2.6);
    },
  },
  // ---- The round shaft ----
  {
    name: 'shaft',
    lay(s, ash, bronze) {
      const [x, z] = SHAFT_AT, R = SHAFT_R, y = shaftBrink();
      s.tide = y - 2.4;
      const at = (a: number, r: number, h: number) => V(x + Math.cos(a) * r, h, z + Math.sin(a) * r), H = SHAFT_DEEP - 0.35;
      const foot = y - SHAFT_DEEP;
      const hole = (at: number, v: number, w = 1.5, h = 2.2, deg = (at + 89) % 360) => ({ u0: deg / 360 - w / (2 * Math.PI * R) / 2, u1: deg / 360 + w / (2 * Math.PI * R) / 2, v0: v, v1: v + h });
      s.courses({ F: (u, v) => at(u * Math.PI * 2, R, foot + v), inward: (u) => at(u * Math.PI * 2, 1, 0).sub(V(x, 0, z)), width: Math.PI * 2 * R, height: H, depth: 0.7, course: 0.78, len: 1.45, loose: 0.03, look: { tint: 1.05 }, cuts: [hole(35, 14), hole(128, 18.5), hole(215, 9), hole(285, 20), hole(330, 15.5), hole(80, 21)] });
      // Black behind the openings.
      for (let i = 0; i < 24; i++) { const c: P3[] = [], a0 = (i / 24) * Math.PI * 2, a1 = ((i + 1) / 24) * Math.PI * 2; for (let k = 0; k < 8; k++) { const p = at(k & 1 ? a1 : a0, k & 4 ? R + 2.4 : R + 1.5, k & 2 ? y - 0.8 : foot); c.push([p.x, p.y, p.z]); } s.hexa(c, { tint: 0.12 }); }
      // The stair winds down the wall, some treads gone.
      for (let i = 0; i < STEPS; i++) {
        if (stepGone(i)) continue;
        const a0 = STAIR_A - i * STAIR_TURN, a1 = a0 - STAIR_TURN - 0.005, h = stepTop(i), c: P3[] = [], r0 = R - TREAD + s.rnd(-0.12, 0.08);
        for (let k = 0; k < 8; k++) { const p = at(k & 1 ? a1 : a0, k & 4 ? R + 0.2 : r0, h - (k & 2 ? 0 : 0.42)); c.push([p.x, p.y, p.z]); }
        s.tide = y - 60;
        s.hexa(c, i < 60 ? { rough: 0.025, bevel: 0.04, chip: 0.25, tint: 0.62 } : { bevel: 0.04, chip: 0.25, tint: 0.62 });
        // (stubs in the wall where the lost ones were)
      }
      for (let i = 0; i < STEPS; i++) if (stepGone(i)) { const a0 = STAIR_A - i * STAIR_TURN, a1 = a0 - STAIR_TURN, c: P3[] = []; for (let k = 0; k < 8; k++) { const p = at(k & 1 ? a1 : a0, k & 4 ? R + 0.2 : R - s.rnd(0.2, 0.4), stepTop(i) - (k & 2 ? s.rnd(0, 0.1) : 0.42)); c.push([p.x, p.y, p.z]); } s.hexa(c, { rough: 0.05, bevel: 0.05, chip: 0.5, tint: 0.62 }); }
      // The bottom: black flags set in rings round the fire, cracked where it comes up between them.
      s.tide = y + 40;
      for (const [r0, r1, n, drop] of [[2.3, 4.3, 11, 0.16], [4.33, 6.5, 17, 0.05], [6.53, 9.1, 23, 0]] as const) for (let i = 0; i < n; i++) {
        const a0 = ((i + r0) / n) * Math.PI * 2 + 0.05 / r1, a1 = ((i + 1 + r0) / n) * Math.PI * 2 - 0.05 / r1, c: P3[] = [], h = foot + 0.12 - drop + s.rnd(-0.04, 0.03);
        for (let k = 0; k < 8; k++) { const p = at(k & 1 ? a1 : a0, k & 4 ? r1 : r0 + 0.04, h - (k & 2 ? 0 : 0.5)); c.push([p.x, p.y, p.z]); }
        s.hexa(c, { rough: 0.04, bevel: 0.07, chip: 0.4, tint: 1.5 });
      }
      s.lathe([[R + 0.3, foot - 0.5], [R + 0.3, foot - 0.22], [0, foot - 0.22]], 32, new THREE.Matrix4().makeTranslation(x, 0, z), { tint: 0.5, wobble: 0.02 });
      // A low broken kerb round the fire itself, and the wheel cut in the wall across from where the stair comes down.
      for (let i = 0; i < 12; i++) { if (i === 4 || i === 5 || i === 9) continue; const a = (i / 12) * Math.PI * 2, p = at(a, 2.15, foot + 0.2); s.stone([p.x, p.y, p.z], [0.62, 0.62 + s.rnd(-0.1, 0.12), 1.05], E(0, -a, s.rnd(-0.08, 0.08)), { rough: 0.07, bevel: 0.09, chip: 0.5, skew: 0.05, tint: 1.3 }); }
      { const a = STAIR_A - STEPS * STAIR_TURN + Math.PI, p = at(a, R - 0.06, foot + 4.1); s.sunwheel(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(-Math.cos(a), 0, -Math.sin(a))), V(1, 1, 1)), 2.1, 0.34, { tint: 1.1, field: true }); }
      for (const [a, d] of [[1.2, 6.4], [2.9, 7], [4.4, 6.2], [5.5, 7.2]] as const) for (let i = 0; i < 9; i++) { const p = at(a + s.rnd(-0.22, 0.22), d + s.rnd(-1, 1), foot + 0.2), k = s.rnd(0.2, 0.8); s.stone([p.x, p.y + k * 0.1, p.z], [k * 1.2, k * 0.7, k], E(s.rnd(-0.4, 0.4), s.r() * 6, s.rnd(-0.4, 0.4)), { rough: k * 0.09, bevel: k * 0.09, chip: 0.4, skew: 0.16, tint: 0.9 }); }
      // Kerb and parapet, big worn stones, three of them gone over the edge.
      s.tide = y - 4;
      const n = KERB;
      for (let l = 0; l < 2; l++) for (let i = 0; i < n; i++) {
        if (kerbGone(i, l)) continue;
        const a0 = ((i + l * 0.5) / n) * Math.PI * 2 + 0.0015, a1 = ((i + 1 + l * 0.5) / n) * Math.PI * 2 - 0.0015, c: P3[] = [], v = l ? y + 0.36 : y - 0.45, h = l ? 0.68 + s.rnd(-0.05, 0.05) : 0.79, out = R + 1.42 + s.rnd(-0.05, 0.07), inn = R - 0.06 + s.rnd(-0.05, 0.05);
        for (let k = 0; k < 8; k++) { const p = at(k & 1 ? a1 : a0, k & 4 ? out : inn, k & 2 ? v + h : v); c.push([p.x, p.y, p.z]); }
        s.hexa(c, { rough: 0.085, bevel: 0.1, chip: 0.45, tint: 1.02 });
      }
      for (let i = 0; i < 6; i++) { const a = [0.35, 1.5, 2.5, 3.4, 4.35, 5.6][i]!, p = at(a, R - 0.14, y + 0.1); ironRing(bronze, p, a); const o = at(a + 0.55, R + 1.5, y + 0.55); ironRing(bronze, o, a + 0.55); }
      // Packed earth and stone under the kerb, so that a lost stone shows more stone.
      s.tide = y + 40;
      for (let i = 0; i < 30; i++) { const c: P3[] = [], a0 = (i / 30) * Math.PI * 2, a1 = ((i + 1) / 30) * Math.PI * 2, p0 = V(0, 0, 0); for (let k = 0; k < 8; k++) { p0.copy(at(k & 1 ? a1 : a0, k & 4 ? R + 1.7 : R + 0.12, 0)); c.push([p0.x, k & 2 ? Math.max(y, G(p0.x, p0.z)) + 0.06 : y - 1.4, p0.z]); } s.hexa(c, { rough: 0.05, bevel: 0.05, tint: 1.3 }); }
      // Outside: a ring of paving, a gutter, the winch.
      for (let i = 0; i < 40; i++) { if (noise3(i * 0.5, 3, 3) > 0.66) continue; const a = (i / 40) * Math.PI * 2, p = at(a, R + 2.45 + s.rnd(-0.05, 0.1), 0); s.slab([p.x, G(p.x, p.z) + 0.05, p.z], 0.88, 0.82, -a, 0.25, { tint: 0.72, round: 6 }); }
      rubble(s, x + 8.5, z - 8, 4, 50, 0.9, 0.4);
      rubble(s, x - 9, z + 8.6, 4, 44, 0.8, 0.2);
      rubble(s, x + 2, z + 12.5, 3.4, 36, 0.8, 0.2);
      winch(s, bronze, x - 11.6, z - 7.4, 0.75);
      for (let i = 0; i < 5; i++) { const a = 0.4 + i * 1.3; mound(ash, x + Math.cos(a) * (R + 2.6), z + Math.sin(a) * (R + 2.6), 2.6, 1.3, 0.4, a + Math.PI / 2); }
      // The parapet is solid; the gap in it is the way in. (Stair, wall and floor: shaftSolid.)
      for (let l = 0; l < 2; l++) for (let i = 0; i < n; i++) if (!kerbGone(i, l)) { const a = ((i + 0.5 + l * 0.5) / n) * Math.PI * 2, p = at(a, R + 0.68, l ? y + 0.7 : y - 0.05); s.solid([p.x, p.y, p.z], [0.7, l ? 0.34 : 0.39, 0.93], new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -a)); }
      SHAFT.value.set(x, z, R + 3, foot);
    },
  },
  // ---- The pilgrims' road ----
  {
    name: 'road',
    lay(s, ash) {
      const curve = new THREE.CatmullRomCurve3(ROAD.map(([x, z]) => V(x, 0, z))), L = curve.getLength(), t = V(0, 0, 0), p = V(0, 0, 0);
      for (let d = 0; d < L; d += s.rnd(1.35, 1.75)) {
        const u = d / L;
        curve.getPointAt(u, p);
        curve.getTangentAt(u, t);
        const wide = 1.9 * (1 - u * 0.35), n = s.r() < 0.55 ? 2 : 1;
        for (let k = 0; k < n; k++) {
          if (s.r() < 0.08 + u * 0.2) continue;
          const o = (n === 2 ? (k ? 0.5 : -0.5) * wide * 1.02 : 0) + s.rnd(-0.22, 0.22), x = p.x - t.z * o, z = p.z + t.x * o;
          s.tide = s.r() < 0.12 ? 60 : -10;
          s.slab([x, G(x, z) + s.rnd(0.07, 0.13), z], (n === 2 ? 0.58 : 1.02) * wide * s.rnd(0.85, 1.05), s.rnd(0.66, 0.9), Math.atan2(t.x, t.z) + s.rnd(-0.18, 0.18) , 0.42, { tint: s.tide > 0 ? 1.7 : s.rnd(0.7, 0.92), tilt: 0.03, lie: [(G(x + 0.8, z) - G(x - 0.8, z)) / 1.6, (G(x, z + 0.8) - G(x, z - 0.8)) / 1.6] });
        }
        if (s.r() < 0.75) { const side = s.r() < 0.5 ? -1 : 1, o = side * s.rnd(1.9, 3.1), x = p.x - t.z * o, z = p.z + t.x * o; rubble(s, x, z, 0.9, 5, 0.42, 0, { solid: false }); }
      }
      // Marker stones, first on one hand, then on the other, all turned to the path and the sun behind you.
      let i = 0;
      for (let d = 7; d < L; d += 15.5, i++) {
        curve.getPointAt(d / L, p);
        curve.getTangentAt(d / L, t);
        const side = i % 2 ? -1 : 1, x = p.x - t.z * side * 3.5, z = p.z + t.x * side * 3.5;
        // (its face looks back down the road at whoever is walking it)
        marker(s, x, z, Math.atan2(-t.x, -t.z) + side * -0.45 + Math.PI * (i % 3 === 2 ? 1 : 0), s.rnd(2.1, 2.7), s.rnd(1.35, 1.6), { lean: i === 3 ? 0.22 : undefined });
        rubble(s, x + 0.8, z + 0.5, 1.6, 12, 0.55, 0.1, { solid: false });
        mound(ash, x, z, 1.9, 1.3, 0.3, s.r() * 3);
      }
    },
  },
  // ---- The great wheel, toppled, and the row that led to it ----
  {
    name: 'wheel',
    lay(s, ash, bronze) {
      const [x, z] = FALLEN, R = 11, y = G(x, z), turn = 0.55;
      // Its axle lies back 24 degrees and it stands a third sunk in the slope.
      const f = new THREE.Matrix4().compose(V(x, y + 6.1, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.42, turn, 0.18, 'YXZ')), V(1, 1, 1));
      s.frame = f;
      s.tide = y + 2.3;
      const n = 30;
      for (const [r0, r1, h, off] of [[R - 2.3, R - 1.05, 1.25, 0], [R - 1.03, R, 1.12, 0.5]] as const) for (let i = 0; i < n; i++) for (const half of [0, 1]) {
        if ((r1 === R && (i === 7 || i === 8 || (i === 21 && half))) || (r1 !== R && i === 8 && half)) continue;
        const a0 = ((i + off) / n) * Math.PI * 2 + 0.002, a1 = ((i + 1 + off) / n) * Math.PI * 2 - 0.002, c: P3[] = [], rr = r1 + s.rnd(-0.08, 0.08);
        for (let k = 0; k < 8; k++) { const a = k & 1 ? a1 : a0, r = k & 4 ? rr : r0; c.push([Math.cos(a) * r, (half ? 0.01 : -h) + (k & 2 ? h - 0.01 : 0), Math.sin(a) * r]); }
        s.hexa(c, { rough: 0.07, bevel: 0.07, chip: 0.28 });
      }
      for (let i = 0; i < 8; i++) {
        s.frame = f.clone().multiply(new THREE.Matrix4().makeRotationY((i * Math.PI) / 4 + 0.12));
        const cuts = i === 2 ? [2.6, 4.7] : [2.6, 4.4, 6.5, R - 2.2];
        for (let k = 0; k + 1 < cuts.length; k++) s.stone([(cuts[k]! + cuts[k + 1]!) / 2, 0, 0], [cuts[k + 1]! - cuts[k]! - 0.015, 1.3, 1.35], E(0, 0, 0), { rough: 0.05, bevel: 0.07, chip: 0.25, skew: 0.012 });
      }
      s.frame = f;
      s.lathe([[2.75, -0.95], [2.75, 0.85], [2.62, 0.98], [0, 0.98]], 40, new THREE.Matrix4(), { wobble: 0.03 });
      s.lathe([[2.75, 0.95], [2.75, -0.85], [2.62, -0.98], [0, -0.98]].map(([r, h]) => [r!, -h!] as [number, number]), 40, new THREE.Matrix4().makeRotationX(Math.PI), { wobble: 0.03 });
      s.sunwheel(new THREE.Matrix4().makeTranslation(0, 0.98, 0), 2.25, 0.2);
      s.sunwheel(new THREE.Matrix4().compose(V(0, -0.98, 0), new THREE.Quaternion().setFromEuler(E(Math.PI, 0, 0)), V(1, 1, 1)), 2.25, 0.2);
      s.frame = null;
      const q = new THREE.Quaternion().setFromRotationMatrix(f);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, p = V(Math.cos(a) * (R - 1.1), 0, Math.sin(a) * (R - 1.1)).applyMatrix4(f); if (p.y > y - 2) s.solid([p.x, p.y, p.z], [1.15, 1.2, 2.15], q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -a))); }
      { const p = V(0, 0, 0).applyMatrix4(f); s.solid([p.x, p.y, p.z], [2.4, 1, 2.4], q); }
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.12, p = V(Math.cos(a) * 5.6, 0, -Math.sin(a) * 5.6).applyMatrix4(f); s.solid([p.x, p.y, p.z], [3, 0.65, 0.66], q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a))); }
      const ax = V(1, 0, 0).applyQuaternion(q);
      for (const [k, r, m, b, h] of [[-9.5, 4, 60, 1.6, 1.3], [9, 4, 56, 1.5, 1.2], [0, 5, 60, 1.2, 0.7]] as const) rubble(s, x + ax.x * k, z + ax.z * k, r, m, b, h, { stretch: 1.2, dir: turn });
      mound(ash, x + ax.x * -7, z + ax.z * -7, 8, 5, 1.7, -turn);
      mound(ash, x + ax.x * 7, z + ax.z * 7, 8, 5, 1.5, -turn);
      mound(ash, x + 6, z + 11, 9, 4, 0.8, 0.3);
      // The row that walks away from it toward the court.
      for (let i = 0; i < 9; i++) { const t = i / 8, mx = x + 14 + t * 34, mz = z + 6 + t * 46 + Math.sin(t * 3) * 3; if (G(mx, mz) > 2.6) marker(s, mx, mz, 0.9 + s.rnd(-0.1, 0.1), 3.4 - t * 1.5, 1.7 - t * 0.5, { lean: s.rnd(-0.14, 0.06), sink: 0.5 }); }
      // Bronze in the ash: shields and a spear longer than anyone could carry.
      const shield = (dx: number, dz: number, r: number, tilt: number, dir: number, sink: number) => {
        const px = x + dx, pz = z + dz, m = new THREE.Matrix4().compose(V(px, G(px, pz) - sink, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, dir, 0, 'YXZ')), V(1, 1, 1)), prof: [number, number][] = [];
        for (let i = 0; i <= 8; i++) { const u = 1 - i / 8; prof.push([r * u, r * 0.27 * (1 - u ** 3.2)]); }
        bronze.lathe(prof, 48, m, { wobble: 0.015 });
        bronze.lathe([[r * 1.05, -0.03], [r * 1.06, 0.05], [r * 0.99, 0.09], [r * 0.93, 0.06], [r * 0.93, 0.0]], 48, m);
        const old = bronze.frame;
        bronze.sunwheel(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, r * 0.262, 0)), r * 0.46, 0.05, { tint: 1.1 });
        bronze.frame = old;
        mound(ash, px + Math.cos(dir) * r * 0.4, pz + r * 0.7, r * 1.2, r * 0.6, 0.35, dir);
        s.solid([px, G(px, pz) + 0.1, pz], [r * 0.6, r * 0.24, r * 0.6]);
      };
      shield(-3, 17, 2.3, 0.42, 0.5, 0.15);
      shield(-9.5, 20, 1.3, -0.3, 1.4, 0.1);
      shield(3, 22, 1.5, 0.5, 2.6, 0.25);
      { const px = x - 8.5, pz = z + 14; spear(bronze, V(px, G(px, pz) + 0.12, pz), E(0.1, 0.5, Math.PI / 2 - 0.07), 7.5, 2.6); }
    },
  },
  // ---- The broken causeway toward the western water ----
  {
    name: 'causeway',
    lay(s, ash) {
      const [a, b] = BRIDGE as [[number, number], [number, number]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, turn = Math.atan2(-dz, dx), deck = FLOOR() + 0.55, q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn);
      const at = (d: number, o: number): [number, number] => [a[0] + dx * d - dz * o, a[1] + dz * d + dx * o];
      const base = s.frame;
      const stands = [1, 1, 1, 1, 0, 0.55, 1, 0.35];
      for (let i = 0; i < 8; i++) {
        const d = 3 + i * 7.2;
        if (d > L) break;
        const [px, pz] = at(d, 0), g = G(px, pz), h = deck - 0.6 - g;
        if (h > 0.4 && stands[i]) {
          s.frame = new THREE.Matrix4().compose(V(px, 0, pz), q, V(1, 1, 1));
          const hh = h * stands[i]!;
          tower(s, { x: 0, z: 0, y: g - 0.3, foot: [1.75, 3.1], head: [1.3, 2.5], h: hh, tide: 4.3, course: 0.55, len: 1.1, top: stands[i]! < 1 ? (sd, u) => hh * (0.6 + 0.8 * noise3(u * 3 + sd * 2, i, 3)) : undefined });
          s.solids.splice(-3); // (its solids were laid in the frame: give it one of its own)
          s.frame = base;
          s.solid([px, g + hh / 2, pz], [1.5, hh / 2 + 0.2, 2.75], q);
        }
        // Deck to the next pier, where both ends still hold.
        if (i < 7 && (i === 0 || i === 1 || i === 2)) {
          const [mx, mz] = at(d + 3.6, 0);
          for (let k = 0; k < 4; k++) { const [sx, sz] = at(d + 3.6, -2.1 + k * 1.4); s.tide = -10; s.stone([sx, deck - 0.28 + s.rnd(-0.02, 0.02), sz], [7.15, 0.6, 1.37], q, { rough: 0.06, bevel: 0.07, chip: 0.3, skew: 0.006 }); }
          for (const o of [-2.75, 2.75]) for (let k = 0; k < 5; k++) { if (s.r() < 0.35) continue; const [sx, sz] = at(d + 0.8 + k * 1.42, o); s.stone([sx, deck + 0.3, sz], [1.38, 0.62, 0.55], q, { rough: 0.06, bevel: 0.07, chip: 0.4, skew: 0.02 }); }
          s.solid([mx, deck - 0.29, mz], [3.6, 0.3, 2.9], q);
        }
      }
      // Half a span hangs; the rest lies in the shallows.
      const lean = (d: number, o: number, tip: number, len: number) => { const [sx, sz] = at(d, o); s.tide = -10; s.stone([sx, G(sx, sz) + 0.9, sz], [len, 0.6, 1.35], new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, tip, 'YXZ')), { rough: 0.08, bevel: 0.08, chip: 0.6, skew: 0.03 }); };
      lean(28.5, -1.3, -0.5, 5.4); lean(29.5, 0.4, -0.34, 4.6); lean(34, 1.6, 0.2, 4); lean(44, -0.6, 0.42, 4.4);
      for (const [d, r, n] of [[29, 4.4, 60], [38, 4.6, 60], [47, 4, 40]] as const) { const [px, pz] = at(d, 0); rubble(s, px, pz, r, n, 1.3, 0.7); }
      // An easy ramp of fallen stone up onto the near end.
      for (let k = 0; k < 4; k++) { const [px, pz] = at(2.45 - k * 0.9, 0); s.tide = -10; for (let j = 0; j < 3; j++) { const [sx, sz] = at(2.45 - k * 0.9, -1.7 + j * 1.7); s.stone([sx, G(px, pz) + 0.02 + (deck - G(px, pz)) * (0.8 - k * 0.22) - 0.25, sz], [1.0, 0.5, 1.66], q, { rough: 0.05, bevel: 0.07, chip: 0.4, skew: 0.02, tint: 0.85 }); } s.solid([px, G(px, pz) + 0.02 + (deck - G(px, pz)) * (0.8 - k * 0.22) - 0.25, pz], [0.5, 0.25, 2.5], q); }
      mound(ash, a[0] + 3, a[1] - 3, 4, 2, 0.4, 1);
    },
  },
  // ---- A hand of the Kindled, fallen from something that is not here ----
  {
    name: 'hand',
    lay(s, ash) {
      const [x, z] = HAND, y = G(x, z), f = new THREE.Matrix4().compose(V(x, y + 0.3, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.04, 2.5, 0.05, 'YXZ')), V(1.25, 1.25, 1.25));
      s.frame = f;
      s.tide = -10;
      s.vary = 0.05;
      const side = V(0, 0, 1);
      // Forearm, banded wrist, back of the hand; the fingers curl into the ash.
      s.limb([[-6.4, 0.2, 0, 1.05, 0.95], [-5, 0.35, 0, 1.12, 1.0], [-3.4, 0.45, 0, 1.0, 0.86], [-2.3, 0.5, 0, 0.92, 0.72]], side, { tint: 0.95 });
      s.limb([[-3.5, 0.45, 0, 1.2, 1.06], [-3.38, 0.45, 0, 1.28, 1.13], [-2.75, 0.5, 0, 1.22, 1.03], [-2.62, 0.5, 0, 1.13, 0.94]], side, { tint: 1.08 });
      s.limb([[-2.6, 0.5, 0, 0.9, 0.7], [-1.9, 0.62, 0, 1.12, 0.72], [-0.8, 0.78, 0.02, 1.36, 0.68], [0.2, 0.72, 0.03, 1.42, 0.6], [0.7, 0.6, 0.03, 1.34, 0.5]], side, { tint: 1 });
      for (let i = 0; i < 4; i++) {
        const w = -1.05 + i * 0.71, l = [0.86, 1.02, 1, 0.8][i]!, out = (i - 1.5) * 0.09;
        const j: [number, number][] = [[0.45, 0.62], [1.45 * l + 0.1, 0.86], [2.25 * l + 0.1, 0.42], [2.62 * l + 0.05, -0.35]], half = 0.33;
        for (let k = 0; k < 3; k++) {
          const [x0, y0] = j[k]!, [x1, y1] = j[k + 1]!, g = 0.04, r0 = half - k * 0.03, r1 = half - 0.02 - k * 0.035, P = (t: number, r: number): [number, number, number, number, number] => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, w + out * (x0 + (x1 - x0) * t), r, r * 1.02];
          s.limb([P(g - 0.06, r0 * 0.86), P(g + 0.06, r0), P(0.5, (r0 + r1) / 2 - 0.012), P(0.92, r1), P(1.03, r1 * 0.86)], side, { tint: 0.98 + k * 0.03 });
        }
      }
      const th = V(0.55, 0, 0.83).normalize();
      s.limb([[-1.5, 0.42, 1.0, 0.4, 0.42], [-0.7, 0.4, 1.65, 0.42, 0.42], [0.1, 0.25, 2.0, 0.37, 0.37]], th, { tint: 0.97 });
      s.limb([[0.12, 0.25, 2.02, 0.34, 0.35], [0.7, 0.05, 2.14, 0.34, 0.33], [1.25, -0.25, 2.1, 0.25, 0.24]], th, { tint: 1 });
      s.frame = null;
      s.vary = 0.16;
      const p = (lx: number, lz: number) => V(lx, 0, lz).applyMatrix4(f), q = new THREE.Quaternion().setFromRotationMatrix(f), palm = p(-0.6, 0), arm = p(-4.6, 0), tips = p(1.7, 0);
      s.solid([palm.x, y + 0.9, palm.z], [1.8, 1.2, 1.7], q); s.solid([arm.x, y + 0.8, arm.z], [3, 1.2, 1.3], q); s.solid([tips.x, y + 0.7, tips.z], [1.6, 0.9, 1.6], q);
      mound(ash, arm.x, arm.z, 4.6, 2.8, 1.25, -2.5); mound(ash, palm.x + 1, palm.z + 1, 3.4, 2.2, 0.45, 1);
      rubble(s, x, z, 5.5, 60, 0.8, 0);
      rubble(s, arm.x, arm.z, 2.8, 24, 1.1, 0.6);
    },
  },
  // ---- Litter over the whole court ----
  {
    name: 'litter', far: 90, shadow: false,
    lay(s) {
      for (const [x, z, r, n] of [[0, 2, 25, 420], [41, 13, 15, 150], [1, -30, 12, 160], [-27, 0, 12, 120]] as const) rubble(s, X(x), Z(z), r, n, 0.24, 0, { solid: false });
    },
  },
];

function spear(m: Mason, at: THREE.Vector3, rot: THREE.Euler, len: number, k = 1) {
  const f = new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(rot), V(1, 1, 1));
  m.lathe([[0.022 * k, 0], [0.028 * k, len * 0.2], [0.046 * k, len * 0.205], [0.046 * k, len * 0.225], [0.026 * k, len * 0.23], [0.024 * k, len * 0.8], [0.045 * k, len * 0.81], [0.05 * k, len * 0.83], [0.02 * k, len * 0.85]], 10, f);
  m.lathe([[0.02 * k, len * 0.84], [0.075 * k, len * 0.885], [0.0, len]], 6, f.clone().multiply(new THREE.Matrix4().makeScale(1, 1, 0.35)));
}
function ironRing(m: Mason, p: THREE.Vector3, a: number) {
  const f = new THREE.Matrix4().compose(V(p.x, p.y - 0.18, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), V(1, 1, 1)).premultiply(new THREE.Matrix4().identity());
  const turn = new THREE.Matrix4().makeRotationY(-a + Math.PI / 2), t = new THREE.Matrix4().makeTranslation(p.x, p.y - 0.18, p.z);
  f.copy(t).multiply(turn).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
  const prof: [number, number][] = [];
  for (let i = 0; i <= 8; i++) { const u = (i / 8) * Math.PI * 2; prof.push([0.21 + Math.cos(u) * 0.034, Math.sin(u) * 0.034]); }
  m.rgb = [0.9, 0.55, 0.42];
  m.lathe(prof, 24, f);
  m.rgb = [1, 1, 1];
}
function winch(s: Mason, b: Mason, x: number, z: number, turn: number) {
  const y = G(x, z), f = new THREE.Matrix4().compose(V(x, y + 0.95, z), new THREE.Quaternion().setFromEuler(E(0, turn, 0)), V(1, 1, 1)), old = s.frame;
  s.frame = f;
  s.tide = -10;
  for (const k of [-1.35, 1.35]) { s.stone([0, -0.45, k], [1.1, 1.4, 0.55], E(0, 0, 0), { rough: 0.05, bevel: 0.07, chip: 0.4, skew: 0.05 }); }
  s.frame = old;
  for (const k of [-1, 1]) {
    const w = f.clone().multiply(new THREE.Matrix4().compose(V(0, 0.1, k * 0.86), new THREE.Quaternion().setFromEuler(E((k * Math.PI) / 2, 0, 0)), V(1, 1, 1)));
    b.sunwheel(w, 0.95, 0.09);
    b.sunwheel(w.clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI)), 0.95, 0.09);
  }
  const drum: [number, number][] = [];
  for (let i = 0; i <= 60; i++) drum.push([0.42 + (i % 2 ? 0.035 : 0), -0.78 + (i / 60) * 1.56]);
  b.rgb = [1.5, 1.05, 0.8];
  b.lathe(drum, 22, f.clone().multiply(new THREE.Matrix4().compose(V(0, 0.1, 0), new THREE.Quaternion().setFromEuler(E(Math.PI / 2, 0, 0)), V(1, 1, 1))));
  b.rgb = [1, 1, 1];
  s.solid([x, y + 0.8, z], [0.95, 0.9, 1.6], new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn));
}

let mats: Record<Mat, THREE.Material> | null = null;

/** What the Gravewood is in the Dark: the ruined court of the Sunwheel. */
export class GravewoodDark {
  readonly group = new THREE.Group();
  readonly ready: Promise<void>;
  private solids: ReturnType<typeof physics.addBox>[] = [];
  private parts: { mesh: THREE.Mesh; far: number }[] = [];
  private light: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  private fire: ReturnType<typeof shaftFire> | null = null;
  private built: Built | null = null;
  private here = false;
  constructor() {
    this.group.name = 'gravewood-dark';
    this.ready = buildGravewoodDark().then((b) => {
      this.built = b;
      this.raise(b);
      if (this.here) this.stand();
    });
  }
  /** You are in the Dark: its stones are solid, and the shaft is open. */
  warm() {
    this.here = true;
    // (the ground is open over the shaft: its walls, stair and floor can't be late)
    if (!this.solids.length) physics.dark(() => this.solids.push(physics.addTrimesh(...shaftSolid())));
    if (this.solids.length < 2) this.stand();
  }
  /** You have left it. The stones stay laid; nothing of them is solid. */
  leave() {
    this.here = false;
    for (const c of this.solids) physics.removeStatic(c);
    this.solids = [];
    DARK_HOLE.value.set(0, 0, 0);
    for (let i = 0; i < 4; i++) DARK_PLACES.value[i]!.set(0, 0, 0.001, 0);
  }
  private stand() {
    if (!this.built) return;
    const b = this.built;
    physics.dark(() => {
      for (const s of b.solids) this.solids.push(physics.addBox(s.c, s.h, s.q));
    });
    DARK_HOLE.value.set(SHAFT_AT[0], SHAFT_AT[1], SHAFT_R + 5.7);
    const P = DARK_PLACES.value;
    P[0]!.set(CX, CZ, 33, 0.95);
    P[1]!.set(SHAFT_AT[0], SHAFT_AT[1], 17, 0.9);
    P[2]!.set(FALLEN[0] + 6, FALLEN[1] + 8, 27, 0.8);
    P[3]!.set(GATE[0], GATE[1] - 9, 13, 0.7);
  }
  private raise(b: Built) {
    mats ??= { stone: courtStone(), ash: ashDrift(), bronze: oldBronze() };
    for (const c of b.chunks) {
      const mesh = new THREE.Mesh(c.geo, mats[c.mat]);
      mesh.name = c.name;
      mesh.castShadow = c.shadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      this.parts.push({ mesh, far: c.far });
    }
    // The light at the bottom: a boiling floor of it, and thinner sheets of its breath above.
    const g = new THREE.BufferGeometry(), pos: number[] = [], dim: number[] = [], idx: number[] = [], S = 40;
    for (const [h, a] of [[0.4, 1], [3, 0.42], [6.5, 0.2], [10.5, 0.09]] as const) { const o = pos.length / 3; pos.push(0, h, 0); dim.push(a); for (let i = 0; i < S; i++) { const t = (i / S) * Math.PI * 2; pos.push(Math.cos(t) * SHAFT_R, h, Math.sin(t) * SHAFT_R); dim.push(a); idx.push(o, o + 1 + ((i + 1) % S), o + 1 + i); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('dim', new THREE.Float32BufferAttribute(dim, 1));
    g.setIndex(idx);
    this.light = new THREE.Mesh(g, shaftLight());
    this.light.name = 'shaft-light';
    this.light.position.set(SHAFT_AT[0], SHAFT.value.w, SHAFT_AT[1]);
    this.light.renderOrder = 5;
    this.group.add(this.light);
    this.fire = shaftFire();
    this.fire.position.copy(this.light.position).y += 0.1;
    this.group.add(this.fire);
  }
  update(dt: number, eye: THREE.Vector3) {
    for (const p of this.parts) {
      const s = p.mesh.geometry.boundingSphere!;
      p.mesh.visible = s.center.distanceTo(eye) - s.radius < p.far;
    }
    if (this.light) {
      this.light.material.uniforms.t!.value += dt;
      this.fire!.material.uniforms.t!.value += dt;
      const inside = Math.hypot(eye.x - SHAFT_AT[0], eye.z - SHAFT_AT[1]) < SHAFT_R + 0.5, up = eye.y - this.light.position.y;
      SHAFT_DOWN.value = inside ? 1 - Math.max(0, Math.min(1, (up - 9) / 17)) : 0;
      this.fire!.visible = eye.distanceTo(this.light.position) < 70;
      this.light.visible = eye.distanceTo(this.light.position) < 120;
    }
  }
  dispose() {
    this.leave();
    this.light?.geometry.dispose();
    this.light?.material.dispose();
    this.fire?.geometry.dispose();
    this.fire?.material.dispose();
    this.group.removeFromParent();
  }
}

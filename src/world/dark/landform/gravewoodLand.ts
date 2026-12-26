import * as THREE from 'three';
import { mulberry32 } from '../../../core/math';
import { GRAVEWOOD, livingHeightAt } from '../../terrainHeight';
import { noise3 } from '../masonry/mason';
import { mix, smooth, Strip, wave, type Knot, type StripSpec } from './strip';

// The Gravewood's own land in the Dark, where it isn't the living land's:
// the weeping terraces south of the wood, where something violet has run down
// over the hill for so long that the hill has turned to flowstone; and the
// canyon under the western scarp, with the rift in its floor.

const L = livingHeightAt;
type Pt = [number, number];
/** A place given from the middle of the Gravewood, so that these go wherever the wood does. */
const from = (pts: Pt[]): Pt[] => pts.map(([x, z]) => [GRAVEWOOD.x + x, GRAVEWOOD.y + z]);
/** The heights below are written for a wood whose graves lie 6 m up; the wood's own lie this much higher. */
export const LIFT = 10;

// ---- The Weeping Terraces ----
/** Where along the terraces the violet comes down. */
export const TIERS = 7;
export let FALL_U = 0;
const TERRACE_LINE = from([[-74, 74], [-56, 82], [-39, 86], [-22, 87], [-5, 86.5], [12, 83.5], [30, 79]]);
/** how far from the fall, west negative */
const off = (u: number) => u - FALL_U;
/** 1 in the middle of the hill, falling away along the wings */
const stand = (u: number, len: number) => smooth(0, 0.34, u / len) * smooth(0, 0.34, 1 - u / len);
/** the cleft the violet has cut: narrow at the foot, wider the higher it goes */
const cleft = (u: number, i: number) => Math.exp(-((off(u) / (3 + i * 0.75)) ** 4));
// West of the fall low broad steps; east of it cliffs, with small steps between.
const FEET = [[1.6, 9, 17, 26, 35, 44, 53], [1.6, 10.5, 17.5, 26, 33, 42, 49]] as const;
const TOPS = [[1.5, 4.6, 8.4, 13.6, 17.4, 23, 27.5], [1.8, 9.2, 12.4, 21.6, 25, 34.4, 38.5]] as const;
const east = (u: number) => smooth(2.3, 4.8, off(u));
/** flowstone hangs in lobes, with a crease where two meet */
const lobe = (u: number, i: number) => { const w = 7.5 + (i * 3.7) % 5, t = u + wave(u / 19, i + 70) * 6 + i * 4.1; return Math.abs(Math.sin((t / w) * Math.PI)) ** 0.7 * (2.1 + wave(u / 17, i + 80) * 1.1); };
const footing = (u: number, i: number) => mix(FEET[0][i]!, FEET[1][i]!, east(u)) + (i ? wave(u / 15, i + 3) * 3.1 + 1.6 : 0.8 + wave(u / 9, 2) * 0.8) - lobe(u, i) * (i ? 1.25 : 0.5) + cleft(u, i) * (i ? 5.5 + i * 0.8 : 1);
export const tierTop = (u: number, i: number, len: number) => mix(0.3, 1, stand(u, len)) * (mix(TOPS[0][i]!, TOPS[1][i]!, east(u)) + (i > 1 ? wave(u / 21, i + 60) * 1.5 : 0)) + 1.6 + LIFT;
export const STAIR_W = 2.3;
/** The way up: a stair on every tier of the west side, left and right by turns; and one on the east, to a ledge beside the fall. [tier, from the fall] */
export const STAIRS: readonly [number, number][] = [[0, -14], [1, -25], [2, -13], [3, -24], [4, -12], [5, -23], [6, -12], [1, 24]];
/** A stair: it starts at `from`, out in front of its tier, and has climbed it by `to`. */
export interface Flight { tier: number; u: number; from: number; to: number }
const flights: Flight[] = [];
export function flight(n: number): Flight {
  if (!flights[n]) {
    const [i, off] = STAIRS[n]!, u = FALL_U + off, len = FALL_U * 2, foot = tierFoot(u, i), run = Math.max(1.9, (tierTop(u, i, len) - (i ? tierTop(u, i - 1, len) + 0.25 : 1.4 + LIFT)) * 1.42), room = i ? foot - tierFoot(u, i - 1) - 4.6 : 1.4;
    const from = foot - Math.max(0, Math.min(run * 0.42, room));
    flights[n] = { tier: i, u, from, to: from + run };
  }
  return flights[n]!;
}
/** The foot of a tier. Behind the head of a stair on the one below, it stands back in a bay: somewhere to arrive. */
export function tierFoot(u: number, i: number): number {
  let d = footing(u, i);
  STAIRS.forEach(([j, off], n) => {
    if (j >= i) return;
    const bay = 1 - smooth(STAIR_W + 2, STAIR_W + 7.5, Math.abs(u - FALL_U - off));
    // (and what stands behind the bay gives way too)
    if (bay > 0) d = Math.max(d, mix(d, j === i - 1 ? flight(n).to + 3.6 : tierFoot(u, i - 1) + 5.5, bay));
  });
  return d;
}

const TERRACES: StripSpec = {
  name: 'terraces',
  line: TERRACE_LINE,
  land: L,
  profile(u, len, at) {
    FALL_U = len / 2;
    const g = (d: number) => L(...at(d)), k: Knot[] = [], end = mix(74, 112, stand(u, len)), y0 = g(0);
    k.push([0, y0, 0]);
    let below = y0;
    for (let i = 0; i < TIERS; i++) {
      const face = tierFoot(u, i), y = Math.max(below + 0.4, tierTop(u, i, len), i > 3 ? g(face) + 0.6 : 0), h = y - below, way = STAIRS.findIndex(([j, off]) => j === i && Math.abs(u - FALL_U - off) < STAIR_W + 1), f = way < 0 ? null : flight(way), s = f ? 1 - smooth(STAIR_W, STAIR_W + 1, Math.abs(u - f.u)) : 0, c = (1 - s) * smooth(0.5, 2.5, h), d = f ? mix(face, f.from, s) : face, run = f ? mix(1.9, f.to - f.from, s) : 1.9;
      k.push([d, below, c], [d + run * mix(0.16, 0.33, s), below + h * mix(0.62, 0.33, s), c], [d + run * mix(0.45, 0.67, s), below + h * mix(0.9, 0.67, s), c * 0.9], [d + run, y, 0.12 * (1 - s)]);
      below = y + (i < TIERS - 1 ? 0.25 : 0);
    }
    const back = Math.max(end, k[k.length - 1]![0] + 8), rim = g(back);
    k.push([mix(k[k.length - 1]![0], back, 0.35), mix(below, Math.max(below, rim), 0.3) + wave(u / 11, 88) * 0.8, 0], [back, rim, 0]);
    return k;
  },
  // Curtains: hung in folds, fluted, and thick at the lip.
  carve(x, y, z, c, u) {
    c *= 1 - 0.75 * cleft(u, 2);
    const fold = Math.abs(noise3(x * 0.42, y * 0.03, z * 0.42) * 2 - 1), flute = noise3(x * 1.7, y * 0.07, z * 1.7) - 0.5, lump = noise3(x * 0.8, y * 0.55, z * 0.8) - 0.5;
    return [((0.45 - fold) * 1.5 + flute * 0.62 + lump * 0.5) * c, lump * 0.25 * c];
  },
  paint(u, d, y, c) {
    const o = Math.abs(off(u)), run = 0.42 * Math.exp(-((o / 1.4) ** 2)) + 0.16 * Math.exp(-((o / 5) ** 2)), old = smooth(0.34, 0.62, noise3(u * 0.11, d * 0.05, 4) + 0.4 * smooth(50, 24, o)) * smooth(0, 3, d + 4 * smooth(30, 8, o));
    void y;
    return [old * mix(1, 0.45, c * smooth(0.35, 0.7, noise3(u * 0.35, 9, d * 0.1))), run, 0, 0];
  },
};

// ---- The canyon ----
/** Runs north; east is to the right of it. */
const CANYON_LINE = from([[-140, -62], [-142, -95], [-148, -135], [-155, -180], [-153, -225], [-145, -270], [-138, -314], [-130, -356]]);
export const PATH_W = 4.2;
/** how deep it is, 0..1: it comes up to the land's own level at both ends */
const deep = (u: number, len: number) => smooth(0, 0.3, u / len) * smooth(0, 0.27, 1 - u / len);
/** how far down its wall the path has come, 0 at the rim .. 1 on the floor */
export const pathDown = (u: number, len: number) => smooth(0.12, 0.74, u / len);
export const pathOut = (u: number) => 13.5 + wave(u / 21, 5) * 4.2 + wave(u / 8, 6) * 0.9;
export const riftOut = (u: number) => -9 + wave(u / 30, 11) * 7 + wave(u / 9, 12) * 1.8;
const riftDeep = (u: number, len: number) => smooth(0.17, 0.36, u / len) * smooth(0.12, 0.3, 1 - u / len);
const FLOOR = -13 + LIFT;
const CANYON: StripSpec = {
  name: 'canyon',
  line: CANYON_LINE,
  land: L,
  profile(u, len, at) {
    const g = (d: number) => L(...at(d)), q = deep(u, len), W = -68, E = 42, w = (n: number, s: number, a: number) => wave(u / n, s) * a * q;
    const ground = (d: number) => g(d), floor = (d: number) => mix(ground(d), FLOOR + wave(u / 14, 21) * 0.9 + Math.abs(d + 6) * 0.05, q);
    const rd = riftOut(u), rw = mix(0.6, 3.4 + wave(u / 11, 14) * 1.3, riftDeep(u, len)), bottom = mix(0, 13.6, riftDeep(u, len));
    const path = pathOut(u), down = pathDown(u, len), rimE = mix(ground(path + 8), Math.max(ground(path + 8), 5 + LIFT) + 9.5 + wave(u / 17, 15) * 4 + wave(u / 6, 25) * 1.5, q), py = mix(mix(ground(path), rimE - 1.5, q * 0.9), floor(path - 4) + 0.6, down);
    // The west: a mesa in two storeys on the scarp's own foot, scree fanned under it.
    const face = -33 + w(24, 16, 8) + w(11, 17, 4.5) + w(5, 27, 1.6), scree = 10 + w(9, 18, 5.5), gf = ground(face - 14), cap = mix(gf, Math.max(gf + 6, 30 + LIFT + wave(u / 27, 19) * 6 + wave(u / 8, 29) * 2.2), q), shelf = mix(ground(face - 5), mix(FLOOR, cap, 0.56) + wave(u / 19, 20) * 3.5 + wave(u / 7, 28) * 1.3, q);
    const foot = mix(ground(face), FLOOR + 6.5 + wave(u / 10, 23) * 3, q);
    const k: Knot[] = [[W, ground(W), 0], [Math.min(W + 14, face - 21), mix(ground(W + 14), cap + 1.5, q), 0], [face - 13, cap, 0.25 * q], [face - 11, mix(cap, shelf, 0.45), q], [face - 9, shelf + 0.8, q], [face - 3.6, shelf, 0.25 * q], [face - 2, mix(shelf, foot, 0.5), q], [face, foot, 0.6 * q], [face + scree, floor(face + scree) + 0.5, 0.05]];
    k.push([Math.min(rd - rw - 5, rd - rw - 0.6), floor(rd - rw - 5), 0], [rd - rw, floor(rd - rw) - 0.1, 0.8 * q], [rd - rw * 0.42, floor(rd) - bottom, 0.1], [rd + rw * 0.42, floor(rd) - bottom, 0.8 * q], [rd + rw, floor(rd + rw) - 0.1, 0]);
    // The east wall: the path cut into it, cliff above, cliff below.
    const under = py - floor(path - 5), lean = Math.min(2.2, 0.4 + under * 0.16), c = smooth(1, 4, under) * q, over = rimE - py, up = Math.max(1, Math.min(5.5, 0.6 + Math.abs(over) * 0.32) + w(7, 26, 1.8) * smooth(2, 5, over));
    k.push([path - PATH_W / 2 - lean - 1.2, floor(path - 5), c], [path - PATH_W / 2 - lean * 0.35, mix(floor(path - 5), py, 0.72), c], [path - PATH_W / 2 + wave(u / 2.6, 33) * 0.55, py - 0.12 + wave(u / 3.1, 34) * 0.12, 0], [path + PATH_W * 0.28, py + 0.06, 0], [path + PATH_W / 2, py + (0.35 + wave(u / 4, 35) * 0.3) * smooth(1, 3, over), smooth(1, 4, over) * q], [path + PATH_W / 2 + up * 0.55, mix(py, rimE, 0.6), smooth(1, 4, over) * q], [path + PATH_W / 2 + up, rimE, 0.2 * q], [mix(path + 10, E, 0.35), mix(ground(path + 14), rimE + 1.2, q * 0.85), 0], [E, ground(E), 0]);
    return k;
  },
  // Buttresses and gullies, hard beds that stand out and soft ones cut back, faces broken off square.
  carve(x, y, z, c, u, d) {
    const rib = 1 - Math.abs(noise3(x * 0.13, y * 0.03, z * 0.13) * 2 - 1), bed = y * 0.46 + noise3(x * 0.03, 3, z * 0.03) * 5, i = Math.floor(bed), f = bed - i, step = mix(noise3(i * 5.17, 1.5, 2.5), noise3((i + 1) * 5.17, 1.5, 2.5), smooth(0.74, 1, f));
    const split = Math.floor(noise3(x * 0.3, y * 0.05, z * 0.3) * 6) / 6, chip = noise3(x * 0.75, y * 0.6, z * 0.75) - 0.5;
    const out = ((rib - 0.55) * 3.6 + (noise3(x * 0.3, y * 0.05, z * 0.3) - 0.5) * 1.6 + (step - 0.5) * 1.5 + (split - 0.45) * 2.3 + chip * 1.3) * c;
    // (the wall above the path stays off it: there is always room to pass)
    const room = d - pathOut(u) - PATH_W / 2;
    return [room > -0.5 && room < 9 ? Math.min(out, 0.15 + Math.max(0, room)) : out, chip * 0.6 * c];
  },
  paint(u, d, y, c) {
    const len = lands().canyon.length, q = deep(u, len), p = Math.abs(d - pathOut(u)), rd = riftOut(u), r = riftDeep(u, len);
    const stream = (k: number, amp: number) => 1 - smooth(0.7, 1.7, Math.abs(d - (rd + 9 + wave(u / 17, k) * amp + wave(u / 6, k + 1) * 1.4)));
    const dry = q * (1 - c) * Math.max(stream(41, 5), stream(44, 7), 1 - smooth(0.6, 1.5, Math.abs(d - (rd - 8 + wave(u / 15, 47) * 4)))) * smooth(0.55, 0.9, q);
    const trod = (1 - smooth(0.2, 2.3, p + (noise3(u * 0.35, 7, d * 0.5) - 0.5) * 2.2)) * (0.35 + 0.65 * smooth(0.02, 0.1, u / len));
    return [0, r * smooth(-14, -25, y - LIFT), Math.max(trod, dry * 0.85), smooth(0.03, 0.3, q)];
  },
};

// (made the first time anyone asks: the living land they grow out of has to be there first)
let made: { terraces: Strip; canyon: Strip; all: Strip[] } | null = null;
export function lands() {
  if (!made) {
    const terraces = new Strip(TERRACES), canyon = new Strip(CANYON);
    made = { terraces, canyon, all: [terraces, canyon] };
  }
  return made;
}

// ---- Loose stone ----
export interface Boulder { x: number; y: number; z: number; w: number; h: number; d: number; pale: number; red: number }
type High = (x: number, z: number) => number;
const POOL = from([[-22, 68]])[0]!;
/** Big pale stones, worn round, crowding the edge of the pool. */
export function poolBoulders(high: High): Boulder[] {
  const r = mulberry32(5150), out: Boulder[] = [];
  const put = (x: number, z: number, s: number, sink = 0.3) => { const h = s * (0.5 + r() * 0.25); out.push({ x, y: high(x, z) + h * (0.5 - sink), z, w: s * (0.9 + r() * 0.5), h, d: s * (0.75 + r() * 0.35), pale: 0.8 + r() * 0.2, red: 0 }); };
  for (let i = 0; i < 74; i++) {
    const a = r() * Math.PI * 2, near = Math.sin(a) < -0.2, d = 17.5 + r() * r() * (near ? 11 : 7), x = POOL[0] + Math.cos(a) * d * 1.05, z = POOL[1] + Math.sin(a) * d;
    // (a way down to the water is left open on the north side)
    if (Math.abs(x - POOL[0] - 3) < 3.4 && z < POOL[1]) continue;
    put(x, z, i % 5 ? 0.45 + r() * 1.1 : 1.7 + r() * 1.5, 0.25);
  }
  return out;
}
/** What has come down off the canyon's walls. */
export function canyonBoulders(high: High): Boulder[] {
  const r = mulberry32(6161), out: Boulder[] = [], s = lands().canyon, p = new THREE.Vector3();
  for (let i = 0; i < 150; i++) {
    const u = s.length * (0.1 + 0.82 * r()), path = i < 60, d = path ? pathOut(u) + (r() < 0.75 ? 1 : -1) * (1.9 + r() * 0.5) : i < 105 ? riftOut(u) + 6 + r() * 11 : riftOut(u) - 6 - r() * 9;
    s.point(u, d, p);
    const big = path ? 0.18 + r() * r() * 0.75 : 0.35 + r() * r() * r() * 2.6, h = big * (0.6 + r() * 0.35);
    out.push({ x: p.x, y: high(p.x, p.z) + h * 0.25, z: p.z, w: big * (0.9 + r() * 0.5), h, d: big * (0.7 + r() * 0.4), pale: 0, red: 1 });
  }
  return out;
}

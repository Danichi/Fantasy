// What grows on the Drowned Coast: bent pines and gorse on the wind side, oak
// and beech in the folds behind, and bare rock wherever the sea has bitten.
import { fbm, mulberry32 } from '../../core/math';
import { surveyHeightAt } from '../terrainHeight';
import { woodAt } from '../glen/woods';
import type { Slab } from '../glen/scarStone';
import { COAST_ROAD } from '../port/coast';
import { ARCH, coastRoadAt, coastShore, ISLET, ledgeAt, PLACES, SHORE_LINE, strandAt } from './land';

interface Hands {
  plant(x: number, z: number, h: number, type: number, hedge?: boolean): void;
  shade(x: number, z: number, r: number, k: number): void;
  allowed(x: number, z: number, pad: number): boolean;
}
const { hypot, abs, sin, cos, atan2, max, min } = Math;
/** Ground kept open for the places themselves. */
export const OPEN: [number, number, number][] = [
  [PLACES.saltreach.x, PLACES.saltreach.z, 74], [PLACES.cove.x, PLACES.cove.z, 58], [PLACES.hulks.x, PLACES.hulks.z, 70], [PLACES.wreckers.x, PLACES.wreckers.z, 32],
];
const open = (x: number, z: number, pad = 0) =>
  OPEN.some(([a, b, r]) => hypot(x - a, z - b) < r + pad) ||
  (abs(x - PLACES.whiteStag.x) < 150 && z > -1452 && z < -1190) ||
  // the lavender and the vines
  (x > 3330 && x < 3700 && (coastRoadAt(x, z, 80)?.d ?? 99) < 66);

/** Plants the coast, and returns the rock that stands in it. */
export function plantCoast({ plant, shade, allowed }: Hands): Slab[] {
  const r = mulberry32(71093);
  for (let k = 0; k < 30000; k++) {
    const x = 2090 + r() * 1660, z = -2030 + r() * 2650, chance = r(), size = r(), pick = r();
    if (z > -768 && x < 2548) continue; // (the Glen's own rolls have been here)
    const { d } = coastShore(x, z);
    if (d < 34 || open(x, z) || woodAt(x, z) > 0.1) continue;
    const grove = fbm(x / 118 + 9, z / 118 - 2, 3), windward = d < 230 || z > -300;
    const y = surveyHeightAt(x, z);
    if (y < 3.4 || ledgeAt(x, z) > 0.2 && d < 60 || abs(x - 2320) < 180 && z < 0 && z > -400 && steepAt(x, z) > 0.62) continue;
    if (grove > 0.53 && chance < (grove - 0.5) * 5.5) {
      if (windward) plant(x, z, 5 + 7 * size, pick < 0.86 ? 7 : 2);
      else if (y > 78) plant(x, z, 5 + 6 * size, pick < 0.6 ? 7 : 16);
      else plant(x, z, 8 + 10 * size, pick < 0.5 ? 0 : pick < 0.8 ? 1 : 2);
    } else if (chance < 0.045) plant(x, z, windward ? 4 + 6 * size : 6 + 9 * size, windward ? 7 : pick < 0.7 ? 0 : 1);
    else if (chance > 0.72 && fbm(x / 44 - 6, z / 44 + 3, 2) > 0.5) for (let i = 0; i < 3; i++) plant(x + 5 * (r() - 0.5), z + 5 * (r() - 0.5), 0.9 + 1.5 * r(), 3, true);
  }
  return [...seaCliffs(r, allowed, shade), ...ledgeStone(), ...inlandStone(r, allowed)];
}

const ground = surveyHeightAt;
const steepAt = (x: number, z: number) => hypot(ground(x + 4, z) - ground(x - 4, z), ground(x, z + 4) - ground(x, z - 4)) / 8;
type Allowed = Hands['allowed'];
const stoneAt = (x: number, z: number, s: number, yaw: number, sink = 0.3): Slab => ['boulder', x, z, ground(x, z) - sink * s, s, s * 0.74, s * 0.88, yaw, 0];

/** The sea's own work: faces standing out of the water in one or two beds, and what has fallen from them. */
function seaCliffs(r: () => number, allowed: Allowed, shade: Hands['shade']) {
  const out: Slab[] = [];
  let due = 0;
  for (let i = 1; i < SHORE_LINE.length; i++) {
    const [ax, az] = SHORE_LINE[i - 1], [bx, bz, tall] = SHORE_LINE[i], l = hypot(bx - ax, bz - az);
    due -= l;
    if (due > 0 || bx > 3770 || bz > 610) continue;
    // Seaward, by the chart; then in from the water until the rock begins.
    const e = 6, gx = coastShore(bx + e, bz).d - coastShore(bx - e, bz).d, gz = coastShore(bx, bz + e).d - coastShore(bx, bz - e).d, g = hypot(gx, gz) || 1, u = -gx / g, v = -gz / g;
    if (tall < 3.5) {
      due = 5;
      if (r() < 0.45 && !open(bx, bz)) {
        const s = 0.4 + 1.9 * r() ** 3, k = 14 * (r() - 0.35);
        out.push(stoneAt(bx + u * k, bz + v * k, s, r() * 6.28));
      }
      continue;
    }
    due = 6 + 2.4 * r();
    let at = 24;
    while (at > -24 && coastShore(bx + u * at, bz + v * at).d < 3) at -= 1.5;
    const yaw = atan2(u, v), rows = tall > 17 ? 3 : tall > 9 ? 2 : 1, high = tall / rows;
    for (let k = 0; k < rows; k++) {
      const back = at + 2 - k * 4.1, x = bx + u * back + v * 4 * (r() - 0.5), z = bz + v * back - u * 4 * (r() - 0.5), w = 12 + 5 * r();
      if (!allowed(x, z, 5)) continue;
      out.push(['cliff', x, z, k * high - 2.6, w, high + 3.4 + 2 * r(), 7 + 3 * r(), yaw + 0.5 * (r() - 0.5), 0.12 * (r() - 0.5)]);
      if (k === rows - 1) shade(x, z, 5, 0.8);
    }
    for (let k = 0; k < 3; k++) {
      const s = 0.8 + 4.4 * r() ** 2.4, run = at + 2 + 13 * r(), x = bx + u * run + v * 11 * (r() - 0.5), z = bz + v * run - u * 11 * (r() - 0.5);
      out.push(['boulder', x, z, max(ground(x, z), -3.4) - 0.25 * s, s, s * 0.8, s * 0.9, r() * 6.28, 0]);
    }
    // Now and then a stack the sea has cut right off.
    if (tall > 8 && r() < 0.11) {
      const run = at + 24 + 14 * r(), x = bx + u * run, z = bz + v * run, h = tall * (0.5 + 0.35 * r());
      for (const t of [0, 2.1, 4.2]) out.push(['cliff', x + 2 * sin(t), z + 2 * sin(t + 1.57), -7, 8, h + 7, 6, t, 0.06]);
    }
  }
  for (let k = 0; k < 22; k++) {
    const a = r() * 6.28, q = ISLET.r * (0.7 + 0.5 * r());
    out.push(stoneAt(ISLET.x + q * sin(a), ISLET.z + q * sin(a + 1.57), 1 + 4 * r() ** 2, a));
  }
  return out;
}

/** The Ledge: a wall of beds over the road on the landward side, broken kerb rocks on the other, and the arch. */
function ledgeStone() {
  const out: Slab[] = [], r = mulberry32(4417);
  let due = 0;
  for (let i = 1; i < COAST_ROAD.length; i++) {
    const [ax, az] = COAST_ROAD[i - 1], [bx, bz, y] = COAST_ROAD[i], l = hypot(bx - ax, bz - az);
    // to the traveller's right, bound for the city, is the sea
    const rx = -(bz - az) / l, rz = (bx - ax) / l;
    for (due -= l; due < 0; due += 4.6 + 1.4 * r()) {
      const t = 1 + due / l, x = ax + (bx - ax) * t, z = az + (bz - az) * t, have = ledgeAt(x, z);
      if (have < 0.25) continue;
      const inland = atan2(rx, rz);
      for (const [off, foot] of [[8.9, -1.6], [11.2, 6], [13.2, 13], [15.8, 19.5]] as const) {
        const X = x - rx * off, Z = z - rz * off, top = ground(x - rx * (off + 5), z - rz * (off + 5));
        const high = min(11, top - y - foot + 2.2);
        if (high < 4) continue;
        out.push(['cliff', X, Z, y + foot, 11 + 4 * r(), high, 5 + 1.6 * r(), inland + 0.34 * (r() - 0.5), 0.1 * (r() - 0.5)]);
      }
      if (r() < 0.55) {
        const s = 0.5 + 1.1 * r(), k = 6.6 + 0.8 * r();
        out.push(stoneAt(x + rx * k, z + rz * k, s, r() * 6));
      }
    }
  }
  // The arch: two legs leaning together and three great stones across.
  const { x, z, y, yaw } = ARCH, c = cos(yaw), s = sin(yaw);
  const put = (a: number, b: number, foot: number, w: number, h: number, d: number, turn: number, lean: number) => out.push(['cliff', x + a * c + b * s, z - a * s + b * c, y + foot, w, h, d, yaw + turn, lean]);
  for (const b of [-2.4, 2.4]) {
    const f = b > 0 ? 0 : 3.14, m = b > 0 ? 1 : -1;
    put(9.4, b, -7, 8.5, 17, 6.5, f + 0.12, 0.1 * m);
    put(-10.2, b, -2, 9, 13, 6.5, f - 0.1, -0.1 * m);
    put(-4.6, b * 0.8, 7.3, 11.5, 5.4, 6, f, 0.16 * m);
    put(4.6, b * 0.8, 7.5, 11.5, 5, 6, f, -0.16 * m);
    put(0, b * 0.7, 8.4, 13, 4.6, 5.6, f, 0);
  }
  return out;
}

/** Broken faces inland, bed over bed, wherever the hills are steep. */
function inlandStone(r: () => number, allowed: Allowed) {
  const out: Slab[] = [], taken: number[][] = [];
  for (let k = 0; k < 16000 && taken.length < 210; k++) {
    const x = 2090 + r() * 1650, z = -1980 + r() * 1960, a = r(), b = r(), turn = r();
    if ((z > -560 && x > 2430) || open(x, z, 6) || (coastRoadAt(x, z, 40)?.d ?? 99) < 22 || ledgeAt(x, z) > 0.2) continue;
    const y = ground(x, z), dx = ground(x + 5, z) - ground(x - 5, z), dz = ground(x, z + 5) - ground(x, z - 5), steep = hypot(dx, dz) / 10;
    if (y < 9 || steep < 0.5 || a > (steep - 0.38) * (0.3 + 1.9 * (0.5 + 0.5 * sin(y * 0.62 + 0.8 * sin(x * 0.021))))) continue;
    const w = 12 + 11 * b;
    if (!allowed(x, z, w * 0.6) || taken.some((t) => hypot(t[0] - x, t[1] - z) < (t[2] + w) * 0.4)) continue;
    taken.push([x, z, w]);
    const u = -dx / (steep * 10), v = -dz / (steep * 10), toe = ground(x + u * 5, z + v * 5), rear = ground(x - u * 6, z - v * 6);
    const foot = toe - 1.6, top = min(rear + 1.2, y + 3 + 5 * a);
    out.push(['cliff', x, z, foot, w, max(4, (top - foot) * 1.05), 7 + 3 * b, atan2(u, v) + 0.4 * (turn - 0.5), 0.08 * (turn - 0.5)]);
    for (let i = 0; i < 3; i++) {
      const s = 0.5 + 2.2 * r() ** 2.4, run = 5 + 10 * r(), side = (r() - 0.5) * w, X = x + u * run - v * side, Z = z + v * run + u * side;
      if (allowed(X, Z, 2)) out.push(stoneAt(X, Z, s, r() * 6));
    }
  }
  return out;
}
/** Is the ground here only sand? (For things that will not root in it.) */
export const barren = (x: number, z: number) => strandAt(x, z, max(-9, surveyHeightAt(x, z))) > 0.4;

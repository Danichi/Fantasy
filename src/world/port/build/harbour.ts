import * as THREE from 'three';
import { CRAFT } from '../../../sail/shore';
import { AURELLE, CITY_QUAY, LADDERS, LEVEL, MOLE_LINE, PIER_HALF, PIER_LINE, toLocal, type P2 } from '../../portCity';
import type { PortYard } from './context';
import { Mason, TINT, tone, type V3 } from './mason';
import { boulder, eachBay, niche, pointOn, shift, smoothLine, turret, wallRun } from './harbour-kit';
import { framedHull, galleon, lugger, schooner } from './harbour-ship';
import { treadCrane, warehouse } from './harbour-works';
import { barrel, basket, bollard, chimney, crate, house, lampPost, ropeCoil, sack, seeded, stall, wallLantern } from './parts';

// The Great Quay, the Bonded Pier and the breakwater, with everything that
// works there. Order: walls into the sea, then buildings, engines, ships, goods.

const SEA = -1.2, BED = -7.5, FACE = 1.5;
const WET = 0x7f8570, DRIP = 0xb9ae90, DEEP = 0x5b6350;

export function buildHarbour(y: PortYard) {
  quayWalls(y);
  pier(y);
  breakwater(y);
  northDocks(y);
  cranes(y);
  shipping(y);
  goods(y);
}

/** The section every quay shares: paved lip, coping, weathered face, weed at the tide, dark below. */
const quaySection = (top: number, inland: number) => [
  { off: -inland, y: top + 0.03, mat: 'paving' as const, tint: 0xe2e8f2 }, { off: FACE - 0.9, y: top + 0.05, mat: 'paving' as const, tint: 0xe2e8f2 },
  { off: FACE - 0.9, y: top + 0.2, tint: TINT.pale }, { off: FACE + 0.14, y: top + 0.2, tint: TINT.pale }, { off: FACE + 0.14, y: top - 0.25, tint: TINT.cream }, { off: FACE, y: top - 0.25, tint: TINT.aged },
  { off: FACE + 0.06, y: 0.1, tint: DRIP }, { off: FACE + 0.12, y: SEA + 0.15, tint: WET }, { off: FACE + 0.3, y: BED, tint: DEEP },
];
/** Furniture of a quay face: buttresses, iron rings, bollards, a weedy timber fender here and there. */
function dressFace(y: PortYard, line: readonly P2[], side: 1 | -1, top: number, n: number, clear: (u: number, v: number) => boolean) {
  const { m } = y, step = 6.5, len = line.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - line[i][0], p[1] - line[i][1]), 0), r = seeded(n);
  for (let s = 3; s < len - 2; s += step) {
    const q = pointOn(line, s, 0); if (!clear(...q.at)) continue;
    m.at(q.at[0], q.at[1], 0, q.yaw + (side < 0 ? Math.PI : 0), () => {
      const k = Math.round(s / step);
      if (k % 2) m.box('ashlar', 1.3, top - BED - 0.35, 0.7, 0, BED, FACE + 0.2, { tint: TINT.aged, foot: DEEP, batter: 0.08 });
      else { m.lathe('metal', [[0.2, 0], [0.27, 0.06], [0.27, 0.12], [0.2, 0.18]], 0, top - 1.1, FACE + 0.12, 8, { tint: TINT.iron }); for (const x of [-1.7, 1.7]) if (r() < 0.8) m.beam('timber', [x, BED, FACE + 0.55], [x, top + 0.75, FACE + 0.5], 0.36, 0.36, 0x9a8468, 8); }
      if (k % 2 === 0) bollard(m, 0, top + 0.05, FACE - 1.7, 0.85, 0.24);
      if (k % 4 === 1) lampPost(m, 0, top, FACE - 2.1);
    });
  }
}
function quayWalls(y: PortYard) {
  const { m } = y, line = CITY_QUAY;
  wallRun(m, line, -1, quaySection(LEVEL.quay, 5.2));
  eachBay(m, line, (len) => m.solid(len + 1.5, LEVEL.quay - BED, FACE + 4.6, 0, BED, 1.5));
  dressFace(y, line, -1, LEVEL.quay, 3, (u, v) => v > -344 && v < 6 && Math.abs(v + 74) > 9 && Math.abs(v + 114) > 9 && Math.abs(v + 296) > 21);
  for (const i of [0, 1, 4]) ladder(y, i, i === 4 ? LEVEL.pier : LEVEL.quay);
  // Two stairs down to the water, let into the quay.
  for (const v of [-182, -255]) stair(y, v);
  // The harbour front by the bridge has a low sea wall.
  wallRun(m, [[56, -9], [62, 2], [80, 20]], -1, [{ off: FACE - 0.9, y: 2 }, { off: FACE - 0.9, y: 2.85, tint: TINT.cream }, { off: FACE - 0.2, y: 2.85, tint: TINT.pale }, { off: FACE - 0.2, y: 1.9, tint: TINT.cream }]);
}
function ladder(y: PortYard, i: number, top: number) {
  const { m } = y, a = toLocal(...LADDERS[i][0]), b = toLocal(...LADDERS[i][1]), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
  // find the wall face between the dry and the wet side
  let t = 0.5; const line = i === 4 ? shift(PIER_LINE, PIER_HALF) : CITY_QUAY;
  for (let s = 1; s < line.length; s++) { const p = line[s - 1], q = line[s], ex = q[0] - p[0], ey = q[1] - p[1], dx = b[0] - a[0], dy = b[1] - a[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-6) continue; const k = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / den, w = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / den; if (w >= 0 && w <= 1 && k > -0.5 && k < 1.5) t = k; }
  m.at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0, yaw, () => { const z = FACE + 0.4; for (const s of [-0.32, 0.32]) { m.beam('timber', [s, -3.2, z + 0.1], [s, top + 1, z - 0.05], 0.13, 0.13, 0x9a7a58); m.beam('metal', [s, top + 1, z - 0.05], [s, top + 0.3, z - 0.9], 0.06, 0.06, TINT.iron); } for (let k = 0; k < 13; k++) m.beam('timber', [-0.32, -2.8 + k * 0.38, z + 0.07], [0.32, -2.8 + k * 0.38, z + 0.07], 0.09, 0.09, 0xb08c66); });
}
function stair(y: PortYard, v: number) {
  const { m } = y; let s = 0;
  for (let i = 1; i < CITY_QUAY.length; i++) { const a = CITY_QUAY[i - 1], b = CITY_QUAY[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (v <= b[1]) { s += (len * (v - a[1])) / (b[1] - a[1]); break; } s += len; }
  const q = pointOn(CITY_QUAY, s);
  m.at(q.at[0], q.at[1], 0, q.yaw + Math.PI, () => {
    const n = 16, rise = 3.1 / n; // a flight along the wall face, down to a landing just awash
    for (let i = 0; i < n; i++) m.box('ashlar', 0.42, LEVEL.quay - i * rise - BED, 1.9, -3 + i * 0.4, BED, FACE + 0.95, { tint: i > 9 ? WET : TINT.aged, foot: DEEP });
    m.box('ashlar', 3, SEA + 0.12 - BED, 2.6, 4.8, BED, FACE + 1.3, { tint: WET, foot: DEEP, solid: true });
    m.ramp([-3.2, LEVEL.quay, FACE + 0.95], [3.4, SEA + 0.1, FACE + 0.95], 1.9);
  });
}

// ---- the Bonded Pier -------------------------------------------------------------------------
/** The pier's shoreline: down its harbour side, round the head, back up its seaward side. */
export function pierEdge(): P2[] {
  const w = shift(PIER_LINE, PIER_HALF), e = shift(PIER_LINE, -PIER_HALF), [hu, hv] = PIER_LINE[PIER_LINE.length - 1], a0 = Math.atan2(w[w.length - 1][1] - hv, w[w.length - 1][0] - hu), arc: P2[] = [];
  for (let i = 1; i < 14; i++) { const a = a0 - (i / 14) * Math.PI; arc.push([hu + Math.cos(a) * PIER_HALF, hv + Math.sin(a) * PIER_HALF]); }
  return [...w, ...arc, ...e.reverse()];
}
const PIER_LEN = PIER_LINE.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - PIER_LINE[i][0], p[1] - PIER_LINE[i][1]), 0);
/** Work at a station of the pier: s metres from the shore, `off` toward the harbour; +z faces the harbour. */
const onPier = (m: Mason, s: number, off: number, fn: () => void, turn = 0, top: number = LEVEL.pier) => { const q = pointOn(PIER_LINE, s, off); m.at(q.at[0], q.at[1], top, q.yaw + turn, fn); };

function pier(y: PortYard) {
  const { m } = y, edge = pierEdge(), P = LEVEL.pier, r = seeded(11);
  wallRun(m, edge, 1, quaySection(P, 5));
  eachBay(m, edge, (len) => m.solid(len + 1.2, P - BED, FACE + 4.4, 0, BED, (FACE - 4.4) / 2));
  const west = edge.slice(0, PIER_LINE.length + 6);
  dressFace(y, west, 1, P, 5, (u, v) => v > -340 && Math.hypot(u - 196, v + 66) > 14);
  // Timber landing stages on piles along the sheltered side, with gangways up.
  for (const [s, len] of [[34, 22], [98, 20], [150, 18], [206, 20], [262, 22]] as const) onPier(m, s, PIER_HALF + FACE + 1.9, () => {
    m.box('planks', len, 0.2, 3.4, 0, -1.4, 0, { tint: 0xcdb08a, solid: true });
    for (const z of [-1.2, 1.2]) m.beam('timber', [-len / 2, -1.55, z], [len / 2, -1.55, z], 0.26, 0.3, 0x8f6f50);
    for (let x = -len / 2 + 0.6; x <= len / 2; x += 4.1) for (const z of [-1.5, 1.6]) bollard(m, x, -1.2, z, z > 0 ? 1.5 + r() * 0.5 : 0.2, 0.19, 5.8);
    m.at(len / 2 - 2, -1.5, -1.2, Math.PI / 2, () => { for (let i = 0; i < 7; i++) m.box('planks', 1.3, 0.09, 0.34, 0, i * 0.2 + 0.1, -i * 0.36, { tint: 0xc0a078 }); });
    crate(m, -len / 2 + 2, -1.2, 0.2, 0.9, r()); barrel(m, -len / 2 + 3.4, -1.2, -0.3); ropeCoil(m, 1, -1.2, 0.6);
  });
  // The warehouses stand along the seaward half, their arcades looking over the road to the ships.
  const back = -13.2, dep = 14;
  onPier(m, 44, back, () => warehouse(m, 42, dep, 9.8, { n: 1 }));
  onPier(m, 101, back, () => warehouse(m, 33, dep, 9.8, { n: 2 }));
  onPier(m, 137.5, back, () => warehouse(m, 33, dep, 10.2, { n: 3, tint: TINT.honey }));
  onPier(m, 189, back, () => warehouse(m, 34, dep, 10.4, { n: 4 }));
  onPier(m, 224.5, back, () => warehouse(m, 33, dep, 10.4, { n: 5, tint: 0xfff0d4 }));
  onPier(m, 271, back + 3.4, () => warehouse(m, 25, dep, 9.4, { n: 6, gate: '+' }));
  // The hoist tower between the ranges.
  onPier(m, 162.5, back, () => { m.box('ashlar', 9, 14.4, 9, 0, 0, 0, { tint: TINT.cream, foot: TINT.shade, solid: true, batter: 0.15 }); m.hip(9, 9, 4.6, 0, 14.4, 0, { over: 0.6 }); for (const yaw of [0, Math.PI]) m.at(0, 0, 0, yaw, () => { m.decal('gate', 2.8, 3.2, 0, 0.02, 4.55); m.archTrim('ashlar', 0, 0, 4.5, 2.8, 1.8, 0.34, 1, 'round', TINT.pale); for (const x of [-2, 2]) m.decal('casement', 1, 1.6, x, 6, 4.5); m.decal('plank', 1.6, 2.2, 0, 8.6, 4.46); m.beam('timber', [0, 11.6, 3.8], [0, 11.6, 6.6], 0.3, 0.34, TINT.oak); m.beam('plain', [0, 11.5, 6.4], [0, 6, 6.4], 0.05, 0.05, TINT.rope, 4); }); });
  // The bonded warehouse's own door, sign and lamps.
  onPier(m, 182.3, back, () => {
    const z = dep / 2 - 4.4; y.door(0, 0.05, z + 1, { kind: 'hall', name: 'Renn Maritime Bonded Warehouse', keeper: 'aurelle-factor', w: 22, d: 15 });
    y.landmarks.set('warehouseSign', y.sign('RENN MARITIME', 'Bonded warehouse', 0, 7.05, dep / 2 + 0.3, 5)); for (const x of [-2.9, 2.9]) wallLantern(m, x, 4.6, dep / 2 + 0.1, 1);
  });
  // Banners on the hall at the head.
  onPier(m, 271, back + 3.4, () => { for (const x of [-9.7, 9.7]) m.banner(1.2, 3.8, x, 9, dep / 2 + 0.35); });
  // The yard behind the hall: open sheds, awnings, a carter's stand.
  onPier(m, 284, -9, () => { stall(m, 0, 0, 0, 0.3, 'gold', 'fish'); stall(m, 6, 0, 1.5, 0.1, 'navy', 'bread'); });
  y.fish('The Great Quays', 'sea', 190, P + 0.1, -43, 192, -28);
  for (const s of [60, 120, 245]) { const a = pointOn(PIER_LINE, s, 21).at, b = pointOn(PIER_LINE, s, 31).at; y.fish('The Great Quays', 'sea', a[0], P + 0.1, a[1], b[0], b[1]); }
}

// ---- the breakwater ------------------------------------------------------------------------------
function breakwater(y: PortYard) {
  const { m } = y, M = LEVEL.mole, W = 6.9, bayLen = 9, deep = 1.1, line = smoothLine([[199, -69], ...MOLE_LINE.slice(1)], bayLen), n = line.length - 1, r = seeded(31);
  // The walk itself, ramping up off the pier head.
  const lift = (i: number) => (i === 0 ? LEVEL.pier - M : i === 1 ? (LEVEL.pier - M) * 0.25 : 0);
  const strip = shift(line, 0); wallRun(m, strip, 1, [{ off: -W + 0.1, y: M, mat: 'paving', tint: 0xe2e8f2 }, { off: 0, y: M + 0.05, mat: 'paving', tint: 0xe2e8f2 }, { off: W - 0.1, y: M, mat: 'paving', tint: 0xe2e8f2 }], { y: lift });
  for (let i = 0; i < n; i++) m.ramp([line[i][0], M + lift(i) + 0.03, line[i][1]], [line[i + 1][0], M + lift(i + 1) + 0.03, line[i + 1][1]], W * 2, 1.4);
  for (const side of [1, -1] as const) {
    const face = shift(line, W * side), len = face.length - 1;
    // One arch to a bay, sunk in shadow, between broad battered piers.
    for (let i = 0; i < len; i++) {
      const a = face[i], b = face[i + 1], du = b[0] - a[0], dv = b[1] - a[1], L = Math.hypot(du, dv), root = side < 0 ? Math.hypot(a[0] - 188, a[1] + 62) < 24 : Math.hypot(b[0] - 188, b[1] + 62) < 25, rock = Math.hypot((a[0] + b[0]) / 2 - 455, (a[1] + b[1]) / 2 + 440) < 31;
      m.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, Math.atan2(-dv, du) + (side < 0 ? Math.PI : 0), () => {
        const top = M + 0.05, h = top - BED, R = Math.min(3.1, L * 0.36);
        if (!root && !rock) {
          m.wall('ashlar', L + 0.05, h, deep, 0, BED, -deep / 2, [{ x: 0, w: R * 2, spring: h - R - 1 }], { back: false, ends: false, top: false, tint: TINT.cream, foot: DEEP, seg: 12 });
          m.box('ashlar', R * 2 + 0.6, h - 0.4, 0.2, 0, BED, -deep - 0.05, { tint: 0x6d6652, foot: 0x33362c, skip: 'ZxXyY' });
          m.archTrim('ashlar', 0, -0.9, 0, R * 2, top - R - 1 + 0.9, 0.62, 1, 'round', TINT.pale, 12, 0.14);
          // tide-darkened footing courses
          for (const s of [-1, 1]) m.box('ashlar', (L - R * 2) / 2, SEA + 0.55 - BED, 0.35, (s * (R + L / 2)) / 2, BED, 0.1, { tint: WET, foot: DEEP });
        } else m.box('ashlar', L + 0.05, h, 0.5, 0, BED, -0.25, { tint: TINT.cream, foot: DEEP, skip: 'ZY' });
        m.box('ashlar', L + 0.1, 0.34, 0.5, 0, top - 0.3, -0.05, { tint: TINT.pale });
        // Parapets: breast-high to the open sea, a tall shelter wall with niches to the north and west.
        const tall = side < 0, ph = tall ? 2.05 : 1.02, th = tall ? 0.8 : 0.62, y0 = top + (i === 0 && tall === false ? -0.3 : 0);
        if (i > 0 || tall) {
          m.box('ashlar', L + 0.06, ph, th, 0, y0, -th / 2 - 0.05, { tint: TINT.cream, foot: TINT.aged, solid: true }); m.box('ashlar', L + 0.1, 0.2, th + 0.26, 0, y0 + ph, -th / 2 - 0.05, { tint: TINT.pale });
          if (tall) m.at(0, -th - 0.05, y0, Math.PI, () => { for (const x of [-L / 4, L / 4]) { niche(m, x, 0.15, 0, 1.7, 0.55); } });
        }
      });
      // Piers between bays, carried up through the parapet as squat posts.
      m.at(a[0], a[1], 0, Math.atan2(-dv, du) + (side < 0 ? Math.PI : 0), () => { const up = i % 2 === 0; m.box('ashlar', 1.75, M + 0.05 - BED, 1.1, 0, BED, 0.2, { tint: TINT.cream, foot: DEEP, batter: 0.1 }); if (i > 0) { m.box('ashlar', 1.3, (side < 0 ? 2.35 : 1.3) + (up ? 0.25 : 0), 0.95, 0, M, -0.3, { tint: TINT.cream }); m.box('ashlar', 1.5, 0.2, 1.15, 0, M + (side < 0 ? 2.35 : 1.3) + (up ? 0.25 : 0), -0.3, { tint: TINT.pale }); } });
      if (i % 4 === 2 && side < 0) m.at(a[0], a[1], M + 0.05, Math.atan2(-dv, du), () => lampPost(m, 0, 0, 1.6, 3.2));
    }
    // Rock armour heaped against the seaward foot, thinner on the harbour side.
    for (let i = 1; i < len - 2; i++) {
      const p = face[i], q = face[i + 1], sea = side > 0, heavy = i < 7 || i > len - 10;
      for (let k = 0; k < (sea ? (heavy ? 3 : 2) : i % 3 === 0 ? 1 : 0); k++) { if (sea && !heavy && r() < 0.5) continue; const t = r(), nu = (-(q[1] - p[1]) / bayLen) * side, nv = ((q[0] - p[0]) / bayLen) * side, o = 2 + r() * (heavy && sea ? 5 : 2.2), s = (heavy ? 1.7 : 1.2) + r() * 1.5, u = p[0] + (q[0] - p[0]) * t + nu * o, v = p[1] + (q[1] - p[1]) * t + nv * o; if (Math.hypot(u - 188, v + 62) < 23) continue; boulder(m, u, SEA - 0.5 + r() * 0.8, v, s, i * 5 + k * 3 + side, { sx: 1.25 }); }
    }
  }
  // The root: a round turret at the shoulder of the pier, and the biggest rocks around the bend.
  turret(m, 206, LEVEL.pier, -52.5, 2.9, 8.2, { door: -2.2 });
  for (const [u, v, s, k] of [[214, -58, 3.6, 1], [219, -66, 3, 2], [213, -48, 2.4, 3], [226, -74, 3.3, 4], [222, -56, 2.2, 5], [236, -84, 2.8, 6], [207, -43, 1.9, 7], [231, -64, 1.7, 8], [243, -98, 2.4, 9]] as const) boulder(m, u, SEA + s * 0.12, v, s, k * 3, { sx: 1.15, sy: 1, solid: s > 2.8 });
  // A carter resting on the walk near the light, as every painter of the harbour puts one.
  const w = line[n - 4], w2 = line[n - 3]; m.at(w[0], w[1], M + 0.05, Math.atan2(-(w2[1] - w[1]), w2[0] - w[0]), () => { m.at(0, 4.2, 0, 0, () => wagon(m)); for (const [x, z] of [[4.2, 4.7], [5.3, 4.8], [4.7, 3.7], [-8, 4.8], [-8.9, 4.6]] as const) (x < 0 ? barrel : crate)(m, x, 0, z); basket(m, 6.2, 0, 4.4, 1.2); }); // drawn up by the wall: the walk stays clear
}
/** A covered carrier's wagon, 4 m long, shafts resting toward -x. */
function wagon(m: Mason) {
  const oak = 0xcdad84; m.box('planks', 3.9, 0.12, 1.7, 0, 0.98, 0, { tint: oak }); for (const s of [-1, 1]) { m.box('planks', 3.9, 0.62, 0.08, 0, 1.08, s * 0.84, { tint: 0xbe9c75 }); m.beam('timber', [-1.9, 0.9, s * 0.35], [-4.6, 0.55, s * 0.5], 0.1, 0.12, oak); }
  for (const x of [-1.95, 1.95]) m.box('planks', 0.08, 0.5, 1.7, x, 1.08, 0, { tint: 0xbe9c75 }); m.solid(4, 2.6, 1.9, 0, 0, 0);
  for (const [x, R] of [[-1.25, 0.55], [1.25, 0.68]] as const) { m.beam('timber', [x, R, -1.05], [x, R, 1.05], 0.13, 0.13, TINT.dark, 6); for (const s of [-1, 1]) { for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, b = ((i + 1) / 12) * Math.PI * 2; m.beam('timber', [x + Math.cos(a) * R, R + Math.sin(a) * R, s * 1.02], [x + Math.cos(b) * R, R + Math.sin(b) * R, s * 1.02], 0.1, 0.12, 0x876d52); } for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; m.beam('timber', [x, R, s * 1.02], [x + Math.cos(a) * R, R + Math.sin(a) * R, s * 1.02], 0.07, 0.07, oak); } } }
  const N = 8, S = 4, p = (i: number, j: number): V3 => { const a = (i / N) * Math.PI, k = j / S, sag = 1 - 0.05 * Math.sin(k * S * Math.PI) ** 2, out = (k - 0.5) * 4.3 * (1 + 0.06 * Math.sin(a)); return [out, 1.62 + Math.sin(a) * 1.3 * sag, -Math.cos(a) * 0.98 * sag]; };
  for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) m.cloth('linen', [p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j)], tone(0xfff4dc, 0.9 + (j % 2) * 0.08));
}

// ---- the north docks ---------------------------------------------------------------------------------
function northDocks(y: PortYard) {
  const { m } = y, Q = LEVEL.quay, east = Math.PI / 2;
  // Customs House: three floors over an arcade, looking straight across the quay.
  m.at(17.6, -61, Q + 0.1, east - 0.24, () => {
    const h = house(m, 15, 10, { n: 41, floors: 3, front: 'arcade', wall: 'ashlar', tint: TINT.cream, roof: 'hip', dormers: 2, chimneys: 2, footing: 3, banner: true });
    y.sign('CUSTOMS HOUSE', 'All cargoes declared here', 0, 4.4, 5.25, 4.4); y.door(0, 0.4, h.door[1], { kind: 'hall', name: 'The Customs House', keeper: 'tallow', w: 14, d: 10 });
    y.door(-5.4, 0.4, 6.1, { kind: 'undercity', name: 'The Old Customs Vaults', w: 14, d: 11 });
    // the harbour bell on its gallows
    for (const x of [8.6, 10.6]) m.box('timber', 0.28, 4.4, 0.28, x, -0.1, 3.6, { tint: TINT.oak }); m.beam('timber', [8.3, 4.3, 3.6], [10.9, 4.3, 3.6], 0.3, 0.3, TINT.oak); m.lathe('metal', [[0.62, -1.25], [0.5, -1.05], [0.4, -0.45], [0.25, -0.1], [0, 0]], 9.6, 4.1, 3.6, 14, { tint: TINT.bronze });
  });
  m.at(-30.5, -161, 8.6, east, () => { const h = house(m, 13, 11, { n: 58, floors: 3, front: 'home', wall: 'rubble', tint: TINT.honey, roof: 'gable', footing: 7, oriel: false, dormers: 3 }); y.sign('THE SAIL LOFT', 'Canvas · Cordage · Flags', 2.6, 4.2, 5.7, 3.6); y.door(h.door[0], 0.2, h.door[1], { kind: 'shop', name: 'The Sail Loft', w: 12, d: 11 }); });
  foundry(y);
  m.at(-29.2, -274, 11.1, -east, () => { const h = house(m, 12, 10, { n: 73, floors: 2, front: 'home', wall: 'ashlar', roof: 'cross', footing: 8, banner: true }); y.sign('WHITE MOUNTAIN', 'Expedition office', -h.door[0] || 3.6, 3.6, 5.2, 3.6); y.door(h.door[0], 0.2, h.door[1], { kind: 'hall', name: 'White Mountain Expedition Office', keeper: 'bruni', w: 12, d: 10 }); });
  m.at(-3.2, -309, Q + 0.2, 1.1, () => { const h = house(m, 14, 10, { n: 88, floors: 2, front: 'arcade', wall: 'rubble', tint: TINT.aged, roof: 'gable', footing: 3, dormers: 2 }); y.sign('AURELLE SHIPWRIGHTS', 'Keels laid · Hulls mended', 0, 4.3, 5.25, 4.6); y.door(0, 0.4, h.door[1], { kind: 'smithy', name: 'Aurelle Shipwrights', keeper: 'shipwright', w: 14, d: 10 }); });
  // The building slip: a timber stage over the water, with a hull in frame and an empty cradle beside her.
  const yaw = Math.atan2(-20, 40); // along the quay
  m.at(28.6, -289.2, 0, yaw, () => {
    m.box('planks', 23, 0.3, 34, 0, Q - 0.25, 0, { tint: 0xcdb08a, solid: true }); for (const x of [-10.5, -5, 0, 5, 10.5]) for (const z of [-16, -10.5, -5, 0, 5, 10.5, 16]) m.beam('timber', [x, BED, z], [x, Q - 0.3, z], 0.42, 0.42, 0x8f7758, 8); for (const x of [-10.5, 0, 10.5]) m.beam('timber', [x, Q - 0.5, -17], [x, Q - 0.5, 17], 0.36, 0.4, 0x8f6f50);
    const ribs = Mason.model(m, 'Hull in frame', framedHull); y.place(ribs, 4.6, Q + 3.1, 0); m.solid(6, 6, 24, 4.6, Q, 0);
    for (let z = -11; z <= 11; z += 3.6) { m.box('timber', 1.4, 0.8, 0.6, 4.6, Q + 0.02, z, { tint: TINT.oak }); m.box('timber', 6, 0.36, 0.5, -5.6, Q + 0.02, z, { tint: TINT.oak }); for (const s of [-1, 1]) m.beam('timber', [-5.6 + s * 2.7, Q + 0.3, z], [-5.6 + s * 1.9, Q + 1.7, z], 0.28, 0.28, 0x9a7048); }
    for (const s of [-1, 1]) { const x = 4.6 + s * 5.2; for (let z = -11; z <= 11; z += 5.5) { m.box('timber', 0.24, 6, 0.24, x, Q, z, { tint: TINT.oak }); m.beam('timber', [x, Q + 5.4, z], [x - s * 1.4, Q + 5.4, z], 0.18, 0.18, TINT.oak); } m.box('planks', 1.3, 0.1, 24, x - s * 0.5, Q + 3.4, 0, { tint: 0xd0b48c }); }
    for (let i = 0; i < 5; i++) m.beam('planks', [-10 + (i % 3) * 0.5, Q + 0.2 + Math.floor(i / 3) * 0.32, 5], [-10 + (i % 3) * 0.5, Q + 0.2 + Math.floor(i / 3) * 0.32, 15], 0.42, 0.3, 0xd8b488);
  });
}
/** A bed of coals, dark over, alight between. */
function embers(m: Mason, x: number, y: number, z: number, w: number, d: number) {
  const r = seeded(x * 3 + w * 7 + z);
  m.box('glow', w * 0.9, 0.08, d * 0.85, x, y, z, { tint: 0xa83208 });
  m.small(170, () => { for (let i = 0; i < w * d * 42; i++) { const a = (r() - 0.5) * w, b = (r() - 0.5) * d, s = 0.09 + r() * 0.09, k = 1 - Math.max(Math.abs(a / w), Math.abs(b / d)) * 1.7; m.box(r() < 0.16 ? 'glow' : 'plain', s * 1.4, s, s * 1.1, x + a, y + 0.02 + Math.max(0, k) * 0.16 * r(), z + b, { tint: r() < 0.5 ? 0x231d1c : 0x3a2a24, yaw: r() * 3 }); } });
}
function foundry(y: PortYard) {
  const { m } = y, [fu, fv] = toLocal(...AURELLE.forge), g = 10.6;
  m.at(-45.6, -302, g, Math.PI / 2, () => {
    const w = 17, d = 11.5; m.box('rubble', w + 0.3, 9, d + 0.3, 0, -8.6, 0, { tint: TINT.aged, foot: TINT.shade });
    m.wall('rubble', w, 6.2, 0.8, 0, 0.3, d / 2 - 0.4, [{ x: -5, w: 3.6, spring: 2.2, trim: 0.36 }, { x: 0, w: 3.6, spring: 2.2, trim: 0.36 }, { x: 5, w: 3.6, spring: 2.2, trim: 0.36 }], { tint: TINT.honey, foot: TINT.shade, trimTint: TINT.cream, solid: true });
    m.box('rubble', w, 6.2, d - 4.8, 0, 0.3, -2.4, { tint: 0xb8a486, solid: true }); for (const s of [-1, 1]) m.box('rubble', 0.8, 6.2, 4, s * (w / 2 - 0.4), 0.3, d / 2 - 2.6, { tint: TINT.honey }); m.box('timber', w, 0.3, d, 0, 6.4, 0, { tint: TINT.dark });
    m.box('plain', 3.4, 1.1, 0.4, 0, 1.3, 1.1, { tint: 0x2b211a }); m.lamp(0, 1.8, 1.9, 6); embers(m, 0, 1.3, 1.55, 2.4, 0.5); m.box('ashlar', 4.4, 1, 1.4, 0, 0.3, 1.7, { tint: TINT.shade }); m.decal('plank', 1.2, 2.2, -5, 0.35, 1.03); 
    m.gable(w, d, 5, 0, 6.6, 0, { wall: 'rubble', wallTint: TINT.honey, coping: true, tint: TINT.slateDark }); chimney(m, 0, 8, -3.2, 9, 3, 0xb8a68a); chimney(m, -6, 8, -1, 5.4, 1, 0xb8a68a);
    // Its two ends: a tall window each side of a buttress, soot over them, and what leans there.
    for (const s of [-1, 1]) m.at(s * (w / 2 + 0.02), -1.2, 0, (s * Math.PI) / 2, () => {
      for (const x of [-3, 2.6]) { m.decal('gothic', 1.5, 3, x, 1.5, 0.05); m.archTrim('ashlar', x, 1.5, 0.02, 1.5, 2.2, 0.26, 1, 'round', TINT.cream); m.box('ashlar', 2, 0.18, 0.34, x, 1.3, 0.1, { tint: TINT.cream }); m.box('rubble', 1.7, 0.06, 0.03, x, 4.9, 0.02, { tint: 0x5a5048 }); }
      m.box('rubble', 1, 5.4, 0.8, -0.2, -0.6, 0.35, { tint: TINT.honey, foot: TINT.shade, batter: 0.25 }); m.box('ashlar', 1.15, 0.2, 0.95, -0.2, 4.75, 0.3, { tint: TINT.cream });
      for (let i = 0; i < 7; i++) m.beam('metal', [0.9 + i * 0.13, -0.3, 0.9], [0.95 + i * 0.12, 2.3 + (i % 3) * 0.35, 0.1], 0.06, 0.06, i % 2 ? 0x6a4a38 : TINT.iron);
      m.beam('timber', [-4.6, 2.9, 0.2], [-1.4, 2.9, 0.2], 0.09, 0.09, TINT.dark); for (let i = 0; i < 6; i++) { const x = -4.4 + i * 0.52, l = 0.9 + (i % 3) * 0.5; for (let k = 0; k < l / 0.16; k++) m.beam('metal', [x + (k % 2 ? 0.04 : 0), 2.86 - k * 0.16, 0.2 + (k % 2 ? 0 : 0.04)], [x - (k % 2 ? 0.04 : 0), 2.68 - k * 0.16, 0.2 - (k % 2 ? 0 : 0.04)], 0.07, 0.03, 0x5b4438); }
    });
    y.sign('FORGEWATER FOUNDRY', 'Anchors · Chain · Fine steel', 0, 5.2, d / 2 + 0.2, 4.4); for (const x of [-2.5, 2.5]) wallLantern(m, x, 3.8, d / 2, 0.9);
    y.door(-5, 0.4, d / 2 + 1, { kind: 'smithy', name: 'Forgewater Foundry', keeper: 'ragna', w: 16, d: 11 });
  });
  // The forge that works in the open: hearth, hood, anvil on its block, quenching trough.
  m.at(fu - 5.4, fv, g, 0.3, () => {
    m.box('ashlar', 2, 1, 1.5, 0, 0, -1.6, { tint: TINT.shade, solid: true }); m.lamp(0, 1.4, -1.6, 2.5); embers(m, 0, 1, -1.6, 1.4, 1); for (const x of [-0.9, 0.9]) m.box('timber', 0.14, 2.6, 0.14, x, 0, -0.95, { tint: TINT.dark }); m.box('metal', 2.2, 1.1, 1.7, 0, 2.5, -1.6, { tint: 0x5a4a3c, batter: 0.6 }); m.box('metal', 0.7, 2.6, 0.5, 0, 3.6, -1.6, { tint: 0x4a3e34 });
    m.cyl('timber', 0.36, 0.34, 0.62, 0.6, 0, 0.5, 9, { tint: TINT.oak }); m.box('metal', 0.3, 0.12, 0.42, 0.6, 0.62, 0.5, { tint: 0x55585c }); m.box('metal', 0.95, 0.2, 0.3, 0.6, 0.74, 0.5, { tint: 0x6d7176 }); m.beam('metal', [1.05, 0.84, 0.5], [1.45, 0.88, 0.5], 0.14, 0.12, 0x6d7176, 6);
    m.box('planks', 1.6, 0.55, 0.6, -1.5, 0, 0.4, { tint: TINT.oak }); m.box('water', 1.4, 0.02, 0.44, -1.5, 0.5, 0.4, { tint: TINT.water }); barrel(m, -2.2, 0, -0.9); for (let i = 0; i < 5; i++) m.beam('metal', [2 + i * 0.12, 0, -1.4], [2.2 + i * 0.1, 2, -1.8], 0.05, 0.05, 0x5a5d62);
  });
}

// ---- cranes, ships and goods --------------------------------------------------------------------------
function cranes(y: PortYard) {
  const { m } = y, Q = LEVEL.quay;
  // Each city crane stands on its own bastion, built out from the quay.
  for (const [u, v, k, yaw, load] of [[43, -74, 1.12, 0.32, 'sling'], [28.8, -114, 0.9, -0.1, 'barrels']] as const) m.at(u, v, 0, 0.26, () => {
    m.box('ashlar', 15, Q + 0.9 - BED, 11.5, 0, BED, 0, { tint: TINT.cream, foot: DEEP, solid: true, batter: 0.15 }); m.box('ashlar', 15.2, 0.3, 11.7, 0, Q + 0.75, 0, { tint: TINT.pale }); m.box('ashlar', 15.6, SEA + 0.5 - BED, 12.1, 0, BED, 0, { tint: WET, foot: DEEP });
    for (const z of [-3.4, 3.4]) m.at(7.45, z, 0, Math.PI / 2, () => { niche(m, 0, -0.9, 0.1, 2.6, 1.4, 0.4, 0x5a5340); });
    m.at(-7.5, 0, Q, -Math.PI / 2, () => { for (let i = 0; i < 5; i++) m.box('ashlar', 3, 0.2 * (i + 1), 0.36, 0, 0, 1.8 - i * 0.36, { tint: TINT.pale }); m.ramp([0, 0, 2], [0, 1.02, 0], 3); });
    m.at(-0.5, 0, Q + 1.05, yaw, () => treadCrane(y, k, load)); ropeCoil(m, 5.8, Q + 1.05, 4.2, 1.2); crate(m, -5.6, Q + 1.05, 4.5, 1); crate(m, -4.5, Q + 1.05, 4.7, 0.9, 0.3);
  });
  // Two more on the Bonded Pier.
  onPier(m, 166, 12.4, () => treadCrane(y, 0.95, 'barrels'), -Math.PI / 2 + 0.5, LEVEL.pier + 0.05);
  onPier(m, 297, 6.5, () => treadCrane(y, 1.02, 'sling'), -2.15, LEVEL.pier + 0.05);
}
function shipping(y: PortYard) {
  // Ships of a kind share their draws; each rides the swell by itself.
  type Craft = [u: number, v: number, yaw: number, size?: number];
  const { m } = y, M = new THREE.Matrix4(), at = new THREE.Vector3(), turn = new THREE.Quaternion(), tilt = new THREE.Euler(0, 0, 0, 'YXZ'), size = new THREE.Vector3();
  const fleet = (model: ReturnType<typeof Mason.model>, craft: readonly Craft[], o: { bob?: number; solid?: [number, number, number]; roll?: number } = {}) => {
    const bob = o.bob ?? 0.1, sets = (model.children as THREE.Mesh[]).map((part) => {
      const set = new THREE.InstancedMesh(part.geometry, part.material, craft.length);
      set.name = part.name + ' in ' + model.name; set.castShadow = part.castShadow; set.receiveShadow = part.receiveShadow; set.renderOrder = part.renderOrder; set.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.root.add(set); return set;
    });
    const ride = (t: number) => {
      craft.forEach(([u, v, yaw, k = 1], i) => {
        const p = u * 0.31 + v * 0.17;
        M.compose(at.set(u, SEA - 0.25 + Math.sin(t * 0.8 + p) * bob, v), turn.setFromEuler(tilt.set(Math.sin(t * 0.5 + p * 2) * bob * 0.06, yaw, Math.sin(t * 0.6 + p) * 0.016 + (o.roll ?? 0))), size.setScalar(k));
        for (const set of sets) set.setMatrixAt(i, M);
      });
      for (const set of sets) set.instanceMatrix.needsUpdate = true;
    };
    ride(0); for (const set of sets) { set.computeBoundingSphere(); set.boundingSphere!.radius += 1; }
    y.moving.push(ride);
    if (o.solid) for (const [u, v, yaw] of craft) CRAFT.add(m.solid(o.solid[0], o.solid[1], o.solid[2], u, -3.5, v, yaw).handle);
  };
  const moored = Mason.model(m, 'Galleon', (n) => galleon(n, false)), brown = Mason.model(m, 'Galleon', (n) => galleon(n, false, 'brown')), sailing = Mason.model(m, 'Galleon under sail', (n) => galleon(n, true)), far = Mason.model(m, 'Schooner', schooner), boat = Mason.model(m, 'Lugger', (n) => lugger(n, false)), under = Mason.model(m, 'Lugger under sail', (n) => lugger(n, true));
  // Alongside the pier's outer length, the north docks, and in the stream.
  const tall: [number, number, number, boolean][] = [];
  { const q = pointOn(PIER_LINE, 262, PIER_HALF + 13.2); tall.push([q.at[0], q.at[1], q.yaw - Math.PI / 2 + Math.PI, true]); }
  { const q = pointOn(PIER_LINE, 46, PIER_HALF + 12.4); tall.push([q.at[0], q.at[1], q.yaw - Math.PI / 2 + Math.PI, false]); }
  tall.push([26, -226, 0.06, true], [31, -176, -0.02, false], [58, -318, 0.55, false]);
  for (const kind of [true, false]) fleet(kind ? moored : brown, tall.filter((c) => c[3] === kind).map(([u, v, yaw]): Craft => [u, v, yaw]), { solid: [8.4, 8, 32] });
  fleet(sailing, [[465, -361, -1.36]], { bob: 0.25, solid: [8.4, 8, 32], roll: 0.03 });
  fleet(far, [[470, -760, -1.1, 1.25], [760, -520, 1.9, 1], [980, -300, -0.7, 1.1], [640, 40, 2.6, 1], [900, -900, 1.2, 1.2], [1150, -620, -1.6, 1.2]], { bob: 0.25, roll: 0.07 });
  fleet(under, [[92, -20, 0.6], [226, -30, 1.9], [250, 30, -0.9], [500, -210, 2.2], [452, -228, -1.4]], { roll: 0.05, solid: [2.7, 3.4, 8.2] });
  fleet(boat, [[54, -52, 0.3], [47, -92, 0.2], [20, -152, 0], [9, -256, 0.1], [86, -4, 0.8]], { solid: [2.7, 3.4, 8.2] });
}
function goods(y: PortYard) {
  const { m } = y, r = seeded(64);
  const heap = (n: number) => { const k = n % 5; if (k === 0) { crate(m, 0, 0, 0, 1, r()); crate(m, 1.15, 0, 0.1, 0.9, r()); crate(m, 0.5, 0.9, 0, 0.85, r()); barrel(m, -1.1, 0, 0.2); } else if (k === 1) { for (const [x, z] of [[0, 0], [0.86, 0.1], [0.4, 0.78]]) barrel(m, x, 0, z); ropeCoil(m, -1.1, 0, 0.3, 1.1); } else if (k === 2) { for (const [x, h, z] of [[0, 0, 0], [0.8, 0, 0.1], [0.4, 0.55, 0], [-0.7, 0, 0.3]]) sack(m, x, h, z, 1.1); basket(m, 1.7, 0, 0.3, 1.1, 0xe8862a); } else if (k === 3) { for (let i = 0; i < 5; i++) m.beam('planks', [-1.8, 0.15 + Math.floor(i / 3) * 0.26, (i % 3) * 0.36], [1.8, 0.15 + Math.floor(i / 3) * 0.26, (i % 3) * 0.36], 0.34, 0.24, 0xd8b488); } else { crate(m, 0, 0, 0, 1.1, r()); basket(m, 1.1, 0, 0.1, 1.2, 0x9fb4bd); basket(m, 1.9, 0, 0.4, 1, 0x9fb4bd); ropeCoil(m, -1.2, 0, 0.2); } };
  let n = 0;
  for (let s = 20; s < 385; s += 11 + r() * 5) { const q = pointOn(CITY_QUAY, s, 1.6), [u, v] = q.at; if (v < -338 || v > -30 || Math.abs(v + 74) < 10 || Math.abs(v + 114) < 10 || Math.abs(v + 296) < 20) continue; m.at(u, v, LEVEL.quay + 0.04, q.yaw + Math.PI, () => heap(n++)); }
  for (let s = 14; s < PIER_LEN; s += 8 + r() * 5) if (Math.abs(s - 162) > 10 && Math.abs(s - 295) > 9) onPier(m, s, 15.5 + r() * 2, () => heap(n++), 0, LEVEL.pier + 0.05);
  for (let s = 24; s < 255; s += 19) onPier(m, s, 5.4, () => lampPost(m, 0, 0, 0));
}

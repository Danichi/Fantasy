import { CRAFT } from '../../../sail/shore';
import * as THREE from 'three';
import { AURELLE, BASIN_QUAY, BRIDGE_SPAN, LADDERS, LEVEL, localGround, toLocal, type P2 } from '../../portCity';
import { buildShip } from '../../cityKit';
import type { PortYard } from './context';
import type { Cloth } from './atlas';
import { Mason, TINT, mix, tone, type Colour, type Mat, type V3 } from './mason';
import { barrel, basket, bench, bush, chimney, crate, dormer, frontDoor, house, ivy, lantern, oriel, planter, ropeCoil, seeded, stall, table, tree, wallLantern, window } from './parts';
import { levelQuays } from './paving';
import { boat, boulder, heap, lashing, netDrape, oar, post, pot } from './basin-craft';

// Netters' Basin: Wisteria Quay and its taverns, the three-arched bridge at the
// harbour mouth, the fish market, and the timber docks where the boats lie.

const SEA = -1.2, Q = LEVEL.quay, EAST = Math.PI / 2, NORTH = Math.PI, WEST = -Math.PI / 2;

export function buildBasin(y: PortYard) {
  quayWalls(y);
  bridge(y);
  tavernRow(y);
  southSide(y);
  jetties(y);
  moorings(y);
  netYard(y);
  underwater(y.m);
  wreck(y);
  const reach = 'Netters’ Reach';
  y.fish(reach, 'harbour', 93, 1.45, 127.5, 91, 118);
  y.fish(reach, 'harbour', 48, 1.45, 108, 56, 108);
  y.fish(reach, 'harbour', 112, 1.45, 117, 104, 113);
  y.fish(reach, 'harbour', 62, 1.9, 149, 63, 139);
}

// ---- the quay ---------------------------------------------------------------------------------
/** The basin's edge with the water on the frame's +z side: reversed so each run goes east bank to west. */
const EDGE: P2[] = BASIN_QUAY.map(([u, v], i, l): P2 => {
  // The ground falls away over the last two metres of the plan's shoreline: the wall stands clear of that slope.
  const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], k = Math.hypot(b[0] - a[0], b[1] - a[1]), out = i === 0 || i === l.length - 1 ? 1 : 2.5;
  return [u + ((b[1] - a[1]) / k) * out, v - ((b[0] - a[0]) / k) * out];
}).reverse();
/** Height of the coping along the quay: it climbs to the bridge at both ends. */
/** Is a point out over the water, inside the ring of the quay wall? */
function afloat(u: number, v: number) {
  let inside = false; for (let i = 0, j = EDGE.length - 1; i < EDGE.length; j = i++) { const [a, b] = EDGE[i], [c, d] = EDGE[j]; if (b > v !== d > v && u < ((c - a) * (v - b)) / (d - b) + a) inside = !inside; }
  return inside;
}
function copingAt(u: number, v: number) {
  const d = Math.min(Math.hypot(u - 80, v - 38), Math.hypot(u - 128, v - 40));
  return Q + 0.06 + 2.5 * Math.max(0, 1 - d / 26) ** 1.3;
}
function quayWalls(y: PortYard) {
  const { m } = y, W = 6.3, level = levelQuays();
  // Fine points along the edge, with an inward (landward) normal at each.
  const pts: { p: P2; h: number }[] = [];
  for (let i = 1; i < EDGE.length; i++) { const a = EDGE[i - 1], b = EDGE[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5)); for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = k / n, p: P2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; pts.push({ p, h: copingAt(...p) }); } }
  const nor = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(pts.length - 1, i + 1)].p, l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] as P2; });
  const out = nor.map((n) => [-n[0], -n[1]] as P2); // toward the water is -n; check below keeps the sense honest
  const mid = pts[pts.length >> 1], toWater = Math.sign((90 - mid.p[0]) * nor[pts.length >> 1][0] + (90 - mid.p[1]) * nor[pts.length >> 1][1]);
  const land = toWater > 0 ? out : nor;
  const slab = pts.map((q, i) => { const e: P2 = [q.p[0] + land[i][0] * W, q.p[1] + land[i][1] * W]; return { e, h: Math.max(q.h, level(...e, localGround(...e)) + 0.05) }; });
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], A = slab[i - 1], B = slab[i], la = land[i - 1], lb = land[i], at = (p: P2, l: P2, d: number, h: number): V3 => [p[0] + l[0] * d, h, p[1] + l[1] * d];
    const up = (q: V3[]) => { const s = (q[1][0] - q[0][0]) * (q[2][2] - q[0][2]) - (q[1][2] - q[0][2]) * (q[2][0] - q[0][0]); return s < 0 ? q : [...q].reverse(); };
    // Flagged apron, then a proud coping course along the edge.
    m.face('paving', up([at(a.p, la, 0.7, a.h - 0.02), at(b.p, lb, 0.7, b.h - 0.02), [B.e[0], B.h, B.e[1]], [A.e[0], A.h, A.e[1]]]), 0xffffff);
    m.face('ashlar', up([at(a.p, la, -0.12, a.h + 0.1), at(b.p, lb, -0.12, b.h + 0.1), at(b.p, lb, 0.75, b.h + 0.1), at(a.p, la, 0.75, a.h + 0.1)]), i % 2 ? 0xf7ecd4 : 0xe6d8bc);
    const len = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]), yaw = Math.atan2(-(b.p[1] - a.p[1]), b.p[0] - a.p[0]), flip = toWaterSide(a.p, b.p);
    // The wall face: pale above, weedy at the tide line, dark below.
    const wet = 0x8a8c68, dry = 0xf2e6cc, water = (lo: number, hi0: number, hi1: number, c: Colour[]) => { const q: V3[] = [at(a.p, la, 0, lo), at(b.p, lb, 0, lo), at(b.p, lb, 0, hi1), at(a.p, la, 0, hi0)]; m.face('ashlar', flip ? q : [q[1], q[0], q[3], q[2]], flip ? c : [c[1], c[0], c[3], c[2]]); };
    water(-4.6, -1.35, -1.35, [0x3c4a3c, 0x3c4a3c, 0x59633f, 0x59633f]); water(-1.35, -0.45, -0.45, [0x59633f, 0x59633f, wet, wet]); water(-0.45, a.h - 0.22, b.h - 0.22, [mix(wet, dry, 0.5), mix(wet, dry, 0.5), dry, dry]);
    const cq: V3[] = [at(a.p, la, -0.12, a.h - 0.24), at(b.p, lb, -0.12, b.h - 0.24), at(b.p, lb, -0.12, b.h + 0.1), at(a.p, la, -0.12, a.h + 0.1)]; m.face('ashlar', flip ? cq : [cq[1], cq[0], cq[3], cq[2]], 0xe9dcc0);
    m.at((a.p[0] + b.p[0]) / 2 + la[0] * W * 0.5, (a.p[1] + b.p[1]) / 2 + la[1] * W * 0.5, 0, yaw, () => m.solid(len + 0.4, 6, W + 0.2, 0, Math.min(a.h, b.h) - 6, 0));
    // Rings and weed on the face (frame: +z out over the water).
    const r = seeded(i * 17 + 3);
    m.at((a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2, 0, yaw + (toWaterSide(a.p, b.p) ? 0 : Math.PI), () => {
      if (i % 3 === 1) ring(m, 0, 0.75, 0.1);
      if (r() < 0.3 && a.h < 2.2) for (let k = 0; k < 4; k++) { const f = 0.7 + r() * 0.9; m.leaves('ivy', 1.1 + r() * 0.5, f, (k - 1.5) * 0.75 + r() * 0.3, Q + 0.2 - f, 0.16 + r() * 0.12, (r() - 0.5) * 0.7, tone(0xf0ffc8, 0.85 + r() * 0.2), 0.12); }
    });
  }
  // Mooring posts standing in the water against the wall, roped along.
  let last: V3 | null = null, s = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    s += Math.hypot(pts[i].p[0] - pts[i - 1].p[0], pts[i].p[1] - pts[i - 1].p[1]);
    if (s < 8.5) continue;
    s = 0;
    const [u, v] = pts[i].p, l = land[i], p: V3 = [u - l[0] * 0.42, Q, v - l[1] * 0.42];
    if (pts[i].h > 2.4 || nearStair(u, v)) { last = null; continue; }
    post(m, p[0], Q, p[2], 1.05, 0.24, 6);
    if (last) m.rope([last[0], Q + 0.7, last[2]], [p[0], Q + 0.7, p[2]], 1.05, 0.055, TINT.rope, 8);
    last = p;
  }
  for (const st of STAIRS) waterStair(m, st);
  for (const [, wet] of LADDERS) { const [u, v] = toLocal(...wet); if (v > 40 && u > 20) ladder(m, u, v); }
  // The abutments at the bridge's two ends.
  for (const [u, w] of [[76.6, 7.4], [131.4, 8]] as const) m.box('ashlar', w, 11.6, 21.5, u, -7, 29.6, { tint: TINT.cream, foot: 0x6f7356, solid: true });
  for (const [u, w] of [[76.6, 7.4], [131.4, 8]] as const) for (const v of [21.7, 37.5]) m.box('paving', w, 0.12, 5.6, u, 4.6, v, { tint: 0xffffff });
}
/** Is the water on the +z side when +x runs from a to b? */
const toWaterSide = (a: P2, b: P2) => { const dx = b[0] - a[0], dz = b[1] - a[1], cx = 88 - (a[0] + b[0]) / 2, cz = 92 - (a[1] + b[1]) / 2; return -dz * cx + dx * cz > 0; };
function ring(m: Mason, x: number, yy: number, z: number, r = 0.24) {
  m.box('metal', 0.16, 0.2, 0.1, x, yy + r, z - 0.06, { tint: 0x4a4038 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, b = ((i + 1) / 12) * Math.PI * 2; m.beam('metal', [x + Math.cos(a) * r, yy + Math.sin(a) * r, z + 0.06], [x + Math.cos(b) * r, yy + Math.sin(b) * r, z + 0.06], 0.055, 0.055, 0x5a4c40, 5); }
}
/** Stone stairs down the face of the quay: foot of the flight at the far end. [u, v, yaw with +x along the descent, +z over the water] */
const STAIRS: { u: number; v: number; yaw: number }[] = [
  { u: 36, v: 88, yaw: Math.atan2(24, 2) }, // on Wisteria Quay, falling north toward the bridge
  { u: 84, v: 149.2, yaw: Math.atan2(-2, -26) }, // by the fish market
  { u: 137.4, v: 104, yaw: Math.atan2(-26, -4) },
];
const nearStair = (u: number, v: number) => STAIRS.some((s) => Math.hypot(s.u - u, s.v - v) < 5.5);
function waterStair(m: Mason, s: { u: number; v: number; yaw: number }) {
  m.at(s.u, s.v, 0, s.yaw, () => {
    const n = 11, rise = (Q + 0.1 + 1.55) / n, go = 0.42, w = 2.3, dir = 1;
    for (let i = 0; i < n; i++) { const top = Q + 0.1 - i * rise, x = dir * (-2.2 + i * go), c = mix(0xeadfc6, 0x7a7f58, Math.max(0, (i - 4) / 6)); m.box('ashlar', go + 0.04, top + 5, w, x, -5, w / 2, { tint: c, foot: 0x46503c, skip: 'YZ' }); m.box('ashlar', go + 0.1, 0.07, w + 0.08, x + 0.03, top - 0.05, w / 2, { tint: tone(c, 1.05), skip: 'Z' }); }
    m.box('ashlar', 2.6, Q + 5.1, w, -3.7, -5, w / 2, { tint: 0xe3d6ba, foot: 0x46503c });
    m.solid(2.6, 6, w, -3.7, Q + 0.1 - 6, w / 2);
    m.ramp([-2.4, Q + 0.1, w / 2], [-2.4 + n * go, -1.5, w / 2], w);
    for (const [x, yy] of [[-2.3, Q], [0.2, Q - 0.5]] as const) post(m, x, yy, w + 0.22, 1.2, 0.2, 6, true);
    m.rope([-2.3, Q + 0.75, w + 0.22], [0.2, Q + 0.25, w + 0.22], 0.25, 0.05);
    m.at(-3.7, w, 0, 0, () => { ivy(m, 1.6, 1.6, 0.4, 0, 0); for (let k = 0; k < 4; k++) m.leaves('ivy', 1.4, 1, -1 + k * 0.7, Q - 0.55, 0.12, 0.2 * (k - 1.5), TINT.leaf, 0.35); });
  });
}
function ladder(m: Mason, u: number, v: number) {
  // Lean it on the nearest stretch of wall.
  let best = Infinity, yaw = 0, pu = u, pv = v;
  for (let i = 1; i < EDGE.length; i++) { const a = EDGE[i - 1], b = EDGE[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((u - a[0]) * dx + (v - a[1]) * dz) / (dx * dx + dz * dz))), q: P2 = [a[0] + dx * t, a[1] + dz * t], d = Math.hypot(u - q[0], v - q[1]); if (d < best) { best = d; [pu, pv] = q; yaw = Math.atan2(-dz, dx) + (toWaterSide(a, b) ? 0 : Math.PI); } }
  m.at(pu, pv, 0, yaw, () => { for (const s of [-0.34, 0.34]) m.beam('timber', [s * 1.12, -2.6, 0.75], [s, Q + 0.55, 0.16], 0.1, 0.12, 0xebc599); for (let i = 0; i < 9; i++) { const t = i / 8.6, yy = -2.4 + t * 4.6, z = 0.72 - t * 0.52; m.beam('timber', [-0.4, yy, z], [0.4, yy, z], 0.08, 0.06, yy < -0.6 ? 0x6b6a50 : 0xd8b085); } });
}

// ---- the bridge -----------------------------------------------------------------------------------
function bridge(y: PortYard) {
  const { m } = y, { a, b, half } = BRIDGE_SPAN, cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2, yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), HALF = 31.5;
  const deck = (x: number) => 5.02 + 1.75 * Math.cos((Math.min(1, Math.abs(x) / HALF) * Math.PI) / 2) ** 1.5;
  const arches = [{ x: -15.6, r: 5.7 }, { x: 0, r: 6.3 }, { x: 15.6, r: 5.7 }], spring = -0.55, base = -7.4;
  const under = (x: number) => { for (const q of arches) { const d = Math.abs(x - q.x); if (d < q.r) return spring + Math.sqrt(q.r * q.r - d * d) * 0.97; } return base; };
  const cut = arches.flatMap((q) => [q.x - q.r, q.x + q.r]), xs = [...new Set([...Array.from({ length: 64 }, (_, i) => -HALF + (i / 63) * HALF * 2), ...cut, ...arches.flatMap((q) => Array.from({ length: 17 }, (_, i) => q.x - Math.cos((i / 16) * Math.PI) * q.r))])].sort((p, q) => p - q).filter((x, i, l) => !i || x - l[i - 1] > 1e-4);
  m.at(cx, cz, 0, yaw, () => {
    const stone = 0xfff3dc, low = 0x7d8060;
    for (let i = 1; i < xs.length; i++) {
      const x0 = xs[i - 1], x1 = xs[i], open = arches.find((q) => Math.abs((x0 + x1) / 2 - q.x) < q.r), u0 = open ? (Math.abs(x0 - open.x) >= open.r - 1e-4 ? spring : under(x0)) : base, u1 = open ? (Math.abs(x1 - open.x) >= open.r - 1e-4 ? spring : under(x1)) : base, d0 = deck(x0), d1 = deck(x1), c = (h: number) => mix(low, stone, Math.max(0, Math.min(1, (h + 1.4) / 2.2)));
      for (const s of [1, -1]) {
        const z = s * half, at = (x: number, h: number): V3 => [x, h, z], q = [at(x0, u0), at(x1, u1), at(x1, d1), at(x0, d0)], col = [c(u0), c(u1), stone, stone];
        m.face('rubble', s > 0 ? q : [q[1], q[0], q[3], q[2]], s > 0 ? col : [col[1], col[0], col[3], col[2]]);
        // String course and parapet, both following the hump.
        const band = (lo: number, hi: number, zz: number, t: Colour) => { const e: V3[] = [[x0, d0 + lo, zz], [x1, d1 + lo, zz], [x1, d1 + hi, zz], [x0, d0 + hi, zz]]; m.face('ashlar', s > 0 ? e : [e[1], e[0], e[3], e[2]], t); };
        band(-0.16, 0.12, s * (half + 0.16), 0xf6ead0); band(0.12, 1.08, s * (half + 0.02), stone); band(1.02, 1.22, s * (half + 0.12), TINT.pale);
        const flat = (h: number, z0: number, z1: number, t: Colour, up = true) => { const e: V3[] = [[x0, d0 + h, Math.max(z0, z1)], [x1, d1 + h, Math.max(z0, z1)], [x1, d1 + h, Math.min(z0, z1)], [x0, d0 + h, Math.min(z0, z1)]]; m.face('ashlar', up ? e : [...e].reverse(), t); };
        flat(1.22, s * (half + 0.12), s * (half - 0.5), TINT.pale); flat(0.12, s * (half + 0.16), s * half, 0xf6ead0); flat(-0.16, s * (half + 0.16), s * half, tone(stone, 0.7), false);
        const inn: V3[] = [[x0, d0, s * (half - 0.42)], [x1, d1, s * (half - 0.42)], [x1, d1 + 1.22, s * (half - 0.42)], [x0, d0 + 1.22, s * (half - 0.42)]]; m.face('ashlar', s < 0 ? inn : [inn[1], inn[0], inn[3], inn[2]], tone(stone, 0.95));
      }
      m.face('paving', [[x0, d0, half - 0.4], [x1, d1, half - 0.4], [x1, d1, -half + 0.4], [x0, d0, -half + 0.4]], 0xffffff);
      if (open) m.face('rubble', [[x0, u0, -half], [x1, u1, -half], [x1, u1, half], [x0, u0, half]], [tone(c(u0), 0.72), tone(c(u1), 0.72), tone(c(u1), 0.72), tone(c(u0), 0.72)]);
      else for (const e of [x0, x1]) if (cut.some((k) => Math.abs(k - e) < 1e-3)) { const right = cut.findIndex((k) => Math.abs(k - e) < 1e-3) % 2 === 0; const q: V3[] = [[e, base, half], [e, base, -half], [e, spring, -half], [e, spring, half]]; m.face('rubble', right ? q : [...q].reverse(), [0x4c5644, 0x4c5644, 0x8d8c6c, 0x8d8c6c]); }
    }
    for (const q of arches) for (const s of [1, -1]) m.archTrim('ashlar', q.x, base, s * half, q.r * 2, spring - base, 0.75, s, 'round', TINT.pale, 22, 0.1);
    // Boat-shaped piers splitting the tide, capped with stepped stone.
    for (const x of [-7.95, 7.95, -21.7, 21.7]) for (const s of [1, -1]) {
      const w = Math.abs(x) < 10 ? 1.95 : 1.1, z0 = s * (half - 0.1), tip = s * (half + 2.1);
      m.prism('ashlar', [[x - w, z0], [x + w, z0], [x + w * 0.85, z0 + s * 1.1], [x, tip], [x - w * 0.85, z0 + s * 1.1]], base, 0.9, { tint: 0xefe2c6, foot: 0x4c5644 });
      m.prism('ashlar', [[x - w - 0.12, z0], [x + w + 0.12, z0], [x + w * 0.9, z0 + s * 1.25], [x, tip + s * 0.2], [x - w * 0.9, z0 + s * 1.25]], 0.9, 1.18, { tint: TINT.pale });
      const o: V3[] = [[x - w, 1.18, z0], [x - w * 0.85, 1.18, z0 + s * 1.1], [x, 1.18, tip], [x + w * 0.85, 1.18, z0 + s * 1.1], [x + w, 1.18, z0]], top: V3 = [x, 2.7, z0];
      for (let i = 1; i < o.length; i++) m.face('ashlar', s > 0 ? [o[i - 1], o[i], top] : [o[i], o[i - 1], top], 0xe8dabc);
      if (Math.abs(x) < 10) m.box('ashlar', w * 1.1, deck(x) - 2 + 1.3, 0.3, x, 2, s * (half + 0.12), { tint: 0xf7ebd2, skip: 'Y' });
    }
    for (let i = -4; i <= 4; i++) for (const s of [1, -1]) { const x = i * 7.4; m.box('ashlar', 0.8, 1.5, 0.8, x, deck(x) - 0.05, s * (half - 0.1), { tint: TINT.cream }); m.box('ashlar', 0.96, 0.16, 0.96, x, deck(x) + 1.44, s * (half - 0.1), { tint: TINT.pale }); if (i % 2) lampOnPost(m, x, deck(x) + 1.6, s * (half - 0.1)); }
    // Walkable deck and solid parapets.
    const n = 14;
    for (let i = 0; i < n; i++) { const x0 = -HALF - 2 + (i / n) * (HALF * 2 + 4), x1 = -HALF - 2 + ((i + 1) / n) * (HALF * 2 + 4); m.ramp([x0, deck(x0), 0], [x1, deck(x1), 0], half * 2, 0.6); for (const s of [1, -1]) if (Math.abs((x0 + x1) / 2) < HALF) m.solid(x1 - x0, 1.6, 0.5, (x0 + x1) / 2, Math.min(deck(x0), deck(x1)), s * (half - 0.15)); }
    for (const q of [-7.95, 7.95, -26.5, 26.5]) m.solid(Math.abs(q) < 10 ? 3.6 : 9, 12, half * 2 + 1.5, q, -7.4, 0);
    // The toll turret: a squat drum on the harbour side of the western end.
    m.at(-21.4, -half - 1.35, 0, 0, () => {
      m.cyl('ashlar', 2.5, 2.3, 15.6, 0, -7.4, 0, 20, { tint: TINT.cream, foot: 0x5a6048, cap: false });
      m.lathe('ashlar', [[2.3, 0], [2.62, 0.3], [2.62, 0.62], [2.36, 0.7]], 0, 7.7, 0, 20, { tint: TINT.pale });
      m.lathe('ashlar', [[2.36, 0], [2.36, 0.85], [2.5, 0.95], [2.5, 1.12], [1.9, 1.15], [1.9, 0.2], [0, 0.35]], 0, 8.4, 0, 20, { tint: TINT.cream });
      for (const q of [0, 2, 4, 5]) m.at(0, 0, 0, (q / 6) * Math.PI * 2, () => m.decal('slit', 0.4, 1.1, 0, 5.9, 2.36));
      m.solid(4, 16, 4, 0, -7, 0);
    });
    m.at(-21.4, -half + 0.42, 0, 0, () => m.decal('arched', 1.1, 2.1, 0, deck(-21.4) + 0.02, 0.05));
    // A little stall and a pennon on the crown, as in the painting.
    m.at(11, half - 1.2, deck(11), NORTH, () => { for (const s of [-1, 1]) { m.box('timber', 0.1, 2.3, 0.1, s * 1.5, 0, 0.7, { tint: TINT.oak }); m.box('timber', 0.1, 2.6, 0.1, s * 1.5, 0, -0.5, { tint: TINT.oak }); } m.awning('canvas', 3.4, 1.7, 0, 2.7, -0.65, { drop: 0.4 }); basket(m, -0.7, 0, 0, 0.9, 0xe8862a); basket(m, 0.3, 0, 0.1, 0.9, 0x9fb4bd); });
  });
}
function lampOnPost(m: Mason, x: number, yy: number, z: number) { m.beam('metal', [x, yy, z], [x, yy + 1, z], 0.08, 0.08, TINT.iron, 6); lantern(m, x, yy + 1.75, z, 0.85); }

// ---- the taverns ---------------------------------------------------------------------------------------
interface Bay { x: number; w: number; spring: number; kind?: 'round' | 'flat' | 'segment' }
interface Tavern {
  /** width along the quay, depth, wall-top height above the frame */ w: number; d: number; H: number;
  /** ground-storey height */ g: number;
  bays: Bay[]; wall?: Mat; tint?: Colour; room?: number; floor?: number; n: number; foot?: number;
}
/** The shell of a tavern: open bays into a shallow lantern-lit room, solid house above and behind. */
function shell(m: Mason, o: Tavern) {
  const { w, d, H, g, n } = o, wall = o.wall ?? 'ashlar', tint = o.tint ?? TINT.cream, room = o.room ?? 3.6, fl = o.floor ?? 0.36, zf = d / 2, th = 0.62, r = seeded(n), low = tone(tint, 0.82), foot = o.foot ?? 1;
  m.wall(wall, w, g, th, 0, 0, zf - th / 2, o.bays.map((b) => ({ ...b, sill: 0, trim: b.kind === 'flat' ? 0 : 0.36 })), { tint, foot: low, trimTint: TINT.pale, seg: 14, solid: true, top: false });
  const back = d - th - room; // solid part behind the room
  m.box(wall, w, g + foot, back, 0, -foot, -d / 2 + back / 2, { tint, foot: low, skip: 'yY', solid: true });
  for (const s of [-1, 1]) m.box(wall, 0.5, g, room, s * (w / 2 - 0.25), 0, zf - th - room / 2, { tint, foot: low, skip: 'yYzZ', solid: true });
  m.box(wall, w, H - g, d, 0, g, 0, { tint, skip: 'Yy', solid: true });
  // The room: boards, beams, warm walls, a bar and shelves.
  const zb = zf - th - room, x0 = -w / 2 + 0.5, x1 = w / 2 - 0.5, W = x1 - x0;
  m.box('planks', W, fl + foot, room + th * 0.6, 0, -foot, zb + (room + th * 0.6) / 2, { tint: 0xb98a5c, skip: 'Y', solid: true });
  m.face('plaster', [[x0, fl, zb + 0.02], [x1, fl, zb + 0.02], [x1, g, zb + 0.02], [x0, g, zb + 0.02]], [0xb0793e, 0xb0793e, 0xe2a75e, 0xe2a75e]);
  m.face('plaster', [[x0, fl, zb], [x0, g, zb], [x0, g, zf - th], [x0, fl, zf - th]].map((p) => p as unknown as V3).reverse(), 0xc98f4e); m.face('plaster', [[x1, fl, zf - th], [x1, fl, zb], [x1, g, zb], [x1, g, zf - th]], 0xc98f4e);
  m.face('planks', [[x0, g - 0.02, zb], [x1, g - 0.02, zb], [x1, g - 0.02, zf - th], [x0, g - 0.02, zf - th]], 0x8a5f3a);
  for (let i = 0; i <= Math.round(W / 1.7); i++) m.box('timber', 0.2, 0.24, room, x0 + (i / Math.round(W / 1.7)) * W, g - 0.26, zb + room / 2, { tint: TINT.dark, skip: 'y' });
  const cells = Math.max(1, Math.round(W / 3.2));
  for (let i = 0; i < cells; i++) { const cw = W / cells, x = x0 + (i + 0.5) * cw; if (i % 2 === (n % 2)) { m.decal('shopfront', cw * 0.86, 2.3, x, fl + 0.1, zb + 0.05); } else { for (let k = 0; k < 3; k++) { m.box('planks', cw * 0.8, 0.06, 0.34, x, fl + 1.15 + k * 0.55, zb + 0.2, { tint: 0x9a6c42 }); for (let q = 0; q < 7; q++) m.cyl('plain', 0.055 + r() * 0.05, 0.05, 0.16 + r() * 0.2, x - cw * 0.36 + q * cw * 0.12, fl + 1.21 + k * 0.55, zb + 0.22, 6, { tint: [0x4e6b4a, 0x8d5a2e, 0x7d8fa0, 0xc9b080, 0x8a3b2a][Math.floor(r() * 5)] }); } m.box('planks', cw * 0.92, 1.02, 0.55, x, fl, zb + 1.15, { tint: 0x8d6240 }); m.box('planks', cw, 0.08, 0.72, x, fl + 1.02, zb + 1.15, { tint: 0xc3936a }); barrel(m, x + cw * 0.34, fl, zb + 0.42, 0.85); } }
  for (const b of o.bays) { lantern(m, b.x, Math.min(g - 0.3, b.spring + b.w * 0.42), zf - th - 0.5, 1.05, 0.35); lantern(m, b.x + b.w * 0.28, g - 0.7, zb + 1.7, 0.8, 0.4); if (b.w > 2.4) table(m, b.x, fl, zf - th - 1.35, r() * 0.4, true); }
}
/** Upper windows across the front of a shell. */
function lights(m: Mason, w: number, z: number, yy: number, n: number, skip: (x: number) => boolean, h = 1.5, lit = 0.3, seed = 1, shutters?: 'shutter' | 'shutterBrown') {
  const r = seeded(seed + yy);
  for (let i = 0; i < n; i++) { const x = -w / 2 + ((i + 0.5) / n) * w; if (!skip(x)) window(m, x, yy, z, 1, h, { lit: r() < lit, shutters }); }
}
/** A hanging board on an iron arm, seen from along the quay. */
function hangingSign(y: PortYard, title: string, x: number, yy: number, z: number) {
  const { m } = y;
  m.beam('metal', [x, yy + 0.62, z], [x, yy + 0.62, z + 2], 0.07, 0.07, TINT.iron); m.beam('metal', [x, yy - 0.05, z], [x, yy + 0.6, z + 0.95], 0.05, 0.05, TINT.iron);
  for (const dz of [0.6, 1.7]) m.beam('metal', [x, yy + 0.62, z + dz], [x, yy + 0.2, z + dz], 0.03, 0.03, TINT.iron);
  y.sign(title, '', x + 0.07, yy, z + 1.15, 1.7, EAST); y.sign(title, '', x - 0.07, yy, z + 1.15, 1.7, WEST);
}
/** Balcony on brackets across a face at z. */
function balcony(m: Mason, x: number, yy: number, z: number, w: number, d = 1.15) {
  m.box('planks', w, 0.14, d, x, yy, z + d / 2, { tint: TINT.oak }); for (const s of [-1, 0, 1]) m.beam('timber', [x + s * w * 0.42, yy - 0.9, z], [x + s * w * 0.42, yy, z + d - 0.15], 0.14, 0.16, TINT.dark);
  const n = Math.round(w / 0.28); for (let i = 0; i <= n; i++) m.box('timber', 0.06, 0.95, 0.06, x - w / 2 + (i / n) * w, yy + 0.14, z + d - 0.06, { tint: 0x8c6243, skip: 'yY' });
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) m.box('timber', 0.06, 0.95, 0.06, x + (s * w) / 2, yy + 0.14, z + 0.15 + i * 0.25, { tint: 0x8c6243, skip: 'yY' });
  m.box('timber', w + 0.1, 0.09, 0.13, x, yy + 1.06, z + d - 0.06, { tint: TINT.dark }); for (const s of [-1, 1]) m.box('timber', 0.13, 0.09, d, x + (s * w) / 2, yy + 1.06, z + d / 2, { tint: TINT.dark });
  for (let i = 0; i < Math.round(w / 1.3); i++) { const px = x - w / 2 + 0.6 + i * 1.3; m.box('timber', 0.9, 0.2, 0.26, px, yy + 0.8, z + d + 0.1, { tint: TINT.dark }); m.leaves(i % 2 ? 'white' : 'lavender', 1, 0.7, px, yy + 0.92, z + d + 0.12, 0.1); m.leaves('ivy', 1, 0.8, px, yy + 0.2, z + d + 0.22, 0.1); }
}
function awn(m: Mason, id: Cloth, w: number, reach: number, x: number, yy: number, z: number) {
  m.awning(id, w, reach, x, yy, z, { drop: reach * 0.42 });
  for (const s of [-1, 1]) m.beam('timber', [x + s * (w / 2 - 0.15), yy - 1.7, z], [x + s * (w / 2 - 0.15), yy - reach * 0.42, z + reach - 0.1], 0.11, 0.13, TINT.oak);
  const n = Math.max(1, Math.round(w / 2.6)); for (let i = 0; i < n; i++) lantern(m, x - w / 2 + ((i + 0.5) / n) * w, yy - 0.55, z + reach * 0.62, 0.85, 0.25);
}
function tavernRow(y: PortYard) {
  const { m } = y, B = Q + 0.06, front = 20.3;
  /** Frame of a house: centre v, its front line, its depth. +x is north along the quay, +z the water. */
  const row = (v: number, zf: number, d: number, base: number, fn: () => void) => m.at(zf - d / 2, v, base, EAST, fn);

  // 1. The Salty Anchor's supper room: three great arches under the wisteria.
  row(96.2, front - 0.2, 9.6, B, () => {
    const w = 16, d = 9.6, g = 5.7, th = 0.66, zf = d / 2, zb = -zf + 0.9, tint = TINT.cream;
    const bays = [-5.1, 0.2, 5.4].map((x) => ({ x, w: 3.7, spring: 2.35 }));
    m.wall('ashlar', w, g, th, 0, 0, zf - th / 2, bays.map((b) => ({ ...b, trim: 0.5 })), { tint, foot: tone(tint, 0.84), trimTint: TINT.pale, seg: 16, solid: true });
    m.box('ashlar', w + 0.3, 0.3, 1, 0, g, zf - 0.35, { tint: TINT.pale });
    // Inside: a stone floor, then the raised bar.
    const f1 = 0.4, f2 = 1.3, step = zf - 4.35;
    m.box('paving', w - 0.8, f1 + 0.6, zf - th * 0.4 - step, 0, -0.6, (zf - th * 0.4 + step) / 2, { tint: 0xe8d9ba, solid: true });
    m.box('planks', w - 0.8, f2 + 0.6, step - zb, 0, -0.6, (step + zb) / 2, { tint: 0xa87a50, solid: true });
    for (let i = 0; i < 5; i++) m.box('ashlar', 3, f1 + ((i + 1) * (f2 - f1)) / 6, 0.3, 3.2, 0, step + 1.35 - i * 0.3, { tint: 0xd9c8a4 });
    m.ramp([3.2, f1, step + 1.6], [3.2, f2, step - 0.05], 3);
    m.box('ashlar', w, g + 1, 0.9, 0, -1, zb - 0.45, { tint: 0xf0b56e, solid: true });
    for (const s of [-1, 1]) m.box('ashlar', 0.6, g + 1, d, s * (w / 2 - 0.3), -1, 0, { tint, solid: true });
    m.face('plaster', [[-w / 2 + 0.6, f2, zb + 0.02], [w / 2 - 0.6, f2, zb + 0.02], [w / 2 - 0.6, g, zb + 0.02], [-w / 2 + 0.6, g, zb + 0.02]], [0xc58a48, 0xc58a48, 0xf0b970, 0xf0b970]);
    m.box('planks', w - 0.6, 0.12, d - 0.6, 0, g - 0.14, 0, { tint: 0x7d5534 });
    for (let i = 0; i < 9; i++) m.box('timber', 0.24, 0.3, d - 1, -w / 2 + 1 + i * 1.75, g - 0.44, 0, { tint: TINT.dark });
    // The way through to the inn itself: doorstep at AURELLE.saltyAnchor.
    const dx = 4.2; frontDoor(m, dx, f2, zb + 0.02, 'arched', 1.3, 2.5);
    y.door(dx, f2, zb + 0.75, { kind: 'tavern', name: 'The Salty Anchor', keeper: 'bess', w: 15, d: 12, floors: 2 });
    for (const x of [-5.4, -2.4, 0.9]) m.decal('shopfront', 2.6, 2.1, x, f2 + 0.4, zb + 0.06);
    m.box('planks', 8.4, 1.05, 0.6, -2.7, f2, zb + 1.35, { tint: 0x8d6240, solid: true }); m.box('planks', 8.6, 0.09, 0.8, -2.7, f2 + 1.05, zb + 1.35, { tint: 0xcb9a6c });
    for (let i = 0; i < 9; i++) m.lathe('metal', [[0.07, 0], [0.09, 0.2], [0.05, 0.26]], -6 + i * 0.85, f2 + 1.14, zb + 1.3 + (i % 2) * 0.15, 7, { tint: i % 3 ? 0xb9a98a : TINT.bronze });
    for (let i = 0; i < 4; i++) barrel(m, -6.4 + i * 1.1, f2, zb + 0.5, 0.95);
    bays.forEach((b, i) => { lantern(m, b.x, 4.6, zf - 1, 1.3, 0.7); lantern(m, b.x + 1, 4.3, zf - 2.6, 1, 0.9); lantern(m, b.x - 1.1, 4.3, zf - 3.4, 1, 0.9); if (i < 2) table(m, b.x - 0.2, f1, zf - 2.4, i * 0.3, i === 1); });
    for (const x of [-7.6, -2.45, 2.8, 7.7]) wallLantern(m, x, 3.75, zf + 0.02, 1.15);
    // Slate over it, running back to the house behind.
    m.hip(w - 0.4, d + 0.6, 3.9, 0, g + 0.3, -0.5, { tint: TINT.slate, over: 0.35 });
    for (const x of [-4.4, 3.6]) dormer(m, x, g + 0.9, zf - 1.5, 2.4, 1.4);
    chimney(m, -6.2, g + 0.5, -1.4, 5.2, 2); chimney(m, 6.4, g + 0.5, -2.4, 4.6, 3);
    // Wisteria: a knotted trunk between the arches and a great purple fall along the whole front.
    for (const [x, x2] of [[-2.5, -5.6], [2.7, 5.4], [7.5, 6.4]] as const) { m.beam('timber', [x, 0, zf + 0.3], [x + (x2 - x) * 0.25, 2.6, zf + 0.42], 0.24, 0.24, 0xa58562, 7); m.beam('timber', [x + (x2 - x) * 0.25, 2.6, zf + 0.42], [x2, 5.2, zf + 0.5], 0.18, 0.18, 0xa58562, 6); m.beam('timber', [x + (x2 - x) * 0.25, 2.6, zf + 0.42], [x - (x2 - x) * 0.4, 5.1, zf + 0.5], 0.14, 0.14, 0xa58562, 6); }
    bloom(m, -w / 2 - 0.4, w / 2 + 0.9, zf + 0.35, (x) => 6.15 + Math.sin(x * 0.7) * 0.35, (x) => 1.15 + 2 * Math.max(0, ...[-7.9, -2.45, 2.8, 8].map((q) => 1 - Math.abs(x - q) / 1.5)) + 0.35 * Math.sin(x * 2.1), 3);
    y.sign('THE SALTY ANCHOR', 'Beds · Supper · Sea shanties', 0.2, 5.35, zf + 0.12, 4.4);
  });

  // 2. The Anchor's great house: hipped slate, sun banner, oriel, two striped awnings.
  row(79.6, front + 0.5, 13, B, () => {
    const w = 16.6, d = 13, H = 7.6, zf = d / 2;
    shell(m, { w, d, H, g: 3.75, n: 21, tint: 0xfff0d6, bays: [{ x: -4.9, w: 2.7, spring: 2.75, kind: 'flat' }, { x: -1.2, w: 2.5, spring: 2.75, kind: 'flat' }, { x: 2.6, w: 2.7, spring: 2.75, kind: 'flat' }, { x: 6.1, w: 2.3, spring: 2.75, kind: 'flat' }] });
    for (const x of [-4.9, -1.2, 2.6, 6.1]) { m.box('timber', 3, 0.26, 0.3, x, 2.75, zf + 0.04, { tint: TINT.dark }); for (const s of [-1, 1]) m.box('timber', 0.18, 2.75, 0.24, x + s * 1.25, 0, zf + 0.02, { tint: TINT.dark }); m.box('timber', 0.1, 2.75, 0.12, x - 0.4, 0, zf - 0.3, { tint: TINT.dark }); }
    m.box('ashlar', w + 0.2, 0.2, d + 0.2, 0, 3.85, 0, { tint: TINT.pale }); m.box('ashlar', w + 0.35, 0.26, d + 0.35, 0, H - 0.2, 0, { tint: TINT.pale });
    oriel(m, 2.6, 4.3, zf, 5.2, 2.75, 1.35, true);
    m.banner(2.1, 4.9, -4.6, H - 0.5, zf + 0.3); m.decal('slit', 0.36, 1.2, -7.4, 5.2, zf + 0.03);
    window(m, 7.1, 4.75, zf, 0.95, 1.5, { lit: true }); window(m, -1.6, 4.9, zf, 0.8, 1.2, {});
    m.at(0, 0, 0, WEST, () => { lights(m, d, w / 2, 4.75, 4, () => false, 1.4, 0.4, 5); }); m.at(0, 0, 0, EAST, () => { lights(m, d, w / 2, 4.75, 4, () => false, 1.4, 0.4, 6); });
    m.hip(w, d, 6.1, 0, H, 0, { tint: 0xf0f3fa, over: 0.7 });
    // A timbered gable dormer over the banner's right shoulder.
    m.at(-0.6, zf - 1.2, H + 0.35, 0, () => { m.box('plaster', 2.5, 2.1, 3, 0, 0, -1.4, { tint: 0xfff0d6, skip: 'yYZ' }); m.decal('casementLit', 1.6, 1.5, 0, 0.42, 0.14); for (const x of [-1.2, -0.85, 0.85, 1.2]) m.box('timber', 0.14, 2.1, 0.12, x, 0, 0.12, { tint: TINT.dark }); for (const h of [0.2, 1.95]) m.box('timber', 2.6, 0.16, 0.14, 0, h, 0.12, { tint: TINT.dark }); m.at(0, -1.5, 2.05, EAST, () => m.gable(4.4, 2.6, 1.5, -0.35, 0, 0, { wall: 'planks', wallTint: 0x8d6240, over: 0.35, verge: 0.3 })); });
    chimney(m, -6.6, H + 0.6, -1.5, 5.6, 2); chimney(m, 4.2, H + 2.4, -2.6, 5, 3);
    awn(m, 'gold', 7.2, 3, -3.7, 3.72, zf + 0.04); awn(m, 'navy', 6.2, 2.7, 4.6, 3.62, zf + 0.04);
    bloom(m, 6.4, 9.6, zf + 0.3, () => 4.5, () => 1.5, 3); hangingSign(y, 'THE SALTY ANCHOR', -7.9, 4.1, zf);
    ivy(m, 1.4, 4.2, -8, 0.2, zf); ivy(m, 1.2, 3.4, 8.1, 0.2, zf);
  });

  // 3. The Netmaker's Arms: gable to the water, twin window, wisteria across the front.
  row(65.4, front - 0.1, 10.5, B + 0.75, () => {
    const w = 11.4, d = 10.5, H = 6.6, zf = d / 2;
    shell(m, { w, d, H, g: 3.35, n: 32, tint: TINT.pale, wall: 'rubble', bays: [{ x: -3.4, w: 2.9, spring: 2.3, kind: 'segment' }, { x: 0.6, w: 2.4, spring: 2.3, kind: 'segment' }], foot: 1.6, room: 3.2 });
    m.box('ashlar', w + 0.2, 0.18, d + 0.2, 0, 3.45, 0, { tint: TINT.pale });
    window(m, -3, 4.35, zf, 1.9, 1.55, { lit: true }); window(m, 2.2, 4.35, zf, 1, 1.5, {}); window(m, 4.6, 4.35, zf, 1, 1.5, { lit: true });
    m.gable(w, d, 4.7, 0, H, 0, { tint: TINT.slate, wall: 'rubble', wallTint: TINT.pale, coping: true });
    m.at(-3, zf - 2.4, H, EAST, () => m.gable(5, 5, 3.9, 0, 0, 0, { tint: TINT.slate, wall: 'rubble', wallTint: TINT.pale, over: 0.3 })); m.decal('small', 0.8, 1, -3, H + 1.1, zf + 0.14);
    dormer(m, 2.8, H + 0.7, zf - 1, 2, 1.3); chimney(m, 4.9, H + 1.6, -0.8, 4.4, 2); chimney(m, -5, H + 1.6, -1, 4.2, 2);
    awn(m, 'gold', 6.4, 2.5, -1.5, 3.5, zf + 0.04); bloom(m, -5.8, 5.6, zf + 0.2, (x) => 4.1 + Math.sin(x) * 0.25, (x) => 1 + 0.8 * Math.abs(Math.sin(x * 0.8)), 3);
    ivy(m, 1.5, 3.8, 4.8, 0, zf); m.beam('timber', [4.6, 0, zf + 0.2], [4, 4, zf + 0.35], 0.14, 0.14, 0xa58562, 6);
    y.door(-3.4, 0.4, zf - 1.4, { kind: 'tavern', name: 'The Netmaker’s Arms', w: 11, d: 10, floors: 2 });
  });
  // 4. Pale house above the lane: two round arches, banner.
  row(55.5, front - 1, 10, 5.4, () => {
    const w = 7.8, d = 10, H = 6.5, zf = d / 2;
    shell(m, { w, d, H, g: 3.4, n: 41, tint: 0xfff2da, bays: [{ x: -1.9, w: 2.3, spring: 1.75 }, { x: 1.7, w: 2.3, spring: 1.75 }], foot: 2.6, room: 2.8 });
    lights(m, w, zf, 4.2, 2, () => false, 1.45, 0.35, 44); m.box('ashlar', w + 0.3, 0.24, d + 0.3, 0, H - 0.2, 0, { tint: TINT.pale });
    balcony(m, 0, 3.55, zf, 6.4); m.banner(0.9, 2.2, 0, 6.2, zf + 0.3); m.hip(w, d, 4.6, 0, H, 0, { tint: 0xe4e8f2 }); dormer(m, -1.4, H + 0.7, zf - 1, 1.9); chimney(m, 2.4, H + 0.8, 0, 5, 2); wallLantern(m, 3.4, 3, zf); wallLantern(m, -3.5, 3, zf);
    y.door(1.7, 0.4, zf - 1.3, { kind: 'shop', name: 'The Chart & Lantern', w: 10, d: 9, floors: 2 });
  });

  // Under the square's south-east corner the quay is lined with vaults and rooms over them, facing the water aslant.
  const slant = Math.atan2(0.61, 0.79);
  m.at(47.5, 37.1, B, slant, () => {
    const w = 9.2, d = 5.2, H = 6.7, zf = d / 2; shell(m, { w, d, H, g: 3.5, n: 71, tint: 0xfff0d6, bays: [{ x: -2.7, w: 2.5, spring: 1.8 }, { x: 1.5, w: 2.5, spring: 1.8 }], room: 2.2 });
    lights(m, w, zf, 4.35, 3, () => false, 1.45, 0.35, 72); m.box('ashlar', w + 0.2, 0.18, d, 0, 3.6, 0.06, { tint: TINT.pale }); m.gable(w, d, 3.1, 0, H, 0, { wall: 'ashlar', wallTint: 0xfff0d6 }); dormer(m, 0.6, H + 0.6, zf - 0.7, 1.4); chimney(m, -3.8, H + 0.4, 0, 4.2, 2); m.banner(1.1, 3.2, -0.6, 3.5, zf + 0.35); awn(m, 'navy', 3.6, 2, 2.4, 3.6, zf + 0.04);
    y.door(-2.7, 0.4, zf - 1, { kind: 'shop', name: 'The Bosun’s Locker', w: 9, d: 8, floors: 2 });
  });
  m.at(40.2, 42.7, B, slant, () => {
    const w = 8.8, d = 5.4, H = 5.9, zf = d / 2 + 0.3; m.at(0, 0.3, 0, 0, () => shell(m, { w, d, H, g: 3.4, n: 81, tint: TINT.honey, wall: 'rubble', bays: [{ x: -2.3, w: 2.8, spring: 2.4, kind: 'segment' }, { x: 2.2, w: 2.3, spring: 2.4, kind: 'segment' }], room: 2.2 }));
    window(m, -2.4, 4.1, zf, 1.6, 1.4, { lit: true }); window(m, 2, 4.1, zf, 1, 1.4, {}); m.at(-2.2, 0.3, H, EAST, () => m.gable(d + 0.2, 4.4, 3.2, 0, 0, 0, { wall: 'rubble', wallTint: TINT.honey })); m.gable(w, d, 3, 0, H, 0.3, { wall: 'rubble', wallTint: TINT.honey }); chimney(m, 3.6, H + 0.4, 0, 4, 2); awn(m, 'gold', 6.8, 2.2, -0.4, 3.5, zf + 0.04); bloom(m, 2.4, 4.6, zf + 0.2, () => 4, () => 1.3, 2);
    y.door(-2.3, 0.4, zf - 1.1, { kind: 'shop', name: 'The Oyster Vault', w: 9, d: 8, floors: 2 });
  });
  // Garden walls hold up the ground between the square and the quay.
  for (const [a, b, h0, h1] of [[[35.4, 51.2], [28.8, 63.4], 5.7, 3.5], [[53.4, 35.6], [63.6, 23.8], 6.1, 6.1]] as [P2, P2, number, number][]) {
    const n = 4; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, u = a[0] + (b[0] - a[0]) * t, v = a[1] + (b[1] - a[1]) * t, L = Math.hypot(b[0] - a[0], b[1] - a[1]) / n, h = h0 + (h1 - h0) * t, yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); m.at(u, v, 0, yaw, () => { m.box('rubble', L, h, 0.9, 0, 0, 0, { tint: TINT.cream, foot: 0xc4b794, solid: true }); m.box('ashlar', L + 0.12, 0.2, 1.16, 0, h, 0, { tint: TINT.pale }); const s = toWaterSide(a, b) ? 1 : -1; if (i % 2 === 0) { m.at(0, 0, 0, s > 0 ? 0 : Math.PI, () => ivy(m, L * 0.7, h - 2.4, 0, 2.2, 0.46)); } for (let k = -1; k <= 1; k++) bush(m, k * L * 0.3, h - 0.15, -s * 1.2, 1.5 + (k + i) % 2 * 0.4, i % 2 && k === 0 ? 'lavender' : 'broad'); }); }
  }
  tree(m, 60, 5, 24.6, 6.6, 'olive');
  planter(m, 46, B, 44.6, 'pot', 'white'); barrel(m, 52, B, 38.6); table(m, 43.6, B, 47.6, 0.6, true); table(m, 47.8, B, 43.8, 0.6, false);

  // 5. A narrow gabled lodging between the Anchor and the Lantern.
  row(108.4, front - 0.5, 10, B, () => {
    house(m, 7.6, 10, { n: 912, floors: 3, roof: 'gable', front: 'shop', awning: 'teal', wall: 'ashlar', footing: 1.2, rowHouse: true, dormers: 1, chimneys: 1 });
    y.door(-2.75, 0.5, 6.1, { kind: 'home', name: 'Wisteria Quay Lodgings', w: 8, d: 10, floors: 2 });
  });

  // 6. The Drowned Lantern: older, darker, jettied over a low arcade.
  row(119.8, front + 0.2, 17, B, () => {
    const w = 15, d = 17, zf = d / 2, H = 3.7;
    shell(m, { w, d, H: 3.72, g: 3.6, n: 61, tint: 0xf0e2c4, wall: 'rubble', bays: [-5.4, -1.8, 1.8, 5.4].map((x) => ({ x, w: 2.6, spring: 1.7 })), foot: 0.8, room: 3 });
    const j = 0.5, th = 3.1; m.box('timber', w + 0.2, 0.3, d + j * 2, 0, H - 0.1, 0, { tint: TINT.dark }); m.box('plaster', w, th, d + j * 2, 0, H, 0, { tint: 0xf5e4c2, skip: 'Yy', solid: true });
    for (const [len, z, yaw] of [[w, zf + j, 0], [w, zf + j, NORTH], [d + j * 2, w / 2, EAST], [d + j * 2, w / 2, WEST]] as const) m.at(0, 0, H, yaw, () => { const n = Math.round(len / 1.5); for (let i = 0; i <= n; i++) m.box('timber', 0.19, th, 0.12, -len / 2 + (i / n) * len, 0, z + 0.02, { tint: TINT.dark, skip: 'Zy' }); for (const h of [0.05, 1.05, th - 0.2]) m.box('timber', len, 0.18, 0.12, 0, h, z + 0.02, { tint: TINT.dark, skip: 'Z' }); for (let i = 0; i < n; i++) if (i % 3 === 1) m.decal(i % 2 ? 'casementLit' : 'casement', 1.15, 1.45, -len / 2 + ((i + 0.5) / n) * len, 1.2, z + 0.05); else m.beam('timber', [-len / 2 + (i / n) * len, 1.05, z + 0.04], [-len / 2 + ((i + 1) / n) * len, 0.1, z + 0.04], 0.13, 0.06, TINT.dark); });
    for (let i = -3; i <= 3; i++) m.beam('timber', [i * 2.4 + 0.1, H - 1, zf], [i * 2.4 + 0.1, H - 0.1, zf + j], 0.18, 0.2, TINT.dark);
    m.hip(w, d + j * 2, 6, 0, H + th, 0, { tint: TINT.slateDark }); for (const x of [-3.6, 0, 3.6]) dormer(m, x, H + th + 0.7, zf - 0.7, 1.9, 1.3, 'plaster', 0xf5e4c2); chimney(m, 5, H + th + 1.4, -2, 5.4, 3); chimney(m, -5.4, H + th + 1.4, 2, 4.8, 2);
    y.sign('THE DROWNED LANTERN', 'Quiet rooms. Quieter company.', 0, 3.72, zf + 0.56, 4.4); hangingSign(y, 'THE DROWNED LANTERN', 7.2, 3.2, zf + 0.5);
    bloom(m, -7.4, -3.4, zf + 0.7, () => 4.1, () => 1.2, 3);
    // South side, on Baker's Turn: the inn's own door and the way down.
    m.at(0, 0, 0, WEST, () => { // +z now faces south, +x toward the water
      const z = w / 2, g = (x: number) => m.ground(x, z + 1) + 0.12, a = -8 + 2.2, b = 0.9;
      frontDoor(m, a, g(a), z, 'arched', 1.25, 2.4); wallLantern(m, a + 1.25, g(a) + 2.8, z); y.door(a, g(a), z + 1, { kind: 'tavern', name: 'The Drowned Lantern', keeper: 'marlo', w: 14, d: 12, floors: 2 });
      m.decal('plank', 1.2, 2.1, b, g(b), z + 0.04); m.box('ashlar', 1.9, 0.3, 0.4, b, g(b) + 2.1, z + 0.1, { tint: TINT.aged }); for (const s of [-1, 1]) m.box('ashlar', 0.34, 2.1, 0.4, b + s * 0.78, g(b), z + 0.1, { tint: TINT.aged });
      y.sign('OLD CUSTOMS VAULTS', '', b, g(b) + 2.85, z + 0.1, 2); y.door(b, g(b), z + 1, { kind: 'undercity', name: 'The Old Customs Vaults', w: 14, d: 11, floors: 2 });
    });
    // West side, on the same lane: the pump house for the old cistern.
    m.at(0, 0, 0, NORTH, () => { const z = d / 2, g = m.ground(1, z + 2.6) + 0.12; m.box('rubble', 4, g + 3.4, 2.4, 1, -0.4, z + 1.1, { tint: TINT.aged, solid: true }); m.at(1, z + 1.1, g + 3, 0, () => m.gable(4.2, 2.6, 1.2, 0, 0, 0, { wall: 'rubble', wallTint: TINT.aged })); m.decal('plank', 1.2, 2.2, 1, g, z + 2.34); m.box('ashlar', 1.8, 0.28, 0.24, 1, g + 2.2, z + 2.36, { tint: TINT.pale }); y.door(1, g, z + 3.3, { kind: 'undercity', name: 'The Cistern Pump House', w: 14, d: 12, floors: 2 }); });
  });

  // The quay in front: tables, benches, barrels, flowers.
  const r = seeded(5);
  for (const [u, v, round] of [[24.2, 101.5, 0], [24.6, 97, 1], [24.1, 92.6, 0], [25, 86.2, 0], [24.4, 82, 1], [25.2, 78.4, 0], [25, 74.6, 1], [28.2, 95, 1], [28.6, 84.4, 0], [24, 115.5, 0], [24.4, 121, 1], [24, 125, 0]] as const) table(m, u, B, v, r() * 0.7 + (round ? 0 : EAST), !!round);
  for (const [u, v] of [[22.4, 88.6], [22.6, 71.6], [22.2, 104.3], [27.6, 80], [22.6, 112.6]] as const) { barrel(m, u, B, v, 1); planter(m, u, B + 0.9, v, 'pot', 'white'); barrel(m, u + 0.5, B, v + 1, 0.9); }
  for (const [u, v, k] of [[22, 90.6, 'pot'], [22.1, 99.3, 'trough'], [26.8, 72.4, 'pot'], [27.7, 73, 'pot'], [27.2, 71.6, 'pot'], [21.8, 106, 'pot'], [22, 118, 'trough'], [29, 99.5, 'trough'], [29.3, 89.8, 'trough'], [22.4, 60.4, 'pot']] as const) planter(m, u, u > 21 && v > 68 ? B : localGround(u, v), v, k, k === 'trough' ? 'lavender' : v % 2 > 1 ? 'white' : 'lavender', 1.6);
  for (const v of [104.6, 76.6]) crate(m, 27.6, B, v, 0.9, 0.3); bench(m, 29.6, B, 104, EAST, 1.9, true); bench(m, 30, B, 76, EAST, 1.9, true); bench(m, 27.6, B, 123, EAST, 1.9, true);
  tree(m, 23.4, B + 0.2, 70.4, 7.6, 'broad'); planter(m, 23.4, B, 71.4, 'trough', 'white', 1.6); tree(m, 24.6, B, 129.8, 7, 'broad');
}
/** A thick curtain of wisteria: vine, leaf and three ranks of hanging flower between x0 and x1. */
function bloom(m: Mason, x0: number, x1: number, z: number, top: (x: number) => number, fall: (x: number) => number, rank = 3) {
  const r = seeded(x0 * 3 + z * 7 + x1);
  for (let k = 0; k < rank; k++) for (let x = x0; x < x1; x += 0.62 + r() * 0.3) {
    const f = fall(x) * (0.75 + r() * 0.55), h = top(x) + 0.35 - k * 0.32 + (r() - 0.5) * 0.4, zz = z + (k % 3) * 0.22 + r() * 0.25, t = tone(0xffffff, 0.8 + r() * 0.3);
    m.leaves('wisteria', 1.15 + r() * 0.35, f, x, h - f, zz, (r() - 0.5) * 0.9, t);
    if (r() < 0.6) m.leaves('wisteria', 1.1, f * 0.9, x + 0.2, h - f * 0.9, zz, Math.PI / 2 + (r() - 0.5) * 0.8, t);
  }
  for (let x = x0; x < x1; x += 0.7) { const h = top(x); for (let k = 0; k < 2; k++) m.leaves('ivy', 1.5 + r() * 0.8, 1.3 + r() * 0.6, x + r() * 0.5, h - 0.45 + r() * 0.8, z - 0.1 + r() * 0.75, (r() - 0.5) * 1.4, tone(0xf0ffc8, 0.78 + r() * 0.35), 0.45); }
  m.beam('timber', [x0 + 0.3, top(x0), z], [(x0 + x1) / 2, top((x0 + x1) / 2), z + 0.05], 0.12, 0.12, 0x9a7a58, 5); m.beam('timber', [(x0 + x1) / 2, top((x0 + x1) / 2), z + 0.05], [x1 - 0.3, top(x1), z], 0.1, 0.1, 0x9a7a58, 5);
}

// ---- fish market and kitchen -----------------------------------------------------------------------------
function southSide(y: PortYard) {
  const { m } = y, B = Q + 0.04;
  // Flags from the street back to the doors.
  for (let u = 46; u < 119; u += 2.2) for (let v = 157.6; v < 171.5; v += 2.2) { const p = (a: number, b: number): V3 => [a, localGround(a, b) + 0.09, b]; m.face('paving', [p(u, v + 2.2), p(u + 2.2, v + 2.2), p(u + 2.2, v), p(u, v)], 0xffffff); }
  // The market hall, its back in the hill, and the open timber shed along its front.
  m.at(66, 175.2, B, NORTH, () => {
    house(m, 21, 11, { n: 77, timbered: false, floors: 2, roof: 'gable', front: 'arcade', wall: 'ashlar', tint: TINT.cream, footing: 1, dormers: 3, chimneys: 1, rowHouse: true });
    y.sign('FISH MARKET', 'Auction at first light', 0, 5.6, 5.62, 4.6);
    y.door(0, 0.4, 6.4, { kind: 'hall', name: 'The Fish Market', w: 18, d: 10, floors: 2 });
  });
  m.at(65, 167.2, B, NORTH, () => {
    const w = 23, d = 4.6;
    for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) { const x = -w / 2 + (i / 6) * w, h = s > 0 ? 2.9 : 4; m.box('ashlar', 0.42, 0.4, 0.42, x, 0, (s * d) / 2, { tint: TINT.aged }); m.box('timber', 0.22, h - 0.4, 0.22, x, 0.4, (s * d) / 2, { tint: 0xd7a779 }); if (s > 0) { m.solid(0.3, 3, 0.3, x, 0, d / 2); for (const e of [-1, 1]) if (Math.abs(x + e) < w / 2) m.beam('timber', [x, 2.1, d / 2], [x + e * 0.8, 2.85, d / 2], 0.12, 0.12, TINT.oak); } m.beam('timber', [x, 4, -d / 2], [x, 2.9, d / 2], 0.16, 0.2, TINT.oak); }
    m.beam('timber', [-w / 2, 2.95, d / 2], [w / 2, 2.95, d / 2], 0.2, 0.24, TINT.oak); m.beam('timber', [-w / 2, 4.05, -d / 2], [w / 2, 4.05, -d / 2], 0.2, 0.2, TINT.oak);
    const e = d / 2 + 0.7, n = 46; for (let i = 0; i < n; i++) { const x0 = -w / 2 - 0.4 + (i / n) * (w + 0.8), x1 = -w / 2 - 0.4 + ((i + 1) / n) * (w + 0.8) - 0.03, c = tone(0xc7a988, 0.75 + ((i * 37) % 11) * 0.035), q: V3[] = [[x0, 2.78, e], [x1, 2.78, e], [x1, 4.32, -d / 2 - 0.2], [x0, 4.32, -d / 2 - 0.2]]; m.face('planks', q, c); m.face('planks', [...q].reverse(), tone(c, 0.55)); }
    for (let i = 0; i < 5; i++) fishTable(m, -9 + i * 4.5, 0.2, i); for (let i = 0; i < 6; i++) lantern(m, -9.6 + i * 3.85, 2.7, d / 2 - 0.5, 0.85, 0.2);
  });
  for (const [u, id, yaw] of [[88.8, 'navy', NORTH], [83.4, 'canvas', NORTH]] as const) stall(m, u, B, 168.2, yaw, id, 'fish', 3.6, 2.4);
  // Netters' Communal Kitchen: doorstep at AURELLE.kitchen.
  m.at(98.4, 175.6, B + 0.1, NORTH, () => {
    const w = 15, d = 11, zf = d / 2, H = 6.4;
    shell(m, { w, d, H, g: 3.5, n: 91, tint: TINT.honey, wall: 'rubble', bays: [{ x: -5, w: 2.4, spring: 1.8 }, { x: 5.4, w: 2.4, spring: 1.8 }], foot: 1, room: 3 });
    const dx = 2.4; m.box('ashlar', 2, 0.4, 1.4, dx, 0, zf + 0.5, { tint: TINT.aged }); frontDoor(m, dx, 0.42, zf, 'arched', 1.3, 2.4); y.door(dx, 0.4, zf + 1, { kind: 'tavern', name: 'Netters’ Communal Kitchen', keeper: 'aurelle-cook', w: 15, d: 10, floors: 2 });
    window(m, -1.4, 1.3, zf, 1.6, 1.4, { lit: true }); lights(m, w, zf, 4.2, 5, () => false, 1.45, 0.4, 92, 'shutter'); m.box('ashlar', w + 0.3, 0.24, d + 0.3, 0, H - 0.2, 0, { tint: TINT.pale });
    m.gable(w, d, 5.2, 0, H, 0, { wall: 'rubble', wallTint: TINT.honey, coping: true }); for (const x of [-4, 0, 4]) dormer(m, x, H + 0.8, zf - 0.9, 1.9); chimney(m, -6.8, H + 1.2, 0, 6, 3); chimney(m, 6.6, H + 2, -1, 4.6, 2);
    awn(m, 'tan', 5.4, 2.4, -4.6, 3.6, zf + 0.04); y.sign('NETTERS’ KITCHEN', 'All boats fed', 2.4, 3.75, zf + 0.1, 3); ivy(m, 2, 4, 7, 0, zf); bloom(m, -7.6, -2, zf + 0.2, () => 4.2, () => 1, 2);
  });
  for (const [u, v, t] of [[92, 167.6, 0], [104, 167.4, 1], [108.6, 166.8, 0]] as const) table(m, u, B, v, 0.2, !!t);
  for (const [u, v] of [[88, 165.4], [54.4, 169.6], [53.4, 168.4], [112, 168]] as const) { barrel(m, u, B, v, 1.05); basket(m, u + 0.9, B, v - 0.3, 1.1, 0x9fb4bd); }
  crate(m, 111, B, 169.4, 1, 0.3); crate(m, 111.1, B + 0.9, 169.3, 0.8, 0.7); crate(m, 55.6, B, 170.4, 1, 0.1); ropeCoil(m, 90.6, B, 165.6, 1.1);
  tree(m, 118, 2, 172, 7, 'olive'); tree(m, 50, 2.4, 173, 7.4, 'broad'); bush(m, 116, 2, 169, 1.6); bush(m, 48, 2.4, 169.4, 1.6);
}
/** A slab table of the morning's catch. */
function fishTable(m: Mason, x: number, z: number, n: number) {
  m.box('planks', 3.3, 0.1, 1.2, x, 0.8, z, { tint: 0xcaa680 }); for (const a of [-1.4, 1.4]) for (const b of [-0.45, 0.45]) m.box('timber', 0.11, 0.8, 0.11, x + a, 0, z + b, { tint: TINT.dark });
  m.solid(3.3, 0.9, 1.2, x, 0, z);
  const r = seeded(n + 3); for (let i = 0; i < 15; i++) fish(m, x - 1.3 + (i % 8) * 0.37, 0.93, z - 0.28 + Math.floor(i / 8) * 0.55, 0.42 + r() * 0.14, r() * 0.5 - 0.25 + EAST);
  basket(m, x + 1.2, 0, z + 0.95, 1, 0x9fb4bd); if (n % 2) barrel(m, x - 1.5, 0, z + 0.95, 0.9);
}
function fish(m: Mason, x: number, yy: number, z: number, L: number, yaw: number) {
  const back = [0x6f8898, 0x849ca8, 0x9fb0b4][Math.floor(Math.abs(x * 7)) % 3];
  m.at(x, z, yy, yaw, () => { m.mesh('metal', new THREE.SphereGeometry(1, 9, 6), 0, 0, 0, { scale: [L * 0.42, L * 0.09, L * 0.13], tint: (h) => (h > L * 0.02 ? back : 0xd2d6cf) }); for (const q of [1, -1]) m.face('metal', q > 0 ? [[0.36 * L, 0.02, 0.02], [0.56 * L, 0.03, 0.12 * L], [0.48 * L, 0.03, 0]] : [[0.36 * L, 0.02, -0.02], [0.48 * L, 0.03, 0], [0.56 * L, 0.03, -0.12 * L]], back); });
}

// ---- docks ---------------------------------------------------------------------------------------------------
/** A plank jetty on driven piles from a to b (its shore end first). */
function jetty(m: Mason, a: P2, b: P2, w: number, h = 1.35, o: { rail?: boolean; tall?: number; n?: number } = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), r = seeded(o.n ?? L * 7 + a[0]);
  m.at(a[0], a[1], 0, yaw, () => {
    const n = Math.round(L / 0.3);
    for (let i = 0; i < n; i++) { const over = 0.06 + r() * 0.16, t = tone(mix(0xfff0da, 0xe0d4c4, r()), 0.8 + r() * 0.22); m.box('planks', L / n - 0.025, 0.09, w + over * 2, (i + 0.5) * (L / n), h - 0.09 + (r() - 0.5) * 0.02, (r() - 0.5) * 0.1, { tint: t, skip: 'Y' }); }
    for (const s of [-1, 0, 1]) m.beam('timber', [0, h - 0.24, s * (w / 2 - 0.3)], [L, h - 0.24, s * (w / 2 - 0.3)], 0.2, 0.26, 0xb08f73);
    const bents = Math.max(1, Math.round(L / 3.6));
    for (let i = 0; i <= bents; i++) { const x = Math.min(L - 0.2, Math.max(0.5, (i / bents) * L)); m.beam('timber', [x, h - 0.45, -w / 2 - 0.1], [x, h - 0.45, w / 2 + 0.1], 0.22, 0.26, 0xa08066); for (const s of [-1, 1]) { const tall = i % 2 ? 0.2 : 0.75 + r() * 0.5 + (i === bents ? (o.tall ?? 0) : 0); post(m, x, h, s * (w / 2 + 0.16), tall, 0.16 + r() * 0.03, 5.6, tall > 0.6); } if (i) m.beam('timber', [x, -1.4, -w / 2], [x, h - 0.6, w / 2], 0.13, 0.13, 0x6b5c48); }
    m.solid(L, 0.5, w, L / 2, h - 0.5, 0);
    m.solid(L, h + 1, w + 0.45, L / 2, -1.6, 0); // (no sailing in among the piles)
    // Where it runs in under the quay, a cleated gangplank takes up the step.
    if (!afloat(...m.uv(0, 0))) {
      let x = 0; while (x < L && !afloat(...m.uv(x, 0))) x += 0.1;
      const top = copingAt(...m.uv(x, 0)) + 0.2, g: V3 = [x - 0.8, top, 0], e: V3 = [x + Math.max(1.7, (top - h) * 2.2), h + 0.05, 0], gw = Math.min(1.7, w * 0.6), n = 6;
      if (x < L - 2) { m.beam('planks', [g[0], g[1] - 0.04, 0], [e[0], e[1] - 0.04, 0], gw, 0.08, 0xe8d8c0); for (let i = 1; i < n; i++) { const t = i / n; m.box('timber', 0.07, 0.05, gw, g[0] + (e[0] - g[0]) * t, g[1] + (e[1] - g[1]) * t - 0.01, 0, { tint: 0xc8a37c }); } m.ramp(g, e, gw, 0.2); }
    }
  });
}
/** The main dock, in the south of the basin: the one the fifth painting is seen from. */
const DOCK = { u0: 92.2, w: 4.4, v0: 152, v1: 126.5, h: 1.4 };
function jetties(y: PortYard) {
  const { m } = y;
  jetty(m, [94.4, 152], [94.4, 126.5], 3.4, 1.34, { n: 10, tall: 0.6 }); jetty(m, [90, 127.6], [99, 126.6], 2.4, 1.32);
  jetty(m, [39.5, 74], [51, 79.5], 2.3, 1.3); jetty(m, [62, 51], [66.5, 60.5], 2.2, 1.3);
  jetty(m, [137.6, 117], [111, 112.4], 3, 1.38, { tall: 0.8 }); jetty(m, [141, 80], [126, 77.6], 2.6, 1.32, { tall: 0.5 }); jetty(m, [132.6, 51], [121.5, 53.6], 2.4, 1.32); jetty(m, [123.6, 56.4], [122.4, 49.6], 2.2, 1.34);
  // Gear on them.
  const gear = (u: number, v: number, h: number, k: number) => { if (k % 4 === 0) pot(m, u, h, v, 0.5, 0.75, false); else if (k % 4 === 1) barrel(m, u, h, v, 0.95); else if (k % 4 === 2) ropeCoil(m, u, h, v, 1); else { crate(m, u, h, v, 0.85, k); basket(m, u + 0.8, h, v, 0.8, 0x9fb4bd); } };
  [[93.4, 143], [95.4, 137], [93.2, 131.4], [97.8, 126.8], [91, 127.6], [95.5, 145], [47, 77.8], [65, 58.6], [130, 116.4], [124, 115], [117, 113.2], [113, 113.4], [134, 78.4], [128, 77.4], [126, 52.4], [122.4, 51]].forEach(([u, v], i) => gear(u, v, 1.34, i));
  for (const [u, v] of [[95.8, 125.8], [112.4, 112], [127.4, 78.4]] as const) { m.cyl('timber', 0.12, 0.08, 7.5, u, 1, v, 7, { tint: 0xe3bc8e }); lantern(m, u, 5, v + 0.35, 0.8, 0.2); }

  // ---- the foreground of the fifth painting: the long net dock off the south-west corner ----
  // Laid out in a frame of its own whose origin is where the painter stands (VIEW5), so the composition holds wherever it is set.
  m.at(VIEW5.u, VIEW5.v, 0, VIEW5.yaw, () => m.at(-92.6, -146.5, 0, 0, () => netDock(m)));
}
/** Where the fifth painting is seen from, and how far its dock is turned from due north. */
const VIEW5 = { u: 58, v: 141, yaw: -0.253 };
function netDock(m: Mason) {
  const D = DOCK, uc = D.u0 + D.w / 2; jetty(m, [uc, D.v0], [uc, D.v1], D.w, D.h, { n: 11 });
  for (const [u, v, R, top] of [[88.6, 141.6, 1.5, -1.3], [86, 139.4, 1.2, -1.6], [84, 142.8, 1.7, -1.1], [85.4, 135.6, 1.3, -2], [82, 138, 1.4, -1.8], [87.4, 141.9, 1.1, -1.25], [85.2, 141.2, 1.2, -1.35], [82.6, 140.4, 1.5, -1.3], [80.6, 141.6, 1.6, -1.1], [87.2, 137.6, 0.9, -1.8], [84.2, 137.4, 1, -1.9]] as const) boulder(m, u, top - R * 0.62, v, R, 1);
  const h = D.h, L = D.u0, R = D.u0 + D.w;
  // Stout mooring posts down the left edge.
  for (const [u, v, a, r] of [[L - 0.3, 140.2, 0.62, 0.22], [L - 0.15, 136, 1.12, 0.21], [L + 0.05, 132, 1.2, 0.2], [L + 1, 130.6, 0.8, 0.17], [L + 0.1, 127, 1.1, 0.19]] as const) { post(m, u, h, v, a, r, 5.6, false); m.box('timber', r * 2.9, 0.16, r * 2.9, u, h, v, { tint: 0xd8bd9a }); lashing(m, u, h + a * 0.42, v, r * 1.02, 4, 0.085); }
  bigCoil(m, L + 1.45, h, 140.1);
  // Pots, tubs of fish, a seat, folded net.
  pot(m, R - 0.95, h, 136.6, 0.52, 1.2); pot(m, R - 0.1, h, 135.6, 0.62, 1.1); pot(m, R - 0.75, h, 134, 0.4, 0.8); pot(m, R - 0.15, h, 137.9, 0.66, 0.86); pot(m, R - 1.3, h, 132.6, 0.42, 0.85, false);
  tub(m, R - 1.2, h, 139.9, 0.46, 0.62, true); tub(m, R - 1.6, h, 136.4, 0.3, 0.52, true); barrel(m, R - 0.3, h, 140, 1.15); tub(m, L + 1.3, h, 132.4, 0.3, 0.42, false); barrel(m, R - 0.3, h, 129.4, 0.95);
  crate(m, L + 2.35, h, 135, 0.62, 0.1); heap(m, L + 1.2, h, 135.4, 0.95, 0.34, 0xc8a878, undefined, true); netDrape(m, [L + 1.8, h + 0.75, 134.8], [L + 1.7, h + 0.6, 135.7], h + 0.1, { belly: 0.5, nx: -1, nz: 0 });
  // The drying frame along the right side: heavy posts, a beam toward you, nets and floats.
  const top = h + 4.6, X = R + 0.25;
  for (const v of [127.3, 131.6, 137.6]) { m.beam('timber', [X, -4, v], [X, top + 0.35, v], 0.34, 0.34, 0xe5bc91); lashing(m, X, top - 0.45, v, 0.24, 6, 0.1); lashing(m, X, h + 1.1, v, 0.24, 5, 0.1); m.beam('timber', [X, top - 1.3, v], [X, top - 0.15, v - 1.1], 0.16, 0.16, 0xc59d75); }
  m.beam('timber', [X, top, 126.3], [X, top, 139.6], 0.32, 0.34, 0xefc597); m.beam('timber', [X - 0.95, top + 0.2, 131.6], [X + 0.6, top + 0.2, 131.6], 0.22, 0.24, 0xd8b085);
  netDrape(m, [X - 0.12, top - 0.12, 131.4], [X - 0.12, top - 0.12, 127.5], h + 1.1, { belly: 0.55, nx: -1, nz: 0, floats: true }); netDrape(m, [X - 0.2, top - 0.1, 136.6], [X - 0.2, top - 0.1, 131.8], h + 0.6, { belly: 0.8, nx: -1, nz: 0, gather: 0.3 }); netDrape(m, [X + 0.15, top - 0.1, 136.8], [X + 0.15, top - 0.1, 130.6], h + 0.4, { belly: 0.4, nx: 1, nz: 0, tint: 0xf4e2bc });
  for (const v of [131.1, 134.2]) { m.rope([X - 0.3, top, v], [X - 0.32, h + 1.8, v], 0, 0.035, TINT.rope, 2); for (let i = 0; i < 6; i++) m.lathe('plain', [[0.02, -0.12], [0.1, -0.05], [0.1, 0.05], [0.02, 0.12]], X - 0.31, top - 0.6 - i * 0.42, v, 8, { tint: tone(0xa06a3a, 0.85 + (i % 2) * 0.25) }); }
  for (let i = 0; i < 4; i++) oar(m, [X - 0.15 + i * 0.05, h + 2.5, 129.1 + i * 0.22], [X - 0.75 + i * 0.12, h + 0.02, 128.7 + i * 0.3]);
  // The boat in the foreground, moored fore and aft to the posts.
  m.at(L - 2.6, 134.2, SEA + 0.2, NORTH - 0.24, () => { const b = boat(m, 9.2, { fine: true, paint: 0x4a4a52, cargo: 'nets', n: 3, oars: false }); pot(m, 0.15, 0.42, 0.9, 0.62, 0.66, true); heap(m, -0.1, 0.4, -1.1, 0.7, 0.5, 0xd9c49a); heap(m, 0.25, 0.3, 0, 0.55, 0.4, 0x9a5030, undefined, true); post(m, 0, b.F * 1.3, -4.42, 0.5, 0.21, 0.9, false); lashing(m, 0, b.F * 1.3 + 0.06, -4.42, 0.22, 5, 0.1); });
  m.rope([L - 0.15, h + 0.5, 132], [L - 1.4, 0.2, 130.4], 0.2, 0.06); m.rope([L - 0.3, h + 0.3, 136], [L - 1.6, 0, 134.6], 0.2, 0.06); m.rope([L - 3.5, 0.1, 138.6], [L - 3.9, -2.6, 139.2], -0.1, 0.07, TINT.rope, 3);
}
/** A great flaked coil of mooring line. */
function bigCoil(m: Mason, x: number, yy: number, z: number) {
  const r = seeded(4); for (let k = 0; k < 15; k++) { const R = 0.76 - (k % 5) * 0.105 - Math.floor(k / 5) * 0.045, h = yy + 0.045 + Math.floor(k / 5) * 0.075, ox = (r() - 0.5) * 0.2, oz = (r() - 0.5) * 0.2, n = 26, t = tone(0xe6c890, 0.82 + r() * 0.3); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, w = (q: number) => Math.sin(q * 2 + k) * 0.03; m.beam('plain', [x + ox + Math.cos(a) * R, h + w(a), z + oz + Math.sin(a) * R], [x + ox + Math.cos(b) * R, h + w(b), z + oz + Math.sin(b) * R], 0.078, 0.078, i % 2 ? t : tone(t, 0.93), 6); } }
}
function tub(m: Mason, x: number, yy: number, z: number, r: number, h: number, full: boolean) {
  m.lathe('planks', [[r * 0.84, 0], [r, h], [r * 0.9, h], [r * 0.86, h * 0.72], [0, h * 0.72]], x, yy, z, 14, { tint: [0x9a7550, 0xc49a70, 0xd2aa80, 0x5c4430, 0x5c4430] }); for (const k of [0.2, 0.78]) m.lathe('metal', [[r * (0.85 + k * 0.16), h * k], [r * (0.86 + k * 0.16), h * k + 0.06]], x, yy, z, 14, { tint: 0x5a5148 });
  if (full) for (let i = 0; i < 9; i++) fish(m, x + Math.cos(i * 2.4) * r * 0.36, yy + h * 0.8 + (i % 3) * 0.05, z + Math.sin(i * 2.4) * r * 0.36, r * 1.05, i * 1.3);
}

// ---- boats ------------------------------------------------------------------------------------------------------
/** Bow bearing: 0 looks south, PI north, PI/2 east. */
const FLEET: [number, number, number, number, ('set' | 'furled' | 'bare' | null)?, ('nets' | 'pots' | 'crates')?, number?][] = [
  // under Wisteria Quay
  [42, 84, NORTH - 0.35, 8.6, 'set', 'crates'], [46.5, 73, NORTH - 0.5, 7.4, null, 'pots'], [56.5, 62.4, 2.2, 9.4, 'furled', 'nets'], [71.5, 57, 2.5, 8.6, 'bare', 'nets'], [39.2, 116.5, 0.2, 7, null, 'pots'], [88.9, 129, NORTH + 0.1, 9, 'furled', 'nets'],
  [91, 140.6, NORTH + 0.04, 5.6, null, 'nets'], [51.4, 82.6, 2.1, 6, null, 'crates'],
  // out in the basin
  [91, 98, -1.9, 9.2, 'set', 'nets'], [83, 112, 1.2, 5, null, 'nets'], [120, 66, 2.6, 8.4, 'set', 'pots'],
  // the eastern docks
  [106.6, 118.6, -1.25, 11.5, 'furled', 'crates', 0x3b4f66], [124, 119.6, 1.74, 7, null, 'pots'], [128.4, 73.4, 1.4, 8, 'bare', 'nets'], [129.6, 82, -1.7, 6.4, null, 'nets'],  // (the T-head at 121, 53 is kept clear for the hired skiff: portCity's SKIFF_STEPS)
  // by the market
  [74, 144, 1.9, 7.2, null, 'crates'], [98.4, 140, NORTH + 0.05, 8.4, 'furled', 'pots', 0x35584f],
];
function moorings(y: PortYard) {
  const { m } = y;
  FLEET.forEach(([u, v, yaw, L, sail, cargo, paint], i) => m.at(u, v, SEA + 0.18, yaw, () => { boat(m, L, { mast: !!sail, sail: sail ?? undefined, cargo, paint: paint ?? [undefined, 0x4a4a48, undefined, 0x56707a, undefined][i % 5], n: i + 40 }); CRAFT.add(m.solid(L * 0.27, 1.5, L * 0.9, 0, -0.7, 0).handle); }));
  // Free-standing mooring poles with their lines.
  for (const [u, v, h] of [[44.6, 80, 1.6], [47, 68, 1.8], [58, 64.6, 1.5], [74, 58, 1.7], [38, 121, 1.4], [86.6, 126, 2], [101.6, 122, 2.2], [119, 122.6, 1.5], [122, 70, 1.6], [115, 47, 1.6], [72, 141, 1.5], [104.6, 136, 1.7], [60, 140.4, 1.4]] as const) post(m, u, 0, v, h, 0.17, 5.5);
}

// ---- the net yard, on the south-west corner of the quay --------------------------------------------------------------
function netYard(y: PortYard) {
  const { m } = y, B = Q + 0.1, H = 6.6;
  const poles: P2[] = [[38.2, 131.6], [43.4, 137.4], [48.8, 142.8], [55, 147.2], [62, 149.4]], back: P2[] = [[35.6, 134.2], [41, 140.2], [46.6, 145.8], [53.6, 150.4], [61.4, 152.8]];
  poles.forEach(([u, v], i) => { const [bu, bv] = back[i]; m.beam('timber', [u, B - 1, v], [u + 0.15, B + H, v - 0.1], 0.24, 0.24, 0xd8b082, 8); m.beam('timber', [bu, B - 1, bv], [bu - 0.1, B + H - 0.5, bv + 0.1], 0.22, 0.22, 0xc59d73, 8); m.beam('timber', [u, B + H - 0.7, v], [bu, B + H - 0.9, bv], 0.14, 0.14, 0xe5bc8f, 6); lashing(m, u + 0.12, B + H - 0.85, v - 0.08, 0.13, 5, 0.08); m.solid(0.3, 4, 0.3, u, B, v); m.solid(0.3, 4, 0.3, bu, B, bv); });
  for (const [l, drop] of [[poles, 0.55], [back, 0.8]] as const) for (let i = 1; i < l.length; i++) {
    const a: V3 = [l[i - 1][0], B + H - drop, l[i - 1][1]], b: V3 = [l[i][0], B + H - drop, l[i][1]]; m.beam('timber', a, b, 0.15, 0.15, 0xebc29c, 6);
    const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz); if ((i + (l === back ? 1 : 0)) % 4 !== 3 && i < l.length - 1) netDrape(m, a, b, B + 0.6 + (i % 2) * 0.7, { belly: 0.7, gather: 0.24, floats: l === poles, nx: -dz / len, nz: dx / len, tint: i % 2 ? 0xfff0d0 : 0xe8cfa0 });
  }
  for (const [u, v, k] of [[40.4, 144.4, 0], [42.2, 146.4, 0], [44, 148, 0], [49.8, 151.4, 1], [38, 141.4, 2], [36.4, 139.6, 3], [57.2, 154, 0], [58.4, 153.6, 0], [33.4, 128.6, 2], [47.4, 150.4, 3]] as const) { const h = localGround(u, v) + 0.05; if (k === 0) pot(m, u, Math.max(h, B - 0.05), v, 0.62, 0.8, false); else if (k === 1) heap(m, u, Math.max(h, B - 0.05), v, 1.2, 0.5, 0xb98f5c, undefined, true); else if (k === 2) { barrel(m, u, Math.max(h, B - 0.05), v, 1); basket(m, u + 0.95, Math.max(h, B - 0.05), v, 1.1); } else crate(m, u, Math.max(h, B - 0.05), v, 1, 0.5); }
}

// ---- under the clear water ---------------------------------------------------------------------------------------------
function underwater(m: Mason) {
  const r = seeded(909);
  // A shelf of mossy boulders off the fish-market steps, breaking the surface close in.
  for (const [u, v, R, top] of [[88.6, 141.6, 1.5, -1.25], [86, 139.4, 1.2, -1.6], [84, 142.8, 1.7, -1.05], [88, 137.4, 1, -1.8], [85.4, 135.6, 1.3, -2], [82, 138, 1.4, -1.8], [80.4, 142.6, 1.5, -1.5], [87, 144.4, 1.7, -0.95], [82.6, 145.4, 1.7, -0.9], [78, 145.4, 1.5, -1.3], [83, 132.4, 1.2, -2.3], [79, 134.6, 1.1, -2.3], [89.6, 147.6, 1.4, -0.9], [76, 141, 1.2, -2]] as const) boulder(m, u, top - R * 0.62, v, R, 1);
  for (let i = 0; i < 46; i++) { const u = 40 + r() * 94, v = 50 + r() * 92, R = 0.5 + r() * 1.1, bed = localGround(u, v); if (bed < -2.4 && bed > -4.6 && !(u > 94 && u < 116 && v < 100)) boulder(m, u, bed + R * 0.1, v, R, 0.8); }
  // Fallen stone at the spit side of the bridge.
  for (const [u, v, R] of [[137, 17, 2], [140.5, 14, 2.4], [134, 14.6, 1.7], [143, 10.4, 2.2], [138.6, 21, 1.6]] as const) boulder(m, u, -0.8, v, R, 0.5, 0.7);
}
function wreck(y: PortYard) {
  const g = buildShip('sloop', 0x5e5144).group, [u, v] = toLocal(...AURELLE.wreck);
  y.place(g, u, -1.6, v, -0.6); g.rotation.z = 0.45; y.landmarks.set('wreck', g);
  y.m.box('planks', 8, 0.3, 5, u, 0.1, v, { yaw: -0.6, tint: 0xa58f74, solid: true });
  for (const [a, b, R] of [[-6, 3, 2.2], [5, -4, 2.6], [2, 6, 1.8], [-3, -6, 2]] as const) boulder(y.m, u + a, -1.3, v + b, R, 0.6, 0.6);
}

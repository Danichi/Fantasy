import { ACADEMY_FRAME, BELVEDERE, CASTLE_FRAME, PARADE, PLAZA_RECT, STREETS, along, shoreAt, streetAt, localGround, type P2 } from '../../portCity';
import type { PortYard } from './context';
import type { Cloth } from './atlas';
import type { V3 } from './mason';
import { TINT, gardenWall, house, seeded, type HouseOpts } from './parts';
import { bunting, lampLine, washing } from './wares';

// The town houses that fill the slopes and streets. Lots are laid along every
// street from the plan: walk both kerbs, set a house wherever one fits between
// its neighbours, the water, the courts and the landmark buildings.

export interface Lot { u: number; v: number; w: number; d: number; yaw: number; y: number; low: number; street: string; n: number }

/** Ground kept for the landmark buildings and their yards: [u, v, half width, half depth, yaw]. */
export const RESERVED: readonly [number, number, number, number, number][] = [
  [PLAZA_RECT.at[0], PLAZA_RECT.at[1], PLAZA_RECT.hu + 1, PLAZA_RECT.hv + 1, 0],
  [-28, -36, 50, 13, 0], // Exchange colonnade
  [-55, 101, 20, 10, 0], // Kingsgate
  [ACADEMY_FRAME.at[0], ACADEMY_FRAME.at[1], ACADEMY_FRAME.hu + 5, ACADEMY_FRAME.hv + 5, ACADEMY_FRAME.yaw],
  [PARADE.at[0], PARADE.at[1], PARADE.hu + 4, PARADE.hv + 4, PARADE.yaw],
  [BELVEDERE.at[0], BELVEDERE.at[1], BELVEDERE.hu + 4, BELVEDERE.hv + 4, BELVEDERE.yaw],
  [CASTLE_FRAME.at[0], CASTLE_FRAME.at[1], CASTLE_FRAME.hu + 12, CASTLE_FRAME.hv + 12, CASTLE_FRAME.yaw],
  [10, 92, 11, 44, 0], // the tavern row, west of the basin
  [78, 176, 42, 11, 0], // fish market and kitchen, south of the basin
  [23, -296, 20, 22, 0], // building slip and dry dock
  [-43, -302, 9, 9, 0], // the foundry
  [17.6, -61, 8.5, 6, 1.33], // customs house
  [-30.5, -161, 7.5, 6.5, 1.57], // sail loft
  [-29.2, -274, 7, 6, -1.57], // expedition office
  [-3.2, -309, 8, 6, 1.1], // shipwrights
];
const corners = (l: { u: number; v: number; w: number; d: number; yaw: number }, pad = 0): P2[] => {
  const c = Math.cos(l.yaw), s = Math.sin(l.yaw), a = l.w / 2 + pad, b = l.d / 2 + pad;
  return ([[-a, -b], [a, -b], [a, b], [-a, b]] as P2[]).map(([x, z]) => [l.u + x * c + z * s, l.v - x * s + z * c]);
};
/** Do two turned rectangles overlap? (separating axes) */
function clash(a: P2[], b: P2[]) {
  for (const poly of [a, b]) for (let i = 0; i < 2; i++) {
    const nx = poly[i + 1][1] - poly[i][1], ny = poly[i][0] - poly[i + 1][0];
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const p of a) { const q = p[0] * nx + p[1] * ny; a0 = Math.min(a0, q); a1 = Math.max(a1, q); }
    for (const p of b) { const q = p[0] * nx + p[1] * ny; b0 = Math.min(b0, q); b1 = Math.max(b1, q); }
    if (a1 <= b0 || b1 <= a0) return false;
  }
  return true;
}
/** Streets worth building along, how densely, and how far back a second row goes. */
const ROWS: { id: string; skip?: [number, number][]; rows?: number; gap?: number; size?: [number, number]; sides?: 1 | -1 }[] = [
  { id: 'gate' }, { id: 'exchange' }, { id: 'lowTown' }, { id: 'lowCross', rows: 2 }, { id: 'southStep' },
  { id: 'rise', rows: 2 }, { id: 'riseTop', rows: 2 }, { id: 'quay' }, { id: 'north', rows: 2 }, { id: 'northLow' }, { id: 'northMid' },
  { id: 'west', rows: 2, gap: 2.4 }, { id: 'castle', rows: 1, gap: 5 }, { id: 'highWay', rows: 1, gap: 6 },
  { id: 'tavern', rows: 1 }, { id: 'spitNorth', gap: 1.5, size: [7, 10] }, { id: 'spit', gap: 6, size: [7, 10] },
];
let cache: Lot[] | null = null;
export function lots(): Lot[] {
  if (cache) return cache;
  const out: Lot[] = [], polys: P2[][] = RESERVED.map(([u, v, a, b, yaw]) => corners({ u, v, w: a * 2, d: b * 2, yaw }));
  const r = seeded(77);
  for (const row of ROWS) {
    const st = STREETS.find((s) => s.id === row.id)!;
    for (let back = 0; back < (row.rows ?? 1); back++) for (const side of [1, -1] as const) {
      let next = 2;
      for (const p of along(st.pts, 1.5)) {
        if (p.s < next) continue;
        const [lo, hi] = row.size ?? [8.5, 14], w = lo + r() * (hi - lo), d = 8.5 + r() * 3.5;
        // the house's +z (front) looks back at the street
        const nx = -p.dir[1] * side, ny = p.dir[0] * side, off = st.half + 0.7 + d / 2 + back * (12.5 + r() * 2);
        const u = p.u + nx * off + p.dir[0] * w * 0.5, v = p.v + ny * off + p.dir[1] * w * 0.5, yaw = Math.atan2(-nx, -ny);
        const lot = { u, v, w, d, yaw, y: 0, low: 0, street: row.id, n: Math.round(u * 13 + v * 7) }, c = corners(lot, 0.25);
        // On land, clear of the water, and not across a street.
        if (c.some(([a, b]) => { const s = shoreAt(a, b); return s.land < 1.4 || streetAt(a, b).edge < 0.1; }) || streetAt(u, v).edge < 2) continue;
        if (polys.some((q) => clash(c, q))) continue;
        const front = [localGround(u - nx * (d / 2 + 0.8), v - ny * (d / 2 + 0.8)), localGround(...c[2]), localGround(...c[3])], hs = c.map(([a, b]) => localGround(a, b));
        lot.y = front[0]; lot.low = Math.min(...hs, ...front);
        if (Math.max(...hs) - lot.y > 9 || lot.y - lot.low > 7) continue;
        out.push(lot); polys.push(corners(lot));
        next = p.s + w + (row.gap ?? 0.5) + (r() < 0.12 ? 3 : 0);
      }
    }
  }
  // Then the blocks between: houses packed up the slopes, facing the water, with
  // gardens where the ground is too steep or the dice say so.
  for (const [u0, u1, v0, v1, step, fill] of INFILL) for (let v = v0; v < v1; v += step) for (let u = u0; u < u1; u += step) {
    const pu = u + (r() - 0.5) * step * 0.7, pv = v + (r() - 0.5) * step * 0.7;
    if (r() > fill) continue;
    const s = shoreAt(pu, pv);
    if (s.land < 9 || streetAt(pu, pv).edge < 4) continue;
    // Look downhill; on the flat, toward the harbour.
    const gx = localGround(pu + 5, pv) - localGround(pu - 5, pv), gz = localGround(pu, pv + 5) - localGround(pu, pv - 5), slope = Math.hypot(gx, gz) / 10;
    if (slope > 0.62) continue;
    const yaw = slope > 0.08 ? Math.round(Math.atan2(-gx, -gz) / 0.26) * 0.26 : [Math.PI / 2, 0, Math.PI / 2, Math.PI][Math.floor(r() * 4)] + (r() - 0.5) * 0.12;
    const w = 7.5 + r() * 5.5, d = 7.5 + r() * 3, lot = { u: pu, v: pv, w, d, yaw, y: 0, low: 0, street: 'infill', n: Math.round(pu * 11 + pv * 17) }, c = corners(lot, 0.4);
    if (c.some(([a, b]) => shoreAt(a, b).land < 3 || streetAt(a, b).edge < 0.4) || polys.some((q) => clash(c, q))) continue;
    const hs = c.map(([a, b]) => localGround(a, b)), f = localGround(pu + Math.sin(yaw) * (d / 2 + 0.8), pv + Math.cos(yaw) * (d / 2 + 0.8));
    lot.y = Math.max(f, Math.min(...hs) + 0.2); lot.low = Math.min(...hs, f);
    if (Math.max(...hs) - lot.low > 7.5) continue;
    out.push(lot); polys.push(corners(lot));
  }
  return (cache = out);
}
/** Blocks filled between the streets: u0, u1, v0, v1, spacing, share built. */
const INFILL: [number, number, number, number, number, number][] = [
  [-52, 24, 50, 160, 6, 0.95], [-120, -50, -40, 100, 6, 0.9], [-90, 22, -230, -54, 5.5, 0.95], [-130, 40, -440, -230, 6, 0.85], [-250, -90, -50, 140, 6.5, 0.8], [-60, 30, 160, 176, 8, 0.4], [146, 200, 20, 130, 7, 0.9], [-230, -110, -420, -230, 9, 0.45], [-190, -40, 130, 200, 9, 0.35],
];
/** Is a point inside (or within `pad` of) a house or a landmark's ground? */
export function builtOver(u: number, v: number, pad = 0) {
  if (!index) {
    index = new Map();
    const add = (l: { u: number; v: number; w: number; d: number; yaw: number }) => { const q = Math.hypot(l.w, l.d) / 2 + 3; for (let i = Math.floor((l.u - q) / CELL); i <= Math.floor((l.u + q) / CELL); i++) for (let j = Math.floor((l.v - q) / CELL); j <= Math.floor((l.v + q) / CELL); j++) { const k = i * 1000 + j; if (!index!.has(k)) index!.set(k, []); index!.get(k)!.push(l); } };
    lots().forEach(add); RESERVED.forEach(([a, b, hu, hv, yaw]) => add({ u: a, v: b, w: hu * 2, d: hv * 2, yaw }));
  }
  return (index.get(Math.floor(u / CELL) * 1000 + Math.floor(v / CELL)) ?? []).some((l) => { const c = Math.cos(l.yaw), s = Math.sin(l.yaw), x = u - l.u, z = v - l.v; return Math.abs(x * c - z * s) < l.w / 2 + pad && Math.abs(x * s + z * c) < l.d / 2 + pad; });
}
const CELL = 20;
let index: Map<number, { u: number; v: number; w: number; d: number; yaw: number }[]> | null = null;
const AWNINGS: Cloth[] = ['navy', 'gold', 'navy', 'tan', 'canvas', 'teal'];
/** Where a street runs above or below its neighbours' ground, a wall holds the difference. */
function terraceWalls(y: PortYard) {
  const { m } = y, STEP = 3;
  for (const st of STREETS) {
    if (['approach', 'quay', 'pier', 'mole', 'tavern', 'bridgeHead'].includes(st.id)) continue;
    const pts = along(st.pts, STEP);
    for (const side of [1, -1]) {
      // Each stretch: how far the ground beside it falls (+) or rises (-).
      const kerb = pts.map((p) => {
        const o = st.half + 0.55, u = p.u - p.dir[1] * side * o, v = p.v + p.dir[0] * side * o, far = 4.6, g = localGround(u - p.dir[1] * side * far, v + p.dir[0] * side * far);
        const clear = STREETS.every((q) => q === st || Math.abs(streetAt(u, v).edge) > 0.35) && streetAt(u, v).edge > 0.2 && !builtOver(u, v, 0.35) && shoreAt(u, v).land > 3;
        return { u, v, y: p.y, fall: p.y - g, clear };
      });
      for (let i = 1; i < kerb.length; i++) {
        const a = kerb[i - 1], b = kerb[i], fall = (a.fall + b.fall) / 2;
        if (!a.clear || !b.clear || Math.hypot(a.u - b.u, a.v - b.v) < 1) continue;
        if (fall > 1.5) gardenWall(m, [a.u, a.y, a.v], [b.u, b.y, b.v], 0.95, { sink: 2.4, tint: TINT.aged });
        else if (fall < -1.7) gardenWall(m, [a.u, a.y, a.v], [b.u, b.y, b.v], Math.min(3.4, -fall * 0.72), { sink: 0.6, tint: TINT.honey, thick: 0.8 });
      }
    }
  }
}
export function buildTown(y: PortYard) {
  const { m } = y;
  terraceWalls(y);
  for (const l of lots()) {
    const r = seeded(l.n), busy = ['gate', 'exchange', 'quay', 'southStep', 'lowTown', 'rise'].includes(l.street), hill = ['west', 'castle', 'highWay', 'riseTop'].includes(l.street), infill = l.street === 'infill';
    const o: HouseOpts = {
      n: l.n, floors: busy ? 2 + Math.floor(r() * 1.7) : hill ? 2 + (r() < 0.3 ? 1 : 0) : 2 + (r() < 0.45 ? 1 : 0),
      front: busy && r() < 0.62 ? 'shop' : l.street === 'quay' && r() < 0.5 ? 'arcade' : 'home', awning: AWNINGS[Math.floor(r() * AWNINGS.length)],
      oriel: !infill && r() < (busy ? 0.42 : 0.2), wisteria: r() < (infill ? 0.08 : 0.2), plain: infill && r() < 0.6, banner: busy && r() < 0.28, footing: l.y - l.low + 1.4, roof: r() < 0.12 ? 'cross' : undefined,
    };
    // Limewash by the water and in the low lanes, squared stone up the hill, bare rubble by the forges.
    o.masonry = ['lowTown', 'lowCross', 'tavern', 'spit', 'spitNorth'].includes(l.street) ? ['washed', 'washed', 'washed', 'plaster', 'plaster', 'rubble'] : hill ? ['ashlar', 'ashlar', 'plaster', 'washed', 'rubble'] : l.street.startsWith('north') ? ['rubble', 'rubble', 'washed', 'ashlar', 'plaster'] : undefined;
    m.grain = infill ? 0.95 : 0.7;
    m.at(l.u, l.v, l.y, l.yaw, () => {
      const h = house(m, l.w, l.d, o);
      if (!infill) y.door(h.door[0], 0.1, h.door[1], { kind: o.front === 'shop' ? 'shop' : 'home', name: l.street === 'lowTown' || l.street === 'lowCross' ? 'A Lantern Ward Lodging' : hill ? 'An Academy Heights House' : 'A Merchant’s House', w: Math.round(l.w), d: Math.round(l.d), floors: 2 });
    });
  }
  overhead(y);
  m.grain = 0.6;
}
/** Lines across the narrow streets, wall to wall: washing in the lanes, flags on the streets that show themselves off. */
function overhead(y: PortYard) {
  const { m } = y, r = seeded(515);
  for (const [id, gap, what] of [['lowTown', 8, 'washing'], ['lowCross', 8, 'washing'], ['northLow', 9, 'washing'], ['northMid', 9, 'washing'], ['spitNorth', 10, 'washing'], ['spit', 16, 'washing'], ['tavern', 9, 'lamps'], ['gate', 11, 'flags'], ['exchange', 13, 'flags'], ['southStep', 7, 'flags'], ['rise', 15, 'flags']] as const) {
    const st = STREETS.find((s) => s.id === id)!;
    for (const [step, p] of along(st.pts, gap, gap * 0.6).entries()) {
      const reach = (side: 1 | -1) => { for (let d = st.half; d < st.half + 2.6; d += 0.2) if (builtOver(p.u - p.dir[1] * side * d, p.v + p.dir[0] * side * d)) return d; return 0; }, a = reach(1), b = reach(-1);
      if (!a || !b || r() < 0.12) continue;
      const h = p.y + 5.3 + r() * 1.3, slant = (r() - 0.5) * 3, A: V3 = [p.u - p.dir[1] * a, h, p.v + p.dir[0] * a], B: V3 = [p.u + p.dir[1] * b + p.dir[0] * slant, h + (r() - 0.5) * 0.8, p.v - p.dir[0] * b + p.dir[1] * slant];
      if (what === 'washing') washing(m, A, B, r); else if (what === 'lamps') lampLine(m, A, B); else bunting(m, A, B, 0.8);
      if (what === 'washing' && step % 2 === 0) m.at(p.u, p.v, 0, 0, () => lampLine(m, [A[0] - p.u + p.dir[0] * 3, h - 0.9, A[2] - p.v + p.dir[1] * 3], [B[0] - p.u + p.dir[0] * 3, h - 0.9, B[2] - p.v + p.dir[1] * 3], 1));
    }
  }
}

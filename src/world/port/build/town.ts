import { ACADEMY_FRAME, CASTLE_FRAME, PARADE, PLAZA_RECT, STREETS, along, shoreAt, streetAt, localGround, type P2 } from '../../portCity';
import type { PortYard } from './context';
import type { Cloth } from './atlas';
import { house, seeded, type HouseOpts } from './parts';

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
  [CASTLE_FRAME.at[0], CASTLE_FRAME.at[1], CASTLE_FRAME.hu + 12, CASTLE_FRAME.hv + 12, CASTLE_FRAME.yaw],
  [10, 92, 11, 44, 0], // the tavern row, west of the basin
  [78, 176, 42, 11, 0], // fish market and kitchen, south of the basin
  [2, -300, 14, 22, 0], // dry dock
  [-30, -300, 10, 12, 0], // the foundry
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
  return (cache = out);
}
const AWNINGS: Cloth[] = ['navy', 'gold', 'navy', 'tan', 'canvas', 'teal'];
export function buildTown(y: PortYard) {
  const { m } = y;
  for (const l of lots()) {
    const r = seeded(l.n), busy = ['gate', 'exchange', 'quay', 'southStep', 'lowTown', 'rise'].includes(l.street), hill = ['west', 'castle', 'highWay', 'riseTop'].includes(l.street);
    const o: HouseOpts = {
      n: l.n, floors: busy ? 2 + Math.floor(r() * 1.7) : hill ? 2 + (r() < 0.3 ? 1 : 0) : 2 + (r() < 0.45 ? 1 : 0),
      front: busy && r() < 0.62 ? 'shop' : l.street === 'quay' && r() < 0.5 ? 'arcade' : 'home', awning: AWNINGS[Math.floor(r() * AWNINGS.length)],
      oriel: r() < (busy ? 0.42 : 0.2), wisteria: r() < 0.2, banner: busy && r() < 0.28, footing: l.y - l.low + 1.4, roof: r() < 0.12 ? 'cross' : undefined,
    };
    m.at(l.u, l.v, l.y, l.yaw, () => {
      const h = house(m, l.w, l.d, o);
      y.door(h.door[0], 0.1, h.door[1], { kind: o.front === 'shop' ? 'shop' : 'home', name: l.street === 'lowTown' || l.street === 'lowCross' ? 'A Lantern Ward Lodging' : hill ? 'An Academy Heights House' : 'A Merchant’s House', w: Math.round(l.w), d: Math.round(l.d), floors: 2 });
    });
  }
}

import { ACADEMY_FRAME, CASTLE_FRAME, PARADE, STREETS, along, inFrame, localGround, pavingAt, shoreAt, streetAt, at } from '../../portCity';
import type { PortYard } from './context';
import { bush, cypress, seeded, tree } from './parts';
import { builtOver } from './town';

// Cypress, olive and garden: the green that threads the stone. Trees stand in
// the gaps the houses leave, thicker up the slopes, never in a street, a court
// or a doorway. The wild meadow and grass around belong to the world's own
// vegetation (glen/stylizedNature.ts).
export function buildGreenery(y: PortYard) {
  const { m } = y, r = seeded(4141), taken: [number, number, number][] = [];
  const free = (u: number, v: number, pad: number) => shoreAt(u, v).land > 5 && streetAt(u, v).edge > 1.2 && !builtOver(u, v, pad) && !taken.some(([a, b, q]) => (a - u) ** 2 + (b - v) ** 2 < (q + pad) ** 2);
  const plant = (kind: 'cypress' | 'broad' | 'olive', u: number, v: number, h: number, solid = true) => {
    if (v > 112 && v < 240 && Math.abs(u - (5.6 - 0.417 * (246.4 - v))) < 8) return; // the brow's view of the gate stays open
    const g = localGround(u, v);
    if (kind === 'cypress') cypress(m, u, g, v, h, r); else tree(m, u, g, v, h, kind, r);
    taken.push([u, v, kind === 'cypress' ? 1 : h * 0.3]);
    if (solid) m.solid(0.5, 3, 0.5, u, g, v);
  };
  // Cypress stand in files: along the Academy's walls, up its steps, round the castle hill.
  const file = (pts: [number, number][], gap: number, h: number) => { for (const p of along(pts, gap, 1)) if (free(p.u, p.v, 0.7) && r() < 0.86) plant('cypress', p.u + (r() - 0.5) * 0.8, p.v + (r() - 0.5) * 0.8, h * (0.8 + r() * 0.45)); };
  const A = ACADEMY_FRAME, a = (x: number, z: number) => inFrame(A, x, z), P = (x: number, z: number) => inFrame(PARADE, x, z);
  file([a(-A.hu - 7, -30), a(-A.hu - 7, 38), a(-40, 41), a(-8, 41)], 4.2, 11);
  file([a(52, 41), a(A.hu + 7, 39), a(A.hu + 8, -34)], 3.8, 12);
  file([a(A.hu + 14, 30), a(A.hu + 14, -30)], 4.4, 11);
  file([P(-PARADE.hu - 7, -8), P(-PARADE.hu - 7, 20), P(-14, 20)], 4.4, 9);
  file([P(12, 20), P(PARADE.hu + 7, 20), P(PARADE.hu + 7, -10)], 4.4, 9);
  for (const s of ['riseTop', 'west', 'highWay'] as const) for (const side of [-1, 1]) for (const p of along(STREETS.find((q) => q.id === s)!.pts, 9, 4)) {
    const u = p.u - p.dir[1] * side * 5.6, v = p.v + p.dir[0] * side * 5.6;
    if (r() < 0.7 && free(u, v, 0.8)) plant('cypress', u, v, 7 + r() * 4);
  }
  // Everything else grows where the houses left room.
  let grown = 0;
  for (let v = -430; v < 235; v += 7.5) for (let u = -270; u < 205; u += 7.5) {
    const pu = u + (r() - 0.5) * 7, pv = v + (r() - 0.5) * 7, k = r();
    if (streetAt(pu, pv).edge > 60 && k > 0.4) continue;
    const slope = Math.abs(localGround(pu + 3, pv) - localGround(pu - 3, pv)) + Math.abs(localGround(pu, pv + 3) - localGround(pu, pv - 3)), paved = pavingAt(...at(pu, pv)) > 0.6, south = pv > 130;
    if (k > (paved ? 0.34 : slope > 2 ? 0.62 : 0.4) || !free(pu, pv, 1.7) || grown > 620) continue;
    const pickKind = r(), kind = south ? (pickKind < 0.45 ? 'olive' : pickKind < 0.75 ? 'cypress' : 'broad') : pickKind < 0.3 ? 'cypress' : pickKind < 0.42 ? 'olive' : 'broad';
    plant(kind, pu, pv, kind === 'cypress' ? 7 + r() * 6 : kind === 'olive' ? 4.2 + r() * 1.6 : 5 + r() * 3.4);
    grown++;
    for (let i = 0; i < 3; i++) { const bu = pu + (r() - 0.5) * 7, bv = pv + (r() - 0.5) * 7; if (streetAt(bu, bv).edge > 0.8 && shoreAt(bu, bv).land > 4 && !builtOver(bu, bv, 0.4)) bush(m, bu, localGround(bu, bv), bv, 0.9 + r() * 0.9, r() < 0.12 ? 'lavender' : r() < 0.3 ? 'ivy' : 'broad'); }
  }
  // Scrub over the castle's hill.
  for (let i = 0; i < 170; i++) {
    const q = r() * Math.PI * 2, d = 58 + r() * 62, u = CASTLE_FRAME.at[0] + Math.cos(q) * d, v = CASTLE_FRAME.at[1] + Math.sin(q) * d * 0.85;
    if (shoreAt(u, v).land > 10 && streetAt(u, v).edge > 1.5 && !builtOver(u, v, 1)) { if (r() < 0.24) plant(r() < 0.4 ? 'cypress' : 'broad', u, v, 5 + r() * 3, false); else bush(m, u, localGround(u, v), v, 1.4 + r() * 1.5); }
  }
}

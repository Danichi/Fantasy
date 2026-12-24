import { AURELLE, inPortZone, shoreAt, streetAt, toLocal, at } from '../portCity';
import { builtOver } from './build/town';

// Where the city ends and the country begins. The world's own trees, ore,
// herbs and beasts ask here before settling near Port Aurelle: nothing wild
// inside the city or beside its streets, but the hills round about are open
// country like any other.

/** The built-up city in local metres: the slopes from the castle hill to the south brow, and the quays. */
const CORE = { u0: -285, u1: 215, v0: -560, v1: 250 };

/** Is a point on the city's ground (streets, courts, houses, gardens, quays), or within `pad` metres of it? */
export function cityGround(x: number, z: number, pad = 0) {
  if (!inPortZone(x, z)) return false;
  const [u, v] = toLocal(x, z);
  if (u > CORE.u0 - pad && u < CORE.u1 + pad && v > CORE.v0 - pad && v < CORE.v1 + pad) return true;
  // Outside the core: the road over the brow, the breakwater and the lighthouse rock.
  if (streetAt(u, v).edge < 6 + pad) return true;
  const s = shoreAt(u, v);
  return s.rock > -4 - pad || s.mole > -2 - pad || builtOver(u, v, 2 + pad);
}
/** Open discs that together cover the city, for systems that keep lists of [x, z, radius] to stay out of. */
export const CITY_DISCS: [number, number, number][] = (() => {
  const out: [number, number, number][] = [];
  for (let v = CORE.v0 + 55; v < CORE.v1; v += 110) for (let u = CORE.u0 + 55; u < CORE.u1; u += 110) if (shoreAt(u, v).d > -40) out.push([...at(u, v), 80]);
  for (const [u, v] of [[-330, 206], [-400, 196]]) out.push([...at(u, v), 40]);
  out.push([...AURELLE.lighthouse, 60]);
  return out;
})();

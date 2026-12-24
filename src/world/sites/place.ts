import { heightAt, roadDist, streetDist } from '../terrainHeight';
import { regionAt, SEA_LEVEL, MPP, ORIGIN_PX } from '../worldMap';
import { habitatAt, keptOut } from '../herbs/flora';
import { dangerAt } from '../wilds/danger';
import { mulberry32 } from '../../core/math';
import REGIONS from '../data/regions.json';
import LAID from '../data/sites.json';
import { MOVED_SITES } from '../coast/places';
import type { Site, SiteKind, SiteType } from './types';

// Where the sites go: a fixed seed, so every playthrough has the same world.
// Each kind looks for country it likes in Cresha (never in water, on roads, in
// towns, fields or anybody else's clearing), keeps its distance from the
// other sites, and wants reasonably level ground.

/** Cresha's box, in world metres. */
const BOX = { x0: -4000, x1: 4200, z0: -2200, z1: 1100 };
/** Sites keep this far apart (metres). */
const SPACING = 150;
/** And this far from Elder Glen's centre. */
const GLEN_R = 330;

const PLACES = REGIONS.places.map((p) => [(p.px[0] - ORIGIN_PX[0]) * MPP, (p.px[1] - ORIGIN_PX[1]) * MPP] as [number, number]);

/** The seed the world was first laid out with. */
const FIRST = 4471;

export function placeSites(types: SiteType[], avoid: [number, number, number][], seed = FIRST): Site[] {
  const out: Site[] = [];
  if (seed === FIRST) {
    // The world's own sites are written down (data/sites.json), as the search
    // below first found them. One refused spot sends every later site somewhere
    // else, so reshaping one hill would otherwise move the wells of the whole
    // country, and saves remember sites by number.
    for (const [kind, n, x0, z0, yaw, own] of LAID as [SiteKind, number, number, number, number, number][]) {
      if (!types.some((t) => t.kind === kind && n < t.count)) continue;
      const [x, z] = MOVED_SITES[kind + n] ?? [x0, z0];
      out.push({ id: `${kind}${n}`, kind, n, x, z, y: heightAt(x, z), yaw, seed: own, danger: dangerAt(x, z) });
    }
    for (const t of types) for (const [n, { x, z, yaw }] of (t.at && !out.some((s) => s.kind === t.kind) ? [t.at].flat() : []).entries())
      out.push({ id: `${t.kind}${n}`, kind: t.kind, n, x, z, y: heightAt(x, z), yaw, seed: (seed * 17 + out.length * 7919) >>> 0, danger: dangerAt(x, z) });
    return out;
  }
  const rnd = mulberry32(seed);
  const free = (x: number, z: number, r: number) => {
    for (const s of out) if ((s.x - x) ** 2 + (s.z - z) ** 2 < SPACING * SPACING) return false;
    for (const [cx, cz, cr] of avoid) if ((x - cx) ** 2 + (z - cz) ** 2 < (cr + r + 25) ** 2) return false;
    for (const [px, pz] of PLACES) if ((x - px) ** 2 + (z - pz) ** 2 < 170 * 170) return false;
    return true;
  };
  // The fixed ones first (the discovery sites), then the rarer and bigger kinds.
  for (const t of types) {
    if (!t.at) continue;
    for (const [n, { x, z, yaw }] of [t.at].flat().entries()) out.push({ id: `${t.kind}${n}`, kind: t.kind, n, x, z, y: heightAt(x, z), yaw, seed: (seed * 17 + out.length * 7919) >>> 0, danger: dangerAt(x, z) });
  }
  const order = [...types].filter((t) => !t.at).sort((a, b) => a.count - b.count || b.clear - a.clear);
  for (const t of order) {
    let placed = 0;
    for (let tries = 0; tries < t.count * 90 && placed < t.count; tries++) {
      const x = BOX.x0 + rnd() * (BOX.x1 - BOX.x0), z = BOX.z0 + rnd() * (BOX.z1 - BOX.z0);
      const roll = rnd(), yawRoll = rnd();
      const region = regionAt(x, z);
      if (region !== 'cresha' && region !== 'elderGlen') continue;
      if (Math.hypot(x, z) < Math.max(GLEN_R, t.minFar ?? 0)) continue;
      const hab = habitatAt(x, z);
      if (!hab || !t.habitats.includes(hab)) continue;
      if (keptOut(x, z)) continue;
      const rd = roadDist(x, z);
      if (rd < 32 + t.clear || (t.nearRoad && rd > t.nearRoad)) continue;
      if (streetDist(x, z) < 30) continue;
      const h = heightAt(x, z);
      if (h < SEA_LEVEL + 1.5) continue;
      // Level enough to stand on.
      const r = Math.max(6, t.clear * 0.7);
      let lo = h, hi = h, wet = false;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const hh = heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r);
        lo = Math.min(lo, hh);
        hi = Math.max(hi, hh);
        if (hh < SEA_LEVEL + 0.8) wet = true;
      }
      if (wet || hi - lo > 2.5 + r * 0.12) continue;
      if (t.score && roll > t.score(x, z, h)) continue;
      if (!free(x, z, t.clear)) continue;
      out.push({ id: `${t.kind}${placed}`, kind: t.kind, n: placed, x, z, y: h, yaw: yawRoll * Math.PI * 2, seed: (seed * 31 + out.length * 977) >>> 0, danger: dangerAt(x, z) });
      placed++;
    }
  }
  return out;
}

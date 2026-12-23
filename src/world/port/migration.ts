import type { SaveData } from '../../save';
import {
  AURELLE,
  PORT_BERTHS,
  PORT_REVISION,
  at,
  portOwnedBerth,
  type P2,
} from '../portCity';

// Port Aurelle stood at the end of the King's Road until revision 3 moved it
// up the coast. Its old ground is shore and shallow water now, so anything a
// save left there goes to the matching place in the new city.

/** The old city, its causeway and its quays (world metres). */
const inOldCity = (x: number, z: number) =>
  (x > 2690 && x < 3010 && z > -60 && z < 390) || (x > 2536 && x <= 2690 && z > 128 && z < 184);
/** The old harbour and its moorings. */
const inOldHarbour = (x: number, z: number) => x > 2900 && x < 3320 && z > 40 && z < 390;

/** Old places, and where each one is now. */
const MOVED: [old: P2, now: P2][] = [
  [[2548, 168], at(-52, 122)], // the causeway waystone: Kingsgate's, on the road
  [[2620, 150], at(-50, 118)], // the causeway
  [[2710, 150], AURELLE.arrival],
  [[2716, 164], AURELLE.arrival], // the stable
  [[2792, 172], at(-28, 6)], // the market
  [[2746, 256], at(-38, -12)], // the guild hall
  [[2784, 256], at(24, 92)], // the Salty Anchor
  [[2876, 300], at(-6, 126)], // the Drowned Lantern and the alleys
  [[2838, 274], at(-9, 114)], // the cistern
  [[2918, 300], at(72, 158)], // the fish market
  [[2938, 312], AURELLE.regatta],
  [[2842, 224], at(28, -66)], // the old customs house
  [[2908, 182], at(28, -58)], // the customs house and the bell
  [[2938, 190], AURELLE.memorial],
  [[2938, 150], AURELLE.kettle], // the Kettle's quay
  [[2898, 132], AURELLE.warehouse],
  [[2870, 150], at(-46, -160)], // the sail loft
  [[2886, 30], at(-40, -280)], // the forge
  [[2920, 48], at(-6, -290)], // the dry dock
  [[2800, 90], AURELLE.cadetCourt], // the Academy
  [[2740, 76], at(-124, -178)], // the garden
  [[2884, 52], AURELLE.castleGate],
  [[2960, -18], AURELLE.keeperHouse], // the light
];
/** The new place for a point in the old city. */
export function movedAurelle(x: number, z: number): P2 {
  let best = AURELLE.arrival as P2, d = Infinity;
  for (const [old, now] of MOVED) {
    const q = Math.hypot(x - old[0], z - old[1]);
    if (q < d) (d = q), (best = now);
  }
  return best;
}

/** Migrate once, before sailing and world flags are restored. Keep quest IDs and stages. */
export function migrateAurelle(save: SaveData | null) {
  if (!save || Number(save.world?.flags?.['pa:revision'] ?? 0) >= PORT_REVISION)
    return;
  const world = save.world;
  world.flags ??= {};
  const pos = world.pos;
  // The loader stands the hero on the ground under this height.
  const stand = (p: P2) => (world.pos = [p[0], 2, p[1]]);
  const sailing = world.sailing;
  let aboard = false;
  if (sailing) {
    // Whoever saved on a deck in the old harbour steps ashore by the new berth.
    const moveHeroFrom = (boat: { x: number; z: number }, berth: readonly number[]) => {
      if (!pos || aboard || Math.hypot(pos[0] - boat.x, pos[2] - boat.z) >= 35) return;
      aboard = true;
      stand(berth === PORT_BERTHS[PORT_BERTHS.length - 1] ? at(150, 92) : AURELLE.kettle);
    };
    let next = 0;
    for (const ship of sailing.ships) {
      // Berthed there, or anchored where the old quays' water has silted up.
      if (ship.port !== 'portAurelle' && !(ship.port === null && inOldHarbour(ship.x, ship.z) && ship.x < 2990)) continue;
      const berth = portOwnedBerth(next++);
      moveHeroFrom(ship, berth);
      const [x, z, yaw] = berth;
      Object.assign(ship, { x, z, yaw, port: 'portAurelle' });
    }
    // A rental's port records its origin even while it is out on a voyage.
    const rental = sailing.rental;
    if (rental?.port === 'portAurelle' && inOldHarbour(rental.x, rental.z)) {
      const berth = PORT_BERTHS[PORT_BERTHS.length - 1];
      moveHeroFrom(rental, berth);
      const [x, z, yaw] = berth;
      Object.assign(rental, { x, z, yaw });
    }
  }
  // The old saved point is a wall, a shore or water now. Only move saves that
  // stood in the old city; leave voyages and other regions alone.
  if (pos && !aboard && inOldCity(pos[0], pos[2])) stand(movedAurelle(pos[0], pos[2]));
  world.flags['pa:revision'] = PORT_REVISION;
}

/** Small sites that were on this coast first and had to step aside: kind and number to x, z. */
export const MOVED_SITES: Record<string, [number, number]> = {
  // (the Wrong Wood swallowed the ground these two stood on)
  vault0: [2246, -930],
  charcoal0: [2496, -1080],
  // The bridge has a gully to cross again.
  bridge1: [2328, -135],
};

/** The four beacons along the road: x, z, facing (the stair's foot looks at the road), name. */
export const BEACONS: { x: number; z: number; yaw: number; name: string }[] = [
  { x: 2441, z: 64, yaw: -1.2, name: 'Gull Beacon' },
  { x: 2524, z: -505, yaw: -2.0, name: 'Cove Beacon' },
  { x: 3084, z: -952, yaw: -1.5, name: 'Hulk Beacon' },
  { x: 3640, z: -1034, yaw: 0.35, name: 'Lavender Beacon' },
];
/** Metres along the coast road each beacon keeps: from, to. */
export const STRETCHES: [number, number][] = [[-1e4, 395], [395, 860], [860, 1330], [1330, 1e4]];
/** The barrow's mouth, in the White Stag's shoulder, and the eye above it. */
export const BARROW = { x: 3262, z: -1205, yaw: 0.1 };
export const TUNNEL = { foot: { x: 2524, z: -404, yaw: 1.3 }, head: { x: 2236, z: -254, yaw: -0.6 } };
export const FARM = { x: 3452, z: -1141, yaw: 0.35 };

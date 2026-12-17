/** Shared names and positions: signs, local directions, sound and visible work agree. */
export interface GlenLandmark {
  id: string;
  name: string;
  at: [number, number];
  directions: string;
}

export const GLEN_CIRCUIT: GlenLandmark[] = [
  {
    id: 'bell',
    name: 'Market Bell',
    at: [-11, 0],
    directions:
      'The bell stands west of the market oak, between the square and the guild. Take the east lane to the bridge or the south lane to the farms.',
  },
  {
    id: 'sheaf',
    name: 'South Farms',
    at: [-42, 87],
    directions: 'Follow the lane north from the pastures to the market oak. The windmill stands across the river.',
  },
  {
    id: 'gate',
    name: 'Stone Bridge',
    at: [64, 12],
    directions: 'The square lies west of the stone bridge. Cross to the east bank for the spring and the road to Port Aurelle.',
  },
  {
    id: 'rest',
    name: 'Spring Court',
    at: [96, 4],
    directions:
      'The spring is just north of the bridge road. Follow the river north for the mill or head west to the market oak.',
  },
];

export function glenDirections(x: number, z: number) {
  return GLEN_CIRCUIT.reduce((best, p) =>
    Math.hypot(x - p.at[0], z - p.at[1]) < Math.hypot(x - best.at[0], z - best.at[1]) ? p : best,
  ).directions;
}

export interface LocalSound {
  kind: 'crowd' | 'river' | 'fire';
  x: number;
  z: number;
  radius: number;
  gain: number;
  daytime?: boolean;
}

/** Use-worn ground, shared by the terrain splat, grass and foot contacts. */
export const GLEN_WEAR: [number, number, number][] = [
  [-42, 87, 8],
  [96, 4, 6],
  [-25, 5, 4],
];

export const GLEN_SOUNDS: LocalSound[] = [
  { kind: 'river', x: 96, z: 4, radius: 13, gain: 0.25 },
  { kind: 'river', x: 64, z: 12, radius: 42, gain: 0.42 },
];

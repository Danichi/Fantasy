import type * as THREE from 'three';
import type { Range } from './fauna';

// What the valley's working farms hand to the fauna, the townsfolk and the quests (built by glen/district.ts).

export interface Farmstead {
  /** pastures and pens for the fauna system */
  ranges: Record<'cows' | 'sheep' | 'horses' | 'pigs' | 'chickens' | 'dogs', Range>;
  /** no trees or bushes inside these (x, z, radius) */
  clearings: [number, number, number][];
  /** named NPC work spots */
  spots: { mill: THREE.Vector3[]; barn: THREE.Vector3[]; granary: THREE.Vector3[]; pasture: THREE.Vector3[]; stable: THREE.Vector3[] };
  update(dt: number, wind: number): void;
  /** the waterwheel (quests: "Mill Wheel Jam") */
  wheelPos: THREE.Vector3;
  setWheelJammed(on: boolean): void;
}

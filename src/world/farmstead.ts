import type * as THREE from 'three';

/** A fenced pen or open pasture. */
export interface Range {
  center: THREE.Vector3;
  radius: number;
  /** rectangle pens: half extents and yaw */
  half?: THREE.Vector2;
  yaw?: number;
}

// What the valley's working farms hand to the rest of the world (built by glen/district.ts).

export interface Farmstead {
  /** pastures and pens (empty until the animals are rebuilt; raids gather round them) */
  ranges: Record<'cows' | 'sheep' | 'horses' | 'pigs', Range>;
  /** no trees or bushes inside these (x, z, radius) */
  clearings: [number, number, number][];
  /** named NPC work spots */
  spots: { mill: THREE.Vector3[]; barn: THREE.Vector3[]; granary: THREE.Vector3[]; pasture: THREE.Vector3[]; stable: THREE.Vector3[] };
  update(dt: number, wind: number): void;
  /** the waterwheel (quests: "Mill Wheel Jam") */
  wheelPos: THREE.Vector3;
  setWheelJammed(on: boolean): void;
}

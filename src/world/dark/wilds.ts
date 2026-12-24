import * as THREE from 'three';

/** The dead forest of the Dark: petrified trees, fallen trunks, boulders, straw grass. */
export class DarkWilds {
  readonly group = new THREE.Group();
  readonly ready: Promise<void> = Promise.resolve();
  update(_dt: number, _eye: THREE.Vector3) {}
  /** build at once whatever stands (and is solid) round a point */
  warm(_at: THREE.Vector3) {}
  dispose() {}
}

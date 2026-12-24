import * as THREE from 'three';

/** How much of a spot the Gravewood's ruins claim: 0 the forest may have it, 1 keep off. */
export function gravewoodClaims(_x: number, _z: number) {
  return 0;
}
/** What the Gravewood is in the Dark: the ruined court of the Sunwheel. */
export class GravewoodDark {
  readonly group = new THREE.Group();
  readonly ready: Promise<void> = Promise.resolve();
  update(_dt: number, _eye: THREE.Vector3) {}
  dispose() {}
}

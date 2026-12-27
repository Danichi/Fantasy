import * as THREE from 'three';
import { wildBush, wildTree } from '../../glen/greenery';
import { species, type Species } from '../../glen/species';
import { Scatter } from '../../scatter';

// The city's trees are the country's own (glen/species.ts), trained as town
// trees are: clipped tall and narrow for the cypress files, pollarded and grey
// for the olives. One crowd draws them all, plainer with distance.

export type Growing = 'cypress' | 'broad' | 'olive' | 'bush';
const BUSH = 30;
export class Grove {
  readonly crowd = new Scatter('Port trees', 72, 45);
  /** (for the bake) where crowns are: u, y, v, half width, half height */
  readonly crowns: number[] = [];
  private planted = 0;
  constructor() {
    for (const k of [0, 1, 16, 17] as Species[]) this.crowd.kind(k, wildTree(k));
    this.crowd.kind(BUSH, wildBush(300));
  }
  /** Something `h` metres tall, rooted at a place in the world. */
  add(what: Growing, at: THREE.Vector3, h: number, shade = 1) {
    const n = this.planted++, a = (n * 0.61803) % 1, b = (n * 0.41421) % 1, kind = what === 'bush' ? BUSH : what === 'cypress' ? 16 : what === 'olive' ? 17 : a < 0.55 ? 0 : 1;
    const wide = what === 'cypress' ? 0.3 + b * 0.07 : what === 'olive' ? 1.05 + b * 0.25 : what === 'bush' ? 1.5 + b * 0.5 : 0.86 + b * 0.3;
    const leaf = what === 'cypress' ? 0x35502f : what === 'olive' ? 0x8c9870 : what === 'bush' ? [0x5d7038, 0x4d6636, 0x74793f][n % 3] : species[kind as Species].foliage;
    const c = new THREE.Color(leaf).convertLinearToSRGB().multiplyScalar((0.82 + a * 0.34) * shade), turn = b * Math.PI * 2, lean = what === 'cypress' ? 0.015 : 0.05;
    this.crowd.add(kind, new THREE.Matrix4().compose(at.clone().add(new THREE.Vector3(0, -0.015 * h, 0)), new THREE.Quaternion().setFromEuler(new THREE.Euler(lean * Math.cos(n), turn, lean * Math.sin(n))), new THREE.Vector3(h * wide, h, h * wide)), c);
    if (what !== 'bush') this.crowns.push(at.x, at.y + h * 0.62, at.z, h * wide * 0.36, h * 0.36);
  }
}

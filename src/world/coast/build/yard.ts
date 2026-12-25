import * as THREE from 'three';
import { PORT_ORIGIN } from '../../portCity';
import { heightAt } from '../../terrainHeight';
import { SEA_LEVEL } from '../../worldMap';
import type { PortYard } from '../../port/build/context';
import { Mason, TINT, mix, tone, type V3 } from '../../port/build/mason';
import { RockContacts } from '../../glen/rockCollision';
import { scan } from '../../glen/masonry';

// The Drowned Coast is laid by the masons of Port Aurelle, from the same dozen
// materials, but its plans are drawn in world metres.

export const TIDE = SEA_LEVEL;
export const ground = heightAt;
export { TINT, mix, tone, type V3, Mason };
export const WEED = 0x4f6048, BLEACHED = 0xcfc4ae;

/** What each place is built with. */
export interface CoastYard {
  m: Mason;
  y: PortYard;
  root: THREE.Group;
  /** hulls and other shapes that must be walked on exactly as they look */
  solids: RockContacts;
  /** per-frame movers: seconds, night 0..1 */
  moving: ((t: number, night: number) => void)[];
}
/** Work in a frame at a world place; y is an absolute height (the ground there if left out). */
export function on(m: Mason, x: number, z: number, yaw: number, fn: (y: number) => void, y = ground(x, z)) {
  m.at(x - PORT_ORIGIN[0], z - PORT_ORIGIN[1], y, yaw, () => fn(y));
}
/** Set a free model (Mason.model) down in the world at any tilt. */
export function stand(c: CoastYard, o: THREE.Group, x: number, y: number, z: number, yaw: number, pitch = 0, roll = 0, solid = true) {
  o.position.set(x, y, z);
  o.rotation.set(pitch, yaw, roll, 'YXZ');
  c.root.add(o);
  o.updateMatrixWorld(true);
  o.traverse((q) => {
    const mesh = q as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.updateMatrixWorld(true);
    mesh.matrixAutoUpdate = false;
    const mat = mesh.material as THREE.Material;
    if (solid && (mat === c.m.mats.planks || mat === c.m.mats.timber || mat === c.m.mats.ashlar || mat === c.m.mats.rubble)) c.solids.add(mesh.geometry, mesh.matrixWorld);
  });
  return o;
}
/** Beds of the coast's own stone, laid by hand: a mound's kerb, a cave mouth. */
export function stones(m: Mason, list: [number, number, number, number, number, number, number][], tint: number = TINT.aged) {
  // x, z, y, width, height, depth, yaw
  for (const [x, z, y, w, h, d, yaw] of list) on(m, x, z, yaw, () => {
    const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, s = x * 1.7 + z * 2.3;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i), b = p.getY(i), c = p.getZ(i), sq = (v: number) => Math.sign(v) * Math.abs(v) ** 0.62;
      const k = 1 + 0.07 * Math.sin(a * 3.1 + s) + 0.06 * Math.sin(b * 5.3 + s * 2) + 0.06 * Math.sin(c * 3.7 - s);
      p.setXYZ(i, sq(a) * k * w * 0.42, sq(b) * k * h * 0.5, sq(c) * k * d * 0.42);
    }
    g.computeVertexNormals();
    m.mesh('rock', g, 0, h * 0.5, 0, { tint: (yy) => mix(tone(tint, 0.62), tint, Math.min(1, Math.max(0, yy / (h * 0.7)))) });
    m.solid(w * 0.74, h * 0.9, d * 0.74, 0, 0, 0);
  }, y);
}
void scan;

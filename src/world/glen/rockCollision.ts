import * as T from 'three';
import { physics } from '../../physics/physics';
import { markClimbable } from '../../player/traversalSurfaces';

// Keep the visual mesh intact. Rapier takes world-space positions and
// triangle indices, so overhangs and the gaps between slabs remain open.
export function rockTriangles(g: T.BufferGeometry, matrix: T.Matrix4) {
  const p = g.getAttribute('position');
  const positions = new Float32Array(p.count * 3);
  const v = new T.Vector3();
  for (let i = 0; i < p.count; i++)
    v.fromBufferAttribute(p, i)
      .applyMatrix4(matrix)
      .toArray(positions, 3 * i);
  const indices = g.index ? new Uint32Array(g.index.array) : Uint32Array.from({ length: p.count }, (_, i) => i);
  return { positions, indices };
}

export class RockContacts {
  private rocks: {
    geometry: T.BufferGeometry;
    matrix: T.Matrix4;
    bounds: T.Box3;
    collider?: ReturnType<typeof physics.addTrimesh>;
  }[] = [];
  private eye = new T.Vector3(Infinity, Infinity, Infinity);
  add(geometry: T.BufferGeometry, matrix: T.Matrix4) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const bounds = geometry.boundingBox!.clone().applyMatrix4(matrix);
    const size = bounds.getSize(new T.Vector3());
    if (size.y < 0.49 || Math.max(size.x, size.z) < 0.67) return;
    geometry.userData.keep ||= 'shape'; // (read again whenever somebody comes near: render/settled.ts)
    this.rocks.push({ geometry, matrix: matrix.clone(), bounds });
    this.eye.x = Infinity;
  }
  update(eye: T.Vector3) {
    if (eye.distanceToSquared(this.eye) < 9) return;
    this.eye.copy(eye);
    for (const r of this.rocks) {
      const d = r.bounds.distanceToPoint(eye);
      if (!r.collider && d < 20) {
        const { positions, indices } = rockTriangles(r.geometry, r.matrix);
        r.collider = markClimbable(physics.addTrimesh(positions, indices));
      } else if (r.collider && d > 31) {
        physics.removeStatic(r.collider);
        r.collider = undefined;
      }
    }
  }
}

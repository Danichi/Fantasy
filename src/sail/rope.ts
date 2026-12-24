import * as THREE from 'three';

// A length of rope between two points that sags by how slack it is. One small
// tube, re-bent in place each frame.

const RADIAL = 5;
export class Rope {
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute; private nor: THREE.BufferAttribute;
  constructor(readonly radius: number, material: THREE.Material, readonly segments = 12) {
    const g = new THREE.BufferGeometry(), n = (segments + 1) * RADIAL, idx: number[] = [], uv = new Float32Array(n * 2);
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i <= segments; i++) for (let k = 0; k < RADIAL; k++) { uv[(i * RADIAL + k) * 2] = i; uv[(i * RADIAL + k) * 2 + 1] = k / RADIAL; }
    for (let i = 0; i < segments; i++) for (let k = 0; k < RADIAL; k++) {
      const a = i * RADIAL + k, b = i * RADIAL + ((k + 1) % RADIAL), c = a + RADIAL, d = b + RADIAL;
      idx.push(a, b, c, b, d, c);
    }
    g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }
  /** Lay it from `a` to `b` (same space as the mesh's parent), hanging `sag` metres in the middle. */
  lay(a: THREE.Vector3, b: THREE.Vector3, sag = 0) {
    const n = this.segments, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = a.x + dx * t, y = a.y + dy * t - sag * 4 * t * (1 - t), z = a.z + dz * t;
      D.set(dx, dy - sag * 4 * (1 - 2 * t), dz).normalize();
      E1.set(D.z, 0, -D.x); if (E1.lengthSq() < 1e-4) E1.set(1, 0, 0); E1.normalize(); E2.crossVectors(D, E1);
      for (let k = 0; k < RADIAL; k++) {
        const w = (k / RADIAL) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), j = i * RADIAL + k;
        const nx = E1.x * c + E2.x * s, ny = E1.y * c + E2.y * s, nz = E1.z * c + E2.z * s;
        this.pos.setXYZ(j, x + nx * this.radius, y + ny * this.radius, z + nz * this.radius);
        this.nor.setXYZ(j, nx, ny, nz);
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.removeFromParent(); }
}
const D = new THREE.Vector3(), E1 = new THREE.Vector3(), E2 = new THREE.Vector3();

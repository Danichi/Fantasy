import * as THREE from 'three';

/** Growing buffers for one geometry: place, facing, and `bark` (see wood.ts). */
export class Mesher {
  p: number[] = [];
  n: number[] = [];
  b: number[] = [];
  i: number[] = [];
  get count() {
    return this.p.length / 3;
  }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, ao: number, core: number) {
    this.p.push(x, y, z);
    this.n.push(nx, ny, nz);
    this.b.push(u, v, ao, core);
    return this.p.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) {
    this.i.push(a, b, c);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    const n = new Int8Array(this.n.length);
    for (let k = 0; k < n.length; k++) n[k] = Math.round(Math.max(-1, Math.min(1, this.n[k]!)) * 127);
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true));
    g.setAttribute('bark', new THREE.BufferAttribute(new Float32Array(this.b), 4));
    g.setIndex(new THREE.BufferAttribute(this.count > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1));
    g.computeBoundingSphere();
    return g;
  }
}

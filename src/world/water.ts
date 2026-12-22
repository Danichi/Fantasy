import { waterMaterial } from '../render/waterOptics';
import { waterDepth } from './waterLevel';
import * as THREE from 'three';
import { riverX, RIVER_LEVEL } from './terrain';

// Shared ripple normals for streams, ponds and the harbour.
export function waveNormalTexture() {
  const N = 256;
  const h = new Float32Array(N * N);
  // Sum of wrapped sine ripples = tileable height field.
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let v = 0;
      for (let k = 1; k <= 6; k++) {
        const a = k * 1.7, fx = Math.round(Math.cos(a) * (k + 1)), fy = Math.round(Math.sin(a) * (k + 1));
        v += Math.sin(((x * fx + y * fy) / N) * Math.PI * 2 + k * 1.3) / k;
      }
      h[y * N + x] = v;
    }
  }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x - 1 + N) % N)];
      const dy = h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x];
      const n = new THREE.Vector3(-dx * 0.6, -dy * 0.6, 1).normalize();
      const k = (y * N + x) * 4;
      data[k] = (n.x * 0.5 + 0.5) * 255;
      data[k + 1] = (n.y * 0.5 + 0.5) * 255;
      data[k + 2] = (n.z * 0.5 + 0.5) * 255;
      data[k + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export class River {
  readonly mesh: THREE.Mesh;

  constructor(scene: THREE.Scene, material: THREE.Material) {
    // The fine village mesh fills the middle section. Both stretches use its
    // water shader so the clock, ripples and sky agree at the edges.
    const H = 702, W = 32, segZ = 651, segX = 6;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= segZ; j++) {
      const z = -H + j * 2;
      const cx = riverX(z);
      for (let i = 0; i <= segX; i++) pos.push(cx - W + (i / segX) * W * 2, RIVER_LEVEL, z);
    }
    for (let j = 0; j < segZ; j++) {
      if (-H + j*2 >= -144 && -H + j*2 < 184) continue;
      for (let i = 0; i < segX; i++) {
        const a = j * (segX + 1) + i, b = a + 1, c = a + segX + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
    geo.setIndex(idx);
    geo.computeBoundingSphere();

    this.mesh = new THREE.Mesh(geo, waterMaterial(material));
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
  }
}

/** Depth below the local river, pond, canal or sea surface; zero on dry land. */
export function waterDepthAt(x: number, z: number) {
  return waterDepth(x, z);
}

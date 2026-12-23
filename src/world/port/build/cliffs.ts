import * as THREE from 'three';
import { fbm } from '../../../core/math';
import { PORT_ORIGIN } from '../../portCity';
import { CHALK_CLIFFS, browAt, chalkInland } from '../coast';
import type { PortYard } from './context';
import { mix, tone, type V3 } from './mason';

// The white cliffs across the bay. The terrain is chalk there too, but from
// the city it is a kilometre and more away, where the ground is drawn far too
// coarsely for a sheer face. This hangs a carved face just seaward of the real
// one, and (only from afar) a green brow above it. Nothing here is solid.
const STEP = 9;
export function buildCliffs(y: PortYard) {
  const { m } = y, stations: { foot: [number, number]; n: [number, number]; top: number; s: number }[] = [];
  let s = 0;
  for (let i = 1; i < CHALK_CLIFFS.length; i++) {
    const [ax, az] = CHALK_CLIFFS[i - 1], [bx, bz] = CHALK_CLIFFS[i], len = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.round(len / STEP));
    const p = CHALK_CLIFFS[Math.max(0, i - 2)], q = CHALK_CLIFFS[Math.min(CHALK_CLIFFS.length - 1, i + 1)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      // Seaward normal, turned smoothly through the corners.
      const dx0 = (bx - p[0]), dz0 = (bz - p[1]), dx1 = (q[0] - ax), dz1 = (q[1] - az), dx = dx0 * (1 - t) + dx1 * t, dz = dz0 * (1 - t) + dz1 * t, l = Math.hypot(dx, dz) || 1;
      const n: [number, number] = [-dz / l, dx / l];
      let r = 70; // walk in from the bay until the chalk begins
      while (r > -60 && chalkInland(x + n[0] * r, z + n[1] * r) < 1) r -= 2;
      stations.push({ foot: [x + n[0] * r, z + n[1] * r], n, top: browAt(x, z), s });
      s += STEP;
    }
  }
  const F = (v: number, k: number) => fbm(v * 0.021 + k * 7.3, k * 3.1 + v * 0.004, 4) - 0.5;
  // Rows up the face: share of the height, metres back from the foot.
  const rows: [number, number][] = [[-0.06, 3], [0.03, 1.5], [0.1, -1.5], [0.2, -2], [0.3, -4.5], [0.4, -4.2], [0.5, -5.5], [0.6, -5], [0.7, -7.5], [0.8, -7.2], [0.9, -9.5], [0.96, -11], [1.01, -15]];
  const grid = stations.map((q) => {
    const bite = F(q.s, 1) * 16, notch = Math.pow(Math.max(0, F(q.s * 2.3, 2) + 0.12), 1.4) * 34, high = q.top * (1 + F(q.s * 1.6, 3) * 0.28);
    return rows.map(([h, back], j) => {
      const b = back - (bite + notch) * (0.25 + (j / rows.length) * 0.75) + F(q.s * 3 + j * 31, 4 + j) * 9 + F(q.s * 0.7 + j * 5, 40) * 26 * Math.min(1, j / 5);
      const x = q.foot[0] + q.n[0] * (b + 4), z = q.foot[1] + q.n[1] * (b + 4);
      return [x - PORT_ORIGIN[0], j ? h * high : -5, z - PORT_ORIGIN[1]] as V3;
    });
  });
  const white = 0xe6e2d4, grey = 0xb4b2a3, wet = 0x9aa08e, turf = 0xa8b26c;
  for (let i = 1; i < grid.length; i++) for (let j = 1; j < rows.length; j++) {
    const shade = (a: number, b: number) => {
      const k = F(stations[a].s * 1.7 + b * 3, 9) * 0.8 + F(stations[a].s * 0.6 - b * 11, 12) * 0.5, c = b < 1 ? wet : b < 2 ? mix(wet, grey, 0.7) : mix(white, grey, Math.max(0, Math.min(1, 0.22 + k * 1.2)));
      return b === rows.length - 1 ? turf : b === rows.length - 2 && k > 0.12 ? mix(c, turf, 0.55) : tone(c, 1);
    };
    m.face('plain', [grid[i - 1][j - 1], grid[i][j - 1], grid[i][j], grid[i - 1][j]], [shade(i - 1, j - 1), shade(i, j - 1), shade(i, j), shade(i - 1, j)]);
  }
  // Fallen chalk at the foot.
  for (let i = 2; i < stations.length; i += 3) {
    const q = stations[i], k = F(q.s * 5, 20);
    if (k < 0.02) continue;
    const r = 3 + k * 16, x = q.foot[0] + q.n[0] * (12 + k * 30) - PORT_ORIGIN[0], z = q.foot[1] + q.n[1] * (12 + k * 30) - PORT_ORIGIN[1];
    m.mesh('plain', new THREE.IcosahedronGeometry(r, 1), x, -2, z, { ry: i, scale: [1.3, 0.8 + k, 1], tint: (h) => (h < 0 ? wet : white) });
  }
  // The brow, only beyond the terrain's own fine ring.
  const turfMat = y.own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })), BLOCK = 10;
  const inland = [0, 26, 60, 110, 180, 270];
  for (let a = 0; a < stations.length - 1; a += BLOCK) {
    const b = Math.min(stations.length - 1, a + BLOCK), pos: number[] = [], col: number[] = [], idx: number[] = [], mid = stations[(a + b) >> 1], c = new THREE.Color();
    const ox = mid.foot[0], oz = mid.foot[1];
    for (let i = a; i <= b; i++) for (let j = 0; j < inland.length; j++) {
      const q = stations[i], g = grid[i][rows.length - 1], x = g[0] + PORT_ORIGIN[0] - q.n[0] * inland[j], z = g[2] + PORT_ORIGIN[1] - q.n[1] * inland[j];
      const back = inland[j] / 420, h = g[1] * (1 - back) + 12 * back + F(x * 1.1 - z, 33) * inland[j] * 0.09;
      pos.push(x - ox, h, z - oz);
      const k = F(x * 1.7 + z, 30) + F(z * 1.3, 31);
      c.setHex(mix(0x7f9a4a, 0xb0a65c, Math.max(0, Math.min(1, 0.4 + k * 1.6)))).multiplyScalar(0.8); col.push(c.r, c.g, c.b);
    }
    const W = inland.length;
    for (let i = 0; i < b - a; i++) for (let j = 0; j < W - 1; j++) { const p = i * W + j; idx.push(p, p + 1, p + W + 1, p, p + W + 1, p + W); }
    const geo = y.own(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    if (geo.attributes.normal.getY(0) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; geo.setIndex(idx); geo.computeVertexNormals(); }
    const lod = new THREE.LOD(); lod.addLevel(new THREE.Object3D(), 0); lod.addLevel(new THREE.Mesh(geo, turfMat), 720);
    lod.position.set(ox - PORT_ORIGIN[0], 0, oz - PORT_ORIGIN[1]); m.root.add(lod);
  }
}

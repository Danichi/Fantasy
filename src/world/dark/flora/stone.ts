import * as THREE from 'three';
import { darkSurface } from '../surfaces';
import { mix, n3, rng, smooth } from './noise';

// Boulders and slabs: a lump cut by a dozen planes (so it has faces and
// arrises, not just bumps), bedded in layers, then weathered.

const balls = new Map<number, { dir: Float32Array; index: Uint16Array | Uint32Array }>();
function ball(detail: number) {
  let b = balls.get(detail);
  if (b) return b;
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position!, seen = new Map<number, number>(), dir: number[] = [], index: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.round((x + 1) * 5000) * 1e8 + Math.round((y + 1) * 5000) * 1e4 + Math.round((z + 1) * 5000);
    let v = seen.get(k);
    if (v === undefined) {
      v = dir.length / 3;
      seen.set(k, v);
      dir.push(x, y, z);
    }
    index.push(v);
  }
  b = { dir: new Float32Array(dir), index: dir.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index) };
  balls.set(detail, b);
  return b;
}

export interface RockKind {
  seed: number;
  /** half sizes */
  size: [number, number, number];
  /** 0 a boulder .. 1 a bedded slab, flat on top */
  slab: number;
  cuts: number;
}
/** detail: 18 near, 7 middling, 2 far */
export function rockGeometry(k: RockKind, detail: number) {
  const r = rng(k.seed), planes: number[] = [];
  for (let i = 0; i < k.cuts; i++) {
    const y = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - y * y);
    planes.push(q * Math.cos(a), y * (1 - k.slab * 0.5), q * Math.sin(a), 0.52 + r() * 0.34);
  }
  if (k.slab > 0) planes.push(0.05, 1, 0.03, 0.72, -0.04, -1, 0.02, 0.8);
  const { dir, index } = ball(detail), n = dir.length / 3, pos = new Float32Array(n * 3), s = r() * 90, big = Math.max(...k.size);
  for (let i = 0; i < n; i++) {
    const x = dir[i * 3]!, y = dir[i * 3 + 1]!, z = dir[i * 3 + 2]!;
    // the nearest cut wins; where two are close the arris is worn round
    let m = 0;
    for (let c = 0; c < planes.length; c += 4) {
      const d = x * planes[c]! + y * planes[c + 1]! + z * planes[c + 2]!;
      if (d > 0.05) m += Math.pow(d / planes[c + 3]!, 38);
    }
    let R = Math.min(1.12, Math.pow(m + 1e-9, -1 / 38));
    R *= 1 + (n3(x * 1.7 + s, y * 1.7, z * 1.7) - 0.5) * 0.12;
    const X = x * R * k.size[0], Y = y * R * k.size[1], Z = z * R * k.size[2];
    // beds: courses of harder and softer stone, stepping in and out
    const bed = (Y + X * 0.12 + n3(X * 0.7 + s, 0, Z * 0.7) * 0.35) / (big * 0.17), step = Math.floor(bed), edge = smooth(0.0, 0.22, bed - step) * smooth(1, 0.8, bed - step);
    const out = (n3(step * 7.3 + s, x * 1.4, z * 1.4) - 0.5) * 0.17 * mix(0.5, 1, k.slab) - (1 - edge) * 0.05;
    const rough = (n3(X * 3.1 + s, Y * 3.1, Z * 3.1) - 0.5) * 0.075 + (n3(X * 8 + s, Y * 8, Z * 8) - 0.5) * 0.03;
    const g = 1 + (out + rough / Math.max(0.6, big * 0.8)) * (1 - Math.abs(y) * 0.55);
    pos[i * 3] = X * g;
    pos[i * 3 + 1] = Y * (1 + rough * 0.8);
    pos[i * 3 + 2] = Z * g;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** A handful of broken stones, for strewing. */
export function screeGeometry(seed: number, n: number, spread: number) {
  const r = rng(seed), P: number[] = [], N: number[] = [], I: number[] = [];
  for (let k = 0; k < n; k++) {
    const s = 0.035 + Math.pow(r(), 3) * 0.17, a = r() * 6.28, d = Math.sqrt(r()) * spread;
    const g = rockGeometry({ seed: seed * 97 + k, size: [s * (0.8 + r() * 0.6), s * (0.45 + r() * 0.4), s * (0.8 + r() * 0.6)], slab: 0.3, cuts: 9 }, s > 0.11 ? 3 : 1);
    g.rotateY(r() * 6.28).translate(Math.cos(a) * d, s * 0.22, Math.sin(a) * d);
    const o = P.length / 3;
    P.push(...(g.attributes.position!.array as Float32Array));
    N.push(...(g.attributes.normal!.array as Float32Array));
    for (const i of g.index!.array) I.push(o + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setIndex(I);
  g.computeBoundingSphere();
  return g;
}

export function rockMaterial() {
  return darkSurface({
    scan: 'rock', tile: 2.6, tint: new THREE.Color(0.072, 0.064, 0.061), tint2: new THREE.Color(0.135, 0.118, 0.108), bump: 1.7, rough: 0.9, lichen: 0.7,
    extra: `{ vec3 s2=dTri(dMap,vDW*1.31,dw)/.16; float l2=dot(s2,vec3(.2126,.7152,.0722)); col*=mix(1.,l2,.55*(1.-smoothstep(15.,45.,dDist)));
      float bed=dN(vec3(vDW.y*5.+dF(vDW*.8)*3.,1.,4.)); col*=mix(.62,1.18,smoothstep(.3,.7,bed)); dRough=mix(.74,.97,bed); }`,
  });
}

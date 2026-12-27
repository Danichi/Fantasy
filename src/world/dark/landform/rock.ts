import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { physics } from '../../../physics/physics';
import { markClimbable } from '../../../player/traversalSurfaces';
import { mulberry32 } from '../../../core/math';
import { livingHeightAt } from '../../terrainHeight';
import { darkGround } from '../ground';
import { noise3 } from '../masonry/mason';
import { darkHeightAt, SHAFT_HOLE } from './index';
import { aurelleStrips, fins, ring, type Fin } from './aurelleLand';
import { canyonBoulders, lands, poolBoulders, FALL_U, type Boulder } from './gravewoodLand';
import type { Strip } from './strip';

// The rock of the Dark's own landforms: seen, stood on, and climbed.

export type Slices<T> = Generator<undefined, T>;
/** Run a sliced job a few milliseconds at a time. */
export async function spread<T>(job: Slices<T>, ms = 7): Promise<T> {
  for (;;) {
    const t = performance.now();
    while (performance.now() - t < ms) { const n = job.next(); if (n.done) return n.value; }
    await new Promise((r) => setTimeout(r, 0));
  }
}

const balls = new Map<number, THREE.BufferGeometry>();
function ball(detail: number) {
  let g = balls.get(detail);
  if (!g) {
    g = new THREE.IcosahedronGeometry(1, detail);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    balls.set(detail, (g = mergeVertices(g, 1e-4)));
  }
  return g;
}
/** Water-worn stones, sunk where they lie. One geometry for all of them. */
function boulders(list: Boulder[], detail: number) {
  const b = ball(detail), P = b.attributes.position!.array, n = P.length / 3, I = b.index!.array, pos = new Float32Array(list.length * n * 3), idx = new Uint32Array(list.length * I.length), paint = new Uint8Array(list.length * n * 4), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  list.forEach((s, k) => {
    const r = mulberry32(k * 977 + 13), cuts = Array.from({ length: 5 }, () => new THREE.Vector4(r() - 0.5, (r() - 0.3) * 0.9, r() - 0.5, 0).normalize()).map((c) => ((c.w = 0.66 + r() * 0.26), c)), seed = r() * 90;
    q.setFromEuler(e.set((r() - 0.5) * 0.5, r() * 6.3, (r() - 0.5) * 0.5));
    for (let i = 0; i < n; i++) {
      v.set(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!);
      let m = 1 + (noise3(v.x * 1.3 + seed, v.y * 1.3, v.z * 1.3) - 0.5) * 0.42 + (noise3(v.x * 4 + seed, v.y * 4, v.z * 4) - 0.5) * 0.07;
      for (const c of cuts) { const d = v.x * c.x + v.y * c.y + v.z * c.z, over = (d * m - c.w) / 0.12; if (over > -1) m -= (0.12 * Math.log1p(Math.exp(over * 3))) / 3 / Math.max(0.4, d); }
      v.multiplyScalar(m).set(v.x * s.w, v.y * s.h, v.z * s.d).applyQuaternion(q);
      const o = (k * n + i) * 3;
      pos[o] = s.x + v.x; pos[o + 1] = s.y + v.y; pos[o + 2] = s.z + v.z;
      const p = (k * n + i) * 4;
      paint[p] = s.pale * 255; paint[p + 3] = s.red * 255;
    }
    for (let i = 0; i < I.length; i++) idx[k * I.length + i] = I[i]! + k * n;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('paint', new THREE.BufferAttribute(paint, 4, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** The ground round the brink of the shaft, where the land's own sheet has been cut away. */
function brinkRing() {
  const { x, z, r } = SHAFT_HOLE, S = 72, rows = [r + 0.4, r + 1.6, r + 3, r + 4.5, r + 6.2], pos: number[] = [], nor: number[] = [], idx: number[] = [];
  rows.forEach((d, j) => {
    for (let i = 0; i < S; i++) {
      const a = (i / S) * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, n = new THREE.Vector3(livingHeightAt(px - 1, pz) - livingHeightAt(px + 1, pz), 2, livingHeightAt(px, pz - 1) - livingHeightAt(px, pz + 1)).normalize();
      pos.push(px, livingHeightAt(px, pz) + (j === 4 ? -0.02 : 0.004), pz);
      nor.push(n.x, n.y, n.z);
      if (j) { const k = (i + 1) % S, o = j * S, p = o - S; idx.push(p + i, p + k, o + i, p + k, o + k, o + i); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('paint', new THREE.BufferAttribute(new Uint8Array((pos.length / 3) * 4), 4, true));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** The violet that comes down the terraces: three thin sheets of it over one another, clinging to the rock. */
function fall(s: Strip) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], p = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let sheet = 0; sheet < 3; sheet++) {
    let run = 0;
    const base = pos.length / 3, steps = 520, D = 84, last = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      const d = D * (1 - i / steps) + 0.05, w = (0.13 + sheet * 0.24) * (1 + (noise3(i * 0.05, sheet * 9, 1) - 0.5) * 1.1) * (0.75 + 0.5 * (i / steps)), mid = FALL_U + (noise3(i * 0.022, 3, 5) - 0.5) * 1.6 + (sheet - 1) * 0.12;
      s.point(mid, d, p); s.point(mid, Math.max(0, d - 0.3), a); s.point(mid, d + 0.3, b);
      n.set(b.x - a.x, 0, b.z - a.z); const flat = n.length(), rise = b.y - a.y; n.normalize();
      // out of the rock: up where it is level, toward you where it falls
      const l = Math.hypot(flat, rise), up = flat / l, out = rise / l;
      if (i) run += last.distanceTo(p);
      last.copy(p);
      for (const k of [-1, 1]) {
        s.point(mid + k * w, d, a);
        pos.push(a.x - n.x * out * (0.3 + sheet * 0.09), p.y + up * (0.07 + sheet * 0.03) + 0.02, a.z - n.z * out * (0.3 + sheet * 0.09));
        uv.push(k, run + sheet * 31, out);
      }
      if (i) { const o = base + i * 2; idx.push(o - 2, o - 1, o, o - 1, o + 1, o); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('q', new THREE.Float32BufferAttribute(uv, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
function violet() {
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vq; varying float far; attribute vec3 q; void main(){ vq=q; vec4 e=modelViewMatrix*vec4(position,1.); far=length(e); gl_Position=projectionMatrix*e; }`,
    fragmentShader: `uniform float t; varying vec3 vq; varying float far;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float fall=smoothstep(.35,.8,vq.z), v=mix(.7,4.2,fall);
        float a=n(vec2(vq.x*5.,vq.y*.55-t*v)), b=n(vec2(vq.x*13.+4.,vq.y*.9-t*v*1.4)), c=n(vec2(vq.x*2.+9.,vq.y*2.6-t*v*.8));
        float edge=1.-smoothstep(.35+.5*a,1.,abs(vq.x)), s=edge*(.18+pow(a*.55+b*.6,3.)*1.5+.25*c*fall);
        float fog=exp(-far*.0045);
        gl_FragColor=vec4((vec3(.27,.085,1.05)*s*1.1+vec3(.9,.66,1.5)*pow(s,3.)*1.3)*fog,1.); }`,
  });
  return m;
}

let rock: THREE.MeshStandardMaterial | null = null, worn: THREE.MeshStandardMaterial | null = null;
type Mesh = { name: string; geo: THREE.BufferGeometry; far: number; shadow: boolean };
interface Laid { meshes: Mesh[]; solid: [Float32Array, Uint32Array][] }
/** One country's rock: cut a little at a time, once, and kept. */
class Quarry {
  private out: Laid | null = null;
  private job: Slices<Laid> | null = null;
  private laid: Promise<Laid> | null = null;
  constructor(private readonly cut: () => Slices<Laid>) {}
  private step() {
    if (!this.out) {
      const n = (this.job ??= this.cut()).next();
      if (n.done) this.out = n.value;
    }
    return this.out;
  }
  /** Cut all of it, a few milliseconds at a time. */
  lay() {
    return (this.laid ??= (async () => {
      for (;;) {
        const t = performance.now();
        while (performance.now() - t < 7) if (this.step()) return this.out!;
        await new Promise((r) => setTimeout(r, 0));
      }
    })());
  }
  /** Whatever is left of it, at once: someone is about to stand on it. */
  now() {
    while (!this.step());
    return this.out!;
  }
}
/** The Gravewood's. */
function* cut(): Slices<Laid> {
  const out: Laid = { meshes: [], solid: [] };
  for (const s of lands().all) {
    const seen = yield* s.mesh(0.8, 44);
    seen.forEach((geo, i) => out.meshes.push({ name: `${s.spec.name}-${i}`, geo, far: 900, shadow: true }));
    for (const g of yield* s.mesh(1.5, 60)) out.solid.push([g.attributes.position!.array as Float32Array, new Uint32Array(g.index!.array)]);
  }
  for (const [name, list] of [['pool', poolBoulders(darkHeightAt)], ['canyon', canyonBoulders(darkHeightAt)]] as const) {
    yield;
    // (by the place they lie in, so only those near you are drawn)
    const beds = new Map<string, Boulder[]>();
    for (const b of list) { const k = `${Math.floor(b.x / 48)},${Math.floor(b.z / 48)}`; beds.set(k, [...(beds.get(k) ?? []), b]); }
    for (const bed of beds.values()) {
      yield;
      out.meshes.push({ name: `${name}-boulders`, geo: boulders(bed, 8), far: 130, shadow: true });
    }
    const low = boulders(list, 3);
    out.solid.push([low.attributes.position!.array as Float32Array, low.index!.array as Uint32Array]);
  }
  const ring = brinkRing();
  out.meshes.push({ name: 'brink', geo: ring, far: 420, shadow: false });
  out.solid.push([ring.attributes.position!.array as Float32Array, new Uint32Array(ring.index!.array)]);
  return out;
}

/** One fin: a long back that climbs along its beds to a point, and a broken face under it. `fine` metres between vertices. */
function fin(f: Fin, fine: number) {
  const nu = Math.max(6, Math.ceil((f.long * 2.3) / fine)), nv = Math.max(4, Math.ceil(f.high / fine)), pos: number[] = [], paint: number[] = [], idx: number[] = [], c = Math.cos(f.yaw), s = Math.sin(f.yaw), seed = f.x * 0.37 + f.z, tilt = Math.atan2(f.high, f.long * 1.75);
  const line = (u: number) => { const v = Math.max(0, u); return f.high * (v < 0.9 ? 0.06 + 0.94 * (v / 0.9) ** 1.35 : 1 - 0.75 * ((v - 0.9) / 0.1) ** 1.6); };
  // Two skins, back and face, joined at the ridge; both ends run into the ground.
  for (const side of [-1, 1]) for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv, top = line(u), y = top * v, end = Math.sqrt(Math.max(0, 1 - Math.abs(u * 2 - 1) ** 5));
    // thickness: thin at the ridge, spread at the foot, the leaning side hollowed under
    let t = f.thick * end * (0.10 + 0.9 * (1 - v) ** 0.75) * (side > 0 ? 1.25 : 0.8);
    const x0 = (u * 2 - 1) * f.long + y * 0.34, lean = y * 0.26, bed = (y * Math.cos(tilt) - x0 * Math.sin(tilt)) / (f.high * 0.075), step = bed - Math.floor(bed);
    if (v < 1) t += ((smooth3(step) - 0.5) * 0.34 + (noise3(x0 * 0.22 + seed, y * 0.22, side * 7) - 0.5) * 0.9 + (noise3(x0 * 0.8 + seed, y * 0.8, side * 7) - 0.5) * 0.3) * Math.min(2.4, f.thick * 0.5) * end;
    const z0 = side * Math.max(0.02, t) + lean, y1 = f.y + y + (v === 1 ? (noise3(x0 * 0.5 + seed, 3, 1) - 0.5) * f.high * 0.05 + (noise3(x0 * 1.7 + seed, 3, 1) - 0.5) * 0.8 : 0);
    pos.push(f.x + s * x0 + c * z0, y1, f.z + c * x0 - s * z0);
    paint.push(ring(y1) * 90 * noise3(x0 * 0.3 + seed, y1 * 0.4, 5), 0, 0, 150);
  }
  const W = nv + 1, n = (nu + 1) * W;
  for (const side of [0, 1]) for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const p = side * n + i * W + j, q = p + W; if (side) idx.push(p, q, p + 1, p + 1, q, q + 1); else idx.push(p, p + 1, q, p + 1, q + 1, q); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('paint', new THREE.BufferAttribute(new Uint8Array(paint), 4, true));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
const smooth3 = (t: number) => t * t * (3 - 2 * t);

/** Aurelle's: the cliffs round the dry harbour, and the rift in its floor. */
function* cutAurelle(): Slices<Laid> {
  const out: Laid = { meshes: [], solid: [] };
  for (const s of aurelleStrips()) {
    const seen = yield* s.mesh(s.spec.name === 'rift' ? 0.75 : 1.05, 48);
    seen.forEach((geo, i) => out.meshes.push({ name: `${s.spec.name}-${i}`, geo, far: 1200, shadow: true }));
    for (const g of yield* s.mesh(s.spec.name === 'rift' ? 1.2 : 1.8, 60)) out.solid.push([g.attributes.position!.array as Float32Array, new Uint32Array(g.index!.array)]);
  }
  for (const [i, f] of fins().entries()) {
    yield;
    out.meshes.push({ name: `fin-${i}`, geo: fin(f, Math.max(0.55, f.high / 44)), far: 1400, shadow: true });
    const low = fin(f, Math.max(1.4, f.high / 14));
    out.solid.push([low.attributes.position!.array as Float32Array, new Uint32Array(low.index!.array)]);
  }
  return out;
}
const QUARRIES = { gravewood: new Quarry(cut), aurelle: new Quarry(cutAurelle) };
/** Cut all the rock of one country, a few milliseconds at a time. Done once. */
export const layRock = (of: keyof typeof QUARRIES = 'gravewood') => QUARRIES[of].lay();

export class LandRock {
  readonly group = new THREE.Group();
  readonly ready: Promise<void>;
  private laid: Laid | null = null;
  private solids: ReturnType<typeof physics.addTrimesh>[] = [];
  private meshes: { mesh: THREE.Mesh; far: number }[] = [];
  private fall: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  constructor(private readonly of: keyof typeof QUARRIES = 'gravewood') {
    this.group.name = 'dark-land-' + of;
    this.ready = layRock(of).then((l) => this.raise(l));
  }
  private raise(l: Laid) {
    if (this.laid) return;
    this.laid = l;
    if (!rock) {
      rock = darkGround(undefined, 'rock');
      worn = darkGround(undefined, 'boulder');
      // (these are open sheets: the side toward the sun has to cast too, or the light leaks through a hill)
      rock.shadowSide = THREE.DoubleSide;
    }
    for (const m of l.meshes) {
      const mesh = new THREE.Mesh(m.geo, m.name.endsWith('boulders') ? worn! : rock);
      mesh.name = m.name;
      mesh.castShadow = m.shadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      this.meshes.push({ mesh, far: m.far });
    }
    if (this.of !== 'gravewood') return;
    this.fall = new THREE.Mesh(fall(lands().terraces), violet());
    this.fall.name = 'violet-fall';
    this.fall.renderOrder = 5;
    this.group.add(this.fall);
  }
  warm() {
    // (the ground is open where this rock belongs: it can't be late)
    this.raise(this.laid ?? QUARRIES[this.of].now());
    if (!this.solids.length) this.stand();
  }
  leave() {
    for (const c of this.solids) physics.removeStatic(c);
    this.solids = [];
  }
  private stand() {
    if (!this.laid) return;
    physics.dark(() => {
      for (const [v, i] of this.laid!.solid) this.solids.push(markClimbable(physics.addTrimesh(v, i), 'rock'));
    });
  }
  update(dt: number, eye: THREE.Vector3) {
    for (const m of this.meshes) { const s = m.mesh.geometry.boundingSphere!; m.mesh.visible = s.center.distanceTo(eye) - s.radius < m.far; }
    if (this.fall) { this.fall.material.uniforms.t!.value += dt; this.fall.visible = this.fall.geometry.boundingSphere!.center.distanceTo(eye) < 420; }
  }
}

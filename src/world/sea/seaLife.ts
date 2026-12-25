import * as THREE from 'three';
import { overWater } from '../../render/waterOptics';
import type { FX } from '../../fx/particles';
import { SEA_LEVEL } from '../worldMap';
import { farGL } from './horizon';
import { ISLAND_PORTS } from './islandPortsData';
import { SIGHTS } from './lookout';
import { seaRandom } from './runtime';
import { waveAt } from './seaState';
import type { Ship } from './ship';
import type { Voyager } from './traffic';

// Life on the water, and signs of land (docs/design/sailing.md §9). None of it is only
// for show: gulls hang on the side the land lies, or over a boat with fish in her;
// dolphins come to a ship that's going well; a whale's breath marks deep water. By day
// a town is a thread of smoke before it's anything else, and by night it's a light.


/** A gull: a body, a tail and two bent wings, the wingtips marked so the shader can beat them. */
function gull() {
  const pos: number[] = [], dark: number[] = [];
  const tri = (...p: [number, number, number, number?][]) => { for (const [x, y, z, k] of p) { pos.push(x, y, z); dark.push(k ?? 0); } };
  for (const s of [-1, 1]) {
    tri([0, 0.05, 0.12], [s * 0.34, 0.09, 0.1], [0, 0.04, -0.12]); tri([s * 0.34, 0.09, 0.1], [s * 0.32, 0.07, -0.1], [0, 0.04, -0.12]);
    tri([s * 0.34, 0.09, 0.1], [s * 0.72, 0.02, -0.1, 1], [s * 0.32, 0.07, -0.1]);
    tri([0, 0.07, 0.1], [s * 0.06, 0, 0.05], [0, 0.01, 0.32]); tri([0, 0.07, 0.1], [0, 0.03, -0.3], [s * 0.06, 0, 0.05]); tri([0, -0.05, 0.05], [0, 0.01, 0.32], [s * 0.06, 0, 0.05]); tri([0, -0.05, 0.05], [s * 0.06, 0, 0.05], [0, 0.03, -0.3]);
  }
  tri([0, 0.03, -0.24], [0.08, 0.03, -0.42], [-0.08, 0.03, -0.42]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aDark', new THREE.Float32BufferAttribute(dark, 1)); g.computeVertexNormals(); return g;
}
/** A long smooth back: dolphins and whales are the same drawing at different sizes. */
function swimmer(len: number, girth: number, fin: number, back: number, belly: number) {
  const N = 12, R = 9, pos: number[] = [], col: number[] = [], idx: number[] = [], a = new THREE.Color(back), b = new THREE.Color(belly), c = new THREE.Color();
  for (let i = 0; i <= N; i++) { const t = i / N, z = (0.5 - t) * len, w = girth * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.92)), 0.8) * (1 - 0.25 * t); for (let j = 0; j < R; j++) { const q = (j / R) * Math.PI * 2; pos.push(Math.cos(q) * w, Math.sin(q) * w * (t > 0.7 ? 1.1 : 0.92), z); c.copy(a).lerp(b, THREE.MathUtils.smoothstep(-Math.sin(q), 0.1, 0.7)); col.push(c.r, c.g, c.b); if (i < N) { const u = i * R + j, v = i * R + ((j + 1) % R); idx.push(u, v, u + R, v, v + R, u + R); } } }
  const flat = (p: number[][]) => { const n = pos.length / 3; for (const q of p) { pos.push(q[0], q[1], q[2]); col.push(a.r, a.g, a.b); } idx.push(n, n + 1, n + 2, n, n + 2, n + 1); };
  flat([[0, girth * 0.8, len * 0.02], [0, girth * 0.9 + fin, -len * 0.09], [0, girth * 0.6, -len * 0.12]]);
  for (const s of [-1, 1]) { flat([[0, 0, -len * 0.42], [s * len * 0.14, 0, -len * 0.55], [0, 0, -len * 0.49]]); flat([[s * girth * 0.7, -girth * 0.3, len * 0.22], [s * (girth + len * 0.1), -girth * 0.7, len * 0.1], [s * girth * 0.7, -girth * 0.4, len * 0.12]]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

const GULLS = 14, PODS = 5;
interface Bird { a: number; r: number; h: number; w: number; bank: number; pos: THREE.Vector3; yaw: number }
interface Leaper { side: number; ahead: number; t: number; wait: number; pos: THREE.Vector3; up: boolean }
export class SeaLife {
  private birds: Bird[] = []; private flock = new THREE.Vector3(); private flocked = 0; private gulls: THREE.InstancedMesh; private gu = { uT: { value: 0 } };
  private pod: THREE.InstancedMesh; private leapers: Leaper[] = []; private podT = 45; private podLeft = 0;
  private whale: THREE.Mesh; private whaleT = 160; private breath = -1; private whaleAt = new THREE.Vector3(); private whaleYaw = 0;
  private t = 0;
  onWhale?: (at: THREE.Vector3) => void; onPod?: () => void;
  constructor(scene: THREE.Scene, private fx: FX) {
    const m = overWater(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }));
    const was = m.onBeforeCompile; m.onBeforeCompile = (s, r) => {
      was.call(m, s, r); s.uniforms.uT = this.gu.uT;
      s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float aDark; varying float vDark; uniform float uT;\nvoid main() {').replace('#include <begin_vertex>', `#include <begin_vertex>
        vDark = aDark; float who = instanceMatrix[3][0] * 0.013 + float(gl_InstanceID) * 2.4, beat = sin(uT * 9.0 + who) * smoothstep(-0.2, 0.6, sin(uT * 0.7 + who * 3.0));
        transformed.y += abs(position.x) * abs(position.x) * beat * 0.75;`);
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vDark;\nvoid main() {').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(vec3(0.86, 0.88, 0.9), vec3(0.09), smoothstep(0.55, 0.9, vDark));');
    }; m.customProgramCacheKey = () => 'gull';
    this.gulls = new THREE.InstancedMesh(gull(), m, GULLS); this.gulls.count = 0; this.gulls.frustumCulled = false; this.gulls.name = 'gulls'; scene.add(this.gulls);
    const wet = overWater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, side: THREE.DoubleSide }));
    this.pod = new THREE.InstancedMesh(swimmer(2.3, 0.26, 0.22, 0x3c4a58, 0xc8d2d8), wet, PODS); this.pod.count = 0; this.pod.frustumCulled = false; this.pod.name = 'dolphins'; scene.add(this.pod);
    this.whale = new THREE.Mesh(swimmer(17, 1.75, 0.5, 0x232a32, 0x566068), wet); this.whale.visible = false; this.whale.name = 'whale'; scene.add(this.whale);
    for (let i = 0; i < GULLS; i++) this.birds.push({ a: seaRandom() * 6.3, r: 9 + seaRandom() * 22, h: 5 + seaRandom() * 16, w: (seaRandom() < 0.5 ? -1 : 1) * (0.25 + seaRandom() * 0.25), bank: 0, pos: new THREE.Vector3(0, -99, 0), yaw: 0 });
  }
  /** What the gulls are over: a boat with fish in her, or the air on the landward side of you. */
  private roost(eye: THREE.Vector3, ship: Ship | null, near: Voyager[], out: THREE.Vector3) {
    const boat = near.find((v) => v.calling === 'fisher' && Math.hypot(v.x - eye.x, v.z - eye.z) < 420);
    if (boat) return out.set(boat.x, 0, boat.z);
    const land = nearestLand(eye); if (!land || land.d > 1150 || land.d < 10) return null;
    const base = ship?.pos ?? eye, off = Math.min(75, land.d * 0.6);
    return out.set(base.x + (land.x - base.x) / land.d * off, 0, base.z + (land.z - base.z) / land.d * off);
  }
  update(dt: number, eye: THREE.Vector3, ship: Ship | null, near: Voyager[], o: { atSea: boolean; night: boolean; storm: number; danger: number }) {
    this.t += dt; this.gu.uT.value = this.t;
    const at = o.atSea && !o.night && o.storm < 0.4 ? this.roost(eye, ship, near, R) : null;
    this.flocked = Math.max(0, Math.min(1, this.flocked + (at ? dt / 8 : -dt / 6)));
    if (at) { if (this.flocked < 0.02 || this.flock.distanceTo(at) > 500) this.flock.copy(at); else this.flock.lerp(at, Math.min(1, dt * 0.35)); }
    this.gulls.visible = this.flocked > 0.01; this.gulls.count = this.gulls.visible ? Math.ceil(this.flocked * GULLS) : 0;
    for (let i = 0; i < this.gulls.count; i++) {
      const b = this.birds[i]; b.a += b.w * dt; const r = b.r * (1 + 0.35 * Math.sin(this.t * 0.17 + i)), x = this.flock.x + Math.cos(b.a) * r, z = this.flock.z + Math.sin(b.a) * r * 0.8, y = SEA_LEVEL + b.h + Math.sin(this.t * 0.31 + i * 1.7) * 4 + (1 - this.flocked) * 30;
      b.yaw = Math.atan2(-Math.sin(b.a) * b.w, Math.cos(b.a) * 0.8 * b.w); b.pos.set(x, y, z);
      this.gulls.setMatrixAt(i, M.compose(b.pos, Q.setFromEuler(E.set(0, b.yaw, b.w > 0 ? -0.35 : 0.35, 'YXZ')), S.setScalar(1.15)));
    }
    this.gulls.instanceMatrix.needsUpdate = true;
    this.dolphins(dt, ship, o); this.whales(dt, eye, ship, o);
  }
  /** Bring a pod to the bow now. */
  callPod(n = PODS) { this.podLeft = 70; this.leapers = Array.from({ length: n }, (_, i) => ({ side: (i % 2 ? 1 : -1) * (1.5 + i * 0.9), ahead: 2 + seaRandom() * 7, t: 0, wait: i * 0.5 + seaRandom(), pos: new THREE.Vector3(), up: false })); this.onPod?.(); }
  private dolphins(dt: number, ship: Ship | null, o: { storm: number; danger: number }) {
    const good = !!ship && ship.speed > 3.4 && o.danger > 0.6 && o.danger < 3.4 && o.storm < 0.3;
    if (!this.leapers.length) { if (good && (this.podT -= dt) <= 0) { this.podT = 150 + seaRandom() * 200; if (seaRandom() < 0.7) this.callPod(3 + Math.floor(seaRandom() * 3)); } this.pod.count = 0; return; }
    this.podLeft -= dt; let n = 0;
    if (!ship) { this.leapers.length = 0; this.pod.count = 0; return; }
    const fx = Math.sin(ship.yaw), fz = Math.cos(ship.yaw), last = this.podLeft < 0 || !good;
    for (const l of this.leapers) {
      if (l.wait > 0) { l.wait -= dt; if (l.wait <= 0) { if (last) { l.wait = 99; continue; } l.t = 0; l.up = true; const s = l.side + Math.sign(l.side) * ship.beam * 0.6, a = ship.length * 0.45 + l.ahead; l.pos.set(ship.pos.x + fx * a + fz * s, 0, ship.pos.z + fz * a - fx * s); this.splash(l.pos, 5); } continue; }
      // Out in an arc and in again, keeping up with her.
      l.t += dt / 1.05; const go = Math.max(4.5, ship.speed + 1); l.pos.x += fx * go * dt; l.pos.z += fz * go * dt;
      const h = Math.sin(l.t * Math.PI) * 1.55 - 0.45, y = SEA_LEVEL + waveAt(l.pos.x, l.pos.z).y + h;
      if (l.t >= 1) { this.splash(l.pos, 9); l.wait = 0.25 + seaRandom() * 1.1; l.ahead = 1 + seaRandom() * 8; continue; }
      this.pod.setMatrixAt(n++, M.compose(P.set(l.pos.x, y, l.pos.z), Q.setFromEuler(E.set(-Math.cos(l.t * Math.PI) * 0.75, ship.yaw, 0, 'YXZ')), S.setScalar(1)));
    }
    this.pod.count = n; this.pod.instanceMatrix.needsUpdate = true;
    if (last && this.leapers.every((l) => l.wait > 50)) this.leapers.length = 0;
  }
  private splash(at: THREE.Vector3, n: number) { this.fx.alpha.spawn({ pos: P.set(at.x, SEA_LEVEL + waveAt(at.x, at.z).y + 0.1, at.z), spread: 0.5, count: n, life: [0.35, 0.8], size: [0.15, 0.5], color: 0xf2f8fa, alpha: 0.7, gravity: 6, upBias: 1.4 }); }
  /** A whale comes up to breathe. */
  callWhale(at: THREE.Vector3, yaw = seaRandom() * 6.3) { this.whaleAt.copy(at); this.whaleYaw = yaw; this.breath = 0; this.onWhale?.(at); }
  private whales(dt: number, eye: THREE.Vector3, ship: Ship | null, o: { atSea: boolean; danger: number; storm: number }) {
    if (this.breath < 0) {
      this.whale.visible = false;
      if (!ship || !o.atSea || o.danger < 1.4 || o.storm > 0.3 || (this.whaleT -= dt) > 0) return;
      this.whaleT = 260 + seaRandom() * 320; const a = ship.yaw + (seaRandom() - 0.5) * 1.6, d = 130 + seaRandom() * 130; P.set(ship.pos.x + Math.sin(a) * d, 0, ship.pos.z + Math.cos(a) * d);
      const land = nearestLand(P); if (!land || land.d > 700) this.callWhale(P.clone(), ship.yaw + 1.2 + seaRandom());
      return;
    }
    // Four breaths, each a slow roll of the back; on the last she sounds.
    const was = this.breath; this.breath += dt; const cyc = 7.5, k = Math.floor(this.breath / cyc), t = (this.breath % cyc) / cyc;
    this.whaleAt.x += Math.sin(this.whaleYaw) * 1.7 * dt; this.whaleAt.z += Math.cos(this.whaleYaw) * 1.7 * dt;
    const deep = k >= 3, y = SEA_LEVEL + waveAt(this.whaleAt.x, this.whaleAt.z).y * 0.5 + (t < 0.62 ? Math.sin((t / 0.62) * Math.PI) * 1.5 - 2.4 : -2.4 - (t - 0.62) * 8);
    this.whale.visible = true; this.whale.position.set(this.whaleAt.x, y, this.whaleAt.z); this.whale.rotation.set((t - 0.31) * (deep ? 1.5 : 0.55), this.whaleYaw, 0, 'YXZ');
    if (was < k * cyc + 1.7 && this.breath >= k * cyc + 1.7) { P.set(this.whaleAt.x + Math.sin(this.whaleYaw) * 5.5, y + 1.7, this.whaleAt.z + Math.cos(this.whaleYaw) * 5.5); this.fx.alpha.spawn({ pos: P, vel: new THREE.Vector3(0, 7.5, 0), spread: 0.35, count: 34, life: [0.9, 1.9], size: [0.5, 2.1], color: 0xf4f8fa, alpha: 0.5, gravity: 3.5, upBias: 0.5 }); }
    if (this.breath > cyc * 4 || Math.hypot(this.whaleAt.x - eye.x, this.whaleAt.z - eye.z) > 900) this.breath = -1;

  }
  /** What the glass would find. */
  get whaleAbout() { return this.breath >= 0 ? this.whaleAt : null; }
  reset() { this.flocked = 0; this.leapers = []; this.podT = 45; this.whaleT = 160; this.breath = -1; this.gulls.count = this.pod.count = 0; this.whale.visible = false; }
}
const TOWNS = ISLAND_PORTS.map((p) => ({ id: p.id, x: p.land[0], z: p.land[1] }));
const LAND = [...SIGHTS.map((s) => ({ x: s.x, z: s.z, r: s.r })), { x: 3950, z: -1050, r: 420 }];
/** The nearest shore, near enough: islands are taken as round. */
function nearestLand(p: THREE.Vector3) { let best: { x: number; z: number; d: number } | null = null; for (const s of LAND) { const d = Math.max(0, Math.hypot(s.x - p.x, s.z - p.z) - s.r * 0.8); if (!best || d < best.d) best = { x: s.x, z: s.z, d: Math.max(1, d) }; } return best; }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), R = new THREE.Vector3();

/** Smoke by day and lights by night, seen from miles off. */
export class SignsOfLand {
  private smoke: THREE.InstancedMesh; private lamps: THREE.Points; private su = { uT: { value: 0 }, uCol: { value: new THREE.Color() }, uK: { value: 0 }, uWind: { value: new THREE.Vector2() } }; private lu = { uT: { value: 0 }, uK: { value: 0 }, uPx: { value: 1 } };
  static readonly MOST = 40;
  constructor(scene: THREE.Scene) {
    const g = new THREE.PlaneGeometry(1, 1, 1, 14); g.translate(0, 0.5, 0);
    this.smoke = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: this.su, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform vec2 uWind; varying vec2 vUv2; varying float vD; varying float vWho; ${farGL}
        void main() {
          vec3 at = instanceMatrix[3].xyz; vec2 to = at.xz - cameraPosition.xz; vD = length(to); vec2 side = vec2(-to.y, to.x) / max(vD, 1.0);
          float h = position.y, w = 7.0 + 60.0 * pow(h, 1.3); vUv2 = uv; vWho = at.x * 0.013;
          vec3 wp = at; wp.y += 5.0 + h * 135.0 - sunkBy(vD); wp.xz += side * position.x * w + uWind * pow(h, 1.6) * 90.0;
          gl_Position = farPlace(wp);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uT, uK; uniform vec3 uCol; varying vec2 vUv2; varying float vD; varying float vWho;
        float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 a = fract(sin(vec4(dot(i, vec2(12.99, 78.23)), dot(i + vec2(1, 0), vec2(12.99, 78.23)), dot(i + vec2(0, 1), vec2(12.99, 78.23)), dot(i + 1.0, vec2(12.99, 78.23)))) * 43758.5); return mix(mix(a.x, a.y, f.x), mix(a.z, a.w, f.x), f.y); }
        void main() {
          float x = abs(vUv2.x - 0.5) * 2.0, h = vUv2.y, n = n1(vec2(vUv2.x * 3.0 + vWho, h * 7.0 - uT * 0.16)) * 0.6 + n1(vec2(vUv2.x * 7.0, h * 17.0 - uT * 0.3 + vWho)) * 0.4;
          float a = (1.0 - smoothstep(0.25, 1.0, x + (n - 0.5) * 0.9)) * smoothstep(0.0, 0.05, h) * (1.0 - smoothstep(0.35, 1.0, h)) * (0.4 + 0.6 * n);
          a *= uK * smoothstep(260.0, 700.0, vD) * (1.0 - smoothstep(3000.0, 4400.0, vD)); if (a < 0.004) discard;
          gl_FragColor = vec4(uCol, a * 0.75);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), TOWNS.length + 1);
    [...TOWNS, { x: 3900, z: -1040 }].forEach((p, i) => this.smoke.setMatrixAt(i, M.makeTranslation(p.x, 6, p.z)));
    this.smoke.frustumCulled = false; this.smoke.renderOrder = 4; this.smoke.name = 'town-smoke'; scene.add(this.smoke);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SignsOfLand.MOST * 3), 3)); lg.setAttribute('aLamp', new THREE.BufferAttribute(new Float32Array(SignsOfLand.MOST * 2), 2)); lg.setDrawRange(0, 0);
    this.lamps = new THREE.Points(lg, overWater(new THREE.ShaderMaterial({
      uniforms: this.lu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec2 aLamp; uniform float uPx, uT, uK; varying float vA; ${farGL}
        void main() { vec3 wp = position; float d = length(wp.xz - cameraPosition.xz); wp.y -= sunkBy(d) * 0.8; gl_Position = farPlace(wp); gl_Position.z -= 0.0004 * gl_Position.w;
          // A lighthouse turns: dark, a sweep, and dark again.
          float sweep = aLamp.y > 0.5 ? 0.25 + 1.6 * pow(max(0.0, sin(uT * 0.8 + position.x)), 14.0) : 0.85 + 0.15 * sin(uT * 5.0 + position.x);
          vA = uK * min(1.6, aLamp.x * 1.5) * sweep * exp(-d / 5200.0); gl_PointSize = uPx * clamp(15.0 + 2400.0 / d, 15.0, 34.0) * (aLamp.y > 0.5 ? 1.7 : 1.0); }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0, core = smoothstep(0.24, 0.05, r), a = (core * 0.9 + 0.6 * pow(max(0.0, 1.0 - r), 2.2)) * vA;
          gl_FragColor = vec4(mix(vec3(1.0, 0.36, 0.07), vec3(1.0, 0.6, 0.22), core) * a, a);
          #include <colorspace_fragment>
        }`,
    })));
    this.lamps.frustumCulled = false; this.lamps.renderOrder = 5; this.lamps.name = 'far-lamps'; scene.add(this.lamps);
  }
  update(dt: number, on: boolean, o: { night: number; murk: number; sky: THREE.Color; wind: THREE.Vector2; wanted: { x: number; y: number; z: number; k: number; turns: boolean }[]; px: number }) {
    this.su.uT.value += dt; this.lu.uT.value += dt; const air = Math.max(0, 1 - o.murk);
    this.smoke.visible = on && o.night < 0.7 && air > 0.1; this.su.uK.value = (1 - o.night) * air; this.su.uCol.value.copy(o.sky).multiplyScalar(0.55); this.su.uWind.value.copy(o.wind);
    this.lamps.visible = on && o.night > 0.15 && air > 0.05; this.lu.uK.value = o.night * air; this.lu.uPx.value = o.px;
    if (!this.lamps.visible) return;
    const g = this.lamps.geometry, p = g.attributes.position as THREE.BufferAttribute, l = g.attributes.aLamp as THREE.BufferAttribute; let n = 0;
    for (const t of TOWNS) { p.setXYZ(n, t.x, 9, t.z); l.setXY(n++, 0.8, 0); }
    for (const w of o.wanted) { if (n >= SignsOfLand.MOST) break; p.setXYZ(n, w.x, w.y, w.z); l.setXY(n++, w.k, w.turns ? 1 : 0); }
    g.setDrawRange(0, n); p.needsUpdate = l.needsUpdate = true;
  }
}

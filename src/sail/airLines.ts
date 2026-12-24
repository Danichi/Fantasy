import * as THREE from 'three';
import { overWater } from '../render/waterOptics';
import { gustAt } from './breeze';

// Wind you can see: a few pale threads of air running with the breeze over the
// sea round the boat, quicker and thicker in a puff. Some curl over on themselves.

const LINES = 16, POINTS = 20;
interface Thread { x: number; y: number; z: number; t: number; life: number; wait: number; curl: number; phase: number; head: number }

export class AirLines {
  readonly mesh: THREE.Mesh;
  private threads: Thread[] = []; private trail = new Float32Array(LINES * POINTS * 3);
  private pos: THREE.BufferAttribute; private alpha: THREE.BufferAttribute;
  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry(), idx: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(LINES * POINTS * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.alpha = new THREE.BufferAttribute(new Float32Array(LINES * POINTS * 2), 1).setUsage(THREE.DynamicDrawUsage);
    for (let l = 0; l < LINES; l++) {
      this.threads.push({ x: 0, y: 0, z: 0, t: 1, life: 1, wait: l * 0.35, curl: 0, phase: 0, head: 0 });
      for (let i = 0; i < POINTS - 1; i++) { const a = (l * POINTS + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    g.setAttribute('position', this.pos); g.setAttribute('aAlpha', this.alpha); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, overWater(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute float aAlpha; varying float vA; void main() { vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; void main() { if (vA < 0.004) discard; gl_FragColor = vec4(vec3(0.95, 0.99, 1.0), vA); }',
    })));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false; this.mesh.name = 'air-lines';
    scene.add(this.mesh);
  }
  update(dt: number, on: boolean, at: THREE.Vector3, wind: { x: number; z: number }, camera: THREE.Vector3) {
    if (!on && !this.mesh.visible) return;
    const w = Math.hypot(wind.x, wind.z), dx = w ? wind.x / w : 1, dz = w ? wind.z / w : 0;
    let any = false;
    this.threads.forEach((s, l) => {
      const o = l * POINTS * 3;
      if (s.t >= s.life) {
        s.wait -= dt;
        for (let i = 0; i < POINTS; i++) this.alpha.array[(l * POINTS + i) * 2] = this.alpha.array[(l * POINTS + i) * 2 + 1] = 0;
        if (s.wait > 0 || !on) return;
        // Start upwind and to one side; prefer to run through the puffs.
        for (let k = 0; k < 4; k++) {
          const b = (Math.random() - 0.5) * 46, u = -8 - Math.random() * 26;
          s.x = at.x + dx * u - dz * b; s.z = at.z + dz * u + dx * b;
          if (gustAt(s.x, s.z) > 0.35 || Math.random() < 0.3) break;
        }
        s.y = at.y + 0.9 + Math.random() ** 1.6 * 6.5; s.t = 0; s.life = 2.1 + Math.random() * 1.4; s.wait = 0.3 + Math.random() * 1.6;
        s.curl = Math.random() < 0.28 ? 1 : 0; s.phase = Math.random() * 6;
        for (let i = 0; i < POINTS; i++) { this.trail[o + i * 3] = s.x; this.trail[o + i * 3 + 1] = s.y; this.trail[o + i * 3 + 2] = s.z; }
      }
      s.t += dt; any = true;
      const v = w * (1.15 + gustAt(s.x, s.z) * 0.5), k = s.t / s.life;
      // A loop partway along, for the ones that curl.
      const loop = s.curl ? THREE.MathUtils.smoothstep(k, 0.38, 0.42) * (1 - THREE.MathUtils.smoothstep(k, 0.62, 0.66)) : 0, a = ((k - 0.4) / 0.24) * Math.PI * 2;
      const fwd = v * (1 - loop + loop * Math.cos(a) * 0.9), rise = loop * Math.sin(a) * v * 0.55 + Math.sin(s.t * 2.3 + s.phase) * 0.4 * (1 - loop);
      const weave = Math.sin(s.t * 1.7 + s.phase) * 0.9;
      s.x += (dx * fwd - dz * weave) * dt; s.z += (dz * fwd + dx * weave) * dt; s.y = Math.max(at.y + 0.4, s.y + rise * dt);
      s.head += dt;
      if (s.head > 0.045) { s.head = 0; this.trail.copyWithin(o + 3, o, o + (POINTS - 1) * 3); }
      this.trail[o] = s.x; this.trail[o + 1] = s.y; this.trail[o + 2] = s.z;
      const near = 0.24 + gustAt(s.x, s.z) * 0.3, fade = Math.min(1, k * 6) * Math.min(1, (1 - k) * 3.2) * near;
      for (let i = 0; i < POINTS; i++) {
        const j = o + i * 3, n = o + Math.min(POINTS - 1, i + 1) * 3, p = o + Math.max(0, i - 1) * 3;
        P.fromArray(this.trail, j); T.set(this.trail[p] - this.trail[n], this.trail[p + 1] - this.trail[n + 1], this.trail[p + 2] - this.trail[n + 2]);
        S.subVectors(camera, P); const d = S.length(); S.cross(T); if (S.lengthSq() < 1e-8) S.set(0, 1, 0); S.normalize();
        const q = i / (POINTS - 1), wide = (0.012 + d * 0.0011) * Math.min(1, 0.4 + d / 30) * Math.sin(Math.PI * Math.min(1, q * 0.94 + 0.06)), m = (l * POINTS + i) * 2;
        this.pos.setXYZ(m, P.x + S.x * wide, P.y + S.y * wide, P.z + S.z * wide); this.pos.setXYZ(m + 1, P.x - S.x * wide, P.y - S.y * wide, P.z - S.z * wide);
        this.alpha.array[m] = this.alpha.array[m + 1] = fade * (1 - q) * Math.min(1, Math.max(0, d - 4) / 6);
      }
    });
    this.mesh.visible = any || on;
    this.pos.needsUpdate = this.alpha.needsUpdate = true;
  }
}
const P = new THREE.Vector3(), T = new THREE.Vector3(), S = new THREE.Vector3();

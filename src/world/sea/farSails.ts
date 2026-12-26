import * as THREE from 'three';
import { PLANS, gunwale, skinAt, type ShipPlan } from '../../sail/plan';
import { farGL } from './horizon';

// Sails on the horizon (docs/design/sailing.md §9): every ship too far off to be
// built in full, drawn from the same plans in a few hundred triangles. She sinks with
// the curve of the sea, so you raise her topsails first and her hull last.

type FarHull = keyof typeof PLANS;
export interface FarShip { hull: FarHull; x: number; z: number; yaw: number; hullColor: number; sail: number; heel: number; /** how much canvas she has up, 0..1 */ set: number }

function shape(p: ShipPlan) {
  const pos: number[] = [], part: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, k: number) => { for (const v of [a, b, c]) { pos.push(v.x, v.y, v.z); part.push(k); } };
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, k: number) => { tri(a, b, c, k); tri(a, c, d, k); };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), N = 9;
  for (const s of [-1, 1]) for (let i = 0; i < N; i++) for (const [k0, k1] of [[0.25, 0.7], [0.7, 1]]) {
    const at = (t: number, k: number) => skinAt(p, t, k, s);
    quad(at(i / N, k0), at((i + 1) / N, k0), at((i + 1) / N, k1), at(i / N, k1), k1 === 1 ? 0.2 : 0);
  }
  quad(skinAt(p, 0, 0.25, -1), skinAt(p, 0, 0.25, 1), skinAt(p, 0, 1, 1), skinAt(p, 0, 1, -1), 0);
  for (let i = 0; i < N; i++) { const y = (t: number) => gunwale(p, t) - 0.7, a = skinAt(p, i / N, 1, -1), b = skinAt(p, (i + 1) / N, 1, -1), t = i / N, u = (i + 1) / N; quad(v(a.x, y(t), a.z), v(b.x, y(u), b.z), v(-b.x, y(u), b.z), v(-a.x, y(t), a.z), 0.35); }
  const spar = (a: THREE.Vector3, b: THREE.Vector3, r: number) => { const up = Math.abs(b.y - a.y) > Math.abs(b.z - a.z); quad(a.clone().add(v(-r, 0, 0)), b.clone().add(v(-r, 0, 0)), b.clone().add(v(r, 0, 0)), a.clone().add(v(r, 0, 0)), 0.1); const w = up ? v(0, 0, r) : v(0, r, 0); quad(a.clone().sub(w), b.clone().sub(w), b.clone().add(w), a.clone().add(w), 0.1); };
  spar(v(...p.sprit.from), v(...p.sprit.to), 0.14);
  for (const m of p.masts) {
    spar(v(0, m.deck, m.z), v(0, m.top, m.z), Math.max(0.16, m.r));
    for (const s of m.sails) {
      if (s.kind === 'square') {
        // (A belly in it: three cloths across.)
        for (let i = -1.5; i < 1.5; i++) { const b = (x: number) => m.z + 0.5 + (1 - (x / 1.5) ** 2) * s.w * 0.12, x = (q: number, w: number) => (q / 1.5) * (w / 2); quad(v(x(i, s.foot), s.y - s.drop, b(i)), v(x(i + 1, s.foot), s.y - s.drop, b(i + 1)), v(x(i + 1, s.w), s.y, b(i + 1) - 0.3), v(x(i, s.w), s.y, b(i) - 0.3), 1); }
        spar(v(0, s.y, m.z + 0.3), v(0, s.y + 0.01, m.z + 0.3), 0.1);
      } else if (s.kind === 'gaff') quad(v(0.3, s.y, m.z - 0.3), v(0.9, s.y + 0.2, m.z - s.w), v(0.9, s.y + s.drop + s.foot * 0.35, m.z - s.foot), v(0.2, s.y + s.drop, m.z - 0.3), 1);
      else tri(v(0, s.y, m.z + 0.4), v(0, s.drop + 0.6, s.w), v(0.6, s.drop, m.z + 0.7), 1);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1)); g.computeVertexNormals();
  return g;
}

const MAX = 14;
export class FarSails {
  private kinds = new Map<FarHull, { mesh: THREE.InstancedMesh; hull: THREE.InstancedBufferAttribute; sail: THREE.InstancedBufferAttribute }>();
  private u = { uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSky: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uThick: { value: 0 } };
  constructor(scene: THREE.Scene) {
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute float aPart; attribute vec3 aHull; attribute vec4 aSail; varying vec3 vC; varying vec3 vN; varying vec3 vP; varying float vD; varying float vCloth;
        ${farGL}
        void main() {
          vec3 at = position; vCloth = step(0.5, aPart);
          vec4 wp = instanceMatrix * vec4(at, 1.0); vec3 heart = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vD = length(heart.xz - cameraPosition.xz); wp.y -= sunkBy(vD);
          vC = vCloth > 0.5 ? aSail.rgb : aPart > 0.3 ? vec3(0.32, 0.22, 0.13) : mix(aHull, aHull * 1.7 + 0.03, step(0.15, aPart));
          vN = normalize(mat3(instanceMatrix) * normal); vP = wp.xyz;
          // (At anchor, with her canvas furled, she's bare poles.)
          if (vCloth > 0.5 && aSail.w < 0.15) { gl_Position = vec4(0.0, 0.0, 9.0, 1.0); return; }
          gl_Position = farPlace(wp.xyz);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun, uSunDir, uSky, uHaze; uniform float uThick; varying vec3 vC; varying vec3 vN; varying vec3 vP; varying float vD; varying float vCloth;
        void main() {
          vec3 n = normalize(vN), v = normalize(cameraPosition - vP); if (dot(n, v) < 0.0) n = -n;
          float l = max(0.0, dot(n, uSunDir)), through = max(0.0, -dot(n, uSunDir)) * 0.55 * vCloth;
          vec3 col = vC * (uSun * (l * 0.85 + through) + uSky * (0.55 + 0.25 * n.y));
          col = mix(col, uHaze, clamp(1.0 - exp(-max(0.0, vD - 250.0) * (0.00026 + uThick * 0.004)), 0.0, 0.96));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    for (const id of Object.keys(PLANS) as FarHull[]) {
      const g = shape(PLANS[id]), hull = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3), sail = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
      g.setAttribute('aHull', hull); g.setAttribute('aSail', sail);
      const mesh = new THREE.InstancedMesh(g, mat, MAX); mesh.count = 0; mesh.frustumCulled = false; mesh.name = 'far-sails'; mesh.castShadow = mesh.receiveShadow = false; scene.add(mesh);
      this.kinds.set(id, { mesh, hull, sail });
    }
  }
  light(s: { haze: THREE.Color; sunColor: THREE.Color; hemiSky: THREE.Color; lightDir: THREE.Vector3; sunIntensity: number; night?: number }, w: { fog: number; rain: number; cloud: number }) {
    this.u.uSun.value.copy(s.sunColor).multiplyScalar(s.sunIntensity * 0.32 * (1 - w.cloud * 0.6) * (1 - (s.night ?? 0) * 0.5)); this.u.uSky.value.copy(s.hemiSky).multiplyScalar(1 - (s.night ?? 0) * 0.6); this.u.uSunDir.value.copy(s.lightDir); this.u.uHaze.value.copy(s.haze); this.u.uThick.value = w.fog + w.rain * 0.3;
  }
  draw(ships: FarShip[], level: number) {
    for (const [id, k] of this.kinds) {
      let n = 0;
      for (const s of ships) {
        if (s.hull !== id || n >= MAX) continue;
        k.mesh.setMatrixAt(n, M.compose(P.set(s.x, level, s.z), Q.setFromEuler(E.set(0, s.yaw, s.heel, 'YXZ')), ONE));
        C.set(s.hullColor); k.hull.setXYZ(n, C.r, C.g, C.b); C.set(s.sail); k.sail.setXYZW(n, C.r, C.g, C.b, s.set); n++;
      }
      k.mesh.count = n; k.mesh.visible = n > 0; k.mesh.instanceMatrix.needsUpdate = k.hull.needsUpdate = k.sail.needsUpdate = true;
    }
  }
}
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color(), ONE = new THREE.Vector3(1, 1, 1);

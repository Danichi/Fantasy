import * as THREE from 'three';
import { DARK_U } from '../../render/darkSky';
import { beforeView } from '../../render/view';
import { darkHeightAt as heightAt } from './landform';
import { FIELD, wheatAt } from './landform/glenLand';
import { hash2, rng } from './flora/noise';
import { darkGL } from './surfaces';

// The wheat of the endless day, turned to stone where it stood: taller than you
// are, every ear still on it. It never moves. A sunwheel is trodden in it.

const STEP = 1.18, CELL = 16;
/** how far each make of a clump is worn, nearest first */
const REACH = [13, 40, 130, 520];

/** A clump of stalks, `n` of them, each with its ear. fine 0: ears of set grains; 1: ribbed ears; 2: ears as spindles; 3: a few blades. */
function clump(seed: number, n: number, fine: number) {
  const r = rng(seed), P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [], v = new THREE.Vector3(), m = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3(), D = new THREE.Vector3();
  const tube = (pts: THREE.Vector3[], rad: number[], sides: number, ear: number) => {
    const base = P.length / 3;
    pts.forEach((p, i) => {
      D.subVectors(pts[Math.min(pts.length - 1, i + 1)]!, pts[Math.max(0, i - 1)]!).normalize();
      X.set(D.y, -D.x, 0.001).normalize(); Z.crossVectors(X, D);
      for (let s = 0; s < sides; s++) { const a = (s / sides) * Math.PI * 2; m.copy(X).multiplyScalar(Math.cos(a)).addScaledVector(Z, Math.sin(a)); v.copy(p).addScaledVector(m, rad[i]!); P.push(v.x, v.y, v.z); N.push(m.x, m.y, m.z); U.push(ear ? 1 : 0, p.y / 2.2); }
      if (i) for (let s = 0; s < sides; s++) { const a = base + i * sides + s, b = base + i * sides + ((s + 1) % sides); I.push(a - sides, b - sides, a, b - sides, b, a); }
    });
  };
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * STEP * 0.62, x = Math.cos(a) * d, z = Math.sin(a) * d, tall = 1.35 + r() * 0.62, bow = 0.12 + r() * 0.34, dir = (r() - 0.5) * 1.5, dx = Math.cos(dir) * bow, dz = Math.sin(dir) * bow, wide = fine > 1 ? 0.013 + fine * 0.004 : 0.0105;
    const at = (t: number) => new THREE.Vector3(x + dx * t * t * tall * 0.5, tall * t * (1 - 0.1 * bow * t), z + dz * t * t * tall * 0.5), segs = [5, 3, 2, 1][fine]!, line: THREE.Vector3[] = [], rad: number[] = [];
    for (let k = 0; k <= segs; k++) { line.push(at(k / segs)); rad.push(wide * (1 - 0.25 * (k / segs))); }
    line[0]!.y = -0.1;
    tube(line, rad, fine ? 3 : 5, 0);
    // The ear nods over from the top of the stalk.
    const top = at(1), lean = new THREE.Vector3(dx * 1.5 + 0.12, 0.85, dz * 1.5).normalize(), L = 0.24 + r() * 0.13, W = 0.036 + r() * 0.012, down = (t: number) => top.clone().addScaledVector(lean, L * t).add(new THREE.Vector3(dx * 0.32 * t * t, -0.07 * t * t, dz * 0.32 * t * t));
    if (fine === 0) {
      const rows = 9;
      for (let k = 0; k < rows; k++) for (const s of [0, 1, 2]) {
        const t = k / rows, c = down(t), e = (s / 3) * 6.28 + (k % 2) * 1.05, o = new THREE.Vector3(Math.cos(e), 0.2, Math.sin(e)), g = W * (1 - 0.45 * Math.abs(t - 0.3));
        tube([c.clone().addScaledVector(o, g * 0.35), c.clone().addScaledVector(o, g * 0.95).addScaledVector(lean, 0.02), c.clone().addScaledVector(o, g * 1.05).addScaledVector(lean, 0.05)], [g * 0.3, g * 0.52, 0.002], 4, 1);
      }
      for (let k = 0; k < 7; k++) { const t = 0.2 + k * 0.12, c = down(t), e = k * 2.4; tube([c, c.clone().addScaledVector(lean, 0.2 + r() * 0.1).add(new THREE.Vector3(Math.cos(e) * 0.07, 0, Math.sin(e) * 0.07))], [0.0035, 0.0008], 3, 1); }
    } else if (fine === 1) tube([0, 0.12, 0.25, 0.38, 0.52, 0.66, 0.82, 1].map(down), [0.6, 1.15, 0.85, 1.2, 0.85, 1.05, 0.65, 0.12].map((k) => k * W), 5, 1);
    else if (fine === 2) tube([0, 0.4, 1].map(down), [W * 0.6, W * 1.25, 0.004], 3, 1);
    else tube([down(0), down(0.45), down(1)], [W * 1.4, W * 2.2, 0.01], 3, 1);
    // A dead leaf or two.
    if (fine < 2) for (let k = 0; k < (fine ? 1 : 2); k++) {
      const s = at(0.28 + r() * 0.35), e = r() * 6.28, l = 0.3 + r() * 0.35, ex = Math.cos(e), ez = Math.sin(e), base = P.length / 3, w = 0.016;
      for (const [t, y] of [[0, 0], [0.45, 0.13], [1, -0.12]] as const) for (const q of t === 1 ? [0] : [-1, 1]) { P.push(s.x + ex * l * t - ez * w * q, s.y + y, s.z + ez * l * t + ex * w * q); N.push(-ex * 0.3, 0.9, -ez * 0.3); U.push(0.35, s.y / 2.2); }
      I.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('ear', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeBoundingSphere();
  return g;
}

function material() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0, side: THREE.DoubleSide });
  m.name = 'dark-wheat';
  m.userData.styleSoftness = 0;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, DARK_U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 ear; attribute float fade; varying float vFade; varying vec2 vEar; varying vec3 vDW, vDN;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w=vec4(transformed,1.); vec3 n=objectNormal;
        #ifdef USE_INSTANCING
          w=instanceMatrix*w; n=mat3(instanceMatrix)*n;
        #endif
        vDW=(modelMatrix*w).xyz; vDN=n; vEar=ear; vFade=fade; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vFade; varying vec2 vEar; varying vec3 vDW, vDN; ${darkGL} vec3 dGlow; float dRough;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if(vFade!=0.){ float grain=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); if(vFade>0.?grain<vFade:grain>=-vFade) discard; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      float near=1.-smoothstep(12.,40.,length(vViewPosition)), band=dN(vec3(vDW.x*.7,vDW.y*9.,vDW.z*.7)+dN(vDW*4.)*2.);
      // Agate: pale gold and grey in bands, honey where the light gets into the ears.
      vec3 col=mix(vec3(.19,.145,.105),vec3(.40,.315,.215),smoothstep(.2,.8,dF(vDW*.31)));
      col=mix(col,vec3(.52,.385,.22),vEar.x*.62);
      col*=mix(1.,.62+.76*band,near*.9);
      col=mix(col,vec3(.085,.075,.075),smoothstep(.52,.72,dF(vDW*.13+9.))*.6);
      col*=smoothstep(-.12,.62,vEar.y)*.86+.14;
      dRough=mix(.82,.42,vEar.x*near);
      diffuseColor.rgb*=col;
      vec3 eye=normalize(vDW-cameraPosition);
      dGlow=col*pow(max(0.,dot(eye,dkSun)),5.)*mix(vec3(.85,.40,.28),vec3(1.5,.32,.08),dkNight)*(.25+vEar.x)*vEar.y;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor=dRough;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(normalize(vDN)*(gl_FrontFacing?1.:-1.),0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=dGlow;`);
  };
  m.customProgramCacheKey = () => 'dark-wheat';
  return m;
}

interface Bed { sphere: THREE.Sphere; at: Float32Array; m: Float32Array; n: number }
const MELT = 0.2, S = new THREE.Sphere();

export class StoneWheat {
  readonly group = new THREE.Group();
  private beds: Bed[] | null = null;
  private makes: { mesh: THREE.InstancedMesh; fade: THREE.InstancedBufferAttribute }[] = [];
  private near = false;
  constructor() {
    this.group.name = 'stone-wheat';
    this.group.visible = false;
    beforeView((eye, frustum) => { if (this.near && this.group.parent) this.draw(eye, frustum); });
  }
  /** Where every clump stands. (Once, the first time anyone comes near enough to see it.) */
  private sow() {
    const beds = new Map<string, number[]>(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), K = new THREE.Vector3();
    for (let i = Math.floor((FIELD.x - FIELD.rx * 1.15) / STEP); i * STEP < FIELD.x + FIELD.rx * 1.15; i++) for (let j = Math.floor((FIELD.z - FIELD.rz * 1.15) / STEP); j * STEP < FIELD.z + FIELD.rz * 1.15; j++) {
      const x = (i + (hash2(i, j) - 0.5) * 0.8) * STEP, z = (j + (hash2(j, i + 77) - 0.5) * 0.8) * STEP, w = wheatAt(x, z);
      if (w < 0.12 || hash2(i + 9, j + 3) > w * 1.3) continue;
      const k = (0.86 + 0.3 * hash2(i + 31, j)) * (0.62 + 0.38 * Math.min(1, w * 1.2)), key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
      M.compose(P.set(x, heightAt(x, z) - 0.03, z), Q.setFromAxisAngle(UP, (hash2(i, j + 55) - 0.5) * 1.1), K.set(1, k, 1));
      let b = beds.get(key);
      if (!b) beds.set(key, (b = []));
      b.push(...M.elements);
    }
    let total = 0;
    this.beds = [...beds.values()].map((e) => {
      const n = e.length / 16, at = new Float32Array(n * 3), box = new THREE.Box3();
      for (let i = 0; i < n; i++) { at.set([e[i * 16 + 12]!, e[i * 16 + 13]!, e[i * 16 + 14]!], i * 3); box.expandByPoint(P.fromArray(at, i * 3)); }
      total += n;
      return { sphere: box.expandByScalar(1.6).getBoundingSphere(new THREE.Sphere()), at, m: new Float32Array(e), n };
    });
    const mat = material();
    this.makes = ([[17, 13, 0], [17, 11, 1], [17, 9, 2], [17, 5, 3]] as const).map(([seed, n, fine], i) => {
      const g = clump(seed, n, fine), max = Math.min(total, [900, 5200, total, total][i]!), fade = new THREE.InstancedBufferAttribute(new Float32Array(max), 1), mesh = new THREE.InstancedMesh(g, mat, max);
      fade.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('fade', fade);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.castShadow = i === 1 || i === 2;
      mesh.count = 0;
      mesh.name = 'wheat-' + fine;
      this.group.add(mesh);
      return { mesh, fade };
    });
  }
  get count() {
    return this.beds?.reduce((n, b) => n + b.n, 0) ?? 0;
  }
  private draw(eye: THREE.Vector3, frustum: THREE.Frustum) {
    const n = [0, 0, 0, 0];
    for (const b of this.beds!) {
      const near = b.sphere.center.distanceTo(eye) - b.sphere.radius;
      if (near > REACH[3]!) continue;
      // (what is close behind you still throws its shadow in front of you)
      if (near > 14 && !frustum.intersectsSphere(S.copy(b.sphere))) continue;
      for (let i = 0; i < b.n; i++) {
        const d = Math.hypot(b.at[i * 3]! - eye.x, b.at[i * 3 + 1]! - eye.y, b.at[i * 3 + 2]! - eye.z);
        for (let k = 0; k < 4; k++) {
          const far = REACH[k]!, from = k ? REACH[k - 1]! : 0;
          if (d > far || (k && d < from * (1 - MELT))) continue;
          const go = (d - far * (1 - MELT)) / (far * MELT), come = k ? (d - from * (1 - MELT)) / (from * MELT) : 1, make = this.makes[k]!, q = n[k]!;
          if (q >= make.fade.count) continue;
          for (let e = 0; e < 16; e++) make.mesh.instanceMatrix.array[q * 16 + e] = b.m[i * 16 + e]!;
          make.fade.array[q] = come < 1 ? -Math.max(0.001, come) : go > 0 ? go : 0;
          n[k] = q + 1;
        }
      }
    }
    this.makes.forEach((m, k) => {
      m.mesh.count = n[k]!;
      m.mesh.visible = n[k]! > 0;
      m.mesh.instanceMatrix.clearUpdateRanges(); m.mesh.instanceMatrix.addUpdateRange(0, n[k]! * 16); m.mesh.instanceMatrix.needsUpdate = true;
      m.fade.clearUpdateRanges(); m.fade.addUpdateRange(0, n[k]!); m.fade.needsUpdate = true;
    });
  }
  update(eye: THREE.Vector3) {
    this.near = Math.hypot(eye.x - FIELD.x, eye.z - FIELD.z) < FIELD.rx + REACH[3]!;
    if (this.near && !this.beds) this.sow();
    this.group.visible = this.near;
  }
}

import * as THREE from 'three';
import { DARK_U, darkSkyGL } from '../../render/darkSky';
import { withStandIns } from '../../render/standIns';
import { G, Q } from '../../core/settings';
import { darkHeightAt as heightAt } from './landform';
import { AURELLE_BOX, dryBed, inAurelle } from './landform/aurelleLand';
import { waterSurfaceAt } from '../waterLevel';
import { landscapeWaterAt } from '../landscape/layout';
import { macroElevAt, SEA_LEVEL, WORLD_H, WORLD_W, WORLD_X0, WORLD_Z0 } from '../worldMap';

// The waters of the Dark: the same pools, becks and sea as the living world's,
// gone black and all but still. A real reflection of the land and the trees
// lies on the water nearest you; farther out it holds the sky alone, and the
// sun lays its long burning path across it.

const TILE = 48, CELL = 3, N = TILE / CELL;
const REACH = 420;
/** Water farther than this carries only the sky. */
const MIRROR_REACH = 150;

const VERT = /* glsl */ `
attribute float aDepth;
varying vec3 vW; varying float vDepth; varying vec4 vMir;
uniform mat4 mirrorVP;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vDepth=aDepth; vMir=mirrorVP*w; gl_Position=projectionMatrix*viewMatrix*w; }`;
const FRAG = /* glsl */ `
varying vec3 vW; varying float vDepth; varying vec4 vMir;
uniform sampler2D mirror; uniform float mirrorOn, mirrorLevel;
${darkSkyGL}
// Slow wrinkles: long swells, and finer ones in cat's-paws where air moves.
vec2 wr(vec2 p,float t){
  vec2 e=vec2(.09,0.), s=vec2(0.);
  float paw=smoothstep(.42,.72,skN(p*.045+t*.03));
  for(int i=0;i<3;i++){
    float k=i==0?.33:i==1?1.25:4.1, a=i==0?.030:i==1?.0125:.0062*paw;
    vec2 q=mat2(.8,.6,-.6,.8)*p*k*vec2(1.,1.35)+vec2(t*(.11+.13*float(i)),-t*.09)+float(i)*17.;
    float h=skN(q); s+=vec2(skN(q+e.xy)-h,skN(q+e.yx)-h)/e.x*a*k;
    p=p.yx;
  }
  return s;
}
void main(){
  vec3 toEye=cameraPosition-vW; float dist=length(toEye); vec3 V=toEye/dist;
  float calm=1./(1.+dist*.012);
  vec2 s=wr(vW.xz,dkTime)*mix(1.,.55,1.-calm);
  vec3 N=normalize(vec3(-s.x,1.,-s.y));
  vec3 R=reflect(-V,N); R.y=abs(R.y)+.002;
  vec3 sky=min(darkSkyColour(normalize(R),3),vec3(2.4));
  // The sun's path: long, broken into rungs by the wrinkles, wherever the sun itself is in the open.
  vec3 G1=normalize(vec3(R.x,R.y*mix(.55,.8,calm),R.z));
  float g=max(0.,dot(G1,normalize(dkSun*vec3(1.,.72,1.))));
  vec3 sunC=mix(vec3(1.,.42,.25),vec3(1.,.105,.018),dkNight);
  vec3 path=sunC*(pow(g,260.)*1.5+pow(g,36.)*mix(.10,.20,dkNight));
  vec3 col=sky+path;
  if(mirrorOn>.001){
    vec2 uv=vMir.xy/vMir.w*.5+.5; uv+=vec2(s.x*.55,s.y*.95)*(.35+.65*calm)/(1.+dist*.01);
    vec3 m=texture2D(mirror,clamp(uv,.002,.998)).rgb;
    float k=mirrorOn*(1.-smoothstep(${(MIRROR_REACH * 0.7).toFixed(1)},${MIRROR_REACH.toFixed(1)},dist))*(1.-smoothstep(1.2,3.5,abs(vW.y-mirrorLevel)))*smoothstep(0.,.04,min(min(uv.x,1.-uv.x),uv.y+.04));
    float lum=dot(m,vec3(.33));
    col=mix(col,m+path*smoothstep(.02,.30,lum),k); // (the sun's path shows only where its light gets through the trees)
  }
  float F=.035+.965*pow(1.-max(0.,dot(N,V)),4.2);
  vec3 body=mix(vec3(.012,.0085,.0095),vec3(.0035,.0022,.0028),dkNight)*(1.+2.*smoothstep(.8,.0,vDepth));
  col=body+col*mix(F,1.,.16);
  float edge=smoothstep(.0,.22,vDepth);
  gl_FragColor=vec4(col,mix(.55,1.,edge)*smoothstep(-.03,.05,vDepth));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const VP = new THREE.Matrix4(), PROJ = new THREE.Frustum();

export class DarkWater {
  readonly group = new THREE.Group();
  readonly ready = Promise.resolve();
  private tiles = new Map<string, THREE.Mesh | null>();
  private mat: THREE.ShaderMaterial;
  private uniforms = {
    ...DARK_U,
    mirror: { value: null as THREE.Texture | null }, mirrorVP: { value: new THREE.Matrix4() }, mirrorOn: { value: 0 }, mirrorLevel: { value: 0 },
  };
  private target?: THREE.WebGLRenderTarget;
  private cam = new THREE.PerspectiveCamera();
  private frame = 0;
  /** things too small or too many to be worth reflecting */
  unreflected: () => THREE.Object3D[] = () => [];

  constructor() {
    this.group.name = 'dark-water';
    this.mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: true });
    this.group.add(this.sea());
  }
  /** One coarse sheet for all the sea, only where the map says sea: the shore cuts it. */
  private sea() {
    const step = 64, nx = Math.ceil(WORLD_W / step) + 1, nz = Math.ceil(WORLD_H / step) + 1, far = 26 * step;
    // (Aurelle's coast is another coast here, and has a finer sheet: `coast`)
    const cut = this.cut, inCut = (i: number, j: number) => WORLD_X0 + i * step >= cut.x0 && WORLD_X0 + (i + 1) * step <= cut.x1 && WORLD_Z0 + j * step >= cut.z0 && WORLD_Z0 + (j + 1) * step <= cut.z1;
    const wet = (i: number, j: number) => macroElevAt(WORLD_X0 + i * step, WORLD_Z0 + j * step) < SEA_LEVEL + 1.4;
    const pos: number[] = [], depth: number[] = [], idx: number[] = [], id = new Map<number, number>();
    const at = (i: number, j: number) => {
      const k = j * 4096 + i;
      let v = id.get(k);
      if (v === undefined) {
        id.set(k, (v = pos.length / 3));
        pos.push(WORLD_X0 + i * step, SEA_LEVEL, WORLD_Z0 + j * step);
        depth.push(4);
      }
      return v;
    };
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++)
        if (!inCut(i, j) && (wet(i, j) || wet(i + 1, j) || wet(i, j + 1) || wet(i + 1, j + 1))) idx.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
    // Out past the edge of the map it goes on to the horizon.
    const x0 = WORLD_X0, z0 = WORLD_Z0, x1 = x0 + nx * step, z1 = z0 + nz * step;
    const quad = (a: number, b: number, c: number, d: number) => {
      const v = pos.length / 3;
      for (const [x, z] of [[a, b], [a, d], [c, b], [c, d]] as const) (pos.push(x, SEA_LEVEL, z), depth.push(4));
      idx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
    };
    quad(x0 - far, z0 - far, x1 + far, z0);
    quad(x0 - far, z1, x1 + far, z1 + far);
    quad(x0 - far, z0, x0, z1);
    quad(x1, z0, x1 + far, z1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, this.mat);
    m.frustumCulled = false;
    m.renderOrder = 2;
    return m;
  }
  /** The squares of the great sheet that Aurelle's new coast lies in. */
  private readonly cut = (() => {
    const b = AURELLE_BOX, g = (v: number, o: number, up: boolean) => o + (up ? Math.ceil((v - o) / 64) : Math.floor((v - o) / 64)) * 64;
    return { x0: g(b.x0, WORLD_X0, false), x1: g(b.x1, WORLD_X0, true), z0: g(b.z0, WORLD_Z0, false), z1: g(b.z1, WORLD_Z0, true) };
  })();
  private coast: THREE.Mesh | null = null;
  private coastJob: Generator<undefined, void> | null = null;
  /** The sea off that coast: 8 m squares, with the true depth under them, and none behind the sea wall. */
  private *layCoast(): Generator<undefined, void> {
    const { x0, x1, z0, z1 } = this.cut, step = 8, nx = (x1 - x0) / step + 1, nz = (z1 - z0) / step + 1, pos: number[] = [], depth: number[] = [], idx: number[] = [], id = new Int32Array(nx * nz).fill(-1), d = new Float32Array(nx * nz), wet = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const x = x0 + i * step, z = z0 + j * step, k = j * nx + i, l = waterSurfaceAt(x, z);
        d[k] = SEA_LEVEL - heightAt(x, z);
        wet[k] = l === SEA_LEVEL ? 1 : 0;
        // (carried in under the bank, but never through the wall)
        if (!wet[k] && dryBed(x, z)) wet[k] = 2;
      }
      yield;
    }
    const at = (k: number) => {
      if (id[k]! < 0) (id[k] = pos.length / 3), pos.push(x0 + (k % nx) * step, SEA_LEVEL, z0 + Math.floor(k / nx) * step), depth.push(d[k]!);
      return id[k]!;
    };
    for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) {
      const k = j * nx + i, q = [k, k + nx, k + 1, k + nx + 1];
      if (!q.some((v) => wet[v] === 1) || q.some((v) => wet[v] === 2)) continue;
      idx.push(at(q[0]!), at(q[1]!), at(q[2]!), at(q[2]!), at(q[1]!), at(q[3]!));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
    g.setIndex(idx);
    this.coast = new THREE.Mesh(g, this.mat);
    this.coast.renderOrder = 2;
    this.coast.name = 'aurelle-sea';
    this.group.add(this.coast);
  }
  private nearCoast(eye: THREE.Vector3, ms: number) {
    if (this.coast || Math.hypot(eye.x - (this.cut.x0 + this.cut.x1) / 2, eye.z - (this.cut.z0 + this.cut.z1) / 2) > 1900) return;
    const t = performance.now(), job = (this.coastJob ??= this.layCoast());
    while (!job.next().done && performance.now() - t < ms);
  }
  /** Inland water in one square of the land (null: none). */
  private build(ti: number, tj: number) {
    const level = new Float32Array((N + 1) * (N + 1)).fill(NaN), bed = new Float32Array(level.length), x0 = ti * TILE, z0 = tj * TILE;
    let any = false;
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const x = x0 + i * CELL, z = z0 + j * CELL, k = j * (N + 1) + i, l = waterSurfaceAt(x, z);
        if (l !== null && l !== SEA_LEVEL) {
          level[k] = l;
          any = true;
        }
      }
    if (!any) return null;
    // Carry the surface a cell under the bank, so the bank itself draws the shore.
    const wide = level.slice(), pos: number[] = [], depth: number[] = [], idx: number[] = [], id = new Int32Array(level.length).fill(-1);
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        const k = j * (N + 1) + i, x = x0 + i * CELL, z = z0 + j * CELL;
        bed[k] = heightAt(x, z);
        if (!Number.isNaN(level[k]!)) continue;
        let sum = 0, n = 0;
        for (let b = -1; b <= 1; b++)
          for (let a = -1; a <= 1; a++) {
            const u = i + a, v = j + b, l = u < 0 || v < 0 || u > N || v > N ? NaN : level[v * (N + 1) + u]!;
            if (!Number.isNaN(l)) (sum += l), n++;
          }
        if (n) wide[k] = sum / n;
        else {
          const w = landscapeWaterAt(x, z);
          if (w) wide[k] = w.level;
        }
      }
    const at = (k: number) => {
      if (id[k]! < 0) {
        id[k] = pos.length / 3;
        pos.push(x0 + (k % (N + 1)) * CELL, wide[k]!, z0 + Math.floor(k / (N + 1)) * CELL);
        depth.push(wide[k]! - bed[k]!);
      }
      return id[k]!;
    };
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const a = j * (N + 1) + i, q = [a, a + N + 1, a + 1, a + N + 2];
        if (q.some((k) => Number.isNaN(wide[k]!)) || q.every((k) => Number.isNaN(level[k]!))) continue;
        idx.push(at(q[0]!), at(q[1]!), at(q[2]!), at(q[2]!), at(q[1]!), at(q[3]!));
      }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
    g.setIndex(idx);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    const m = new THREE.Mesh(g, this.mat);
    m.renderOrder = 2;
    // (a lake and a stream above it can share a square: most of what's here is what mirrors)
    const wet = level.filter((l) => !Number.isNaN(l)).sort();
    m.userData.level = wet[wet.length >> 1];
    return m;
  }
  private stream(eye: THREE.Vector3, budget: number) {
    const ci = Math.floor(eye.x / TILE), cj = Math.floor(eye.z / TILE), R = Math.ceil(REACH / TILE), t0 = performance.now();
    for (let ring = 0; ring <= R; ring++)
      for (let j = -ring; j <= ring; j++)
        for (let i = -ring; i <= ring; i += Math.abs(j) === ring ? 1 : Math.max(1, ring * 2)) {
          const key = `${ci + i},${cj + j}`;
          if (this.tiles.has(key)) continue;
          const m = this.build(ci + i, cj + j);
          this.tiles.set(key, m);
          if (m) this.group.add(m);
          if (performance.now() - t0 > budget) return false;
        }
    if (this.tiles.size > (2 * R + 1) ** 2 * 2)
      for (const [key, m] of this.tiles) {
        const [a, b] = key.split(',').map(Number) as [number, number];
        if (Math.max(Math.abs(a - ci), Math.abs(b - cj)) <= R + 1) continue;
        if (m) (m.removeFromParent(), m.geometry.dispose());
        this.tiles.delete(key);
      }
    return true;
  }
  /** The same ahead of time, a little at once. */
  async prepare(at: THREE.Vector3) {
    const p = at.clone();
    for (let i = 0; i < 400 && !this.stream(p, 4); i++) await new Promise((ok) => setTimeout(ok, 8));
  }
  /** Build everything near a point now (arriving). */
  warm(at: THREE.Vector3) {
    this.stream(at, 250);
    this.nearCoast(at, 1e9);
  }
  update(_dt: number, eye: THREE.Vector3) {
    this.stream(eye, 1.5);
    this.nearCoast(eye, 2);
  }
  /** The level of the water worth reflecting from here: what lies nearest the eye's own line of sight. */
  private pick(camera: THREE.PerspectiveCamera): number | null {
    VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    PROJ.setFromProjectionMatrix(VP);
    let best = Infinity, level: number | null = null;
    for (const m of this.tiles.values()) {
      const s = m?.geometry.boundingSphere;
      if (!s || !PROJ.intersectsSphere(s)) continue;
      const b = m!.geometry.boundingBox!, d = b.distanceToPoint(camera.position);
      if (d < best && d < MIRROR_REACH && camera.position.y > b.min.y) (best = d), (level = m!.userData.level);
    }
    if (level === null && camera.position.y < 40 && (inAurelle(camera.position.x, camera.position.z) || macroElevAt(camera.position.x, camera.position.z) < 8) && camera.position.y > SEA_LEVEL) {
      const e = camera.position, f = camera.getWorldDirection(new THREE.Vector3());
      for (const d of [12, 40, 90]) { const x = e.x + f.x * d, z = e.z + f.z * d; if (inAurelle(x, z) ? waterSurfaceAt(x, z) === SEA_LEVEL : macroElevAt(x, z) < SEA_LEVEL + 0.4) return SEA_LEVEL; }
    }
    return level;
  }
  /** Draw the reflection (called before the frame itself is). */
  reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const u = this.uniforms;
    const level = G.reflections && this.group.visible ? this.pick(camera) : null;
    if (level === null) {
      u.mirrorOn.value = Math.max(0, u.mirrorOn.value - 0.08);
      return;
    }
    if (Math.abs(level - u.mirrorLevel.value) > 0.6) u.mirrorOn.value = 0;
    u.mirrorOn.value = this.frame ? Math.min(1, u.mirrorOn.value + 0.08) : 1;
    if (this.frame++ % 2 && Q.view <= 1.2 && u.mirror.value) return;
    const w = Q.view > 1.2 ? 960 : 640, h = Math.round(w / camera.aspect);
    this.target ??= new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    this.target.setSize(w, h);
    const m = this.cam, eye = camera.position;
    m.position.set(eye.x, 2 * level - eye.y, eye.z);
    const dir = camera.getWorldDirection(new THREE.Vector3());
    dir.y *= -1;
    m.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    m.up.y *= -1;
    m.lookAt(dir.add(m.position));
    m.updateMatrixWorld();
    m.projectionMatrix.copy(camera.projectionMatrix);
    // The near plane is laid on the water, so nothing under it gets in.
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -level + 0.04).applyMatrix4(m.matrixWorldInverse);
    const p = new THREE.Vector4(...plane.normal.toArray(), plane.constant);
    const denom = p.dot(new THREE.Vector4(Math.sign(p.x), Math.sign(p.y), 1, 1).applyMatrix4(camera.projectionMatrixInverse));
    if (denom <= 0.001) return;
    p.multiplyScalar(2 / denom);
    const e = m.projectionMatrix.elements;
    e[2] = p.x;
    e[6] = p.y;
    e[10] = p.z + 1;
    e[14] = p.w;
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    u.mirrorVP.value.multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse);
    u.mirrorLevel.value = level;
    const previous = renderer.getRenderTarget(), tone = renderer.toneMapping, auto = renderer.shadowMap.autoUpdate;
    const hidden = this.unreflected().filter((o) => o.visible);
    this.group.visible = false;
    for (const o of hidden) o.visible = false;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.autoUpdate = false;
    try {
      renderer.setRenderTarget(this.target);
      renderer.clear();
      withStandIns(() => renderer.render(scene, m));
      u.mirror.value = this.target.texture;
    } finally {
      renderer.setRenderTarget(previous);
      renderer.toneMapping = tone;
      renderer.shadowMap.autoUpdate = auto;
      this.group.visible = true;
      for (const o of hidden) o.visible = true;
    }
  }
  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    this.mat.dispose();
    this.target?.dispose();
  }
}

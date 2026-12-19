import { plantMotion } from './breeze';
import { limewash } from './limewash';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mulberry32 } from '../../core/math';
import { Plot } from './walk';
export const V = T.Vector3,
  pi = Math.PI;
export const oak = 0xbe8454,
  dark = 0x704127,
  honey = 0xe5b473,
  gold = 0xf5b849,
  iron = 0x47403b;
type Paint = number | string;
const scans: Record<string, string> = {
  paint: 'weathered_peeling_timber',
  wood: 'timber',
  floor: 'wood_planks_grey',
  wall: 'white_plaster_rough_01',
  gable: 'white_plaster_rough_01',
  herbalist: 'white_plaster_rough_01',
  road: 'cobblestone_floor_08',
  stone: 'castle_brick_07',
  granite: 'rock_face_03',
  grass: 'aerial_grass_rock',
  slate: 'roof_slates_02',
  thatch: 'thatch_roof_angled',
};
export class Library {
  wind = new T.Vector2();
  plantDepth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide });
  constructor() {
    plantMotion(this.plantDepth, this.wind);
  }
  materials = new Map<string, T.MeshStandardMaterial>();
  geo = new Map<string, T.BufferGeometry>();
  loader = new T.TextureLoader();
  get(key: string) {
    const old = this.materials.get(key);
    if (old) return old;
    const m = new T.MeshStandardMaterial({ roughness: 0.83 });
    if (scans[key] || key === 'tile' || key === 'bark') {
      const scan = scans[key];
      const tex = (suffix: string) => {
        const t = this.loader.load(
          key === 'wood'
            ? '/assets/textures/scan/timber_' +
                (suffix === 'diff' ? 'albedo' : suffix === 'nor_gl' ? 'normal' : 'arm') +
                '.webp'
            : scan
              ? '/assets/textures/' + scan + '_' + suffix + '_1k.jpg'
              : '/assets/elder-glen/' + key + (suffix === 'diff' ? '' : 'n') + '.webp',
        );
        t.wrapS = t.wrapT = T.RepeatWrapping;
        t.anisotropy = 8;
        return t;
      };
      m.map = tex('diff');
      m.map.colorSpace = T.SRGBColorSpace;
      m.normalMap = tex('nor_gl');
      m.normalScale.setScalar(0.75);
      if (scan) m.roughnessMap = tex('arm');
      if (key === 'wood') {
        m.color.setRGB(1.68, 1.56, 1.34);
        m.normalScale.setScalar(1.16);
      }
      // Per-instance, metre-scaled UVs keep timber grain aligned along beams.
      m.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
 #ifdef USE_INSTANCING
 vec3 span=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 vec3 axis=abs(normal);
 vec2 size=axis.y>.65?span.xz:axis.x>.65?span.zy:span.xy;
 vec2 coord=uv;
 ${
   key === 'wood' || key === 'paint'
     ? `float faceId=floor(uv.x*.5)-1.;
 if(faceId>=0.) {
   size=faceId<2.?span.zy:faceId<4.?span.xz:span.xy;
   coord.x-=(faceId+1.)*2.;
 }`
     : ''
 }
 vec2 grain=coord*size;
 ${key === 'wood' || key === 'paint' ? 'if(size.x>size.y) grain=vec2(-grain.y,grain.x);' : ''}
 vec2 uvLocal=grain/${key === 'road' ? '2.9' : key === 'grass' ? '5.0' : key === 'wood' || key === 'paint' ? '1.19' : '2.6'}+instanceMatrix[3].xz*.39+instanceMatrix[3].y*vec2(.41,.72);
 vMapUv=uvLocal;
 vNormalMapUv=uvLocal;
 #ifdef USE_ROUGHNESSMAP
 vRoughnessMapUv=uvLocal;
 #endif
 #endif`,
        );
      };
      if (key === 'wall' || key === 'gable' || key === 'herbalist') limewash(m, key);
      m.customProgramCacheKey = () => key;
    }
    if (key === 'metal') {
      m.metalness = 0.72;
      m.roughness = 0.37;
    }
    if (key === 'glass') {
      m.transparent = true;
      m.opacity = 0.19;
      m.roughness = 0.08;
      m.metalness = 0.35;
      m.depthWrite = false;
    }
    if (key === 'lit') {
      m.emissive.setHex(0xff8822);
      m.emissiveIntensity = 1.65;
    }
    this.materials.set(key, m);
    return m;
  }
  shape(name: string) {
    let g = this.geo.get(name);
    if (g) return g;
    if (name === 'round') g = new RoundedBoxGeometry(1, 1, 1, 1, 0.055);
    else if (name === 'gable') {
      const profile = new T.Shape();
      profile.moveTo(-0.5, 0);
      profile.lineTo(0.5, 0);
      profile.lineTo(0, 1);
      profile.closePath();
      g = new T.ExtrudeGeometry(profile, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
    } else if (name === 'ball') g = new T.SphereGeometry(0.5, 12, 9);
    else if (name === 'rod') g = new T.CylinderGeometry(0.5, 0.5, 1, 16);
    else if (name === 'ring') g = new T.TorusGeometry(0.47, 0.032, 7, 32);
    else if (name === 'pot')
      g = new T.LatheGeometry(
        [
          [0, 0],
          [0.29, 0],
          [0.32, 0.04],
          [0.46, 0.28],
          [0.49, 0.53],
          [0.44, 0.72],
          [0.25, 0.85],
          [0.25, 0.93],
          [0.29, 0.97],
          [0.28, 1],
          [0.21, 1],
          [0.2, 0.84],
        ].map(([x, y]) => new T.Vector2(x, y - 0.5)),
        18,
      );
    else g = new T.BoxGeometry();
    this.geo.set(name, g);
    return g;
  }
}
export class Kit {
  rng = mulberry32(1665);
  batches = new Map<string, { matrices: T.Matrix4[]; colors: T.Color[] }>();
  constructor(
    public lib: Library,
    public plot: Plot,
    public root: T.Group = plot.root,
  ) {}
  put(
    shape: string,
    mat: string,
    col: Paint,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
    q?: T.Quaternion,
  ) {
    // Bake small bevels in metres before instancing. Quantise the aspect ratio
    // so long tie beams and narrow window rails can share a handful of profiles.
    if (
      shape === 'box' &&
      (mat === 'wood' || mat === 'paint') &&
      Math.min(w, h, d) >= 0.075 &&
      Math.max(w, h, d) > 0.42
    ) {
      const axis = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
      const ratio = Math.max(w, h, d) / Math.min(w, h, d);
      const extent = ratio > 18 ? 32 : ratio > 7 ? 12 : 4;
      shape = 'hewn' + axis + '-' + extent;
      if (!this.lib.geo.has(shape)) {
        const dims = [1, 1, 1];
        dims[axis] = extent;
        const g = new RoundedBoxGeometry(dims[0], dims[1], dims[2], 1, 0.044);
        // Keep face projection stable across the narrow bevel.
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) {
          const face = Math.floor((i * 6) / uv.count);
          uv.setXY(i, uv.getX(i) + (face + 1) * 2, uv.getY(i));
        }
        this.lib.geo.set(shape, g.scale(1 / dims[0], 1 / dims[1], 1 / dims[2]));
      }
    }
    const key = shape + ' ' + mat;
    let b = this.batches.get(key);
    if (!b) {
      b = { matrices: [], colors: [] };
      this.batches.set(key, b);
    }
    b.matrices.push(
      new T.Matrix4().compose(
        new V(x, y, z),
        q ?? new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')),
        new V(w, h, d),
      ),
    );
    b.colors.push(new T.Color(col).multiplyScalar(mat === 'wall' ? 1 : 0.86 + 0.24 * this.rng()));
  }
  box(
    mat: string,
    c: Paint,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    this.put('box', mat, c, x, y, z, w, h, d, rx, ry, rz);
  }
  beam(a: T.Vector3, b: T.Vector3, r: number, c = oak, mat = 'wood', shape = 'box') {
    const v = b.clone().sub(a),
      m = a.clone().lerp(b, 0.5),
      len = v.length();
    this.put(
      shape,
      mat,
      c,
      m.x,
      m.y,
      m.z,
      r,
      len,
      r,
      0,
      0,
      0,
      new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), v.normalize()),
    );
  }
  wheel(x: number, y: number, z: number, size: number) {
    this.put('ring', 'metal', gold, x, y, z, size, size, size);
    for (let i = 0; i < 4; i++)
      this.box('metal', gold, x, y, z, 0.048 * size, size * 0.93, 0.05 * size, 0, 0, (i * pi) / 4);
    this.put('ball', 'metal', gold, x, y, z, 0.24 * size, 0.24 * size, 0.12 * size);
  }
  flush() {
    for (const [key, b] of this.batches) {
      const [shape, mat] = key.split(' ');
      const mesh = new T.InstancedMesh(this.lib.shape(shape), this.lib.get(mat), b.matrices.length);
      b.matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, b.colors[i]);
      });
      if (['leaf', 'bloom', 'sprig'].includes(mat)) mesh.customDepthMaterial = this.lib.plantDepth;
      mesh.receiveShadow = true;
      mesh.castShadow = mat !== 'glass' && mat !== 'lit';
      this.root.add(mesh);
    }
    this.batches.clear();
  }
}

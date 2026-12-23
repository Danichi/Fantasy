import { inCountry } from './glen/country';
import { landscapeWeight } from './landscape/layout';
import { waterSurfaceAt } from './waterLevel';
import { landscapeWaterAt, landscapeTrailDistance } from './landscape/layout';
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { compressedGltf } from '../core/gltf';
import { heightAt, hasTile, riverX, roadDist, TOWN_R, WORLD_SIZE, CRYPT, TILE, LOCAL_R0 } from './terrainHeight';
import { cityGround } from './port/limits';
import { reliefAt, regionAt, RELIEF, SEA_LEVEL, sandWeight } from './worldMap';
import { sunspirePad } from './desert/desertLayout';
import { fbm, mulberry32, smoothstep } from '../core/math';
import { physics } from '../physics/physics';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WIND } from './grass';

// Trees and understory for the whole world (docs/ART-DIRECTION.md §5).
//
// Each 256 m tile gets a deterministic scatter (seeded by its tile index)
// driven by the map's relief: dense forests, groves on the plains, pines on
// mountain flanks, marsh thickets. Elder Glen keeps its authored groves.
//   near  (< NEAR_R)   the real Quaternius models, instanced per prototype
//   far   (tile ring)  camera-facing impostors baked at startup from those
//                      same models, one static InstancedMesh per tile
//   trees near the player get cylinder colliders
// Beyond the streamed tiles, forests read through the terrain's forest-floor
// colour on the far mesh.

type Kind = 'tree' | 'pine' | 'fern' | 'flower' | 'mushroom' | 'bush' | 'rock';

interface AssetSpec {
  file: string;
  kind: Kind;
  targetHeight: number;
}

interface PrototypeMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  local: THREE.Matrix4;
  castShadow: boolean;
  /** leaves, needles, fronds (they sway and take the canopy shading) */
  foliage?: boolean;
}

interface Prototype {
  spec: AssetSpec;
  meshes: PrototypeMesh[];
  height: number;
  /** impostor atlas cell, trees and pines only */
  atlas: number;
  /** trunk radius at scale 1 in model units (for colliders) */
  trunk: number;
  /** impostor quad height as a multiple of the tree's height */
  span: number;
  /** impostor quad width / height */
  aspect: number;
}

// ---- procedural bushes and rocks (plains, grove edges, rocky ground) ---------------
//
// The stylized pack has trees and small plants but nothing in between, so
// open country read as lawn with trees on it. Bushes are mounds of lumpy
// blobs, shaded dark at the roots to sunlit at the crown; rocks are low-poly
// boulders, flat-shaded, with moss on their upward faces. Both are height 1
// with the base at y = 0 (scaled by targetHeight like the imported models).

function lumpyBlob(r: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(r, 2); // (the leaf shader carries the fine detail)
  const p = g.attributes.position as THREE.BufferAttribute;
  const rnd = mulberry32(seed);
  const a = rnd() * 10, b = rnd() * 10;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // Broad lumps plus small leafy clumps on the surface.
    const leafy = Math.sin(x * 31 + a) * Math.sin(y * 29 + b) * Math.sin(z * 33 + a);
    const k = 1 + 0.16 * Math.sin(x * 7.1 + a) * Math.sin(z * 6.3 + b) + 0.08 * Math.sin(y * 11 + a + b) + 0.07 * leafy;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  return g;
}

function bushGeometry(seed: number, hue = 0) {
  const rnd = mulberry32(seed);
  const parts: THREE.BufferGeometry[] = [];
  const n = 5 + Math.floor(rnd() * 3);
  for (let k = 0; k < n; k++) {
    const r = 0.28 + rnd() * 0.18;
    const ang = rnd() * Math.PI * 2, rad = k === 0 ? 0 : 0.18 + rnd() * 0.28;
    const g = lumpyBlob(r, seed * 31 + k);
    g.scale(1, 0.85, 1);
    g.translate(Math.cos(ang) * rad, r * 0.8 + (k === 0 ? 0.22 : rnd() * 0.12), Math.sin(ang) * rad);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    parts.push(g.index ? g.toNonIndexed() : g);
  }
  // Welded so the blobs shade smoothly (soft leafy mounds, not facets).
  const geo = mergeVertices(mergeGeometries(parts, false)!, 1e-4);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.translate(0, -bb.min.y, 0);
  const h = bb.max.y - bb.min.y;
  geo.scale(1 / h, 1 / h, 1 / h);
  geo.computeVertexNormals();
  const p = geo.attributes.position as THREE.BufferAttribute;
  const n2 = geo.attributes.normal as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const dark = new THREE.Color(0x1f3a12), mid = new THREE.Color(0x3f6a1e), top = new THREE.Color(0x86a83a), c = new THREE.Color();
  // Kinds differ a little: some bushes run yellow-green, some deeper.
  for (const k of [dark, mid, top]) k.offsetHSL(hue, 0, hue * -0.6);
  for (let i = 0; i < p.count; i++) {
    // Height and how much the face looks at the sky, plus leafy speckle.
    const t = Math.min(1, p.getY(i) * 0.9 + Math.max(0, n2.getY(i)) * 0.35);
    // Dappled leaves: light and shadow clumps across the crown.
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const speckle = Math.sin(x * 41 + z * 37) * Math.sin(y * 45 - x * 13) * 0.5 + 0.5;
    c.copy(dark).lerp(mid, Math.min(1, t * 1.6)).lerp(top, Math.max(0, t - 0.55) * 1.6).multiplyScalar(0.78 + speckle * 0.36);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

export function rockGeometry(seed: number) {
  const rnd = mulberry32(seed);
  // A smooth, lumpy boulder (the wild look: clean forms, no hard facets): a
  // fine sphere pushed in and out by a few broad waves, squashed and set flat
  // on its base, with smooth normals.
  const g: THREE.BufferGeometry = mergeVertices(new THREE.IcosahedronGeometry(1, 3).deleteAttribute('normal').deleteAttribute('uv'), 1e-4);
  const p = g.attributes.position as THREE.BufferAttribute;
  const waves = Array.from({ length: 4 }, () => ({ d: new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize(), f: 1.4 + rnd() * 2.2, ph: rnd() * 6.28, a: 0.06 + rnd() * 0.08 }));
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i));
    let k = 1;
    for (const w of waves) k += Math.sin(v.dot(w.d) * w.f + w.ph) * w.a;
    // A broad flat face or two, as a weathered stone has.
    k = Math.min(k, 1.02 - Math.max(0, v.dot(waves[0].d) - 0.55) * 0.5);
    p.setXYZ(i, v.x * k * 1.25, Math.max(-0.3, v.y * k) * 0.72, v.z * k);
  }
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  g.translate(0, -bb.min.y, 0);
  const h = bb.max.y - bb.min.y;
  g.scale(1 / h, 1 / h, 1 / h);
  g.computeVertexNormals();
  const n = g.attributes.normal as THREE.BufferAttribute;
  const col = new Float32Array(n.count * 3);
  const stone = new THREE.Color(0x9a958a), shade = new THREE.Color(0x6a655d), moss = new THREE.Color(0x6a8a34), c = new THREE.Color();
  const mossPhase = rnd() * 6.28;
  for (let i = 0; i < n.count; i++) {
    // Stone, a little darker underneath, moss growing on what faces the sky.
    const ny = n.getY(i);
    c.copy(shade).lerp(stone, Math.min(1, ny * 0.5 + 0.65));
    const patch = 0.5 + 0.5 * Math.sin(p.getX(i) * 5.1 + p.getZ(i) * 4.3 + mossPhase);
    c.lerp(moss, THREE.MathUtils.smoothstep(ny, 0.55, 0.85) * (0.45 + 0.4 * patch));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Procedural prototypes: [spec, geometry, material, castShadow]. */
function proceduralNature(): [AssetSpec, THREE.BufferGeometry, THREE.Material, boolean][] {
  const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  // Leaf clumps in the fragment shader: dappled light and shadow at a size no
  // vertex colour could carry, in the bush's own space so it never swims.
  leaf.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLeafP;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLeafP = position * 7.0;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLeafP;`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 q = vLeafP;
          float n = sin(q.x * 3.1 + sin(q.y * 2.7)) * sin(q.y * 3.3 + sin(q.z * 2.9)) * sin(q.z * 2.6 + sin(q.x * 3.7));
          float m = sin(q.x * 7.3 + q.z * 1.9) * sin(q.y * 6.1 - q.x * 2.3) * sin(q.z * 6.7 + q.y * 1.3);
          diffuseColor.rgb *= 0.74 + 0.34 * smoothstep(-0.35, 0.55, n) + 0.1 * m;
        }`,
      );
  };
  const stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  // Stone grain and lichen flecks in the fragment shader, in the rock's own space.
  stone.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRockP;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvRockP = position * 9.0;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRockP;`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 q = vRockP;
          float grain = sin(q.x * 2.3 + sin(q.y * 1.7)) * sin(q.y * 2.9 + sin(q.z * 2.1)) * sin(q.z * 2.5 + sin(q.x * 1.9));
          float fine = sin(q.x * 9.1 + q.z * 3.7) * sin(q.y * 8.3 - q.x * 2.9) * sin(q.z * 7.7 + q.y * 3.1);
          diffuseColor.rgb *= 0.86 + 0.16 * smoothstep(-0.6, 0.6, grain) + 0.07 * fine;
          float fleck = smoothstep(0.82, 0.95, fine * 0.5 + 0.5 + grain * 0.25);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.84, 0.7), fleck * 0.35);
        }`,
      );
  };
  return [
    [{ file: 'bush-a', kind: 'bush', targetHeight: 1.5 }, bushGeometry(11), leaf, true],
    [{ file: 'bush-b', kind: 'bush', targetHeight: 2.2 }, bushGeometry(23, -0.025), leaf, true],
    [{ file: 'rock-a', kind: 'rock', targetHeight: 1.3 }, rockGeometry(7), stone, true],
  ];
}

const ASSETS: AssetSpec[] = [
  { file: 'CommonTree_1.glb', kind: 'tree', targetHeight: 13 },
  { file: 'CommonTree_2.glb', kind: 'tree', targetHeight: 16 },
  { file: 'CommonTree_3.glb', kind: 'tree', targetHeight: 12 },
  { file: 'CommonTree_4.glb', kind: 'tree', targetHeight: 18 },
  { file: 'CommonTree_5.glb', kind: 'tree', targetHeight: 14 },
  { file: 'Pine_1.glb', kind: 'pine', targetHeight: 17 },
  { file: 'Pine_2.glb', kind: 'pine', targetHeight: 21 },
  { file: 'Pine_4.glb', kind: 'pine', targetHeight: 18 },
  { file: 'Pine_5.glb', kind: 'pine', targetHeight: 15 },
  { file: 'Fern_1.glb', kind: 'fern', targetHeight: 0.9 },
  { file: 'Flower_3_Group.glb', kind: 'flower', targetHeight: 0.8 },
  { file: 'Mushroom_Common.glb', kind: 'mushroom', targetHeight: 0.55 },
];

const NEAR_R = 65; // full meshes inside this radius (impostors beyond)
const FADE = 14; // impostor/mesh cross-fade band (m)
const UNDER_R = 55; // understory radius
const COLLIDE_R = 34; // tree colliders around the player
const RING = 4; // tiles kept around the camera tile (matches the terrain)
const NEAR_CAP = 900; // per-prototype capacity for near meshes
const CW = 256, CH = 384; // impostor atlas cell (px)

/** Per-tile scatter: 6 floats per instance [x, y, z, rot, scale, proto]. */
interface VegTile {
  i: number;
  j: number;
  trees: Float32Array;
  under: Float32Array;
  impostor: THREE.InstancedMesh | null;
}

/**
 * Living canopies: leaves sway in the shared wind, every tree takes its own
 * shade of green, the undersides of the crown fall into shadow, and leaves
 * glow where the sun shines through them toward the camera.
 */
export function leafShader(mat: THREE.Material, batched = false) {
  const m = mat as THREE.MeshStandardMaterial;
  m.customProgramCacheKey = () => 'nature-leaves-' + (batched ? 'batched' : 'instanced');
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = WIND.uTime;
    sh.uniforms.uWindDir = WIND.uWindDir;
    sh.uniforms.uWindStrength = WIND.uWindStrength;
    sh.uniforms.uLeafSun = WIND.uSunDir;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uWindStrength; uniform vec2 uWindDir;
        varying float vLeafVar; varying float vLeafUp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 leafBase = instanceMatrix[3].xyz;
        #else
          vec3 leafBase = vec3(0.0);
        #endif
        vLeafVar = fract(sin(dot(leafBase.xz, vec2(12.9898, 78.233))) * 43758.5453);
        vLeafUp = objectNormal.y;
        float leafSway = sin(uTime * 1.3 + leafBase.x * 0.21 + leafBase.z * 0.17 + position.y * 0.4) * 0.6
                       + sin(uTime * 3.1 + position.x * 1.7 + position.z * 1.3) * 0.25;
        transformed.xz += uWindDir * leafSway * uWindStrength * 0.02 * ${batched ? 'min(max(position.y, 0.0), 16.0)' : 'max(position.y, 0.0)'};`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uLeafSun;
        varying float vLeafVar; varying float vLeafUp;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= mix(vec3(0.9, 0.96, 0.8), vec3(1.08, 1.05, 0.9), vLeafVar);
        diffuseColor.rgb *= mix(0.7, 1.06, vLeafUp * 0.5 + 0.5);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 sunV = normalize((viewMatrix * vec4(uLeafSun, 0.0)).xyz);
          float through = pow(max(dot(-normalize(vViewPosition), sunV), 0.0), 4.0) * smoothstep(-0.05, 0.25, uLeafSun.y);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.95, 0.65) * through * 0.55;
        }`);
  };
}

function meshLocalMatrices(root: THREE.Object3D): PrototypeMesh[] {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const out: PrototypeMesh[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    // The pack names parts after the model; the materials say what they are.
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const name = (mesh.name + ' ' + mats.map((m) => m.name).join(' ')).toLowerCase();
    const foliage = /leaf|leaves|foliage|flower|grass|fern|needle|canopy/.test(name);
    out.push({ geometry: mesh.geometry, material: mesh.material, local: inv.clone().multiply(mesh.matrixWorld), castShadow: !foliage, foliage });
  });
  return out;
}

function modelBox(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(root);
}

/** Tile-seeded RNG (deterministic for a tile, stable across reloads). */
const tileRng = (i: number, j: number, salt: number) => mulberry32(((i * 73856093) ^ (j * 19349663) ^ (salt * 83492791)) >>> 0);
const vegKey = (i: number, j: number) => (i + 2048) * 4096 + (j + 2048);

export class StylizedNature {
  private readonly loader = compressedGltf;
  private prototypes: Prototype[] = [];
  private tiles = new Map<number, VegTile>();
  private near: { mesh: THREE.InstancedMesh; proto: number; local: THREE.Matrix4 }[] = [];
  private atlas: THREE.WebGLRenderTarget | null = null;
  private readonly atlasCols = 4;
  private readonly atlasRows = 3;
  private impostorGeo: THREE.BufferGeometry | null = null;
  private impostorMat: THREE.ShaderMaterial | null = null;
  private impostorUniforms = {
    uCam: { value: new THREE.Vector3() },
    uNear: { value: NEAR_R },
    uFade: { value: FADE },
    tAtlas: { value: null as THREE.Texture | null },
    uGrid: { value: new THREE.Vector2(4, 3) },
  };
  private colliders = new Map<string, RAPIER.Collider>();
  private townTrees = new Float32Array(0);
  private townUnder = new Float32Array(0);
  private loadedAny = false;
  private visible = true;
  private refreshT = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private p = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  private trees: number[] = [];
  private pines: number[] = [];
  private smalls: Record<'fern' | 'flower' | 'mushroom', number[]> = { fern: [], flower: [], mushroom: [] };
  private bushes: number[] = [];
  private rocks: number[] = [];

  readonly ready: Promise<void>;
  /** extra (x, z, radius) spots kept free of trees: pastures, mills, barns */
  clearings: [number, number, number][] = [];
  /** the clearings bucketed by 64 m cell, rebuilt when the list changes (hundreds of them: the sites) */
  private clearGrid = new Map<number, [number, number, number][]>();
  private clearGridOf: unknown = null;
  private clearGridLen = -1;

  /** `town`: extra tree and flower spots chosen by the village layout. */
  constructor(
    private readonly scene: THREE.Scene,
    private readonly renderer: THREE.WebGLRenderer,
    private readonly town?: { treeSpots: THREE.Vector3[]; flowerSpots: THREE.Vector3[] },
  ) {
    this.ready = this.load();
  }

  get loaded() {
    return this.loadedAny;
  }

  get tileCount() {
    return this.tiles.size;
  }

  private async load() {
    const loaded: { spec: AssetSpec; root: THREE.Object3D }[] = [];
    await Promise.all(
      ASSETS.map(async (spec) => {
        try {
          const gltf = await this.loader.loadAsync('/assets/vendor/stylized/' + spec.file);
          loaded.push({ spec, root: gltf.scene });
        } catch (error) {
          console.warn('[visual-assets] missing', spec.file, error);
        }
      }),
    );
    loaded.sort((a, b) => ASSETS.indexOf(a.spec) - ASSETS.indexOf(b.spec));
    if (!loaded.some(({ spec }) => spec.kind === 'tree')) {
      this.visible = false;
      return;
    }
    let cell = 0;
    for (const item of loaded) {
      const meshes = meshLocalMatrices(item.root);
      if (!meshes.length) continue;
      const size = modelBox(item.root).getSize(new THREE.Vector3());
      const isTree = item.spec.kind === 'tree' || item.spec.kind === 'pine';
      // Tree crowns cast their shade on the ground (small plants don't bother).
      if (isTree) for (const part of meshes) if (part.foliage) part.castShadow = true;
      const idx = this.prototypes.length;
      this.prototypes.push({
        spec: item.spec,
        meshes,
        height: Math.max(0.01, size.y),
        atlas: isTree ? cell++ : -1,
        trunk: Math.max(size.x, size.z) * 0.035,
        span: 1.04,
        aspect: CW / CH,
      });
      if (item.spec.kind === 'tree') this.trees.push(idx);
      else if (item.spec.kind === 'pine') this.pines.push(idx);
      else if (item.spec.kind === 'fern' || item.spec.kind === 'flower' || item.spec.kind === 'mushroom') this.smalls[item.spec.kind].push(idx);
    }
    // Bushes and rocks: full meshes near, baked impostors far, like the trees.
    for (const [spec, geometry, material, castShadow] of proceduralNature()) {
      if (cell >= this.atlasCols * this.atlasRows) break;
      const idx = this.prototypes.length;
      geometry.computeBoundingBox();
      const size = geometry.boundingBox!.getSize(new THREE.Vector3());
      this.prototypes.push({
        spec, meshes: [{ geometry, material, local: new THREE.Matrix4(), castShadow }],
        height: Math.max(0.01, size.y), atlas: cell++,
        trunk: spec.kind === 'rock' ? Math.max(size.x, size.z) * 0.42 : 0,
        span: 1.04, aspect: CW / CH,
      });
      (spec.kind === 'rock' ? this.rocks : this.bushes).push(idx);
    }
    this.bakeImpostors();
    this.buildNearMeshes();
    this.placeTown();
    this.loadedAny = true;
  }

  // ---- impostors ------------------------------------------------------------------

  /** Render each tree prototype once into an atlas cell (side view, lit like midday). */
  private bakeImpostors() {
    this.atlas = new THREE.WebGLRenderTarget(CW * this.atlasCols, CH * this.atlasRows, { samples: 4 });
    this.atlas.texture.colorSpace = THREE.SRGBColorSpace;
    this.atlas.texture.generateMipmaps = true;
    this.atlas.texture.minFilter = THREE.LinearMipmapLinearFilter;
    const bakeScene = new THREE.Scene();
    bakeScene.add(new THREE.HemisphereLight(0xb8d4ff, 0x5a6a3a, 1.5));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
    sun.position.set(-3, 5, 4);
    bakeScene.add(sun);
    const r = this.renderer;
    const prevTarget = r.getRenderTarget();
    const prevClear = r.getClearColor(new THREE.Color());
    const prevAlpha = r.getClearAlpha();
    const rt = this.atlas;
    r.setRenderTarget(rt);
    r.setClearColor(0x000000, 0);
    r.clear();
    for (const proto of this.prototypes) {
      if (proto.atlas < 0) continue;
      const group = new THREE.Group();
      for (const part of proto.meshes) {
        const mesh = new THREE.Mesh(part.geometry, part.material);
        mesh.applyMatrix4(part.local);
        group.add(mesh);
      }
      const box = modelBox(group);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const aspect = CW / CH;
      // Frame the tree: base on the cell's bottom edge, a little headroom.
      const halfH = Math.max(size.y * 0.52, (Math.max(size.x, size.z) * 0.55) / aspect);
      const cam = new THREE.OrthographicCamera(-halfH * aspect, halfH * aspect, halfH, -halfH, 0.1, 400);
      cam.position.set(center.x, box.min.y + halfH, center.z + 150);
      cam.lookAt(center.x, box.min.y + halfH, center.z);
      bakeScene.add(group);
      const col = proto.atlas % this.atlasCols, row = Math.floor(proto.atlas / this.atlasCols);
      const vx = col * CW, vy = (this.atlasRows - 1 - row) * CH;
      // The target's own viewport and scissor, in its pixels. (The renderer's
      // setViewport is scaled by the screen's pixel ratio: on a high-DPI screen
      // every cell was drawn twice the size and in the wrong place, so far trees
      // showed a blown-up piece of another tree, a trunk floating over the canopy.)
      rt.viewport.set(vx, vy, CW, CH);
      rt.scissor.set(vx, vy, CW, CH);
      rt.scissorTest = true;
      r.setRenderTarget(rt);
      r.render(bakeScene, cam);
      bakeScene.remove(group);
      proto.span = (2 * halfH) / size.y;
      proto.aspect = aspect;
    }
    rt.viewport.set(0, 0, rt.width, rt.height);
    rt.scissor.set(0, 0, rt.width, rt.height);
    rt.scissorTest = false;
    r.setRenderTarget(prevTarget);
    r.setClearColor(prevClear, prevAlpha);
    this.impostorUniforms.tAtlas.value = this.atlas.texture;
    this.impostorUniforms.uGrid.value.set(this.atlasCols, this.atlasRows);

    // Camera-facing (cylindrical) billboard, base at the instance origin.
    const g = new THREE.PlaneGeometry(1, 1);
    g.translate(0, 0.5, 0);
    this.impostorGeo = g;
    this.impostorMat = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...this.impostorUniforms },
      fog: true,
      alphaToCoverage: true,
      vertexShader: /* glsl */ `
        #include <fog_pars_vertex>
        attribute vec4 aImp; // width, height, atlas cell, brightness
        uniform vec3 uCam; uniform float uNear, uFade;
        varying vec2 vUv; varying float vCell; varying float vFade; varying float vBright;
        void main() {
          vec3 base = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vec3 toCam = uCam - base; toCam.y = 0.0;
          float d = length(toCam);
          vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x) + vec3(1e-5, 0.0, 0.0));
          vec3 wp = base + right * position.x * aImp.x + vec3(0.0, position.y * aImp.y, 0.0);
          vUv = uv; vCell = aImp.z; vBright = aImp.w;
          vFade = smoothstep(uNear - uFade, uNear, d);
          vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <fog_pars_fragment>
        uniform sampler2D tAtlas; uniform vec2 uGrid;
        varying vec2 vUv; varying float vCell; varying float vFade; varying float vBright;
        void main() {
          float col = mod(vCell, uGrid.x), row = floor(vCell / uGrid.x);
          vec2 uv = vec2((col + vUv.x) / uGrid.x, (uGrid.y - row - 1.0 + vUv.y) / uGrid.y);
          vec4 c = texture2D(tAtlas, uv);
          if (c.a < 0.5) discard;
          // Cross-fade with the real meshes near the camera through alpha to
          // coverage (smooth under MSAA, no stipple); without MSAA the
          // impostor simply stays solid in the band.
          gl_FragColor = vec4(c.rgb * vBright, vFade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
  }

  // ---- near meshes ---------------------------------------------------------------

  private buildNearMeshes() {
    for (const [pi, proto] of this.prototypes.entries()) {
      const isTree = proto.atlas >= 0;
      for (const part of proto.meshes) {
        const mat = Array.isArray(part.material) ? part.material.map((m) => m.clone()) : (part.material as THREE.Material).clone();
        if (part.foliage) for (const m of Array.isArray(mat) ? mat : [mat]) leafShader(m);
        const mesh = new THREE.InstancedMesh(part.geometry, mat, isTree ? NEAR_CAP : 700);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.castShadow = part.castShadow;
        mesh.receiveShadow = true;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.scene.add(mesh);
        this.near.push({ mesh, proto: pi, local: part.local });
      }
    }
  }

  // ---- placement -----------------------------------------------------------------

  private indexClearings() {
    this.clearGrid.clear();
    for (const c of this.clearings) {
      const [cx, cz, cr] = c;
      for (let i = Math.floor((cx - cr) / 64); i <= Math.floor((cx + cr) / 64); i++) {
        for (let j = Math.floor((cz - cr) / 64); j <= Math.floor((cz + cr) / 64); j++) {
          const k = i * 100003 + j;
          let list = this.clearGrid.get(k);
          if (!list) this.clearGrid.set(k, (list = []));
          list.push(c);
        }
      }
    }
    this.clearGridOf = this.clearings;
    this.clearGridLen = this.clearings.length;
  }

  /** Keep clear of towns, roads, the river and the crypt apron. */
  private clearSpot(x: number, z: number) {
    if (this.clearGridOf !== this.clearings || this.clearGridLen !== this.clearings.length) this.indexClearings();
    const near = this.clearGrid.get(Math.floor(x / 64) * 100003 + Math.floor(z / 64));
    if (near) for (const [cx, cz, cr] of near) if ((x - cx) ** 2 + (z - cz) ** 2 < cr * cr) return false;
    if(inCountry(x,z)||waterSurfaceAt(x,z)!==null)return false;
    const water = landscapeWaterAt(x, z);
    if (water && heightAt(x, z) < water.level + .4) return false;
    if (landscapeTrailDistance(x, z) < 4) return false;
    const r = Math.hypot(x, z);
    if (r < TOWN_R + 8) return false;
    if (roadDist(x, z) < 6.5) return false;
    if (r < LOCAL_R0 + 200 && Math.abs(x - riverX(z)) < 11 && Math.abs(z) < 440) return false;
    if (Math.hypot(x - CRYPT.x, z - CRYPT.y - 12) < 28) return false;
    if (cityGround(x, z, 4)) return false; // Port Aurelle plants its own; the hills beyond it are open country
    if (x < -4800 && sunspirePad(x, z) > 0) return false; // inside Ghagrabba's walls
    return true;
  }

  /** Reserve a complete formation footprint, including foundations, routes and water. */
  canPlace(x: number, z: number, radius = 0) {
    if (this.clearGridOf !== this.clearings || this.clearGridLen !== this.clearings.length) this.indexClearings();
    for (let i = Math.floor((x - radius) / 64); i <= Math.floor((x + radius) / 64); i++)
      for (let j = Math.floor((z - radius) / 64); j <= Math.floor((z + radius) / 64); j++) {
        for (const [cx, cz, cr] of this.clearGrid.get(i * 100003 + j) ?? []) if (Math.hypot(x - cx, z - cz) < radius + cr) return false;
      }
    for (let ring = 0; ring < 3; ring++)
      for (let i = 0; i < (ring ? 16 : 1); i++) {
        const a = (i * Math.PI) / 8,
          r = (radius * ring) / 2,
          px = x + Math.cos(a) * r,
          pz = z + Math.sin(a) * r;
        if (!this.clearSpot(px, pz) || landscapeWeight(px, pz) < 0.95 || waterSurfaceAt(px, pz) !== null) return false;
      }
    return true;
  }

  /** Tree probability, type and size multiplier at a point. */
  private density(x: number, z: number): [number, 'tree' | 'pine' | 'mix', number] {
    const H = WORLD_SIZE / 2;
    const h = heightAt(x, z);
    if (h < SEA_LEVEL + 0.8) return [0, 'tree', 1];
    if (Math.abs(x) < H - 20 && Math.abs(z) < H - 20) {
      // Elder Glen's authored groves (the original 1 km layout).
      const grove = fbm(x * 0.011 + 8, z * 0.011 - 4, 4);
      const riverBank = smoothstep(26, 13, Math.abs(x - riverX(z)));
      const westForest = smoothstep(-70, -190, x);
      const northPines = smoothstep(-120, -265, z);
      const fieldGap = smoothstep(0.62, 0.78, grove);
      const d = Math.max(westForest * (0.32 + grove * 0.8), fieldGap * 0.42, riverBank * 0.16, northPines * 0.28) * 0.75;
      return [d, northPines > 0.48 || h > 28 ? 'pine' : 'mix', 1];
    }
    const rel = reliefAt(x, z);
    const region = regionAt(x, z);
    const grove = fbm(x * 0.009 + 3.1, z * 0.009 - 7.3, 3);
    // Island silhouettes follow their climate instead of inheriting the
    // continent's latitude-based pine rule.
    if (region === 'azureIsles') return [rel === RELIEF.forest ? 0.2 + grove * 0.15 : 0.015, 'tree', 0.85];
    if (region === 'emeraldIsles') return [rel === RELIEF.beach ? 0.04 : 0.32 + grove * 0.28, 'tree', 1.1];
    if (region === 'shatteredIsles') return [rel === RELIEF.forest ? 0.09 : 0.015, 'pine', 0.8];
    if (region === 'sunkenIsles') return [rel === RELIEF.forest ? 0.1 : 0.015, 'tree', 0.85];
    const alpine = region === 'whiteMountains' || region === 'deepMountains' || region === 'frostedPeaks';
    // Ancient forests grow taller the further north into the elven woods.
    const giant = region === 'verdantElves' ? 1.2 + smoothstep(-2200, -3600, z) * 0.9 : region === 'deepWilderness' ? 1.35 : 1;
    switch (rel) {
      case RELIEF.forest: return [0.64 + grove * 0.4, alpine || z < -4200 ? 'pine' : 'mix', giant];
      // Plains: groves and copses with lone trees between (Zelda-style open country, not an empty lawn).
      case RELIEF.open: return [smoothstep(0.39, 0.61, grove) * 0.7 + 0.025, alpine ? 'pine' : 'tree', giant];
      case RELIEF.marsh: return [0.12 + grove * 0.15, 'tree', giant];
      case RELIEF.shore: return [smoothstep(0.55, 0.8, grove) * 0.3 + 0.01, 'tree', giant];
      case RELIEF.mountain: return [h < 300 ? 0.3 + grove * 0.35 : h < 430 ? 0.14 + grove * 0.18 : h < 500 ? 0.035 : 0, 'pine', h>350?0.65:0.95];
      case RELIEF.mesa: return [0.004, 'tree', 0.8];
      case RELIEF.volcanic: return [0.01, 'pine', 0.9];
      default: return [0, 'tree', 1];
    }
  }

  private generateTile(i: number, j: number): VegTile {
    const rnd = tileRng(i, j, 1);
    const x0 = i * TILE, z0 = j * TILE;
    const step = 7;
    const trees: number[] = [];
    for (let z = z0; z < z0 + TILE; z += step) {
      for (let x = x0; x < x0 + TILE; x += step) {
        // Always draw the same numbers per candidate so tiles stay deterministic.
        const px = x + rnd() * step, pz = z + rnd() * step;
        const roll = rnd(), pick = rnd(), scaleR = rnd(), rot = rnd() * Math.PI * 2;
        if (!this.clearSpot(px, pz)) continue;
        const [d, type, giant] = this.density(px, pz);
        if (roll > d) continue;
        const ground=heightAt(px,pz),slope=Math.hypot(heightAt(px+2,pz)-ground,heightAt(px,pz+2)-ground)/2;
        if(slope>1.05)continue; // Roots need a shelf; sheer rock faces remain bare.
        const list = type === 'pine' ? this.pines : type === 'tree' ? this.trees : pick < 0.72 ? this.trees : this.pines;
        if (!list.length) continue;
        const proto = list[Math.floor(pick * 997) % list.length];
        trees.push(px, heightAt(px, pz) - 0.08, pz, rot, (0.82 + scaleR * 0.36) * giant, proto);
      }
    }
    // Bushes along grove edges and across the plains; rocks where the ground
    // turns stony (a slow noise) and on slopes.
    const br = tileRng(i, j, 4);
    const bstep = 8;
    for (let z = z0; z < z0 + TILE; z += bstep) {
      for (let x = x0; x < x0 + TILE; x += bstep) {
        const px = x + br() * bstep, pz = z + br() * bstep;
        const roll = br(), pick = br(), sc = br(), rot = br() * Math.PI * 2;
        if (!this.clearSpot(px, pz)) continue;
        const h = heightAt(px, pz);
        if (h < SEA_LEVEL + 0.8) continue;
        const [d] = this.density(px, pz);
        const slope = Math.abs(heightAt(px + 2, pz) - heightAt(px - 2, pz)) + Math.abs(heightAt(px, pz + 2) - heightAt(px, pz - 2));
        const stony = fbm(px * 0.012 + 17, pz * 0.012 - 9, 3);
        // Bushes gather in loose clumps (a second noise) and thicken toward groves.
        const clump = smoothstep(0.36, 0.56, fbm(px * 0.021 + 5.3, pz * 0.021 - 2.7, 2)); // (this fbm spans ~0.1..0.65)
        if (this.rocks.length && ((stony > 0.48 && roll < 0.22) || (slope > 2.2 && roll < 0.1) || roll < 0.035)) {
          trees.push(px, h - 0.3, pz, rot, 0.55 + sc * 1.1, this.rocks[Math.floor(pick * 991) % this.rocks.length]);
        } else if (this.bushes.length && h < 470 && reliefAt(px,pz)!==RELIEF.snow && d < 0.5 && roll < 0.025 + clump * 0.3 + d * 0.3 && sandWeight(px, pz) < 0.3) {
          trees.push(px, h - 0.06, pz, rot, 0.7 + sc * 0.6, this.bushes[Math.floor(pick * 991) % this.bushes.length]);
        }
      }
    }
    // Understory: ferns and mushrooms in woods, flower clumps in meadows.
    const under: number[] = [];
    const ur = tileRng(i, j, 2);
    const ustep = 7;
    for (let z = z0; z < z0 + TILE; z += ustep) {
      for (let x = x0; x < x0 + TILE; x += ustep) {
        const px = x + ur() * ustep, pz = z + ur() * ustep;
        const roll = ur(), pick = ur(), sc = ur(), rot = ur() * Math.PI * 2;
        if (!this.clearSpot(px, pz)) continue;
        const [d] = this.density(px, pz);
        if(heightAt(px,pz)>470 || reliefAt(px,pz)===RELIEF.snow || reliefAt(px,pz)===RELIEF.lava)continue;
        const wood = d > 0.25;
        const meadow = d < 0.2 && heightAt(px, pz) > SEA_LEVEL + 1 && fbm(px * 0.025, pz * 0.025, 3) > 0.5 && sandWeight(px, pz) < 0.3;
        if (!(wood && roll < 0.55) && !(meadow && roll < 0.38)) continue;
        const list = wood ? (pick < 0.7 ? this.smalls.fern : this.smalls.mushroom) : this.smalls.flower;
        if (!list.length) continue;
        under.push(px, heightAt(px, pz) - 0.02, pz, rot, 0.72 + sc * 0.65, list[Math.floor(pick * 991) % list.length]);
      }
    }
    return { i, j, trees: new Float32Array(trees), under: new Float32Array(under), impostor: null };
  }

  /** Yard and green trees (a little smaller than wild ones) and flowers by walls and fences. */
  private placeTown() {
    if (!this.town) return;
    const rnd = mulberry32(3301);
    const t: number[] = [];
    for (const p of this.town.treeSpots) {
      if (!this.trees.length) break;
      t.push(p.x, p.y - 0.05, p.z, rnd() * Math.PI * 2, 0.55 + rnd() * 0.25, this.trees[Math.floor(rnd() * this.trees.length)]);
    }
    const u: number[] = [];
    const small = [...this.smalls.flower, ...this.smalls.flower, ...this.smalls.fern];
    for (const p of this.town.flowerSpots) {
      if (!small.length) break;
      u.push(p.x, p.y - 0.02, p.z, rnd() * Math.PI * 2, 0.7 + rnd() * 0.5, small[Math.floor(rnd() * small.length)]);
    }
    this.townTrees = new Float32Array(t);
    this.townUnder = new Float32Array(u);
  }

  private buildImpostor(trees: Float32Array, seed: [number, number]) {
    if (!this.impostorGeo || !this.impostorMat) return null;
    const n = trees.length / 6;
    if (!n) return null;
    const geo = this.impostorGeo.clone();
    const imp = new Float32Array(n * 4);
    const rnd = tileRng(seed[0], seed[1], 3);
    const mesh = new THREE.InstancedMesh(geo, this.impostorMat, n);
    for (let k = 0; k < n; k++) {
      const o = k * 6;
      const proto = this.prototypes[trees[o + 5]];
      const h = proto.spec.targetHeight * trees[o + 4];
      this.m.makeTranslation(trees[o], trees[o + 1], trees[o + 2]);
      mesh.setMatrixAt(k, this.m);
      imp[k * 4] = h * proto.span * proto.aspect;
      imp[k * 4 + 1] = h * proto.span;
      imp[k * 4 + 2] = proto.atlas;
      imp[k * 4 + 3] = 0.9 + rnd() * 0.2;
    }
    geo.setAttribute('aImp', new THREE.InstancedBufferAttribute(imp, 4));
    // Cull whole tiles out of view. The quads are sized in the shader, so pad
    // the instances' bounds by the tallest impostor.
    mesh.computeBoundingSphere();
    let tallest = 0;
    for (let k = 0; k < n; k++) tallest = Math.max(tallest, imp[k * 4 + 1]);
    mesh.boundingSphere!.radius += tallest;
    mesh.visible = this.visible;
    this.scene.add(mesh);
    return mesh;
  }

  private disposeTile(t: VegTile) {
    if (!t.impostor) return;
    this.scene.remove(t.impostor);
    t.impostor.geometry.dispose();
    t.impostor.dispose();
    t.impostor = null;
  }

  // ---- per-frame ---------------------------------------------------------------------

  update(dt: number, camera: THREE.Vector3, player?: THREE.Vector3) {
    if (!this.loadedAny) return;
    this.impostorUniforms.uCam.value.copy(camera);
    // Stream tiles (at most two new tiles per frame, nearest first).
    const ci = Math.floor(camera.x / TILE), cj = Math.floor(camera.z / TILE);
    const want: [number, number, number][] = [];
    const L = WORLD_SIZE / 2 + TILE;
    for (let dj = -RING; dj <= RING; dj++) for (let di = -RING; di <= RING; di++) {
      const i = ci + di, j = cj + dj;
      if (this.tiles.has(vegKey(i, j))) continue;
      const local = Math.abs((i + 0.5) * TILE) < L && Math.abs((j + 0.5) * TILE) < L;
      if (!local && !hasTile(i, j) && di * di + dj * dj > 2) continue; // wait for terrain heights
      want.push([di * di + dj * dj, i, j]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, i, j] of want.slice(0, 2)) {
      const t = this.generateTile(i, j);
      t.impostor = this.buildImpostor(t.trees, [i, j]);
      this.tiles.set(vegKey(i, j), t);
    }
    for (const [key, t] of this.tiles) {
      if (Math.abs(t.i - ci) > RING + 1 || Math.abs(t.j - cj) > RING + 1) {
        this.disposeTile(t);
        this.tiles.delete(key);
      }
    }
    this.refreshT -= dt;
    if (this.refreshT > 0) return;
    this.refreshT = 0.25;
    this.rebuildNear(camera);
    if (player) this.updateColliders(player);
  }

  /** Warm up around a point now (boot, teleports, tests). */
  warm(camera: THREE.Vector3, player: THREE.Vector3) {
    for (let k = 0; k < 60; k++) this.update(0, camera, player);
    this.refreshT = 0;
    this.update(0, camera, player);
  }

  /** Real meshes for everything inside the near radius. */
  private rebuildNear(camera: THREE.Vector3) {
    const counts = new Map<THREE.InstancedMesh, number>();
    const add = (arr: Float32Array, radius: number) => {
      for (let o = 0; o < arr.length; o += 6) {
        const dx = arr[o] - camera.x, dz = arr[o + 2] - camera.z;
        if (dx * dx + dz * dz > radius * radius) continue;
        const pi = arr[o + 5];
        const proto = this.prototypes[pi];
        const scale = (proto.spec.targetHeight / proto.height) * arr[o + 4];
        this.q.setFromAxisAngle(this.up, arr[o + 3]);
        this.s.setScalar(scale);
        this.p.set(arr[o], arr[o + 1], arr[o + 2]);
        this.m.compose(this.p, this.q, this.s);
        for (const n of this.near) {
          if (n.proto !== pi) continue;
          const c = counts.get(n.mesh) ?? 0;
          if (c >= n.mesh.instanceMatrix.count) continue;
          n.mesh.setMatrixAt(c, this.m.clone().multiply(n.local));
          counts.set(n.mesh, c + 1);
        }
      }
    };
    const ci = Math.floor(camera.x / TILE), cj = Math.floor(camera.z / TILE);
    for (const t of this.tiles.values()) {
      if (Math.abs(t.i - ci) > 1 || Math.abs(t.j - cj) > 1) continue;
      add(t.trees, NEAR_R);
      add(t.under, UNDER_R);
    }
    add(this.townTrees, NEAR_R);
    add(this.townUnder, UNDER_R);
    for (const n of this.near) {
      n.mesh.count = counts.get(n.mesh) ?? 0;
      n.mesh.instanceMatrix.needsUpdate = true;
      // (An empty instanced mesh still costs a draw call, in both passes.)
      n.mesh.visible = this.visible && n.mesh.count > 0;
    }
  }

  /** Trunk colliders for trees near the player (added and removed as they walk). */
  private updateColliders(player: THREE.Vector3) {
    const keep = new Set<string>();
    const pi = Math.floor(player.x / TILE), pj = Math.floor(player.z / TILE);
    const visit = (arr: Float32Array, tag: string) => {
      for (let o = 0; o < arr.length; o += 6) {
        const proto = this.prototypes[arr[o + 5]];
        if (proto.atlas < 0 || proto.spec.kind === 'bush') continue; // walk through bushes
        const dx = arr[o] - player.x, dz = arr[o + 2] - player.z;
        if (dx * dx + dz * dz > COLLIDE_R * COLLIDE_R) continue;
        const id = tag + ':' + o;
        keep.add(id);
        if (this.colliders.has(id)) continue;
        const r = proto.trunk * arr[o + 4] * (proto.spec.targetHeight / proto.height);
        const halfHeight=proto.spec.kind==='rock'?Math.max(0.15,proto.spec.targetHeight*arr[o+4]*0.5):2;
        this.colliders.set(id, physics.addCylinder(new THREE.Vector3(arr[o], arr[o + 1] + halfHeight, arr[o + 2]), halfHeight, Math.max(0.22, Math.min(proto.spec.kind === 'rock' ? 1.1 : 0.7, r))));
      }
    };
    for (const t of this.tiles.values()) if (Math.abs(t.i - pi) <= 1 && Math.abs(t.j - pj) <= 1) visit(t.trees, `${t.i},${t.j}`);
    visit(this.townTrees, 'town');
    for (const [id, c] of this.colliders) {
      if (keep.has(id)) continue;
      physics.removeStatic(c);
      this.colliders.delete(id);
    }
  }

  /** Trees (not bushes or rocks) standing within r of a point: [x, y, z, rot, height] (the Dark puts dead ones in their place). */
  treesNear(x: number, z: number, r: number): [number, number, number, number, number][] {
    const out: [number, number, number, number, number][] = [];
    for (const t of this.tiles.values()) {
      const a = t.trees;
      for (let o = 0; o < a.length; o += 6) {
        const proto = this.prototypes[a[o + 5]];
        if (!proto || (proto.spec.kind !== 'tree' && proto.spec.kind !== 'pine')) continue;
        if (Math.hypot(a[o] - x, a[o + 2] - z) > r) continue;
        out.push([a[o], a[o + 1], a[o + 2], a[o + 3], proto.spec.targetHeight * a[o + 4]]);
      }
    }
    return out;
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    for (const n of this.near) n.mesh.visible = visible && n.mesh.count > 0;
    for (const t of this.tiles.values()) if (t.impostor) t.impostor.visible = visible;
  }

  dispose() {
    for (const t of this.tiles.values()) this.disposeTile(t);
    this.tiles.clear();
    for (const c of this.colliders.values()) physics.removeStatic(c);
    this.colliders.clear();
    for (const n of this.near) {
      this.scene.remove(n.mesh);
      n.mesh.dispose();
    }
    this.atlas?.dispose();
    this.impostorGeo?.dispose();
    this.impostorMat?.dispose();
  }
}

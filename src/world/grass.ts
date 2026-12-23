import { windGL } from './glen/air.js';
import * as THREE from 'three';
import type { GroundWindow } from './groundWindow';
import { onGraphics, Q } from '../core/settings';
import { mulberry32 } from '../core/math';
import { worldNoise } from '../render/noise';
import { MEADOW_FIELD_GLSL } from '../render/palette';

// Meadow grass (docs/ART-DIRECTION.md §5): dense, knee-high single blades that
// fade from a dark root to sunlit tips, with gusts rolling across the field as
// bright bands. Blades live in a tile that wraps around the camera; heights,
// density and colour come from textures, so there's no CPU work per frame.
//
// Two layers share the shader: a dense near field of thin blades and a sparse
// far field of wider blades that carries the texture out to the haze.

// Three rings, each fading into the next: dense thin blades near the camera,
// a medium field out to ~66 m and a far field to ~118 m (inside the ground
// window, which may sit 40 m off-centre). The outer rings plant tufts of
// several blades per instance, so the field reads as full as the near one all
// the way out (the view grazes the field further away, so fewer blades cover
// it), instead of a dense circle around the player.
const NEAR_TILE = 44;
const MID_TILE = 132;
const FAR_TILE = 236;
/** More roots per square metre with fewer instances and economical tuft geometry. */
export function grassLayout(budget: number) {
  return [
    { count: Math.round(budget * 0.6), tile: NEAR_TILE, width: 0.068, fade: 0, seed: 1234, rows: [0, 0.35, 0.72], blades: 3, spread: 0.2 },
    { count: Math.round(budget * 0.45), tile: MID_TILE, width: 0.115, fade: NEAR_TILE * 0.36, seed: 555, rows: [0, 0.5], blades: 5, spread: 0.32 },
    { count: Math.round(budget * 0.25), tile: FAR_TILE, width: 0.21, fade: MID_TILE * 0.36, seed: 987, rows: [0], blades: 5, spread: 0.55 },
  ];
}

/** The Elder Glen country grows its own grass and flowers (world/glen): is this whole square (metres each way from the middle) inside it? */
export const allGlen = (c: THREE.Vector3, half: number) => c.x - half > -768 && c.x + half < 2552 && c.z - half > -768 && c.z + half < 640;

/**
 * A single tapered, curved blade, height 1, width 1: 3 segments + tip close
 * up (7 triangles). Distant layers use fewer rows, where the curve can't be
 * seen: 3 triangles in the middle distance, 1 far away.
 */

function bladeGeometry(rows = [0, 0.3, 0.6, 0.85], blades = 1, spread = 0, seed = 7) {
  const pos: number[] = [];
  const t: number[] = [];
  const tuft: number[] = [];
  const idx: number[] = [];
  const rnd = mulberry32(seed);
  for (let b = 0; b < blades; b++) {
    // Each blade of a tuft stands a little apart, turned its own way.
    const a = rnd() * Math.PI * 2, r = b === 0 ? 0 : spread * (0.45 + 0.55 * rnd());
    const ox = Math.cos(a) * r, oz = Math.sin(a) * r, rot = rnd() * Math.PI * 2, hk = 0.8 + rnd() * 0.35;
    const base = pos.length / 3;
    for (const y of rows) {
      const w = 0.5 * (1 - y * 0.82);
      const lean = y * y * 0.35; // natural forward curve
      pos.push(-w, y * hk, lean, w, y * hk, lean);
      t.push(y, y);
      tuft.push(ox, oz, rot, ox, oz, rot);
    }
    pos.push(0, hk, 0.42);
    t.push(1);
    tuft.push(ox, oz, rot);
    for (let r = 0; r < rows.length - 1; r++) {
      const q = base + r * 2;
      idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
    }
    const last = base + (rows.length - 1) * 2;
    idx.push(last, last + 1, last + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 1));
  // where each blade stands in its tuft (x, z metres) and how it is turned
  g.setAttribute('aTuft', new THREE.Float32BufferAttribute(tuft, 3));
  // Normals point almost straight up, like the ground the blades stand on: a
  // field lights as one soft surface. (Leaning them further put every blade
  // that faced away from a low sun on the shade side of the cel ramp, and a
  // morning meadow turned into dark triangles scattered on bright ground.)
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 0.992, 0.125]).flat(), 3));
  g.setIndex(idx);
  return g;
}

const shared = {
  uTime: { value: 0 },
  uPlayer: { value: new THREE.Vector3() },
  uWindDir: { value: new THREE.Vector2(0.86, 0.5).normalize() },
  uNoise: { value: null as THREE.Texture | null },
  uGround: { value: null as THREE.Texture | null },
  uGroundOrigin: { value: new THREE.Vector2() },
  uGroundSize: { value: 256 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  /** 0.3 calm .. 1.8 gale (weather) */
  uWindStrength: { value: 1 },
};
/** Shared with anything else that should sway in the same wind (flowers, trees). */
export const WIND = shared;

class GrassLayer {
  readonly mesh: THREE.InstancedMesh;
  private center = { value: new THREE.Vector2() };

  constructor(scene: THREE.Object3D, count: number, private tile: number, width: number, fadeIn: number, seed: number, rows?: number[], blades = 1, spread = 0) {
    const geo = bladeGeometry(rows, blades, spread, seed);
    const offs = new Float32Array(count * 4);
    const rnd = mulberry32(seed);
    // Jittered grid keeps coverage even (no clumps of empty ground).
    const side = Math.ceil(Math.sqrt(count));
    for (let i = 0; i < count; i++) {
      const gx = i % side, gy = Math.floor(i / side);
      offs[i * 4] = ((gx + rnd()) / side) * tile;
      offs[i * 4 + 1] = ((gy + rnd()) / side) * tile;
      offs[i * 4 + 2] = rnd() * Math.PI * 2;
      offs[i * 4 + 3] = rnd();
    }
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(offs, 4));
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 });
    const uniforms = { ...shared, uCenter: this.center, uTile: { value: tile }, uWidth: { value: width }, uFadeIn: { value: fadeIn } };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec4 aOff; attribute float aT; attribute vec3 aTuft;
          uniform vec2 uCenter, uWindDir, uGroundOrigin; uniform float uTime, uGroundSize, uTile, uWidth, uFadeIn, uWindStrength; uniform vec3 uPlayer;
          uniform sampler2D uGround, uNoise;
          varying float vT; varying vec3 vCol; varying float vGust;
          ${windGL}
          ${MEADOW_FIELD_GLSL}`,
        )
        .replace(
          '#include <begin_vertex>',
          `vec2 world = uCenter + mod(aOff.xy - uCenter + uTile * 0.5, uTile) - uTile * 0.5;
          if(world.x >= -768. && world.x < 2552. && world.y >= -768. && world.y < 640.){
            gl_Position=vec4(2.,2.,2.,1.);
            return;
          }
          float rootC=cos(aOff.z), rootS=sin(aOff.z);
          world += mat2(rootC,-rootS,rootS,rootC)*aTuft.xy;
          vec2 guv = (world - uGroundOrigin) / uGroundSize;
          vec4 gd = texture2D(uGround, guv);
          float inWin = step(0.002, guv.x) * step(guv.x, 0.998) * step(0.002, guv.y) * step(guv.y, 0.998);
          float h = gd.r;
          float dens = gd.g * inWin;
          float tintK = gd.a;
          float dist = length(world - uCenter);
          // Fade blades in/out at the layer's inner and outer radius.
          float outer = 1.0 - smoothstep(uTile * 0.38, uTile * 0.5, dist);
          float inner = uFadeIn > 0.0 ? smoothstep(uFadeIn, uFadeIn * 1.4, dist) : 1.0;
          vec4 patchN = texture2D(uNoise, world * 0.004);
          float keep = step(fract(aOff.w+aTuft.z*0.31), dens) * outer * inner;
          // Height: ankle-to-shin high (cut down so herbs, flowers and drops show above it),
          // taller in patches, shorter where it's thin.
          // Blades shorten toward path and plaza edges instead of stopping as a wall.
          float height = mix(1.0, 0.6, smoothstep(0.2, 0.4, tintK) * (1.0 - smoothstep(0.5, 0.6, tintK))) * mix(1.0, 1.25, smoothstep(0.55, 0.7, tintK) * (1.0 - smoothstep(0.8, 0.95, tintK))) * mix(0.23, 0.52, patchN.g) * mix(0.75, 1.15, fract(aOff.w * 13.7)) * mix(0.25, 1.0, smoothstep(0.1, 0.75, dens)) * keep;
          float width = uWidth * mix(0.8, 1.25, fract(aOff.w * 5.3)) * keep;
          // The same wind field drives the valley trees and the far meadows.
          vec3 air=breeze(world,uTime);
          float gust=air.z;
          float flutter = sin(uTime * 5.3 + aOff.w * 40.0 + world.x * 0.8) * 0.5 + 0.5;
          float t = aT;
          vec3 p = position;
          p.x *= width;
          p.z *= height * 0.55;
          p.y *= height;
          // The blade turns within its tuft and stands at its place in it; then the whole tuft turns.
          float cb = cos(aTuft.z), sb = sin(aTuft.z);
          p.xz = mat2(cb, -sb, sb, cb) * p.xz;
          float c = cos(aOff.z), s = sin(aOff.z);
          p.xz = mat2(c, -s, s, c) * p.xz;
          vec2 bend = (air.xy + uWindDir * flutter * .06) * uWindStrength;
          // Push aside around the player.
          vec2 away = world - uPlayer.xz;
          float pd = length(away);
          bend += normalize(away + 1e-4) * smoothstep(1.1, 0.25, pd) * 0.9 * step(abs(uPlayer.y - h), 1.5);
          p.xz += bend * t * t * height;
          p.y -= length(bend) * t * t * height * 0.35;
          vT = t; vGust = gust;
          // Colour: root to body to tip, with dry and lush patches across the field.
          vec3 root = vec3(0.105, 0.2, 0.075);
          vec3 body = mix(vec3(0.19, 0.35, 0.1), vec3(0.28, 0.41, 0.12), patchN.r);
          vec3 tipC = mix(vec3(0.5, 0.6, 0.2), vec3(0.66, 0.6, 0.28), smoothstep(0.55, 0.85, patchN.g));
          // Broad painterly fields (shared with the ground: render/palette.ts).
          vec3 field = meadowTint(world, uNoise);
          body *= field; tipC *= field;
          // Biome tint: alpine blue-green, jungle deep green, dry straw.
          float alp = smoothstep(0.2, 0.4, tintK) * (1.0 - smoothstep(0.5, 0.6, tintK));
          float jung = smoothstep(0.55, 0.7, tintK) * (1.0 - smoothstep(0.8, 0.95, tintK));
          float dry = smoothstep(0.85, 1.0, tintK);
          body = mix(body, vec3(0.16, 0.3, 0.16), alp); tipC = mix(tipC, vec3(0.42, 0.56, 0.36), alp);
          body = mix(body, vec3(0.06, 0.24, 0.08), jung); tipC = mix(tipC, vec3(0.2, 0.46, 0.12), jung);
          body = mix(body, vec3(0.42, 0.36, 0.14), dry); tipC = mix(tipC, vec3(0.78, 0.66, 0.34), dry);
          vCol = t < 0.5 ? mix(root, body, t * 2.0) : mix(body, tipC, (t - 0.5) * 2.0);
          vCol *= mix(0.9, 1.08, fract(aOff.w * 3.1));
          vec3 transformed = vec3(world.x + p.x, h + p.y - 0.02, world.y + p.z);`,
        )
        .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normal;\n{ float c0 = cos(aOff.z + aTuft.z), s0 = sin(aOff.z + aTuft.z); objectNormal.xz = mat2(c0, -s0, s0, c0) * objectNormal.xz; }`)
        .replace('#include <project_vertex>', `vec4 mvPosition = viewMatrix * vec4(transformed, 1.0);\ngl_Position = projectionMatrix * mvPosition;`)
        .replace('#include <worldpos_vertex>', `vec4 worldPosition = vec4(transformed, 1.0);`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying float vT; varying vec3 vCol; varying float vGust;\nuniform vec3 uSunDir;`)
        .replace(
          '#include <color_fragment>',
          `// Gusts flash the tips brighter, like wind combing a real field.
          // (Zelda-style: you can watch the wind roll across a field.)
          diffuseColor.rgb = vCol * (1.0 + vGust * vT * vT * 0.7);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          // Sunlight through the blade tips when looking toward the sun.
          vec3 viewW = normalize(cameraPosition - vWorldPosGrass);
          float back = pow(saturate(dot(-viewW, uSunDir)), 3.0);
          totalEmissiveRadiance += vCol * back * vT * vT * 0.55;`,
        )
        .replace('#include <common>', `#include <common>\nvarying vec3 vWorldPosGrass;`);
      sh.vertexShader = sh.vertexShader
        .replace('varying float vT; varying vec3 vCol; varying float vGust;', 'varying float vT; varying vec3 vCol; varying float vGust; varying vec3 vWorldPosGrass;')
        .replace('vec4 worldPosition = vec4(transformed, 1.0);', 'vec4 worldPosition = vec4(transformed, 1.0);\nvWorldPosGrass = transformed;');
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
    const id = new THREE.Matrix4();
    for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, id);
    scene.add(this.mesh);
  }

  update(center: THREE.Vector3) {
    this.center.value.set(center.x, center.z);
    this.mesh.visible = !allGlen(center, this.tile / 2);
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

export class Grass {
  readonly mesh = new THREE.Group();
  private layers: GrassLayer[] = [];

  /** `ground` supplies height, density and tint around the camera. */
  constructor(scene: THREE.Scene, ground: GroundWindow) {
    shared.uNoise.value = worldNoise();
    shared.uGround.value = ground.texture;
    shared.uGroundOrigin = ground.origin;
    shared.uGroundSize = ground.size;
    scene.add(this.mesh);
    const plant = () => {
      for (const l of this.layers) l.dispose();
      this.layers = Q.grassBlades ? grassLayout(Q.grassBlades).map((l) => new GrassLayer(this.mesh, l.count, l.tile, l.width, l.fade, l.seed, l.rows, l.blades, l.spread)) : [];
    };
    plant();
    onGraphics((changed) => changed.has('grass') && plant());
  }

  /** Follow a (mutable) sun direction by reference. */
  setSunDir(dir: THREE.Vector3) {
    shared.uSunDir.value = dir;
  }

  setWind(strength: number) {
    shared.uWindStrength.value = strength;
  }

  update(dt: number, center: THREE.Vector3, player: THREE.Vector3) {
    shared.uTime.value += dt;
    shared.uPlayer.value.copy(player);
    for (const l of this.layers) l.update(center);
  }
}

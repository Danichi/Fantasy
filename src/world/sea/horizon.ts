import * as THREE from 'three';
import { GH, GW, macroTexture, regionAt, SEA_LEVEL, WORLD_X0, WORLD_Z0 } from '../worldMap';

// The far horizon (docs/design/sailing.md §9): the game draws the world to 1,700 m,
// so at sea land used to pop up out of nothing. Past that, everything big enough to
// be seen from a masthead is pulled in along the eye's own line until it fits (it
// looks exactly the same size in exactly the same place), and sinks with the curve
// of the sea: first the hilltops lift over the edge, then the shore beneath them.

/** where the ordinary world leaves off, and the thin shell the far world is folded into */
const EDGE = 1690, SHELL = 1600, DEEP = 98;
export const FAR_SIGHT = 4600;
/** how far something at a distance has sunk below the edge of the sea (m) */
export const sunk = (d: number) => Math.max(0, d - 700) ** 2 / 340000;
/** how much nearer to draw a thing at this distance (1 = where it is) */
export const pullIn = (d: number) => (d < EDGE ? 1 : (SHELL + DEEP * (1 - Math.exp(-(d - EDGE) / 2200))) / d);

export const farGL = /* glsl */ `
float sunkBy(float d) { float q = max(0.0, d - 700.0); return q * q / 340000.0; }
vec4 farPlace(vec3 wp) {
  vec4 v = viewMatrix * vec4(wp, 1.0);
  float z = -v.z;
  if (z > ${EDGE}.0) v.xyz *= (${SHELL}.0 + ${DEEP}.0 * (1.0 - exp(-(z - ${EDGE}.0) / 2200.0))) / z;
  return projectionMatrix * v;
}`;

const SEAS = new Set(['ocean', 'portAurelle', 'emeraldIsles', 'azureIsles', 'sunkenIsles', 'shatteredIsles', 'demonContinent']);
/** Out on (or beside) the sea, where the far horizon is worth drawing. */
export const seaward = (x: number, z: number) => SEAS.has(regionAt(x, z));

const SPOKES = 900, RINGS = 46;
/** The land beyond the edge, read straight off the world map. */
export class FarLand {
  readonly mesh: THREE.Mesh;
  private u = {
    tMacro: { value: macroTexture() as THREE.Texture }, uWorld: { value: new THREE.Vector4(WORLD_X0, WORLD_Z0, GW, GH) },
    uHaze: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSky: { value: new THREE.Color() }, uThick: { value: 0 },
  };
  constructor(scene: THREE.Scene) {
    const pos: number[] = [], idx: number[] = [];
    for (let r = 0; r <= RINGS; r++) for (let s = 0; s < SPOKES; s++) {
      const a = (s / SPOKES) * Math.PI * 2, d = 1560 + (FAR_SIGHT - 1560) * Math.pow(r / RINGS, 1.12);
      pos.push(Math.cos(a) * d, 0, Math.sin(a) * d);
      if (r < RINGS) { const i = r * SPOKES + s, j = r * SPOKES + ((s + 1) % SPOKES); idx.push(i, j, i + SPOKES, j, j + SPOKES, i + SPOKES); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform sampler2D tMacro; uniform vec4 uWorld; varying vec3 vP; varying float vH; varying float vZ;
        ${farGL}
        float cell(vec2 i) { return texture2D(tMacro, (i + 0.5) / uWorld.zw).b; }
        void main() {
          vec3 wp = vec3(position.x + cameraPosition.x, 0.0, position.z + cameraPosition.z);
          vec2 g = (wp.xz - uWorld.xy) / 60.0 - 0.5, i = floor(g), f = g - i; f = f * f * (3.0 - 2.0 * f);
          float h = 0.0;
          if (min(g.x, g.y) > 1.0 && g.x < uWorld.z - 2.0 && g.y < uWorld.w - 2.0)
            h = mix(mix(cell(i), cell(i + vec2(1, 0)), f.x), mix(cell(i + vec2(0, 1)), cell(i + 1.0), f.x), f.y);
          vH = -80.0 + h * 800.0;
          wp.y = max(vH, ${SEA_LEVEL.toFixed(2)} - 4.0) - sunkBy(length(position.xz));
          vP = wp; vec4 v = viewMatrix * vec4(wp, 1.0); vZ = -v.z;
          gl_Position = farPlace(wp);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uHaze, uSun, uSunDir, uSky; uniform float uThick; varying vec3 vP; varying float vH; varying float vZ;
        void main() {
          if (vZ < ${EDGE}.0 || vH < ${(SEA_LEVEL + 1.2).toFixed(2)}) discard;
          vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); if (n.y < 0.0) n = -n;
          float steep = 1.0 - smoothstep(0.62, 0.9, n.y);
          vec3 land = mix(vec3(0.36, 0.31, 0.2), vec3(0.09, 0.15, 0.05), smoothstep(2.0, 9.0, vH));
          land = mix(land, vec3(0.2, 0.2, 0.19), max(steep, smoothstep(120.0, 240.0, vH)));
          land = mix(land, vec3(0.75, 0.79, 0.85), smoothstep(260.0, 340.0, vH) * (1.0 - steep * 0.6));
          vec3 col = land * (uSun * max(0.0, dot(n, uSunDir)) * 0.9 + uSky * 0.75);
          float d = length(vP - cameraPosition);
          // (Middle distance goes blue before it goes pale.)
          col = mix(col, uHaze * mix(vec3(0.78, 0.86, 0.96), vec3(1.0), smoothstep(1700.0, 3900.0, d)), clamp(1.0 - exp(-(d - 700.0) * (0.00042 + uThick * 0.004)), 0.0, 0.97));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = 'far-land';
    scene.add(this.mesh);
  }
  update(camera: THREE.Vector3, on: boolean, s: { horizon: THREE.Color; haze: THREE.Color; sunColor: THREE.Color; hemiSky: THREE.Color; lightDir: THREE.Vector3; sunIntensity: number }, w: { fog: number; rain: number; cloud: number }) {
    this.mesh.visible = on && w.fog < 0.75 && camera.y > SEA_LEVEL;
    if (!this.mesh.visible) return;
    this.u.uHaze.value.copy(s.haze); this.u.uSun.value.copy(s.sunColor).multiplyScalar(s.sunIntensity * 0.32 * (1 - w.cloud * 0.6));
    this.u.uSky.value.copy(s.hemiSky); this.u.uSunDir.value.copy(s.lightDir); this.u.uThick.value = w.fog * 0.6 + w.rain * 0.25;
  }
}

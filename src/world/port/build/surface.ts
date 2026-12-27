import * as THREE from 'three';
import { compressedGltf } from '../../../core/gltf';
import { PORT_ORIGIN } from '../../portCity';
import { roomsTexture } from './atlas';
import { SUN_DIR } from '../../../render/renderer';
import '../../../render/stylize'; // (its shared shading: rain, gloss)

// One surface for everything solid in Port Aurelle: stone, slate, plaster,
// timber, paving and metal are layers of two texture arrays, so a block of the
// city is one draw. What the sun has no say in is baked (tools/bake-port.mjs)
// into one small light sheet the whole city shares:
//   r  open sky: how much of it a spot sees
//   g  sunlight thrown back by the walls and ground around, morning sun
//   b  the same with the evening sun
//   a  the light of the lamps and windows after dark
// Sun, moon and sky themselves stay live.

/** Layer of each surface in the arrays (the order of LAYERS in tools/port-surfaces.mjs). */
export const LAYER = { ashlar: 0, rubble: 1, rock: 2, slate: 3, plaster: 4, timber: 5, planks: 6, paving: 7, setts: 8, plain: 9, metal: 10, /** the plain scan again, as cut and smoothed stone */ dressed: 11, /** the rubble scan under limewash */ washed: 12 } as const;
export type Solid = keyof typeof LAYER;
/** Added to a layer: this is street, whose uv is (metres from the middle of the way, metres in from its edge). */
export const STREET = 32;

export const LIGHT_W = 2048;
/** Light sheet coordinates are kept in eighths of a texel. */
export const LIGHT_UNIT = 8;
const LIGHT_URL = '/assets/port/light.bin';

export interface LightPage { name: string; rows: number; hash: number }

const speck = (r: number, g: number, b: number, a: number) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  t.needsUpdate = true;
  return t;
};
const specks = (r: number, g: number, b: number, a: number, srgb = false) => {
  const n = 11, d = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) d.set([r, g, b, a], i * 4);
  const t = new THREE.DataArrayTexture(d, 1, 1, n);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};
/** Tileable noise for weathering: four independent fields, r broad to a fine. */
function weatherNoise() {
  const N = 128, d = new Uint8Array(N * N * 4), hash = (x: number, y: number, s: number) => { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const vn = (x: number, y: number, f: number, s: number) => { const X = (x / N) * f, Y = (y / N) * f, i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = (p: number, q: number) => hash(p % f, q % f, s); return (w(i, j) * (1 - u) + w(i + 1, j) * u) * (1 - v) + (w(i, j + 1) * (1 - u) + w(i + 1, j + 1) * u) * v; };
  for (let c = 0; c < 4; c++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0, k = 0.5, f = [4, 5, 8, 16][c];
    for (let o = 0; o < 4 && f <= N / 2; o++, f *= 2, k *= 0.55) v += (vn(x, y, f, c * 17 + o) - 0.5) * k;
    d[(y * N + x) * 4 + c] = Math.max(0, Math.min(255, (0.5 + v * 1.35) * 255));
  }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** What every material of the city reads. */
export class PortLight {
  readonly uniforms = {
    tPortLight: { value: speck(205, 60, 60, 0) as THREE.Texture },
    uPortLight: { value: new THREE.Vector2(1, 1) }, // one over the sheet's size, in stored units
    /** share of the morning's bounce, share of the evening's, strength of the lamps */
    uPortSun: { value: new THREE.Vector4(0.5, 0.5, 0, 0) },
  };
  readonly noise = weatherNoise();
  private gone = false;
  /** pages whose layout matches the baked sheet */
  fits: string[] = [];
  /** Lay the baked sheet out as this city was laid. A quarter that has changed since the bake keeps plain light. */
  async load(pages: readonly LightPage[], height: number, baked?: ArrayBuffer) {
    try {
      const raw = baked ?? (await fetch(LIGHT_URL).then((r) => { if (!r.ok) throw new Error(String(r.status)); return new Response(r.body!.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); }));
      if (this.gone || !raw) return;
      const head = new DataView(raw).getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, head))) as { width: number; rows: number; pages: LightPage[] };
      const planes = new Uint8Array(raw, 4 + head), W = info.width, data = new Uint8Array(W * height * 4), size = W * info.rows;
      for (let i = 0; i < data.length; i += 4) { data[i] = 205; data[i + 1] = data[i + 2] = 60; }
      let to = 0;
      for (const p of pages) {
        let from = 0;
        for (const q of info.pages) {
          if (q.name === p.name && q.hash === p.hash && q.rows === p.rows) {
            // Each plane is stored as differences along the row.
            for (let c = 0; c < 4; c++) for (let y = 0; y < p.rows; y++) { let v = 0, s = c * size + (from + y) * W, d = ((to + y) * W) * 4 + c; for (let x = 0; x < W; x++, s++, d += 4) data[d] = v = (v + planes[s]) & 255; }
            this.fits.push(p.name);
          }
          from += q.rows;
        }
        if (!this.fits.includes(p.name)) console.warn(`[port] the baked light does not fit "${p.name}" any more: node tools/bake-port.mjs`);
        to += p.rows;
      }
      const t = new THREE.DataTexture(data, W, height);
      t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
      t.onUpdate = () => { t.image.data = null as unknown as Uint8Array<ArrayBuffer>; t.onUpdate = null; }; // (the card has it now)
      t.needsUpdate = true;
      this.uniforms.tPortLight.value.dispose();
      this.uniforms.tPortLight.value = t;
      this.uniforms.uPortLight.value.set(1 / (W * LIGHT_UNIT), 1 / (height * LIGHT_UNIT));
    } catch (e) {
      console.warn('[port] no baked light', e);
    }
  }
  update(night: number) {
    const s = SUN_DIR, east = THREE.MathUtils.smoothstep(s.x, -0.55, 0.55), up = THREE.MathUtils.smoothstep(s.y, 0, 0.45);
    // (a high sun lights more ground than either baked one: both at once)
    const noon = 1 + 0.35 * (1 - Math.abs(east * 2 - 1));
    this.uniforms.uPortSun.value.set(east * up * noon, (1 - east) * up * noon, night, 0);
  }
  dispose() { this.gone = true; this.uniforms.tPortLight.value.dispose(); this.noise.dispose(); }
}

const LIGHT_PARS = /* glsl */ `
uniform sampler2D tPortLight;
uniform vec4 uPortSun;
varying vec2 vPortLm;
varying vec3 vPortW;
vec4 portLm;
float portAO = 1.;
/* Shade takes the colour of what lights it: blue from open sky, honey from the stone around. */
void portBounce(inout vec3 irradiance, inout vec3 ibl, inout vec3 radiance, vec3 albedo, float rough) {
  float sky = portLm.r, near = 1. - sky;
  vec3 stone = vec3(1., .80, .56);
  float open = sky * portAO;
  irradiance = irradiance * (open * 1.35 + (.10 + near * .62) * stone * portAO);
  ibl = ibl * (open * 1.2 + (.06 + near * .46) * stone * portAO);
  #if NUM_DIR_LIGHTS > 0
    float back = portLm.g * portLm.g * uPortSun.x + portLm.b * portLm.b * uPortSun.y;
    irradiance += directionalLights[0].color * stone * back * 1.15 * portAO;
  #endif
  irradiance += vec3(1., .56, .22) * (portLm.a * portLm.a * uPortSun.z * 32.) * mix(1., portAO, .6);
  irradiance += vec3(.55, .62, .85) * uPortSun.z * (.17 + .2 * sky) * portAO;
  radiance *= mix(smoothstep(.05, .75, open), 1., .12);
}
`;
/* The sun's shadow map only reaches a street or so. Beyond it, what sees little sky is taken to stand in shade. */
const FAR_SUN = /* glsl */ `
float portFarSun() {
  float out_ = 1.;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    vec2 e = abs(vDirectionalShadowCoord[0].xy - .5);
    out_ = smoothstep(.43, .5, max(e.x, e.y));
  #endif
  return mix(1., smoothstep(.16, .6, portLm.r), out_ * .8);
}
`;
const VERT_PARS = /* glsl */ `
attribute vec2 lm;
uniform vec2 uPortLight;
varying vec2 vPortLm;
varying vec3 vPortW;
`;
const VERT = /* glsl */ `
{
  vPortLm = lm * uPortLight;
  // Weather is laid on in world space; on what moves (carts, ships) it must travel along.
#ifdef USE_INSTANCING
  vPortW = transformed + vec3(instanceMatrix[3].x, 40., 0.);
#else
  vPortW = abs(modelMatrix[3].x - ${PORT_ORIGIN[0]}.) < .01 ? (modelMatrix * vec4(transformed, 1.)).xyz : transformed + vec3(0., 40., 0.);
#endif
}
`;
const lit = (s: THREE.WebGLProgramParametersWithUniforms, light: PortLight) => {
  Object.assign(s.uniforms, light.uniforms);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VERT_PARS).replace('#include <project_vertex>', '#include <project_vertex>' + VERT);
  s.fragmentShader = s.fragmentShader
    .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + LIGHT_PARS)
    .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>' + FAR_SUN)
    .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\nreflectedLight.directDiffuse *= portFarSun(); reflectedLight.directSpecular *= portFarSun();')
    .replace('#include <lights_fragment_end>', 'portBounce(irradiance, iblIrradiance, radiance, diffuseColor.rgb, material.roughness);\n#include <lights_fragment_end>');
};

const ROOM_PARS = /* glsl */ `
uniform sampler2D tRooms;
/* A room behind the opening: from the pane at p (metres), looking along d (z into the wall), the opening w by h. Returns its colour; lamp: how its lamp lights that spot. */
vec3 portRoom(vec3 p, vec3 d, float w, float h, float seed, bool shop, float lod, out float day, out float lamp, out float flame) {
  float deep = shop ? 3. : 3.6, x0 = -.7, x1 = w + .7, top = max(h + .25, 2.7);
  vec3 far = vec3(d.x > 0. ? x1 : x0, d.y > 0. ? top : -.05, deep), t = (far - p) / (abs(d) + 1e-4) * sign(d + 1e-5);
  float k = min(t.x, min(t.y, t.z));
  vec3 at = p + d * k, c;
  vec2 q = clamp(vec2((at.x - x0) / (x1 - x0), at.y / top), .004, .996);
  bool turned = fract(seed * 7.) > .5;
  float quarter = shop ? step(.5, seed) : 0.;
  // (every read has its own level, so nothing depends on neighbours that hit another wall)
  vec3 back = textureLod(tRooms, vec2((turned ? 1. - q.x : q.x) * .5 + .5 * quarter, (1. - q.y) * .5 + (shop ? 0. : .5)), lod).rgb;
  vec3 side = textureLod(tRooms, vec2(fract(at.z / 3.6) * .24, (1. - q.y) * .24 + .505), lod + .5).rgb;
  float board = abs(fract(at.x * 4.) - .5), beam = smoothstep(.28, .3, abs(fract(at.z * 1.1) - .5));
  c = t.z <= k + 1e-4 ? back : t.x <= k + 1e-4 ? (shop ? vec3(.15, .10, .065) * (.8 + .4 * step(.5, fract(at.y * 3.3))) : side * .8) : d.y > 0. ? vec3(.10, .068, .043) * (.35 + .65 * beam) : vec3(.19, .135, .085) * (.55 + .45 * smoothstep(.5, .46, board));
  // Daylight reaches in over the floor; corners stay dark.
  float corner = smoothstep(0., .5, min(at.x - x0, x1 - at.x)) * smoothstep(0., .45, top - at.y + .1) * smoothstep(-.1, .3, at.y + .06);
  day = exp(-at.z * .62) * (.45 + .55 * corner);
  vec3 bulb = vec3(w * (.35 + .3 * seed), top - .75, deep * .52), to = bulb - at;
  lamp = (.35 + .65 * corner) / (.55 + dot(to, to));
  float along = clamp(dot(bulb - p, d), 0., k), miss = length(p + d * along - bulb);
  flame = smoothstep(.075, .045, miss) + .05 / (1. + miss * miss * 60.);
  if (shop) {
    // What stands in the window.
    float s = (.32 - p.z) / d.z; vec3 g = p + d * s;
    vec2 u = vec2(g.x / max(1.3, w), (g.y - .28) / .62);
    if (u.y > 0. && u.y < 1.) {
      vec4 goods = textureLod(tRooms, vec2(.5 + clamp(fract(u.x + seed), .004, .996) * .5, .5 + (1. - u.y) * .25 + step(.5, fract(seed * 3.)) * .25), lod + .3);
      if (goods.a > .5) { c = goods.rgb; day = .8; lamp = .4; flame = 0.; }
    }
  }
  return c;
}
`;
const ROOM = /* glsl */ `
{
  float inside = texture2D(bumpMap, vMapUv).b;
  // The pane's own frame in metres, from how picture and place run across the screen.
  vec2 a = dFdx(vMapUv), b = dFdy(vMapUv);
  // (taken near the eye, not in the world: so far from its middle, single floats are too coarse for a pixel's step)
  vec3 pa = dFdx(-vViewPosition), pb = dFdy(-vViewPosition), n = normalize(cross(pa, pb));
  if (inside > .5) {
    float det = a.x * b.y - a.y * b.x; det = abs(det) < 1e-12 ? 1e-12 : det;
    vec3 T = (pa * b.y - pb * a.y) / det, B = (pb * a.x - pa * b.x) / det, look = -vViewPosition;
    float w = length(T) * .25, h = length(B) * .25, dist = length(look);
    vec2 cell = floor(vMapUv * 4.), q = vMapUv * 4. - cell;
    T = normalize(T); B = normalize(B);
    look /= dist;
    if (dot(n, look) > 0.) n = -n;
    vec3 mid = vPortW + (vec4(T * (.5 - q.x) * w + B * (.5 - q.y) * h, 0.) * viewMatrix).xyz;
    float seed = fract(sin(dot(floor(mid * .8 + .37), vec3(12.99, 78.23, 37.72))) * 4375.5), day, lamp, flame;
    bool shop = cell.x < 2.5;
    vec3 c = portRoom(vec3(q.x * w, q.y * h, 0.), vec3(dot(look, T), dot(look, B), max(.02, -dot(look, n))), w, h, seed, shop, clamp(log2((dist + 3.) * .34 / max(.3, -dot(look, n))), 0., 5.), day, lamp, flame);
    float on = .24 + uPortSun.z * (seed > .22 ? 1. : .12);
    diffuseColor.rgb = min(vec3(.9), c * day * 1.7);
    totalEmissiveRadiance = c * vec3(1., .55, .22) * lamp * on * 2.6 + vec3(1., .52, .18) * flame * (on + .25) * 2.2;
  }
}
`;
/** Pictures laid on the stone (windows, doors, cloth, leaves) take the same baked light. `thin`: the sun shines through from behind. */
export function underPortLight(mat: THREE.MeshStandardMaterial, light: PortLight, thin = 0) {
  const rooms = mat.userData.rooms ? { value: roomsTexture() } : null;
  mat.defines = { ...mat.defines, ...(thin ? { PORT_THIN: thin.toFixed(2) } : {}) };
  mat.onBeforeCompile = (s) => {
    lit(s, light);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'portLm = texture2D(tPortLight, vPortLm);\n#include <map_fragment>');
    if (rooms) {
      s.uniforms.tRooms = rooms;
      s.fragmentShader = s.fragmentShader
        .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + ROOM_PARS)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + ROOM);
    }
    // Cloth and leaves glow with the sun behind them.
    if (thin) s.fragmentShader = s.fragmentShader.replace('reflectedLight.directDiffuse *= portFarSun', /* glsl */ `
      #if NUM_DIR_LIGHTS > 0
      {
        float through = saturate(-dot(geometryNormal, directionalLights[0].direction));
        float open = 1.;
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          open = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias * 6., directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
        #endif
        vec3 dyed = material.diffuseColor;
        reflectedLight.directDiffuse += directionalLights[0].color * (through * .8 + .2) * open * PORT_THIN * RECIPROCAL_PI * dyed * mix(vec3(1.), dyed / max(.05, max(dyed.r, max(dyed.g, dyed.b))), .7);
      }
      #endif
      reflectedLight.directDiffuse *= portFarSun`);
  };
  mat.customProgramCacheKey = () => 'aurelle-lit' + thin + (rooms ? 'r' : '');
  if (rooms) mat.addEventListener('dispose', () => rooms.value.dispose());
  return mat;
}

/** The city's stone, wood, slate and metal. */
export function solidMaterial(light: PortLight, aniso: number, own: (t: THREE.Texture) => void) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, vertexColors: true });
  const u = { tPortCol: { value: specks(196, 182, 154, 128, true) as THREE.Texture }, tPortRel: { value: specks(128, 128, 220, 255) as THREE.Texture }, tPortNoise: { value: light.noise as THREE.Texture } };
  const ktx = compressedGltf.ktx2Loader!;
  for (const [key, url, srgb] of [['tPortCol', 'surfaces', true], ['tPortRel', 'relief', false]] as const) {
    ktx.loadAsync(`/assets/port/${url}.ktx2`).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = srgb ? aniso : Math.min(4, aniso);
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
      // (the card keeps them; the copy in memory can go)
      t.onUpdate = () => { for (const m of t.mipmaps!) (m as { data: unknown }).data = null; t.onUpdate = null; };
      t.needsUpdate = true;
      u[key].value.dispose();
      u[key].value = t;
      own(t);
    }).catch((e) => console.warn('[port] surfaces', e));
  }
  mat.userData.styleRim = 0.06;
  mat.onBeforeCompile = (s) => {
    lit(s, light);
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 tile; varying vec2 vTile; varying vec3 vPortN; flat varying float vLayer;')
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        // Far off, the ground under the paving is drawn coarser than the paving: pull the stones a little nearer so it can't show through.
        if (color.a * 255. > ${STREET - 0.5}) gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1. - .0006 - .0045 * smoothstep(120., 320., -mvPosition.z)), 1.);
        vTile = tile; vLayer = floor(color.a * 255. + .5); vPortN = objectNormal;
#ifdef USE_INSTANCING
        vPortN = mat3(instanceMatrix) * vPortN;
#endif
        vPortN = mat3(modelMatrix) * vPortN;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray tPortCol, tPortRel; uniform sampler2D tPortNoise; varying vec2 vTile; varying vec3 vPortN; flat varying float vLayer;\nfloat portWay(vec2 p, vec2 a, vec2 b) { vec2 e = b - a, q = p - a; return length(q - e * clamp(dot(q, e) / dot(e, e), 0., 1.)); }\nvec3 portN; float portRough, portMetal, portRelief;')
      .replace('#include <map_fragment>', SOLID_MAP)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = portRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = portMetal;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          // The surface's own frame from how its picture runs across the screen.
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), q1p = cross(q1, normal), q0p = cross(normal, q0);
          vec3 T = q1p * portDx.x + q0p * portDy.x, B = q1p * portDx.y + q0p * portDy.y;
          float det = max(dot(T, T), dot(B, B)), k = det == 0. ? 0. : inversesqrt(det);
          normal = normalize(T * (portN.x * k * portRelief) + B * (portN.y * k * portRelief) + normal * portN.z);
        }`);
  };
  mat.customProgramCacheKey = () => 'aurelle-solid';
  return mat;
}

const SOLID_MAP = /* glsl */ `
vec2 portDx, portDy;
{
  portLm = texture2D(tPortLight, vPortLm);
  float L = vLayer;
  vec3 w = vPortW, n = normalize(vPortN), tint = vColor.rgb;
  vec2 uv = vTile;
  bool street = L >= ${STREET}.; float rose = 1., trod = 0.;
  float dist = length(vViewPosition), flat_ = smoothstep(.72, .95, n.y), wall = 1. - smoothstep(.35, .7, abs(n.y));
  float ragged = texture2D(tPortNoise, w.xz * .16).r;
  if (street) {
    L -= ${STREET}.;
    // The paving's ragged edge: stones missing, grass and earth between.
    // The Exchange: bands of setts across the flags, and a sunwheel laid in two stones round the fountain.
    vec2 sq = w.xz - vec2(${PORT_ORIGIN[0]}., ${PORT_ORIGIN[1]}.);
    if (vTile.x > 60. && abs(sq.x - 6.) < 50. && abs(sq.y - 9.) < 31.) {
      // (and the ways everybody takes over it, worn pale and smooth)
      trod = smoothstep(2.6, .5, min(portWay(sq, vec2(-30., 34.), vec2(-24., -4.)), min(portWay(sq, vec2(-44., -8.), vec2(40., -9.5)), min(portWay(sq, vec2(-26., 26.), vec2(33., -14.)), portWay(sq, vec2(26., 46.), vec2(12., -10.))))));
      float R = length(sq), A = atan(sq.y, sq.x) * 2.546479, ray = abs(fract(A + .5) - .5) * R * .7854, spoke = mix(1.75, .12, smoothstep(8.3, 15.4, R));
      if (R > 16.6) { vec2 b = abs(fract((sq + vec2(1.65, 3.3)) / 9.9) - .5) * 9.9; if (max(b.x, b.y) > 4.6) L = ${LAYER.setts}.; }
      else if (R > 15.4 || (R > 7.6 && R < 8.3)) L = ${LAYER.setts}.;
      else if (R >= 8.3) { rose = ray < spoke ? .60 : 1.13; rose *= 1. - .5 * smoothstep(.05, .02, abs(ray - spoke)); }
    }
    if (vTile.y + (ragged - .5) * 1.9 < -.55) discard;
    // (the same grid as flags laid on anything else, so they join)
    uv = (w.xz - vec2(${PORT_ORIGIN[0]}., ${PORT_ORIGIN[1]}.)) / (L == ${LAYER.setts}. ? 2.7 : 3.3);
  }
  bool dressed = L == ${LAYER.dressed}., washed = L == ${LAYER.washed}.;
  if (washed) L = ${LAYER.rubble}.;
  if (dressed) { L = ${LAYER.plain}.; tint *= vec3(.80, .74, .63); }
  vec4 broad = texture2D(tPortNoise, w.xz * .013 + w.y * .009);
  vec4 fine = texture2D(tPortNoise, wall > .5 ? vec2(w.x * .72 + w.z * .69, w.y) * .11 : w.xz * .11);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  if (street) { float per = L == ${LAYER.setts}. ? 1. / 2.7 : 1. / 3.3; dx = dFdx(w.xz) * per; dy = dFdy(w.xz) * per; }
  float sky = portLm.r, chip = 0.;
  // Old plaster has let go in places and shows the rubble under it, most near the ground and where damp sits.
  if (L == ${LAYER.plaster}.) {
    float bare = fine.g * .55 + fine.a * .22 + broad.b * .45 - .06 * sky;
    chip = smoothstep(.70, .715, bare);
    if (chip > .5) { L = ${LAYER.rubble}.; uv *= 1.25; dx *= 1.25; dy *= 1.25; tint = mix(tint, vec3(.93, .86, .74), .6); }
    else tint *= 1. - .28 * smoothstep(.672, .70, bare);
  }
  portDx = dx; portDy = dy;
  vec4 c = textureGrad(tPortCol, vec3(uv, L), dx, dy), r = textureGrad(tPortRel, vec3(uv, L), dx, dy);
  float high = c.a, joint = 1. - smoothstep(.18, .5, high);
  bool stone = L <= 4. || L == 7. || L == 8. || dressed, wood = L == 5. || L == 6., slate = L == 3., metal = L == 10.;
  vec3 col = c.rgb * tint * rose;
  if (washed) {
    // Lime laid on year after year: thick in the hollows, worn to the stone at corners and near the ground.
    float worn = smoothstep(.56, .74, fine.g * .5 + broad.b * .35 + c.a * .28 + (1. - portLm.r) * .06);
    col = mix(mix(tint, vec3(dot(tint, vec3(.33))), .35) * (.74 + .34 * dot(c.rgb, vec3(.3, .59, .11))) * vec3(.90, .90, .90), c.rgb * vec3(1.1, 1.02, .9), worn * .85);
    chip = worn;
  }
  if (L <= 1. && !washed) col = mix(vec3(dot(col, vec3(.3, .59, .11))), col, .78) * vec3(1.26, 1.24, 1.22);
  if (wood) { float g_ = dot(col, vec3(.3, .59, .11)); col = mix(vec3(g_) * vec3(1.05, 1., .93), col, .55) * 1.55; }
  portRelief = slate ? 1.25 : L == 9. ? .7 : 1.1;
  portRough = r.b;
  portMetal = 0.;
  float lum = dot(c.rgb, vec3(.3, .59, .11));
  // No two walls the same: broad drifts of warm and grey, and the scan laid over itself once more, larger.
  col *= mix(vec3(.83, .82, .84), vec3(1.10, 1.08, 1.02), smoothstep(.25, .75, broad.r));
  if (stone) {
    float over = textureGrad(tPortCol, vec3(uv * .29 + .37, L), dx * .29, dy * .29).a;
    col *= .86 + .28 * over;
    col = mix(col, col * vec3(1.10, .98, .80), smoothstep(.5, .8, broad.g) * .55);
  }
  float grime = 0.;
  if (wall > .01) {
    // Rain runs down from sills and ledges: long thin tongues, darkest where the wall sees less sky above.
    float run = texture2D(tPortNoise, vec2((w.x + w.z) * .21, w.y * .018)).a * .6 + texture2D(tPortNoise, vec2((w.x - w.z) * .083, w.y * .011 + .3)).b * .5;
    grime = wall * smoothstep(.50, .78, run + (1. - sky) * .12) * (stone ? .55 : .34);
  }
  // Dirt settles where rain does not wash: under eaves, in corners, at the foot of a wall.
  grime = max(grime, (1. - smoothstep(.06, .52, sky + (fine.b - .5) * .25)) * (street ? .42 : .5));
  col *= mix(vec3(1.), slate ? vec3(.55, .56, .6) : vec3(.47, .42, .34), grime * (.55 + .45 * joint + .35 * (1. - lum)));
  // Edges and high faces of the stone are rubbed pale.
  if (stone && !street) col *= 1. + .13 * smoothstep(.62, .95, high) * (1. - grime);
  // Straw and hay: the plain stone's picture gives way to stalks, laid along the bale.
  if (L == ${LAYER.plain}. && abs(tint.g / tint.r - .65) < .07 && abs(tint.b / tint.r - .16) < .06) {
    float stalk = texture2D(tPortNoise, uv * vec2(.55, 7.3)).a * .55 + texture2D(tPortNoise, uv * vec2(1.3, 15.1) + .37).a * .45;
    col = tint * (.34 + 1.05 * smoothstep(.28, .74, stalk)) * mix(vec3(1.), vec3(.93, .97, .8), broad.r);
    portRough = .95;
  }
  float wet = uStyleWet;
  // Moss: on what faces the sky or the north, out of the joints first.
  if (stone || wood) {
    float north = wall * smoothstep(.2, .9, -n.z) * .7, seat = max(flat_ * (street ? .55 : 1.), north);
    float moss = seat * smoothstep(.50, .72, broad.b * .5 + fine.r * .4 + joint * .34 + (slate ? .02 : -.05) - .06 * high);
    moss *= smoothstep(.12, .4, sky) * (wood ? .5 : 1.);
    col = mix(col, vec3(.105, .125, .036) * (.55 + 1.1 * lum + .5 * fine.a), moss * .82);
    portRough = mix(portRough, .97, moss);
    // Lichen: pale rings and orange flecks on old slate and coping.
    vec4 speck_ = texture2D(tPortNoise, w.xz * .43 + w.y * .31);
    float spot = street ? 0. : smoothstep(.70, .76, speck_.b * .62 + speck_.a * .3 + fine.b * .22) * max(flat_, slate ? .8 : 0.) * smoothstep(.4, .8, sky);
    col = mix(col, broad.a > .5 ? vec3(.52, .47, .33) : vec3(.43, .31, .13), spot * .5);
  }
  if (metal) {
    float rust = smoothstep(.45, .75, fine.b * .5 + fine.a * .3 + (1. - lum) * .8);
    bool iron = max(tint.r, max(tint.g, tint.b)) < .12;
    col = tint * (.75 + .5 * lum);
    col = mix(col, iron ? vec3(.16, .065, .025) : vec3(.10, .24, .19), rust * (iron ? .7 : .4));
    portMetal = mix(iron ? .55 : .92, 0., rust);
    portRough = mix(iron ? .52 : .27, .85, rust);
  }
  float pool = 0., damp = 0., dip_ = 0.;
  if (street) {
    float side = abs(vTile.x), in_ = vTile.y;
    // Two centuries of cartwheels: polished lines either side of the middle, and a crown between.
    float way = smoothstep(2.4, 3., in_ + side), rut = (smoothstep(.34, .06, abs(side - .82)) + smoothstep(.34, .06, abs(side - 1.02)) * .6) * way;
    rut *= smoothstep(.2, .55, broad.r + fine.b * .2);
    rut = max(rut, trod * smoothstep(.25, .6, fine.b + .15));
    col = mix(col, col * vec3(1.16, 1.12, 1.04), rut * high * .9);
    portRough = mix(portRough, .46, rut * smoothstep(.35, .8, high) * .9);
    // Sand and dust packed in the joints, swept to the edges; damp and moss in the gutter.
    vec3 dust = vec3(.30, .262, .20) * (.75 + .5 * fine.a);
    col = mix(col, dust, clamp(joint * .5 + smoothstep(1.3, .1, in_) * smoothstep(.35, .7, fine.g) * .75 + smoothstep(.55, .95, broad.g + fine.r * .3) * .22, 0., .85) * (1. - rut * .7));
    float gutter = smoothstep(.95, .45, in_) * smoothstep(-.2, .25, in_);
    col *= 1. - .42 * gutter;
    portRelief *= 1. - .3 * rut;
    // Puddles lie where the stones have sunk: a few on a dry day, most of the street in the rain.
    float dip = broad.g * .46 + fine.r * .42 + .16 * gutter + .1 * rut;
    dip_ = dip;
    pool = smoothstep(.70, .735, dip + wet * .125 - high * .06) * smoothstep(.985, .998, n.y);
  }
  // The harbour's wall: weed to the tide line, black slime over it, then a white bloom of salt.
  float tide = w.y + 1.2 + (fine.g - .5) * .7;
  if (tide < 3. && !street) {
    float weed = smoothstep(.95, .35, tide), slime = smoothstep(1.55, .8, tide), salt = smoothstep(1.2, 1.6, tide) * smoothstep(2.9, 1.7, tide);
    col = mix(col, vec3(.50, .49, .45), salt * .42 * smoothstep(.4, .7, fine.a + fine.b * .3));
    col = mix(col, vec3(.05, .052, .035) * (.7 + lum), slime * .85);
    col = mix(col, vec3(.055, .085, .018) * (.5 + 1.6 * fine.a), weed * .9);
    portRough = mix(portRough, .34, max(slime * .8, weed * .6));
  }
  if (street) damp = smoothstep(.60, .71, dip_);
  // Rain darkens and glosses; standing water lies flat over everything.
  float soak = clamp(wet * mix(.55, 1., max(flat_, .25)) * smoothstep(.1, .45, sky) + max(pool * .8, damp * .5), 0., 1.);
  col *= 1. - soak * (metal ? .1 : .42);
  portRough = mix(portRough, wood ? .42 : .3, soak * .8);
  portRough = mix(portRough, .07, pool);
  portRelief *= 1. - .96 * pool;
  surfaceGloss = max(pool * .5, wet * soak * smoothstep(.75, .95, n.y) * .3 * smoothstep(.3, .8, high) * (.4 + fine.g));
  portAO = mix(1., r.a, .85) * mix(1., .72 + .28 * smoothstep(.1, .6, high), stone ? 1. : .5);
  // Relief fades before it can shimmer.
  portRelief *= 1. - .75 * smoothstep(30., 130., dist);
  portN = vec3(r.rg * 2. - 1., 0.); portN.z = sqrt(max(.05, 1. - dot(portN.xy, portN.xy)));
  diffuseColor.rgb = max(col, vec3(0.));
}
`;

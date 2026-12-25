import { waterMaterial } from '../../render/waterOptics';
import * as THREE from 'three';
import { SEA_SHEET } from '../port/coast';
import { coastShore } from '../coast/land';
import { worldHeightFn } from '../terrainHeight';
import { macroTexture, SEA_LEVEL, WORLD_X0, WORLD_Z0, GW, GH } from '../worldMap';
import { SKY } from '../../render/sky';
import { BREEZE, GUST_CHART, GUST_SIZE, GUST_SPAN } from '../../sail/breeze';
import { WAKES, WAKE_SPAN } from '../../sail/wake';
import { BASE_WAVES, STORM_WAVES, STORMS, cellGrown, SEA, waveHeight, type Wave } from './seaState';

// The Grand Ocean (docs/ART-DIRECTION.md §2, docs/design/boating.md §5–6): one
// radial grid that follows the camera, dense near and sparse to the horizon.
// Steep Gerstner waves (the same trains the ships float on: seaState.ts) grow
// with the wind, the sea's danger and storms; detail ripples run with the wind;
// light glows through the crests; whitecaps, wind streaks and shore foam;
// turquoise shallows to deep navy by the seabed depth; storm seas go dark and
// grey-green.

const RINGS = 84;
const SPOKES = 112;
const MAX_R = 32000;

/** (Kept for older imports: the everyday wave trains.) */
export const WAVES = BASE_WAVES;

function radialGeometry() {
  const pos: number[] = [0, 0, 0];
  const idx: number[] = [];
  // Radii grow geometrically: about 1.2 m spacing near the camera.
  const radius = (r: number) => (Math.pow(1.092, r) - 1) * 13;
  for (let r = 1; r <= RINGS; r++) {
    const rad = Math.min(MAX_R, radius(r));
    for (let s = 0; s < SPOKES; s++) {
      const a = (s / SPOKES) * Math.PI * 2;
      pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad);
    }
  }
  const ring = (r: number, s: number) => 1 + (r - 1) * SPOKES + (s % SPOKES);
  for (let s = 0; s < SPOKES; s++) idx.push(0, ring(1, s + 1), ring(1, s));
  for (let r = 1; r < RINGS; r++) {
    for (let s = 0; s < SPOKES; s++) {
      const a = ring(r, s), b = ring(r, s + 1), c = ring(r + 1, s), d = ring(r + 1, s + 1);
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** GLSL for a set of wave trains, scaled by `scale` (must match waveAt() in seaState.ts). */
function trainsGlsl(waves: Wave[], scale: string, tag: string) {
  return waves.map(([dx, dz, len, amp, q], i) => {
    const l = Math.hypot(dx, dz);
    const k = (2 * Math.PI) / len;
    return `{
        vec2 d = vec2(${(dx / l).toFixed(4)}, ${(dz / l).toFixed(4)});
        float k = ${k.toFixed(5)};
        float f = k * (dot(d, wp.xz) - ${Math.sqrt(9.8 / k).toFixed(4)} * uTime);
        float a = ${amp.toFixed(4)} * ${scale} * calm;
        float cs = cos(f), sn = sin(f);
        disp.xz += d * a * ${q.toFixed(3)} * cs;
        disp.y += a * sn;
        nrm.xz -= d * k * a * cs;
        nrm.y -= ${q.toFixed(3)} * k * a * sn;
      } // ${tag}${i}`;
  }).join('\n');
}

/**
 * Port Aurelle's harbour, basin and chalk bay, charted at a few metres where the
 * macro map has 60 m cells: R = seabed height, -14..+6 m.
 */
const BED0 = -14, BEDS = 20;
let harbourChart: THREE.DataTexture | null = null;
function harbourSheet() {
  if (harbourChart) return harbourChart;
  const { x, z, w, h, step } = SEA_SHEET, nx = Math.round(w / step), nz = Math.round(h / step);
  const data = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const y = worldHeightFn(x + (i + 0.5) * step, z + (j + 0.5) * step);
    data[j * nx + i] = Math.max(0, Math.min(255, Math.round(((y - BED0) / BEDS) * 255)));
  }
  harbourChart = new THREE.DataTexture(data, nx, nz, THREE.RedFormat);
  harbourChart.magFilter = harbourChart.minFilter = THREE.LinearFilter;
  harbourChart.unpackAlignment = 1;
  harbourChart.needsUpdate = true;
  return harbourChart;
}

/** The Drowned Coast's shallows, on the same scale. West of the city's sheet and a little under it. */
const COAST_SHEET = { x: 2440, z: -1060, w: 1264, h: 1824, step: 8 };
let coastChart: THREE.DataTexture | null = null;
function coastSheet() {
  if (coastChart) return coastChart;
  const { x, z, w, h, step } = COAST_SHEET, nx = Math.round(w / step), nz = Math.round(h / step);
  const data = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const px = x + (i + 0.5) * step, pz = z + (j + 0.5) * step;
    const y = pz < 640 && coastShore(px, pz).d > 34 ? 6 : worldHeightFn(px, pz);
    data[j * nx + i] = Math.max(0, Math.min(255, Math.round(((y - BED0) / BEDS) * 255)));
  }
  coastChart = new THREE.DataTexture(data, nx, nz, THREE.RedFormat);
  coastChart.magFilter = coastChart.minFilter = THREE.LinearFilter;
  coastChart.unpackAlignment = 1;
  coastChart.needsUpdate = true;
  return coastChart;
}

/** The puffs of wind, as the boats feel them (sail/breeze.ts). */
function gustSheet() {
  const t = new THREE.DataTexture(new Uint8Array(GUST_CHART), GUST_SIZE, GUST_SIZE, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

export class Ocean {
  readonly mesh: THREE.Mesh;
  private uniforms = {
    uTime: { value: 0 },
    uCenter: { value: new THREE.Vector2() },
    tMacro: { value: null as THREE.Texture | null },
    uWorld: { value: new THREE.Vector4(WORLD_X0, WORLD_Z0, GW, GH) },
    tHarbour: { value: null as THREE.Texture | null },
    uHarbour: { value: new THREE.Vector4(SEA_SHEET.x, SEA_SHEET.z, SEA_SHEET.w, SEA_SHEET.h) },
    tCoast: { value: null as THREE.Texture | null },
    uCoast: { value: new THREE.Vector4(COAST_SHEET.x, COAST_SHEET.z, COAST_SHEET.w, COAST_SHEET.h) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSky: { value: SKY.zenith.clone() },
    uHorizon: { value: SKY.horizon.clone() },
    uAmp: { value: 1 },
    uStorm: { value: 0 },
    uHeight: { value: 1 },
    uWind: { value: new THREE.Vector3(1, 0, 0.4) },
    tGust: { value: gustSheet() as THREE.Texture },
    uGust: { value: new THREE.Vector2() },
    tWake: { value: WAKES.texture as THREE.Texture },
    uWake: { value: WAKES.centre },
    uDim: { value: 0 },
    uNight: { value: 0 },
    uMurk: { value: 0 }, uMurkTint: { value: new THREE.Color() },
    // The storms over the water: where, how wide, how strong; and which way they're going.
    uCells: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
    uCellWay: { value: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] },
  };

  constructor(scene: THREE.Scene, sunDir: THREE.Vector3) {
    this.uniforms.tMacro.value = macroTexture();
    this.uniforms.tHarbour.value = harbourSheet();
    this.uniforms.tCoast.value = coastSheet();
    this.uniforms.uSunDir.value = sunDir; // follows the world clock
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        uniform float uTime, uAmp, uStorm; uniform vec2 uCenter;
        varying vec3 vW; varying vec3 vN; varying float vCalm; varying float vCrest;
        void main() {
          vec3 wp = vec3(position.x + uCenter.x, ${SEA_LEVEL.toFixed(2)}, position.z + uCenter.y);
          float dist = length(position.xz);
          // Waves calm toward the horizon (the grid there is too coarse to carry them).
          float calm = 1.0 - smoothstep(260.0, 1500.0, dist);
          vec3 disp = vec3(0.0);
          vec3 nrm = vec3(0.0, 1.0, 0.0);
          ${trainsGlsl(BASE_WAVES, 'uAmp', 'base')}
          ${trainsGlsl(STORM_WAVES, 'uStorm', 'storm')}
          wp += disp;
          vW = wp; vCalm = calm;
          vN = normalize(nrm);
          // How far up its crest this point is (0 trough .. 1 peak), for foam and glow.
          vCrest = disp.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMacro, tHarbour, tCoast; uniform vec4 uWorld, uHarbour, uCoast; uniform vec3 uSunDir, uSky, uHorizon, uWind;
        uniform sampler2D tGust, tWake; uniform vec2 uGust, uWake;
        uniform float uTime, uDim, uAmp, uStorm, uHeight, uNight, uMurk; uniform vec3 uMurkTint; uniform vec4 uCells[3]; uniform vec2 uCellWay[3];
        varying vec3 vW; varying vec3 vN; varying float vCalm; varying float vCrest;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p) { return vnoise(p) * 0.5 + vnoise(p * 2.03 + 7.1) * 0.3 + vnoise(p * 4.1 - 3.3) * 0.2; }
        /** Slope of a scrolling noise field (a cheap ripple normal). */
        vec2 ripple(vec2 p) {
          float e = 0.12;
          float c = fbm(p), x = fbm(p + vec2(e, 0.0)), z = fbm(p + vec2(0.0, e));
          return vec2(x - c, z - c) / e;
        }
        void main() {
          // Seabed depth from the macro map (bilinear over 60 m cells).
          vec2 gc = (vW.xz - uWorld.xy) / 60.0 - 0.5;
          vec2 i0 = floor(gc), f = fract(gc);
          float e00 = texture2D(tMacro, (i0 + 0.5) / uWorld.zw).b, e10 = texture2D(tMacro, (i0 + vec2(1.5, 0.5)) / uWorld.zw).b;
          float e01 = texture2D(tMacro, (i0 + vec2(0.5, 1.5)) / uWorld.zw).b, e11 = texture2D(tMacro, (i0 + 1.5) / uWorld.zw).b;
          float elev = -80.0 + mix(mix(e00, e10, f.x), mix(e01, e11, f.x), f.y) * 800.0;
          // So has the drowned coast.
          vec2 cuv = (vW.xz - uCoast.xy) / uCoast.zw;
          vec2 cin = min(cuv, 1.0 - cuv) * uCoast.zw;
          float coast = smoothstep(0.0, 60.0, min(cin.x, cin.y));
          if (coast > 0.0) elev = mix(elev, ${BED0.toFixed(1)} + texture2D(tCoast, cuv).r * ${BEDS.toFixed(1)}, coast);
          // Port Aurelle's waters have a finer chart (its quays hide whatever runs under the land).
          vec2 huv = (vW.xz - uHarbour.xy) / uHarbour.zw;
          vec2 hin = min(huv, 1.0 - huv) * uHarbour.zw;
          float charted = smoothstep(0.0, 60.0, min(hin.x, hin.y));
          if (charted > 0.0) {
            float bed = ${BED0.toFixed(1)} + texture2D(tHarbour, huv).r * ${BEDS.toFixed(1)};
            if (bed < -13.5) bed = min(bed, elev);
            elev = mix(elev, bed, charted);
          }
          charted = max(charted, coast);
          // Only where the map has sea: inland hollows and river beds stay dry.
          if (elev > mix(${(SEA_LEVEL + 1.4).toFixed(2)}, 5.5, charted)) discard;
          float depth = max(0.0, ${SEA_LEVEL.toFixed(2)} - elev);
          float viewDist = length(cameraPosition - vW);
          vec2 wind = normalize(uWind.xz);
          float windS = uWind.y;

          // ---- normal: the waves plus detail ripples that run with the wind ----
          float near = 1.0 - smoothstep(60.0, 420.0, viewDist);
          vec2 r1 = ripple(vW.xz * 0.22 + wind * uTime * 0.55);
          vec2 r2 = ripple(vW.xz * 0.9 - vec2(-wind.y, wind.x) * uTime * 0.7 + wind * uTime * 0.9);
          vec2 slope = (r1 * 0.22 + r2 * 0.1) * (0.5 + windS * 0.9 + uStorm * 0.8) * (0.35 + 0.65 * near);
          // A puff ruffles the water it stands on: a dark patch with a fine, quick chop, coming down the wind.
          float puff = texture2D(tGust, (vW.xz - uGust) / ${GUST_SPAN.toFixed(1)}).r * (1.0 - smoothstep(500.0, 1300.0, viewDist));
          // Under a storm the water's black and lashed; the gust front runs out ahead of it as a dark, torn line.
          float under = 0.0, front = 0.0;
          for (int i = 0; i < 3; i++) if (uCells[i].w > 0.01) {
            vec2 to = vW.xz - uCells[i].xy; float q = length(to) / uCells[i].z;
            if (q > 2.0) continue;
            under = max(under, uCells[i].w * (1.0 - smoothstep(0.75, 1.65, q)));
            float edge = 1.28 + (texture2D(tGust, vW.xz / 900.0).r - 0.5) * 0.16;
            front = max(front, uCells[i].w * smoothstep(edge + 0.05, edge - 0.02, q) * smoothstep(0.86, 1.05, q) * smoothstep(-0.2, 0.6, dot(to, uCellWay[i]) / max(1.0, length(to))));
          }
          puff = max(puff, front);
          slope *= 0.72 + puff * 1.15;
          if (puff > 0.02 && viewDist < 160.0) slope += ripple(vW.xz * 2.6 + wind * uTime * 2.6) * 0.13 * puff * (1.0 - smoothstep(40.0, 160.0, viewDist));
          // Boats' wakes: slick, churned water astern, and the two crests spreading from the bow.
          vec2 wk = vec2(0.0);
          float wakeNear = 1.0 - smoothstep(${(WAKE_SPAN * 0.36).toFixed(1)}, ${(WAKE_SPAN * 0.46).toFixed(1)}, max(abs(vW.x - uWake.x), abs(vW.z - uWake.y)));
          if (wakeNear > 0.0) {
            vec2 wuv = vW.xz / ${WAKE_SPAN.toFixed(3)};
            wk = texture2D(tWake, wuv).rg * wakeNear;
            float wx = texture2D(tWake, wuv + vec2(0.006, 0.0)).g - texture2D(tWake, wuv - vec2(0.006, 0.0)).g;
            float wz = texture2D(tWake, wuv + vec2(0.0, 0.006)).g - texture2D(tWake, wuv - vec2(0.0, 0.006)).g;
            slope = slope * (1.0 - 0.55 * wk.r) - vec2(wx, wz) * 0.75 * wakeNear;
          }
          vec3 N = normalize(vN + vec3(slope.x, 0.0, slope.y));
          vec3 V = normalize(cameraPosition - vW);
          float NdV = max(dot(N, V), 0.0);

          // ---- body colour: turquoise shallows, teal, deep navy; storms go grey-green ----
          vec3 shallow = vec3(0.06, 0.5, 0.52), mid = vec3(0.018, 0.26, 0.4), deep = vec3(0.007, 0.07, 0.18);
          // Off Port Aurelle the bed is pale chalk and weed: green glass over the
          // shallows of the basin, a cool slate blue in the dredged harbour.
          vec2 hq = (vW.xz - uHarbour.xy) / uHarbour.zw;
          float home = max(coast, smoothstep(0.0, 0.12, min(min(hq.x, hq.y), min(1.0 - hq.x, 1.0 - hq.y))));
          shallow = mix(shallow, vec3(0.022, 0.125, 0.105), home); mid = mix(mid, vec3(0.009, 0.07, 0.078), home); deep = mix(deep, vec3(0.01, 0.058, 0.076), home);
          // Old Aurelle lies under a sheltered yard of clear green water, where nothing breaks.
          float town = 1.0 - smoothstep(0.72, 1.12, length((vW.xz - vec2(2668.0, 228.0)) / vec2(186.0, 166.0)));
          shallow = mix(shallow, vec3(0.035, 0.235, 0.205), town);
          vec3 water = mix(shallow, mid, smoothstep(0.6, 4.5, depth));
          water = mix(water, deep, smoothstep(3.6, 9.0, depth) * home);
          water = mix(water, deep, smoothstep(4.5, 34.0, depth));
          water = mix(water, deep * 1.1, smoothstep(40.0, 600.0, viewDist) * 0.5);
          water = mix(water, vec3(0.06, 0.14, 0.15), uStorm * 0.55);
          // Light through the crests: thin water on a wave's face glows green-blue.
          float crestN = clamp(vCrest / max(0.15, uHeight * 0.5), 0.0, 1.0);
          float back = pow(clamp(dot(V, -uSunDir) * 0.5 + 0.5, 0.0, 1.0), 2.0);
          float sss = crestN * (0.35 + back * 0.65) * (1.0 - uDim * 0.8) * smoothstep(-0.05, 0.15, uSunDir.y);
          water += vec3(0.03, 0.36, 0.32) * sss * 0.35;
          // Shallow water shows a little of the bright sand beneath.
          water = mix(water, vec3(0.5, 0.62, 0.5), smoothstep(1.2, 0.2, depth) * 0.25 * (1.0 - 0.7 * town));
          // The water's own colour is daylight in it: at night it goes dark, lit only by the sky it mirrors.
          water *= mix(1.0, 0.14, uNight);

          // ---- reflection: Fresnel to the sky, a horizon haze ----
          vec3 R = reflect(-V, N);
          vec3 sky = mix(uHorizon * 0.92, uSky, smoothstep(-0.02, 0.4, R.y));
          sky = mix(sky, vec3(0.32, 0.36, 0.38), uStorm * 0.6);
          float fres = 0.02 + 0.98 * pow(1.0 - NdV, 5.0);
          vec3 col = mix(water, sky, clamp(fres * 0.85, 0.0, 0.92));
          // Sun glitter: tighter on calm water, broad and broken in wind.
          vec3 H = normalize(uSunDir + V);
          float shine = mix(900.0, 160.0, clamp(windS + uStorm, 0.0, 1.0));
          float sunUp = smoothstep(-0.05, 0.12, uSunDir.y);
          col += vec3(1.0, 0.92, 0.78) * pow(max(dot(N, H), 0.0), shine) * (shine / 220.0) * 1.6 * sunUp * (1.0 - uDim) * (1.0 - uStorm * 0.8);
          // Sunset: a warm path across the water.
          col += vec3(1.0, 0.5, 0.2) * pow(max(dot(N, H), 0.0), 40.0) * 0.12 * smoothstep(0.25, 0.02, uSunDir.y) * sunUp;
          col *= 1.0 - uDim * 0.38;
          col *= 1.0 - puff * 0.34 * (1.0 - uStorm);
          col = mix(col, mix(vec3(0.028, 0.05, 0.06), vec3(0.16, 0.19, 0.2), clamp(fres, 0.0, 1.0)) * mix(1.0, 0.2, uNight), under * 0.62 * (1.0 - uStorm * 0.5));
          col += vec3(0.02, 0.09, 0.085) * wk.r * (1.0 - uNight * 0.85);

          // ---- foam ----
          float fn = fbm(vW.xz * 0.45 + wind * uTime * 0.3);
          float fn2 = vnoise(vW.xz * 1.6 - uTime * 0.5);
          // Whitecaps on the crests: more as the waves grow and in storms.
          float capsAt = mix(0.78, 0.45, clamp((uHeight - 0.8) / 4.0 + uStorm * 0.5, 0.0, 1.0));
          float rough = clamp((uHeight - 0.9) / 3.5 + uStorm * 0.6, 0.0, 1.0);
          float caps = smoothstep(capsAt, capsAt + 0.14, crestN) * smoothstep(0.5, 0.75, fn * 0.7 + fn2 * 0.5) * (0.35 + 0.65 * rough);
          // Thin streaks blown along the wind, only in rough weather.
          vec2 along = vec2(dot(vW.xz, wind), dot(vW.xz, vec2(-wind.y, wind.x)));
          float streak = smoothstep(0.8, 0.92, vnoise(vec2(along.x * 0.025 - uTime * 0.6, along.y * 1.3))) * smoothstep(0.35, 1.0, rough) * 0.45 * near;
          // Shore foam: bands that roll in over the shallows and break.
          float bands = smoothstep(0.55, 0.95, sin(depth * 5.0 - uTime * 1.6 + fn * 3.0) * 0.5 + 0.5);
          float shore = smoothstep(1.4, 0.05, depth) * (0.45 + bands * 0.55) * smoothstep(0.2, 0.45, fn + 0.12) * (1.0 - 0.93 * town);
          // Churned foam breaks up as it ages; the bow's crests carry a thin white lip.
          float churned = 0.0, lip = 0.0;
          if (wk.r + wk.g > 0.01) {
            // (Lace: thin joined threads round open holes, not blobs.)
            vec2 q = vW.xz + vec2(vnoise(vW.xz * 1.7 + uTime * 0.2), vnoise(vW.xz * 1.7 - uTime * 0.17 + 9.0)) * 0.5;
            float web = max(1.0 - abs(vnoise(q * 2.1) * 2.0 - 1.0) * 1.5, 1.0 - abs(vnoise(q * 4.7 + 3.7) * 2.0 - 1.0) * 1.7);
            float fizz = vnoise(vW.xz * 11.0 + uTime * 0.3);
            churned = smoothstep(0.98 - wk.r * 0.95, 1.2 - wk.r * 0.75, web * 0.8 + fizz * 0.3) * smoothstep(0.02, 0.45, wk.r) * (0.5 + 0.5 * wk.r);
            lip = smoothstep(0.62, 1.0, wk.g * (0.3 + web * 0.65 + fizz * 0.35)) * 0.62;
          }
          float torn = front * smoothstep(0.62, 0.86, vnoise(vec2(along.x * 0.09 - uTime * 0.9, along.y * 0.5)) * 0.65 + fn2 * 0.4) * (1.0 - smoothstep(700.0, 1500.0, viewDist));
          float foam = clamp(torn * 0.7 + caps * 0.85 + streak + shore * 0.75 + churned * 0.92 + lip, 0.0, 1.0) * mix(1.0, 0.5, smoothstep(300.0, 1500.0, viewDist));
          col = mix(col, vec3(0.94, 0.97, 1.0) * (1.0 - uDim * 0.4), foam);

          // Far water fades into the horizon haze.
          col = mix(col, uHorizon * (1.0 - uDim * 0.4), smoothstep(900.0, 9000.0, viewDist) * 0.55);
          // Rain and fog close in over the water as they do over the land (render/post.ts).
          float murk = 1.0 - exp(-viewDist * uMurk);
          col = mix(col, uMurkTint, murk);
          // Shallow water is clear enough to see the sand beneath.
          float alpha = mix(0.6, 0.97, smoothstep(0.3, 3.5, depth));
          alpha = max(alpha - 0.1 * town, max(foam, murk));
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(radialGeometry(), waterMaterial(mat));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.name = 'ocean';
    scene.add(this.mesh);
  }

  /** Weather and time: sky reflection colours, overcast dimming (wave height comes from seaState). */
  setConditions(wind: number, zenith: THREE.Color, horizon: THREE.Color, overcast: number, night: number) {
    this.uniforms.uSky.value.copy(zenith);
    this.uniforms.uHorizon.value.copy(horizon);
    this.uniforms.uDim.value = Math.min(1, overcast * 0.7 + night * 0.6);
    this.uniforms.uNight.value = night;
    void wind;
  }

  /** How thick the air is over the water (per metre), and its colour. */
  setMurk(k: number, tint: THREE.Color) { this.uniforms.uMurk.value = k; this.uniforms.uMurkTint.value.copy(tint); }

  update(dt: number, camera: THREE.Vector3) {
    void dt;
    // The sea's own clock (seaState.updateSea advances it) drives the waves.
    this.uniforms.uTime.value = SEA.t;
    this.uniforms.uAmp.value = SEA.amp;
    this.uniforms.uStorm.value = SEA.storm;
    this.uniforms.uHeight.value = waveHeight();
    this.uniforms.uGust.value.set(BREEZE.x, BREEZE.z);
    for (let i = 0, k = 0; k < 3; k++) {
      while (STORMS[i]?.kind === 'fog') i++;
      const c = STORMS[i++], at = this.uniforms.uCells.value[k];
      if (!c) { at.w = 0; continue; }
      const v = Math.hypot(c.vx, c.vz) || 1;
      at.set(c.x, c.z, c.r, cellGrown(c) * Math.min(1, 0.35 + c.power * 0.75)); this.uniforms.uCellWay.value[k].set(c.vx / v, c.vz / v);
    }
    this.uniforms.uWind.value.set(SEA.windDir.x, SEA.wind, SEA.windDir.y);
    // Follow the camera, snapped so the grid doesn't swim.
    this.uniforms.uCenter.value.set(Math.round(camera.x / 2) * 2, Math.round(camera.z / 2) * 2);
  }

  setVisible(v: boolean) {
    this.mesh.visible = v;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

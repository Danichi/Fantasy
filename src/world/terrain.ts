import { darkGround } from './dark/ground';
import { darkHeightAt, darkTileData, darkTiles, darkWaterAt, SUNK } from './dark/landform';
import { trackGL, trackUniforms } from './glen/tracks';
import { landscapeWaterAt } from './landscape/layout';
import { strataGL } from './landscape/geology';
import { groundLayers, groundGL, simpleGround } from './groundLayers';
import { apronGL, surveyMap, fieldNight, fieldMap, fieldTime, countryGL } from './glen/fields';
import { markClimbable } from '../player/traversalSurfaces';
import * as THREE from 'three';
import { MEADOW_FIELD_GLSL } from '../render/palette';
import { GROUND_ORDER } from '../render/view';
import { LATTICE_GLSL, worldNoise } from '../render/noise';
import { paintedGround } from '../render/painted';
import type RAPIER from '@dimforge/rapier3d-compat';
import { fbm } from '../core/math';
import { physics } from '../physics/physics';
import { FLOWER_GLSL } from './flowerNoise';

// ---------------------------------------------------------------------------
// Terrain rendering for the whole continent (heights live in terrainHeight.ts).
// Elder Glen, the authored start (about 1 km square, +z = south):
//   town      ElderGlen, a fortified farming village that feeds Cresha
//   roads     south into the crop belt, north to the crypt, east over the river
//             and onward along the King's Road to Port Aurelle
//   river     winds north-south east of town
//   forest    covers the west; broad farm country fills the south
//   beyond     the continent from the painted world map (worldMap.ts), with
//             Port Aurelle on the coast over 4 km to the north-east
// ---------------------------------------------------------------------------
export * from './terrainHeight';
import { buildRoadTexture, buildRoadTextureWest, ROAD_RECT, ROAD_RECT_W } from './roadNetwork';
import { CAP_CENTER, CAP_RX, CAP_RZ } from './capitalCity';
import { PORT_CIRCLE } from './portCity';
import { CHALK_CLIFFS, chalkInland, inChalkBay } from './port/coast';
import { livingHeightAt, setDarkGround, splatAt, WORLD_SIZE, TILE, TILE_SEG, TILE_N, tileData, tileKey, hasTile, putTile, worldHeightFn } from './terrainHeight';
import { macroTexture, paintedMapTexture, macroCells, WORLD_X0, WORLD_Z0, WORLD_W, WORLD_H, GW, GH, SEA_LEVEL } from './worldMap';
// ---- rendering ----------------------------------------------------------------
function buildSplatTexture() {
  const N = 1024;
  const data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N - 0.5) * WORLD_SIZE;
      const z = ((j + 0.5) / N - 0.5) * WORLD_SIZE;
      const [s, d, g] = splatAt(x, z);
      const k = (j * N + i) * 4;
      data[k] = s * 255;
      data[k + 1] = d * 255;
      data[k + 2] = g * 255;
      data[k + 3] = fbm(x * 0.02 + 40, z * 0.02 - 11, 3) * 255; // macro variation
    }
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Shared wetness uniform for every terrain material (weather). */
const WET = { value: 0 };

let roadTex: THREE.DataTexture | null = null;
const roadTexture = () => (roadTex ??= buildRoadTexture());
let roadTexW: THREE.DataTexture | null = null;
const roadTextureW = () => (roadTexW ??= buildRoadTextureWest());

/**
 * What the shader costs is the frame: the ground is most of the picture. So the
 * order in it matters. Where the country's own paint (glen/fields.ts) covers the
 * ground whole, none of the older layers under it are worked out; fine grain is
 * only read near; noise comes from a texture; and holes are cut (`discard`, which
 * keeps a graphics card from skipping hidden ground) only in the few tiles that
 * have one. `hole`: 'village' for tiles the finer village grid lies in, 'tiles'
 * for the far mesh, which gives way to the streamed tiles.
 */
function terrainMaterial(renderer: THREE.WebGLRenderer, splat: THREE.DataTexture, layers: ReturnType<typeof groundLayers>, hole: 'none' | 'village' | 'tiles' = 'none') {
  // Painted ground (docs/ART-DIRECTION.md §3): each macro relief class has its
  // own painted palette (meadow, forest floor, rock strata, snow, dunes, mesa,
  // marsh, ash, lava, seabed), blended organically between 60 m cells and
  // tinted toward the hues of the painted world map. Elder Glen's authored
  // splat (cobbles, dirt lanes) lies on top near the origin. No normal maps:
  // the stylised lighting does the rest.
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  mat.userData.styleSoftness = 0;
  mat.defines = { ...mat.defines, GROUND_NOISE: 1, ...(hole === 'none' ? {} : { VILLAGE_HOLE: 1 }), ...(hole === 'tiles' ? { TILE_HOLE: 1 } : {}) };
  // The painted ground kit: cobbles and packed dirt for streets and roads, turf
  // under the meadows and a rock face for cliffs.
  const litter = paintedGround('forest_floor', 3.4, aniso);
  const aggregate = new THREE.TextureLoader().load('/assets/kings-road/aggregate.webp');
  aggregate.wrapS=aggregate.wrapT=THREE.RepeatWrapping;
  aggregate.anisotropy=aniso;
  const uniforms = {
    tAggregate: { value: aggregate },
    ...trackUniforms, tSplat: { value: splat }, tCountry: fieldMap, tSurvey: surveyMap, countryNight: fieldNight, countryTime: fieldTime,
    uSize: { value: WORLD_SIZE },
    tNoise: { value: worldNoise() },
    tSurfaces: layers.uniform,
    tLitter: { value: litter.map },
    uLitterS: { value: litter.scale },
    uLitterMean: { value: litter.mean },
    uCobbleS: { value: new THREE.Vector2().setScalar(1 / 2.4) },
    uDirtS: { value: new THREE.Vector2().setScalar(1 / 3.2) },
    uTurfS: { value: new THREE.Vector2().setScalar(1 / 2.6) },
    uCliffS: { value: new THREE.Vector2().setScalar(1 / 5) },
    uTurfMean: { value: .13 },
    uCliffMean: { value: .22 },
    tMacro: { value: macroTexture() },
    tMap: { value: paintedMapTexture() },
    uWorld: { value: new THREE.Vector4(WORLD_X0, WORLD_Z0, WORLD_W, WORLD_H) },
    uGrid: { value: new THREE.Vector2(GW, GH) },
    tTileCoverage: { value: null as THREE.Texture | null },
    uTileRect: { value: new THREE.Vector4() },
    uWet: WET,
    tRoads: { value: roadTexture() },
    uRoadRect: { value: new THREE.Vector4(ROAD_RECT.x0, ROAD_RECT.z0, ROAD_RECT.w, ROAD_RECT.h) },
    tRoadsW: { value: roadTextureW() },
    uRoadRectW: { value: new THREE.Vector4(ROAD_RECT_W.x0, ROAD_RECT_W.z0, ROAD_RECT_W.w, ROAD_RECT_W.h) },
    uCap: { value: new THREE.Vector4(CAP_CENTER[0], CAP_CENTER[1], CAP_RX, CAP_RZ) },
    uPort: { value: new THREE.Vector4(PORT_CIRCLE.x, PORT_CIRCLE.z, PORT_CIRCLE.r, CHALK_CLIFFS[0][1]) },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vWPos;
attribute float flooded; varying float vFlooded; varying vec3 vWN;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vFlooded=flooded; vWN = normal;`);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWPos;
        varying float vFlooded; varying vec3 vWN;
        uniform float countryTime, countryNight;
        vec2 gritNormal=vec2(0.);
        float roadGloss=0.;
        ${trackGL}
        uniform sampler2D tSurvey;
        float drainage=.45;
        float cutChalk=0.;
        float poolFilm=0.;
        float coastBed=0.;
        vec3 stoneNormal=vec3(0.);
        uniform sampler2D tNoise;
        vec3 posDx, posDy;
        float groundLod;
        #define READ(t, p, k) textureGrad(t, p, posDx.xz * (k), posDy.xz * (k))
        ${LATTICE_GLSL}
        ${apronGL}
        ${groundGL}
        ${strataGL}
        uniform sampler2D tAggregate, tSplat, tMacro, tMap, tRoads, tRoadsW, tLitter;
        uniform vec2 uCobbleS, uDirtS, uTurfS, uCliffS, uLitterS;
        uniform float uTurfMean, uCliffMean, uLitterMean;
        // Painted leaf litter for the forest floor (1 = none), set before the biomes are coloured.
        vec3 forestLitter = vec3(1.0);
        uniform vec4 uRoadRect, uRoadRectW, uPort, uCap;
        uniform float uSize;
        uniform vec4 uWorld;
        uniform vec2 uGrid;
        #ifdef TILE_HOLE
        uniform sampler2D tTileCoverage;
        uniform vec4 uTileRect;
        #endif
        uniform float uWet;
        vec3 terrainGlow = vec3(0.0);
        ${MEADOW_FIELD_GLSL.replace(/texture2D\((noiseTex, .*?)\)\./g, 'textureLod($1, 0.).')}
        ${FLOWER_GLSL}
        // Rock strata shared by mountains, cliffs and mesas.
        vec3 strata(vec3 a, vec3 b, float y, vec4 fN, vec4 pN, float dist) {
          float band = sin(y * 0.33 + fN.g * 2.5 + pN.r * 6.0) * 0.5 + 0.5;
          band = mix(band, 0.5, smoothstep(60.0, 260.0, dist));
          return mix(a, b, smoothstep(0.3, 0.7, band)) * mix(0.92, 1.06, fN.b);
        }
        // Painted ground albedo for one macro relief class.
        vec3 reliefColor(int id, vec4 pN, vec4 fN, float dist, vec3 gNear, vec3 gFar) {
          if (id <= 1) return mix(vec3(0.42, 0.4, 0.3), vec3(0.3, 0.36, 0.33), pN.g);                // seabed
          if (id == 2) {                                                                           // beach
            // Sand at the waterline, meadow a few metres up (beaches don't climb hills).
            vec3 sand = mix(vec3(0.72, 0.6, 0.38), vec3(0.8, 0.68, 0.45), fN.r);
            vec3 mead = mix(gNear, gFar, smoothstep(10.0, 70.0, dist)) * mix(0.92, 1.06, fN.b);
            return mix(sand, mead, smoothstep(${(SEA_LEVEL + 1.5).toFixed(2)}, ${(SEA_LEVEL + 4.0).toFixed(2)}, vWPos.y + (fN.g - 0.5) * 1.5));
          }
          if (id == 3 || id == 12) return mix(gNear, gFar, smoothstep(10.0, 70.0, dist)) * mix(0.92, 1.06, fN.b); // meadow, lake shore
          if (id == 4) {                                                                           // forest floor
            vec3 f = mix(vec3(0.07, 0.13, 0.05), vec3(0.12, 0.17, 0.06), pN.r);
            return mix(f, vec3(0.2, 0.16, 0.09), smoothstep(0.6, 0.8, fN.g) * 0.5) * forestLitter;
          }
          if (id == 5) return strata(vec3(0.3, 0.29, 0.28), vec3(0.46, 0.44, 0.41), vWPos.y, fN, pN, dist);
          if (id == 6) return mix(vec3(0.8, 0.85, 0.93), vec3(0.93, 0.95, 0.99), fN.r);             // snow
          if (id == 7) {                                                                           // dunes
            float ripple = sin((vWPos.x * 0.8 + vWPos.z * 0.35) * 1.4 + fN.g * 3.0) * 0.5 + 0.5;
            return mix(vec3(0.76, 0.5, 0.22), vec3(0.88, 0.64, 0.32), ripple * 0.5 + pN.r * 0.5);
          }
          if (id == 8) return strata(vec3(0.46, 0.2, 0.1), vec3(0.66, 0.36, 0.18), vWPos.y * 1.4, fN, pN, dist); // mesa
          if (id == 9) return mix(vec3(0.13, 0.17, 0.08), vec3(0.2, 0.2, 0.1), pN.g);               // marsh
          if (id == 10) {                                                                          // lava field
            float crack = smoothstep(0.47, 0.5, fN.r) * (1.0 - smoothstep(0.5, 0.53, fN.r));
            terrainGlow += vec3(1.0, 0.32, 0.05) * crack * 2.5;
            return mix(vec3(0.07, 0.05, 0.05), vec3(0.16, 0.08, 0.06), pN.r);
          }
          return mix(vec3(0.1, 0.09, 0.09), vec3(0.2, 0.17, 0.16), pN.r);                            // ash / volcanic rock
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef TILE_HOLE
        {
          vec2 tile = floor(vWPos.xz / ${TILE.toFixed(1)}) - uTileRect.xy;
          if (all(greaterThanEqual(tile,vec2(0.0))) && all(lessThan(tile,uTileRect.zw)) && textureLod(tTileCoverage,(tile+0.5)/uTileRect.zw,0.).r > 0.5) {
            // A cliff just past the loaded ground begins, on this coarse grid, on this side of its
            // edge: that slope stays, or a hill seen over water has a bite out of its foot.
            bool edge = false;
            if (vWPos.y > 0.0 && distance(vWPos.xz,cameraPosition.xz) > 900.0) for (int k=0;k<4;k++) {
              vec2 by = k==0?vec2(110.0,0.0):k==1?vec2(-110.0,0.0):k==2?vec2(0.0,110.0):vec2(0.0,-110.0);
              vec2 next = floor((vWPos.xz+by)/${TILE.toFixed(1)})-uTileRect.xy;
              if (textureLod(tTileCoverage,(next+0.5)/uTileRect.zw,0.).r < 0.5) edge = true;
            }
            if (!edge) discard;
          }
        }
        #endif
        #ifdef VILLAGE_HOLE
        // The valley owns this finer grid. A narrow skirt overlaps the streamed tiles.
        if (vWPos.x > -173. && vWPos.x < 177. && vWPos.z > -144. && vWPos.z < 183.) discard;
        #endif
        // How far the ground moves from one pixel to the next. Every read below that sits
        // in a branch is told so outright: Direct3D cannot work it out there, and would
        // take both sides of the branch instead of one.
        posDx = dFdx(vWPos); posDy = dFdy(vWPos);
        groundLod = .5 * log2(max(max(dot(posDx, posDx), dot(posDy, posDy)), 1e-8));
        vec3 wn = normalize(vWN);
        float dist = length(vWPos - cameraPosition);
        vec4 patchN = texture2D(tNoise, vWPos.xz * 0.004);
        vec4 fineN = texture2D(tNoise, vWPos.xz * 0.05);
        float nearK = 1.0 - smoothstep(26.0, 70.0, dist);
        // How far the country's own paint hides what lies under it (as countryGL lays it on).
        float inland = landEdge(vWPos.xz);
        float painted = smoothstep(0., 102., inland) * smoothstep(-.1, 1.9, vWPos.y) * smoothstep(.54, .88, wn.y);
        // Fallen leaves, twigs and moss under the trees (lifted: the forest floor colour is already dark).
        if (nearK > 0.0) forestLitter = mix(vec3(1.0), READ(tLitter, vWPos.xz * uLitterS, uLitterS).rgb / uLitterMean * 1.25, 0.85 * nearK);
        vec3 gNear = mix(vec3(0.12, 0.25, 0.06), vec3(0.18, 0.31, 0.07), patchN.r);
        vec3 gFar = mix(vec3(0.22, 0.4, 0.1), vec3(0.36, 0.43, 0.13), smoothstep(0.55, 0.85, patchN.g));
        vec3 col = gNear;
        float snowW = 0.0, inPort = 0.0, chalkCoast = 0.0;
        if (painted < .996) {
        vec3 field = meadowTint(vWPos.xz, tNoise);
        gNear *= field; gFar *= field;
        // Painted turf under the blades: tufts and clover in the ground itself,
        // so thin or trodden grass still reads as a meadow, not a flat colour.
        // (Its light and shade, and a little of its hue; the palette stays the field's.)
        if (nearK > 0.0) {
          vec3 turf = turfAt(vWPos.xz * uTurfS, posDx.xz*(uTurfS), posDy.xz*(uTurfS)) / uTurfMean;
          gNear *= mix(vec3(1.0), mix(vec3(dot(turf, vec3(0.3, 0.55, 0.15))), turf, 0.45), 0.72 * nearK);
        }

        // Macro relief: blend the four surrounding 60 m cells, with a noisy
        // offset so the borders wander like painted brush edges.
        vec2 gc = (vWPos.xz - uWorld.xy) / 60.0 - 0.5 + (vec2(patchN.b, fineN.g) - 0.5) * 0.9;
        vec2 i0 = floor(gc);
        vec2 f = smoothstep(0.0, 1.0, fract(gc));
        vec3 biome = vec3(0.0);
        float beachW = 0.0;
        int rels[4];
        vec4 cell = textureLod(tMacro, (i0 + 0.5) / uGrid, 0.);
        rels[0] = int(cell.g * 255.0 + 0.5);
        if (cell.a > 0.5) {
          // Inside one biome (almost everywhere): colour it once, not four times.
          biome = reliefColor(rels[0], patchN, fineN, dist, gNear, gFar);
          snowW = rels[0] == 6 ? 1.0 : 0.0;
          beachW = rels[0] == 2 ? 1.0 : 0.0;
        } else {
          for (int k = 0; k < 4; k++) {
            vec2 o = vec2(float(k - (k / 2) * 2), float(k / 2));
            if (k > 0) rels[k] = int(textureLod(tMacro, (i0 + o + 0.5) / uGrid, 0.).g * 255.0 + 0.5);
            float w = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y);
            biome += reliefColor(rels[k], patchN, fineN, dist, gNear, gFar) * w;
            if (rels[k] == 6) snowW += w;
            if (rels[k] == 2) beachW += w;
          }
        }
        // Hue of the painted map, so each region carries the map's colours.
        vec2 muv = (vWPos.xz - uWorld.xy) / uWorld.zw;
        vec3 mapCol = textureLod(tMap, muv, max(0., groundLod + log2(float(textureSize(tMap, 0).x) / uWorld.z)) + 5.).rgb;
        float mapL = max(dot(mapCol, vec3(0.3, 0.55, 0.15)), 0.04);
        float bioL = dot(biome, vec3(0.3, 0.55, 0.15));
        vec3 tinted = mapCol / mapL * bioL;
        // (Not on beaches: the map paints surf white along the coast.)
        // (Nor where the map is painted pale, its surf, sand and snow: those have
        // their own relief colours, and the tint bleached green hills white.)
        float paleMap = smoothstep(0.5, 0.7, mapL);
        // (Nor round the Royal Capital: the map paints the whole city there, a
        // dark-and-gold drawing far wider than its walls.)
        float capD = length((vWPos.xz - uCap.xy) / uCap.zw);
        float capArt = 1.0 - smoothstep(2.6, 3.8, capD);
        biome = mix(biome, tinted, mix(0.25, 0.55, smoothstep(80.0, 900.0, dist)) * (1.0 - beachW) * (1.0 - paleMap) * (1.0 - capArt));

        // Port Aurelle's country: green downs above the sea, turning to dry gold on the
        // southern slopes, whatever the painted map says there.
        float portD = length(vWPos.xz - uPort.xy);
        inPort = 1.0 - smoothstep(uPort.z, uPort.z + 260.0, portD);
        chalkCoast = smoothstep(3900.0, 4000.0, vWPos.x) * smoothstep(5960.0, 5800.0, vWPos.x) * smoothstep(uPort.w - 700.0, uPort.w - 560.0, vWPos.z) * smoothstep(uPort.w + 40.0, uPort.w, vWPos.z);
        if (max(inPort, chalkCoast) > 0.0) {
          vec3 down = mix(gNear, gFar, smoothstep(10.0, 70.0, dist));
          vec3 straw = mix(vec3(0.42, 0.36, 0.13), vec3(0.56, 0.47, 0.2), fineN.r);
          float dry = smoothstep(0.42, 0.72, patchN.r * 0.6 + patchN.b * 0.3 + fineN.g * 0.25) * 0.55;
          // Salt-bitten turf: olive rather than meadow green, darkened by gorse and bramble on the slopes.
          down = mix(down, dot(down, vec3(0.3, 0.55, 0.15)) * vec3(1.12, 1.0, 0.42), 0.5) * 0.86;
          float gorse = smoothstep(0.5, 0.68, fineN.b * 0.55 + patchN.g * 0.5) * smoothstep(0.99, 0.93, wn.y) * smoothstep(25.0, 120.0, dist);
          down = mix(down, vec3(0.075, 0.115, 0.035), gorse * 0.72);
          down = mix(down, straw, dry * (1.0 - 0.5 * chalkCoast));
          biome = mix(biome, down, max(inPort, chalkCoast) * step(-0.6, vWPos.y));
        }
        // The Royal Capital's lawns and gardens inside its walls.
        if (capD < 1.2) biome = mix(biome, mix(gNear, gFar, smoothstep(10.0, 70.0, dist)), smoothstep(1.2, 1.0, capD));

        // Elder Glen's authored splat near the origin.
        vec2 luv = vWPos.xz / uSize + 0.5;
        float localW = 1.0 - smoothstep(0.46, 0.5, max(abs(luv.x - 0.5), abs(luv.y - 0.5)));
        col = biome;
        if (localW > 0.001) {
          vec4 sp = READ(tSplat, luv, 1.0/uSize);
          vec3 cD = earthAt(vWPos.xz * uDirtS, posDx.xz*(uDirtS), posDy.xz*(uDirtS));
          vec3 cS = pavingAt(vWPos.xz * uCobbleS, posDx.xz*(uCobbleS), posDy.xz*(uCobbleS));
          vec3 w = sp.rgb + (fineN.r - 0.5) * 0.35 * vec3(1.0, 1.0, 0.0);
          w = max(w, 0.0);
          w = pow(w, vec3(1.6));
          w /= max(w.r + w.g + w.b, 1e-4);
          vec3 local = cS * w.r + cD * w.g + biome * w.b;
          col = mix(biome, local, localW);
        }

        // The road network beyond the authored town splat: packed dirt, cobbles near towns.
        // (Two sheets: Elder Glen to Port Aurelle, and the west with the Royal Capital.)
        vec2 ruv = (vWPos.xz - uRoadRect.xy) / uRoadRect.zw;
        vec2 ruvW = (vWPos.xz - uRoadRectW.xy) / uRoadRectW.zw;
        bool inE = ruv.x > 0.0 && ruv.y > 0.0 && ruv.x < 1.0 && ruv.y < 1.0;
        bool inW = ruvW.x > 0.0 && ruvW.y > 0.0 && ruvW.x < 1.0 && ruvW.y < 1.0;
        if (inE || inW) {
          vec2 rd = inE ? READ(tRoads, ruv, 1.0/uRoadRect.zw).rg : READ(tRoadsW, ruvW, 1.0/uRoadRectW.zw).rg;
          float outside = 1.0 - localW;
          float edge = (fineN.r - 0.5) * 0.45 + (patchN.g - 0.5) * 0.2;
          float wD = smoothstep(0.2, 0.62, rd.r + edge) * outside;
          float wC = smoothstep(0.25, 0.6, rd.g + edge) * outside;
          if (wD > 0.004) {
            vec3 dirtC = earthAt(vWPos.xz * uDirtS, posDx.xz*(uDirtS), posDy.xz*(uDirtS));
            // Two wheel ruts along the middle of the dirt.
            dirtC *= mix(1.0, 0.86, smoothstep(0.8, 0.95, rd.r) * (0.5 + 0.5 * sin(fineN.b * 6.0)));
            col = mix(col, dirtC, wD);
          }
          if (wC > 0.004) {
            vec3 setts = pavingAt(vWPos.xz * uCobbleS, posDx.xz*(uCobbleS), posDy.xz*(uCobbleS));
            // Port Aurelle is paved in its own pale limestone, worn smooth and sun-bleached.
            setts = mix(setts, pow(dot(setts, vec3(0.3, 0.55, 0.15)) * 2.05, 1.12) * vec3(2.05, 1.84, 1.42), inPort);
            col = mix(col, setts, wC);
            // (worn smooth by feet: it takes a sheen toward the light)
            surfaceGloss = wC * mix(.1, .34, inPort);
          }
        }

        // Wildflowers on meadows: dots in the middle distance, a wash far away.
        float meadow = smoothstep(0.1, 0.02, abs(bioL - dot(gNear, vec3(0.3, 0.55, 0.15))));
        float fDens = (1.-smoothstep(.001,.14,vFlooded)) * meadow * (1.0 - snowW) * smoothstep(12.0, 18.0, dist);
        if (fDens > 0.02) fDens *= flowerDensity(vWPos.xz);
        if (fDens > 0.02) {
          float kf = flowerKind(vWPos.xz);
          vec3 fc = kf < 0.5 ? vec3(0.95, 0.93, 0.86) : kf < 1.5 ? vec3(0.95, 0.76, 0.14) : kf < 2.5 ? vec3(0.45, 0.5, 0.95) : vec3(0.86, 0.3, 0.2);
          vec2 cellP = vWPos.xz * 3.0;
          float pick = fh(floor(cellP));
          float dotShape = smoothstep(0.24, 0.1, length(fract(cellP) - 0.5));
          float mid = smoothstep(12.0, 18.0, dist) * (1.0 - smoothstep(45.0, 70.0, dist));
          float flatGround = smoothstep(0.9, 0.97, wn.y);
          col = mix(col, fc, step(pick, fDens * 0.22) * dotShape * 0.8 * mid * flatGround);
          col = mix(col, mix(col, fc, 0.4), fDens * 0.1 * smoothstep(45.0, 70.0, dist));
        }
        }
        ${countryGL}
        // Steep ground: rock strata (snowy ledges up high), moss on gentle ledges.
        bool inValley=inland>0.;
        float tRock = smoothstep(0.3, 0.46, 1.0 - wn.y);
        float seaStone = inValley ? smoothstep(2190.,2330.,vWPos.x+.1*min(0.,vWPos.z+500.)) : 0.;
        // Mask the regular two-metre slope grid with broken bands of outcrop.
        if(inValley) {
          float exposure=1.-wn.y+.14*(pastureNoise(vWPos.xz*.18)-.5)+.09*(patchN.g-.5);
          tRock=smoothstep(.215,.382,exposure);
          // (the White Stag's down is grazed close: turf to the top)
          tRock*=1.-.94*smoothstep(1.,.8,length((vWPos.xz-vec2(3345.,-1332.))/vec2(178.,140.)));
        }
        if (tRock > 0.01) {
          float moss = smoothstep(0.62, 0.75, wn.y + (fineN.r - 0.5) * 0.3) * (1.0 - snowW);
          vec3 cR;
          if(!inValley){
          cR = strata(vec3(0.34, 0.32, 0.3), vec3(0.5, 0.47, 0.42), vWPos.y, fineN, patchN, dist);
          // Detailed rock up close (the wild look): the painted rock face projected
          // on the cliff from both sides, carried as light and shade on the strata.
          if (dist < 160.0) {
            vec3 ax = abs(wn);
            vec3 rx = rockAt(vWPos.zy * uCliffS, posDx.zy*uCliffS, posDy.zy*uCliffS), rz = rockAt(vWPos.xy * uCliffS, posDx.xy*uCliffS, posDy.xy*uCliffS);
            vec3 rt = (rx * ax.x + rz * ax.z) / max(ax.x + ax.z, 1e-3);
            float detail = clamp(dot(rt, vec3(0.3, 0.55, 0.15)) / uCliffMean, 0.45, 1.6);
            cR *= mix(1.0, detail, 0.9 * (1.0 - smoothstep(90.0, 160.0, dist)));
          }
          cR = mix(cR, gNear * 1.1, moss);
          cR = mix(cR, vec3(0.86, 0.9, 0.96), snowW * smoothstep(0.55, 0.8, wn.y + fineN.g * 0.2));
          }else{
            vec2 fault=vec2(vWPos.x+vWPos.z,vWPos.y+.16*vWPos.x+.07*vWPos.z);
            float veins=pastureNoise(fault*vec2(.22,.58));
            float grit=pastureNoise(fault*.78);
            float strataN=sin(fault.y*1.5+3.2*veins);
            vec2 rockUV=vec2(fault.x*.62,fault.y)+.63*vec2(veins,grit);
            float fissures=rockAt(rockUV*.077, vec2((posDx.x+posDx.z)*.62, posDx.y)*.077, vec2((posDy.x+posDy.z)*.62, posDy.y)*.077).g/max(.01,uCliffMean);
            cR=mix(vec3(.168,.143,.117),vec3(.314,.291,.252),veins);
            cR*=(.16+.53*veins+.51*grit+.14*strataN)*clamp(fissures,.43,1.72);
            cR=mix(cR,vec3(.84,.89,.93),snowW*smoothstep(.55,.81,wn.y));
            cR=mix(cR,cR*vec3(.36,.57,.32),smoothstep(.49,.78,veins+.28*wn.y));
          }
          // Limestone under the port, bright chalk across its bay.
          vec3 lime = mix(vec3(0.44, 0.40, 0.32), vec3(0.66, 0.61, 0.5), fineN.r) * mix(0.8, 1.1, patchN.g);
          vec3 white = mix(vec3(0.74, 0.74, 0.7), vec3(0.93, 0.92, 0.87), fineN.r) * mix(0.86, 1.04, smoothstep(0.3, 0.7, sin(vWPos.y * 0.9 + patchN.r * 5.0) * 0.5 + 0.5));
          // (and the same beds, weathered gold, along the Drowned Coast)
          if (seaStone > .004) cR = mix(cR, lime * vec3(.80, .70, .56) * clamp(.34 + .5 * pastureNoise(vec2((vWPos.x + vWPos.z) * .055, vWPos.y * .62 + .05 * vWPos.x)) + .5 * pastureNoise(vec2((vWPos.x - vWPos.z) * .3, vWPos.y * 1.9)) + .3 * (rockAt(vec2(vWPos.x + vWPos.z, vWPos.y) * .05, vec2(posDx.x+posDx.z, posDx.y)*.05, vec2(posDy.x+posDy.z, posDy.y)*.05).g / max(.01, uCliffMean) - 1.), .4, 1.25), seaStone);
          cR = mix(cR, lime, inPort * 0.8 * (1.0 - moss * 0.6));
          cR = mix(cR, white, chalkCoast);
          col = mix(col, cR, tRock);
        }
        // Loose stone collects below exposed faces. Sample the aggregate
        // channels in metres, with the same fracture field as nearby rocks.
        float incline=1.-clamp(wn.y,0.,1.);
        float debris=smoothstep(.045,.22,incline+.065*(patchN.r-.5))*(1.-smoothstep(.26,.47,incline));
        float bare=(1.-snowW)*(1.-smoothstep(80.,260.,dist));
        if((debris*bare>.005||tRock>.005) && snowW<.99){
          vec4 fabric=rockFabric(vWPos,dist);
          float soak=clamp(uWet*.83+.28*fabric.z+.21*fabric.x,0.,1.);
          vec4 chips=READ(tAggregate, vWPos.xz*.195, .195);
          vec3 rubble=mix(vec3(.168,.127,.092),vec3(.414,.382,.31),patchN.g);
          rubble*=clamp(.51+chips.b+1.26*(chips.a-.22),.29,1.83);
          float skirt=debris*bare*smoothstep(.26,.72,.55*patchN.r+.26*fabric.z+.42*chips.a);
          col=mix(col,rubble,.78*skirt);
          gritNormal+=skirt*(chips.rg-.5)*1.45;
          float exposed=tRock*(1.-snowW)*(1.-.85*max(max(inPort,chalkCoast),seaStone));
          col=mix(col,mineralColour(col,fabric,soak,wn.y),exposed);
          if(exposed>.01 && dist<140.){
            vec2 vertical=vec2(vWPos.x*.73+vWPos.z*.63,vWPos.y+.095*vWPos.x-.057*vWPos.z);
            vec2 relief=(textureGrad(tAggregate, vertical*.26, vec2(posDx.x*.73+posDx.z*.63, posDx.y)*.26, vec2(posDy.x*.73+posDy.z*.63, posDy.y)*.26).rg-.5);
            stoneNormal=vec3(wn.z*relief.x,relief.y,-wn.x*relief.x)*1.17*exposed*(1.-smoothstep(47.,140.,dist));
          }
        }
        if(cutChalk>.004){
          vec4 cut=READ(tAggregate, vWPos.xz*.21, .21);
          col=mix(col,vec3(.90,.895,.85)*clamp(.8+.26*cut.b+.22*(patchN.g-.5)-.16*cut.a,.6,1.12),cutChalk*(1.-.4*snowW));
        }
        // Rain collects in shallow dips. Preserve the dry mineral detail
        // at the rim while flattening the normal beneath a continuous film.
        if(uWet>.08 && wn.y>.98 && dist<95. && snowW<.4){
          float hollow=.49*pastureNoise(vWPos.xz*.44)+.29*patchN.r+.1*fineN.g
             +.12*pastureNoise(vWPos.xz*2.8+fineN.gr);
          poolFilm=max(poolFilm,smoothstep(.69,.79,hollow+.22*uWet+.34*(drainage-.45))*smoothstep(.98,.999,wn.y)
             *smoothstep(.08,.76,uWet)*(1.-smoothstep(50.,95.,dist)));
          col*=1.-.34*poolFilm;
          col+=poolFilm*vec3(.022,.032,.042)*(1.-countryNight*.88);
        }
        // Below the waterline (only where the map has sea): pale sand shelving to darker seabed.
        if (vWPos.y < ${(SEA_LEVEL + 0.6).toFixed(2)} && coastBed < .996) {
        vec2 ec = (vWPos.xz - uWorld.xy) / 60.0 - 0.5;
        vec2 e0 = floor(ec), ef = fract(ec);
        float me = mix(mix(textureLod(tMacro, (e0 + 0.5) / uGrid, 0.).b, textureLod(tMacro, (e0 + vec2(1.5, 0.5)) / uGrid, 0.).b, ef.x),
                       mix(textureLod(tMacro, (e0 + vec2(0.5, 1.5)) / uGrid, 0.).b, textureLod(tMacro, (e0 + 1.5) / uGrid, 0.).b, ef.x), ef.y);
        float seaHere = smoothstep(${(SEA_LEVEL + 1.4).toFixed(2)}, ${(SEA_LEVEL + 0.4).toFixed(2)}, -80.0 + me * 800.0);
        float under = (1.0 - coastBed) * smoothstep(${(SEA_LEVEL + 0.6).toFixed(2)}, ${(SEA_LEVEL - 0.4).toFixed(2)}, vWPos.y) * seaHere;
        vec3 seabed = mix(vec3(0.86, 0.78, 0.56), vec3(0.36, 0.42, 0.36), smoothstep(${(SEA_LEVEL - 0.5).toFixed(2)}, ${(SEA_LEVEL - 12.0).toFixed(2)}, vWPos.y));
        col = mix(col, seabed * mix(0.94, 1.06, fineN.b), under);
        }
        // The gravel and silt shelf continues behind the visible waterline.
        // Use the same scanned aggregate as the road, sorted by the current.
        if(abs(vWPos.x-820.)<49. && abs(vWPos.z-110.)<62. && vWPos.y<1.75){
          float wet=(1.-smoothstep(1.04,1.65,vWPos.y))*(1.-smoothstep(44.,62.,abs(vWPos.z-110.)));
          vec4 shingle=READ(tAggregate, vWPos.xz*.148, .148);
          vec4 sand=READ(tAggregate, mat2(.55,-.4,.4,.55)*vWPos.xz, mat2(.55,-.4,.4,.55));
          float drift=smoothstep(.24,.74,pastureNoise(vWPos.xz*vec2(.68,.24))+.3*(sand.b-.4));
          vec3 sediment=mix(vec3(.16,.155,.117),vec3(.44,.339,.206),drift);
          float grit=clamp(.7+1.42*(shingle.b-.35)+1.25*(shingle.a-.24)+.74*(sand.b-.31),.18,1.85);
          col=mix(col,sediment*grit,wet);
          gritNormal=mix(gritNormal,(shingle.rg-.5)*2.1+(sand.rg-.5)*.67,wet);
        }
        // Rain darkens the ground (rock and paths most, grass a little).
        col *= 1.0 - uWet * mix(0.14, 0.32, max(tRock, 1.0 - smoothstep(0.1, 0.4, dot(col, vec3(0.3, 0.55, 0.15)) - 0.2)));
        diffuseColor.rgb *= col;`,
      )
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal=normalize(normal+mat3(viewMatrix)*(stoneNormal+vec3(gritNormal.x,0.,gritNormal.y)));
        normal=normalize(mix(normal,mat3(viewMatrix)*vec3(0.,1.,0.),.92*poolFilm));
        roughnessFactor=mix(mix(roughnessFactor,.33,roadGloss),.092,poolFilm);`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        float edge = apron(vWPos.xz);
        if(edge<88. && edge>-6.){
          vec3 bank = pasture(vWPos,countryNight,countryTime) * (1.-.25*uWet);
          float weight = (1.-smoothstep(3.,88.,edge))*(1.-smoothstep(3.,38.,edge)*(1.-smoothstep(.5,.8,vWN.y)));
          gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(sRGBTransferEOTF(vec4(bank,1.))).rgb,weight);
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += terrainGlow;');
  };
  return { mat, uniforms };
}

// ---- streamed tiles ------------------------------------------------------------
const TILE_LODS = [128, 64, 32, 16]; // segments per 256 m tile: 2, 4, 8, 16 m
const LOD_DIST = [180, 420, 760];
/** Tiles kept around the camera tile in each direction (a 9 x 9 block). */
const RING = 4;
const FAR_STEP = 120;

/** Tile grid geometry (from its height tile) with a skirt hiding LOD cracks. */
function tileGeometry(i: number, j: number, seg: number, data = tileData(i, j), high: (x: number, z: number) => number = livingHeightAt) {
  const n = seg + 1;
  const stride = TILE_SEG / seg;
  const step = TILE / seg;
  const x0 = i * TILE, z0 = j * TILE;
  const count = n * n + 4 * n;
  const pos = new Float32Array(count * 3);
  const flooded = new Uint8Array(count);
  const nor = new Float32Array(count * 3);
  const v = new THREE.Vector3();
  let k = 0;
  const put = (a: number, b: number, drop: number) => {
    const x = x0 + a * step, z = z0 + b * step;
    const h = data[b * stride * TILE_N + a * stride];
    const water = landscapeWaterAt(x, z);
    flooded[k] = water && h <= water.level + .22 ? 255 : 0;
    v.set(high(x - 1, z) - high(x + 1, z), 2, high(x, z - 1) - high(x, z + 1)).normalize();
    pos[k * 3] = x; pos[k * 3 + 1] = h - drop; pos[k * 3 + 2] = z;
    nor[k * 3] = v.x; nor[k * 3 + 1] = v.y; nor[k * 3 + 2] = v.z;
    k++;
  };
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) put(a, b, 0);
  const idx: number[] = [], gone = (p: number) => pos[p * 3 + 1]! <= SUNK;
  for (let b = 0; b < seg; b++) for (let a = 0; a < seg; a++) {
    const p = b * n + a, q = p + 1, r = p + n, s = r + 1;
    if (gone(p) || gone(q) || gone(r) || gone(s)) continue;
    idx.push(p, r, q, q, r, s);
  }
  const edges = [
    Array.from({ length: n }, (_, a) => [a, 0]),
    Array.from({ length: n }, (_, a) => [a, seg]),
    Array.from({ length: n }, (_, b) => [0, b]),
    Array.from({ length: n }, (_, b) => [seg, b]),
  ];
  for (const e of edges) {
    const base = k;
    for (const [a, b] of e) put(a, b, 6);
    for (let t = 0; t < n - 1; t++) {
      const p = e[t][1] * n + e[t][0], q = e[t + 1][1] * n + e[t + 1][0], r = base + t, s = base + t + 1;
      if (gone(p) || gone(q)) continue;
      idx.push(p, q, r, q, s, r, p, r, q, q, r, s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('flooded', new THREE.BufferAttribute(flooded, 1, true));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

interface TerrainTile {
  i: number;
  j: number;
  mesh: THREE.Mesh;
  geos: (THREE.BufferGeometry | null)[];
  lod: number;
  collider: RAPIER.Collider | null;
}

/**
 * The ground of the whole world: 256 m tiles streamed around the camera (a
 * 9 x 9 block, detail by distance, collision near the player) over one far
 * mesh covering the continent. Height tiles come from a worker a ring ahead,
 * so meshes build from ready data; at most a couple of meshes build per frame.
 */
export class Terrain {
  readonly group = new THREE.Group();
  readonly splat: THREE.DataTexture;
  private tiles = new Map<number, TerrainTile>();
  private mat: THREE.Material;
  /** for the tiles the village's own finer grid lies in */
  private villageMat: THREE.Material;
  private readonly layers: ReturnType<typeof groundLayers>;
  private checked = new WeakSet<WebGLProgram>();
  private needsFallback = false;
  get usingSimpleGround() { return this.mat instanceof THREE.ShaderMaterial; }
  get texturesReady() { return this.layers.ready; }
  // Check only the first draw of each linked program, including in production.
  private checkProgram: THREE.Mesh['onAfterRender'] = (renderer, _scene, _camera, _geometry, material) => {
    if (this.usingSimpleGround || this.dark) return;
    const props = renderer.properties.get(material) as { currentProgram?: {program: WebGLProgram} };
    const program = props.currentProgram?.program;
    if (!program || this.checked.has(program)) return;
    this.checked.add(program);
    const gl = renderer.getContext();
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('Switching to simple terrain', gl.getProgramInfoLog(program));
      this.needsFallback = true;
    }
  };
  private useSimpleGround() {
    this.needsFallback = false;
    if (this.usingSimpleGround) return;
    this.mat.dispose();
    this.villageMat.dispose();
    this.farMat.dispose();
    const rect = this.farUniforms.uTileRect.value;
    this.mat = this.villageMat = simpleGround(null, rect, TILE);
    this.farMat = simpleGround(this.coverage, rect, TILE);
    this.far.material = this.dark ? this.darkMats![1] : this.farMat;
    for (const t of this.tiles.values()) t.mesh.material = this.near(t.i, t.j);
    this.layers.dispose();
  }
  private coverageX = Math.floor(WORLD_X0 / TILE);
  private coverageZ = Math.floor(WORLD_Z0 / TILE);
  private coverageW = Math.ceil((WORLD_X0 + WORLD_W) / TILE) - this.coverageX + 1;
  private coverageH = Math.ceil((WORLD_Z0 + WORLD_H) / TILE) - this.coverageZ + 1;
  private coverageData = new Uint8Array(this.coverageW * this.coverageH);
  private coverage = new THREE.DataTexture(this.coverageData, this.coverageW, this.coverageH, THREE.RedFormat);
  private farMat: THREE.Material;
  private farUniforms: ReturnType<typeof terrainMaterial>['uniforms'];
  private far: THREE.Mesh;
  private worker: Worker | null = null;
  private inflight = new Set<number>();

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.splat = buildSplatTexture();
    this.layers = groundLayers(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
    this.mat = terrainMaterial(renderer, this.splat, this.layers).mat;
    this.villageMat = terrainMaterial(renderer, this.splat, this.layers, 'village').mat;
    const far = terrainMaterial(renderer, this.splat, this.layers, 'tiles');
    this.farMat = far.mat;
    this.farUniforms = far.uniforms;
    this.coverage.magFilter = this.coverage.minFilter = THREE.NearestFilter;
    this.coverage.needsUpdate = true;
    this.farUniforms.tTileCoverage.value = this.coverage;
    this.farUniforms.uTileRect.value.set(this.coverageX,this.coverageZ,this.coverageW,this.coverageH);
    this.far = new THREE.Mesh(farGeometry(), this.farMat);
    this.far.onAfterRender = this.checkProgram;
    if (renderer.capabilities.maxTextures < 14 || new URLSearchParams(location.search).get('ground') === 'safe') this.useSimpleGround();
    this.far.name = 'terrain-far';
    this.far.renderOrder = GROUND_ORDER + 1;
    this.far.receiveShadow = false;
    this.far.frustumCulled = false;
    this.group.add(this.far);
    this.group.name = 'terrain';
    scene.add(this.group);
    try {
      this.worker = new Worker(new URL('./tileWorker.ts', import.meta.url), { type: 'module' });
      this.worker.postMessage({ type: 'init', cells: macroCells() });
      this.worker.onmessage = (e: MessageEvent) => {
        const { i, j, data } = e.data as { i: number; j: number; data: Float32Array };
        this.inflight.delete(tileKey(i, j));
        if (!hasTile(i, j)) putTile(i, j, data);
      };
    } catch {
      this.worker = null; // tiles are then computed on the main thread
    }
  }

  /** Stream tiles, pick detail by distance and keep collision around the player. */
  update(camera: THREE.Vector3, player: THREE.Vector3, budget = 2) {
    if (this.needsFallback) this.useSimpleGround();
    const ci = Math.floor(camera.x / TILE), cj = Math.floor(camera.z / TILE);
    // Ask the worker for heights one ring beyond the meshes, nearest first.
    if (this.worker) {
      const want: [number, number, number][] = [];
      for (let dj = -RING - 1; dj <= RING + 1; dj++) for (let di = -RING - 1; di <= RING + 1; di++) {
        const i = ci + di, j = cj + dj;
        if (!hasTile(i, j) && !this.inflight.has(tileKey(i, j))) want.push([di * di + dj * dj, i, j]);
      }
      want.sort((a, b) => a[0] - b[0]);
      for (const [, i, j] of want) {
        if (this.inflight.size >= 3) break;
        this.inflight.add(tileKey(i, j));
        this.worker.postMessage({ type: 'tile', i, j });
      }
    }
    // Build missing meshes (nearest first) within the per-frame budget.
    const missing: [number, number, number][] = [];
    for (let dj = -RING; dj <= RING; dj++) for (let di = -RING; di <= RING; di++) {
      const i = ci + di, j = cj + dj;
      if (this.tiles.has(tileKey(i, j))) continue;
      const nearPlayer = Math.abs(Math.floor(player.x / TILE) - i) <= 1 && Math.abs(Math.floor(player.z / TILE) - j) <= 1;
      if (!nearPlayer && !hasTile(i, j)) continue; // wait for the worker
      missing.push([di * di + dj * dj - (nearPlayer ? 1000 : 0), i, j]);
    }
    missing.sort((a, b) => a[0] - b[0]);
    for (const [, i, j] of missing.slice(0, budget)) this.addTile(i, j);
    // Detail, collision and unloading.
    const pi = Math.floor(player.x / TILE), pj = Math.floor(player.z / TILE);
    for (const [key, t] of this.tiles) {
      const di = t.i - ci, dj = t.j - cj;
      const near = Math.abs(t.i - pi) <= 1 && Math.abs(t.j - pj) <= 1;
      // (Never the ground under the player: after a teleport the camera can lag a frame
      // behind, and that frame may run many fixed steps.)
      if ((Math.abs(di) > RING + 1 || Math.abs(dj) > RING + 1) && !near) {
        this.removeTile(key, t);
        continue;
      }
      const mx = (t.i + 0.5) * TILE, mz = (t.j + 0.5) * TILE;
      const d = Math.max(0, Math.hypot(camera.x - mx, camera.z - mz) - TILE * 0.7);
      const lod = d < LOD_DIST[0] ? 0 : d < LOD_DIST[1] ? 1 : d < LOD_DIST[2] ? 2 : 3;
      if (lod !== t.lod) {
        t.lod = lod;
        t.mesh.geometry = this.shape(t);
      }
      if (near && !t.collider) t.collider = this.buildCollider(t.i, t.j);
      else if (!near && t.collider && (Math.abs(t.i - pi) > 2 || Math.abs(t.j - pj) > 2)) {
        physics.removeStatic(t.collider);
        t.collider = null;
      }
    }
    // Coverage is updated only for tiles that actually exist. The far ground
    // remains visible while worker tiles are still loading or after teleport.
  }

  /** Build every tile and collider around the player now (spawns, teleports, tests). */
  warm(player: THREE.Vector3) {
    this.update(player, player, 1000);
  }

  private setCoverage(i: number, j: number, loaded: boolean) {
    const x = i - this.coverageX, z = j - this.coverageZ;
    if (x < 0 || z < 0 || x >= this.coverageW || z >= this.coverageH) return;
    this.coverageData[z * this.coverageW + x] = loaded ? 255 : 0;
    this.coverage.needsUpdate = true;
  }
  /** Whether detailed geometry replaces the far ground at this point. */
  coverageAt(x: number, z: number) {
    const i = Math.floor(x / TILE) - this.coverageX, j = Math.floor(z / TILE) - this.coverageZ;
    return i >= 0 && j >= 0 && i < this.coverageW && j < this.coverageH && this.coverageData[j * this.coverageW + i] > 0;
  }
  get tileCount() {
    return this.tiles.size;
  }

  setWet(w: number) {
    WET.value = w;
  }

  /** The same land in the Dark (world/dark/ground.ts): its own ground is laid over every tile, near and far. */
  setDark(on: boolean) {
    if (on === this.dark) return;
    if (on) this.darkMats ??= [darkGround(), darkGround({ coverage: this.coverage, rect: this.farUniforms.uTileRect.value })];
    this.dark = on;
    setDarkGround(on ? darkHeightAt : null, on ? darkWaterAt : null);
    for (const t of this.tiles.values()) {
      t.mesh.material = this.near(t.i, t.j);
      if (!this.reshaped.has(tileKey(t.i, t.j))) continue;
      t.mesh.geometry = this.shape(t);
      if (t.collider) {
        physics.removeStatic(t.collider);
        t.collider = this.buildCollider(t.i, t.j);
      }
    }
    this.far.material = on ? this.darkMats![1] : this.farMat;
  }
  /** The tiles the Dark shapes for itself, made ready ahead of time a piece per step. */
  *prepareDark() {
    for (const [i, j] of darkTiles()) {
      darkTileData(i, j);
      yield;
      const t = this.tiles.get(tileKey(i, j));
      if (t) this.shape(t, true);
      yield;
    }
  }
  private reshapedTiles: Map<number, [THREE.BufferGeometry | null]> | null = null;
  private get reshaped() {
    return (this.reshapedTiles ??= new Map(darkTiles().map(([i, j]) => [tileKey(i, j), [null]])));
  }
  /** A tile's mesh at its present detail, in this world or the other. */
  private shape(t: TerrainTile, dark = this.dark) {
    const own = dark ? this.reshaped.get(tileKey(t.i, t.j)) : undefined;
    // (at full detail whatever the distance: where the land steps up behind a wall, a coarser sheet would come through it)
    if (own) return (own[0] ??= tileGeometry(t.i, t.j, TILE_SEG, darkTileData(t.i, t.j), darkHeightAt));
    return (t.geos[t.lod] ??= tileGeometry(t.i, t.j, TILE_LODS[t.lod]!, tileData(t.i, t.j), livingHeightAt));
  }
  private dark = false;
  private darkMats: [THREE.Material, THREE.Material] | null = null;
  /** (the village stands in the four tiles round the origin: see VILLAGE_HOLE) */
  private near(i: number, j: number) {
    if (this.dark) return this.darkMats![0];
    return i >= -1 && i <= 0 && j >= -1 && j <= 0 ? this.villageMat : this.mat;
  }

  private addTile(i: number, j: number) {
    const geos: (THREE.BufferGeometry | null)[] = [null, null, null, null];
    const mesh = new THREE.Mesh(this.shape({ i, j, geos, lod: 3 } as TerrainTile), this.near(i, j));
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    mesh.renderOrder = GROUND_ORDER;
    mesh.onAfterRender = this.checkProgram;
    this.group.add(mesh);
    this.setCoverage(i, j, true);
    this.tiles.set(tileKey(i, j), { i, j, mesh, geos, lod: 3, collider: null });
  }

  private removeTile(key: number, t: TerrainTile) {
    this.group.remove(t.mesh);
    for (const g of t.geos) g?.dispose();
    if (t.collider) physics.removeStatic(t.collider);
    this.tiles.delete(key);
    this.setCoverage(t.i, t.j, false);
  }

  private buildCollider(i: number, j: number) {
    const data = this.dark && this.reshaped.has(tileKey(i, j)) ? darkTileData(i, j) : tileData(i, j);
    // Heightfield samples are column-major: column along +X, row along +Z.
    const n = TILE_N;
    const hf = new Float32Array(n * n);
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) hf[a * n + b] = data[b * n + a];
    return markClimbable(physics.addHeightfield(new THREE.Vector3((i + 0.5) * TILE, 0, (j + 0.5) * TILE), TILE_SEG, TILE_SEG, hf, TILE, TILE), 'terrain');
  }

  dispose() {
    for (const [key, t] of this.tiles) this.removeTile(key, t);
    this.far.geometry.dispose();
    this.mat.dispose();
    this.villageMat.dispose();
    this.farMat.dispose();
    for (const m of this.darkMats ?? []) m.dispose();
    for (const l of this.reshapedTiles?.values() ?? []) for (const g of l) g?.dispose();
    this.layers.dispose();
    this.coverage.dispose();
    this.worker?.terminate();
  }
}

/** One mesh for the whole continent (120 m grid), shown beyond the streamed tiles. */
function farGeometry() {
  const nx = Math.ceil(WORLD_W / FAR_STEP) + 1, nz = Math.ceil(WORLD_H / FAR_STEP) + 1;
  const pos = new Float32Array(nx * nz * 3);
  for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) {
    const x = WORLD_X0 + a * FAR_STEP, z = WORLD_Z0 + b * FAR_STEP;
    const k = (b * nx + a) * 3;
    // Sit slightly low so near tiles always win where both are drawn.
    pos[k] = x; pos[k + 1] = macroOrLocal(x, z) - 1.5; pos[k + 2] = z;
  }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let k = 0;
  for (let b = 0; b < nz - 1; b++) for (let a = 0; a < nx - 1; a++) {
    const p = b * nx + a, q = p + 1, r = p + nx, s = r + 1;
    idx[k++] = p; idx[k++] = r; idx[k++] = q; idx[k++] = q; idx[k++] = r; idx[k++] = s;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return g;
}
/** Far silhouettes use the same authored landforms as the near mesh. */
function macroOrLocal(x: number, z: number) {
  const h = worldHeightFn(x, z);
  // One vertex every 120 m would throw green slopes out past the white cliffs'
  // foot: the carved face (port/build/cliffs.ts) stands there instead.
  if (inChalkBay(x, z)) { const s = chalkInland(x, z); if (s < 330) return Math.min(h, s < 170 ? -8 : h - 16); }
  return h;
}

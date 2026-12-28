import * as THREE from 'three';
import { Q } from '../../core/settings';
import { shop, SORTS } from './stuff';

// How everything in a room is shaded: the light solved for the room
// (rooms/bake.ts) in place of the outdoor sky, the room itself mirrored in
// what is polished, and one packed picture for relief and polish.
//
// Every surface takes the same few uniforms, so a new room only changes their
// values and nothing is compiled again.

const black = (() => {
  const t = new THREE.Data3DTexture(new Uint16Array(4 * 3), 1, 1, 3);
  t.type = THREE.HalfFloatType;
  t.needsUpdate = true;
  return t;
})();
const blank = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
blank.needsUpdate = true;

/** The room you are in, as its surfaces see it. */
export const ROOM = {
  tDay: { value: blank as THREE.Texture },
  tLamp: { value: blank as THREE.Texture },
  tAir: { value: black as THREE.Data3DTexture },
  /** the probe grid in the room */
  uAirLo: { value: new THREE.Vector3() },
  uAirSize: { value: new THREE.Vector3(1, 1, 1) },
  uAirCount: { value: new THREE.Vector3(1, 1, 1) },
  /** how brightly the lamps burn just now */
  uLamps: { value: 1 },
  /** the box reflections are cast on, and where the room was seen from */
  uBoxLo: { value: new THREE.Vector3(-1, 0, -1) },
  uBoxHi: { value: new THREE.Vector3(1, 1, 1) },
  uEye: { value: new THREE.Vector3() },
  /** ordinary brightness in the room (reflections are dimmer in corners darker than this) */
  uMean: { value: 1 },
  uWet: { value: 0 },
  tMirror: { value: null as THREE.Texture | null },
  uMirror: { value: new THREE.Matrix4() },
  uMirrorOn: { value: 0 },
};
export const clearRoom = () => {
  ROOM.tDay.value = ROOM.tLamp.value = blank;
  ROOM.tAir.value = black;
  ROOM.uAirCount.value.set(1, 1, 1);
  ROOM.uMirrorOn.value = 0;
  ROOM.tMirror.value = null;
};

/** How many windows and doors a room that stands in the open world can tell its surfaces of. */
export const WAYS = 40;
/** The same for a room that stands in the open world, behind the real windows of a real house (glen/homes/): it has these too. */
export function liveRoom() {
  const fours = () => ({ value: Array.from({ length: WAYS }, () => new THREE.Vector4()) });
  return {
    ...Object.fromEntries(Object.entries(ROOM).map(([k, u]) => [k, { value: (u.value as { isTexture?: boolean })?.isTexture || typeof u.value !== 'object' || !u.value ? u.value : (u.value as THREE.Vector3).clone() }])) as unknown as typeof ROOM,
    /** turns the world's directions into the room's */
    uTurn: { value: new THREE.Matrix3() },
    /** toward the sun, in the room, and what it is where it falls in */
    uSunIn: { value: new THREE.Vector3(0, 1, 0) },
    uSunHue: { value: new THREE.Color(0, 0, 0) },
    /** each opening: its middle and half its width; which way it lets in (x, z), half its height, and how much of the sun comes that far (2 more: a door, with no bars) */
    uWayA: fours(),
    uWayB: fours(),
    /** how many of them the sun stands before (they come first), and how many there are */
    uWays: { value: new THREE.Vector2() },
    /** the sky as it is mirrored in what is polished */
    uPane: { value: new THREE.Color(0, 0, 0) },
    /** the open door: its middle and area, and the light that comes in at it */
    uDoorAt: { value: new THREE.Vector4(0, 1, 1, 3) },
    uDoorSky: { value: new THREE.Color(0, 0, 0) },
    /** seen from the street by day a room is dimmer than when your eyes are used to it */
    uGain: { value: 1 },
    uStock: { value: null as THREE.Texture | null },
  };
}
export type LiveRoom = ReturnType<typeof liveRoom>;
export const emptyRoom = (u: LiveRoom) => { u.tDay.value = u.tLamp.value = blank; u.tAir.value = black; };

const VERT_HEAD = /* glsl */ `
attribute vec4 aLook; attribute vec4 aTint; attribute vec2 aMap;
varying vec4 vLook; varying vec4 vTint; varying vec3 vMapAt; varying vec3 vRoom; varying float vUp;`;
const VERT = /* glsl */ `
#include <project_vertex>
vLook = aLook; vTint = aTint; vUp = normal.y;
vMapAt = vec3( aMap, aMap.x > 0.0 ? 1.0 : 0.0 );
vRoom = transformed; // (the room's own coordinates: forty kilometres out, the world's are too coarse)`;
const HEAD = /* glsl */ `
varying vec4 vLook; varying vec4 vTint; varying vec3 vMapAt; varying vec3 vRoom; varying float vUp;
uniform sampler2D tDay, tLamp;
uniform highp sampler3D tAir;
uniform vec3 uAirLo, uAirSize, uAirCount, uBoxLo, uBoxHi, uEye;
uniform float uLamps, uMean, uWet;
#ifdef ROOM_MIRROR
uniform sampler2D tMirror; uniform mat4 uMirror; uniform float uMirrorOn;
#endif
float roomHash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float roomNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( roomHash( i ), roomHash( i + vec2( 1, 0 ) ), f.x ), mix( roomHash( i + vec2( 0, 1 ) ), roomHash( i + 1.0 ), f.x ), f.y );
}
// Light in the air at a point, on a surface that faces n.
vec3 roomAir( vec3 p, vec3 n ) {
  vec3 g = ( ( p - uAirLo ) / uAirSize * ( uAirCount - 1.0 ) + 0.5 ) / uAirCount;
  g = clamp( g, 0.5 / uAirCount, 1.0 - 0.5 / uAirCount );
  vec4 b = vec4( 1.0, n );
  float z = g.z / 3.0;
  return max( vec3( dot( textureLod( tAir, vec3( g.xy, z ), 0.0 ), b ), dot( textureLod( tAir, vec3( g.xy, z + 1.0 / 3.0 ), 0.0 ), b ), dot( textureLod( tAir, vec3( g.xy, z + 2.0 / 3.0 ), 0.0 ), b ) ), vec3( 0.0 ) );
}
float roomLuma( vec3 c ) { return dot( c, vec3( 0.3, 0.55, 0.15 ) ); }
float roomWet = 0.0, roomWorn = 0.0;
#ifdef ROOM_LIVE
uniform mat3 uTurn; uniform vec3 uSunIn, uSunHue, uPane, uDoorSky; uniform vec4 uWayA[${WAYS}], uWayB[${WAYS}], uDoorAt; uniform vec2 uWays; uniform float uGain;
// How much of an opening a line from p along d goes through, blurred this much for each metre it goes.
float roomWay( int i, vec3 p, vec3 d, float blur ) {
  vec4 a = uWayA[i], b = uWayB[i];
  float s = dot( d.xz, b.xy ), t = dot( a.xz - p.xz, b.xy ) / min( s, -1e-4 );
  if ( s > -1e-3 || t <= 0.0 ) return 0.0;
  vec3 q = p + d * t - a.xyz;
  float soft = 0.006 + blur * t, k = b.w, u = abs( q.x * b.y - q.z * b.x ), v = abs( q.y );
  vec2 e = clamp( vec2( a.w - u, b.z - v ) / soft + 0.5, 0.0, 1.0 );
  if ( k > 1.5 ) k -= 2.0;
  else k *= clamp( ( u - 0.035 ) / soft + 0.5, 0.0, 1.0 ) * clamp( ( v - 0.036 ) / soft + 0.5, 0.0, 1.0 );
  return e.x * e.y * k;
}
vec3 roomSun( vec3 p ) {
  float lit = 0.0;
  for ( int i = 0; i < ${WAYS}; i ++ ) { if ( float( i ) >= uWays.x ) break; lit += roomWay( i, p, uSunIn, 0.0093 ); }
  return uSunHue * min( lit, 1.0 );
}
#endif
`;

/** Packed relief: normal x, normal y, roughness in one picture. */
const PACKED_ROUGH = /* glsl */ `
float roughnessFactor = roughness;
#ifdef ROOM_PACKED
  vec4 roomPack = texture2D( normalMap, vNormalMapUv );
  roughnessFactor *= roomPack.b;
#else
  #ifdef USE_ROUGHNESSMAP
    roughnessFactor *= texture2D( roughnessMap, vRoughnessMapUv ).g;
  #endif
#endif
roughnessFactor = clamp( roughnessFactor * vLook.y * 2.0, 0.04, 1.0 );
#ifdef ROOM_WOOD
  roughnessFactor *= 1.0 - 0.45 * roomWorn;
#endif
#ifdef ROOM_FLOOR
  // Water lies in the low places of a wet floor.
  if ( uWet > 0.0 ) {
    float lie = roomNoise( vRoom.xz * 0.45 + 3.7 ) * 0.65 + roomNoise( vRoom.xz * 1.7 ) * 0.25 + ( 1.0 - roomLuma( diffuseColor.rgb ) ) * 0.1;
    roomWet = uWet * smoothstep( 0.62 - uWet * 0.3, 0.72 - uWet * 0.3, lie );
    float damp = uWet * smoothstep( 0.2, 0.7, lie );
    diffuseColor.rgb *= 1.0 - 0.45 * max( damp * 0.8, roomWet );
    roughnessFactor = mix( roughnessFactor * ( 1.0 - 0.45 * damp ), 0.05, roomWet );
  }
  // Trodden ways are a little more polished than the edges.
  roughnessFactor *= mix( 0.86, 1.18, roomNoise( vRoom.xz * 0.8 + 11.0 ) );
#endif
`;
const METAL = /* glsl */ `
float metalnessFactor = max( metalness, vLook.x );
`;
const NORMAL = /* glsl */ `
#ifdef ROOM_PACKED
  vec3 mapN = vec3( roomPack.xy * 2.0 - 1.0, 0.0 );
  mapN.xy *= normalScale * ( 1.0 - 0.94 * roomWet );
  mapN.z = sqrt( max( 0.02, 1.0 - dot( mapN.xy, mapN.xy ) ) );
  normal = normalize( tbn * mapN );
#else
  #include <normal_fragment_maps>
#endif
`;
const COLOR = /* glsl */ `
#include <color_fragment>
diffuseColor.rgb *= vTint.rgb * 2.0;
#ifdef ROOM_BROAD
  // The same picture seen broadly over itself: no two metres alike, and no repeat to see.
  {
    #ifdef ROOM_WALL
      const float soft_ = 5.0;
    #else
      const float soft_ = 3.0;
    #endif
    vec3 wide = textureLod( map, vMapUv * 0.171 + 0.37, soft_ ).rgb, mean = textureLod( map, vMapUv, 12.0 ).rgb;
    diffuseColor.rgb *= mix( vec3( 1.0 ), clamp( wide / max( mean, 0.004 ), 0.55, 1.6 ), 0.55 );
  }
#endif
#ifdef ROOM_WOOD
  // Handled wood: tops and edges rubbed pale and smooth, grime in the lee of them, each metre a little its own.
  roomWorn = smoothstep( 0.35, 0.95, vUp ) * ( 0.35 + 0.65 * roomNoise( vRoom.xz * 2.6 + vRoom.y * 3.1 ) );
  {
    float patch_ = roomNoise( vec2( vRoom.x * 1.3 + vRoom.z * 1.7, vRoom.y * 1.9 + vRoom.z * 0.6 ) );
    float hand = smoothstep( 0.55, 0.9, vRoom.y ) * ( 1.0 - smoothstep( 1.1, 1.5, vRoom.y ) ) * patch_;
    float l = roomLuma( diffuseColor.rgb );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( l ) * vec3( 1.28, 1.0, 0.72 ), 0.3 * patch_ + 0.35 * roomWorn );
    diffuseColor.rgb *= ( 0.74 + 0.52 * patch_ ) * ( 1.0 + 0.75 * roomWorn + 0.3 * hand ) * mix( 0.72, 1.0, smoothstep( 0.0, 0.35, vRoom.y ) );
    roomWorn = max( roomWorn, hand * 0.8 );
  }
#endif
#ifdef ROOM_WALL
  // Years of smoke, damp and hands: darker at the foot and under the ceiling, run with old water.
  {
    vec2 w = vec2( vRoom.x + vRoom.z * 1.13, vRoom.y );
    float run = roomNoise( vec2( w.x * 2.1, w.y * 0.35 + 7.0 ) ) * roomNoise( vec2( w.x * 0.6, w.y * 0.22 ) );
    float foot = 1.0 - smoothstep( 0.0, 1.1, w.y + ( roomNoise( w * 1.6 ) - 0.5 ) * 0.7 );
    float old = clamp( smoothstep( 0.18, 0.55, run ) * 0.42 + foot * 0.5, 0.0, 0.75 );
    diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.52, 0.42, 0.3 ), old * uGrime );
  }
#endif
`;
const EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * vLook.z * 24.0;
`;
/** What the room gives a surface, in place of the sky and the ground outdoors. */
const LIGHT = /* glsl */ `
{
  vec3 wN = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix ), wG = transformNormalByInverseViewMatrix( nonPerturbedNormal, viewMatrix );
  #ifdef ROOM_LIVE
    wN = uTurn * wN; wG = uTurn * wG;
  #endif
  vec3 at = vRoom + wG * 0.14, light;
  if ( vMapAt.z > 0.5 ) {
    light = textureLod( tDay, vMapAt.xy, 0.0 ).rgb + textureLod( tLamp, vMapAt.xy, 0.0 ).rgb * uLamps;
    // The lightmap knows how much; the air knows from which side: that is what shows the relief.
    float flat_ = roomLuma( roomAir( at, wG ) );
    light *= clamp( ( roomLuma( roomAir( at, wN ) ) + 0.02 ) / ( flat_ + 0.02 ), 0.45, 1.8 );
  } else light = roomAir( at, wN );
  // (the shade is lifted a little, as an eye grown used to it would)
  light *= 1.0 + 0.45 * uMean / ( uMean + roomLuma( light ) + 1e-4 );
  #ifdef ROOM_LIVE
    // Daylight in at the open door.
    vec3 toDoor = uDoorAt.xyz - at; float far2 = dot( toDoor, toDoor ); toDoor *= inversesqrt( far2 );
    light += uDoorSky * ( max( 0.0, dot( wN, toDoor ) * 0.75 + 0.25 ) * max( 0.0, toDoor.z ) * uDoorAt.w / ( far2 + uDoorAt.w * 0.4 ) * step( at.y, uDoorAt.y * 2.0 + 0.7 ) );
    light *= uGain;
  #endif
  irradiance = light * vLook.w;
  iblIrradiance = vec3( 0.0 );
  #if defined( ROOM_LIVE ) && defined( USE_ENVMAP )
    vec3 r = uTurn * transformDirectionByInverseViewMatrix( normalize( mix( reflect( - geometryViewDir, geometryNormal ), geometryNormal, pow4( material.roughness ) ) ), viewMatrix );
    vec3 far = max( ( uBoxHi - vRoom ) / r, ( uBoxLo - vRoom ) / r );
    vec3 hit = vRoom + r * max( 0.05, min( far.x, min( far.y, far.z ) ) ) - uEye;
    // The light that comes from over there, with a room's sort of shapes in it; and the windows where they stand.
    radiance = mix( light, roomAir( at + r * 0.4, r ) * uGain, 0.7 ) * RECIPROCAL_PI * textureCubeUV( envMap, hit, material.roughness ).rgb;
    if ( material.roughness < 0.62 ) {
      float seen_ = 0.0;
      for ( int i = 0; i < ${WAYS}; i ++ ) { if ( float( i ) >= uWays.y ) break; seen_ += roomWay( i, vRoom, r, 0.05 + 1.1 * material.roughness * material.roughness ); }
      radiance += uPane * seen_ * smoothstep( 0.62, 0.4, material.roughness );
    }
  #elif defined( USE_ENVMAP )
    vec3 r = reflect( - geometryViewDir, geometryNormal );
    r = normalize( mix( r, geometryNormal, pow4( material.roughness ) ) );
    r = transformDirectionByInverseViewMatrix( r, viewMatrix );
    // Cast it on the room's own walls: the window is mirrored where it stands.
    vec3 far = max( ( uBoxHi - vRoom ) / r, ( uBoxLo - vRoom ) / r );
    vec3 hit = vRoom + r * max( 0.05, min( far.x, min( far.y, far.z ) ) ) - uEye;
    float seen = clamp( roomLuma( light ) / uMean, 0.0, 1.4 );
    radiance = textureCubeUV( envMap, envMapRotation * hit, material.roughness ).rgb * mix( 0.25 + 0.75 * seen, 1.0, 0.25 ) * min( 1.0, seen * 2.5 + 0.1 );
    #ifdef ROOM_MIRROR
      if ( uMirrorOn > 0.0 && wG.y > 0.9 ) {
        vec4 m = uMirror * vec4( vRoom, 1.0 );
        vec2 muv = m.xy / m.w * 0.5 + 0.5 + ( wN.xz - wG.xz ) * vec2( 0.16, 0.1 );
        // Under your feet it is crisp; what stands farther off the floor smears down it.
        float blur = clamp( material.roughness * 1.9, 0.0, 1.0 );
        vec3 img = textureLod( tMirror, muv, blur * 5.0 ).rgb;
        radiance = mix( radiance, img, uMirrorOn * ( 1.0 - smoothstep( 0.42, 0.62, material.roughness ) ) );
      }
    #endif
  #endif
}
`;

type Shader = THREE.WebGLProgramParametersWithUniforms;
function hook(this: THREE.MeshStandardMaterial, sh: Shader) {
  Object.assign(sh.uniforms, (this.userData.room as typeof ROOM | undefined) ?? ROOM, { uGrime: { value: (this.userData.grime as number) ?? 1 } });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT_HEAD}`).replace('#include <project_vertex>', VERT);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\n${HEAD}\nuniform float uGrime;`)
    .replace('#include <color_fragment>', COLOR)
    .replace('#include <roughnessmap_fragment>', PACKED_ROUGH)
    .replace('#include <metalnessmap_fragment>', METAL)
    .replace('#include <normal_fragment_maps>', NORMAL)
    .replace('#include <emissivemap_fragment>', EMISSIVE)
    .replace('#include <lights_fragment_maps>', LIGHT);
}
/** Give a material a room's light. It must be drawn on geometry made by rooms/kit.ts. */
function roomed(m: THREE.MeshStandardMaterial, defines: string[] = []) {
  m.defines = { ...(m.defines ?? {}), ...Object.fromEntries(defines.map((d) => [d, 1])) };
  m.userData.styleSoftness = 0;
  m.userData.styleRim = 0;
  m.shadowSide = THREE.DoubleSide; // (both faces cast: a vault has only an inside, and no line of sun may pass a ceiling board)
  m.onBeforeCompile = hook;
  return m;
}

// ---- the surfaces rooms are made of (what they are is in stuff.ts) ---------------------
const loader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'none' });
const pending = new Map<THREE.Texture, Promise<void>>();
/** Rooms on modest settings keep half-size pictures: a quarter of the memory. */
const shrink = () => (Q.pixelRatio < 1.01 || !Q.post ? 2 : 1);
function picture(file: string, colour: boolean, wrap: boolean) {
  const t = new THREE.Texture();
  t.flipY = false;
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  pending.set(t, new Promise((done) => {
    loader.load(`${import.meta.env.BASE_URL}assets/rooms/${file}.webp`, async (b) => {
      const k = shrink();
      if (k > 1 && b.width > 1024) {
        const small = await createImageBitmap(b, { resizeWidth: b.width / k, resizeHeight: b.height / k, resizeQuality: 'high' });
        b.close();
        b = small;
      }
      t.image = b;
      t.needsUpdate = true;
      done();
    }, undefined, () => done());
  }));
  return t;
}
/** All pictures asked for so far are here. */
export const picturesReady = () => Promise.all(pending.values()).then(() => undefined);

const made = new Map<string, THREE.MeshStandardMaterial>();
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
white.needsUpdate = true;
/** The material of a named surface (one for the whole game: rooms share them). */
export function surface(name: string): THREE.MeshStandardMaterial {
  const had = made.get(name);
  if (had) return had;
  let m: THREE.MeshStandardMaterial;
  if (name === 'plain' || name === 'cloth') {
    m = roomed(new THREE.MeshStandardMaterial({ map: white, metalness: 0, roughness: 1, side: name === 'cloth' ? THREE.DoubleSide : THREE.FrontSide }));
  } else if (name === 'water') {
    m = roomed(new THREE.MeshStandardMaterial({ map: white, metalness: 0, roughness: 1 }), ['ROOM_MIRROR']);
  } else if (name === 'props' || name === 'leaves') {
    const skin = made.get(name === 'props' ? 'leaves' : 'props');
    m = new THREE.MeshStandardMaterial({ map: skin?.map ?? picture('props_c', true, false), normalMap: skin?.normalMap ?? picture('props_n', false, false), roughness: 1 });
    if (name === 'leaves') { m.alphaTest = 0.45; m.side = THREE.DoubleSide; }
    roomed(m, ['ROOM_PACKED']);
  } else {
    const s = SORTS[name];
    m = roomed(new THREE.MeshStandardMaterial({ map: picture(`${name}_c`, true, true), normalMap: picture(`${name}_n`, false, true), roughness: s.rough ?? 1 }), ['ROOM_PACKED', ...(s.defines ?? [])]);
    m.normalScale.setScalar(s.relief ?? 1);
    if (name === 'linen' || name === 'damask') m.side = THREE.DoubleSide;
  }
  m.name = `room ${name}`;
  m.envMap = env;
  made.set(name, m);
  return m;
}
/** Any drawn or painted picture (a chart, a board of notices, book spines) as a room's surface. */
export function pictured(name: string, make: () => THREE.Texture, look: THREE.MeshStandardMaterialParameters = {}) {
  const had = made.get(name);
  if (had) return had;
  const m = roomed(new THREE.MeshStandardMaterial({ map: make(), roughness: 0.85, ...look }));
  m.name = `room ${name}`;
  m.envMap = env;
  made.set(name, m);
  return m;
}
/** The game's own painted materials (other towns' planks, plaster and stone), lit as a room. */
const adopted = new WeakMap<THREE.Material, THREE.MeshStandardMaterial>();
const all = new Set<THREE.MeshStandardMaterial>();
export function adopt(src: THREE.Material): THREE.MeshStandardMaterial {
  let m = adopted.get(src);
  if (!m) {
    const s = src as THREE.MeshStandardMaterial;
    m = new THREE.MeshStandardMaterial({ map: s.map ?? white, normalMap: s.normalMap, roughnessMap: s.roughnessMap, roughness: s.roughness, metalness: s.metalness, side: s.side });
    if (s.normalMap) m.normalScale.copy(s.normalScale);
    roomed(m);
    m.name = `room ${s.name || 'painted'}`;
    m.envMap = env;
    adopted.set(src, m);
    all.add(m);
  }
  return m;
}

/** A surface's twin for one room of the open world: the same pictures, that room's own light. */
export function lodge(src: THREE.MeshStandardMaterial, room: LiveRoom) {
  const m = src.clone();
  m.defines = { ...src.defines, ROOM_LIVE: 1 };
  delete m.defines.ROOM_MIRROR;
  m.userData.room = room;
  m.onBeforeCompile = hook;
  m.envMap = room.uStock.value;
  m.shadowSide = THREE.DoubleSide;
  return m;
}

// ---- the room as its polished things see it ---------------------------------------------
let env: THREE.Texture | null = null;
export function setMirrorOf(t: THREE.Texture | null) {
  env = t;
  for (const m of [...made.values(), ...all]) {
    if (!m.envMap !== !t) m.needsUpdate = true;
    m.envMap = t;
  }
}
/** Let go of the pictures (you are outdoors again); they load again with the next room. */
export function forgetSurfaces() {
  for (const m of made.values()) {
    for (const t of [m.map, m.normalMap]) if (t && t !== white) { t.dispose(); }
  }
}
Object.assign(shop, { surface, pictured, adopt });

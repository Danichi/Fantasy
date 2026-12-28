import * as THREE from 'three';
import { worldNoise } from './noise';

// One lighting model for everything (docs/ART-DIRECTION.md, rule 2): the
// "wild" look, after Breath of the Wild.
//
// three.js builds every MeshStandard/Physical material from shared shader
// chunks, so patching those chunks here restyles terrain, buildings, props,
// characters and creatures at once, including materials that add their own
// onBeforeCompile tweaks. Import this module before any material compiles.
//
//   - Soft cel light: lit faces sit on one bright plateau, shade on one cool
//     one, with a narrow soft band between (no hard cel step, no outlines).
//   - Low, broad specular: only metal really shines.
//   - Detailed textures: full texture detail, only a whisper of softening so
//     nothing reads as a photograph.
//   - A clean sky-coloured rim on grazing angles to separate silhouettes.

export const STYLE = {
  /** 0 = full texture detail, 1 = painterly flattening. */
  textureSoftness: { value: 0.08 },
  /** 0 = the soft two-tone cel light, 1 = true light falloff (scanned materials shade properly). */
  realism: { value: 0.72 },
  /** 0 dry .. 1 soaked: surfaces darken and turn glossy in the rain (the weather sets it). */
  wet: { value: 0 },
  /** inside a house of the open world (glen/homes/): people and things take the room's light, not the sky's.
      The camera's space into the room's; the room's half width, height, half depth, and 1 when you are in one; the light there, colour by colour. */
  room: { value: new THREE.Matrix4() },
  roomBox: { value: new THREE.Vector4() },
  roomR: { value: new THREE.Vector4() },
  roomG: { value: new THREE.Vector4() },
  roomB: { value: new THREE.Vector4() },
  rimColor: { value: new THREE.Color(0.78, 0.9, 1.0) },
  rimStrength: { value: 0.18 },
};

const S = THREE.ShaderChunk;

function patch(chunk: keyof typeof THREE.ShaderChunk, from: string, to: string) {
  const src = S[chunk];
  if (!src.includes(from)) {
    console.warn('[stylize] shader chunk changed, skipped:', chunk);
    return;
  }
  (S as Record<string, string>)[chunk] = src.replace(from, to);
}

// Direct light: soft two-tone ramp with a wrapped terminator.
patch(
  'lights_physical_pars_fragment',
  `float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;`,
  `float ndlRaw = dot( geometryNormal, directLight.direction );
	float dotNL = saturate( ndlRaw );
	// Wrapped diffuse pushed through a soft band: lit faces sit on a broad
	// plateau, the terminator is wide and gentle, backs stay in the cool fill.
	float wrapped = saturate( ( ndlRaw + 0.3 ) / 1.3 );
	// Soft cel: one bright plateau, one shade, a narrow soft band between them,
	// and a little of the true falloff kept so big curved forms still turn.
	// (A little light always reaches the shade side: it stays readable, never a hole.)
	float ramp = 0.1 + smoothstep( 0.36, 0.5, wrapped ) * 0.78 + wrapped * 0.12;
	// Realism: blend toward the true falloff, with a little wrap kept so the
	// terminator stays soft (sub-surface on plaster and cloth, skin, leaves).
	ramp = mix( ramp, saturate( ( ndlRaw + 0.08 ) / 1.08 ), uStyleRealism );
	vec3 irradiance = ramp * directLight.color;`,
);
// Broad, quiet specular.
patch(
  'lights_physical_pars_fragment',
  `reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;`,
  `reflectedLight.directSpecular += irradiance * dotNL * specularBRDF * material.multiScatteringCompensation * mix( mix( 0.35, 1.0, material.metalness ), 1.0, uStyleRealism );`,
);

// The sky's reflection in something rough is as good as the light it casts on
// it, which has just been read: don't look the sky up twice (nearly every
// surface in the world is this rough).
patch(
  'lights_fragment_maps',
  `vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );`,
  `vec3 iblRadiance;
		if ( material.roughness > 0.7 ) iblRadiance = iblIrradiance * RECIPROCAL_PI;
		else iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );`,
);

// A room that stands in the open world lets the sun in only at its windows (rooms/shade.ts).
patch(
  'lights_fragment_begin',
  `getDirectionalLightInfo( directionalLight, directLight );`,
  `getDirectionalLightInfo( directionalLight, directLight );
		#ifdef ROOM_LIVE
		directLight.color = roomSun( vRoom );
		#endif`,
);
// And whoever is in it stands in its light.
(S as Record<string, string>).lights_fragment_maps += `
#if defined( STANDARD ) && defined( RE_IndirectDiffuse )
if ( uRoomBox.w > 0.0 ) {
	vec3 inAt = ( uRoomFrom * vec4( - vViewPosition, 1.0 ) ).xyz;
	if ( abs( inAt.x ) < uRoomBox.x && abs( inAt.z ) < uRoomBox.z && inAt.y < uRoomBox.y && inAt.y > - 1.0 ) {
		vec4 inN = vec4( 1.0, mat3( uRoomFrom ) * geometryNormal );
		irradiance = max( vec3( dot( uRoomR, inN ), dot( uRoomG, inN ), dot( uRoomB, inN ) ), vec3( 0.0 ) );
		iblIrradiance = vec3( 0.0 );
		#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
		radiance = irradiance * 0.3;
		#endif
	}
}
#endif
`;

// Texture sampling: full detail. (A material may ask for a whisper of the broad
// colour mixed in: define STYLE_SOFT and set userData.styleSoftness. It costs a
// second read of the texture, so nothing does by default.)
patch(
  'map_pars_fragment',
  `#ifdef USE_MAP
	uniform sampler2D map;
#endif`,
  `#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef STYLE_SOFT
uniform float uStyleSoftness;
#endif
uniform vec3 uStyleRim;
uniform float uStyleRimStrength;`,
);
patch(
  'map_fragment',
  `vec4 sampledDiffuseColor = texture2D( map, vMapUv );`,
  `vec4 sampledDiffuseColor = texture2D( map, vMapUv );
#ifdef STYLE_SOFT
	// Keep broad colour, soften fine detail and its contrast.
	sampledDiffuseColor.rgb = mix( sampledDiffuseColor.rgb, mix( texture2D( map, vMapUv, 3.5 ).rgb, sampledDiffuseColor.rgb, 0.35 ), uStyleSoftness );
#endif`,
);

// Rim light on grazing angles, on the lit side of the sky.
patch(
  'lights_fragment_end',
  `#if defined( RE_IndirectSpecular )`,
  `#if defined( STANDARD ) && !defined( STYLE_NO_RIM )
	{
		float rimNdv = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) );
		float rim = smoothstep( 0.55, 0.95, rimNdv ) * saturate( geometryNormal.y * 0.5 + 0.6 );
		reflectedLight.directDiffuse += uStyleRim * rim * uStyleRimStrength * material.diffuseColor;
	}
#endif
#if defined( RE_IndirectSpecular )`,
);

// Polished and wet things. `material.userData.wet` (0 matt .. 1 a sheet of water),
// or `surfaceGloss` set by the material's own shader, travels to the screen pass
// in the picture's alpha, above 1; there it takes up a reflection of what is on
// screen (render/post.ts). It can be changed at any time and costs nothing else.
patch(
  'opaque_fragment',
  `diffuseColor.a = 1.0;`,
  `#if defined( STANDARD )
	diffuseColor.a = 1.0 + ( surfaceGloss < 0.0 ? uStyleGloss : surfaceGloss );
#else
	diffuseColor.a = 1.0;
#endif`,
);

// Weathered buildings (materials that define STYLE_WEATHER; roofs add
// STYLE_ROOF): no two walls quite the same colour, faint rain streaks down
// the plaster and stone, moss and lichen on what faces the sky. All from
// world position, so it is free of extra textures and survives batching.
(S as Record<string, string>).common += `
#if defined( STANDARD ) || defined( PHYSICAL )
uniform float uStyleRealism;
uniform float uStyleWet;
uniform float uStyleGloss;
uniform mat4 uRoomFrom; uniform vec4 uRoomBox, uRoomR, uRoomG, uRoomB;
// How much a surface mirrors what stands on it: a shader may set its own, pixel by pixel.
#define SURFACE_GLOSS
float surfaceGloss = -1.;
#endif
#ifdef STYLE_WEATHER
varying vec3 vStyleWorld;
varying float vStyleUp;
uniform sampler2D uStyleNoise;
// (value noise out of the white-noise channel of render/noise.ts, at a level
// worked out once: a read inside a branch must not ask for its own on Direct3D)
float styleLod = 0.0;
float styleNoise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  return textureLod(uStyleNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0, styleLod).a;
}
#endif
`;
patch(
  'project_vertex',
  `gl_Position = projectionMatrix * mvPosition;`,
  `gl_Position = projectionMatrix * mvPosition;
#ifdef STYLE_WEATHER
  vec4 styleW = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    styleW = instanceMatrix * styleW;
  #endif
  vStyleWorld = ( modelMatrix * styleW ).xyz;
  vStyleUp = normalize( mat3( modelMatrix ) * objectNormal ).y;
#endif`,
);
patch(
  'color_fragment',
  `#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )`,
  `#ifdef STYLE_WEATHER
	{
		vec3 w = vStyleWorld;
		styleLod = max( 0.0, log2( length( fwidth( w ) ) + 1e-4 ) );
		// Broad drift: each house and wall a shade warmer, cooler, older.
		diffuseColor.rgb *= mix( 0.9, 1.07, styleNoise( w.xz * 0.06 + 3.1 ) );
		// Rain streaks running down walls.
		float wall = 1.0 - smoothstep( 0.35, 0.7, abs( vStyleUp ) );
		if ( wall > 0.0 ) {
			float streak = styleNoise( vec2( ( w.x + w.z ) * 2.3, w.y * 0.35 ) ) * styleNoise( vec2( ( w.x - w.z ) * 0.9, w.y * 0.12 + 5.0 ) );
			diffuseColor.rgb *= 1.0 - wall * smoothstep( 0.25, 0.6, streak ) * 0.16;
		}
		// Large-scale grime and staining, so a scanned tile never shows its repeat.
		float grime = styleNoise( w.xz * 0.21 + w.y * 0.13 ) * 0.6 + styleNoise( vec2( w.x * 0.7 - w.z * 0.5, w.y * 0.45 ) ) * 0.4;
		diffuseColor.rgb *= mix( 1.04, 0.8, smoothstep( 0.45, 0.85, grime ) );
		float up = smoothstep( 0.3, 0.7, vStyleUp );
		if ( up > 0.0 ) {
		float moss = smoothstep( 0.55, 0.8, styleNoise( w.xz * 0.35 + 9.0 ) * 0.7 + styleNoise( w.xz * 1.7 ) * 0.3 );
		#ifdef STYLE_ROOF
			// Moss and lichen on the sky-facing slopes.
			diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.72, 0.9, 0.55 ), up * moss * 0.55 );
		#else
			// A little moss on ledges and sills that face the sky.
			diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.7, 0.86, 0.55 ), up * moss * 0.4 );
		#endif
		}
		// Rain: wet surfaces darken (and turn glossy, below).
		diffuseColor.rgb *= 1.0 - uStyleWet * mix( 0.22, 0.32, up );
	}
#endif
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )`,
);

// Rain makes weathered surfaces glossy (sky-facing ones most), so they catch
// the sky and the sun's highlight like wet stone.
patch(
  'roughnessmap_fragment',
  `#ifdef USE_ROUGHNESSMAP`,
  `#ifdef STYLE_WEATHER
	roughnessFactor *= 1.0 - uStyleWet * mix( 0.45, 0.7, smoothstep( 0.3, 0.7, vStyleUp ) );
#endif
#ifdef USE_ROUGHNESSMAP`,
);

// The uniforms above are declared in every standard shader (map_pars_fragment
// is always included), so feed them to every standard/physical material.
// Materials that set their own onBeforeCompile (terrain, grass, water...) get
// it wrapped, and the program cache key stays the inner function's source so
// different custom shaders never share a compiled program.
type Hook = (s: THREE.WebGLProgramParametersWithUniforms, r: THREE.WebGLRenderer) => void;
type Styled = { _styleInner?: Hook; _styleHook?: Hook; userData: Record<string, unknown> };
// A material can opt out of texture softening (already-painted textures) with
// userData.styleSoftness = 0, and take a stronger rim (characters: a bright
// silhouette against the world) with userData.styleRim.
const addStyleUniforms = (sh: THREE.WebGLProgramParametersWithUniforms, mat: Styled) => {
  const own = mat.userData.styleSoftness;
  sh.uniforms.uStyleSoftness = typeof own === 'number' ? { value: own } : STYLE.textureSoftness;
  sh.uniforms.uStyleRim = STYLE.rimColor;
  const rim = mat.userData.styleRim;
  sh.uniforms.uStyleRimStrength = typeof rim === 'number' ? { value: rim } : STYLE.rimStrength;
  sh.uniforms.uStyleRealism = STYLE.realism;
  sh.uniforms.uStyleWet = STYLE.wet;
  sh.uniforms.uRoomFrom = STYLE.room;
  sh.uniforms.uRoomBox = STYLE.roomBox;
  sh.uniforms.uRoomR = STYLE.roomR;
  sh.uniforms.uRoomG = STYLE.roomG;
  sh.uniforms.uRoomB = STYLE.roomB;
  sh.uniforms.uStyleNoise = { value: worldNoise() };
  sh.uniforms.uStyleGloss = { get value() { return typeof mat.userData.wet === 'number' ? mat.userData.wet : 0; } } as THREE.IUniform;
};
Object.defineProperty(THREE.MeshStandardMaterial.prototype, 'onBeforeCompile', {
  configurable: true,
  get(this: Styled) {
    return this._styleHook ?? ((sh: THREE.WebGLProgramParametersWithUniforms) => addStyleUniforms(sh, this));
  },
  set(this: Styled, fn: Hook) {
    this._styleInner = fn;
    this._styleHook = (sh, r) => {
      addStyleUniforms(sh, this);
      fn.call(this, sh, r);
    };
  },
});
// clone()/copy() keep a custom shader hook (three's Material.copy drops it).
const baseCopy = THREE.MeshStandardMaterial.prototype.copy;
THREE.MeshStandardMaterial.prototype.copy = function (this: THREE.MeshStandardMaterial & Styled, source: THREE.MeshStandardMaterial & Styled) {
  baseCopy.call(this, source);
  if (source._styleInner) this.onBeforeCompile = source._styleInner;
  return this;
} as typeof baseCopy;
THREE.MeshStandardMaterial.prototype.customProgramCacheKey = function (this: Styled) {
  return this._styleInner ? this._styleInner.toString() : 'style';
};

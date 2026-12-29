import * as THREE from 'three';
import type { Flame, RoomKit } from './kit';
import { INTERIOR_AT } from './place';

// What hangs in the air of a room: sunbeams with the window's bars in them,
// dust that shows only where a beam crosses it, and the fires.
//
// A beam is worked out, not marched: a window and the sun's direction make a
// slanted box, a line of sight crosses it from here to there, and how much of
// that stretch lies behind a bar has a plain formula. So beams are clean at
// any size, cost a few dozen sums a pixel, and are drawn at half the
// resolution over the finished picture, stopped by its depth.

const MAX = 24;
/** Shared by the beams and the dust: each window as centre+width, up-size+arch, and the sun in its own frame. */
const WINDOWS = {
  uWinC: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) },
  uWinU: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) },
  uWinN: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) },
  uWinBars: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) },
  uWinCount: { value: 0 },
  /** toward the sun, in the room */
  uSun: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color() },
  uT: { value: 0 },
};
const WINDOW_GL = /* glsl */ `
uniform vec4 uWinC[${MAX}], uWinU[${MAX}], uWinN[${MAX}], uWinBars[${MAX}];
uniform vec3 uSun, uSunColor;
// A point in a window's own frame, slid back along the sun: across, up, and depth into the room.
vec3 winAt( int i, vec3 p ) {
  vec3 d = p - uWinC[i].xyz, u = uWinU[i].xyz, n = uWinN[i].xyz, v = cross( n, u );
  float s = dot( uSun, n ), deep = dot( d, n );
  return vec3( dot( d, u ) - deep * dot( uSun, u ) / s, dot( d, v ) - deep * dot( uSun, v ) / s, deep );
}
`;

const BEAM_VERT = /* glsl */ `
attribute float aWin;
varying vec3 vAt; flat varying int vWin;
${WINDOW_GL}
uniform float uFloor;
void main() {
  int i = int( aWin + 0.5 );
  vWin = i;
  vec3 n = uWinN[i].xyz, u = uWinU[i].xyz;
  float s = dot( uSun, n );
  // The slanted box from the glass down to where its top edge meets the floor.
  float reach = s < -0.02 ? min( uWinN[i].w, ( uWinC[i].y + uWinU[i].w - uFloor ) / max( 0.02, uSun.y ) * -s + 0.3 ) : 0.0;
  vec3 p = uWinC[i].xyz + u * position.x * uWinC[i].w + cross( n, u ) * position.y * uWinU[i].w;
  p += ( s < -0.02 ? uSun / s : vec3( 0.0 ) ) * position.z * reach;
  vAt = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 );
}`;
const BEAM_FRAG = /* glsl */ `
precision highp float;
varying vec3 vAt; flat varying int vWin;
${WINDOW_GL}
uniform vec3 uEyeAt; uniform float uT, uFog;
#ifdef STOPPED
uniform sampler2D tDepth; uniform mat4 uUnproject; uniform vec2 uSize;
#endif
float h31( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float n3( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( h31( i ), h31( i + vec3( 1, 0, 0 ) ), f.x ), mix( h31( i + vec3( 0, 1, 0 ) ), h31( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( h31( i + vec3( 0, 0, 1 ) ), h31( i + vec3( 1, 0, 1 ) ), f.x ), mix( h31( i + vec3( 0, 1, 1 ) ), h31( i + 1.0 ), f.x ), f.y ), f.z );
}
// How much of the way from a to b lies behind bars set every p metres, w wide.
float barred( float a, float b, float p, float w ) {
  if ( p <= 0.0 ) return 0.0;
  a = a / p + 0.5; b = b / p + 0.5;
  float c = w / p, Fa = floor( a ) * c + clamp( fract( a ) - 0.5 + c * 0.5, 0.0, c ), Fb = floor( b ) * c + clamp( fract( b ) - 0.5 + c * 0.5, 0.0, c );
  float len = b - a;
  // Looking almost along the bars: soften to what a finger's width either side has.
  if ( abs( len ) < 0.02 ) { float m = ( a + b ) * 0.5; return smoothstep( c * 0.5 + 0.03, c * 0.5 - 0.03, abs( fract( m ) - 0.5 ) ); }
  return ( Fb - Fa ) / len;
}
void main() {
  int i = vWin;
  vec3 ray = vAt - uEyeAt; float far = length( ray ); ray /= far;
  float hw = uWinC[i].w, hh = uWinU[i].w, s = dot( uSun, uWinN[i].xyz );
  if ( s > -0.02 ) discard;
  float stop = 1e4;
  #ifdef STOPPED
    vec2 uv = gl_FragCoord.xy / uSize;
    vec4 q = uUnproject * vec4( uv * 2.0 - 1.0, textureLod( tDepth, uv, 0.0 ).r * 2.0 - 1.0, 1.0 );
    stop = length( q.xyz / q.w );
  #endif
  // The line of sight in the beam's own frame is still a straight line.
  vec3 o = winAt( i, uEyeAt ), d = winAt( i, uEyeAt + ray ) - o;
  vec3 inv = 1.0 / ( d + vec3( 1e-6 ) );
  vec3 t0 = ( vec3( -hw, -hh, 0.02 ) - o ) * inv, t1 = ( vec3( hw, hh, uWinN[i].w ) - o ) * inv;
  vec3 lo = min( t0, t1 ), hi = max( t0, t1 );
  float a = max( max( lo.x, lo.y ), max( lo.z, 0.45 ) ), b = min( min( hi.x, hi.y ), min( hi.z, stop ) );
  if ( b <= a ) discard;
  vec3 pa = o + d * a, pb = o + d * b, mid = ( pa + pb ) * 0.5;
  vec4 bars = uWinBars[i];
  float open = ( 1.0 - barred( pa.x + bars.z, pb.x + bars.z, bars.x, 0.07 ) ) * ( 1.0 - barred( pa.y + bars.w, pb.y + bars.w, bars.y, 0.07 ) );
  // Dust drifts: thicker here, thinner there.
  vec3 w = uEyeAt + ray * ( a + b ) * 0.5;
  float dust = 0.6 + 0.8 * n3( w * 0.9 + vec3( uT * 0.03, -uT * 0.02, uT * 0.017 ) );
  // Thin air scatters forward: a beam is brightest looking up it, toward the glass.
  float c = dot( ray, uSun ), g = 0.62, phase = 0.32 + ( 1.0 - g * g ) / pow( 1.0 + g * g - 2.0 * g * c, 1.5 ) * 0.42;
  float fade = exp( -max( 0.0, mid.z ) * 0.11 );
  float edge = min( 1.0, ( b - a ) * 6.0 );
  gl_FragColor = vec4( uSunColor * ( ( 1.0 - exp( -( b - a ) * uFog ) ) * open * dust * phase * fade * edge ), 1.0 );
}`;

const COPY = /* glsl */ `varying vec2 vUv; uniform sampler2D tIn, tDepth; uniform vec2 uSize, uRange;
float away( vec2 uv ) { float d = textureLod( tDepth, uv, 0.0 ).r; return uRange.x * uRange.y / ( uRange.y - d * ( uRange.y - uRange.x ) ); }
void main() {
  // Half as fine as the picture: take it from the neighbours that stand as far off, so edges stay clean.
  vec2 p = vUv * uSize - 0.5, f = fract( p ), b = floor( p ) + 0.5; float here = away( vUv ), sum = 0.0; vec3 c = vec3( 0.0 );
  for ( int i = 0; i < 4; i ++ ) {
    vec2 o = vec2( i == 1 || i == 3 ? 1.0 : 0.0, i > 1 ? 1.0 : 0.0 ), uv = ( b + o ) / uSize, m = mix( 1.0 - f, f, o );
    float w = ( m.x * m.y + 0.002 ) / ( 0.02 + abs( away( uv ) - here ) / here );
    c += textureLod( tIn, uv, 0.0 ).rgb * w; sum += w;
  }
  gl_FragColor = vec4( c / sum, 0.0 );
}`;

const DUST_VERT = /* glsl */ `
attribute vec4 aSeed;
${WINDOW_GL}
uniform vec3 uLo, uHi; uniform float uT, uPx; uniform int uWinCount;
varying float vB;
void main() {
  vec3 span = uHi - uLo;
  vec3 p = uLo + mod( aSeed.xyz * span + vec3( sin( uT * 0.11 + aSeed.w * 40.0 ), -uT * 0.012 * ( 0.4 + aSeed.w ), cos( uT * 0.09 + aSeed.w * 70.0 ) ) * vec3( 0.35, 1.0, 0.35 ), span );
  float lit = 0.0;
  for ( int i = 0; i < ${MAX}; i ++ ) {
    if ( i >= uWinCount ) break;
    if ( dot( uSun, uWinN[i].xyz ) > -0.02 ) continue;
    vec3 q = winAt( i, p );
    vec2 e = smoothstep( vec2( 0.0 ), vec2( 0.05 ), vec2( uWinC[i].w, uWinU[i].w ) - abs( q.xy ) );
    lit += e.x * e.y * step( 0.0, q.z );
  }
  vec4 mv = modelViewMatrix * vec4( p, 1.0 );
  vB = min( lit, 1.0 ) * ( 0.35 + 0.65 * abs( sin( uT * ( 0.6 + aSeed.w ) + aSeed.w * 90.0 ) ) );
  gl_Position = lit > 0.0 ? projectionMatrix * mv : vec4( 2.0, 2.0, 2.0, 1.0 );
  gl_PointSize = clamp( uPx * ( 0.004 + 0.006 * aSeed.w ) / -mv.z, 1.0, 5.0 );
}`;
const DUST_FRAG = /* glsl */ `
varying float vB; uniform vec3 uSunColor;
void main() { vec2 c = gl_PointCoord - 0.5; gl_FragColor = vec4( uSunColor * vB * 0.16 * smoothstep( 0.5, 0.1, length( c ) ), 1.0 ); }`;

const FIRE_VERT = /* glsl */ `
attribute vec4 aAt; attribute float aKind;
varying vec2 vP; varying float vKind, vSeed;
uniform float uT;
void main() {
  vP = position.xy * 2.0; vKind = aKind; vSeed = fract( aAt.x * 7.3 + aAt.z * 3.7 );
  vec4 c = modelViewMatrix * vec4( aAt.xyz, 1.0 );
  // A quad that faces you; flames keep upright.
  c.xy += position.xy * aAt.w * 6.4;
  c.z += aAt.w * 0.5;
  gl_Position = projectionMatrix * c;
}`;
const FIRE_FRAG = /* glsl */ `
varying vec2 vP; varying float vKind, vSeed;
uniform float uT, uBurn;
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float nz( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + 1.0 ), f.x ), f.y ); }
void main() {
  // vP: -1..1 over a square 6.4 flame-heights wide; the flame itself is the middle.
  vec2 p = vP * 3.2; float t = uT * ( 1.0 + vSeed * 0.3 ) + vSeed * 50.0;
  float flick = 0.86 + 0.14 * nz( vec2( t * 5.0, vSeed * 9.0 ) );
  vec3 cold = vec3( 0.35, 1.0, 0.72 ), hot = vKind > 3.5 ? cold : vec3( 1.0, 0.56, 0.2 );
  float r = length( p );
  vec3 col = hot * ( 0.055 * flick * exp( -r * 1.35 ) + 0.018 * max( 0.0, 1.0 - r / 3.2 ) );
  if ( vKind < 2.5 || vKind > 3.5 ) {
    bool fire = vKind > 1.5 && vKind < 2.5;
    float y = p.y + 0.5, wild = vKind < 0.5 ? 0.12 : 0.5;
    p.x += ( nz( vec2( y * 2.6 - t * 3.2, vSeed * 30.0 ) ) - 0.5 ) * y * wild * 2.0;
    if ( fire ) p.x += ( nz( vec2( y * 6.0 - t * 6.0, vSeed * 70.0 ) ) - 0.5 ) * y * 0.5;
    float w = ( vKind < 0.5 ? 0.17 : 0.27 ) * sqrt( max( 0.0, y * 4.0 ) ) * ( 1.0 - y ) * 1.4;
    float body = step( 0.0, y ) * smoothstep( w, w * 0.25, abs( p.x ) ) * smoothstep( 1.02, 0.7, y + ( fire ? nz( vec2( p.x * 5.0, t * 4.0 ) ) * 0.5 : 0.0 ) );
    float core = smoothstep( 0.5, 0.05, y ) * 0.4 + 0.6;
    vec3 f = mix( vec3( 3.6, 1.1, 0.22 ), vec3( 6.5, 4.4, 1.9 ), core * smoothstep( w, 0.0, abs( p.x ) ) );
    if ( vKind > 3.5 ) f = mix( vec3( 0.2, 2.4, 1.6 ), vec3( 2.4, 5.0, 4.0 ), core * smoothstep( w, 0.0, abs( p.x ) ) );
    // The root of a candle's flame is blue and thin.
    f *= mix( 0.25, 1.0, smoothstep( 0.0, 0.22, y ) );
    col += f * body * ( fire ? 0.75 : 1.0 );
  }
  gl_FragColor = vec4( col * uBurn, 1.0 );
}`;

// (the picture's alpha says how polished a thing is, render/stylize.ts: leave it alone)
const add = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
let quad: { scene: THREE.Scene; cam: THREE.OrthographicCamera; mat: THREE.ShaderMaterial; lay: THREE.ShaderMaterial; mesh: THREE.Mesh } | null = null;
let half: THREE.WebGLRenderTarget | null = null, whole: THREE.WebGLRenderTarget | null = null;

/** Materials are kept between visits, so entering a second room compiles nothing. */
let beamMat: THREE.ShaderMaterial | null = null, plainBeam: THREE.ShaderMaterial | null = null, dustMat: THREE.ShaderMaterial | null = null, fireMat: THREE.ShaderMaterial | null = null;
const beamUniforms = { ...WINDOWS, uFloor: { value: 0 }, uEyeAt: { value: new THREE.Vector3() }, uFog: { value: 0.05 }, tDepth: { value: null as THREE.Texture | null }, uUnproject: { value: new THREE.Matrix4() }, uSize: { value: new THREE.Vector2(1, 1) } };

/** Every flame of a room, in one draw. */
export function fires(flames: Flame[]) {
  const f = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
  f.index = q.index;
  f.setAttribute('position', q.getAttribute('position'));
  f.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(flames.flatMap((v) => [v.x, v.y, v.z, v.size])), 4));
  f.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(flames.map((v) => v.kind)), 1));
  f.instanceCount = flames.length;
  fireMat ??= new THREE.ShaderMaterial({ uniforms: { uT: WINDOWS.uT, uBurn: { value: 1 } }, vertexShader: FIRE_VERT, fragmentShader: FIRE_FRAG, ...add });
  const m = new THREE.Mesh(f, fireMat);
  m.frustumCulled = false;
  m.renderOrder = 8;
  return m;
}
/** Move the fires on (rooms in the open world; a room of its own does it in update). */
export const flicker = (dt: number) => { WINDOWS.uT.value += dt; };

export class RoomAir {
  readonly group = new THREE.Group();
  private beams: THREE.Mesh | null = null;
  private beamScene = new THREE.Scene();
  private dust: THREE.Points | null = null;
  private shining = false;
  private fires: THREE.Mesh | null = null;

  constructor(kit: Pick<RoomKit, 'portals' | 'flames' | 'lo' | 'hi'>, floor: number, dust: number, private stopped: boolean) {
    const wins = kit.portals.slice(0, MAX), g = new THREE.BufferGeometry();
    WINDOWS.uWinCount.value = wins.length;
    beamUniforms.uFloor.value = floor;
    wins.forEach((w, i) => {
      // (a round head is about a fifth less than its square: the beam is taken down a little to match)
      const cut = w.arch * 0.09;
      WINDOWS.uWinC.value[i].set(w.c[0] - w.v[0] * cut, w.c[1] - w.v[1] * cut, w.c[2] - w.v[2] * cut, w.hw * (w.arch ? 0.97 : 1));
      WINDOWS.uWinU.value[i].set(...w.u, w.hh - cut);
      const deep = Math.abs(w.n[1]) > 0.3 ? 40 : Math.abs(w.n[0]) > 0.5 ? kit.hi.x - kit.lo.x : kit.hi.z - kit.lo.z;
      WINDOWS.uWinN.value[i].set(...w.n, deep);
      // Bars: spacing across and up, and where the first stands.
      const [bx, by] = w.bars;
      WINDOWS.uWinBars.value[i].set(bx, by, bx && Math.round((2 * w.hw) / bx) % 2 ? bx / 2 : 0, by ? w.hh - cut : 0);
    });
    if (wins.length) {
      const box = new THREE.BoxGeometry(2, 2, 1).translate(0, 0, 0.5).toNonIndexed(), p = box.getAttribute('position'), pos = new Float32Array(p.count * 3 * wins.length), id = new Float32Array(p.count * wins.length);
      wins.forEach((_, i) => { pos.set(p.array as Float32Array, i * p.count * 3); id.fill(i, i * p.count, (i + 1) * p.count); });
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aWin', new THREE.BufferAttribute(id, 1));
      const make = (defines: Record<string, number>, side: THREE.Side, depthTest: boolean) => new THREE.ShaderMaterial({ uniforms: beamUniforms, vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, defines, side, depthTest, ...add });
      // Over the finished picture always the faces turned away: you may be standing in the beam.
      const mat = stopped ? (beamMat ??= make({ STOPPED: 1 }, THREE.BackSide, false)) : (plainBeam ??= make({}, THREE.FrontSide, true));
      this.beams = new THREE.Mesh(g, mat);
      this.beams.frustumCulled = false;
      this.beams.renderOrder = 6;
      if (stopped) this.beamScene.add(this.beams); else this.group.add(this.beams);
    }
    if (dust && wins.length) {
      const s = new Float32Array(dust * 4).map(() => Math.random()), d = new THREE.BufferGeometry();
      d.setAttribute('position', new THREE.BufferAttribute(new Float32Array(dust * 3), 3));
      d.setAttribute('aSeed', new THREE.BufferAttribute(s, 4));
      dustMat ??= new THREE.ShaderMaterial({ uniforms: { ...WINDOWS, uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() }, uPx: { value: 800 } }, vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, ...add });
      dustMat.uniforms.uLo.value.copy(kit.lo);
      dustMat.uniforms.uHi.value.copy(kit.hi);
      this.dust = new THREE.Points(d, dustMat);
      this.dust.frustumCulled = false;
      this.dust.renderOrder = 7;
      this.group.add(this.dust);
    }
    if (kit.flames.length) this.group.add((this.fires = fires(kit.flames)));
  }
  /** Where the sun stands (toward it) and the light it sends in. */
  sun(dir: THREE.Vector3, colour: THREE.Color, fog: number) {
    WINDOWS.uSun.value.copy(dir).normalize();
    WINDOWS.uSunColor.value.copy(colour);
    beamUniforms.uFog.value = fog;
    this.shining = colour.r + colour.g + colour.b > 0.01;
    if (this.beams) this.beams.visible = this.shining;
    if (this.dust) this.dust.visible = this.shining;
  }
  update(dt: number, camera: THREE.Camera, height: number) {
    WINDOWS.uT.value += dt;
    beamUniforms.uEyeAt.value.copy(camera.position).sub(INTERIOR_AT);
    if (dustMat) dustMat.uniforms.uPx.value = height;
  }
  /** Draw the beams over the finished picture (called with its depth, before it is tone-mapped). */
  draw(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, target: THREE.WebGLRenderTarget) {
    if (!this.stopped || !this.beams || !this.shining || !target.depthTexture) return;
    const w = Math.max(1, target.width >> 1), h = Math.max(1, target.height >> 1);
    half ??= new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    half.setSize(w, h);
    // (the picture cannot be drawn on while its own depth is being read: the beams are made fine beside it, then laid over)
    whole ??= new THREE.WebGLRenderTarget(target.width, target.height, { type: THREE.HalfFloatType, depthBuffer: false });
    whole.setSize(target.width, target.height);
    this.beamScene.position.copy(INTERIOR_AT);
    const u = beamUniforms;
    u.tDepth.value = target.depthTexture;
    u.uSize.value.set(w, h);
    u.uUnproject.value.copy(camera.projectionMatrixInverse);
    u.uEyeAt.value.copy(camera.position).sub(INTERIOR_AT);
    if (!quad) {
      const mat = new THREE.ShaderMaterial({ uniforms: { tIn: { value: null }, tDepth: { value: null }, uSize: { value: new THREE.Vector2() }, uRange: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: COPY, depthTest: false, depthWrite: false });
      const lay = new THREE.ShaderMaterial({ uniforms: { tIn: { value: null } }, vertexShader: mat.vertexShader, fragmentShader: 'varying vec2 vUv; uniform sampler2D tIn; void main() { gl_FragColor = texture2D( tIn, vUv ); }', depthTest: false, ...add });
      const scene = new THREE.Scene(), m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
      m.frustumCulled = false;
      scene.add(m);
      quad = { scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), mat, lay, mesh: m };
    }
    const auto = r.autoClear, clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), shadows = r.shadowMap.needsUpdate;
    r.shadowMap.needsUpdate = false;
    r.setRenderTarget(half);
    r.setClearColor(0, 0);
    r.autoClear = true;
    r.render(this.beamScene, camera);
    const q = quad.mat.uniforms;
    q.tIn.value = half.texture; q.tDepth.value = target.depthTexture; q.uSize.value.set(w, h); q.uRange.value.set(camera.near, camera.far);
    quad.mesh.material = quad.mat;
    r.setRenderTarget(whole);
    r.render(quad.scene, quad.cam);
    r.autoClear = false;
    r.setRenderTarget(target);
    quad.lay.uniforms.tIn.value = whole.texture;
    quad.mesh.material = quad.lay;
    r.render(quad.scene, quad.cam);
    r.autoClear = auto;
    r.setClearColor(clear, alpha);
    r.shadowMap.needsUpdate = shadows;
  }
  dispose() {
    this.beams?.geometry.dispose();
    this.dust?.geometry.dispose();
    this.fires?.geometry.dispose();
    half?.dispose();
    half = null;
    whole?.dispose();
    whole = null;
  }
}
/** How brightly the fires burn just now. */
export const burn = (k: number) => { if (fireMat) fireMat.uniforms.uBurn.value = k; };

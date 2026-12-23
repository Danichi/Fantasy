import { Temporal } from './temporal';
import { G } from '../core/settings';
import { Irradiance, indirectGL } from './irradiance';
import { surfaceGL, surfaceUniforms } from './surfaceWeather';
import {airUniforms,densityGL} from './atmosphere';
import { WaterOptics, waterGL } from './waterOptics';
import * as THREE from 'three';

/** How far into the Dark mirror the world looks (0..1; story/darkMirror.ts drives it). */
/** `floor`: the least it can be (the explorable Dark holds it at 1 while you're in it). */
export const DARK = { value: 0, floor: 0 };
/** The explorable Dark's murk: far things sink into a red-black haze (0 or 1). */
export const DARK_FOG = { value: 0 };
/**
 * The grounded look (docs/ART-DIRECTION.md): `real` blends the bright, washed
 * "wild" grade toward a cinematic one (deeper shade, warm highlights, grain);
 * `shafts` scales the sun's light shafts; `adapt` lets exposure follow the
 * scene's brightness like an eye (1) or holds it (0).
 */
export const GRADE = { real: { value: 0.7 }, shafts: { value: 1 }, adapt: { value: 1 } };

// ---------------------------------------------------------------------------
// Lean single-chain post-processing, replacing EffectComposer on Medium/High:
//   scene -> HDR target (MSAA, with depth)
//   bright pass + 3-level blur at 1/4 res -> bloom
//   final: aerial-perspective haze and drifting cloud shadows reconstructed
//          from depth, bloom, ACES tone mapping, the "wild" grade, vignette
// The wild look (after Breath of the Wild): strong blue distance haze, so
// hills stack in pale layers; bright, slightly washed-out colour; cool lifted
// shade; soft bloom. No outlines, no brush filters: textures and models stay
// clean and detailed.
// ---------------------------------------------------------------------------

const FS_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BRIGHT_FRAG = /* glsl */ `
  uniform sampler2D tColor; uniform float uThreshold;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tColor, vUv).rgb;
    // One NaN pixel would smear across the whole bloom; drop it here.
    if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
    // Encode bounded highlights in a normalized render target. This also keeps
    // invalid half-floats from propagating through four bilinear blur passes.
    c = clamp(c, vec3(0.), vec3(12.));
    float l = max(max(c.r, c.g), c.b);
    gl_FragColor = vec4((c/12.) * smoothstep(uThreshold, uThreshold * 1.8, l), 1.0);
  }`;

const BLUR_FRAG = /* glsl */ `
  uniform sampler2D tIn; uniform vec2 uDir;
  varying vec2 vUv;
  void main() {
    vec3 s = texture2D(tIn, vUv).rgb * 0.227;
    s += (texture2D(tIn, vUv + uDir * 1.385).rgb + texture2D(tIn, vUv - uDir * 1.385).rgb) * 0.316;
    s += (texture2D(tIn, vUv + uDir * 3.231).rgb + texture2D(tIn, vUv - uDir * 3.231).rgb) * 0.07;
    gl_FragColor = vec4(s, 1.0);
  }`;

// Sun shafts (after Mitchell, GPU Gems 3 ch. 13): a quarter-resolution mask
// of the open sky near the sun, blurred radially toward the sun's place on
// screen. Anything standing between you and the sun (trees, roofs, a window's
// frame) cuts the light into rays.
const SHAFT_MASK_FRAG = /* glsl */ `
  uniform sampler2D tColor, tDepth;
  uniform vec2 uSun; uniform float uAspect;
  varying vec2 vUv;
  void main() {
    float depth = texture2D(tDepth, vUv).r;
    vec3 c = texture2D(tColor, vUv).rgb;
    if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
    vec2 d = (vUv - uSun) * vec2(uAspect, 1.0);
    float near = exp(-dot(d, d) * 3.5);
    float open = depth >= 0.99999 ? 1.0 : 0.0;
    gl_FragColor = vec4(vec3(open * near * min(dot(c, vec3(0.3, 0.55, 0.15)), 4.0)), 1.0);
  }`;
const SHAFT_BLUR_FRAG = /* glsl */ `
  uniform sampler2D tIn; uniform vec2 uSun; uniform float uStep;
  varying vec2 vUv;
  void main() {
    vec2 delta = (vUv - uSun) * uStep / 40.0;
    vec2 uv = vUv;
    float decay = 1.0, sum = 0.0;
    float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    uv -= delta * j;
    for (int i = 0; i < 40; i++) {
      sum += texture2D(tIn, uv).r * decay;
      decay *= 0.965;
      uv -= delta;
    }
    gl_FragColor = vec4(vec3(sum / 40.0), 1.0);
  }`;
// Eye adaptation: the scene's log-average brightness from a sparse grid of
// taps, eased over time into a 1x1 target (ping-pong) the final pass reads.
const LUM_FRAG = /* glsl */ `
  uniform sampler2D tColor, tPrev; uniform float uRate;
  varying vec2 vUv;
  void main() {
    float sum = 0.0;
    for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) {
      vec2 uv = (vec2(float(x), float(y)) + 0.5) / 8.0;
      uv = mix(vec2(0.5), uv, 0.85);
      vec3 c = texture2D(tColor, uv).rgb;
      if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
      sum += log(clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.001, 3.0));
    }
    float lum = exp(sum / 64.0);
    float prev = texture2D(tPrev, vec2(0.5)).r;
    gl_FragColor = vec4(prev <= 0.0 ? lum : mix(prev,lum,1.-exp(-uRate*(lum>prev?3.6:1.08))), 0.0, 0.0, 1.0);
  }`;

// Contact shading: scalable ambient obscurance (McGuire et al.) from the
// depth buffer alone, at half resolution. Normals come from depth
// derivatives; a jittered spiral of taps within AO_R metres darkens creases,
// eaves, wall feet and the ground under things. A depth-aware blur smooths
// the jitter before the final pass applies it.
const AO_FRAG = /* glsl */ `
  uniform sampler2D tDepth, tRadiance;
  uniform mat4 uProjInv;
  uniform vec2 uTexel; uniform float uProjScale;
  varying vec2 vUv;
  const float AO_R = 0.9;
  vec3 viewPos(vec2 uv, float depth) {
    vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    return v.xyz / v.w;
  }
  void main() {
    float depth = texture2D(tDepth, vUv).r;
    if (depth >= 0.99999) { gl_FragColor = vec4(1.,0.,0.,0.); return; }
    vec3 p = viewPos(vUv, depth);
    // Normal from the nearer neighbour on each axis (not dFdx, which straddles
    // 2x2 quads): flat ground seen at a low angle stays flat, with no stripes.
    vec3 pr = viewPos(vUv + vec2(uTexel.x, 0.0), texture2D(tDepth, vUv + vec2(uTexel.x, 0.0)).r);
    vec3 pl = viewPos(vUv - vec2(uTexel.x, 0.0), texture2D(tDepth, vUv - vec2(uTexel.x, 0.0)).r);
    vec3 pu = viewPos(vUv + vec2(0.0, uTexel.y), texture2D(tDepth, vUv + vec2(0.0, uTexel.y)).r);
    vec3 pd = viewPos(vUv - vec2(0.0, uTexel.y), texture2D(tDepth, vUv - vec2(0.0, uTexel.y)).r);
    vec3 dx = abs(pr.z - p.z) < abs(p.z - pl.z) ? pr - p : p - pl;
    vec3 dy = abs(pu.z - p.z) < abs(p.z - pd.z) ? pu - p : p - pd;
    vec3 n = normalize(cross(dx, dy));
    float ssR = min(AO_R * uProjScale / max(-p.z, 0.1), 60.0);
    if (ssR < 1.5 || -p.z > 140.0) { gl_FragColor = vec4(1.,0.,0.,0.); return; }
    float ang0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
    float sum = 0.0;
    vec3 indirect = vec3(0.);
    for (int i = 0; i < 8; i++) {
      float a = (float(i) + 0.5) / 8.0;
      float ang = ang0 + a * 13.0;
      vec2 suv = vUv + vec2(cos(ang), sin(ang)) * a * ssR * uTexel;
      vec3 q = viewPos(suv, texture2D(tDepth, suv).r);
      vec3 v = q - p;
      float vv = dot(v, v);
      float vn = dot(v, n) + p.z * 0.003 - 0.03; // a small bias that grows with distance (depth precision)
      float f = max(AO_R * AO_R - vv, 0.0);
      float weight=f*f*f*max(vn/(vv+.02),0.);
      sum+=weight;
      // Reuse the hemisphere taps to estimate a single diffuse bounce.
      // Reject the screen border, sky and extreme HDR emitters.
      if(weight>0. && all(greaterThan(suv,vec2(0.))) && all(lessThan(suv,vec2(1.)))){
        vec3 source=texture2D(tRadiance,suv).rgb;
        if(!any(isnan(source))&&!any(isinf(source)))
          indirect+=clamp(source,0.,2.)*min(weight,.45);
      }
    }
    float ao = max(0.0, 1.0 - sum * (6.0 / pow(AO_R, 6.0)) / 8.0);
    gl_FragColor = vec4(ao, indirect*.105);
  }`;

/** 3x3 blur that ignores taps across depth edges (keeps silhouettes crisp). */
const AO_BLUR_FRAG = /* glsl */ `
  uniform sampler2D tAO,tDepth; uniform vec2 uTexel;
  uniform mat4 uProjInv;
  float linearDepth(vec2 uv){
    vec4 p=uProjInv*vec4(uv*2.-1.,texture2D(tDepth,uv).r*2.-1.,1.);
    return -p.z/p.w;
  }
  varying vec2 vUv;
  void main() {
    float z=linearDepth(vUv);
    vec4 sum=vec4(0.);float wsum=0.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 uv=vUv+vec2(float(x),float(y))*uTexel;
      vec4 s=texture2D(tAO,uv);
      float w = 1.0 / (1.0 + abs(linearDepth(uv)-z)*12.);
      sum += s * w; wsum += w;
    }
    gl_FragColor = sum/wsum;
  }`;

const FINAL_FRAG = /* glsl */ `
  ${densityGL}
  uniform sampler2D tColor, tDepth, tBloom, tNoise;
  uniform mat4 uProjInv, uCamWorld;
  uniform vec3 uCamPos, uSunDir, uSunColor, uHazeColor;
  uniform float uNear, uFar, uTime, uExposure, uBloom, uHaze, uClouds, uMist, uClear;
  uniform sampler2D tAO; uniform float uAO;
  uniform vec2 uTexel;
  uniform float uDark;
  uniform float uDarkFog;
  uniform sampler2D tShafts, tLum;
  uniform float uReal, uShafts, uAdapt;
  uniform vec3 uShaftColor;
  varying vec2 vUv;

  vec3 aces(vec3 x) {
    const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }
  vec3 viewPos(vec2 uv, float depth) {
    vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    vec4 v = uProjInv * ndc;
    return v.xyz / v.w;
  }
  float noise2(vec2 p) { return texture2D(tNoise, p).r; }
  ${indirectGL}
  ${waterGL}
  ${surfaceGL}

  void main() {
    vec3 col = texture2D(tColor, vUv).rgb;
    if (any(isnan(col)) || any(isinf(col))) col = vec3(0.0);
    float depth = texture2D(tDepth, vUv).r;
    vec3 vp = viewPos(vUv, depth);
    vec3 wp = (uCamWorld * vec4(vp, 1.0)).xyz;
    vec3 ray = normalize(wp - uCamPos);
    bool sky = depth >= 0.99999;
    float dist = sky ? 3000.0 : length(wp - uCamPos);

    // Measure depth continuity in view space, before diverging at the skyline.
    vec3 dx=dFdx(vp),dy=dFdy(vp);
    float footprint=max(.00001,-vp.z*uTexel.y*uProjInv[1][1]*2.);
    float continuity=1.-smoothstep(4.,14.,max(abs(dx.z),abs(dy.z))/footprint);
    vec3 normal=mat3(uCamWorld)*cross(dx,dy);
    normal*=inversesqrt(max(dot(normal,normal),1e-18));
    if (!sky && uAO > 0.0 && dist < 140.0) {
      // Sample on the receiving side, away from the surface's own voxel.
      vec3 indirect=indirectAt(wp+normal*1.25);
      col+=indirect*.24*sqrt(clamp(col,0.,1.));
      vec4 contact=texture2D(tAO,vUv);
      float ao=contact.r;
      // Soft and cool, never black: occlusion tints toward a shaded blue-green.
      float k = uAO * (1.0 - smoothstep(70.0, 140.0, dist));
      // (The grounded grade keeps occlusion darker and less blue.)
      vec3 aoTint = mix(vec3(0.42, 0.46, 0.55), vec3(0.3, 0.29, 0.29), uReal);
      col *= mix(vec3(1.0), mix(aoTint, vec3(1.0), ao), k);
      col+=contact.gba*sqrt(clamp(col,0.,1.))*k*(1.-smoothstep(12.,42.,dist));
    }

    // Drifting cloud shadows on anything lit (ground, buildings, characters).
    if (!sky && uClouds > 0.0) {
      float shade=cloudShade(wp,uSunDir);
      // Warm the grass and foliage at grazing sun angles. Their custom
      // materials otherwise retain midday chroma during twilight.
      float dusk=(1.-smoothstep(.18,.48,uSunDir.y))*uClouds;
      float green=smoothstep(.01,.18,col.g-max(col.b,col.r*.77));
      col*=mix(vec3(1.),vec3(1.03,.65,.61),dusk*green);
      col*=mix(vec3(1.),vec3(.715,.766,.844),shade*uClouds);
    }

    if(!sky){
      col=surfaceWeather(col,wp,ray,normal,dist,continuity,texture2D(tColor,vUv).a);
      for(int i=0;i<4;i++){
        vec3 v=lamps[i].xyz-wp;
        float r=length(v);
        if(r<lamps[i].w&&r>.01){
          float falloff=1.-smoothstep(.0,lamps[i].w,r);
          col+=glow[i]*falloff*falloff*max(0.,dot(normal,v/r))*sqrt(clamp(col,0.,1.))/(1.+r*r);
        }
      }
    }

    // Aerial perspective: exponential haze thinning with altitude, warmer
    // and brighter toward the sun.
    float sunAmt = pow(max(dot(ray, uSunDir), 0.0), 6.0);
    vec3 haze = mix(uHazeColor, uSunColor, sunAmt * 0.55);
    if (!sky) {
      // Analytic height fog integrated along the view ray: dense in the
      // valleys, thin up high, correct from any camera altitude.
      const float k = 0.018;
      float camH = max(uCamPos.y, -5.0);
      float dy = ray.y * dist;
      float amount = abs(dy) > 0.05
        ? uHaze * exp(-k * camH) * (1.0 - exp(-k * dy)) / (k * ray.y)
        : uHaze * exp(-k * camH) * dist;
      // Keep nearby architecture clear in fair weather; storms and the Dark
      // retain close fog. The distant silhouettes still form blue layers.
      float nearClear = mix(smoothstep(12.0, 80.0, dist), 1.0, clamp((uHaze - 0.003) / 0.006 + uMist, 0.0, 1.0));
      // Integrate a broken low blanket of mist along the visible segment.
      if(valleyMist>.01 && dist>3.){
        float segment=min(340.,dist)/6.;
        for(int i=0;i<6;i++){
          vec3 p=uCamPos+ray*(float(i)+.5)*segment;
          float wisps=noise2((p.xz-vec2(airDrift,.32*airDrift)*.35)*.0027);
          float height=exp(-max(0.,p.y-2.)*.087);
          amount+=height*valleyMist*segment*.009*smoothstep(.18,.79,wisps);
        }
      }
      float f = 1.0 - exp(-max(amount, 0.0) * nearClear);
      // Distant land loses saturation and turns blue long before the haze
      // swallows it: hills stack in pale layers (aerial perspective).
      float farL = dot(col, vec3(0.3, 0.55, 0.15));
      float far = smoothstep(80.0, 850.0, dist);
      col = mix(col, vec3(farL) * mix(vec3(1.0), uHazeColor * 1.2, 0.6), far * 0.52 * (1.0 - uClear));
      // uMist (the Gravewood's cursed fog) lets the haze swallow everything.
      col = mix(col, haze, clamp(f, 0.0, mix(0.92, 0.995, uMist)));
    } else {
      // Soft horizon haze on the sky itself.
      float horizon = 1.0 - smoothstep(0.0, 0.22, ray.y);
      col = mix(col, haze * 1.05, horizon * 0.55 * (1.0 - 0.7 * uClear));
      col = mix(col, haze, uMist);
    }

    // Short-range, world-space scattering through gaps in foliage and arches.
    // The directional depth map is shared with the submerged light pass.
    #if defined(WATER_SHADOW) && defined(AIR_LIGHT)
    if(waterLight>.02 && uCamPos.y>=waterLevel && dist>1.){
      float span=min(dist,36.);
      float stepSize=span/8.;
      float lit=0.;
      float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
      for(int i=0;i<8;i++){
        vec3 p=uCamPos+ray*((float(i)+jitter)*stepSize);
        lit+=litWater(p)*exp(-.028*max(0.,p.y-8.));
      }
      float phase=.24+.76*pow(max(0.,dot(ray,uSunDir)),4.);
      float strength=waterLight*(.0015+.006*valleyMist)*(1.-.84*overcast);
      col+=uSunColor*phase*lit*stepSize*strength;
    }
    #endif
    col += texture2D(tBloom, vUv).rgb * (12. * uBloom);
    // Sun shafts: light in the air, cut by whatever stands in front of the sun.
    col += texture2D(tShafts, vUv).r * mix(uShaftColor, uSunColor, 0.6) * uShafts;
    vec3 waterResult = waterComposite(col,wp,ray,depth);
    if (!any(isnan(waterResult)) && !any(isinf(waterResult))) col = waterResult;
    col+=lampFog(ray,dist,uCamPos,valleyMist);
    // Eye adaptation: bright noon and a dark hall settle toward the same middle.
    float avgL = texture2D(tLum, vec2(0.5)).r;
    float adapt = avgL > 0.0 ? clamp(0.2 / avgL, 0.7, 1.3) : 1.0;
    col = aces(col * uExposure * mix(1.0, adapt, uAdapt));

    // The wild grade: bright and a little washed out, warm light, cool lifted shade.
    vec3 base = col;
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    vec3 wild = mix(vec3(luma), col, 1.14);
    wild = mix(wild, wild * vec3(1.03, 1.01, 0.96), smoothstep(0.35, 1.0, luma));
    // Shade never sinks to black: it lifts toward a soft sky blue.
    wild += vec3(0.022, 0.034, 0.055) * (1.0 - smoothstep(0.0, 0.45, luma));
    wild = mix(wild, wild * vec3(0.94, 0.99, 1.06), 1.0 - smoothstep(0.0, 0.4, luma));
    // A gentle S-curve that keeps the highlights soft.
    wild = wild * wild * (3.0 - 2.0 * wild) * 0.22 + wild * 0.78;
    // The grounded grade: real contrast, shade that sinks toward a cool dark
    // (never pure black), warm sunlit highlights, restrained saturation.
    vec3 real = mix(vec3(luma), base, 1.06);
    real = mix(real * vec3(0.9, 0.96, 1.06), real * vec3(1.06, 1.0, 0.9), smoothstep(0.15, 0.85, luma));
    real = real * real * (3.0 - 2.0 * real) * 0.42 + real * 0.58;
    real += vec3(0.008, 0.011, 0.016) * (1.0 - smoothstep(0.0, 0.25, luma));
    col = mix(wild, real, uReal);
    // The Dark mirror (story): the same world, drained and bruised, a red-black sky, ash on the air.
    if (uDark > 0.001) {
      float ld = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 dk = mix(vec3(ld) * vec3(0.62, 0.52, 0.78), col * vec3(0.55, 0.42, 0.7), 0.25);
      if (sky) dk = mix(vec3(0.16, 0.03, 0.05), vec3(0.42, 0.08, 0.1), smoothstep(0.2, 0.9, vUv.y)) + ld * 0.08;
      vec2 pxd = vUv / uTexel;
      float ash = step(0.996, noise2(pxd / 3.0 + vec2(0.0, uTime * 40.0)));
      dk += ash * vec3(0.5, 0.4, 0.45);
      dk *= 0.92 + 0.08 * sin(uTime * 2.3 + noise2(pxd / 120.0) * 6.0);
      // The explorable Dark: the land a shade darker, and far things sinking into a red-black murk.
      if (uDarkFog > 0.0 && !sky) {
        float murk = smoothstep(20.0, 230.0, dist);
        dk = mix(dk, dk * 0.8, uDarkFog);
        dk = mix(dk, vec3(0.2, 0.065, 0.1) + ld * 0.06, murk * 0.82 * uDarkFog);
      }
      col = mix(col, dk, uDark);
    }
    // Vignette, and a whisper of film grain in the grounded grade.
    vec2 q = vUv - 0.5;
    col *= 1.0 - dot(q, q) * (0.2 + uReal * 0.35 + uDark * 1.1);
    float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime * 7.31) * 97.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    // Film grain belongs in display space. Applying it before gamma magnified
    // tiny variations into flashing specks in the darkest parts of the frame.
    vec3 displayColor = pow(max(col, 0.0), vec3(1.0 / 2.2));
    displayColor += grain * 0.009 * uReal * smoothstep(0.0, 0.17, luma);
    gl_FragColor = vec4(max(displayColor, 0.0), 1.0);
  }`;

function noiseTexture() {
  const N = 256;
  const data = new Uint8Array(N * N * 4);
  // Tileable value noise from a few octaves of wrapped lattice noise.
  const rnd = (x: number, y: number) => {
    const s = Math.sin((x % N) * 127.1 + (y % N) * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const vn = (x: number, y: number, f: number) => {
    const X = (x / N) * f, Y = (y / N) * f;
    const xi = Math.floor(X), yi = Math.floor(Y), xf = X - xi, yf = Y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const w = (a: number, b: number) => rnd(((a % f) + f) % f * 17, ((b % f) + f) % f * 17);
    return (w(xi, yi) * (1 - u) + w(xi + 1, yi) * u) * (1 - v) + (w(xi, yi + 1) * (1 - u) + w(xi + 1, yi + 1) * u) * v;
  };
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const n = vn(x, y, 4) * 0.5 + vn(x, y, 8) * 0.3 + vn(x, y, 16) * 0.2;
      const k = (y * N + x) * 4;
      data[k] = data[k + 1] = data[k + 2] = n * 255;
      data[k + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export class Post {
  readonly temporal=new Temporal();
  readonly indirect=new Irradiance();
  outdoors=true;
  private lastOutdoors=true;
  readonly water = new WaterOptics();
  private scene: THREE.WebGLRenderTarget;
  private bright: THREE.WebGLRenderTarget;
  private blurA: THREE.WebGLRenderTarget;
  private blurB: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private fsScene = new THREE.Scene();
  private brightMat: THREE.ShaderMaterial;
  private blurMat: THREE.ShaderMaterial;
  private aoMat: THREE.ShaderMaterial;
  private aoBlurMat: THREE.ShaderMaterial;
  private aoA: THREE.WebGLRenderTarget;
  private aoB: THREE.WebGLRenderTarget;
  private shaftA: THREE.WebGLRenderTarget;
  private shaftB: THREE.WebGLRenderTarget;
  private shaftMaskMat: THREE.ShaderMaterial;
  private shaftBlurMat: THREE.ShaderMaterial;
  private lum: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private lumMat: THREE.ShaderMaterial;
  private lumFlip = 0;
  private sunScreen = new THREE.Vector3();
  readonly finalMat: THREE.ShaderMaterial;
  private time = 0;

  constructor(private renderer: THREE.WebGLRenderer, samples: number) {
    const depthTexture = new THREE.DepthTexture(1, 1);
    depthTexture.type = THREE.UnsignedIntType;
    this.scene = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, depthTexture });
    const lo = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    const bloomTarget = () => new THREE.WebGLRenderTarget(1,1,{type:THREE.UnsignedByteType,depthBuffer:false});
    this.bright = bloomTarget();
    this.blurA = bloomTarget();
    this.blurB = bloomTarget();
    this.aoA = lo();
    this.aoB = lo();
    this.shaftA = lo();
    this.shaftB = lo();
    const one = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.lum = [one(), one()];
    this.shaftMaskMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: SHAFT_MASK_FRAG, uniforms: { tColor: { value: null }, tDepth: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 } } });
    this.shaftBlurMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: SHAFT_BLUR_FRAG, uniforms: { tIn: { value: null }, uSun: { value: new THREE.Vector2() }, uStep: { value: 1 } } });
    this.lumMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: LUM_FRAG, uniforms: { tColor: { value: null }, tPrev: { value: null }, uRate: { value: 0.05 } } });
    this.aoMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, fragmentShader: AO_FRAG,
      uniforms: { tRadiance:{value:null}, tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2(1, 1) }, uProjScale: { value: 300 } },
    });
    this.aoBlurMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: AO_BLUR_FRAG, uniforms: { tDepth:this.aoMat.uniforms.tDepth, uProjInv:this.aoMat.uniforms.uProjInv, tAO: { value: null }, uTexel: { value: new THREE.Vector2(1, 1) } } });
    this.brightMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: BRIGHT_FRAG, uniforms: { tColor: { value: null }, uThreshold: { value: 1.6 } } });
    this.blurMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: BLUR_FRAG, uniforms: { tIn: { value: null }, uDir: { value: new THREE.Vector2() } } });
    this.finalMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT,
      fragmentShader: FINAL_FRAG,
      uniforms: {
        ...this.indirect.uniforms,...surfaceUniforms(),...this.water.uniforms,
        ...airUniforms(), tColor: { value: null }, tDepth: { value: null }, tBloom: { value: null }, tNoise: { value: noiseTexture() },
        uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
        uCamPos: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunColor: { value: new THREE.Color(1.0, 0.93, 0.78) }, uHazeColor: { value: new THREE.Color(0.72, 0.86, 0.96) },
        uNear: { value: 0.1 }, uFar: { value: 900 }, uTime: { value: 0 },
        uExposure: { value: 1.0 }, uBloom: { value: 0.3 }, uHaze: { value: 0.00072 }, uClouds: { value: 0.85 }, uMist: { value: 0 }, uClear: { value: 0 },
        tAO: { value: null }, uAO: { value: 0.75 },
        uTexel: { value: new THREE.Vector2(1, 1) }, uDark: DARK, uDarkFog: DARK_FOG,
        tShafts: { value: null }, tLum: { value: null }, uReal: GRADE.real, uShafts: { value: 0 }, uAdapt: GRADE.adapt,
        uShaftColor: { value: new THREE.Color(1, 0.85, 0.62) },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.finalMat);
    this.quad.frustumCulled = false;
    this.fsScene.add(this.quad);
    this.configure();
  }

  /** Follow the graphics settings. */
  configure() {
    const u = this.finalMat.uniforms, defines = this.finalMat.defines;
    u.uAO.value = G.ao ? 0.75 : 0;
    u.uBloom.value = G.bloom ? 0.3 : 0;
    if (G.airLight !== !!defines.AIR_LIGHT) {
      if (G.airLight) defines.AIR_LIGHT = 1;
      else delete defines.AIR_LIGHT;
      this.finalMat.needsUpdate = true;
    }
    this.temporal.on = G.antialias !== 'off';
    this.temporal.edges = G.antialias === 'smooth';
    const samples = G.antialias === 'best' ? 4 : 0;
    if (this.scene.samples !== samples) {
      this.scene.samples = samples;
      this.scene.dispose();
    }
    this.invalidate();
  }

  setSize(w: number, h: number) {
    this.temporal.resize(w,h);
    this.scene.setSize(w, h);
    this.water.image.setSize(w,h);
    (this.finalMat.uniforms.uTexel.value as THREE.Vector2).set(1 / w, 1 / h);
    const aw = Math.max(1, Math.floor(w / 2)), ah = Math.max(1, Math.floor(h / 2));
    this.aoA.setSize(aw, ah);
    this.aoB.setSize(aw, ah);
    (this.aoMat.uniforms.uTexel.value as THREE.Vector2).set(1 / aw, 1 / ah);
    (this.aoBlurMat.uniforms.uTexel.value as THREE.Vector2).set(1 / aw, 1 / ah);
    const bw = Math.max(1, Math.floor(w / 4)), bh = Math.max(1, Math.floor(h / 4));
    this.bright.setSize(bw, bh);
    this.blurA.setSize(bw, bh);
    this.blurB.setSize(bw, bh);
    this.shaftA.setSize(bw, bh);
    this.shaftB.setSize(bw, bh);
    this.shaftMaskMat.uniforms.uAspect.value = w / Math.max(1, h);
  }

  private pass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.fsScene, this.camera);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, sunDir: THREE.Vector3, dt: number) {
    const R = this.renderer;
    if(this.lastOutdoors!==this.outdoors){this.invalidate();this.lastOutdoors=this.outdoors;}
    this.finalMat.uniforms.outdoor.value=Number(this.outdoors);
    this.temporal.begin(camera,dt);
    const oldTone=R.toneMapping;
    try{this.draw(scene,camera,sunDir,dt);}
    finally{this.temporal.restore(camera);R.toneMapping=oldTone;}
  }
  invalidate(){this.indirect.reset();this.temporal.reset();}
  private draw(scene:THREE.Scene,camera:THREE.PerspectiveCamera,sunDir:THREE.Vector3,dt:number){
    const R=this.renderer;
    this.time += dt;

    R.toneMapping = THREE.NoToneMapping; // tone mapping happens in the final pass
    this.water.capture(R,scene,camera,this.scene);

    const shadows=!!this.water.uniforms.sunVisibility.value;
    if(shadows!==!!this.finalMat.defines.WATER_SHADOW){
      if(shadows)this.finalMat.defines.WATER_SHADOW=1;
      else delete this.finalMat.defines.WATER_SHADOW;
      this.finalMat.needsUpdate=true;
    }

    this.indirect.update(R,scene,camera,this.scene,dt,(m,t)=>this.pass(m,t));
    // Bloom: bright pass, then separable blur twice at 1/4 resolution.
    if (G.bloom) {
    this.brightMat.uniforms.tColor.value = this.scene.texture;
    this.pass(this.brightMat, this.bright);
    const bw = this.bright.width, bh = this.bright.height;
    let src = this.bright;
    for (let i = 0; i < 2; i++) {
      this.blurMat.uniforms.tIn.value = src.texture;
      (this.blurMat.uniforms.uDir.value as THREE.Vector2).set((1 + i) / bw, 0);
      this.pass(this.blurMat, this.blurA);
      this.blurMat.uniforms.tIn.value = this.blurA.texture;
      (this.blurMat.uniforms.uDir.value as THREE.Vector2).set(0, (1 + i) / bh);
      this.pass(this.blurMat, this.blurB);
      src = this.blurB;
    }
    }

    // Contact shading at half resolution, then a depth-aware blur.
    if (this.finalMat.uniforms.uAO.value > 0) {
      const a = this.aoMat.uniforms;
      a.tDepth.value = this.scene.depthTexture;
      a.tRadiance.value = this.scene.texture;
      (a.uProjInv.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
      a.uProjScale.value = this.aoA.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      this.pass(this.aoMat, this.aoA);
      this.aoBlurMat.uniforms.tAO.value = this.aoA.texture;
      this.pass(this.aoBlurMat, this.aoB);
    }

    const u = this.finalMat.uniforms;
    // Sun shafts, when the sun is in front of the camera (and above the horizon).
    this.sunScreen.copy(camera.position).addScaledVector(sunDir, 1000).project(camera);
    const facing = camera.getWorldDirection(new THREE.Vector3()).dot(sunDir);
    const sunUv = new THREE.Vector2(this.sunScreen.x * 0.5 + 0.5, this.sunScreen.y * 0.5 + 0.5);
    const onScreen = Math.max(0, 1 - Math.max(0, Math.max(Math.abs(sunUv.x - 0.5), Math.abs(sunUv.y - 0.5)) - 0.5) * 1.6);
    const shafts = (G.sunRays ? GRADE.shafts.value : 0) * Math.max(0, facing) * onScreen * THREE.MathUtils.smoothstep(sunDir.y, -0.02, 0.08);
    u.uShafts.value = shafts * 0.45 * (1 - .9 * u.overcast.value);
    if (shafts > 0.01) {
      const m = this.shaftMaskMat.uniforms;
      m.tColor.value = this.scene.texture;
      m.tDepth.value = this.scene.depthTexture;
      (m.uSun.value as THREE.Vector2).copy(sunUv);
      this.pass(this.shaftMaskMat, this.shaftA);
      const b = this.shaftBlurMat.uniforms;
      (b.uSun.value as THREE.Vector2).copy(sunUv);
      b.tIn.value = this.shaftA.texture;
      b.uStep.value = 1;
      this.pass(this.shaftBlurMat, this.shaftB);
      b.tIn.value = this.shaftB.texture;
      b.uStep.value = 0.35;
      this.pass(this.shaftBlurMat, this.shaftA);
    }
    u.tShafts.value = this.shaftA.texture;
    // Eye adaptation, eased over a second or so.
    const prev = this.lum[this.lumFlip], next = this.lum[1 - this.lumFlip];
    this.lumMat.uniforms.tColor.value = this.scene.texture;
    this.lumMat.uniforms.tPrev.value = prev.texture;
    this.lumMat.uniforms.uRate.value = Math.min(1, dt);
    this.pass(this.lumMat, next);
    this.lumFlip = 1 - this.lumFlip;
    u.tLum.value = next.texture;
    u.tAO.value = this.aoB.texture;
    u.tColor.value = this.scene.texture;
    u.tDepth.value = this.scene.depthTexture;
    u.tBloom.value = this.blurB.texture;
    (u.uProjInv.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
    (u.uCamWorld.value as THREE.Matrix4).copy(camera.matrixWorld);
    (u.uCamPos.value as THREE.Vector3).copy(camera.position);
    (u.uSunDir.value as THREE.Vector3).copy(sunDir);
    u.uTime.value = this.time;
    this.pass(this.finalMat, this.temporal.on ? this.temporal.frame : null);
    if (this.temporal.on) this.temporal.finish(this.scene.depthTexture!,this.water.image.depthTexture!,(m,t)=>this.pass(m,t));
  }
}

import * as THREE from 'three';
import { DARK_U } from '../../render/darkSky';

// What the Dark is made of. Every surface there is a scanned one, drawn from
// world position (triplanar), so nothing stretches and no two stones match:
// pale lichened limestone, black slate-hard rock with bone-white veins, ash.

const cache = new Map<string, THREE.Texture>();
const waits: Promise<unknown>[] = [];
/** A scan by path under /assets (cached; sRGB unless `data`). */
export function darkTex(path: string, data = false) {
  let t = cache.get(path);
  if (!t) {
    let done!: () => void;
    waits.push(new Promise<void>((r) => (done = r)));
    t = new THREE.TextureLoader().load(`/assets/${path}.webp`, () => done(), undefined, () => done());
    t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    cache.set(path, t);
  }
  return t;
}
/** Every scan asked for so far has arrived (or failed). */
export const darkTexturesReady = () => Promise.all(waits);

/** The scans the Dark uses: [albedo, normal, mean linear luminance of the albedo]. */
export const SCANS = {
  /** black rock with pale veins */
  slate: ['kings-road/cliff', 'kings-road/cliff-n', 0.045],
  /** fractured brown stone: light and shade for boulders and cliffs */
  rock: ['textures/scan/rock_albedo', 'textures/scan/rock_normal', 0.16],
  /** dressed ashlar, about four courses to the tile */
  ashlar: ['textures/scan/dungeon_wall_albedo', 'textures/scan/dungeon_wall_normal', 0.15],
  /** dark split-stone courses */
  courses: ['elder-glen/s', 'elder-glen/sn', 0.16],
  gravel: ['textures/scan/dirt_albedo', 'textures/scan/dirt_normal', 0.2],
  litter: ['textures/scan/forest_floor_albedo', 'textures/scan/forest_floor_normal', 0.13],
  bark: ['textures/scan/bark_albedo', 'textures/scan/bark_normal', 0.09],
  paving: ['elder-glen/paving', 'elder-glen/pavingn', 0.12],
} as const;
export type Scan = keyof typeof SCANS;

/** Noise and triplanar sampling. Needs `vDW` (world position) and `vDN` (world normal). */
export const darkGL = /* glsl */ `
uniform float dkNight, dkTime;
uniform vec3 dkSun;
float dH(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float dN(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(dH(i),dH(i+vec3(1,0,0)),f.x),mix(dH(i+vec3(0,1,0)),dH(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(dH(i+vec3(0,0,1)),dH(i+vec3(1,0,1)),f.x),mix(dH(i+vec3(0,1,1)),dH(i+vec3(1,1,1)),f.x),f.y),f.z); }
float dF(vec3 p){ return dN(p)*.52+dN(p*2.07+3.1)*.27+dN(p*4.3+7.7)*.14+dN(p*9.1)*.07; }
vec3 dBlend(vec3 n){ vec3 w=pow(abs(n),vec3(5.)); return w/(w.x+w.y+w.z); }
/** albedo from three sides */
vec3 dTri(sampler2D t,vec3 p,vec3 w){ return texture2D(t,p.zy).rgb*w.x+texture2D(t,p.xz).rgb*w.y+texture2D(t,p.xy).rgb*w.z; }
/** a normal map from three sides, bent onto the world normal n */
vec3 dTriN(sampler2D t,vec3 p,vec3 n,vec3 w,float k){
  vec3 a=texture2D(t,p.zy).xyz*2.-1., b=texture2D(t,p.xz).xyz*2.-1., c=texture2D(t,p.xy).xyz*2.-1.;
  return normalize(vec3(0.,a.y,a.x)*w.x*k+vec3(b.x,0.,b.y)*w.y*k+vec3(c.x,c.y,0.)*w.z*k+n);
}
/** crusts of lichen: x pale grey-green, y a little rust orange */
vec2 dLichen(vec3 p){
  float a=dF(p*1.7), b=dN(p*13.);
  float grey=smoothstep(.55,.66,a+.16*(b-.5))*smoothstep(.2,.55,dN(p*31.)+.25);
  float rust=smoothstep(.62,.72,dF(p*2.3+41.)+.14*(b-.5))*smoothstep(.25,.6,dN(p*27.));
  return vec2(grey,rust);
}
/** the violet that runs in the rock: thin wandering veins, few and far between */
float dVein(vec3 p,float width){
  vec3 q=p+vec3(dN(p*.9),dN(p*.9+9.),dN(p*.9+17.))*1.3;
  // (jagged up close, wide here and closed there: a crack, not a wire)
  q+=(vec3(dN(p*3.9),dN(p*3.9+5.),dN(p*3.9+11.))-.5)*.62+(vec3(dN(p*13.),dN(p*13.+5.),dN(p*13.+11.))-.5)*.16;
  float v=abs(dN(q*.33)-.5)*2., gate=smoothstep(.60,.74,dN(p*.045+3.)), open=smoothstep(.34,.72,dN(p*.85+31.));
  return smoothstep(width*(.25+1.5*open),0.,v)*gate*(.12+.88*open)*(.35+.65*dN(p*3.1+dkTime*.12));
}`;

export interface DarkSurface {
  scan: Scan;
  /** metres per tile */
  tile?: number;
  /** what the surface averages out to (linear); the scan gives it its light and shade */
  tint: THREE.ColorRepresentation;
  /** a second colour drifting through it */
  tint2?: THREE.ColorRepresentation;
  bump?: number;
  rough?: number;
  lichen?: number;
  veins?: number;
  /** stands still in object space instead (things that move or are instanced with their own size) */
  object?: boolean;
  /** GLSL run after the surface is coloured: may change `col`, `dn` (world normal), `dRough`, `dGlow` */
  extra?: string;
  /** GLSL declared before main */
  pars?: string;
  uniforms?: Record<string, THREE.IUniform>;
  /** any MeshStandardMaterial options */
  mat?: THREE.MeshStandardMaterialParameters;
}

/** A standard lit material, coloured and roughened from the scans in world space. Vertex colours, if used, multiply in. */
export function darkSurface(o: DarkSurface) {
  const [map, nor, mean] = SCANS[o.scan];
  const m = new THREE.MeshStandardMaterial({ roughness: o.rough ?? 0.92, metalness: 0, ...o.mat });
  m.userData.styleSoftness = 0;
  const uniforms: Record<string, THREE.IUniform> = {
    ...DARK_U,
    dMap: { value: darkTex(map) }, dNor: { value: darkTex(nor, true) },
    dTint: { value: new THREE.Color(o.tint) }, dTint2: { value: new THREE.Color(o.tint2 ?? o.tint) },
    ...o.uniforms,
  };
  const S = (1 / (o.tile ?? 3)).toFixed(4), F = (x: number) => x.toFixed(4);
  const key = 'dark:' + JSON.stringify([o.scan, o.tile, o.bump, o.lichen, o.veins, o.object, o.extra, o.pars]);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vDW, vDN;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w=vec4(transformed,1.); vec3 n=objectNormal;
        #ifdef USE_INSTANCING
          mat3 im=mat3(instanceMatrix); n=im*(n/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2])));
          w=instanceMatrix*w;
        #endif
        ${o.object ? `float dScale=1.;
        #ifdef USE_INSTANCING
          dScale=length(instanceMatrix[1].xyz);
        #endif
        vDW=position*dScale; vDN=objectNormal;` : `vDW=(modelMatrix*w).xyz; vDN=mat3(modelMatrix)*n;`}
      }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
      varying vec3 vDW, vDN;
      uniform sampler2D dMap, dNor; uniform vec3 dTint, dTint2;
      ${darkGL}
      float dRough; vec3 dn, dGlow=vec3(0.);
      ${o.pars ?? ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 dBase=normalize(vDN)*(gl_FrontFacing?1.:-1.), dw=dBlend(dBase), dp=vDW*${S};
      float dDist=length(vViewPosition);
      vec3 dS=dTri(dMap,dp,dw)/${F(mean)};
      float dL=dot(dS,vec3(.2126,.7152,.0722));
      vec3 dHue=mix(vec3(dL),dS,.35);
      float dDrift=smoothstep(.32,.68,dF(vDW*.23));
      vec3 col=mix(dTint,dTint2,dDrift)*mix(vec3(1.),dHue,.9);
      dn=dTriN(dNor,dp,dBase,dw,${F(o.bump ?? 1)});
      dRough=${F(o.rough ?? 0.92)};
      ${o.lichen ? `if(dDist<60.){ vec2 li=dLichen(vDW)*${F(o.lichen)}*smoothstep(-.35,.5,dBase.y)*(1.-smoothstep(35.,60.,dDist));
        col=mix(col,vec3(.36,.38,.33)*(.6+.5*dL),li.x*.62); col=mix(col,vec3(.42,.21,.055)*(.6+.5*dL),li.y*.55); }` : ''}
      ${o.veins ? `{ float vn=dVein(vDW,.022); col*=1.-.7*vn; dGlow+=vec3(.21,.10,1.)*vn*${F(o.veins)}; }` : ''}
      ${o.extra ?? ''}
      diffuseColor.rgb*=max(col,vec3(0.));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor=dRough;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.object ? `normal=normalize(normal+normalMatrix*(dn-dBase));` : `normal=normalize((viewMatrix*vec4(dn,0.)).xyz);`}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=dGlow;`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

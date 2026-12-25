import { GRAVEWOOD_GL } from './glenlands';
import { CROSSINGS, landscapeWaterAt } from '../landscape/layout';
// Exposed stones and the current share the same footprints. Water moves down +Z.
import * as T from 'three';
import { mulberry32 } from '../../core/math';
const bridge = CROSSINGS.find((c) => c.id === 'lantern-bridge')!;
export const arches = 5;
export const radiusRatio = 0.423;
export const crownDepth = 2.63;
const span = (2 * bridge.half) / arches;
const r = mulberry32(7319);
const sites: Array<[number, number, number]> = []; // x, z, radius
for (const [x, z, n, w] of [
  [807, 136, 14, 1.32],
  [826, 148, 19, 1.7],
  [837, 129, 17, 1.34],
  [815, 92, 11, 0.93],
  [801, 156, 14, 1.38],
  [832, 78, 13, 0.94],
]) {
  for (let j = 0; j < n; j++) sites.push([x + (r() - 0.5) * 11, z + (r() - 0.5) * 3.5, (0.25 + r() ** 2) * w]);
}
for (let j = 0; j < 172; j++) {
  const z = 61 + 98 * r();
  if (Math.abs(z - 113) < 8) continue;
  sites.push([820 + (j % 2 ? -1 : 1) * (20 + 4 * Math.sin(0.19 * z) + 4 * r()), z, 0.35 + r() ** 2 * 1.74]);
}
// The head of this reach is 60 cm higher than its foot. Use the same
// interpolated waterline for the visible rocks, physics and foam.
export const shoals = sites.map(([x, z, r]): [number, number, number, number] => [
  x,
  z,
  r,
  landscapeWaterAt(x, z, true, 'lantern')?.level ?? 1,
]);
let map: T.DataTexture;
export function currentField() {
  if (map) return map;
  const n = 576,
    h = 960,
    px = new Uint8Array(n * h * 4);
  // R is the stagnation band and G is the diverging train of standing waves.
  function obstruction(x: number, z: number, width: number, length: number) {
    const u = (x - 784) * 8,
      v = (z - 52) * 8;
    for (let j = Math.max(0, Math.floor(v - length * 8 - 17)); j < Math.min(h, v + length * 8 + 82); j++) {
      for (let i = Math.max(0, Math.floor(u - 50)); i < Math.min(n, u + 51); i++) {
        const dx = Math.abs(i - u) / 8,
          dz = (j - v) / 8;
        const dist = (Math.hypot(dx / width, dz / length) - 1) * width;
        const k = (j * n + i) * 4,
          after = Math.max(0, dz - length * 0.57);
        const slip = dx - width * 0.84 - 0.29 * after;
        px[k] = Math.max(px[k], 255 * Math.exp(-Math.max(0, dist) * 1.34));
        if (dz > 0) px[k + 1] = Math.max(px[k + 1], 255 * Math.exp((-slip * slip) / (0.21 + 0.21 * after) - after * 0.28));
        px[k + 2] = Math.max(px[k + 2], 255 * Math.exp(-Math.max(0, dist) * 0.39));
        px[k + 3] = 255;
      }
    }
  }
  for (const [x, z, w] of shoals) obstruction(x, z, w * 0.92, w * 0.8);
  for (let i = 1; i < arches; i++) obstruction(bridge.at[0] - bridge.half + i * span, bridge.at[1], 2.01, 7.92);
  map = new T.DataTexture(px, n, h);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipMapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
// The same optics for every other beck and pool: no bridge to reflect and no
// planar capture, but moving swell, a broken sky and tree line, and depth
// colour. The Gravewood's water is black with peat.
export const brookGL = `
 vec2 q=reach.xz;
 vec2 v=q*vec2(.093,.061)-vec2(.017,.041)*riverClock;
 vec2 swell=texture2D(normalMap,v).xy-.5;
 vec2 chop=texture2D(normalMap,v*3.1+swell*.62+riverClock*.05).xy-.5;
 float peat=1.-smoothstep(176.,236.,length((q-${GRAVEWOOD_GL})*vec2(.96,1.05)));
 float still=mix(1.,.38,peat);
 vec3 eye=normalize(cameraPosition-reach);
 vec2 disturbance=(swell*.62+chop*.55)*still;
 vec3 reflected=reflect(-eye,normalize(vec3(disturbance.x,1.,disturbance.y)));
 float treeLine=.17+.08*sin(reflected.x*9.+q.x*.05)+.06*sin(reflected.z*17.+q.y*.06)+.09*peat;
 float sky=smoothstep(treeLine-.08,treeLine+.16,reflected.y+.4*chop.y*still);
 vec3 reflection=mix(mix(vec3(.039,.083,.046),vec3(.045,.043,.036),peat),mix(vec3(.52,.676,.82),vec3(.42,.47,.47),peat),sky);
 vec3 bed=mix(vec3(.028,.112,.112),vec3(.03,.026,.016),peat);
 bed+=mix(vec3(.05,.085,.052),vec3(.018,.014,.006),peat)*(swell.x+swell.y+.5);
 float fresnel=.07+.8*pow(1.-clamp(abs(eye.y+disturbance.y),0.,1.),3.);
 vec3 flow=mix(bed,reflection,fresnel);
 flow+=vec3(.5,.6,.62)*smoothstep(.27,.46,chop.x+swell.y)*.16*still;
 // Hand over to the river's own surface at a confluence.
 float mid=110.+34.*sin(q.y*.018)+21.*sin(.034*q.y+1.)+27.*cos(.009*q.y);
 float open=q.y>-576.&&q.y<485.?smoothstep(12.,19.,abs(q.x-mid)):1.;
 diffuseColor=vec4(flow,mix(.86,.955,peat)*open);
`;
export const narrowsGL = `
 vec2 q=reach.xz,uv=(q-vec2(784.,52.))/vec2(72.,120.);
 vec2 v=q*vec2(.077,.045)-vec2(.013,.062)*riverClock;
 vec2 swell=texture2D(normalMap,v).xy-.5;
 vec2 chop=texture2D(normalMap,v*2.94+swell*.62+riverClock*.06).xy-.5;
 vec2 flowUV=vec2(q.x+.82*swell.x,q.y-1.68*riverClock+.34*chop.y);
 vec2 spray=texture2D(normalMap,flowUV*.75+chop*.86).xy-.5;
 vec3 obstacle=texture2D(obstructions,uv+(swell+chop)*.023+spray*.012).rgb;
 obstacle*=smoothstep(.0,.09,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
 float wake=obstacle.r*.72+obstacle.g*.69;
 float turbulence=dot(chop+spray,vec2(3.7,3.1));
 float bubbles=texture2D(normalMap,flowUV*1.15+spray*.84).r-.5;
 // Fine entrained air travels faster than the standing waves. Break
 // the edges into filaments while preserving a calmer centre channel.
 vec2 foamUV=vec2(flowUV.x*1.91,flowUV.y*.86)+chop*2.3+spray;
 float eddies=texture2D(normalMap,foamUV*.22).y-.5;
 float lace=texture2D(normalMap,foamUV*1.85+eddies).x-.5;
 float froth=smoothstep(.34,1.09,wake+(turbulence+6.*bubbles)*(.088+wake*.86)+.21*sin(7.*flowUV.y+16.*swell.x)*obstacle.b);
 froth*=.31+.69*smoothstep(-.13,.15,turbulence*.39+lace*2.+eddies*1.8);
 froth+=.36*obstacle.b*smoothstep(.11,.23,lace+eddies+.17*spray.y);
 vec3 eye=normalize(cameraPosition-reach);
 // A reflected ray crosses each of the two stone facades. Use the same
 // spring line and arch radius as the bridge builder, including the far side
 // visible through each arch. Fallback outside the planar capture.
 vec2 drift=q*vec2(.038,.117)-vec2(0.,riverClock*.085);
 vec2 windWave=texture2D(normalMap,drift+swell*.18).rg-.5;
 vec2 disturbance=windWave*.78+swell*.52+chop*.45+spray*(.32+wake);
 vec3 reflected=reflect(-eye,normalize(vec3(disturbance.x,1.,disturbance.y)));
 const vec2 centre=vec2(${bridge.at[0].toFixed(3)},${bridge.at[1].toFixed(3)});
 const float span=${span.toFixed(3)},radius=span*${radiusRatio},deck=${bridge.level.toFixed(3)};
 const float breadth=${(bridge.width * 0.5).toFixed(3)},halfSpan=${bridge.half.toFixed(3)};
 float shade=1.-smoothstep(breadth-1.,breadth+4.,abs(q.y-centre.y+swell.x*4.));
 float shelf=smoothstep(12.,31.,abs(q.x-centre.x)+swell.y*16.);
 vec3 flow=mix(vec3(.009,.082,.093),vec3(.122,.245,.162),min(1.,shelf+.29*obstacle.b));
 float treeLine=.16+.07*sin(reflected.x*10.+q.x*.069)+.058*sin(reflected.z*18.+q.y*.072);
 float sky=smoothstep(treeLine-.071,treeLine+.14,reflected.y+.54*chop.y);
 vec3 reflection=mix(vec3(.039,.083,.046),vec3(.52,.676,.82),sky);
 float facing=abs(reflected.z);
 float hit=0.,ring=0.;
 for(int side=0;side<2;side++){
   float offset=side==0?-breadth:breadth;
   float run=(centre.y+offset-q.y)*sign(reflected.z)/max(facing,.002);
   vec2 point=vec2(q.x-centre.x,reach.y)+reflected.xy*run;
   float bay=mod(point.x+.5*span,span)-.5*span;
   float gap=length(vec2(bay,max(0.,point.y-deck+radius+${crownDepth})))-radius;
   float frame=max(abs(point.x)-halfSpan,point.y-deck-1.);
   float stone=smoothstep(-.21,.21,gap)*(1.-smoothstep(-.14,.14,frame));
   stone*=smoothstep(0.,.3,run)*(1.-smoothstep(80.,130.,run))*smoothstep(.002,.065,facing);
   hit=max(hit,stone);
   ring=max(ring,stone*(1.-smoothstep(.54,.93,gap)));
 }
 reflection=mix(reflection,vec3(.064,.051,.039)+.09*ring+.13*windWave.x,hit);
 float fresnel=.13+.69*pow(1.-clamp(abs(eye.y+disturbance.y),0.,1.),3.);
 // Sample the captured radiance after lighting so the sun and shadows
 // aren't applied twice. Fade at the screen edges and on the uphill reach.
 float live=riverAmount*(1.-smoothstep(.08,.68,abs(reach.y-1.025)));
 vec4 projected=riverProjection*vec4(reach,1.);
 vec2 sampleAt=.5+.5*projected.xy/max(.001,projected.w);
 vec2 edge=min(sampleAt,1.-sampleAt);
 live*=smoothstep(.005,.066,min(edge.x,edge.y))*step(.01,projected.w);
 vec2 ripple=(windWave*.6+swell*.38+chop*.29+spray*(.21+wake)) * vec2(.105,.32);
 float grazing=1.-clamp(abs(dot(eye,normalize(vec3(disturbance.x,1.,disturbance.y)))),0.,1.);
 float spec=.035+.94*pow(grazing,4.);
 riverReturn=vec4(texture2D(riverImage,clamp(sampleAt+ripple,.002,.998)).rgb,
                  live*spec*(1.-clamp(froth,0.,1.)));
 flow=mix(flow,reflection,fresnel*(1.-live));
 flow*=1.-.61*shade;
 float crest=smoothstep(.12,.32,windWave.y+chop.x+spray.x);
 flow+=vec3(.57,.71,.74)*crest*(.09+obstacle.b);
 flow+=.57*smoothstep(.62,1.05,turbulence)*(.13+obstacle.b);
 diffuseColor=vec4(mix(flow,vec3(.85,.954,.91),min(froth,1.)),.91+.09*min(froth,1.));
`;

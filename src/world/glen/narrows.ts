import { landscapeWaterAt } from '../landscape/layout';
// Exposed stones and the current share the same footprints. Water moves down +Z.
import * as T from 'three';
import { mulberry32 } from '../../core/math';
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
  for (let x = 793; x < 849; x += 18) obstruction(x, 112.9, 2.01, 7.92);
  map = new T.DataTexture(px, n, h);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipMapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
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
 vec2 disturbance=swell*.72+chop*.81+spray*(.57+wake);
 vec3 reflected=reflect(-eye,normalize(vec3(disturbance.x,1.,disturbance.y)));
 float shade=1.-smoothstep(4.,10.,abs(q.y-113.+swell.x*4.));
 float shelf=smoothstep(9.,25.,abs(q.x-820.)+swell.y*16.);
 vec3 flow=mix(vec3(.019,.104,.116),vec3(.102,.228,.165),shelf+.33*obstacle.b);
 float sky=smoothstep(.13,.48,reflected.y-.41*abs(reflected.x)+swell.y);
 vec3 reflection=mix(vec3(.047,.094,.063),vec3(.55,.716,.83),sky);
 flow=mix(flow,reflection,.2+.54*pow(1.-abs(eye.y),3.));
 flow*=1.-.64*shade;
 flow+=.61*smoothstep(.68,1.05,turbulence)*(.18+obstacle.b);
 diffuseColor=vec4(mix(flow,vec3(.85,.954,.91),min(froth,1.)),.87+.13*min(froth,1.));
`;

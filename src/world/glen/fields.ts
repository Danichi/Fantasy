import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { ROAD_SPECS, ROAD_HALF } from '../roadData';
import { TRAILS, WATERCOURSES } from '../landscape/layout';
import { bounds as b, roadZ, channel, bankWidth } from './country';

export type Point = [number, number];
type Plot = { edge: Point[]; grain: boolean; tone: number; orchard: boolean };
// Slightly bowed shared boundaries follow the contours. Leave stock lanes between holdings.
function holdings() {
  const plots: Plot[] = [],
    r = mulberry32(80172);
  function belt(from: number, to: number, side: number, rows: number, offset: number, depth: number) {
    let x = from,
      phase = r() * 6;
    const knot = (u: number, j: number) =>
      [
        u + j * (Math.sin(u * 0.026) * 10 + 6),
        roadZ(u) + side * (offset + depth * j + 11 * Math.sin(0.032 * u + phase + j * 0.6) + 3 * Math.cos(0.09 * u)),
      ] as Point;
    while (to - x > 36) {
      const end = Math.min(to, x + 52 + 58 * r());
      for (let j = 0; j < rows; j++) {
        if (r() < 0.11) continue;
        let edge: Point[] = [];
        for (let i = 0; i <= 9; i++) edge.push(knot(x + ((end - x) * i) / 9, j));
        for (let i = 9; i >= 0; i--) edge.push(knot(x + ((end - x) * i) / 9, j + 1));
        const orchard = j === 0 && r() < 0.17;
        plots.push({ edge, orchard, grain: !orchard && r() < 0.47, tone: 0.23 + r() * 0.68 });
      }
      x = end;
    }
  }
  belt(-602, -204, 1, 2, 20, 67);
  belt(-571, -196, -1, 2, 24, 78);
  belt(207, 744, 1, 3, 25, 61);
  belt(346, 757, -1, 2, 18, 67);
  belt(921, 1320, 1, 2, 24, 77);
  belt(967, 1269, -1, 1, 28, 67);
  belt(1611, 1929, 1, 2, 32, 75);
  belt(1655, 1903, -1, 1, 22, 86);
  belt(2290, 2480, 1, 2, 24, 54);
  belt(2308, 2506, -1, 1, 19, 69);
  // Close southern crofts visible from the overlook.
  plots.push({
    edge: [
      [-185, 201],
      [-81, 187],
      [-39, 208],
      [-43, 253],
      [-124, 267],
      [-184, 245],
    ],
    grain: true,
    tone: 0.56,
    orchard: false,
  });
  return plots;
}
export const plots = holdings();
export const fieldMap = { value: null as T.DataTexture | null },
  fieldTime = { value: 0 };
let pixels: Uint8ClampedArray;
export function fieldIndex(x: number, z: number) {
  return 4 * (Math.floor(x - b.x) + b.w * Math.floor(z - b.z));
}
export const grainAt = (i: number) => pixels[i] > 143;
export const roadMask = (i: number) => pixels[i + 2] / 255;
export const shadeAt = (i: number) => pixels[i + 3] / 255;
export function prepareFields() {
  const c = document.createElement('canvas');
  c.width = b.w;
  c.height = b.h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.translate(-b.x, -b.z);
  g.fillStyle = '#001600';
  g.fillRect(b.x, b.z, b.w, b.h);
  g.lineCap = g.lineJoin = 'round';
  function path(line: readonly (readonly number[])[]) {
    g.beginPath();
    for (const [x, z] of line) g.lineTo(x, z);
  }
  for (const p of plots) {
    path(p.edge);
    g.closePath();
    g.fillStyle = 'rgb(' + (p.grain ? 235 : 16) + ',' + Math.floor(p.tone * 255) + ',0)';
    g.fill();
    g.strokeStyle = '#042100';
    g.lineWidth = 3;
    g.stroke();
  }
  // The blue channel reserves roads and water from roots, including bends and landings.
  for (const t of TRAILS) {
    path(t.points);
    g.strokeStyle = '#0019c5';
    g.lineWidth = 3;
    g.stroke();
  }
  // Paint the carriageway last so the shoulders of side streets never cut across it.
  for (const r of [...ROAD_SPECS].sort((a, b) => Number(a.id === 'kings') - Number(b.id === 'kings'))) {
    path(r.pts);
    for (const [pad, weight] of [
      [1.7, 58],
      [0.76, 139],
      [0, 255],
    ]) {
      g.strokeStyle = 'rgb(0,23,' + weight + ')';
      g.lineWidth = 2 * (ROAD_HALF[r.kind] + pad);
      g.stroke();
    }
  }
  pixels = g.getImageData(0, 0, b.w, b.h).data;
  // Keep the bank clear of planted crops while leaving natural riparian trees.
  for (let z = b.z; z < b.z + b.h; z++) {
    const cx = channel(z),
      w = bankWidth(z);
    for (let x = Math.floor(cx - w - 6); x < cx + w + 6; x++) {
      let i = fieldIndex(x, z);
      pixels[i] = 0;
      pixels[i + 1] = 17;
    }
  }
  const lines: [number, number, number][] = [];
  for (const stream of WATERCOURSES)
    for (let j = 1; j < stream.knots.length; j++) {
      const [x, z] = stream.knots[j - 1],
        [X, Z] = stream.knots[j];
      if (Math.min(x, X) > 2688 || Math.max(x, X) < -768) continue;
      const n = Math.ceil(Math.hypot(X - x, Z - z));
      for (let k = 0; k < n; k++) lines.push([x + ((X - x) * k) / n, z + ((Z - z) * k) / n, stream.width + 1]);
    }
  function shade(x: number, z: number, r: number, s: number, water = false) {
    for (let j = Math.max(b.z, Math.floor(z - r)); j <= Math.min(639, z + r); j++)
      for (let k = Math.max(b.x, Math.floor(x - r)); k <= Math.min(2687, x + r); k++) {
        const q = 1 - ((k - x) ** 2 + (j - z) ** 2) / (r * r);
        if (q > 0) {
          const i = fieldIndex(k, j);
          pixels[i + 3] = Math.min(pixels[i + 3], 255 * (1 - s * q * q));
          if (water) {
            pixels[i] = 0;
            pixels[i + 1] = 22;
          }
        }
      }
  }
  for (const [x, z, w] of lines) shade(x, z, w, 0.95, true);
  return {
    shade,
    finish() {
      const texture = new T.DataTexture(new Uint8Array(pixels.buffer), b.w, b.h);
      texture.magFilter = T.LinearFilter;
      texture.minFilter = T.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.needsUpdate = true;
      fieldMap.value = texture;
    },
  };
}
// Field colour, furrows, trampled edges, wheel tracks and broad cloud shadows.
export const countryGL = `
 vec2 regional=(vWPos.xz+vec2(768.))/vec2(3456.,1408.);
 if(all(greaterThan(regional,vec2(0.)))&&all(lessThan(regional,vec2(1.)))){
 vec2 m=vWPos.xz;
 vec4 land=texture2D(tCountry,regional);
 float dither=fineN.g-.5;
 float wheat=smoothstep(.32,.71,land.r+.24*dither);
 float row=sin(m.y*4.5+2.*sin(m.x*.076)+1.5*sin(m.y*.08));
 float broad=texture2D(tNoise,m*.00094).g;
 float clouds=.77+.22*sin(.018*m.x-.013*m.y+1.51*sin(.013*m.x+.037*m.y)-countryTime*.072);
 float lush=clamp(.08+land.g*.45+patchN.g*.5+.37*dither,0.,1.);
 vec3 natural=mix(vec3(.074,.125,.038),vec3(.37,.418,.091),lush);
 natural=mix(natural,vec3(.52,.302,.073)*(.9+land.g*.43+.084*row),wheat);
 vec3 textureGrass=texture2D(tTurf,m*.281).rgb;
 natural*=.64+.55*broad+.51*dither+min(1.,textureGrass.g*2.)*.72;
 natural*=1.+.2*sin(.32*m.x+1.12*sin(.12*m.y)+countryTime*-1.05)*(1.-smoothstep(50.,182.,dist));
 vec3 foot=texture2D(tDirt,m*.255).rgb;
 float worn=land.b;
 float rut=(1.-smoothstep(.08,.21,abs(worn-.72)));
 vec3 road=vec3(.49,.328,.178)*(.62+foot.r*2.4+.37*dither-.17*rut);
 natural=mix(natural,road,smoothstep(.18,.85,worn+.38*dither));
 float edge=smoothstep(0.,102.,min(min(m.x+768.,2688.-m.x),min(m.y+768.,640.-m.y)));
 float rockWeight=smoothstep(.54,.88,normalize(vWN).y);
 float influence=edge*smoothstep(-.1,1.9,vWPos.y)*rockWeight;
 col=mix(col,natural,influence);
 col*=mix(1.,(.3+.7*land.a)*clouds,edge);
 }`;

// Read the same two-metre triangle as terrain.tileGeometry, including the opposite diagonal.
export function countrySoil(x: number, z: number, at: (x: number, z: number) => number) {
  const i = fieldIndex(x, z);
  let a = 2 * Math.floor(x * 0.5),
    b = 2 * Math.floor(z * 0.5);
  let dir = 2;
  if (x - a + z - b > 2) {
    dir = -2;
    a += 2;
    b += 2;
  }
  const h = at(a, b),
    dx = (at(a + dir, b) - h) / dir,
    dz = (at(a, b + dir) - h) / dir;
  return [h + dx * (x - a) + dz * (z - b), dx, dz, Math.max(roadMask(i), 1 - shadeAt(i))];
}

// Both terrain passes share a strip of colour at the edge of the fine village mesh.
// Work in display space here, before the common colour transform and post pass.
export const fieldNight = { value: 0 };
export const apronGL = `
uniform sampler2D tCountry;
float pastureHash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float pastureNoise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(pastureHash(i),pastureHash(i+vec2(1.,0.)),f.x),
 mix(pastureHash(i+vec2(0.,1.)),pastureHash(i+1.),f.x),f.y);
}
float apron(vec2 p) {
 vec2 edge=abs(p-vec2(2.,19.5))-vec2(175.,163.5);
 return max(edge.x,edge.y);
}
vec3 pasture(vec3 point,float darkness,float time){
 vec2 p=point.xz;
 vec4 a=texture2D(tCountry,(p+768.)/vec2(3456.,1408.));
 float v=pastureNoise(p*.037), n=pastureNoise(p*.28), d=pastureNoise(p*3.);
 vec3 c=mix(vec3(.216,.359,.141),vec3(.574,.607,.197),.44*a.g+.56*v);
 c=mix(c,vec3(.69,.506,.201),a.r);
 c=mix(c,vec3(.599,.466,.302),smoothstep(.23,.8,a.b+.22*(n-.5)));
 c*=.72+.34*n+.21*d+.074*sin(.026*p.x+.032*p.y+2.*v-time*.09);
 c*=.53+.47*a.a;
 c=mix(c,vec3(.58,.68,.773),smoothstep(70.,1270.,length(point-cameraPosition)));
 return c*mix(vec3(1.),vec3(.35,.47,.68),darkness);
}`;

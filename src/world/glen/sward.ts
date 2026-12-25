import { onGraphics, Q as bladeQuality } from '../../core/settings';
import { grassSnow, grassSnowGL } from '../../render/grassSnow';
import { shoreGrowth } from './environment';
import { grassLightVertex, grassLightFragment } from './grassLight';
import { cover } from './woodlot';
import { grassScale } from './habitat';
// Beyond individual near-field blades, render clumps with a common wind phase
// and the same metre-scale field map as the ground. Cells are stable in world space.
import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { fieldTime, fieldMap, fieldNight, countrySoil, grainAt, fieldIndex } from './fields';
import { countryEdge, coastTintGL, inCountry, sheetGL } from './country';
import { inValley, valleyRoad, valleyRiver } from './layout.js';
import { heightAt } from '../terrainHeight';
import { strandAt } from '../coast/land';
import { windGL } from './air.js';

export function distantGrass(root: T.Group) {
  const step = 32;
  let radius = 0;
  const mat = new T.ShaderMaterial({
    lights: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.lights),
      clock: fieldTime,
      night: fieldNight,
      snowLoad: grassSnow,
      tCountry: fieldMap,
      nearEdge: { value: 0 },
      rangeEnd: { value: radius },
    },
    side: T.DoubleSide,
    vertexShader:
      grassLightVertex + windGL + grassSnowGL + sheetGL + coastTintGL +
      `
 attribute vec4 seed;
 attribute vec4 bank;
 uniform float clock,nearEdge,rangeEnd,night;
 uniform sampler2D tCountry;
 varying vec3 colour;
 void main(){
 vec3 p=seed.xyz;
 float d=length(cameraPosition.xz-p.xz);
 float t=smoothstep(nearEdge*.86,nearEdge*1.6,d)*(1.-smoothstep(.68*rangeEnd,rangeEnd,d));
 if(t<.01){gl_Position=vec4(2.,2.,2.,1.);colour=vec3(0.);return;}
 vec4 plot=texture2D(tCountry,landUV(p.xz));
 float wheat=bank.z;
 float s=seed.w;
 vec2 across=normalize(vec2(cameraPosition.z-p.z+.001,p.x-cameraPosition.x+.001));
 vec2 base=p.xz;
 float u=position.y;
 float load=drift(base);
 vec3 wind=breeze(base,clock);
 float spread=position.x*(.85+.45*s)*(.68+smoothstep(25.,104.,d)*.78);
 p.xz+=across*spread+u*wind.xy*.39;
 p.y+=dot(across*spread,bank.xy)-.084+t*u*(1.-.58*load)*bank.w*(.32+.39*s+.24*wheat);
 float light=.57+.32*s+.18*wind.z+.11*sin(base.y*1.3+sin(base.x*.7));
 vec3 tint=mix(vec3(.36,.50,.117),vec3(.715,.77,.226),light*.76);
 float moor=smoothstep(1720.,2170.,base.x);
 float gold=sere(base);
 float heather=moor*(1.-.9*gold)*smoothstep(.70,1.44,sin(.42*base.x+sin(base.y*.77))+cos(.63*base.y+.12*base.x)+.39*s);
 tint=mix(tint,tint*vec3(.88,.86,1.24),moor);
 tint=mix(tint,vec3(.494,.264,.461),heather*u);
 tint=mix(tint,vec3(.80,.69,.30),gold*(.34+.42*s+.2*sin(base.x*.043+1.7*sin(base.y*.031))));
 tint=mix(tint,vec3(.836,.652,.307),wheat);
 colour=tint*(.61+.5*u)*(.71+.33*light)*.94*(.54+.46*plot.a);
 colour=frosted(colour,load,u,light);
 colour=mix(colour,vec3(.565,.64,.675),smoothstep(60.,340.,d));
 colour*=mix(vec3(1.),vec3(.29,.38,.56),night);
 grassLight(p,plot.a,woodShade(plot));
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,
    fragmentShader: grassLightFragment + `varying vec3 colour;
 void main(){
 gl_FragColor=sRGBTransferEOTF(vec4(filterGrass(colour),${bladeQuality.post?'0.':'1.'}));
 #include <colorspace_fragment>
 }`,
  });
  const blade = new T.Float32BufferAttribute(
    [
      -0.43, 0, 0, -0.12, 0, 0, -0.31, 0.65, 0, -0.28, 0, 0, 0.09, 0, 0, -0.11, 0.96, 0, -0.03, 0, 0, 0.28, 0, 0, 0.24, 0.78, 0,
      0.15, 0, 0, 0.44, 0, 0, 0.38, 0.58, 0,
    ],
    3,
  );
  const cells = new Map<number, T.Mesh>();
  function build(i: number, j: number) {
    const r = mulberry32((i * 20269) ^ (j * 7673) ^ 32231);
    const points: number[] = [],
      slope: number[] = [];
    let lo = Infinity,
      hi = -Infinity;
    for (let k = 0; k < 2880 * Math.min(1, 0.3 + 0.7 * bladeQuality.grassShare); k++) {
      const x = (i + r()) * step,
        z = (j + r()) * step;
      if (!inCountry(x, z)) continue;
      const village = inValley(x, z);
      if (village && (Math.hypot(x, z) < 103 || valleyRoad(x, z) < 0.4 || Math.abs(x - valleyRiver(z)) < 12)) continue;
      const [y, dx, dz, path, sun] = countrySoil(x, z, heightAt);
      if (y < 4.2 && x > 2470 && strandAt(x, z, y) > 0.3 + 0.6 * r()) continue;
      if (y < 0.79 || path > 0.36 || Math.abs(dx) + Math.abs(dz) > 1.06) continue;
      const crop = grainAt(fieldIndex(x, z)), seed=r();
      const shade=crop||village?0:cover(x,z);
      if(seed<T.MathUtils.smoothstep(shade,.13,.87))continue;
      const growth = crop || village ? 1 : shoreGrowth(x,z);
      if (seed >= growth) continue;
      points.push(x,y,z,seed);
      slope.push(dx, dz, crop ? 1 : 0, crop || village ? 1 : grassScale(x, z, Math.hypot(dx, dz), path, sun)*(1-.73*shade)*(.18+.82*growth));
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    const geo = new T.InstancedBufferGeometry();
    geo.setAttribute('position', blade);
    geo.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(points), 4));
    geo.setAttribute('bank', new T.InstancedBufferAttribute(new Float32Array(slope), 4));
    geo.instanceCount = points.length / 4;
    geo.boundingSphere = points.length
      ? new T.Sphere(new T.Vector3((i + 0.5) * step, (hi + lo) / 2, (j + 0.5) * step), Math.hypot(24, (hi - lo) / 2) + 2)
      : new T.Sphere();
    const mesh = new T.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'Meadow clumps';
    mesh.visible = !!points.length;
    root.add(mesh);
    return mesh;
  }
  let prev = -Infinity;
  const clear = (id: number, m: T.Mesh) => {
    root.remove(m);
    m.geometry.dispose();
    cells.delete(id);
  };
  function configure() {
    const reach = bladeQuality.grassReach;
    radius = 177 * reach;
    mat.uniforms.rangeEnd.value = radius;
    mat.uniforms.nearEdge.value = 23 * reach;
    for (const [id, m] of cells) clear(id, m);
    prev = -Infinity;
  }
  configure();
  onGraphics((changed) => changed.has('grass') && configure());
  const wanted: [number, number, number, number][] = [];
  return (p: T.Vector3) => {
    // New cells grow one a frame, nearest first.
    const next = wanted.pop();
    if (next && !cells.has(next[1])) cells.set(next[1], build(next[2], next[3]));
    const a = Math.floor(p.x / 12),
      b = Math.floor(p.z / 12),
      key = a * 8192 + b;
    if (prev === key) return;
    prev = key;
    const desired = new Set<number>(), first = !cells.size;
    wanted.length = 0;
    if (radius && countryEdge(p.x, p.z) > -212) {
      for (let i = Math.floor((p.x - radius - 36) / step); i <= (p.x + radius + 36) / step; i++)
        for (let j = Math.floor((p.z - radius - 36) / step); j <= (p.z + radius + 36) / step; j++) {
          const far = Math.hypot(p.x - (i + 0.5) * step, p.z - (j + 0.5) * step);
          if (far > radius + 40) continue;
          const id = i * 8192 + j;
          desired.add(id);
          if (cells.has(id)) continue;
          if (first) cells.set(id, build(i, j));
          else wanted.push([far, id, i, j]);
        }
    }
    for (const [id, m] of cells)
      if (!desired.has(id)) clear(id, m);
    wanted.sort((a, b) => b[0] - a[0]);
  };
}

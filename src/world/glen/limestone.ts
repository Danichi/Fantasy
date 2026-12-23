import { strataGL } from '../landscape/geology';
import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { scan } from './masonry';

// Project the same grain in metres on the scanned face, cut edges and
// procedural stone. The oblique projection keeps ridges off the UV seams.
const detailGL = `
uniform sampler2D stoneGrain,stoneRelief;
void stoneDetail(vec3 world,vec3 up,inout vec3 albedo,inout vec3 n){
  float fade=1.-smoothstep(6.,36.,length(world-cameraPosition));
  if(fade<=0.)return;
  vec3 a=pow(abs(up),vec3(4.));
  a/=max(.0001,a.x+a.y+a.z);
  vec3 p=world*.91;
  p.y+=.28*p.x-.16*p.z;
  vec3 tex=texture2D(stoneGrain,p.zy).rgb*a.x+texture2D(stoneGrain,p.xz).rgb*a.y+texture2D(stoneGrain,p.xy).rgb*a.z;
  vec2 x=texture2D(stoneRelief,p.zy).rg-.5;
  vec2 y=texture2D(stoneRelief,p.xz).rg-.5;
  vec2 z=texture2D(stoneRelief,p.xy).rg-.5;
  vec3 bump=vec3(0.,x.y,x.x)*a.x+vec3(y.x,0.,y.y)*a.y+vec3(z,0.)*a.z;
  n=normalize(n+mat3(viewMatrix)*bump*fade*1.88);
  albedo*=mix(1.,clamp(.44+dot(tex,vec3(2.4,4.6,1.2)),.48,1.88),fade);
}
`;
function detailUniforms() {
  return { stoneGrain: { value: scan('rock') }, stoneRelief: { value: scan('rock', true) } };
}

// Successive shelves share the same fault lines. The fine mesh inserts a
// fractured edge between each pair of coarse vertices without moving either.
/** `sides`: how many faces around (30 beside the path, 10 across a field, 5 far off, where shelves are merged too). */
export function cragModel(seed: number, sides: number) {
  const random = mulberry32(seed);
  const n = sides, plain = sides < 8;
  const phase = random() * 6.28,
    dip = (random() - 0.5) * 0.36;
  const split = -0.08 + random() * 0.27;
  const shelves = [
    [-1.18, 0.64],
    [-0.41, 1.04],
    [split - 0.12, 0.99],
    [split - 0.045, 0.77],
    [split, 0.95],
    [0.31, 0.86],
    [0.42, 0.69],
    [0.49, 0.36],
  ];
  const light = plain ? [0.26, 0.6, 0.9, 1] : [0.26, 0.52, 0.83, 0.36, 0.8, 0.98, 0.95, 1];
  if (plain) shelves.splice(0, 8, shelves[0], shelves[1], shelves[5], shelves[7]);
  const p: number[] = [],
    indices: number[] = [],
    crevices: number[] = [];
  const bevel = (v: number) => Math.sign(v) * Math.abs(v) ** 0.52;
  for (let i = 0; i < shelves.length; i++) {
    const [y, radius] = shelves[i];
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2;
      const splitEdge = Math.max(0, Math.cos(3 * a + phase + y * 0.43)) ** 8;
      const scale =
        radius *
        (0.5 +
          0.062 * Math.sin(5 * a + phase) -
          0.15 * splitEdge +
          0.047 * Math.cos(7 * a + y * 3 + seed) +
          0.024 * Math.sin(9 * a + i * 2.2));
      const breakFace = Math.max(0, Math.cos(2 * a + seed * 0.45)) ** 6;
      const step = plain ? 0 : breakFace * (i === 2 || i === 5 ? 0.095 : i === 3 ? -0.09 : 0.0);
      const x = bevel(Math.sin(a)) * (scale + step),
        z = bevel(Math.cos(a)) * (scale + step);
      const stratum = dip * x - 0.113 * z + 0.054 * Math.cos(4 * a + phase);
      p.push(x + y * dip, y + stratum + 0.012 * Math.sin(i + 5 * a), z - 0.12 * y);
      crevices.push(light[i] * (1 - 0.37 * splitEdge));
      const k = i * n + j,
        m = i * n + ((j + 1) % n);
      if (i) indices.push(k - n, m - n, k, m - n, m, k);
    }
  }
  const top = p.length / 3;
  p.push(0.51 * dip, 0.51, -0.06, -1.18 * dip, -1.22, 0.14);
  crevices.push(1, 0.26);
  for (let j = 0; j < n; j++) {
    const k = (j + 1) % n;
    indices.push(top - n + j, top - n + k, top, k, j, top + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('exposure', new T.Float32BufferAttribute(crevices, 1));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// Use the terrain lighting and haze path. Project in metres so enlarging a
// boulder never stretches the scan. The upper faces retain moss in damp clefts.
export function limestone(rain: { value: number }) {
  const material = new T.MeshStandardMaterial({ roughness: 0.93 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, detailUniforms());
    shader.uniforms.bedrock = { value: scan('cliff') };
    shader.uniforms.fractures = { value: scan('cliff', true) };
    shader.uniforms.lichen = { value: scan('moss') };
    shader.uniforms.rain = rain;
    const varyings = 'varying vec3 rockPoint; varying float openness;\n';
    shader.vertexShader =
      varyings +
      'attribute float exposure;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      rockPoint=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      openness=exposure;`,
      );
    shader.fragmentShader =
      varyings +
      strataGL +
      detailGL +
      `uniform sampler2D bedrock,fractures,lichen;
      uniform float rain;
    ` +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      vec3 up=transformDirectionByInverseViewMatrix(normal,viewMatrix);
      vec3 axis=up*up;
      axis*=axis;
      axis/=max(.0001,axis.x+axis.y+axis.z);
      vec3 p=rockPoint*.223;
      p.y+=.13*p.x+.06*p.z;
      vec3 face=texture2D(bedrock,p.zy).rgb*axis.x+texture2D(bedrock,p.xz).rgb*axis.y+texture2D(bedrock,p.xy).rgb*axis.z;
      vec3 moss=texture2D(lichen,p.xz*1.36+p.y*vec2(.51,.77)).rgb;
      float wet=clamp(.59*rain+.54*(1.-smoothstep(.85,3.4,rockPoint.y))+.42*(1.-openness),0.,1.);
      float patina=smoothstep(.22,.56,moss.g*1.9+.28*up.y+.42*wet-.34*face.r);
      vec2 nx=texture2D(fractures,p.zy).rg-.5;
      vec2 ny=texture2D(fractures,p.xz).rg-.5;
      vec2 nz=texture2D(fractures,p.xy).rg-.5;
      vec3 perturb=axis.x*vec3(0.,nx.y,nx.x)+axis.y*vec3(ny.x,0.,ny.y)+axis.z*vec3(nz,0.);
      normal=normalize(normal+mat3(viewMatrix)*perturb*(1.34-.72*patina));
      vec3 surface=mix(face*vec3(1.85,1.92,2.02),moss*vec3(1.32,1.53,1.03),.84*patina);
      vec4 fabric=rockFabric(rockPoint,distance(cameraPosition,rockPoint));
      diffuseColor.rgb*=mineralColour(surface,fabric,wet,up.y)*openness*(1.-.15*wet);
      stoneDetail(rockPoint,up,diffuseColor.rgb,normal);
      roughnessFactor-=.34*wet;
    `,
      );
  };
  return material;
}

// Preserve the scan's UVs and normal map. Mineral bedding crosses instance
// boundaries in world space rather than scaling with the source photograph.
export function weatherScan(material: T.MeshStandardMaterial, wet: { value: number }) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, detailUniforms(), {
      cutStone: { value: scan('cliff') },
      cutMoss: { value: scan('moss') },
    });
    shader.uniforms.rainFilm = wet;
    shader.vertexShader =
      'attribute float scanFace; varying float originalFace; varying vec3 vCliff;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      originalFace=scanFace;
      vCliff=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;`,
      );
    shader.fragmentShader =
      'varying float originalFace; varying vec3 vCliff; uniform float rainFilm; uniform sampler2D cutStone,cutMoss;\n' +
      strataGL +
      detailGL +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `vec3 baseRockNormal=normal;
      #include <normal_fragment_maps>
      float nearby=1.-smoothstep(4.,17.,distance(cameraPosition,vCliff));
      if(originalFace<.5 || nearby>0.){
        if(originalFace<.5) normal=baseRockNormal;
        vec3 axis=pow(abs(transformDirectionByInverseViewMatrix(normal,viewMatrix)),vec3(4.));
        axis/=max(.001,axis.x+axis.y+axis.z);
        vec3 at=vCliff*.38;
        at.y+=.12*at.x-.18*at.z;
        vec3 stone=texture2D(cutStone,at.zy).rgb*axis.x+texture2D(cutStone,at.xz).rgb*axis.y+texture2D(cutStone,at.xy).rgb*axis.z;
        vec3 moss=texture2D(cutMoss,at.xz+at.y*vec2(.57,.93)).rgb;
        float growth=(1.-smoothstep(.8,3.8,vCliff.y))*smoothstep(.045,.18,moss.g);
        vec3 cut=mix(stone*vec3(2.26,2.03,1.83),moss*1.43,growth*.84);
        diffuseColor.rgb=mix(diffuseColor.rgb,cut,originalFace<.5?1.:.43*nearby);
      }
      vec3 facingRock=transformDirectionByInverseViewMatrix(normal,viewMatrix);
      vec4 layers=rockFabric(vCliff,distance(cameraPosition,vCliff));
      float seep=clamp(.72*rainFilm+.42*layers.x+.68*(1.-smoothstep(1.,3.1,vCliff.y)),0.,1.);
      diffuseColor.rgb=mineralColour(diffuseColor.rgb,layers,seep,facingRock.y);
      stoneDetail(vCliff,facingRock,diffuseColor.rgb,normal);
      roughnessFactor=mix(roughnessFactor,.28,seep);
    `,
      );
  };
}

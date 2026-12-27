import { grassLightFragment, grassLightVertex } from './grassLight';
import { type Species } from './species';
import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { windGL } from './air.js';

const { sin, cos } = Math;
const V = T.Vector3;
const tau = Math.PI * 2;
import { Form, crown } from './branchGeometry';
class Specimen extends Form {
  constructor(private kind: Species) {
    super();
  }
  override limb(a: T.Vector3, b: T.Vector3, r: number, w: number, facets: number) {
    const size = this.kind === 2 ? 0.39 : this.kind === 14 ? 0.67 : this.kind === 1 ? 0.78 : 1;
    super.limb(a, b, r * size, w * size, facets);
  }
  override mesh() {
    const g = super.mesh();
    g.setAttribute('speciesId', new T.Float32BufferAttribute(new Float32Array(this.p.length / 3).fill(this.kind), 1));
    return g;
  }
}
export function treeModel(type: Species, lod: number) {
  const f = new Specimen(type),
    r = mulberry32(1692 + type),
    slender = type === 2;
  const root = new V(0, -0.075, 0);
  if (type === 16) {
    let start = root;
    for (let i = 0; i < 8; i++) {
      const t = (i + 1) / 8;
      const leader = new V(0.011 * sin(i), t, 0.007 * cos(i));
      f.limb(start, leader, 0.032 - 0.0038 * i, 0.028 - 0.0038 * i, lod ? 8 : 4);
      if (i > 0)
        for (let j = 0; j < 3; j++) {
          const a = i * 2.4 + j * 2.094,
            reach = 0.032 + 0.24 * (1 - t);
          const end = start.clone().add(new V(cos(a) * reach, 0.035 - 0.072 * (1 - t), sin(a) * reach));
          f.limb(start, end, 0.012 * (1.3 - t), 0.002, 4);
          crown(
            f,
            end,
            reach * 0.56 + 0.027,
            0.061 + 0.026 * (1 - t),
            reach * 0.58 + 0.026,
            880 + i * 3 + j,
            Math.min(lod, 1),
            0.72 + 0.47 * t,
          );
        }
      start = leader;
    }
    crown(f, start, 0.046, 0.115, 0.049, 817, lod, 1.18);
    return f.mesh();
  }
  if (type === 7) {
    // The exposed outer ridge has constant onshore winds. A leaning leader
    // and broken horizontal fans distinguish the pines from valley hardwoods.
    let foot = root;
    for (let i = 0; i < 6; i++) {
      const t = (i + 1) / 6;
      const next = new V(0.31 * t + 0.032 * sin(i * 1.51), 0.92 * t, 0.044 * cos(i));
      f.limb(foot, next, 0.034 - 0.005 * i, 0.029 - 0.005 * i, 7);
      if (i >= 2)
        for (let j = 0; j < 3; j++) {
          const a = i * 1.3 + j * 2.1,
            reach = (1.35 - t) * 0.38;
          const end = next.clone().add(new V(0.061 + reach * cos(a), 0.041 * r(), reach * sin(a)));
          const elbow = foot.clone().lerp(end, 0.72);
          elbow.y -= 0.061;
          f.limb(foot, elbow, 0.013, 0.007, 5);
          f.limb(elbow, end, 0.007, 0.003, 5);
          crown(f, end, 0.19, 0.064 + 0.03 * r(), 0.15, 122 * i + j, lod, 0.82 + 0.3 * t);
        }
      foot = next;
    }
    return f.mesh();
  }
  // The trunk leans into several successive forks, rather than terminating
  // at a single spoke junction. Laterals climb, then droop under their weight.
  const ankle = new V(0, 0.078, 0),
    shoulder = new V(slender ? 0.009 : 0.025, 0.252, 0.007);
  f.limb(root, ankle, 0.053, 0.033, lod ? 10 : 5);
  f.limb(ankle, shoulder, 0.033, 0.025, lod ? 10 : 5);
  let axis = shoulder;
  const count = slender ? 8 : type === 1 ? 11 : type === 15 ? 10 : 9;
  const reachScale = type === 15 ? 1.23 : type === 18 ? 0.64 : type === 14 ? 0.74 : type === 17 ? 1.11 : 1;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1),
      a = i * 2.4 + type + r() * 0.51;
    const next = new V(0.022 * cos(a * 0.37) + t * 0.03, 0.3 + t * 0.51, 0.026 * sin(a * 0.41));
    const taper = 0.025 - 0.019 * t;
    f.limb(axis, next, taper * 1.07, taper - 0.002, lod ? 7 : 4);
    const reach = reachScale * (slender ? 0.135 : type === 1 ? 0.315 : 0.283) * (1 - 0.83 * t) * (0.87 + 0.37 * r());
    const c = new V(next.x + reach * cos(a), 0.403 + t * (slender ? 0.5 : 0.43) + 0.071 * r(), next.z + reach * sin(a));
    const mid = axis.clone().lerp(c, 0.56);
    mid.add(new V(0.045 * sin(a), -0.049, -0.045 * cos(a)));
    f.limb(axis, mid, taper * 0.67, 0.0085 - 0.004 * t, lod ? 6 : 3);
    f.limb(mid, c, 0.009 - 0.004 * t, 0.003, lod ? 5 : 3);
    const rad = (slender ? 0.109 : 0.16) * (0.82 + 0.39 * r());
    crown(f, c, rad, slender ? 0.175 : rad * (0.65 + 0.25 * r()), rad * 0.95, 117 * type + i, lod, 0.82 + 0.26 * t);
    if (type === 15 && i < 8) {
      for (let j = 0; j < 5; j++) {
        const az = a + (j - 2) * 0.44;
        const hand = c.clone().add(new V(0.11 * cos(az), 0.02, 0.11 * sin(az)));
        const drop = 0.19 + 0.21 * r();
        const toe = hand.clone().add(new V(0.043 * cos(az), -drop, 0.043 * sin(az)));
        f.limb(c, hand, 0.004, 0.002, 3);
        f.limb(hand, toe, 0.002, 0.0005, 3);
        crown(f, hand.clone().lerp(toe, 0.58), 0.044, drop * 0.48, 0.041, 980 + i * 7 + j, 0, 0.94);
      }
    }
    if ((type === 17 || type === 18) && lod > 0) {
      for (let j = 0; j < 6; j++) {
        const pos = c.clone().add(new V(0.117 * cos(j + 2 * i), -0.103, 0.115 * sin(j + 2 * i)));
        const radius = 0.011 + 0.004 * sin(i + j);
        const k = f.point(pos.clone().add(new V(0, radius * (type === 18 ? 1.8 : 1), 0)), 1, 4, 0.28);
        for (let l = 0; l < 6; l++)
          f.point(pos.clone().add(new V(radius * cos((l * tau) / 6), 0, radius * sin((l * tau) / 6))), 0.91, 4, 0.28);
        f.point(pos.clone().add(new V(0, -radius, 0)), 0.64, 4, 0.28);
        for (let l = 0; l < 6; l++)
          f.index.push(k, k + 1 + l, k + 1 + ((l + 1) % 6), k + 7, k + 1 + ((l + 1) % 6), k + 1 + l);
      }
    }
    if (i === 1 || i === 4) {
      const broken = axis.clone().add(new V(-0.108 * cos(a), 0.028, -0.108 * sin(a)));
      f.limb(axis, broken, 0.014, 0.006, 5);
      f.limb(broken, broken.clone().add(new V(0.016, 0.034, 0.012)), 0.006, 0.002, 4);
    }
    axis = next;
  }
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + type;
    const knee = new V((slender ? 0.031 : 0.057) * sin(a), slender ? 0.006 : 0.019, (slender ? 0.031 : 0.057) * cos(a));
    f.limb(ankle, knee, 0.021, 0.014, 5);
    f.limb(knee, new V(0.13 * sin(a), -0.033, 0.13 * cos(a)), 0.014, 0.003, 4);
  }
  return f.mesh();
}
export function wildMaterial(sun: T.Vector3, night: { value: number }, rain: { value: number }, wind = { value: 1 }) {
  const scan = new T.TextureLoader().load('/assets/elder-glen/bark.webp');
  scan.wrapS = scan.wrapT = T.RepeatWrapping;
  const canopy = new T.TextureLoader().load('/assets/elder-glen/tree1.webp');
  canopy.wrapS = canopy.wrapT = T.MirroredRepeatWrapping;
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    lights: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.lights),
      clock: { value: 0 },
      wind,
      scan: { value: scan },
      canopy: { value: canopy },
      sun: { value: sun },
      night,
      rain,
    },
    vertexShader:
      grassLightVertex +
      windGL +
      `
 attribute vec3 botany,tipOffset;
 attribute float speciesId;
 varying float speciesCode; varying float relativeHeight;
 uniform float wind;
 varying vec3 base,V,N,aux;
 uniform float clock;
 void main(){
 vec4 p=instanceMatrix*vec4(position,1.);
 base=instanceColor;aux=botany;
 speciesCode=speciesId;relativeHeight=position.y;
 mat3 m=mat3(instanceMatrix);
 N=normalize(m*((normal+vec3(0.,.000001,0.))/max(vec3(.00001),vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])))));
 float eyeRange=distance(instanceMatrix[3].xyz,cameraPosition);
 // Apply the same asymmetric lean to limbs and leaves at every detail level.
 vec2 anchor=instanceMatrix[3].xz;
 vec2 lean=sin(anchor*.143+anchor.yx*.052);
 float height=max(0.,position.y);

 if(botany.y>1.5 && botany.y<3.5){
  float vanish=botany.y>2.5?smoothstep(13.,25.,eyeRange):smoothstep(49.,91.,eyeRange);
  p.xyz-=m*tipOffset*vanish;
  height=max(0.,position.y-tipOffset.y*vanish);
  aux.z=mix(botany.z,.48,vanish);
 }
 p.xz+=lean*height*height*length(m[1])*.089;
 vec3 gust=breeze(p.xz,clock);
 float shelter=.6+.4*smoothstep(6.,54.,instanceMatrix[3].y);
 if(speciesId==7.)shelter=1.;
 p.xz+=gust.xy*height*height*length(m[1])*.024*wind*shelter;
 gust.xy*=wind*shelter;
 p.xz+=gust.xy*aux.z*(.025+.13*position.y)+wind*aux.z*.013*sin(clock*4.2+p.zx*6.2);
 V=p.xyz; grassLight(V,1.,0.);
 gl_Position=projectionMatrix*viewMatrix*p;
 }`,
    fragmentShader:
      grassLightFragment +
      windGL +
      `
 varying vec3 base,V,N,aux;
 varying float speciesCode; varying float relativeHeight;
 uniform sampler2D scan,canopy;
 uniform vec3 sun;
 uniform float night,rain,clock;
 void main(){
 vec3 n=N*inversesqrt(max(dot(N,N),.00001));
 float distanceToEye=distance(V,cameraPosition);
 vec3 color=base;
 if(abs(aux.y-1.)<.1){
 float bark=mix(texture2D(scan,V.xy*vec2(.83,.38)).g,texture2D(scan,V.zy*vec2(.83,.38)).g,abs(n.x));
 vec3 wood=vec3(.38,.278,.194);
 float lines=texture2D(scan,vec2(V.x+V.z,V.y*5.)*.65).r;
 if(floor(speciesCode+.5)==2.) wood=mix(vec3(.84,.83,.77),vec3(.19,.17,.14),smoothstep(.56,.73,lines));
 if(floor(speciesCode+.5)==1.) wood=vec3(.49,.46,.41);
 if(floor(speciesCode+.5)==7.) wood=vec3(.49,.29,.18);
 if(floor(speciesCode+.5)==14.||floor(speciesCode+.5)==16.) wood=vec3(.30,.24,.2);
 if(floor(speciesCode+.5)==15.) wood=vec3(.41,.36,.265);
 if(speciesCode>18.5){
  // Sun-silvered heartwood, black where the bark has rotted, a little lichen.
  float split=texture2D(scan,vec2((V.x+V.z)*2.3,V.y*.42)).g;
  wood=mix(vec3(.61,.585,.54),vec3(.225,.195,.172),smoothstep(.34,.72,split+.24*lines));
  wood=mix(wood,vec3(.46,.5,.35),smoothstep(.6,.86,texture2D(scan,V.zy*.31+.4).r)*.4);
 }
 color=wood*(.37+bark*1.79);
 float moss=(1.-smoothstep(.01,.17,relativeHeight+.065*lines))*(.43+.3*rain);
 color=mix(color,vec3(.21,.28,.095)*(.55+bark),moss);
 } else if(aux.y>3.5){
 color=floor(speciesCode+.5)==17.?vec3(.75,.21,.08):vec3(.76,.69,.22);
 } else if(aux.y>1.5){
 color=mix(base,vec3(.66,.729,.29),.17);
 color+=vec3(.16,.125,.036)*pow(max(0.,dot(sun,normalize(V-cameraPosition))),3.);
 }
 else{
 // Project leaf clusters along each face of the crown. Folding the UVs
 // inside the leafy part of the scan avoids a seam at the texture boundary.
 vec3 weights=n*n;
 weights*=weights;
 weights/=max(.0001,weights.x+weights.y+weights.z);
 vec3 st=V*.184+.016*sin(V.yzx*2.46+V.zxy*1.24);
 vec3 uv=.40*(abs(fract(st*.5)*2.-1.)-.5);
 vec2 mid=vec2(.5,.595);
 float bough=dot(weights,vec3(texture2D(canopy,mid+uv.zy).g,
     texture2D(canopy,mid+uv.xz).g,texture2D(canopy,mid+uv.xy).g));
 vec2 tips=(st.xy+vec2(.42,-.81)*st.z)*1.61;
 float leaf=texture2D(canopy,mid+.35*(abs(fract(tips)*2.-1.)-.5)).g;
 float facing=abs(dot(n,normalize(cameraPosition-V)));
 float green=(bough*.56+leaf*.44);
 float close=1.-smoothstep(16.,78.,distanceToEye);
 float gaps=mix(.24,.349,close)+.105*(1.-facing);
 if(green<gaps)discard;
 color=mix(color,vec3(.45,.55,.234),.24);
 color*=.37+1.48*green+.33*leaf;
 color+=vec3(.076,.088,.022)*smoothstep(.37,.62,leaf);
 float scatter=pow(max(0.,dot(sun,normalize(V-cameraPosition))),4.);
 color+=vec3(.19,.164,.046)*scatter*aux.x;
 }
 float light=max(0.,dot(n,sun));
 float direct=.75+.48*light+.13*n.y;
 float cloud=.83+.17*sin(.018*V.x-.013*V.z+1.51*sin(.013*V.x+.037*V.z)-clock*.072);
 if(abs(aux.y-1.)>.1)direct*=1.16;
 if(speciesCode>18.5) color*=mix(.82,1.25,fenWeight);
 vec3 open=color;color=filterGrass(color); color*=direct*cloud*max(.46,aux.x);
 // Leaves let light through: a crown in its own shade is deep green, never black.
 if(abs(aux.y-1.)>.1&&speciesCode<18.5)color=max(color,open*vec3(.5,.57,.54)*(.75+.25*aux.x));
 color*=mix(vec3(1.),vec3(.34,.42,.59),night);
 color*=1.-rain*.18;
 color=mix(color,vec3(.64,.742,.815)*(1.-.74*night),1.-exp(-distanceToEye*(.00019+distanceToEye*.00000026+rain*.0016)));
 gl_FragColor=sRGBTransferEOTF(vec4(color,1.));
 #include <colorspace_fragment>
 }`,
  });
}

// Collision keeps only woody triangles from the shared low-detail skeleton.
const skeletons = new Map<number, T.BufferGeometry>();
export function skeleton(kind: Species) {
  let g = skeletons.get(kind);
  if (g) return g;
  const model = treeModel(kind, 0),
    p = model.getAttribute('position'),
    q = model.getAttribute('botany');
  const points: number[] = [],
    indices: number[] = [],
    remap = new Map<number, number>();
  for (let i = 0; i < model.index!.count; i += 3) {
    const n = model.index!.getX(i);
    if (q.getY(n) !== 1) continue;
    for (let j = 0; j < 3; j++) {
      const v = model.index!.getX(i + j);
      if (!remap.has(v)) {
        remap.set(v, points.length / 3);
        points.push(p.getX(v), p.getY(v), p.getZ(v));
      }
      indices.push(remap.get(v)!);
    }
  }
  g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(indices);
  skeletons.set(kind, g);
  model.dispose();
  return g;
}

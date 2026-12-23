import { Form, crown } from './branchGeometry';
import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { windGL } from './air.js';
import { fieldTime } from './fields';
const { sin, cos } = Math;
const V = T.Vector3;
export function treeModel(type: number, lod: number) {
  const f = new Form(),
    r = mulberry32(1692 + type),
    slender = type === 2;
  const root = new V(0, -0.075, 0);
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
    shoulder = new V(0.025, 0.252, 0.007);
  f.limb(root, ankle, 0.053, 0.033, lod ? 10 : 5);
  f.limb(ankle, shoulder, 0.033, 0.025, lod ? 10 : 5);
  let axis = shoulder;
  const count = slender ? 8 : type === 1 ? 11 : 9;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1),
      a = i * 2.4 + type + r() * 0.51;
    const next = new V(0.022 * cos(a * 0.37) + t * 0.03, 0.3 + t * 0.51, 0.026 * sin(a * 0.41));
    const taper = 0.025 - 0.019 * t;
    f.limb(axis, next, taper * 1.07, taper - 0.002, lod ? 7 : 4);
    const reach = (slender ? 0.096 : type === 1 ? 0.315 : 0.283) * (1 - 0.83 * t) * (0.87 + 0.37 * r());
    const c = new V(next.x + reach * cos(a), 0.403 + t * (slender ? 0.5 : 0.43) + 0.071 * r(), next.z + reach * sin(a));
    const mid = axis.clone().lerp(c, 0.56);
    mid.add(new V(0.045 * sin(a), -0.049, -0.045 * cos(a)));
    f.limb(axis, mid, taper * 0.67, 0.0085 - 0.004 * t, lod ? 6 : 3);
    f.limb(mid, c, 0.009 - 0.004 * t, 0.003, lod ? 5 : 3);
    const rad = (slender ? 0.109 : 0.16) * (0.82 + 0.39 * r());
    crown(f, c, rad, slender ? 0.175 : rad * (0.65 + 0.25 * r()), rad * 0.95, 117 * type + i, lod, 0.82 + 0.26 * t);
    axis = next;
  }
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + type;
    const knee = new V(0.057 * sin(a), 0.019, 0.057 * cos(a));
    f.limb(ankle, knee, 0.021, 0.014, 5);
    f.limb(knee, new V(0.13 * sin(a), -0.033, 0.13 * cos(a)), 0.014, 0.003, 4);
  }
  return f.mesh();
}
/** `lod` -1: a few plain mounds, for hedges across a field. */
export function shrubModel(lod: number) {
  const f = new Form();
  if (lod < 0) {
    for (let j = 0; j < 4; j++) {
      const c = new V(0.25 * cos(j * 2.4), j === 3 ? 0.57 : 0.31, 0.24 * sin(j * 2.4)), light = 0.82 + 0.05 * j;
      const top = f.point(c.clone().add(new V(0, 0.4, 0)), light * 1.15, 0, 0.45), at = f.p.length / 3;
      for (let i = 0; i < 5; i++) f.point(c.clone().add(new V(0.4 * cos(j + i * 1.257), (i % 2) * 0.14 - 0.04, 0.4 * sin(j + i * 1.257))), light * 0.9, 0, 0.45);
      const low = f.point(c.clone().add(new V(0, -0.34, 0)), light * 0.5, 0, 0.45);
      for (let i = 0; i < 5; i++) f.index.push(top, at + ((i + 1) % 5), at + i, low, at + i, at + ((i + 1) % 5));
    }
    return f.mesh();
  }
  for (let j = 0; j < 4; j++)
    crown(
      f,
      new V(0.25 * cos(j * 2.4), j === 3 ? 0.57 : 0.31, 0.24 * sin(j * 2.4)),
      0.39,
      0.43,
      0.4,
      j * 29,
      lod,
      0.95 + 0.05 * j,
    );
  return f.mesh();
}
export function wildMaterial(sun: T.Vector3, night: { value: number }, rain: { value: number }) {
  const scan = new T.TextureLoader().load('/assets/elder-glen/bark.webp');
  scan.wrapS = scan.wrapT = T.RepeatWrapping;
  const canopy = new T.TextureLoader().load('/assets/elder-glen/tree1.webp');
  canopy.wrapS = canopy.wrapT = T.MirroredRepeatWrapping;
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      clock: fieldTime,
      scan: { value: scan },
      canopy: { value: canopy },
      sun: { value: sun },
      night,
      rain,
    },
    vertexShader:
      windGL +
      `
 attribute vec3 botany,tipOffset;
 varying vec3 base,V,N,aux;
 uniform float clock;
 void main(){
 vec4 p=instanceMatrix*vec4(position,1.);
 base=instanceColor;aux=botany;
 mat3 m=mat3(instanceMatrix);
 N=normalize(m*((normal+vec3(0.,.000001,0.))/max(vec3(.00001),vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])))));
 float eyeRange=distance(instanceMatrix[3].xyz,cameraPosition);
 // Apply the same asymmetric lean to limbs and leaves at every detail level.
 vec2 anchor=instanceMatrix[3].xz;
 vec2 lean=sin(anchor*.143+anchor.yx*.052);
 float height=max(0.,position.y);

 if(botany.y>1.5){
  float vanish=botany.y>2.5?smoothstep(13.,25.,eyeRange):smoothstep(49.,91.,eyeRange);
  p.xyz-=m*tipOffset*vanish;
  height=max(0.,position.y-tipOffset.y*vanish);
  aux.z=mix(botany.z,.48,vanish);
 }
 p.xz+=lean*height*height*length(m[1])*.089;
 vec3 gust=breeze(p.xz,clock);
 p.xz+=gust.xy*aux.z*(.025+.13*position.y)+aux.z*.013*sin(clock*4.2+p.zx*6.2);
 V=p.xyz;
 gl_Position=projectionMatrix*viewMatrix*p;
 }`,
    fragmentShader:
      windGL +
      `
 varying vec3 base,V,N,aux;
 uniform sampler2D scan,canopy;
 uniform vec3 sun;
 uniform float night,rain,clock;
 void main(){
 vec3 n=N*inversesqrt(max(dot(N,N),.00001));
 float distanceToEye=distance(V,cameraPosition);
 vec3 color=base;
 if(abs(aux.y-1.)<.1){
 float bark=mix(texture2D(scan,V.xy*vec2(.83,.38)).g,texture2D(scan,V.zy*vec2(.83,.38)).g,abs(n.x));
 color=vec3(.38,.278,.194)*(.37+bark*1.79);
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

 if(abs(aux.y-1.)>.1)direct*=1.16;
 color*=direct*.9*max(.46,aux.x);
 color*=mix(vec3(1.),vec3(.34,.42,.59),night);
 color*=1.-rain*.18;
 color=mix(color,vec3(.64,.742,.815)*(1.-.74*night),1.-exp(-distanceToEye*(.00019+distanceToEye*.00000026+rain*.0016)));
 gl_FragColor=sRGBTransferEOTF(vec4(color,1.));
 #include <colorspace_fragment>
 }`,
  });
}

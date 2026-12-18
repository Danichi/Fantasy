import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { windGL } from './air.js';
import { fieldTime } from './fields';
const { sin, cos, pow, abs } = Math;
const V = T.Vector3;
const tau = Math.PI * 2;
const unit = (n: number) => Math.max(0, Math.min(1, n));
// Fixed seeds keep individual limbs in place when swapping levels of detail.
class Form {
  p: number[] = [];
  shade: number[] = [];
  index: number[] = [];
  offsets: number[] = [];
  point(v: T.Vector3, s: number, wood = 0, flutter = 0, anchor = v) {
    this.offsets.push(v.x - anchor.x, v.y - anchor.y, v.z - anchor.z);
    this.shade.push(s, wood, flutter);
    this.p.push(v.x, v.y, v.z);
    return this.p.length / 3 - 1;
  }
  limb(a: T.Vector3, b: T.Vector3, r: number, w: number, facets: number) {
    const dir = b.clone().sub(a).normalize();
    const across = new V(0, 0, 1).cross(dir).normalize(),
      forward = dir.clone().cross(across);
    const start = this.p.length / 3;
    for (let j = 0; j < 2; j++)
      for (let k = 0; k < facets; k++) {
        const angle = (tau * k) / facets + 0.23 * j;
        const t = j ? w : r;
        this.point(
          (j ? b : a)
            .clone()
            .addScaledVector(across, t * cos(angle))
            .addScaledVector(forward, t * sin(angle)),
          0.74 + 0.18 * j + 0.09 * sin(k * 4),
          1,
        );
        let i = start + k,
          n = start + ((k + 1) % facets);
        if (j) this.index.push(i, n, i + facets, n, n + facets, i + facets);
      }
  }
  mesh() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('botany', new T.Float32BufferAttribute(this.shade, 3));
    g.setAttribute('tipOffset', new T.Float32BufferAttribute(this.offsets, 3));
    g.setIndex(this.index);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}
// Spread the foliage over distinct terminal forks. The same branch skeleton
// and inner leaf masses remain visible even at the coarsest detail.
function crown(f: Form, c: T.Vector3, rx: number, ry: number, rz: number, seed: number, lod: number, brightness: number) {
  const fan = mulberry32(seed + 15721);
  const count = ry < rx * 0.6 ? 4 : 5;
  for (let tip = 0; tip < count; tip++) {
    const az = seed + tip * 2.4 + fan() * 0.47,
      reach = tip === 0 ? 0.12 : 0.52 + 0.34 * fan();
    const end = c.clone().add(new V(rx * reach * cos(az), ry * (tip === 0 ? 0.46 : fan() * 0.79 - 0.52), rz * reach * sin(az)));
    const scale = 0.52 + fan() * 0.23;
    const light = brightness * (1 + ((end.y - c.y) / ry) * 0.22) * (0.85 + fan() * 0.29);
    const rand = mulberry32(seed * 827 + tip * 433 + 59);
    f.limb(c, end, 0.029 * rx, 0.009 * rx, 3);
    // Irregular convex sprays leave sky between the outer branch tips.
    const start = f.p.length / 3,
      facets = 5;
    const shell = (dir: T.Vector3, k: number) =>
      end.clone().add(new V(dir.x * rx, dir.y * ry * 0.88, dir.z * rz).multiplyScalar(k * scale));
    const top = f.point(shell(new V(0, 1, 0), 1.02), light, 0, 0.49);
    for (let row = 0; row < 2; row++)
      for (let j = 0; j < facets; j++) {
        const a = az + (tau * (j + row * 0.48)) / facets;
        const d = new V(0.93 * cos(a), 0.43 - 0.92 * row + (rand() - 0.5) * 0.46, 0.93 * sin(a));
        const pt = shell(d, 0.76 + rand() * 0.52);
        f.point(pt, light * (0.77 + 0.36 * d.y + 0.26 * (rand() - 0.5)), 0, 0.48);
      }
    const bottom = f.point(shell(new V(0, -1, 0), 0.91), light * 0.49, 0, 0.48);
    for (let j = 0; j < facets; j++) {
      const u = start + 1 + j,
        v = start + 1 + ((j + 1) % facets);
      f.index.push(top, v, u, u, v, u + facets, v, v + facets, u + facets, bottom, u + facets, v + facets);
    }
    // Folded leaves grow along radiating twigs. The high detail model
    // adds to the medium model, with each new spray growing at its own base.
    for (let j = 0; j < (lod === 2 ? 17 : lod === 1 ? 4 : 0); j++) {
      const a = j * 2.4 + az,
        t = rand() * 1.58 - 0.72;
      const d = new V(cos(a), t, sin(a)).normalize();
      const base = shell(d, 0.68),
        tipPos = shell(d, 1.06 + rand() * 0.34);
      const tier = j < 4 ? 2 : 3;
      const size = rx * (0.121 + 0.084 * rand());
      const shade = light * (0.96 + 0.28 * t + 0.24 * rand());
      for (let k = 0; k < 5; k++) {
        const o = base.clone().lerp(tipPos, k / 4);
        const angle = a + (k % 2 ? -1 : 1) * (0.48 + rand() * 0.92);
        const dl = new V(cos(angle), rand() - 0.37 + 0.31 * t, sin(angle))
          .normalize()
          .multiplyScalar(size * (0.71 + rand() * 0.6));
        const width = new V(-sin(angle), rand() - 0.5, cos(angle)).multiplyScalar(size * 0.37);
        const mid = o.clone().addScaledVector(dl, 0.5);
        mid.y += size * 0.18;
        const l = shade * (0.83 + rand() * 0.28),
          idx = f.point(o, l * 0.61, tier, 0.48, base);
        f.point(mid.clone().sub(width), l * 0.83, tier, 0.68, base);
        f.point(mid.clone().add(width), l, tier, 0.68, base);
        mid.y += size * 0.128;
        f.point(mid, l * 1.09, tier, 0.69, base);
        f.point(o.clone().add(dl), l * 1.2, tier, 0.96, base);
        f.index.push(idx, idx + 1, idx + 3, idx, idx + 3, idx + 2, idx + 1, idx + 4, idx + 3, idx + 3, idx + 4, idx + 2);
      }
    }
  }
}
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
export function shrubModel(lod: number) {
  const f = new Form();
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
// Uneven bedding planes, long fissures and fractured shoulders give each outcrop a separate outline.
export function cragModel(seed: number, detail: boolean) {
  const f = new Form(),
    r = mulberry32(seed),
    n = detail ? 19 : 9;
  const profiles = [
    [-0.93, 0.6],
    [-0.47, 1],
    [-0.13, 0.95],
    [0.06, 1],
    [0.12, 0.89],
    [0.31, 0.81],
    [0.45, 0.55],
    [0.49, 0],
  ];
  const tilt = (r() - 0.5) * 0.62;
  for (let i = 0; i < profiles.length; i++)
    for (let j = 0; j < n; j++) {
      const [y, radius] = profiles[i],
        a = (j * tau) / n;
      const rough = (1 + 0.19 * sin(3 * a + seed + 1.4 * y) + 0.12 * sin(5 * a + 0.8 * y) + 0.13 * (r() - 0.5)) * 0.5 * radius;
      const bevel = (v: number) => Math.sign(v) * pow(abs(v), 0.65);
      const x = bevel(sin(a)) * rough,
        z = bevel(cos(a)) * rough;
      const pos = new V(x + tilt * y, y + (0.21 + tilt) * x + 0.138 * z + radius * (r() - 0.5) * 0.152, z - 0.28 * y);
      f.point(pos, (0.64 + unit(y + 0.5) * 0.41) * (i === 3 ? 0.64 : 0.88 + 0.17 * r()));
      let a0 = i * n + j,
        b0 = i * n + ((j + 1) % n);
      if (i < profiles.length - 1) f.index.push(a0, b0, a0 + n, b0, b0 + n, a0 + n);
    }
  return f.mesh();
}
export function wildMaterial(rock: boolean, sun: T.Vector3, night: { value: number }, rain: { value: number }) {
  const scan = new T.TextureLoader().load('/assets/elder-glen/' + (rock ? 'rock' : 'bark') + '.webp');
  scan.wrapS = scan.wrapT = T.RepeatWrapping;
  const moss = rock ? new T.TextureLoader().load('/assets/elder-glen/moss.webp') : null;
  if (moss) moss.wrapS = moss.wrapT = T.RepeatWrapping;
  const canopy = rock ? null : new T.TextureLoader().load('/assets/elder-glen/tree1.webp');
  if (canopy) canopy.wrapS = canopy.wrapT = T.MirroredRepeatWrapping;
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      clock: fieldTime,
      scan: { value: scan },
      moss: { value: moss },
      canopy: { value: canopy },
      sun: { value: sun },
      night,
      rain,
    },
    defines: rock ? { LIMESTONE: 1 } : {},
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
 #ifndef LIMESTONE
 float eyeRange=distance(instanceMatrix[3].xyz,cameraPosition);
 if(botany.y>1.5){
  float vanish=botany.y>2.5?smoothstep(13.,25.,eyeRange):smoothstep(49.,91.,eyeRange);
  p.xyz-=m*tipOffset*vanish;
  aux.z=mix(botany.z,.48,vanish);
 }
 vec3 gust=breeze(p.xz,clock);
 p.xz+=gust.xy*aux.z*(.025+.13*position.y)+aux.z*.013*sin(clock*4.2+p.zx*6.2);
 #endif
 V=p.xyz;
 gl_Position=projectionMatrix*viewMatrix*p;
 }`,
    fragmentShader:
      windGL +
      `
 varying vec3 base,V,N,aux;
 uniform sampler2D scan,canopy,moss;
 uniform vec3 sun;
 uniform float night,rain,clock;
 void main(){
 vec3 n=N*inversesqrt(max(dot(N,N),.00001));
 float distanceToEye=distance(V,cameraPosition);
 vec3 color=base;
 #ifdef LIMESTONE
 vec3 w=pow(abs(n),vec3(4.));w/=max(.001,w.x+w.y+w.z);
 vec3 stone=texture2D(scan,V.zy*.19).rgb*w.x+texture2D(scan,V.xz*.19).rgb*w.y+texture2D(scan,V.xy*.19).rgb*w.z;
 float layer=sin(4.4*V.y+1.2*V.x+.69*V.z+6.2*stone.r);
 vec3 grain=texture2D(scan,V.zy*.71+V.x*.41).rgb;
 color*=.36+.86*stone+.051*layer+.41*grain;
 vec3 carpet=texture2D(moss,V.xz*.43+V.y*.15).rgb;
 float seam=1.-smoothstep(.54,.82,aux.x);
 float moisture=clamp(.36*rain+.52*(1.-smoothstep(1.,8.,V.y))+.39*seam,0.,1.);
 float growth=smoothstep(.39,.63,carpet.g+.23*n.y+.41*moisture-.22*grain.r);
 color=mix(color,carpet*vec3(.72,.96,.49),growth*.86);
 color*=1.-.31*moisture;
 #else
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
 float gaps=mix(.21,.352,close)+.105*(1.-facing);
 if(green<gaps)discard;
 color=mix(color,vec3(.45,.55,.234),.24);
 color*=.37+1.48*green+.33*leaf;
 color+=vec3(.076,.088,.022)*smoothstep(.37,.62,leaf);
 float scatter=pow(max(0.,dot(sun,normalize(V-cameraPosition))),4.);
 color+=vec3(.19,.164,.046)*scatter*aux.x;
 }
 #endif
 float light=max(0.,dot(n,sun));
 float direct=.75+.48*light+.13*n.y;
 float cloud=.83+.17*sin(.018*V.x-.013*V.z+1.51*sin(.013*V.x+.037*V.z)-clock*.072);
 #ifndef LIMESTONE
 if(abs(aux.y-1.)>.1)direct*=1.16;
 #endif
 color*=direct*cloud*max(.46,aux.x);
 color*=mix(vec3(1.),vec3(.34,.42,.59),night);
 color*=1.-rain*.18;
 color=mix(color,vec3(.64,.742,.815)*(1.-.74*night),1.-exp(-distanceToEye*(.00029+distanceToEye*.0000009+rain*.0016)));
 gl_FragColor=sRGBTransferEOTF(vec4(color,1.));
 #include <colorspace_fragment>
 }`,
  });
}

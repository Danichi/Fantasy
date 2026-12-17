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
  point(v: T.Vector3, s: number, wood = 0, flutter = 0) {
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
    g.setIndex(this.index);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}
function crown(f: Form, c: T.Vector3, rx: number, ry: number, rz: number, seed: number, lod: number, brightness: number) {
  const random = mulberry32(seed),
    n = seed >= 612 ? 5 : 7,
    m = seed >= 612 ? 3 : 5;
  const start = f.p.length / 3;
  function surface(u: number, v: number, scale = 1) {
    const x = cos(u) * sin(v),
      y = cos(v),
      z = sin(u) * sin(v);
    let r =
      scale *
      (1 + 0.208 * sin(seed + 5 * x + 2 * z) * cos(5 * y + z) + 0.146 * sin(8 * z - 4 * y + seed) + 0.065 * cos(9 * x + 3 * y));
    return new V(c.x + x * rx * r, c.y + y * ry * r, c.z + z * rz * r);
  }
  for (let i = 0; i <= m; i++)
    for (let j = 0; j < n; j++) {
      const u = (tau * (j + 0.5 * i)) / n,
        v = (Math.PI * i) / m;
      const pt = surface(u, v);
      f.point(pt, (0.52 + 0.48 * cos(v) * 0.74 + 0.18 * random()) * brightness, 0, 0.4);
      const a = start + i * n + j,
        b = start + i * n + ((j + 1) % n);
      if (i < m) f.index.push(a, b, a + n, b, b + n, a + n);
    }
  if (lod === 0) return;
  // Shallow secondary lobes carry the windward tips. Reuse the lower-detail
  // shape so the sparse distant crown never degenerates into crossed cards.
  const buds = mulberry32(seed + 2917);
  for (let j = 0; j < 8; j++) {
    const dir = 2.4 * j + seed,
      v = 0.61 + buds() * 1.84;
    const centre = surface(dir, v, 0.92);
    const begin = f.p.length / 3;
    crown(f, centre, rx * 0.32, ry * 0.369, rz * 0.371, seed + 612 + j, 0, brightness * (1.03 + 0.28 * cos(v)));
    for (let k = begin; k < f.p.length / 3; k++) f.shade[k * 3 + 1] = 2;
  }
  // Woody shoots emerge in fans around each crown, carrying folded, pointed leaves.
  for (let s = 0; s < (lod === 2 ? 51 : 15); s++) {
    const u = tau * random(),
      v = Math.acos(random() * 2 - 1);
    const p = surface(u, v, 1.02);
    const out = new V(cos(u) * sin(v), cos(v), sin(u) * sin(v));
    const size = rx * (0.09 + 0.12 * random());
    const branch = p.clone().addScaledVector(out, size * 0.91);
    branch.y += size * 0.18;
    const shade = (0.62 + 0.32 * out.y + 0.3 * random()) * brightness;
    // Each higher level is a strict superset. The shader grows the extra
    // shoots from the parent crown before their cell changes density.
    const tier = s < 15 ? 2 : 3;
    for (let k = 0; k < 5; k++) {
      const a = u + (k % 2 ? 1 : -1) * (0.42 + random()),
        l = size * (0.48 + 0.69 * random());
      const q = p.clone().lerp(branch, k / 5);
      const dir = new V(cos(a), random() - 0.36, sin(a)).multiplyScalar(l);
      const mid = q.clone().addScaledVector(dir, 0.55);
      mid.y += l * 0.19;
      const side = new V(-sin(a), 0.2, cos(a)).multiplyScalar(l * 0.31);
      const t = f.point(q, 0.64 * shade, tier, 0.4);
      f.point(mid.clone().sub(side), shade * 0.91, tier, 0.7);
      f.point(mid.clone().add(side), shade * 1.08, tier, 0.78);
      f.point(q.add(dir), shade, tier, 1);
      f.index.push(t, t + 1, t + 2, t + 2, t + 1, t + 3);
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
  let fork = new V(0.03 * r(), 0.29 + 0.066 * r(), 0.029 * r());
  f.limb(root, new V(0, 0.085, 0), 0.048, 0.028, lod ? 9 : 5);
  f.limb(new V(0, 0.064, 0), fork, 0.029, 0.02, lod ? 9 : 5);
  const count = slender ? 8 : type === 1 ? 12 : 9;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1),
      a = i * 2.4 + type + r() * 0.43;
    const run = (slender ? 0.073 : 0.27) * (1 - t * 0.73) * (0.8 + 0.36 * r());
    const c = new V(cos(a) * run, 0.438 + t * (slender ? 0.445 : 0.38) + 0.05 * r(), sin(a) * run);
    const mid = fork.clone().lerp(c, 0.6);
    mid.x += 0.035 * sin(a);
    mid.y -= 0.051;
    f.limb(fork, mid, 0.018 * (1 - t * 0.35), 0.009, lod ? 6 : 3);
    f.limb(mid, c, 0.01, 0.004, lod ? 6 : 3);
    const rad = (slender ? 0.094 : 0.161) * (0.91 + 0.33 * r()) * (1 - 0.16 * t);
    crown(f, c, rad, slender ? 0.18 : rad * (0.8 + 0.33 * r()), rad * 0.95, 117 * type + i, lod, 0.79 + 0.28 * t);
  }
  if (lod === 2)
    for (let i = 0; i < 6; i++)
      f.limb(new V(0, 0.085, 0), new V(0.11 * sin(i * 2.4), -0.025, 0.11 * cos(i * 2.4)), 0.022, 0.006, 6);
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
  const scan = new T.TextureLoader().load('/assets/elder-glen/' + (rock ? 'moss' : 'bark') + '.webp');
  scan.wrapS = scan.wrapT = T.RepeatWrapping;
  const canopy = rock ? null : new T.TextureLoader().load('/assets/elder-glen/tree1.webp');
  if (canopy) canopy.wrapS = canopy.wrapT = T.MirroredRepeatWrapping;
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { clock: fieldTime, scan: { value: scan }, canopy: { value: canopy }, sun: { value: sun }, night, rain },
    defines: rock ? { LIMESTONE: 1 } : {},
    vertexShader:
      windGL +
      `
 attribute vec3 botany;
 varying vec3 base,V,N,aux;
 uniform float clock;
 void main(){
 vec4 p=instanceMatrix*vec4(position,1.);
 base=instanceColor;aux=botany;
 mat3 m=mat3(instanceMatrix);
 N=normalize(m*(normal/max(vec3(.00001),vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])))));
 #ifndef LIMESTONE
 float eyeRange=distance(instanceMatrix[3].xyz,cameraPosition);
 if(botany.y>1.5){
  float vanish=botany.y>2.5?smoothstep(13.,25.,eyeRange):smoothstep(49.,91.,eyeRange);
  p.xyz=mix(p.xyz,instanceMatrix[3].xyz+vec3(0.,length(m[1])*.57,0.),vanish);
 }
 vec3 gust=breeze(p.xz,clock);
 p.xz+=gust.xy*botany.z*(.025+.13*position.y)+botany.z*.013*sin(clock*4.2+p.zx*6.2);
 #endif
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
 #ifdef LIMESTONE
 vec3 w=pow(abs(n),vec3(4.));w/=max(.001,w.x+w.y+w.z);
 vec3 stone=texture2D(scan,V.zy*.19).rgb*w.x+texture2D(scan,V.xz*.19).rgb*w.y+texture2D(scan,V.xy*.19).rgb*w.z;
 float layer=sin(4.4*V.y+1.2*V.x+.69*V.z+6.2*stone.r);
 vec3 grain=texture2D(scan,V.zy*.71+V.x*.41).rgb;
 color*=.36+.86*stone+.051*layer+.41*grain;
 color=mix(color,color*vec3(.52,.67,.28),smoothstep(.46,.91,n.y)*smoothstep(.34,.54,stone.g));
 #else
 float wrinkle=texture2D(scan,vec2(V.x+V.z,V.y)*.41).g;
 if(abs(aux.y-1.)<.1) color=vec3(.32,.216,.147)*(.5+wrinkle*1.17);
 else{
 // Project leaf clusters along each face of the crown. Folding the UVs
 // inside the leafy part of the scan avoids a seam at the texture boundary.
 vec3 weights=n*n;
 weights*=weights;
 weights/=max(.0001,weights.x+weights.y+weights.z);
 vec3 st=V*.345+.044*sin(V.yzx*3.46+V.zxy*1.24);
 vec3 uv=.40*(abs(fract(st*.5)*2.-1.)-.5);
 vec2 mid=vec2(.5,.595);
 float bough=dot(weights,vec3(texture2D(canopy,mid+uv.zy).g,
     texture2D(canopy,mid+uv.xz).g,texture2D(canopy,mid+uv.xy).g));
 vec2 tips=(st.xy+vec2(.42,-.81)*st.z)*1.61;
 float leaf=texture2D(canopy,mid+.35*(abs(fract(tips)*2.-1.)-.5)).g;
 float facing=abs(dot(n,normalize(cameraPosition-V)));
 if(aux.y<.5&&facing<.28&&bough+leaf*.6+facing*1.8<.72)discard;
 float green=(bough*.62+leaf*.38);
 if(facing<.46&&green+.21*facing<.303)discard;
 color=mix(color,vec3(.52,.59,.237),.16);
 color*=.23+2.18*green+.29*leaf;
 color+=vec3(.11,.15,.046)*smoothstep(.24,.54,leaf);
 color+=vec3(.092,.105,.026)*smoothstep(.36,.65,bough)*aux.x;
 color*=1.+.18*sin(V.x*3.4+V.z*2.97+sin(V.y*5.3));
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

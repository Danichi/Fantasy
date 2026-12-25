import * as THREE from 'three';
import { DARK_U, darkSkyGL } from '../../render/darkSky';
import { darkGL, darkTex, SCANS } from './surfaces';

// What stands at the edge of the Dark: the Bitten Mountain in the north-west,
// under the sun, with a bowl scooped out of its ridge as clean as a bite; bare
// ranges all the way round; and far off, one broken wheel as big as a hill.
// They stand at their true places, miles out past the map's edge, so they
// shift against each other as you travel. Drawn at the sky's own depth: no far
// plane cuts them, and the air on them is worked out here.

const H = (x: number, y: number) => {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const noise = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v;
};
const ridged = (x: number, y: number, o: number) => {
  let a = 0.5, s = 0, w = 0, prev = 1;
  for (let k = 0; k < o; k++) {
    const n = 1 - Math.abs(noise(x, y) * 2 - 1);
    s += a * n * n * prev;
    prev = 0.35 + 0.65 * n;
    w += a;
    a *= 0.5;
    [x, y] = [x * 1.63 + y * 1.21 + 5.2, y * 1.63 - x * 1.21 + 1.7];
  }
  return s / w;
};
const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A patch of far land: `h(u, v)` over a rectangle facing the map; u runs along it, v away from it. */
function patch(nu: number, nv: number, h: (u: number, v: number) => number, at: (u: number, v: number) => [number, number]) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3), idx: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, [x, z] = at(u, v), k = (j * (nu + 1) + i) * 3;
      pos[k] = x;
      pos[k + 1] = h(u, v);
      pos[k + 2] = z;
    }
  // Farthest rows first: at one shared depth, whatever is drawn last stands in front.
  for (let j = nv - 1; j >= 0; j--)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + nu + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Make sure it faces up whichever way round the patch was laid.
  if ((g.attributes.normal as THREE.BufferAttribute).getY(Math.floor(pos.length / 6)) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1]!, idx[i]!];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  return g;
}

/** Seen from here (between the Gravewood and Elder Glen); bearings are atan2(z, x). */
const FROM = [350, -280] as const;
const D = Math.PI / 180;

function bittenMountain() {
  // u 0 is its southern (left) foot, 1 its northern (right); a long shoulder climbs to two horns, the bite between.
  const bearing = (u: number) => (-128 + u * 66) * D, near = 3300, deep = 2300;
  const at = (u: number, v: number): [number, number] => {
    const a = bearing(u), r = near + v * deep;
    return [FROM[0] + Math.cos(a) * r, FROM[1] + Math.sin(a) * r];
  };
  const line = (u: number) => 1080 * sm(0.0, 0.43, u) ** 1.25 * (1 - 0.30 * sm(0.72, 0.9, u)) * (1 - sm(0.84, 1.02, u) * 0.75) + 90 * sm(0.5, 0.72, u) * (1 - sm(0.74, 0.86, u));
  return patch(300, 110, (u, v) => {
    const x = u * 4200, y = v * deep;
    const spine = 0.52 + 0.05 * Math.sin(u * 9);
    const front = Math.min(1, Math.max(0, v / spine)), back = 1 - sm(spine, 1, v);
    // Buttresses and gullies run down the face, widening as they fall.
    const fall = ridged(x / 330 + noise(x / 500, y / 700) * 1.1, y / 1500, 4);
    const fine = ridged(x / 92, y / 260, 3);
    let h = line(u) * (v < spine ? front ** 1.35 : back);
    h *= 0.72 + 0.42 * fall * (0.4 + 0.6 * front) + 0.10 * fine;
    h += 34 * (noise(x / 60, y / 60) - 0.5) * sm(0.1, 0.5, front) + 26 * noise(x / 23, y / 40) * sm(0.7, 1, front);
    // The bite: a ball taken out of the ridge, its wall fluted where the teeth went.
    const cx = 0.585 * 4200, cy = spine * deep - 170, R = 640, up = 1130;
    const a = Math.atan2(y - cy, x - cx), flute = 1 + 0.018 * Math.sin(a * 34 + noise(a * 5, 2) * 7) + 0.012 * Math.sin(a * 83);
    const d = Math.hypot(x - cx, Math.min(0, y - cy) * 0.92) / flute; // (behind the ball's middle it is cut clean through)
    if (d < R) h = Math.min(h, up - Math.sqrt(R * R - d * d) + 14 * noise(x / 30, y / 30));
    return h - 60;
  }, at);
}
/** Bare ranges round the rest of the sky, `far` metres out. */
function ranges(far: number, tall: number, seed: number, nu: number, a0: number, a1: number) {
  const at = (u: number, v: number): [number, number] => {
    const a = (a0 + (a1 - a0) * u) * D, r = far + v * 1300;
    return [Math.cos(a) * r * 1.12, Math.sin(a) * r];
  };
  return patch(nu, 22, (u, v) => {
    const s = u * (a1 - a0) * D * far, ends = sm(0, 0.03, u) * (1 - sm(0.97, 1, u));
    const mass = noise(s / 1500 + seed, 0.3) ** 1.6, crag = ridged(s / 420 + seed * 3, v * 1.4 + noise(s / 300, 1), 4);
    // Here and there the top is sheared off flat, or a needle stands alone.
    const mesa = sm(0.55, 0.62, noise(s / 900 + seed * 7, 4.1)), raw = (0.22 + 1.05 * mass) * (0.45 + 0.8 * crag);
    const needle = Math.max(0, noise(s / 85 + seed, 9) - 0.82) * 3.2 * sm(0.3, 0.55, v) * (1 - sm(0.55, 0.8, v));
    const shape = sm(0, 0.5, v) ** 0.8 * (1 - sm(0.6, 1, v));
    return tall * ends * shape * (Math.min(raw, 1.2 - mesa * 0.62) + needle) - 55;
  }, at);
}
/** The Fallen Wheel: rim and eight spokes, half sunk, leaning. */
function fallenWheel() {
  const g: THREE.BufferGeometry[] = [], R = 430;
  const seg = 72, broken = (a: number) => noise(a * 3.1 + 7, 2) * 0.35 + 0.8;
  const pos: number[] = [], idx: number[] = [];
  const box = (p: (s: number, t: number, w: number) => [number, number, number], n: number) => {
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++) for (const [t, w] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) pos.push(...p(i / n, t, w));
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
      const a = base + i * 4 + k, b = base + i * 4 + ((k + 1) % 4);
      idx.push(a, b, a + 4, b, b + 4, a + 4);
    }
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    const e = base + n * 4;
    idx.push(e, e + 1, e + 2, e, e + 2, e + 3);
  };
  // The rim stands from the ground up and over, and stops short, broken.
  box((s, t, w) => {
    const a = -0.35 + s * 3.35, r = R * (0.83 + 0.17 * t * broken(a * 4)) + (noise(a * 20, t * 9) - 0.5) * 12;
    return [Math.cos(a) * r, Math.sin(a) * r, (w - 0.5) * 78];
  }, seg);
  for (let k = 0; k < 5; k++) {
    const a = (k * Math.PI) / 4 - 0.12, len = [1, 0.96, 0.42, 1, 0.7][k]!;
    box((s, t, w) => {
      const r = R * (0.12 + s * 0.74 * len), side = (t - 0.5) * (44 - 10 * s) + (noise(s * 9 + k, t * 5) - 0.5) * 9;
      return [Math.cos(a) * r - Math.sin(a) * side, Math.sin(a) * r + Math.cos(a) * side, (w - 0.5) * 52];
    }, 10);
  }
  box((s, t, w) => {
    const a = s * Math.PI * 2, r = R * (0.05 + 0.13 * t);
    return [Math.cos(a) * r, Math.sin(a) * r, (w - 0.5) * 96];
  }, 24);
  const b = new THREE.BufferGeometry();
  b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  b.setIndex(idx);
  const flat = b.toNonIndexed();
  flat.computeVertexNormals();
  const a = 162 * D, r = 4300;
  flat.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(FROM[0] + Math.cos(a) * r, 20, FROM[1] + Math.sin(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, Math.PI / 2 - a + 0.45, 0.16, 'YXZ')), new THREE.Vector3(1, 1, 1)));
  g.push(flat);
  return flat;
}

const VERT = /* glsl */ `
varying vec3 vDW, vDN;
uniform vec3 shift; uniform vec4 open;
void main(){ vDW=position+shift; vDN=normal;
  // (where the open sea is, there is nothing beyond it)
  vec2 way=normalize(position.xz-vec2(${FROM[0].toFixed(1)},${FROM[1].toFixed(1)}));
  vDW.y-=open.z*1300.*smoothstep(open.w,open.w+.3,dot(way,open.xy));
  vec4 p=projectionMatrix*viewMatrix*vec4(vDW,1.); p.z=p.w*DEPTH; gl_Position=p; }`;
const FRAG = /* glsl */ `
varying vec3 vDW, vDN;
uniform vec3 shift;
uniform sampler2D slate, rock, rockN;
${darkGL}
${darkSkyGL.replace('uniform float dkNight, dkTime;\nuniform vec3 dkSun;', '')}
void main(){
  vec3 vQ=vDW-shift;
  vec3 n=normalize(vDN), w=dBlend(n), toP=vDW-cameraPosition; float dist=length(toP); vec3 V=toP/dist;
  vec3 N=dTriN(rockN,vQ/210.,n,w,1.7); N=normalize(N+(dTriN(rockN,vQ/47.,n,w,1.3)-n)*.75);
  vec3 a=dTri(rock,vQ/170.,w)/.16*.6+dTri(slate,vQ/61.,w)/.045*.4;
  float L=dot(a,vec3(.2126,.7152,.0722));
  // Beds tilted the way the whole land was pushed; screes below, bare stone above.
  float bed=(vDW.y+vQ.x*.10-vQ.z*.05)/46.+dF(vQ/260.)*4.;
  float band=smoothstep(.38,.62,dN(vec3(bed,1.,3.)))*.65+.35*dN(vec3(bed*4.3,7.,1.));
  vec3 col=mix(vec3(.078,.066,.066),vec3(.128,.108,.103),band)*mix(.5,1.45,clamp(L*.62,0.,1.));
  col=mix(col,vec3(.125,.108,.102)*(.7+.4*L),smoothstep(.72,.90,n.y)*.8);
  // A dead forest climbs its feet.
  float wood=(1.-smoothstep(40.,250.,vDW.y+150.*dF(vQ/170.)-60.))*smoothstep(.45,.75,n.y);
  col=mix(col,vec3(.028,.020,.020)*(.6+.8*dN(vQ/vec3(7.,60.,7.))),wood*.85);
  float up=.5+.5*N.y, lit=max(0.,dot(N,dkSun));
  vec3 sunL=mix(vec3(1.9,.62,.42),vec3(2.4,.36,.10),dkNight), sky=mix(vec3(.54,.30,.31),vec3(.165,.128,.124),dkNight);
  // Light creeping over every edge that has the sun behind it.
  float edge=pow(1.-abs(dot(N,-V)),3.)*pow(max(0.,dot(V,dkSun)),2.);
  vec3 c=col*(sky*mix(.42,1.,up)*mix(.6,1.25,clamp(L*.5,0.,1.))+sunL*lit*1.3)+sunL*edge*.10;
  // Violet, very far off, in a crack or two.
  float vn=dVein(vQ/62.,.012); c+=vec3(.20,.10,1.)*vn*.34;
  // Miles of air: thickest along the ground.
  float side=pow(.5+.5*dot(normalize(V.xz),normalize(dkSun.xz)),3.);
  vec3 air=mix(mix(vec3(.066,.019,.024),vec3(.225,.048,.043),side),mix(vec3(.0025,.001,.001),vec3(.040,.0085,.0045),side),dkNight);
  float low=exp(-max(0.,vDW.y)/mix(230.,150.,dkNight));
  float k=1.-exp(-dist*mix(.000072,.00006,dkNight)*(1.+3.2*low));
  c=mix(c,air,clamp(k*mix(1.,.8,dkNight),0.,1.));
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

let cache: THREE.BufferGeometry[] | null = null;
const geometry = () => (cache ??= [ranges(5200, 640, 1.7, 420, -205, 155), ranges(3500, 330, 8.3, 380, -60, 205), fallenWheel(), bittenMountain()]);

export class DarkSkyline {
  readonly group = new THREE.Group();
  readonly ready = Promise.resolve();
  private mats: THREE.ShaderMaterial[] = [];
  private shift = { value: new THREE.Vector3() };
  /** the way to the open sea (x, z), how open it is, and how wide */
  private open = { value: new THREE.Vector4(0.93, 0.37, 0, -0.25) };
  constructor() {
    this.group.name = 'dark-skyline';
    // Farthest first, each a hair nearer than the last, all of them behind everything that is really there.
    geometry().forEach((g, i) => {
      const depth = 0.99999 + (4 - i) * 0.0000015;
      const m = new THREE.ShaderMaterial({
        uniforms: { ...DARK_U, shift: this.shift, open: this.open, slate: { value: darkTex(SCANS.slate[0]) }, rock: { value: darkTex(SCANS.rock[0]) }, rockN: { value: darkTex(SCANS.rock[1], true) } },
        vertexShader: VERT.replace('DEPTH', depth.toFixed(8)),
        fragmentShader: FRAG,
        side: THREE.FrontSide,
      });
      this.mats.push(m);
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = 990 + i;
      this.group.add(mesh);
    });
  }
  /** The mountains stand round the Gravewood and the Glen. Go farther than that and they keep their distance. */
  update(_dt: number, eye: THREE.Vector3) {
    const dx = eye.x - FROM[0], dz = eye.z - FROM[1], d = Math.hypot(dx, dz), k = Math.max(0, d - 900) / Math.max(1, d);
    this.shift.value.set(dx * k, 0, dz * k);
    this.open.value.z = 1 - sm(900, 1700, Math.hypot(eye.x - 4140, eye.z + 1260));
  }
  dispose() {
    this.group.removeFromParent();
    for (const m of this.mats) m.dispose();
  }
}

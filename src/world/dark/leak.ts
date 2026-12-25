import * as THREE from 'three';
import { DARK_U, darkSkyGL } from '../../render/darkSky';
import { BREACH, POOL, round, SEA, SUNWARD, WALL, world } from './landform/aurelleLand';
import { mix } from './landform/strip';
import { noise3 } from './masonry/mason';

// The black sea, coming through the wall that was built to keep it: over the
// top where the head of the wall has gone, and down the joint of the gate.

type Pt = [x: number, y: number, z: number, half: number];
const VERT = /* glsl */ `
attribute vec4 q; varying vec4 vq; varying vec3 vW, vN;
void main(){ vq=q; vW=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const FRAG = /* glsl */ `
varying vec4 vq; varying vec3 vW, vN;
${darkSkyGL}
float lkN(vec2 p){ return skN(p); }
void main(){
  // q: across -1..1, metres run, how sheer it falls 0..1, which one
  float t=dkTime, v=mix(1.6,9.,vq.z), seed=vq.w*7.3; vec2 p=vec2(vq.x*mix(1.,3.2,step(.5,vq.w-.5)),vq.y);
  float a=lkN(vec2(p.x*5.+seed,p.y*.16-t*v*.16)), b=lkN(vec2(p.x*15.+seed,p.y*.42-t*v*.42)), c=lkN(vec2(p.x*41.,p.y*1.3-t*v*1.3)), d=lkN(vec2(p.x*2.1+seed,p.y*.05-t*v*.05));
  float run=vq.y, tear=smoothstep(0.,36.,run)*vq.z;
  float strand=smoothstep(.25+.32*tear,.66+.2*tear,a*.5+b*.36+d*.3), foam=strand*(.22+.95*b*b+.5*c*c)*mix(.35,1.,vq.z);
  float edge=1.-smoothstep(.42+.5*a,1.,abs(vq.x)+.12*b);
  vec3 V=normalize(cameraPosition-vW), N=normalize(vN+vec3(a-.5,0.,b-.5)*.9);
  vec3 lit=mix(vec3(1.5,.62,.50),vec3(1.5,.24,.075),dkNight)*(.30+.70*max(0.,dot(N,dkSun)));
  vec3 sky=mix(vec3(.30,.155,.16),vec3(.035,.020,.018),dkNight);
  float g=pow(max(0.,dot(reflect(-V,N),dkSun)),24.);
  vec3 col=vec3(.010,.0075,.009)+foam*(sky*1.15+lit*.24)+lit*g*.7;
  float al=edge*mix(.93,clamp(strand*1.05+.12*(1.-tear),0.,1.),max(tear,.25*vq.z));
  float dist=length(cameraPosition-vW); col=mix(col,mix(vec3(.098,.046,.051),vec3(.0165,.0075,.0062),dkNight),1.-exp(-dist*.0019));
  gl_FragColor=vec4(col,al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/** Where it strikes: a low cloud, always turned to you. */
const SPRAY_V = /* glsl */ `attribute vec3 c; varying vec3 vq; void main(){ vq=c; vec3 e=cameraPosition-position, r=normalize(vec3(e.z,0.,-e.x)+1e-5); vec3 w=position+r*c.x*c.z+vec3(0.,(c.y*.62+.42)*c.z,0.); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
const SPRAY_F = /* glsl */ `varying vec3 vq; ${darkSkyGL}
void main(){ vec2 p=vq.xy; float t=dkTime; float n=skN(p*2.2+vec2(vq.z,-t*.35))*.6+skN(p*5.+vec2(t*.1,-t*.7))*.4; float r=length(p*vec2(1.,1.15)); float a=(1.-smoothstep(.15,1.,r+(n-.5)*.55))*n;
  gl_FragColor=vec4(mix(vec3(.36,.185,.185),vec3(.115,.040,.022),dkNight),a*.42);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class LeakWater {
  readonly group = new THREE.Group();
  private mats: THREE.ShaderMaterial[] = [];
  private pos: number[] = [];
  private q: number[] = [];
  private idx: number[] = [];
  /** A run of water down these points; `side` lies across it. */
  private run(pts: Pt[], side: THREE.Vector3, id: number, cols = 6) {
    const base = this.pos.length / 3, n = pts.length;
    let far = 0;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(n - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), sheer = Math.max(0, Math.min(1, (a[1] - b[1]) / l));
      if (i) far += Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1], p[2] - pts[i - 1]![2]);
      for (let k = 0; k <= cols; k++) {
        const u = (k / cols) * 2 - 1, w = p[3] * (1 + 0.16 * (noise3(i * 0.4, k, id) - 0.5)), belly = (1 - u * u) * 0.35 * sheer;
        this.pos.push(p[0] + side.x * u * w - side.z * belly, p[1], p[2] + side.z * u * w + side.x * belly);
        this.q.push(u, far, sheer, id);
      }
      if (i) for (let k = 0; k < cols; k++) { const o = base + i * (cols + 1) + k, r = o - cols - 1; this.idx.push(r, o, r + 1, r + 1, o, o + 1); }
    });
  }
  constructor() {
    this.group.name = 'aurelle-leak';
    const D = Math.PI / 180, feet: [number, number, number, number][] = [];
    // Over the wall.
    {
      const a = BREACH.a, S = new THREE.Vector3(...((): [number, number, number] => { const [x0, z0] = round(100, a - 1), [x1, z1] = round(100, a + 1); return [x1 - x0, 0, z1 - z0]; })()).normalize(), half = BREACH.half * D * WALL.r, pts: Pt[] = [];
      for (let r = WALL.r + WALL.thick + 5; r > WALL.r - 1; r -= 1.6) { const [x, z] = round(r, a); pts.push([x, SEA + 0.03 - 0.5 * Math.max(0, (WALL.r + 5 - r) / 6) ** 2, z, half * 1.02]); }
      const y0 = pts[pts.length - 1]![1], N = 26;
      for (let i = 1; i <= N; i++) { const t = i / N, y = mix(y0, POOL.level - 0.3, t ** 1.6), out = 1 + 2.7 * Math.sqrt(Math.max(0, y0 - y)), [x, z] = round(WALL.r - out, a); pts.push([x, y, z, half * (1.02 - 0.18 * t)]); if (i === N) feet.push([x, POOL.level, z, 9], [x, POOL.level, z, 6]); }
      this.run(pts, S, 1, 12);
      const [fx, fz] = round(WALL.r - 24, a - 1.4);
      feet.push([fx, POOL.level, fz, 7]);
    }
    // Down the joint of the gate, and from two or three places where the stones have parted.
    const jet = (s: number, t: number, y0: number, half: number, kick: number, id: number) => {
      const pts: Pt[] = [], N = 20, S = new THREE.Vector3(Math.cos(SUNWARD), 0, -Math.sin(SUNWARD));
      for (let i = 0; i <= N; i++) { const k = (i / N) ** 1.5, y = mix(y0, POOL.level - 0.2, k), [x, z] = world(s + kick * Math.sqrt(k), t); pts.push([x, y, z, half * (0.7 + 0.9 * k)]); }
      this.run(pts, S, id, 4);
      const e = pts[N]!;
      feet.push([e[0], POOL.level, e[2], half * 3 + 1.6]);
    };
    jet(-(WALL.r + 0.6), 0, 6.5, 0.42, 1.2, 2);
    jet(-(WALL.r - 0.4), -11.6, -7, 0.5, 2.6, 3);
    jet(-(WALL.r - 0.4), 12.3, -19, 0.35, 2.2, 4);
    // What the pool can't hold runs off across the mud, and is gone into the rift.
    {
      const line: [number, number, number][] = [[-116, 60, -37.05], [-111, 65, -36.8], [-106, 69, -36.9], [-102, 71.5, -37.6], [-99.6, 72.5, -40], [-98.8, 73, -44], [-98.4, 73.2, -49]], pts: Pt[] = line.map(([s, t, y]) => { const [x, z] = world(s, t); return [x, y + 0.16, z, 0.9]; });
      const [ax, az] = world(-116, 60), [bx, bz] = world(-100, 72), l = Math.hypot(bx - ax, bz - az);
      this.run(pts, new THREE.Vector3((bz - az) / l, 0, -(bx - ax) / l), 5, 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('q', new THREE.Float32BufferAttribute(this.q, 4));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    const water = new THREE.ShaderMaterial({ uniforms: DARK_U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide }), mesh = new THREE.Mesh(g, water);
    mesh.renderOrder = 4;
    mesh.name = 'aurelle-falls';
    const sp: number[] = [], sc: number[] = [], si: number[] = [];
    for (const [x, y, z, r] of feet) for (let k = 0; k < 2; k++) { const b = sp.length / 3, rr = r * (1 + k * 0.7); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { sp.push(x, y, z); sc.push(u * 1.35, v, rr); } si.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const s = new THREE.BufferGeometry();
    s.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    s.setAttribute('c', new THREE.Float32BufferAttribute(sc, 3));
    s.setIndex(si);
    const mist = new THREE.ShaderMaterial({ uniforms: DARK_U, vertexShader: SPRAY_V, fragmentShader: SPRAY_F, transparent: true, depthWrite: false, side: THREE.DoubleSide }), cloud = new THREE.Mesh(s, mist);
    cloud.frustumCulled = false;
    cloud.renderOrder = 5;
    cloud.name = 'aurelle-spray';
    this.mats.push(water, mist);
    this.group.add(mesh, cloud);
  }
  update(_dt: number, eye: THREE.Vector3) {
    this.group.visible = Math.hypot(eye.x - 4260, eye.z + 1080) < 1300;
  }
}

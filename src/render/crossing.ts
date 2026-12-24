import * as THREE from 'three';

// Crossing between the living world and the Dark. Nobody walks through a door:
// the world you stand in is drawn out from under you and the other one comes
// up in its place, on the same hills. First the sky drains and the distance
// goes, as if something had hold of the middle of the picture and pulled; then
// a held breath, while the worlds change places behind the last frame of the
// old one; then that frame burns away from the sky down, far hills first, the
// ground at your feet last.

/** Seconds: the pull, then the giving way. */
const PACE = { in: { gather: 2.1, reveal: 4.2 }, out: { gather: 1.0, reveal: 2.8 } };
export type Way = keyof typeof PACE;

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const DEPTH_FRAG = /* glsl */ `varying vec2 vUv; uniform sampler2D tDepth; uniform float near,far;
void main(){ float z=texture2D(tDepth,vUv).r; float d=z>=.99999?9000.:near*far/(far-z*(far-near)); gl_FragColor=vec4(d,0.,0.,1.); }`;
const FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D live, old, liveFar, oldFar;
uniform vec2 centre; uniform float aspect, gather, reveal, out_, time, breath;
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y); }
float f2(vec2 p){ return n2(p)*.5+n2(p*2.1+3.)*.27+n2(p*4.3+9.)*.15+n2(p*9.+1.)*.08; }
/** what the pull does to a world's colour: g 0 untouched .. 1 all but gone. far in metres, 9000 for sky */
vec3 drain(vec3 c,float far,float g){
  float sky=step(8000.,far), l=dot(c,vec3(.299,.587,.114));
  // The sky first, then the distance, then what is near.
  float turn=smoothstep(mix(.30,.0,sky),mix(1.,.62,sky),g);
  float reach=mix(900.,16.,pow(smoothstep(.12,1.,g),.55));
  float lost=mix(1.-exp(-pow(far/reach,1.5)),1.,sky)*smoothstep(.05,.5,g);
  vec3 grey=mix(c,vec3(l)*mix(vec3(1.,.93,.92),vec3(1.05,1.,.92),out_),turn*.86);
  vec3 veil=mix(vec3(.082,.013,.020)*(1.+1.6*l*sky),vec3(.80,.70,.55)*(.72+.34*l),out_);
  grey*=mix(1.,mix(.46,1.05,out_),turn*(1.-sky));
  return mix(grey,veil,lost*mix(.90,.96,sky)*smoothstep(0.,.85,g));
}
/** the picture, dragged toward the middle: k is how hard; g how far it has drained (each thing by its own distance) */
vec3 drawn(sampler2D t,sampler2D f,vec2 uv,float k,float g){
  vec2 d=uv-centre; float r=length(d*vec2(aspect,1.));
  float turn=k*.10*exp(-r*2.4), c=cos(turn), s=sin(turn);
  d=mat2(c,s*aspect,-s/aspect,c)*d;
  if(abs(k)<.004){ vec3 o=texture2D(t,centre+d).rgb; return g>0.?drain(o,texture2D(f,centre+d).r,g):o; }
  vec3 sum=vec3(0.); float w=0., j=h2(gl_FragCoord.xy+time);
  for(int i=0;i<14;i++){ float a=(float(i)+j)/14., q=1.-a*.75;
    vec2 at=clamp(centre+d*(1.-k*(.10+.34*a)*(.35+r)),.001,.999);
    vec3 o=texture2D(t,at).rgb;
    sum+=(g>0.?drain(o,texture2D(f,at).r,g):o)*q; w+=q; }
  return sum/w;
}
void main(){
  vec2 q=vUv-centre; float r=length(q*vec2(aspect,1.));
  vec3 col;
  if(reveal<=0.){
    float k=gather*gather;
    col=drawn(live,liveFar,vUv,k*.62,gather);
  }else{
    float ease=1.-reveal, k=ease*ease*ease;
    float fo=texture2D(oldFar,vUv).r;
    vec3 was=drawn(old,oldFar,vUv,.62+reveal*.9,1.);
    vec3 now=drawn(live,liveFar,vUv,-k*.30,0.);
    // Fades in: the new sky rises out of black, the land after it.
    float fn=texture2D(liveFar,vUv).r, skyN=step(8000.,fn);
    float up=smoothstep(mix(.16,.0,skyN),mix(.86,.42,skyN),reveal);
    float ln=dot(now,vec3(.299,.587,.114));
    now=mix(mix(vec3(ln)*vec3(.62,.30,.31),vec3(.86,.78,.66)*(.55+.6*ln),out_),now,up)*mix(mix(.16,1.1,out_),1.,up);
    // The order things go in: sky, far, near, and ragged all the way.
    float order=fo>8000.?.0:mix(.78,.26,clamp(log(1.+fo)/6.4,0.,1.));
    vec2 np=vUv*vec2(aspect,1.);
    float rag=f2(np*5.+vec2(0.,-time*.05))*.26+f2(np*19.)*.07-.15;
    float t=reveal*1.45-order-rag;
    float skyO=step(8000.,fo), m=smoothstep(0.,mix(.30,.62,skyO),t+skyO*.10);
    col=mix(was,now,m);
    // The edge of it smoulders, barely.
    float e=(1.-skyO)*smoothstep(-.02,.03,t)*(1.-smoothstep(.03,.12,t))*smoothstep(0.,.08,reveal)*(1.-smoothstep(.75,1.,reveal));
    vec3 hot=mix(vec3(.95,.13,.05),vec3(1.,.80,.42),out_);
    col+=hot*e*(.02+.10*smoothstep(.35,.8,f2(np*31.+time*.5)))*mix(1.,.5,out_);
  }
  // Dark closes in at the rim of sight, and lets go.
  float shut=reveal>0.?pow(1.-reveal,2.):gather*gather;
  col*=1.-mix(.85,.25,out_)*shut*smoothstep(.28,1.05,r);
  col=mix(col,mix(vec3(0.),vec3(1.,.95,.84),out_),breath*mix(.72,.35,out_));
  gl_FragColor=vec4(col,1.);
}`;

/** The live view, and the picture laid over it while crossing. */
export class Crossing {
  /** 0 idle, 1 the pull, 2 the giving way */
  phase: 0 | 1 | 2 = 0;
  /** just begun (for whoever makes its sound) */
  fresh = false;
  private way: Way = 'in';
  private t = 0;
  private swap: (() => void) | null = null;
  private live?: THREE.FramebufferTexture;
  private old?: THREE.FramebufferTexture;
  private liveFar = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private oldFar = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private farMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: DEPTH_FRAG, uniforms: { tDepth: { value: null }, near: { value: 0.1 }, far: { value: 1000 } }, depthTest: false, depthWrite: false });
  private mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: {
      live: { value: null }, old: { value: null }, liveFar: { value: null }, oldFar: { value: null }, centre: { value: new THREE.Vector2(0.5, 0.5) },
      aspect: { value: 1 }, gather: { value: 0 }, reveal: { value: 0 }, out_: { value: 0 }, time: { value: 0 }, breath: { value: 0 },
    },
  });
  /** the wheel you go through, when it is in view */
  toward: THREE.Vector3 | null = null;
  constructor() {
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }
  get active() {
    return this.phase !== 0;
  }
  /** Nothing moves while you are between: control comes back as the new ground settles. */
  get holding() {
    return this.phase === 1 || (this.phase === 2 && this.t < PACE[this.way].reveal * 0.52);
  }
  /** `swap` changes the worlds, unseen, at the turn. */
  begin(way: Way, swap: () => void, toward: THREE.Vector3 | null = null) {
    this.phase = 1;
    this.fresh = true;
    this.way = way;
    this.t = 0;
    this.swap = swap;
    this.toward = toward?.clone() ?? null;
  }
  cancel() {
    this.phase = 0;
    this.swap = null;
    this.free();
  }
  private free() {
    this.live?.dispose();
    this.old?.dispose();
    this.live = this.old = undefined;
  }
  /** Before the frame's drawing: moves time on, and changes the worlds when it is time. */
  update(dt: number) {
    if (!this.phase) return;
    const pace = PACE[this.way];
    // A long frame (the new world building itself) must not eat the animation.
    this.t += Math.min(dt, 0.05);
    if (this.phase === 1 && this.t >= pace.gather && this.old) {
      const swap = this.swap;
      this.swap = null;
      this.phase = 2;
      this.t = 0;
        swap?.();
    } else if (this.phase === 2 && this.t >= pace.reveal) this.cancel();
  }
  private copy(r: THREE.WebGLRenderer, t: THREE.FramebufferTexture | undefined, w: number, h: number) {
    if (!t || t.image.width !== w || t.image.height !== h) {
      t?.dispose();
      t = new THREE.FramebufferTexture(w, h);
      t.colorSpace = THREE.NoColorSpace;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
    }
    r.copyFramebufferToTexture(t);
    return t;
  }
  /** After the frame is on the screen: lay the crossing over it. `depth`: the frame's own depth, if there is one. */
  draw(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, depth: THREE.Texture | null) {
    if (!this.phase) return;
    const size = r.getDrawingBufferSize(new THREE.Vector2()), w = Math.floor(size.x), h = Math.floor(size.y), u = this.mat.uniforms, pace = PACE[this.way], auto = r.autoClear;
    r.autoClear = false;
    this.live = this.copy(r, this.live, w, h);
    const far = (to: THREE.WebGLRenderTarget) => {
      to.setSize(w, h);
      const f = this.farMat.uniforms;
      f.tDepth!.value = depth;
      f.near!.value = camera.near;
      f.far!.value = depth ? camera.far : 40;
      this.quad.material = this.farMat;
      r.setRenderTarget(to);
      r.render(this.scene, this.cam);
      r.setRenderTarget(null);
    };
    far(this.liveFar);
    if (this.phase === 1) {
      // The last of the old world, kept (cheaply) as it goes: the turn may come on any frame.
      this.old = this.copy(r, this.old, w, h);
      far(this.oldFar);
    }
    u.live!.value = this.live;
    u.old!.value = this.old;
    u.liveFar!.value = this.liveFar.texture;
    u.oldFar!.value = this.oldFar.texture;
    u.aspect!.value = w / h;
    u.out_!.value = this.way === 'out' ? 1 : 0;
    u.time!.value += 0.016;
    const c = u.centre!.value as THREE.Vector2;
    if (this.phase === 1) {
      c.set(0.5, 0.52);
      if (this.toward) {
        const p = this.toward.clone().project(camera);
        if (p.z < 1 && Math.abs(p.x) < 0.8 && Math.abs(p.y) < 0.8) c.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
      }
    }
    const g = Math.min(1, this.t / pace.gather), v = Math.min(1, this.t / pace.reveal);
    u.gather!.value = this.phase === 1 ? g : 1;
    u.reveal!.value = this.phase === 2 ? Math.max(1e-4, v * v * (3 - 2 * v) * 0.6 + v * 0.4) : 0;
    // One held breath at the turn.
    u.breath!.value = this.phase === 1 ? THREE.MathUtils.smoothstep(g, 0.86, 1) : 1 - THREE.MathUtils.smoothstep(this.t, 0, 0.5);
    this.quad.material = this.mat;
    r.render(this.scene, this.cam);
    r.autoClear = auto;
  }
  /** How far the eye is drawn out, in degrees of view: in with the pull, easing home after. */
  get fov() {
    const p = PACE[this.way];
    if (this.phase === 1) return -9 * Math.pow(Math.min(1, this.t / p.gather), 2.2);
    if (this.phase === 2) return 15 * Math.pow(1 - Math.min(1, this.t / (p.reveal * 0.7)), 3);
    return 0;
  }
}

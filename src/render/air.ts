import * as T from 'three';
import { densityGL } from './atmosphere';
import { nearLightsGL } from './glow';

// The air between you and things: sunbeams falling past trees, arches, roofs
// and masts, valley mist, and the glow round lamps. All of it is soft, so it is
// worked out in a picture a third as wide and high (a ninth of the pixels), a
// dozen steps to a ray. The steps start somewhere else each frame and the
// frames are blended, which is what makes a dozen look like a hundred. The
// screen pass then lays it over the full picture, matching depths, so that a
// beam behind a pillar does not leak in front of it.
//
// Channels: r sunlit air along the ray, g mist along it (for the haze),
// b depth, a the glow of lamps and window shafts.

const quad = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

/** Which clouds stand before the sun, over this much country round you. */
const CLOUD_SPAN = 4096, CLOUD_SIZE = 256;
/** Cloud shadow on the ground, laid out once every few frames instead of worked out for every pixel. */
export const cloudMapGL = /* glsl */ `
uniform sampler2D cloudMap;
uniform vec3 cloudRect; // corner, and one over the width
uniform vec2 cloudSlant; // metres sideways for each metre up, along the light
float cloudOver(vec3 p){
 vec2 uv=(p.xz-cloudSlant*p.y-cloudRect.xy)*cloudRect.z;
 vec2 e=abs(uv-.5);
 return textureLod(cloudMap, uv, 0.).r*(1.-smoothstep(.42,.5,max(e.x,e.y)));
}
`;
const cloudBake = /* glsl */ `
${densityGL}
uniform vec3 cloudRect,uSunDir;
varying vec2 vUv;
void main(){
 vec2 at=cloudRect.xy+vUv/cloudRect.z;
 gl_FragColor=vec4(cloudShade(vec3(at.x,0.,at.y),uSunDir));
}`;

/** Shared by the air and the screen pass: is this point lit by the sun? */
export const sunShadeGL = /* glsl */ `
#ifdef FAR_SHADE
uniform highp sampler2DShadow farShade;
uniform mat4 farSpace;
float farLit(vec3 p,float bias){
 vec3 q=(farSpace*vec4(p,1.)).xyz;
 vec3 e=abs(q-.5);
 float edge=smoothstep(.44,.5,max(e.x,e.y));
 if(edge>=1.||e.z>=.5)return 1.;
 return mix(textureLod(farShade, q-vec3(0.,0.,bias), 0.),1.,edge);
}
#else
float farLit(vec3 p,float bias){return 1.;}
#endif
`;

const march = /* glsl */ `
${cloudMapGL}
${sunShadeGL}
${nearLightsGL}
#ifdef NEAR_SHADE
uniform highp sampler2DShadow sunVisibility;
#endif
uniform mat4 lightSpace;
uniform sampler2D tDepth,tNoise,history,waterDepthMap;
uniform float waterLevel;
uniform mat4 uProjInv,uCamWorld,previousVP;
uniform vec3 uCamPos;
uniform vec4 thick; // near the ground, one over how fast it thins upward, at every height, height of the ground
uniform float valleyMist,airDrift,airFloor,turn,valid,rays,uClouds,humid,airFade;
uniform int steps;
varying vec2 vUv;
float lit(vec3 p){
 #ifdef NEAR_SHADE
 vec3 q=(lightSpace*vec4(p,1.)).xyz;
 if(all(greaterThan(q,vec3(.004)))&&all(lessThan(q,vec3(.996))))return textureLod(sunVisibility, q-vec3(0.,0.,.0012), 0.);
 #endif
 return farLit(p,.0008);
}
void main(){
 float depth=textureLod(tDepth, vUv, 0.).r;
 if(uCamPos.y>=waterLevel)depth=min(depth,textureLod(waterDepthMap, vUv, 0.).r);
 vec4 v=uProjInv*vec4(vUv*2.-1.,depth*2.-1.,1.);
 vec3 wp=(uCamWorld*vec4(v.xyz/v.w,1.)).xyz;
 vec3 ray=wp-uCamPos;
 float dist=length(ray);
 ray/=max(dist,.0001);
 float z=-v.z/v.w;
 bool sky=depth>=.99999;
 if(sky)dist=3000.;
 // Interleaved gradient noise, moved on each frame by the golden ratio.
 float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+turn*.61803399);
 float span=min(dist,REACH),sun=0.,open=0.,mist=0.;
 vec2 blown=vec2(airDrift,.32*airDrift)*.35;
 if(rays>.001||valleyMist>.01)for(int i=0;i<steps;i++){
  // Short steps near, long ones far: that is how a beam is seen.
  float a=(float(i)+jitter)/float(steps);
  float t=span*a*a,dt=span*2.*a/float(steps);
  vec3 p=uCamPos+ray*t;
  float h=max(0.,p.y-thick.w);
  float wisps=1.;
  if(valleyMist>.01){
   wisps=smoothstep(.18,.79,textureLod(tNoise,(p.xz-blown)*.0027,1.).r);
   mist+=exp(-max(0.,p.y-2.-airFloor)*.087)*wisps*dt;
  }
  if(rays>.001){
   float rho=(thick.x*exp(-h*thick.y)+thick.z)*(.55+.45*wisps)*exp(-t*airFade);
   if(rho>.00002){open+=rho*dt;sun+=rho*dt*lit(p)*(1.-cloudOver(p)*uClouds*.8);}
  }
 }
 // Open sunlit air is only haze, and the haze is laid on already. A beam is light beside shade.
 sun*=mix(.2,1.,smoothstep(0.,.4,1.-sun/max(open,.00001)));
 vec4 now=vec4(sun,mist*.009*valleyMist,z,lampAir(ray,dist,uCamPos,humid));
 vec4 last=previousVP*vec4(sky?ray*400.:wp-uCamPos,1.);
 vec2 uv=last.xy/max(.0001,last.w)*.5+.5;
 if(valid>.5&&last.w>0.&&all(greaterThan(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.)))){
  vec4 was=textureLod(history, uv, 0.);
  float keep=.9*(1.-smoothstep(.06,.24,abs(was.b-last.w)/max(1.,last.w)));
  if(sky)keep=was.b>200.?.9:0.;
  if(!(was.r>=0.)||!(was.a>=0.))keep=0.;
  now=vec4(mix(now.r,was.r,keep),mix(now.g,was.g,keep),z,mix(now.a,was.a,keep));
 }
 gl_FragColor=now;
}`;

/** For the screen pass: read the air behind this pixel. */
export const airGL = /* glsl */ `
uniform sampler2D tAir;
uniform vec4 airInk; // sunlit air: colour, and how strongly it is seen against the light
uniform vec3 airTint;
vec4 airAt(vec2 uv,float z){
 vec2 size=vec2(textureSize(tAir,0)),at=uv*size-.5,f=fract(at);
 ivec2 i=ivec2(floor(at)),top=ivec2(size)-1;
 vec4 a=texelFetch(tAir,clamp(i,ivec2(0),top),0),b=texelFetch(tAir,clamp(i+ivec2(1,0),ivec2(0),top),0);
 vec4 c=texelFetch(tAir,clamp(i+ivec2(0,1),ivec2(0),top),0),d=texelFetch(tAir,clamp(i+1,ivec2(0),top),0);
 vec4 w=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y)+.002;
 w/=.02+abs(vec4(a.b,b.b,c.b,d.b)-z)/max(z,.5);
 return (a*w.x+b*w.y+c*w.z+d*w.w)/dot(w,vec4(1.));
}
`;

const soft = () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false });
type Pass = (m: T.ShaderMaterial, t: T.WebGLRenderTarget) => void;

/** How the beams look: `strength` in the picture, how thick the air is `always`, with the sun `low`, among `trees`, in a harbour (`sea`); `fade` keeps them near, one over metres. */
export const SUNBEAMS = { strength: 0.55, always: 0.0012, low: 0.0056, trees: 0.0045, sea: 0.0018, fade: 0.018 };
const shift = new T.Matrix4();

export class Air {
  /** a third of the picture's width and height */
  static readonly SHARE = 3;
  private now = soft();
  private was = soft();
  private clouds = new T.WebGLRenderTarget(CLOUD_SIZE, CLOUD_SIZE, { format: T.RedFormat, depthBuffer: false });
  private live = false;
  private turn = 0;
  private stale = 0;
  private cloudAt = new T.Vector3(Infinity, 0, 0);
  private cloudSun = new T.Vector3();
  private vp = new T.Matrix4();
  readonly cloudUniforms = {
    cloudMap: { value: this.clouds.texture },
    cloudRect: { value: new T.Vector3() },
    cloudSlant: { value: new T.Vector2() },
  };
  /** for the screen pass */
  readonly uniforms = {
    ...this.cloudUniforms,
    tAir: { value: this.now.texture },
    airInk: { value: new T.Vector4() },
  };
  private bakeMat: T.ShaderMaterial;
  private marchMat: T.ShaderMaterial;
  /** `shared`: the screen pass's own uniforms, read by name. */
  constructor(private shared: Record<string, T.IUniform>) {
    const s = shared;
    this.bakeMat = new T.ShaderMaterial({
      vertexShader: quad, fragmentShader: cloudBake, depthTest: false, depthWrite: false,
      uniforms: { ...this.cloudUniforms, uSunDir: s.uSunDir, cloudField: s.cloudField, airDrift: s.airDrift, overcast: s.overcast, valleyMist: s.valleyMist, seaAir: s.seaAir },
    });
    this.marchMat = new T.ShaderMaterial({
      vertexShader: quad, fragmentShader: march, depthTest: false, depthWrite: false,
      defines: { REACH: '260.' },
      uniforms: {
        ...this.cloudUniforms,
        ...Object.fromEntries(['farShade', 'farSpace', 'sunVisibility', 'lightSpace', 'tDepth', 'tNoise', 'uProjInv', 'uCamWorld', 'uCamPos', 'uClouds', 'lamps', 'glow', 'lampCount', 'shaftBox', 'shaftPower', 'shaftCount', 'waterDepthMap', 'waterLevel'].map((k) => [k, s[k]])),
        steps: { value: 12 }, airFade: { value: 0.018 }, history: { value: null }, previousVP: { value: new T.Matrix4() }, thick: { value: new T.Vector4(0.002, 1 / 24, 0.0002, 0) },
        valleyMist: s.valleyMist, airDrift: s.airDrift, airFloor: s.airFloor, turn: { value: 0 }, valid: { value: 0 }, rays: { value: 0 }, humid: { value: 0 },
      },
    });
  }
  /** After the sky is ready its uniforms replace the first ones: take them over. */
  adopt() {
    for (const m of [this.bakeMat, this.marchMat]) for (const k of ['cloudField', 'airDrift', 'overcast', 'valleyMist', 'seaAir', 'airFloor']) if (k in m.uniforms) m.uniforms[k] = this.shared[k];
  }
  reset() {
    this.live = false;
    this.cloudAt.x = Infinity;
  }
  setSize(w: number, h: number) {
    const a = Math.max(1, Math.ceil(w / Air.SHARE)), b = Math.max(1, Math.ceil(h / Air.SHARE));
    if (this.now.width === a && this.now.height === b) return;
    this.now.setSize(a, b);
    this.was.setSize(a, b);
    this.live = false;
  }
  set steps(n: number) {
    this.marchMat.uniforms.steps.value = n;
  }
  /** Lay the clouds' shadows out over the land round the eye. */
  shadeClouds(eye: T.Vector3, sun: T.Vector3, pass: Pass) {
    const u = this.cloudUniforms, texel = CLOUD_SPAN / CLOUD_SIZE;
    const slant = 1 / Math.max(0.035, sun.y);
    u.cloudSlant.value.set(sun.x * slant, sun.z * slant);
    // (a point up in the air has the shade of the ground its light would reach)
    const x = eye.x - u.cloudSlant.value.x * eye.y, z = eye.z - u.cloudSlant.value.y * eye.y;
    if (this.stale-- > 0 && Math.hypot(x - this.cloudAt.x, z - this.cloudAt.z) < 200 && this.cloudSun.dot(sun) > 0.999999) return;
    this.stale = 5;
    this.cloudAt.set(x, 0, z);
    this.cloudSun.copy(sun);
    u.cloudRect.value.set(Math.round(x / texel) * texel - CLOUD_SPAN / 2, Math.round(z / texel) * texel - CLOUD_SPAN / 2, 1 / CLOUD_SPAN);
    pass(this.bakeMat, this.clouds);
  }
  /** `rays`: is any sunlight to be seen in the air; `ground`: height of the land here; `density`: how thick the air is. */
  gather(camera: T.PerspectiveCamera, vp: T.Matrix4, rays: number, thick: T.Vector4, humid: number, pass: Pass) {
    const m = this.marchMat, u = m.uniforms;
    for (const [name, on] of [['NEAR_SHADE', !!this.shared.sunVisibility.value], ['FAR_SHADE', !!this.shared.farShade.value]] as const)
      if (on !== !!m.defines[name]) {
        if (on) m.defines[name] = 1;
        else delete m.defines[name];
        m.needsUpdate = true;
      }
    u.rays.value = rays;
    u.thick.value.copy(thick);
    u.humid.value = humid;
    u.airFade.value = SUNBEAMS.fade;
    u.turn.value = this.turn = (this.turn + 1) % 64;
    u.valid.value = +this.live;
    // (measured from the eye: far from the middle of the world a shader's sums are too coarse)
    u.previousVP.value.copy(this.vp).multiply(shift.makeTranslation(camera.position));
    u.history.value = this.was.texture;
    pass(m, this.now);
    this.uniforms.tAir.value = this.now.texture;
    [this.was, this.now] = [this.now, this.was];
    this.vp.copy(vp);
    this.live = true;
  }
}

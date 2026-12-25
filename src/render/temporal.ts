import * as T from 'three';

// The world is drawn smaller than the screen, and a little to one side each
// frame. Over a dozen frames every pixel of the screen has had a sample land on
// or beside it: kept, and moved along as the camera moves, they add up to a
// full-size picture with smooth edges, for the price of a small one. (Zelda on
// the Switch and most console games since do the same.)
//
//   frame    the finished small picture, drawn off centre by `shift`
//   history  the full-size picture so far
//   present  history, sharpened a little, with film grain, on the screen

const quad = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const resolve = /* glsl */ `
varying vec2 vUv;
uniform sampler2D frame,history,depth,water;
uniform mat4 turn;     // this frame's screen to the last one's, as one step: the world is too wide for a shader's sums
uniform vec4 depthRow; // what makes a depth metres
uniform vec2 size,full,shift; // small picture, whole picture (pixels); this frame's offset (share of the picture)
uniform float valid,rate;
vec3 past(vec2 uv){
 // Catmull-Rom in five reads: a picture that is moved every frame with plain
 // blending goes soft within a second.
 vec2 at=uv*full,mid=floor(at-.5)+.5,f=at-mid;
 vec2 a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),c=f*(.5+f*(2.-1.5*f)),d=f*f*(-.5+.5*f);
 vec2 bc=b+c,p0=(mid-1.)/full,p1=(mid+c/bc)/full,p2=(mid+2.)/full;
 vec4 s=vec4(textureLod(history, vec2(p1.x,p0.y), 0.).rgb,1.)*(bc.x*a.y)
  +vec4(textureLod(history, vec2(p0.x,p1.y), 0.).rgb,1.)*(a.x*bc.y)
  +vec4(textureLod(history, p1, 0.).rgb,1.)*(bc.x*bc.y)
  +vec4(textureLod(history, vec2(p2.x,p1.y), 0.).rgb,1.)*(d.x*bc.y)
  +vec4(textureLod(history, vec2(p1.x,p2.y), 0.).rgb,1.)*(bc.x*d.y);
 return max(s.rgb/s.a,0.);
}
void main(){
 vec2 at=(vUv-shift)*size,near=floor(at),off=near+.5-at,grow=full/size;
 ivec2 cell=ivec2(near),top=ivec2(size)-1;
 // The samples round this pixel: how near each fell decides what it counts for.
 vec3 fine=vec3(0.),soft=vec3(0.),sum=vec3(0.),square=vec3(0.),lo=vec3(9.),hi=vec3(0.);
 float fineW=0.,softW=0.,z=1.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  ivec2 c=clamp(cell+ivec2(x,y),ivec2(0),top);
  vec3 s=texelFetch(frame,c,0).rgb;
  vec2 d=off+vec2(float(x),float(y));
  float w=exp(-1.4*dot(d*grow,d*grow)),v=exp(-1.9*dot(d,d));
  fine+=s*w;fineW+=w;soft+=s*v;softW+=v;
  sum+=s;square+=s*s;lo=min(lo,s);hi=max(hi,s);
  // Take the nearest thing about: an outline then moves with what it outlines.
  if((x+y&1)==0)z=min(z,texelFetch(depth,c,0).r);
 }
 float ground=texelFetch(depth,clamp(cell,ivec2(0),top),0).r,wet=texelFetch(water,clamp(cell,ivec2(0),top),0).r;
 bool surface=wet<ground;
 if(surface)z=min(z,wet);
 vec4 seen=vec4(vUv*2.-1.,z*2.-1.,1.),last=turn*seen;
 vec2 uv=last.xy/max(.00001,last.w)*.5+.5;
 float linear=1./max(dot(depthRow,seen),.00001);
 soft/=softW;
 gl_FragColor=vec4(soft,min(linear,64000.));
 if(valid<.5||last.w<=0.||any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return;
 float moved=length((uv-vUv)*full);
 vec3 h=past(uv);
 float hz=textureLod(history, uv, 0.).a;
 if(any(isnan(h))||any(isinf(h))||!(hz>0.))return;
 // Something nearer stood here before: what it hid was never seen.
 float expected=last.w*linear;
 if(moved>.35&&hz<expected*.94-.12)return;
 vec3 mean=sum/9.,spread=sqrt(max(square/9.-mean*mean,0.));
 // What was here must still be possible given what is here now. Standing still, be easy on it.
 float slack=mix(2.4,1.1,smoothstep(0.,6.,moved));
 vec3 kept=clamp(h,max(lo,mean-spread*slack-.004),min(hi,mean+spread*slack+.004));
 float change=length(h-kept);
 float take=rate*min(1.,fineW*1.35)*(1.+2.*smoothstep(.05,.3,change));
 if(surface)take=max(take,.3);
 take=clamp(take,0.,1.);
 vec3 fresh=mix(soft,fine/max(fineW,.0001),smoothstep(.02,.3,fineW));
 gl_FragColor.rgb=mix(kept,fresh,take);
}`;
const present = /* glsl */ `
varying vec2 vUv;
uniform sampler2D image;
uniform float sharp,grain,time;
void main(){
 ivec2 c=ivec2(gl_FragCoord.xy),top=textureSize(image,0)-1;
 vec3 m=texelFetch(image,c,0).rgb;
 vec3 n=texelFetch(image,min(c+ivec2(0,1),top),0).rgb,s=texelFetch(image,max(c-ivec2(0,1),ivec2(0)),0).rgb;
 vec3 e=texelFetch(image,min(c+ivec2(1,0),top),0).rgb,w=texelFetch(image,max(c-ivec2(1,0),ivec2(0)),0).rgb;
 vec3 lo=min(m,min(min(n,s),min(e,w))),hi=max(m,max(max(n,s),max(e,w)));
 // Sharpen where there is room to: strong edges are left alone, so none grows a halo.
 vec3 room=sqrt(clamp(min(lo,1.-hi)/max(hi,.001),0.,1.));
 vec3 k=-room*sharp;
 vec3 col=clamp((m+(n+s+e+w)*k)/(1.+4.*k),lo*.92,hi*1.05+.004);
 // Film grain belongs on the finished picture; it also hides the steps between shades in a dark sky.
 float g=fract(sin(dot(gl_FragCoord.xy+fract(time*7.31)*97.,vec2(12.9898,78.233)))*43758.5453)-.5;
 col+=g*(.0035+grain*smoothstep(0.,.17,dot(m,vec3(.3,.55,.15))));
 gl_FragColor=vec4(max(col,0.),1.);
}`;
const inverse = new T.Matrix4();
const target = () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false });
// Offsets that fill a pixel evenly however many of them are used (Halton, bases 2 and 3).
const halton = (i: number, base: number) => {
  let f = 1, r = 0;
  for (; i > 0; i = Math.floor(i / base)) r += (f /= base) * (i % base);
  return r;
};
const offsets = Array.from({ length: 32 }, (_, i) => (i ? [halton(i, 2) - 0.5, halton(i, 3) - 0.5] : [0, 0]));

export class Temporal {
  /** blend frames (smooth edges, steady foliage, a small picture made large); off, the picture goes straight to the screen */
  on = true;
  readonly frame = target();
  private history = target();
  private next = target();
  private phase = 0;
  private phases = 8;
  private live = false;
  private age = 0;
  private eye = new T.Vector3();
  private rotation = new T.Quaternion();
  private projection = new T.Matrix4();
  /** this frame's view, without the offset */
  readonly vp = new T.Matrix4();
  private before = new T.Matrix4();
  private uniforms = {
    frame: { value: this.frame.texture },
    history: { value: this.history.texture },
    depth: { value: null as T.Texture | null },
    water: { value: null as T.Texture | null },
    turn: { value: new T.Matrix4() },
    depthRow: { value: new T.Vector4() },
    size: { value: new T.Vector2(1, 1) },
    full: { value: new T.Vector2(1, 1) },
    shift: { value: new T.Vector2() },
    valid: { value: 0 },
    rate: { value: 0.1 },
  };
  private resolveMat = new T.ShaderMaterial({ vertexShader: quad, fragmentShader: resolve, uniforms: this.uniforms, depthTest: false, depthWrite: false });
  private present = new T.ShaderMaterial({
    vertexShader: quad,
    fragmentShader: present,
    uniforms: { image: { value: this.history.texture }, sharp: { value: 0.1 }, grain: { value: 0 }, time: { value: 0 } },
    depthTest: false,
    depthWrite: false,
  });
  reset() {
    this.live = false;
    this.phase = 0;
  }
  /** `w` by `h`: what is drawn; `fullW` by `fullH`: what is shown. */
  resize(w: number, h: number, fullW = w, fullH = h) {
    if (this.history.width !== fullW || this.history.height !== fullH) this.reset();
    if (!this.on) return void (this.live = false);
    this.frame.setSize(w, h);
    for (const rt of [this.history, this.next]) rt.setSize(fullW, fullH);
    this.uniforms.size.value.set(w, h);
    this.uniforms.full.value.set(fullW, fullH);
    const grow = fullW / w;
    this.phases = Math.min(offsets.length, Math.max(8, Math.round(8 * grow * grow)));
    this.present.uniforms.sharp.value = T.MathUtils.clamp(0.07 + (grow - 1) * 0.09, 0.07, 0.15);
  }
  begin(camera: T.PerspectiveCamera, dt: number) {
    if (
      dt > 0.25 ||
      camera.position.distanceToSquared(this.eye) > 9 ||
      camera.quaternion.angleTo(this.rotation) > 0.5 ||
      Math.abs(this.projection.elements[5] - camera.projectionMatrix.elements[5]) > 0.01
    )
      this.reset();
    this.projection.copy(camera.projectionMatrix);
    camera.updateMatrixWorld();
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!this.on) return void (this.live = false);
    this.eye.copy(camera.position);
    this.rotation.copy(camera.quaternion);
    // Slow frames each count for more, so that the picture settles in the same time.
    this.uniforms.rate.value = T.MathUtils.clamp(dt * 5, 0.085, 0.17);
    const [x, y] = offsets[this.phase++ % this.phases], { width, height } = this.frame;
    this.uniforms.shift.value.set(x / width, y / height);
    camera.projectionMatrix.elements[8] += (2 * x) / width;
    camera.projectionMatrix.elements[9] += (2 * y) / height;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  restore(camera: T.PerspectiveCamera) {
    camera.projectionMatrix.copy(this.projection);
    camera.projectionMatrixInverse.copy(this.projection).invert();
  }
  finish(depth: T.Texture, water: T.Texture, grain: number, time: number, pass: (m: T.ShaderMaterial, t: T.WebGLRenderTarget | null) => void) {
    const u = this.uniforms;
    u.depth.value = depth;
    u.water.value = water;
    u.history.value = this.history.texture;
    const back = inverse.copy(this.vp).invert().elements;
    u.depthRow.value.set(back[3], back[7], back[11], back[15]);
    u.turn.value.multiplyMatrices(this.before, inverse);
    u.valid.value = +this.live;
    // The first frames after a cut are averaged evenly.
    this.age = this.live ? this.age + 1 : 0;
    u.rate.value = Math.max(u.rate.value, 1 / (this.age + 1));
    pass(this.resolveMat, this.next);
    const p = this.present.uniforms;
    p.image.value = this.next.texture;
    p.grain.value = grain;
    p.time.value = time;
    pass(this.present, null);
    [this.history, this.next] = [this.next, this.history];
    this.live = true;
    this.before.copy(this.vp);
  }
}

import * as T from 'three';

const quad = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const resolve = /* glsl */ `
varying vec2 vUv;
uniform sampler2D frame,history,depth,water;
uniform mat4 currentInv,previousVP;
uniform vec2 pixel;
uniform float valid,edges;
// Soften stair-steps within the frame (the usual FXAA, short form): find which
// way an edge runs from its four corners, and blur a little along it.
vec3 along(vec2 uv,vec3 mid){
 const vec3 L=vec3(.299,.587,.114);
 float a=dot(texture2D(frame,uv+pixel*vec2(-1.,-1.)).rgb,L),b=dot(texture2D(frame,uv+pixel*vec2(1.,-1.)).rgb,L);
 float c=dot(texture2D(frame,uv+pixel*vec2(-1.,1.)).rgb,L),d=dot(texture2D(frame,uv+pixel).rgb,L),m=dot(mid,L);
 float lo=min(m,min(min(a,b),min(c,d))),hi=max(m,max(max(a,b),max(c,d)));
 if(hi-lo<max(.03,hi*.1))return mid;
 vec2 dir=vec2((c+d)-(a+b),(a+c)-(b+d));
 float soft=max((a+b+c+d)*.03125,.0078);
 dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+soft),-6.,6.)*pixel;
 vec3 near=.5*(texture2D(frame,uv-dir/6.).rgb+texture2D(frame,uv+dir/6.).rgb);
 vec3 wide=near*.5+.25*(texture2D(frame,uv-dir*.5).rgb+texture2D(frame,uv+dir*.5).rgb);
 float w=dot(wide,L);
 return w<lo||w>hi?near:wide;
}
void main(){
 float ground=texture2D(depth,vUv).r,wet=texture2D(water,vUv).r;
 float z=min(ground,wet);
 vec4 world=currentInv*vec4(vUv*2.-1.,z*2.-1.,1.);
 vec4 last=previousVP*world;
 vec2 uv=last.xy/max(.00001,last.w)*.5+.5;
 vec3 c=texture2D(frame,vUv).rgb;
 if(edges>.5)c=along(vUv,c);
 float linear=1./max(world.w,.00001);
 gl_FragColor=vec4(c,min(linear,64000.));
 if(valid<.5||last.w<=0.||any(lessThan(uv,pixel))||any(greaterThan(uv,1.-pixel)))return;
 vec4 h=texture2D(history,uv);
 if(any(isnan(h))||any(isinf(h)))return;
 float expected=last.w*linear;
 if(abs(h.a-expected)>.035+.018*expected)return;
 // Neighbourhood clipping rejects newly exposed silhouettes and moving foliage.
 vec3 lo=c,hi=c,avg=c;
 for(int i=0;i<4;i++){
  vec2 stepUV=i==0?vec2(pixel.x,0.):i==1?vec2(-pixel.x,0.):i==2?vec2(0.,pixel.y):vec2(0.,-pixel.y);
  vec3 s=texture2D(frame,vUv+stepUV).rgb;
  lo=min(lo,s);hi=max(hi,s);avg+=s;
 }
 float delta=length(c-h.rgb);
 float motion=length((uv-vUv)/pixel);
 float weight=mix(.87,.49,smoothstep(.04,.32,delta))*(1.-.55*smoothstep(1.,24.,motion));
 if(wet<ground)weight*=.22;
 vec3 rgb=mix(c,clamp(h.rgb,lo,hi),weight);
 gl_FragColor.rgb=clamp(rgb+.095*(c-avg*.2),lo,hi);
}`;
const target = () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false });
// Eight centred Halton samples, in pixel units.
const offsets = [
  [0, -0.167],
  [-0.25, 0.167],
  [0.25, -0.389],
  [-0.375, -0.056],
  [0.125, 0.278],
  [-0.125, -0.278],
  [0.375, 0.056],
  [-0.4375, 0.389],
];
export class Temporal {
  /** blend frames (smooth edges, steady foliage); off, the picture goes straight to the screen */
  on = true;
  readonly frame = target();
  private history = target();
  private next = target();
  private phase = 0;
  private live = false;
  private eye = new T.Vector3();
  private rotation = new T.Quaternion();
  private projection = new T.Matrix4();
  private vp = new T.Matrix4();
  private uniforms = {
    frame: { value: this.frame.texture },
    history: { value: this.history.texture },
    depth: { value: null as T.Texture | null },
    water: { value: null as T.Texture | null },
    currentInv: { value: new T.Matrix4() },
    previousVP: { value: new T.Matrix4() },
    pixel: { value: new T.Vector2() },
    valid: { value: 0 },
    edges: { value: 0 },
  };
  private resolveMat = new T.ShaderMaterial({
    vertexShader: quad,
    fragmentShader: resolve,
    uniforms: this.uniforms,
    depthTest: false,
    depthWrite: false,
  });
  private present = new T.ShaderMaterial({
    vertexShader: quad,
    fragmentShader:
      'varying vec2 vUv;uniform sampler2D image;void main(){gl_FragColor=vec4(texture2D(image,vUv).rgb,1.);}',
    uniforms: { image: { value: this.history.texture } },
    depthTest: false,
    depthWrite: false,
  });
  /** smooth edges within a frame as well (when the scene itself isn't multisampled) */
  set edges(on: boolean) {
    this.uniforms.edges.value = on ? 1 : 0;
  }
  reset() {
    this.live = false;
    this.phase = 0;
  }
  resize(w: number, h: number) {
    if (this.frame.width !== w || this.frame.height !== h) this.reset();
    if (!this.on) return void (this.live = false);
    for (const rt of [this.frame, this.history, this.next]) rt.setSize(w, h);
    this.uniforms.pixel.value.set(1 / w, 1 / h);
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
    if (!this.on) return void (this.live = false);
    this.eye.copy(camera.position);
    this.rotation.copy(camera.quaternion);
    const [x, y] = offsets[this.phase++ % offsets.length];
    camera.projectionMatrix.elements[8] += (2 * (x + 0.0546875)) / this.frame.width;
    camera.projectionMatrix.elements[9] += (2 * y) / this.frame.height;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  }
  restore(camera: T.PerspectiveCamera) {
    camera.projectionMatrix.copy(this.projection);
    camera.projectionMatrixInverse.copy(this.projection).invert();
  }
  finish(depth: T.Texture, water: T.Texture, pass: (m: T.ShaderMaterial, t: T.WebGLRenderTarget | null) => void) {
    const u = this.uniforms;
    u.depth.value = depth;
    u.water.value = water;
    u.history.value = this.history.texture;
    u.currentInv.value.copy(this.vp).invert();
    u.valid.value = +this.live;
    pass(this.resolveMat, this.next);
    this.present.uniforms.image.value = this.next.texture;
    pass(this.present, null);
    [this.history, this.next] = [this.next, this.history];
    this.live = true;
    u.previousVP.value.copy(this.vp);
  }
}

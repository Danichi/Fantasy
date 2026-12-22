import { withStandIns } from './standIns';
import * as T from 'three';

// Flatten a 32³ rolling grid into a 256 x 128 texture. Each cell covers 1 m³.
// Integer translations keep stored radiance stationary when the player moves.
const layout = /* glsl */ `
vec2 cellUV(vec3 p){
 vec3 i=floor(p);
 return (vec2(mod(i.y,8.),floor(i.y/8.))*32.+i.xz+.5)/vec2(256.,128.);
}
bool outsideCell(vec3 p){return any(lessThan(p,vec3(0.)))||any(greaterThanEqual(p,vec3(32.)));}
`;
export const indirectGL =
  layout +
  /* glsl */ `
uniform sampler2D volumeLight,roofDepth;
uniform vec3 lightOrigin;
uniform mat4 roofVP;
uniform float roofReady;
uniform vec4 lamps[4];
uniform vec3 glow[4];
float exposed(vec3 p,out float branches){
 branches=0.;
 if(roofReady<.5)return 1.;
 vec3 uv=(roofVP*vec4(p,1.)).xyz*.5+.5;
 float edge=max(abs(uv.x-.5),abs(uv.y-.5));
 if(edge>.499)return 1.;
 // Compare depths before filtering. A gap between branches admits a fraction
 // of snowfall rather than punching one square hole in the shelter mask.
 vec2 size=vec2(textureSize(roofDepth,0));
 vec2 xy=uv.xy*size-.5;
 float blocked=0.,weight=0.;
 for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){
   vec2 cell=floor(xy)+vec2(x,y);
   vec2 delta=cell-xy;
   float w=pow(max(0.,1.-dot(delta,delta)*.25),2.);
   float h=(uv.z-texture2D(roofDepth,(cell+.5)/size).r)*128.;
   branches+=w*smoothstep(5.,10.,h);
   blocked+=w*smoothstep(.36,1.4,h);
   weight+=w;
 }
 branches/=weight;
 return 1.-(1.-smoothstep(.38,.5,edge))*smoothstep(.06,.94,blocked/weight);
}
vec3 indirectAt(vec3 p){
 vec3 local=p-lightOrigin-.5;
 float fade=1.-smoothstep(12.,15.,max(max(abs(local.x-15.5),abs(local.y-15.5)),abs(local.z-15.5)));
 if(fade<=0.)return vec3(0.);
 vec3 grid=floor(local),f=fract(local);
 vec3 light=vec3(0.);
 for(int i=0;i<8;i++){
   vec3 bit=vec3(float(i&1),float((i>>1)&1),float(i>>2));
   vec3 w=mix(1.-f,f,bit);
   light+=texture2D(volumeLight,cellUV(grid+bit)).rgb*w.x*w.y*w.z;
 }
 return light*fade;
}
vec3 lampFog(vec3 ray,float dist,vec3 eye,float humidity){
 vec3 fog=vec3(0.);
 for(int i=0;i<4;i++){
   if(lamps[i].w<=0.)continue;
   vec3 delta=lamps[i].xyz-eye;
   float t=dot(delta,ray);
   if(t<0.||t>dist+.08)continue;
   float r=length(delta-ray*t);
   float falloff=1.-smoothstep(0.,lamps[i].w,r);
   fog+=glow[i]*falloff*falloff*(.003+.024*humidity)/(.4+r*r);
 }
 return fog;
}`;
const grid = () =>
  new T.WebGLRenderTarget(256, 128, {
    type: T.HalfFloatType,
    depthBuffer: false,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  });
const updateGL =
  layout +
  /* glsl */ `
uniform sampler2D samples,previous;
uniform vec3 shift;
uniform float decay;
vec4 readCell(vec3 p){
 if(outsideCell(p)||decay==0.)return vec4(0.);
 return texture2D(previous,cellUV(p))*decay;
}
void main(){
 vec2 tile=floor(gl_FragCoord.xy/32.);
 vec3 cell=vec3(mod(floor(gl_FragCoord.x),32.),tile.x+8.*tile.y,mod(floor(gl_FragCoord.y),32.))+shift;
 vec4 prior=readCell(cell);
 vec4 hit=texelFetch(samples,ivec2(gl_FragCoord.xy),0);
 // Occupied cells anchor the field. Propagation through neighbouring free
 // cells lets light turn corners, with energy lost at each step.
 if(hit.a>0.){
   vec3 source=hit.rgb/hit.a;
   gl_FragColor=vec4(mix(source,prior.rgb,.68*prior.a),1.);
 }else{
   vec3 diffuse=readCell(cell+vec3(1,0,0)).rgb+readCell(cell-vec3(1,0,0)).rgb+
    readCell(cell+vec3(0,1,0)).rgb+readCell(cell-vec3(0,1,0)).rgb+
    readCell(cell+vec3(0,0,1)).rgb+readCell(cell-vec3(0,0,1)).rgb;
   gl_FragColor=vec4(mix(diffuse*.132,prior.rgb,max(.18,prior.a)),prior.a*.992);
 }
}`;
export class Irradiance {
  readonly precipitation:T.Object3D[]=[];
  private seed = grid();
  private old = grid();
  private next = grid();
  private origin = new T.Vector3();
  private ready = false;
  lanterns = 0;
  private overhead = new T.OrthographicCamera(-24, 24, 24, -24, 0.1, 128.1);
  private roof = new T.WebGLRenderTarget(256, 256, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(256, 256),
  });
  private elapsed = Infinity;
  private scene = new T.Scene();
  private gather = new T.ShaderMaterial({
    uniforms: {
      colorMap: { value: null },
      depthMap: { value: null },
      toWorld: { value: new T.Matrix4() },
      origin: { value: this.origin },
    },
    depthWrite: false,
    depthTest: false,
    transparent: true,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    vertexShader:
      layout +
      `
   uniform sampler2D depthMap,colorMap;
   uniform mat4 toWorld;
   uniform vec3 origin;
   varying vec3 energy;
   void main(){
     vec2 uv=(vec2(gl_VertexID%128,gl_VertexID/128)+.5)/128.;
     float z=textureLod(depthMap,uv,0.).r;
     vec4 v=toWorld*vec4(uv*2.-1.,z*2.-1.,1.);
     vec3 cell=v.xyz/v.w-origin;
     energy=clamp(textureLod(colorMap,uv,0.).rgb,0.,3.);
     gl_PointSize=1.;
     gl_Position=outsideCell(cell)||z>=.99999||any(isnan(energy))?vec4(2.,2.,2.,1.):vec4(cellUV(cell)*2.-1.,0.,1.);
   }`,
    fragmentShader: 'varying vec3 energy;void main(){gl_FragColor=vec4(energy,1.);}',
  });
  private spread = new T.ShaderMaterial({
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: updateGL,
    uniforms: {
      samples: { value: this.seed.texture },
      previous: { value: this.old.texture },
      shift: { value: new T.Vector3() },
      decay: { value: 0 },
    },
    depthTest: false,
    depthWrite: false,
  });
  readonly uniforms = {
    volumeLight: { value: this.old.texture },
    lightOrigin: { value: this.origin },
    roofDepth: { value: this.roof.depthTexture },
    roofVP: { value: new T.Matrix4() },
    roofReady: { value: 0 },
    lamps: { value: Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, 0)) },
    glow: { value: Array.from({ length: 4 }, () => new T.Color()) },
  };
  constructor() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(128 * 128 * 3), 3));
    const points = new T.Points(g, this.gather);
    points.frustumCulled = false;
    this.scene.add(points);
    this.overhead.up.set(0, 0, -1);
  }
  reset() {
    this.ready = false;
    this.elapsed = Infinity;
  }
  update(
    r: T.WebGLRenderer,
    world: T.Scene,
    camera: T.PerspectiveCamera,
    color: T.WebGLRenderTarget,
    dt: number,
    pass: (m: T.ShaderMaterial, t: T.WebGLRenderTarget) => void,
  ) {
    const eye = camera.position,
      u = this.uniforms;
    const sites = world.getObjectByName('Elder Glen')?.userData.lampSites as T.Vector3[] | undefined;
    const nearby = (sites ?? [])
      .filter((v) => v.distanceToSquared(eye) < 1600)
      .sort((a, b) => a.distanceToSquared(eye) - b.distanceToSquared(eye));
    for (let i = 0; i < 4; i++) {
      const site = nearby[i];
      if (!site || this.lanterns <= 0.01) {
        u.lamps.value[i].w = 0;
        continue;
      }
      u.lamps.value[i].set(site.x, site.y, site.z, 4.8);
      u.glow.value[i].setRGB(3.9, 1.43, 0.35).multiplyScalar(this.lanterns);
    }
    const origin = eye.clone().floor().addScalar(-16);
    const s = this.spread.uniforms;
    s.shift.value.subVectors(origin, this.origin);
    this.origin.copy(origin);
    s.decay.value = this.ready && dt < 0.5 ? Math.exp(-dt * 0.44) : 0;
    this.elapsed += dt;
    const view = this.overhead;
    const delta = Math.hypot(view.position.x - eye.x, view.position.z - eye.z, view.position.y - eye.y - 64);
    // A small overhead capture keeps off-camera light sources in the grid and
    // doubles as a precipitation shelter map. Avoid rendering the shadow pass twice.
    if (delta > 7 || this.elapsed > 3) {
      // Align to the shelter texel grid so leaves stay registered during travel.
      view.position.copy(eye);
      const pitch = (view.right-view.left)/this.roof.width;
      view.position.x = Math.round(eye.x/pitch)*pitch;
      view.position.z = Math.round(eye.z/pitch)*pitch;
      view.position.y += 64;
      view.lookAt(view.position.x,eye.y,view.position.z);
      view.updateMatrixWorld();
      u.roofVP.value.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
      const shadows = r.shadowMap.needsUpdate,
        auto = r.shadowMap.autoUpdate;
      r.shadowMap.needsUpdate = r.shadowMap.autoUpdate = false;
      const visibility=this.precipitation.map(o=>o.visible);
      try {
        for(const o of this.precipitation)o.visible=false;
        r.setRenderTarget(this.roof);
        withStandIns(() => r.render(world, view));
        u.roofReady.value = 1;
        this.elapsed = 0;
      } finally {
        this.precipitation.forEach((o,i)=>o.visible=visibility[i]);
        r.shadowMap.needsUpdate = shadows;
        r.shadowMap.autoUpdate = auto;
      }
    }
    const auto = r.autoClear;
    const clear=r.getClearColor(new T.Color()), alpha=r.getClearAlpha();
    try {
      r.setRenderTarget(this.seed);
      r.autoClear = false;
      // Alpha counts contributors. Even on an opaque canvas, empty cells start at zero.
      r.setClearColor(0,0);
      r.clear();
      for (const [source, cam] of [
        [this.roof, view],
        [color, camera],
      ] as const) {
        const g = this.gather.uniforms;
        g.colorMap.value = source.texture;
        g.depthMap.value = source.depthTexture;
        g.toWorld.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
        r.render(this.scene, cam);
      }
    } finally {
      r.setClearColor(clear,alpha);
      r.autoClear = auto;
    }
    s.previous.value = this.old.texture;
    pass(this.spread, this.next);
    [this.old, this.next] = [this.next, this.old];
    u.volumeLight.value = this.old.texture;
    this.ready = true;
  }
}

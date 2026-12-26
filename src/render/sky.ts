import { airUniforms, densityGL, skyVolumeGL } from './atmosphere';
import { G } from '../core/settings';
import * as THREE from 'three';
import { skyGL } from '../world/glen/air.js';

const CLOUD_STEPS = { low: 8, medium: 16, high: 28 };
export const SKY = {
  zenith: new THREE.Color('#618ac4'),
  horizon: new THREE.Color('#d6cdbb'),
  sunGlow: new THREE.Color('#fff0d0'),
  cloudLit: new THREE.Color('#ffffff'),
  cloudShade: new THREE.Color('#a9b9d2'),
};

const quad = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const layer = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
/** The way this pixel looks, from its place in the picture. */
const lookGL = `uniform mat3 facing;uniform vec2 lens;varying vec2 vUv;
vec3 lookAlong(vec2 uv){return normalize(facing*vec3((uv*2.-1.)*lens,-1.));}`;

// One sky for the overworld, reflected light and the glass in the valley.
export class Sky {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private capture = new THREE.Scene();
  private pmrem?: THREE.PMREMGenerator;
  private target?: THREE.WebGLRenderTarget;
  private panorama = new THREE.TextureLoader().loadAsync('/assets/elder-glen/sky.webp');
  readonly air = airUniforms();
  private speed = 1.4;
  private uniforms = {
    ...this.air,
    cloudSteps: { value: CLOUD_STEPS[G.clouds] },
    sky: { value: new THREE.Texture() },
    night: { value: 0 },
    rain: { value: 0 },
    flash: { value: 0 },
    // Rain and fog between you and the sky, and their colour (display-linear).
    murk: { value: 0 }, murkTint: { value: new THREE.Color() },
    sun: { value: new THREE.Vector3() },
    moon: { value: new THREE.Vector3() },
    moonPhase: { value: 0 },
    skyGrid: { value: new THREE.Vector3(1, 0, 0) },
    /** the clouds as the player's camera sees them, already drawn (1), or not (0: another camera, which draws its own) */
    ready: { value: 0 },
    tClouds: { value: null as THREE.Texture | null },
    screen: { value: new THREE.Vector2(1, 1) },
  };
  // Marching through clouds is dear and clouds are soft and slow. The player's own
  // picture of them is half as wide and high as the screen's, and a quarter of it
  // is drawn anew each frame; the rest is last frame's, turned with the camera.
  private slice = layer();
  private whole = layer();
  private before = layer();
  private turn = 0;
  private live = false;
  private viewer: THREE.Camera | null = null;
  private march: THREE.ShaderMaterial;
  private gather: THREE.ShaderMaterial;
  private flat = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private flatScene = new THREE.Scene();
  private flatCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private wasFacing = new THREE.Matrix3();
  constructor(sunDir: THREE.Vector3) {
    this.uniforms.sun.value.copy(sunDir);
    const paint = `vec4 heaven(vec3 d){
        vec3 clearSky=firmament(d);
        // Retain a hint of the original high cloud and its palette.
        vec3 veil=sRGBTransferEOTF(vec4(atmosphere(d),1.)).rgb;
        clearSky=mix(clearSky,veil,.17*(1.-night)*(1.-rain)*(1.-seaAir));
        return cloudSky(d,clearSky);
      }`;
    const flat = { vertexShader: quad, depthTest: false, depthWrite: false };
    const view = { facing: { value: new THREE.Matrix3() }, lens: { value: new THREE.Vector2(1, 1) } };
    this.march = new THREE.ShaderMaterial({
      ...flat,
      uniforms: { ...this.uniforms, ...view, skyGrid: { value: new THREE.Vector3(2, 0, 0) }, eye: { value: new THREE.Vector3() }, grid: { value: new THREE.Vector2(1, 1) } },
      fragmentShader: `${skyGL}
      #define cameraPosition eye
      uniform vec3 eye,sun,moon;uniform float moonPhase;uniform vec2 grid;
      ${densityGL}${skyVolumeGL}${paint}${lookGL}
      void main(){
        // (each pixel here is one of the four in a square of the half-size picture)
        gl_FragColor=heaven(lookAlong((floor(gl_FragCoord.xy)*2.+skyGrid.yz+.5)/grid));
      }`,
    });
    this.gather = new THREE.ShaderMaterial({
      ...flat,
      uniforms: { ...view, slice: { value: null }, before: { value: null }, slot: { value: new THREE.Vector2() }, turned: { value: new THREE.Matrix3() }, valid: { value: 0 } },
      fragmentShader: `${lookGL}
      uniform sampler2D slice,before;uniform vec2 slot;uniform mat3 turned;uniform float valid;
      void main(){
        vec2 at=floor(gl_FragCoord.xy);
        vec2 mine=at-2.*floor(at*.5)-slot;
        if(dot(mine,mine)<.1){gl_FragColor=texelFetch(slice,ivec2(at*.5),0);return;}
        vec3 d=turned*lookAlong(vUv);
        vec2 uv=d.xy/max(.0001,-d.z)/lens*.5+.5;
        if(valid>.5&&d.z<0.&&all(greaterThan(uv,vec2(.001)))&&all(lessThan(uv,vec2(.999))))gl_FragColor=textureLod(before, uv, 0.);
        else gl_FragColor=textureLod(slice, ((at-slot)*.5+.5)/vec2(textureSize(slice,0)), 0.);
      }`,
    });
    this.flat.frustumCulled = false;
    this.flatScene.add(this.flat);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;
      void main(){
        dir=position;
        vec4 projected=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position=projected.xyww;
      }`,
      fragmentShader:
        skyGL +
        `
      varying vec3 dir;
      uniform float flash,moonPhase,murk; uniform vec3 murkTint;
      uniform vec3 sun,moon;
      ${densityGL}
      ${skyVolumeGL}
      ${paint}
      uniform sampler2D tClouds;uniform float ready;uniform vec2 screen;
      // Beyond the playable hills, a pair of ridgelines against the northern sky.
      // Their angular position is fixed in the world, never attached to a camera turn.
      float ridgeNoise(float x){
        vec2 i=floor(x)+vec2(0.,1.);
        vec2 n=fract(sin(mod(i,1753.)*43.19)*8271.057);
        return mix(n.x,n.y,fract(x));
      }
      float spine(float x){
        return .52*ridgeNoise(x)+.26*ridgeNoise(x*2.7)+.129*ridgeNoise(x*6.15)
        +.064*ridgeNoise(x*12.8)+.033*ridgeNoise(x*28.5)+.015*ridgeNoise(x*64.);
      }
      vec3 highlands(vec3 view,vec3 d){
        float amount=1.-smoothstep(890.,1930.,length(cameraPosition.xz-vec2(360.,0.)));
        float north=smoothstep(-.03,.68,-d.z);
        if(amount*north<.001||d.y>.34)return view;
        float azimuth=atan(d.x,-d.z);
        float a=azimuth*6.62+48.;
        float y=d.y+clamp(cameraPosition.y/6100.,-.01,.091);
        float level=spine(a);
        float summit=(-.041+.234*level)*north;
        float mid=(-.054+.151*spine(a*1.55+189.))*north;
        if(y>max(summit,mid)+.003)return view;
        float gully=spine(a*4.21+y*13.+.17*ridgeNoise(y*52.+a*14.));
        float split=spine(a*10.-y*36.+1.67*gully);
        float face=clamp(.37+1.73*(gully-.5)+.81*(split-.5),0.,1.);
        float snow=smoothstep(.072,.108,y+.042*(split-.5)+.034*(face-.48)+.02*(level-.5));
        vec3 rock=mix(vec3(.398,.488,.611),vec3(.683,.712,.772),face);
        rock=mix(rock,mix(vec3(.647,.712,.81),vec3(1.,.939,.847),face),snow);
        vec3 mist=vec3(.786,.789,.789);
        rock=mix(rock,mist,.65-.46*smoothstep(-.025,.158,y));
        vec3 foothills=mix(vec3(.322,.431,.501),vec3(.581,.645,.674),gully);
        foothills=mix(foothills,mist,.62-.36*smoothstep(-.07,.103,y));
        rock=mix(rock,foothills,1.-smoothstep(mid-.001,mid+.002,y));
        float light=exp(-abs(azimuth-.16)*3.4);
        rock+=vec3(.121,.076,.024)*light;
        rock*=mix(vec3(1.),vec3(.119,.176,.313),night);
        return mix(view,rock,amount*north*(1.-rain*.68)*(1.-smoothstep(max(summit,mid)-.001,max(summit,mid)+.002,y)));
      }

      void main(){
        vec3 d=normalize(dir);
        vec4 seen=ready>.5?textureLod(tClouds, gl_FragCoord.xy/screen, 0.):heaven(d);
        vec3 col=seen.rgb+seen.a*heavens(d);
        vec3 display=sRGBTransferOETF(vec4(max(col,vec3(0.)),1.)).rgb;
        gl_FragColor=sRGBTransferEOTF(vec4(highlands(display,d)+flash*.33,1.));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,murkTint,murk*(1.-.55*smoothstep(.0,.8,d.y)*(1.-murk)));
        #include <colorspace_fragment>
      }`,
    });
    const shell = new THREE.SphereGeometry(800, 48, 28);
    this.mesh = new THREE.Mesh(shell, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1000;
    const u = this.uniforms, away = new THREE.Mesh(shell, mat);
    this.mesh.onBeforeRender = (r, _s, camera) => {
      const into = r.getRenderTarget();
      u.ready.value = +(this.live && camera === this.viewer);
      if (into) u.screen.value.set(into.width, into.height);
      else r.getDrawingBufferSize(u.screen.value);
      mat.uniformsNeedUpdate = true;
    };
    away.onBeforeRender = () => void ((u.ready.value = 0), (mat.uniformsNeedUpdate = true));
    this.capture.add(away);
  }
  setMurk(k: number, tint: THREE.Color) { this.uniforms.murk.value = k; this.uniforms.murkTint.value.copy(tint); }
  /** Follow the graphics settings. */
  configure() {
    this.uniforms.cloudSteps.value = CLOUD_STEPS[G.clouds];
  }
  async load() {
    const texture = await this.panorama;
    texture.wrapS = THREE.RepeatWrapping;
    this.uniforms.sky.value = texture;
  }
  environment(renderer: THREE.WebGLRenderer, position = new THREE.Vector3()) {
    this.pmrem ??= new THREE.PMREMGenerator(renderer);
    this.target?.dispose();
    const steps = this.uniforms.cloudSteps;
    const count = steps.value;
    steps.value = 8;
    this.capture.children[0].position.copy(position);
    try {
      this.target = this.pmrem.fromScene(this.capture, 0.06, 1, 2000, {
        position,
        size: G.clouds === 'high' ? 128 : 64,
      });
    } finally {
      steps.value = count;
    }
    return this.target.texture;
  }
  setState(
    sun: THREE.Vector3,
    moon: THREE.Vector3,
    night: number,
    cloud: number,
    flash: number,
    phase: number,
    wind = 0.25,
    fog = 0,
    wet = 0,
  ) {
    this.air.overcast.value = cloud;
    this.speed = 0.45 + wind * 6;
    this.air.valleyMist.value = Math.min(
      1,
      fog + 0.32 * wet + 0.31 * (1 - THREE.MathUtils.smoothstep(Math.abs(sun.y), 0.015, 0.24)) * (1 - night),
    );
    const u = this.uniforms;
    u.sun.value.copy(sun);
    u.moon.value.copy(moon);
    u.night.value = night;
    u.rain.value = cloud;
    u.flash.value = flash;
    u.moonPhase.value = phase;
  }
  /** Start the clouds' picture afresh (the light has jumped, or the camera). */
  cut() {
    this.live = false;
  }
  /** Draw this frame's share of the clouds for the player's camera. `w` by `h`: the size the world will be drawn. */
  prepare(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, w: number, h: number) {
    if (!this.mesh.visible || !this.mesh.parent) return void (this.live = false);
    const a = Math.max(1, Math.ceil(w / 4)), b = Math.max(1, Math.ceil(h / 4));
    if (this.slice.width !== a || this.slice.height !== b) {
      this.slice.setSize(a, b);
      this.whole.setSize(a * 2, b * 2);
      this.before.setSize(a * 2, b * 2);
      this.live = false;
    }
    const m = this.march.uniforms, g = this.gather.uniforms;
    m.facing.value.setFromMatrix4(camera.matrixWorld);
    const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / camera.zoom;
    m.lens.value.set(tall * camera.aspect, tall);
    m.eye.value.copy(camera.position);
    m.grid.value.set(a * 2, b * 2);
    g.turned.value.copy(this.wasFacing).transpose();
    // (a great turn in one frame is a cut)
    const p = this.wasFacing.elements, q = m.facing.value.elements;
    if (p[6] * q[6] + p[7] * q[7] + p[8] * q[8] < 0.75) this.live = false;
    const t = (this.turn = (this.turn + 1) % 4);
    g.slot.value.set(+(t === 1 || t === 2), +(t === 1 || t === 3));
    m.skyGrid.value.set(2, g.slot.value.x, g.slot.value.y);
    g.valid.value = +this.live;
    g.slice.value = this.slice.texture;
    g.before.value = this.before.texture;
    const was = r.getRenderTarget(), tone = r.toneMapping;
    r.toneMapping = THREE.NoToneMapping;
    for (const [mat, into] of [[this.march, this.slice], [this.gather, this.whole]] as const) {
      this.flat.material = mat;
      r.setRenderTarget(into);
      r.render(this.flatScene, this.flatCamera);
    }
    r.setRenderTarget(was);
    r.toneMapping = tone;
    this.uniforms.tClouds.value = this.whole.texture;
    [this.whole, this.before] = [this.before, this.whole];
    this.wasFacing.copy(m.facing.value);
    this.viewer = camera;
    this.live = true;
  }
  update(dt: number, camera: THREE.Camera) {
    this.air.airDrift.value += dt * this.speed;
    this.mesh.position.copy(camera.position);
  }
}

import { airUniforms, densityGL, skyVolumeGL } from './atmosphere';
import { G } from '../core/settings';
import * as THREE from 'three';
import { skyGL } from '../world/glen/air.js';

const CLOUD_STEPS = { low: 7, medium: 13, high: 24 };
export const SKY = {
  zenith: new THREE.Color('#618ac4'),
  horizon: new THREE.Color('#d6cdbb'),
  sunGlow: new THREE.Color('#fff0d0'),
  cloudLit: new THREE.Color('#ffffff'),
  cloudShade: new THREE.Color('#a9b9d2'),
};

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
  };
  constructor(sunDir: THREE.Vector3) {
    this.uniforms.sun.value.copy(sunDir);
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
        vec3 clearSky=firmament(d);
        // Retain a hint of the original high cloud and its palette.
        vec3 veil=sRGBTransferEOTF(vec4(atmosphere(d),1.)).rgb;
        clearSky=mix(clearSky,veil,.17*(1.-night)*(1.-rain)*(1.-seaAir));
        vec3 col=cloudSky(d,clearSky);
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
    this.capture.add(new THREE.Mesh(shell, mat));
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
  update(dt: number, camera: THREE.Camera) {
    this.air.airDrift.value += dt * this.speed;
    this.mesh.position.copy(camera.position);
  }
}

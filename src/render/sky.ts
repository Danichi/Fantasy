import * as THREE from 'three';
import { skyGL } from '../world/glen/air.js';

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
  private uniforms = {
    sky: { value: new THREE.Texture() },
    night: { value: 0 },
    rain: { value: 0 },
    flash: { value: 0 },
    sun: { value: new THREE.Vector3() },
    moon: { value: new THREE.Vector3() },
    moonPhase: { value: 0 },
    clock: { value: 0 },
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
      uniform float flash,moonPhase,clock;
      uniform vec3 sun,moon;
      void main(){
        vec3 d=normalize(dir);
        float angle=.006*sin(clock*.017);
        vec3 q=vec3(d.x+angle*d.z,d.y,d.z-angle*d.x);
        vec3 skyColor=atmosphere(q);
        float glow=pow(max(0.,dot(d,sun)),190.);
        float disc=1.-smoothstep(.014,.017,length(d-moon));
        skyColor+=vec3(1.,.83,.58)*glow*.41*(1.-night)*(1.-rain);
        skyColor+=vec3(.77,.84,1.)*disc*night*(.2+.8*moonPhase)*(1.-rain);
        gl_FragColor=sRGBTransferEOTF(vec4(skyColor+flash*.33,1.));
        #include <colorspace_fragment>
      }`,
    });
    const shell = new THREE.SphereGeometry(800, 48, 28);
    this.mesh = new THREE.Mesh(shell, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    this.capture.add(new THREE.Mesh(shell, mat));
  }
  async load() {
    const texture = await this.panorama;
    texture.wrapS = THREE.RepeatWrapping;
    this.uniforms.sky.value = texture;
  }
  environment(renderer: THREE.WebGLRenderer) {
    this.pmrem ??= new THREE.PMREMGenerator(renderer);
    this.target?.dispose();
    this.target = this.pmrem.fromScene(this.capture, 0.06, 1, 2000);
    return this.target.texture;
  }
  setState(sun: THREE.Vector3, moon: THREE.Vector3, night: number, cloud: number, flash: number, phase: number) {
    const u = this.uniforms;
    u.sun.value.copy(sun);
    u.moon.value.copy(moon);
    u.night.value = night;
    u.rain.value = cloud;
    u.flash.value = flash;
    u.moonPhase.value = phase;
  }
  update(dt: number, camera: THREE.Camera) {
    this.uniforms.clock.value += dt;
    this.mesh.position.copy(camera.position);
  }
}

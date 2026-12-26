import './sharedImages';
import { grassSnow } from './grassSnow';
import { mirrorNear, renderRiverMirror } from './riverMirror';
import { closeView, openView } from './view';
import * as THREE from 'three';
import { AUTO_FLOOR, G, onGraphics, Q } from '../core/settings';
import { Post } from './post';
import { PORT_CIRCLE } from '../world/portCity';
import { Sky, SKY } from './sky';

// Direction toward the light that casts shadows. Mutable: the world clock moves
// the sun (and the moon at night); everything reading it follows.
export const SUN_DIR = new THREE.Vector3(-0.415, 0.557, 0.732).normalize();
export const FOG_COLOR = new THREE.Color(0xcfe7ef);

export class Renderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly post: Post | null = null;
  sky: Sky | null = null;
  private dynScale = 1;
  private frameTimes: number[] = [];
  private lastDynAdjust = 0;
  /** seconds spent well under the wanted frame rate with nothing left to give (menus: offer lighter settings) */
  struggling = 0;
  private frameNo = 0;

  constructor(container: HTMLElement) {
    // With post-processing the scene renders into an MSAA target, so the
    // canvas itself doesn't need antialiasing.
    const r = new THREE.WebGLRenderer({ antialias: !Q.post && Q.msaa, powerPreference: 'high-performance', stencil: false });
    r.setPixelRatio(Q.pixelRatio);
    r.setSize(window.innerWidth, window.innerHeight);
    // Checking every shader compile blocks on the GPU driver (seconds at boot and
    // a hitch whenever a new material appears); only do it when debugging.
    r.debug.checkShaderErrors = new URLSearchParams(location.search).has('debug');
    r.shadowMap.enabled = true; // (the sun decides: see configure)
    r.shadowMap.type = THREE.PCFShadowMap;
    // Shadows refresh every other frame (see render()); at 60fps that's invisible.
    r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.06;
    r.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(r.domElement);
    this.renderer = r;

    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.08, 1700);
    // The post pass draws atmospheric haze from depth; Low falls back to fog.
    if (!Q.post) this.scene.fog = new THREE.Fog(FOG_COLOR, 140, 850);

    // Sun: warm key light with a tight shadow box that follows the player.
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.3);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 220;
    this.configureShadow();
    this.sun.shadow.radius = 3.2;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
    this.scene.add(this.sun, this.sun.target);

    // Cool sky fill so shadows read blue, never black (docs/ART-DIRECTION.md §2).
    this.hemi = new THREE.HemisphereLight(0xa9c7ee, 0x6d6a4a, 1.05);
    this.scene.add(this.hemi);

    if (Q.post) this.post = new Post(r, Q.msaa ? 4 : 0);
    this.resize();
    onGraphics((changed) => {
      if (changed.has('shadows')) this.configureShadow();
      if (changed.has('clouds')) this.sky?.configure();
      this.post?.configure();
      if (changed.has('resolution') || changed.has('autoResolution') || changed.has('antialias')) {
        this.dynScale = 1;
        this.frameTimes.length = 0;
        this.resize();
      }
      this.struggling = 0;
    });
    window.addEventListener('resize', () => this.resize());
  }

  /** half the width of the square of ground that has moving shadows */
  private shadowReach = 42;
  private configureShadow() {
    const { shadow } = this.sun, s = shadow.camera;
    this.sun.castShadow = Q.shadows;
    const h = (this.shadowReach = this.shadowNear = G.shadows === 'low' ? 30 : 42);
    s.left = s.bottom = -h;
    s.right = s.top = h;
    s.updateProjectionMatrix();
    if (shadow.map && shadow.mapSize.x !== Q.shadowMapSize) {
      shadow.map.dispose();
      shadow.map = null;
    }
    shadow.mapSize.set(Q.shadowMapSize, Q.shadowMapSize);
    this.frameNo = 0;
  }

  /** Elder Glen panorama and its ambient capture for every overworld region. */
  async useValleySky() {
    this.sky = new Sky(SUN_DIR);
    if(this.post)Object.assign(this.post.finalMat.uniforms,this.sky.air);
    await this.sky.load();
    this.scene.add(this.sky.mesh);
    this.scene.background = null;
    this.scene.environment = this.sky.environment(this.renderer,this.camera.position);
    this.scene.environmentIntensity = 0.42;
    if (this.post) {
      const u = this.post.finalMat.uniforms;
      (u.uHazeColor.value as THREE.Color).copy(SKY.horizon);
      u.uHaze.value = 0.00061; // hills a few hundred metres out read as layers; the sea stays crisp
    }
  }

  /** out at sea (0..1): nothing between you and the horizon but air */
  offing = 0;
  /** the colour distance goes, in this light and weather */
  readonly haze = new THREE.Color();
  private envT = 0;
  private readonly capturedSun=new THREE.Vector3();
  private capturedCloud=0;
  private flash = 0;
  /** Lightning: a brief flash of sky and light. */
  lightning(strength: number) {
    this.flash = Math.max(this.flash, strength);
  }

  /**
   * Time of day and weather: sun/moon, ambient, sky, haze, exposure.
   * `s` comes from WorldTime.state, `w` from Weather.p.
   */
  applyTime(dt: number, s: import('../world/worldTime').SkyState, w: import('../world/weather').WeatherParams & Partial<import('../world/weather').GroundWeather>) {
    this.flash = Math.max(0, this.flash - dt * 3.5);
    const flash = this.flash > 0.02 ? this.flash * (0.6 + 0.4 * Math.sin(this.flash * 40)) : 0;
    SUN_DIR.copy(s.lightDir);
    const cloudDim = 1 - w.cloud * 0.62 - Math.min(1, w.fog) * 0.15;
    // Port Aurelle stands in clean sea air: in fair weather the sky deepens and the sun comes through stronger.
    const port = 1 - THREE.MathUtils.smoothstep(Math.hypot(this.camera.position.x - PORT_CIRCLE.x, this.camera.position.z - PORT_CIRCLE.z), PORT_CIRCLE.r + 200, PORT_CIRCLE.r + 1100);
    const clean = port * (1 - Math.min(1, w.fog + w.rain + w.snow));
    if (this.sky) this.sky.air.seaAir.value = clean;
    this.sun.color.copy(s.sunColor).lerp(new THREE.Color('#ffd79c'), 0.42 * clean * (1 - s.night)); // honeyed off the limestone
    this.sun.intensity = s.sunIntensity * Math.max(0.15, cloudDim) * (1 + 0.62 * clean * (1 - s.night)) + flash * 2.5;
    this.hemi.color.copy(s.hemiSky).lerp(new THREE.Color(0.62, 0.66, 0.72), w.cloud * 0.45 * (1 - s.night));
    // Sunlit cream paving throws warm light back up into the shade.
    this.hemi.groundColor.copy(s.hemiGround).lerp(new THREE.Color('#c79a62'), 0.75 * clean * (1 - s.night));
    this.hemi.color.lerp(new THREE.Color('#d8d2c8'), 0.5 * clean * (1 - s.night));
    this.hemi.intensity = s.hemiIntensity * (1 + w.cloud * 0.12) + flash * 1.2;
    this.scene.environmentIntensity = s.envIntensity * (1 - w.cloud * 0.3);
    // Overcast skies soften shadows.
    this.sun.shadow.radius = 3.2 + w.cloud * 6;
    // A low sun grazes the ground: push the shadow lookup further off the surface
    // or the terrain shadows itself in stripes.
    const low = 1 - THREE.MathUtils.clamp(s.lightDir.y, 0, 1);
    this.sun.shadow.normalBias = 0.05 + low * low * 0.16;
    this.sun.shadow.bias = -0.0004 - low * 0.0008;
    this.sky?.setState(s.sunDir, s.moonDir, s.night, w.cloud, flash, s.moonPhase,w.wind,w.fog,w.wet);
    this.haze.copy(s.haze).lerp(new THREE.Color(0.6, 0.64, 0.7).lerp(new THREE.Color(0.3, 0.34, 0.42), THREE.MathUtils.smoothstep(w.cloud, 0.72, 1)).multiplyScalar(1 - s.night * 0.8), Math.min(1, w.cloud * 0.55 + w.fog * 0.6));
    // (Over the sea by night, distance is grey as well as dark: a deep blue shore looks lit from inside.)
    if (this.offing > 0) this.haze.lerp(new THREE.Color().setScalar((this.haze.r + this.haze.g + this.haze.b) * 0.14), s.night * 0.8 * this.offing);
    if (this.post) {
      this.post.water.uniforms.waterLight.value = (1-s.night)*Math.max(.06, cloudDim)*THREE.MathUtils.smoothstep(s.sunDir.y,-.06,.35);
      this.post.water.uniforms.waterRain.value = w.rain;
      const u = this.post.finalMat.uniforms;
      this.post.indirect.lanterns=THREE.MathUtils.smoothstep(s.night,.03,.67);
      grassSnow.value = this.post.outdoors ? w.pack ?? 0 : 0;
      u.reservoirs.value.set(w.wet,w.pack??0,w.pools??0,w.ice??0);
      u.windStrength.value=w.wind;u.dew.value=w.dew??0;
      const stormy = THREE.MathUtils.smoothstep(w.cloud, 0.72, 1);
      (u.uHazeColor.value as THREE.Color).copy(this.haze);
      (u.uSunColor.value as THREE.Color).copy(s.sunColor);
      u.uHaze.value = 0.00061 + w.fog * 0.0045 + w.rain * 0.0015 + w.snow * 0.003;
      // Off Port Aurelle the wind comes clean off the sea: in fair weather the
      // whole harbour, the castle and the white cliffs beyond stay sharp.
      u.uClear.value = 0.85 * clean;
      u.uHaze.value *= 1 - 0.82 * u.uClear.value;
      u.uExposure.value = s.exposure * (1 + 0.08 * u.uClear.value * (1 - s.night)) * (1 - stormy * 0.26) * (1 + flash * 0.8);
      u.uClouds.value = 0.85 * (1 - w.cloud * 0.8) * (1 - s.night) * (1 - 0.6 * u.uClear.value);
    } else if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(s.haze).lerp(this.haze, this.offing);
      const murk = Math.min(1, w.fog);
      this.scene.fog.near = 140 * (1 - murk * 0.85);
      const distance = Math.max(Math.abs(this.camera.position.z), Math.abs(this.camera.position.x - 900) - 900);
      const valley = 1 - THREE.MathUtils.smoothstep(distance, 520, 960);
      this.scene.fog.near += 260 * port * (1 - murk);
      this.scene.fog.far = (850 + 620 * valley + 2600 * Math.max(port, this.offing * 0.75)) * (1 - murk * (0.7 + 0.18 * this.offing));
    }
    this.renderer.toneMappingExposure = 1.06 * s.exposure;
    // Refresh the image-based ambient light now and then as the sky changes.
    this.envT -= dt;
    const lightingCut = this.capturedSun.distanceToSquared(s.sunDir) > .06 || Math.abs(w.cloud - this.capturedCloud) > .35;
    if (this.sky && (this.envT <= 0 || lightingCut)) {
      if (lightingCut) this.post?.invalidate();
      this.capturedSun.copy(s.sunDir);
      this.capturedCloud=w.cloud;
      this.envT = 20;
      this.scene.environment = this.sky.environment(this.renderer,this.camera.position);
    }
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const pr = Q.pixelRatio * this.dynScale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.post?.setSize(Math.floor(w * pr), Math.floor(h * pr));
  }

  /** Keep the shadow frustum centred on the player so it stays sharp. */
  followShadow(focus: THREE.Vector3) {
    focus = this.reachShadow(focus);
    const texel = (this.shadowReach * 2) / Q.shadowMapSize;
    // Snap to shadow texels to stop shimmering as the player moves.
    const fx = Math.round(focus.x / texel) * texel;
    const fz = Math.round(focus.z / texel) * texel;
    this.sun.target.position.set(fx, focus.y, fz);
    this.sun.position.set(fx, focus.y, fz).addScaledVector(SUN_DIR, this.shadowReach > 100 ? this.shadowReach * 1.6 : 110);
  }
  private shadowNear = 42;
  private readonly shadowFocus = new THREE.Vector3();
  /**
   * From the heights over Port Aurelle the whole town is the view, and a town
   * without shadows looks like a model: up there the sun's shadows are spread
   * over the streets below instead of the few metres round your feet.
   */
  private reachShadow(focus: THREE.Vector3) {
    const p = this.camera.position, near = Math.hypot(p.x - PORT_CIRCLE.x, p.z - PORT_CIRCLE.z) < PORT_CIRCLE.r;
    const want = !near || p.y < 16 ? this.shadowNear : p.y < 32 ? 120 : 250;
    if (want !== this.shadowReach) {
      this.shadowReach = want;
      const s = this.sun.shadow.camera;
      s.left = s.bottom = -want;
      s.right = s.top = want;
      s.near = 1;
      s.far = want > 100 ? want * 3.4 : 220;
      s.updateProjectionMatrix();
    }
    if (want <= 100) return focus;
    // Look where the camera looks.
    return this.camera.getWorldDirection(this.shadowFocus).setY(0).normalize().multiplyScalar(want * 0.8).add(p).setY(8);
  }

  /**
   * Automatic resolution: when frames come slower than asked for, draw fewer
   * pixels; when there is room again, draw more. If fewer pixels don't make
   * frames faster (the processor is what is busy), they are given back.
   */
  trackFrame(dtMs: number, now: number) {
    if (!(dtMs > 0) || dtMs > 400) return; // (paused, loading, another window)
    this.frameTimes.push(dtMs);
    if (this.frameTimes.length > 40) this.frameTimes.shift();
    if (now - this.lastDynAdjust < 900 || this.frameTimes.length < 20) return;
    this.lastDynAdjust = now;
    const took = [...this.frameTimes].sort((p, q) => p - q)[this.frameTimes.length >> 1];
    const target = 1000 / (G.fpsLimit ? Math.min(G.fpsLimit, G.fpsTarget) : G.fpsTarget);
    const now0 = this.dynScale, cut = this.cut;
    let next = now0;
    this.cut = null;
    if (cut) {
      // Did the last cut pay? It should win back at least a fifth of the pixels it took.
      const pixels = 1 - (now0 / cut.from) ** 2;
      this.wasted = took > cut.took * (1 - pixels * 0.2) ? this.wasted + 1 : 0;
      if (this.wasted >= 2) {
        next = Math.min(1, now0 + 0.25);
        this.wasted = 0;
        this.noCuts = now + 30000;
      }
    }
    if (!G.autoResolution) next = 1;
    else if (next === now0) {
      if (took > target * 1.12 && now > this.noCuts) next = now0 * Math.max(0.8, Math.sqrt((target / took) * 1.02));
      else if (took < target * 1.06 && now0 < 1 && now > this.noRaise) next = now0 + 0.04;
    }
    // (never so far down that it can't be made out)
    const floor = Math.min(1, Math.max(AUTO_FLOOR, 0.45 / Q.pixelRatio));
    next = Math.min(1, Math.max(floor, Math.round(next * 25) / 25));
    this.struggling = took > 38 && next >= now0 ? this.struggling + 1 : 0;
    if (Math.abs(next - now0) < 0.02) return;
    if (next < now0) {
      this.cut = { from: now0, took };
      if (now - this.raisedAt < 4000) this.noRaise = now + 20000; // (that last raise was too much)
    } else this.raisedAt = now;
    this.dynScale = next;
    this.rescale = true;
    this.frameTimes.length = 0;
  }
  private cut: { from: number; took: number } | null = null;
  private wasted = 0;
  private raisedAt = -1e9;
  private noCuts = 0;
  private noRaise = 0;
  /** share of the chosen resolution in use */
  get scaleNow() {
    return this.dynScale;
  }

  /** A new resolution waits for the next frame: resizing clears the canvas, and after a draw that is a black flash. */
  private rescale = false;

  /** Lays something over the finished frame, on the screen (render/crossing.ts). */
  after: ((renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, depth: THREE.Texture | null) => void) | null = null;
  /** Draws other mirrors before the frame itself (the black water of the Dark). */
  reflect: ((renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) => void) | null = null;

  render(dt = 1 / 60, surface: number | null = null) {
    if (this.rescale) {
      this.rescale = false;
      this.resize();
    }
    if(this.post) this.post.water.uniforms.waterLevel.value=surface ?? -1e5;
    this.sky?.update(dt, this.camera);
    this.renderer.shadowMap.needsUpdate = this.frameNo++ % 2 === 0;
    openView(this.scene, this.camera, mirrorNear(this.scene, this.camera.position) || !!this.reflect);
    try {
      this.draw(dt, surface);
      this.after?.(this.renderer, this.camera, this.post ? this.post.finalMat.uniforms.tDepth.value : null);
    } finally {
      closeView(this.scene);
    }
  }
  private draw(dt: number, surface: number | null) {
    renderRiverMirror(this.renderer, this.scene, this.camera);
    this.reflect?.(this.renderer, this.scene, this.camera);
    if (this.post) this.post.render(this.scene, this.camera, SUN_DIR, dt);
    else if(surface!==null && this.camera.position.y < surface){
      const old=this.scene.fog;
      this.scene.fog=new THREE.FogExp2(0x16434b,.135);
      try{this.renderer.render(this.scene,this.camera);}finally{this.scene.fog=old;}
    }else this.renderer.render(this.scene, this.camera);
  }
}

import './sharedImages';
import { grassSnow } from './grassSnow';
import { SUNBEAMS } from './air';
import { mirrorNear, renderRiverMirror } from './riverMirror';
import { closeView, nearFirst, openView } from './view';
import * as THREE from 'three';
import { AUTO_FLOOR, G, onGraphics, Q } from '../core/settings';
import { Post } from './post';
import { PORT_CIRCLE } from '../world/portCity';
import { Sky, SKY } from './sky';
import { cover } from '../world/glen/woodlot';

// Direction toward the light that casts shadows. Mutable: the world clock moves
// the sun (and the moon at night); everything reading it follows.
export const SUN_DIR = new THREE.Vector3(-0.415, 0.557, 0.732).normalize();
export const FOG_COLOR = new THREE.Color(0xcfe7ef);

/** What a room with its own light does for the renderer. */
export interface RoomEye {
  aim(sun: THREE.DirectionalLight): void;
  before(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void;
  /** over the finished picture, before the screen effects */
  after(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, target: THREE.WebGLRenderTarget): void;
}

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
  private rooms = 0;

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
    r.setOpaqueSort(nearFirst as Parameters<typeof r.setOpaqueSort>[0]);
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
    // Shaders made ready ahead of time must be the ones the picture will use: a
    // material is a different program for the screen than for the post chain's
    // first picture, and without this every one of them was compiled twice.
    const compile = r.compile.bind(r);
    r.compile = (...what: Parameters<typeof compile>) => {
      const was = r.getRenderTarget();
      this.post?.aim();
      try {
        return compile(...what);
      } finally {
        r.setRenderTarget(was);
      }
    };
    this.resize();
    onGraphics((changed) => {
      if (changed.has('shadows')) this.configureShadow();
      if (changed.has('clouds')) this.sky?.configure();
      this.post?.configure();
      if (changed.has('resolution') || changed.has('autoResolution') || changed.has('antialias') || changed.has('effects')) {
        this.dynScale = 1;
        this.thrift = 0;
        this.frameTimes.length = 0;
        this.resize();
      }
      this.struggling = 0;
    });
    window.addEventListener('resize', () => this.resize());
  }

  /** the room you are in, if it has light of its own (world/rooms/light.ts): it aims the sun, and draws its mirror and its beams */
  room: RoomEye | null = null;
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
    this.post?.adoptSky(this.sky.air);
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
      this.airState(s, w, clean);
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
      if (lightingCut) (this.post?.invalidate(), this.sky.cut());
      this.capturedSun.copy(s.sunDir);
      this.capturedCloud=w.cloud;
      this.envT = 20;
      this.scene.environment = this.sky.environment(this.renderer,this.camera.position);
    }
  }

  private groundY = 0;
  private shaded = 0;
  private readonly tone = new THREE.Color();
  /** What the hour, the weather and the place make of the air: how thick it is with light, and how deep the shade. */
  private airState(s: import('../world/worldTime').SkyState, w: import('../world/weather').WeatherParams & Partial<import('../world/weather').GroundWeather>, port: number) {
    const post = this.post!, a = post.sunlight, u = post.finalMat.uniforms, c = this.camera, m = THREE.MathUtils;
    a.lit = m.smoothstep(s.night, 0.03, 0.67);
    // Beams want a low sun, and something to fall past: woods most of all, then the masts and arches of a harbour.
    const up = s.sunDir.y, low = 1 - m.smoothstep(up, 0.16, 0.72);
    const d = c.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    let trees = 0;
    if (post.outdoors) for (let i = 0; i < 4; i++) trees += cover(c.position.x + d.x * i * 11, c.position.z + d.z * i * 11) / 4;
    this.shaded += (trees - this.shaded) * 0.05;
    const day = 1 - s.night, broken = 1 - 0.93 * m.smoothstep(w.cloud, 0.45, 0.95);
    a.sunny = day * broken * m.smoothstep(up, -0.02, 0.1);
    // (moonlight is a breath of the same)
    a.rays = Math.max(a.sunny, s.night * 0.16 * s.moonLight * broken);
    const thick = SUNBEAMS.always + SUNBEAMS.low * low + SUNBEAMS.trees * this.shaded + SUNBEAMS.sea * port * low + 0.004 * w.fog + 0.0008 * (w.dew ?? 0);
    a.thick.set(thick, 1 / m.lerp(26, 15, low), 0.00006 + 0.00016 * low, this.groundY);
    a.strength = SUNBEAMS.strength;
    a.humid = Math.min(1, w.fog + 0.5 * w.rain + 0.25 * (w.dew ?? 0));
    a.reach = c.position.y > this.groundY + 14 || (port > 0.5 && c.position.y > 16) ? 330 : 190;
    // Ambient and sun as the materials get them, for the shadows laid on afterwards (render/farShadow.ts).
    const amb = u.uShade.value as THREE.Color, sun = u.uSunlit.value as THREE.Color;
    amb.copy(this.hemi.color).lerp(this.hemi.groundColor, 0.4).multiplyScalar(this.hemi.intensity);
    amb.add(this.tone.copy(s.haze).multiplyScalar(0.75 * this.scene.environmentIntensity));
    sun.copy(this.sun.color).multiplyScalar(this.sun.intensity);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // The world is drawn at `inner` pixels to a window pixel, never more than the
    // settings' cap; with blended frames the screen gets a sharper picture than that,
    // up to its own pixels (render/temporal.ts).
    const room = (max: number) => Math.sqrt(max / Math.max(1, w * h));
    const inner = Math.min(Q.pixelRatio, room(Q.maxPixels)) * this.dynScale;
    const full = this.post?.temporal.on ? Math.max(inner, Math.min(Math.max(1, window.devicePixelRatio || 1), room(Q.maxShown))) : inner;
    if (this.shown.x !== w || this.shown.y !== h || this.shown.z !== full) {
      this.shown.set(w, h, full);
      this.renderer.setPixelRatio(full);
      this.renderer.setSize(w, h);
    }
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2()), k = inner / full;
    this.drawn.set(Math.max(1, Math.round(size.x * k)), Math.max(1, Math.round(size.y * k)));
    this.post?.setSize(this.drawn.x, this.drawn.y, size.x, size.y);
  }

  private readonly shown = new THREE.Vector3();
  /** the size the world is drawn at, in pixels */
  readonly drawn = new THREE.Vector2(1, 1);

  /** Keep the shadow frustum centred on the player so it stays sharp. */
  followShadow(focus: THREE.Vector3) {
    if (this.room) { this.room.aim(this.sun); this.shadowReach = 0; return; }
    this.groundY += (focus.y - this.groundY) * (Math.abs(focus.y - this.groundY) > 40 ? 1 : 0.04);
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
    // (the wide map does it better where there is one: render/farShadow.ts)
    const want = !near || p.y < 16 || this.post?.far.uniforms.farShade.value ? this.shadowNear : p.y < 32 ? 120 : 250;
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
   * pixels; when there is room again, draw more. Far too slow is answered within
   * half a second, a little too slow after a second and a half. Once the picture
   * is down to three quarters, what costs most in it goes before it shrinks further
   * (`thrift`: render/post.ts). If fewer pixels don't make frames faster (the
   * processor is what is busy), they are given back.
   */
  trackFrame(dtMs: number, now: number) {
    if (!(dtMs > 0) || dtMs > 400) return; // (paused, loading, another window)
    this.frameTimes.push(dtMs);
    if (this.frameTimes.length > 40) this.frameTimes.shift();
    const n = this.frameTimes.length, since = now - this.lastDynAdjust;
    if (since < 450 || n < 8) return;
    const took = [...this.frameTimes].sort((p, q) => p - q)[n >> 1];
    const target = 1000 / (G.fpsLimit ? Math.min(G.fpsLimit, G.fpsTarget) : G.fpsTarget);
    if (took < target * 1.35 && (since < 1500 || n < 20)) return;
    this.lastDynAdjust = now;
    const now0 = this.dynScale, cut = this.cut;
    let next = now0, thrift = this.thrift;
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
    if (!G.autoResolution) (next = 1), (thrift = 0);
    else if (next === now0) {
      if (took > target * 1.12 && now > this.noCuts) {
        if (now0 <= 0.78 && thrift < 3) thrift++;
        else next = now0 * Math.max(0.72, Math.sqrt((target / took) * 1.02));
      } else if (took < target * 1.04 && now > this.noRaise) {
        if (now0 < 1) next = now0 + 0.05;
        else if (thrift) thrift--;
      }
    }
    // (never so far down that it can't be made out)
    const floor = Math.min(1, Math.max(AUTO_FLOOR, 0.42 / Q.pixelRatio));
    next = Math.min(1, Math.max(floor, Math.round(next * 25) / 25));
    this.struggling = took > 38 && next >= now0 && thrift <= this.thrift ? this.struggling + Math.min(2, since / 900) : 0;
    if (thrift !== this.thrift) {
      if (thrift < this.thrift) this.raisedAt = now;
      else if (now - this.raisedAt < 4000) this.noRaise = now + 20000;
      this.thrift = thrift;
      this.frameTimes.length = 0;
    }
    if (this.post) this.post.thrift = thrift;
    if (Math.abs(next - now0) < 0.02) return;
    if (next < now0) {
      this.cut = { from: now0, took };
      if (now - this.raisedAt < 4000) this.noRaise = now + 20000; // (that last raise was too much)
    } else this.raisedAt = now;
    this.dynScale = next;
    this.rescale = true;
    this.frameTimes.length = 0;
  }
  private thrift = 0;
  private cut: { from: number; took: number } | null = null;
  private wasted = 0;
  private raisedAt = -1e9;
  private noCuts = 0;
  private noRaise = 0;
  /** share of the chosen resolution in use */
  get scaleNow() {
    return this.dynScale;
  }

  /** A new resolution waits for the next frame: resizing can clear the canvas, and after a draw that is a black flash. */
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
    if (!this.post || this.post.outdoors) this.sky?.prepare(this.renderer, this.camera, this.drawn.x, this.drawn.y);
    // (and at once when something came or went: a room's lamps have no shadow to read before their first turn)
    const rooms = this.scene.children.length;
    this.renderer.shadowMap.needsUpdate = this.frameNo++ % 2 === 0 || rooms !== this.rooms;
    this.rooms = rooms;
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
    this.room?.before(this.renderer, this.scene, this.camera);
    if (this.post) {
      this.post.room = this.room;
      this.post.render(this.scene, this.camera, SUN_DIR, dt);
    }
    else if(surface!==null && this.camera.position.y < surface){
      const old=this.scene.fog;
      this.scene.fog=new THREE.FogExp2(0x16434b,.135);
      try{this.renderer.render(this.scene,this.camera);}finally{this.scene.fog=old;}
    }else this.renderer.render(this.scene, this.camera);
  }
}

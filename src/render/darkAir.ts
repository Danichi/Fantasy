import * as THREE from 'three';
import type { Renderer } from './renderer';
import { SUN_DIR } from './renderer';
import { STYLE } from './stylize';
import { DARK_U, DarkSky, darkSunDir } from './darkSky';
import { GRADE } from './post';

// The light and the air of the Dark, by the living world's clock. `apply` runs
// every frame spent there; `leave` hands everything back.

const C = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const LOOK = {
  day: { sun: C(1, 0.70, 0.56), sunI: 2.0, sky: C(0.66, 0.56, 0.58), ground: C(0.18, 0.14, 0.14), hemi: 1.05, env: 0.9, haze: C(0.098, 0.046, 0.051), glow: C(0.33, 0.072, 0.057), thick: 0.0023, mist: 0.5, rim: C(0.85, 0.46, 0.42), rimI: 0.1, shafts: 0.7 },
  night: { sun: C(1, 0.37, 0.19), sunI: 2.0, sky: C(0.50, 0.47, 0.48), ground: C(0.14, 0.115, 0.11), hemi: 1.3, env: 0.75, haze: C(0.0165, 0.0075, 0.0062), glow: C(0.15, 0.022, 0.008), thick: 0.0021, mist: 0.16, rim: C(1, 0.26, 0.09), rimI: 0.2, shafts: 0.45 },
};
type Look = typeof LOOK.day;

/** How low the air's own floor lies where you are: a place far below the sea keeps no more haze than one beside it. */
export const AIR_FLOOR = { value: 0, mist: 1 };

export class DarkAir {
  readonly sky = new DarkSky();
  private saved: null | { env: THREE.Texture | null; rim: THREE.Color; rimI: number; realism: number; wet: number; shafts: number; adapt: number; radius: number } = null;
  get here() {
    return !!this.saved;
  }
  enter(r: Renderer) {
    if (this.saved) return;
    this.saved = { env: r.scene.environment, rim: STYLE.rimColor.value.clone(), rimI: STYLE.rimStrength.value, realism: STYLE.realism.value, wet: STYLE.wet.value, shafts: GRADE.shafts.value, adapt: GRADE.adapt.value, radius: r.sun.shadow.radius };
    r.scene.add(this.sky.mesh);
    if (r.sky) r.sky.mesh.visible = false;
    r.post?.invalidate();
  }
  leave(r: Renderer) {
    const s = this.saved;
    if (!s) return;
    this.saved = null;
    this.sky.mesh.removeFromParent();
    if (r.sky) r.sky.mesh.visible = true;
    r.scene.environment = s.env;
    STYLE.rimColor.value.copy(s.rim);
    STYLE.rimStrength.value = s.rimI;
    STYLE.realism.value = s.realism;
    STYLE.wet.value = s.wet;
    GRADE.shafts.value = s.shafts;
    GRADE.adapt.value = s.adapt;
    r.sun.shadow.radius = s.radius;
    r.post?.invalidate();
  }
  /** `hour` and `night` come from the living clock (WorldTime). */
  apply(r: Renderer, dt: number, hour: number, night: number) {
    if (!this.saved) return;
    const L = THREE.MathUtils.lerp, a = LOOK.day, b: Look = LOOK.night;
    DARK_U.dkNight.value = night;
    DARK_U.dkTime.value += dt;
    darkSunDir(hour, night, DARK_U.dkSun.value);
    SUN_DIR.copy(DARK_U.dkSun.value);
    this.sky.update(r.camera);
    r.sun.color.copy(a.sun).lerp(b.sun, night);
    r.sun.intensity = L(a.sunI, b.sunI, night);
    r.hemi.color.copy(a.sky).lerp(b.sky, night);
    r.hemi.groundColor.copy(a.ground).lerp(b.ground, night);
    r.hemi.intensity = L(a.hemi, b.hemi, night);
    r.scene.environment = this.sky.environment(r.renderer);
    r.scene.environmentIntensity = L(a.env, b.env, night);
    r.sun.shadow.radius = L(4.5, 2.6, night);
    r.sun.shadow.normalBias = 0.12;
    r.sun.shadow.bias = -0.0009;
    STYLE.rimColor.value.copy(a.rim).lerp(b.rim, night);
    STYLE.rimStrength.value = L(a.rimI, b.rimI, night);
    STYLE.realism.value = 1;
    STYLE.wet.value = 0;
    GRADE.shafts.value = L(a.shafts, b.shafts, night);
    GRADE.adapt.value = 0.25;
    r.renderer.toneMappingExposure = 1;
    const u = r.post?.finalMat.uniforms;
    if (u) {
      (u.uHazeColor.value as THREE.Color).copy(a.haze).lerp(b.haze, night);
      (u.uSunColor.value as THREE.Color).copy(a.glow).lerp(b.glow, night);
      u.uHaze.value = L(a.thick, b.thick, night) * (0.55 + 0.45 * AIR_FLOOR.mist);
      u.uClear.value = 1; // (the living world's blue distance has no place here)
      u.uMist.value = 0;
      u.uClouds.value = 0;
      u.uExposure.value = 1;
      u.valleyMist.value = L(a.mist, b.mist, night) * AIR_FLOOR.mist;
      u.airFloor.value = AIR_FLOOR.value;
      u.overcast.value = 0;
      u.airDrift.value += dt * 0.9;
      u.reservoirs.value.set(0, 0, 0, 0);
      r.post!.water.uniforms.waterLight.value = L(0.5, 0.35, night); // (light in the air between the trees)
      r.post!.water.uniforms.waterRain.value = 0;
    } else if (r.scene.fog instanceof THREE.Fog) {
      r.scene.fog.color.copy(a.haze).lerp(b.haze, night);
      r.scene.fog.near = 40;
      r.scene.fog.far = 620;
    }
  }
}

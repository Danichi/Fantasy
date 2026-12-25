import * as THREE from 'three';
import { overWater } from '../../render/waterOptics';
import { G } from '../../core/settings';
import { SEA_LEVEL } from '../worldMap';
import { pullIn } from './horizon';
import { cellGrown, STORMS, type StormCell } from './seaState';

// Weather you can see coming (docs/design/sailing.md §9): every cell in seaState.STORMS
// stands on the sea as itself. A squall is a dark tower on a flat base with its rain
// hanging under it and a roll of cloud pushed out in front; a gale is broader and
// taller, spread into an anvil, with lightning at work inside; a fog bank lies on the
// water like wool. Each is marched through where it truly stands, on one card.

const MAX = 4, TALL = { squall: 520, gale: 900, fog: 62 }, BASE = { squall: 105, gale: 135, fog: 0 };
const STEPS = { low: 11, medium: 16, high: 24 };
interface Card { mesh: THREE.Mesh; u: ReturnType<typeof uniforms>; cell: StormCell | null; boltT: number }
interface Bolt { t: number; strength: number }

const uniforms = (field: THREE.Texture) => ({
  cloudField: { value: field }, uSteps: { value: 16 },
  uAt: { value: new THREE.Vector4() }, // x, z, radius, height
  uKind: { value: new THREE.Vector4() }, // base, is it fog, is it a gale, seed
  uWay: { value: new THREE.Vector2() }, uTime: { value: 0 }, uFade: { value: 1 }, uPower: { value: 1 },
  uSunDir: { value: new THREE.Vector3() }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uFar: { value: 0 },
  uFlash: { value: 0 }, uBolt: { value: new THREE.Vector3() }, uStruck: { value: 0 },
});

const FRAG = /* glsl */ `
precision highp sampler3D;
uniform sampler3D cloudField; uniform int uSteps; uniform vec4 uAt, uKind; uniform vec2 uWay; uniform vec3 uSunDir, uSun, uSky, uHaze, uBolt;
uniform float uTime, uFade, uPower, uFar, uFlash, uStruck; varying vec3 vRay;
float puff(vec3 p) { return textureLod(cloudField, p, 0.0).r; }
// How much cloud stands at a point (metres from the cell's heart), and how much rain.
vec2 air(vec3 p, bool fine) {
  float R = uAt.z, H = uAt.w, base = uKind.x;
  vec3 s = vec3(uKind.w * 0.37, uKind.w * 0.11, uKind.w * 0.73);
  float slow = uTime * 0.004;
  if (uKind.y > 0.5) {
    float q = length(p.xz) / R, n = puff(p * vec3(1.0, 2.2, 1.0) / 420.0 + s + vec3(slow, 0.0, slow * 0.5)), m = fine ? puff(p / 118.0 + s.zxy + slow * 2.0) : 0.5;
    float top = H * (0.35 + 1.25 * n) * (1.0 - smoothstep(0.55, 1.12, q));
    return vec2(smoothstep(0.0, 24.0, top - p.y + (m - 0.5) * 26.0) * 0.55 * (1.0 - smoothstep(0.8, 1.15, q)), 0.0);
  }
  float h = (p.y - base) / (H - base), ahead = dot(p.xz, uWay) / R, q = length(p.xz) / R;
  float n = puff(p / (R * 2.6) + s + vec3(0.0, -slow, 0.0)), m = fine ? puff(p.zxy / (R * 0.72) + s + vec3(slow, 0.0, slow)) : 0.5;
  // Towers narrow as they climb; a gale's head spreads into an anvil, blown out ahead.
  float body = mix(1.2, mix(0.82, 0.52, uKind.z), smoothstep(0.0, 0.62, h));
  vec2 lean = p.xz / R - uWay * max(0.0, h - 0.35) * 0.55 * (0.4 + uKind.z);
  float anvil = uKind.z * smoothstep(0.66, 0.8, h) * 1.05;
  float d = body + anvil - length(lean) + (n - 0.5) * (1.45 - anvil * 0.4) + (m - 0.5) * 0.62;
  d *= smoothstep(-0.015, 0.03, h + (n - 0.5) * 0.05) * (1.0 - smoothstep(0.8, 1.0, h + (n - 0.5) * 0.3));
  float cloud = smoothstep(0.0, 0.26, d);
  // The shelf: a low roll of cloud driven out ahead of the rain.
  float roll = (1.0 - smoothstep(0.0, 0.17, abs(q - 1.08 + (n - 0.5) * 0.2))) * smoothstep(0.15, 0.75, ahead / max(q, 0.01)) * (1.0 - smoothstep(12.0, 52.0, abs(p.y - base * 0.86 + (m - 0.5) * 40.0)));
  cloud = max(cloud, roll * 0.9);
  // Rain: grey sheets hung from the base, trailing behind as they fall.
  float rain = 0.0;
  if (p.y < base * 1.25) {
    vec2 at = p.xz + uWay * (base - p.y) * 0.7; float a = length(at) / R;
    float sheet = puff(vec3(at.x / (R * 0.5) + uTime * 0.012, p.y / 2400.0 + uTime * 0.02, at.y / (R * 0.5)) + s.yzx), streak = fine ? puff(vec3(at.x / 46.0, p.y / 900.0 + uTime * 0.11, at.y / 46.0)) : 0.5;
    rain = (1.0 - smoothstep(0.62, 0.98, a + (sheet - 0.5) * 0.5)) * smoothstep(0.2, 0.6, sheet + (streak - 0.5) * 0.6) * uPower;
  }
  return vec2(cloud, rain);
}
void main() {
  vec3 ray = normalize(vRay), eye = cameraPosition - vec3(uAt.x, 0.0, uAt.y);
  // Where the eye's line runs through the cell: a drum, and the air between the sea and its top.
  float R = uAt.z * (uKind.y > 0.5 ? 1.16   : uKind.z > 0.5 ? 2.05 : 1.62), a = dot(ray.xz, ray.xz), b = dot(eye.xz, ray.xz), c = dot(eye.xz, eye.xz) - R * R, k = b * b - a * c;
  if (k <= 0.0) discard;
  k = sqrt(k); float t0 = max(0.0, (-b - k) / a), t1 = (-b + k) / a;
  float lo = ${SEA_LEVEL.toFixed(2)}, hi = uAt.w * 1.06, y0 = (lo - eye.y) / ray.y, y1 = (hi - eye.y) / ray.y;
  t0 = max(t0, min(y0, y1)); t1 = min(t1, max(y0, y1));
  if (t1 <= t0) discard;
  float n = float(uSteps), len = (t1 - t0) / n, jit = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.005837)))), through = 1.0; vec3 lit = vec3(0.0);
  float glare = pow(max(0.0, dot(ray, uSunDir)), 6.0);
  // Fog is grey, whatever blue the distance is.
  vec3 wool = dot(uHaze, vec3(0.34, 0.5, 0.16)) * vec3(1.02, 1.0, 0.99);
  for (int i = 0; i < uSteps; i++) {
    vec3 p = eye + ray * (t0 + (float(i) + jit) * len);
    vec2 d = air(p, true); float dens = d.x + d.y;
    if (dens < 0.01) continue;
    float thick = uKind.y > 0.5 ? 0.016 : d.x > d.y ? 0.021 : 0.0105, gone = exp(-dens * thick * len);
    // Lit from the sun's side; the belly of it is nearly black.
    float up = clamp(p.y / uAt.w, 0.0, 1.0), shade = uKind.y > 0.5 ? 0.0 : air(p + uSunDir * uAt.w * 0.13, false).x, open = exp(-shade * 2.6) * smoothstep(0.04, 0.42, up);
    vec3 cloud = uSky * (0.07 + 0.4 * up * up) + uSun * open * (0.75 + glare * 0.7), rain = uSky * 0.13 + uHaze * 0.13;
    if (uKind.y > 0.5) cloud = wool * (0.62 + 0.3 * up) + uSun * 0.2 * up * up;
    vec3 col = mix(rain, cloud, d.x / dens);
    vec3 z = p - uBolt; col += vec3(0.75, 0.82, 1.0) * uFlash * 5.0 * exp(-dot(z, z) / (uAt.w * uAt.w * 0.075));
    lit += through * (1.0 - gone) * col; through *= gone;
    if (through < 0.02) break;
  }
  float veil = 1.0 - through;
  // The stroke itself, from the cloud's belly to the sea.
  if (uStruck > 0.01) {
    vec2 to = uBolt.xz - eye.xz, side = vec2(-to.y, to.x) / length(to); float far = length(to), y = eye.y + ray.y * far / max(0.05, dot(ray.xz, to / far)), x = far * dot(ray.xz, side) / max(0.05, dot(ray.xz, to / far));
    if (y < uKind.x * 1.4 && y > lo) {
      float f = floor(y / 17.0), g = fract(y / 17.0), s = uBolt.x * 0.031 + uBolt.z * 0.017; vec2 j = fract(sin(vec2(f, f + 1.0) * 91.7 + s) * 437.5) - 0.5;
      float w = abs(x - mix(j.x, j.y, g) * 26.0), fork = abs(x - mix(j.x, j.y, g) * 26.0 - (uKind.x - y) * (fract(s) - 0.5) * 1.6), px = far * 0.0011;
      float hit = exp(-w / (0.9 + px)) + exp(-w / (9.0 + px * 6.0)) * 0.22 + (y > uKind.x * 0.45 ? exp(-fork / (0.5 + px)) * 0.5 : 0.0);
      lit += vec3(0.8, 0.86, 1.0) * hit * uStruck * 7.0; veil = max(veil, min(1.0, hit * uStruck));
    }
  }
  float hazy = uFar * (1.0 - 0.45 * smoothstep(0.0, 0.3, ray.y));
  lit = mix(lit, (uKind.y > 0.5 ? wool : uHaze) * veil, uKind.y > 0.5 ? hazy * 0.3 : hazy);
  if (veil < 0.004) discard;
  gl_FragColor = vec4(lit / veil, veil * uFade);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class StormSky {
  private cards: Card[] = [];
  private flying: Bolt[] = [];
  /** lightning: how bright here (0..1), and the thunder when it gets to you */
  onFlash?: (k: number) => void;
  onThunder?: (k: number) => void;

  constructor(private scene: THREE.Scene, private field: THREE.Texture) {}
  private card(i: number) {
    if (this.cards[i]) return this.cards[i];
    const u = uniforms(this.field);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0), overWater(new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, glslVersion: null,
      vertexShader: 'varying vec3 vRay; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vRay = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: FRAG,
    })));
    mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.name = 'storm-cloud'; this.scene.add(mesh);
    return (this.cards[i] = { mesh, u, cell: null, boltT: 3 });
  }

  update(dt: number, camera: THREE.Vector3, on: boolean, s: { haze: THREE.Color; horizon: THREE.Color; sunColor: THREE.Color; hemiSky: THREE.Color; sunDir: THREE.Vector3; lightDir: THREE.Vector3; sunIntensity: number; night: number }, w: { cloud: number; fog: number }) {
    for (const b of this.flying) if ((b.t -= dt) <= 0) this.onThunder?.(b.strength);
    this.flying = this.flying.filter((b) => b.t > 0);
    const near = on && camera.y > SEA_LEVEL ? [...STORMS].sort((a, b) => Math.hypot(b.x - camera.x, b.z - camera.z) - Math.hypot(a.x - camera.x, a.z - camera.z)).slice(-MAX) : [];
    // (Far to near, so the near one is drawn over the far.)
    for (let i = 0; i < Math.max(near.length, this.cards.length); i++) {
      const c = near[i];
      if (!c) { this.cards[i].mesh.visible = false; continue; }
      const card = this.card(i), u = card.u, kind = c.kind ?? 'gale', fog = kind === 'fog', H = TALL[kind], d = Math.hypot(c.x - camera.x, c.z - camera.z), reach = c.r * (fog ? 1.16 : kind === 'gale' ? 2.05 : 1.62), q = d / c.r;
      // Once you're under it, it is the whole sky (seaState.localWeather); the card thins away.
      const fade = Math.min(1, cellGrown(c) * 1.4) * (fog ? THREE.MathUtils.smoothstep(q, 0.55, 1.1) : THREE.MathUtils.smoothstep(q, 0.72, 1.12));
      card.mesh.visible = fade > 0.01;
      this.lightning(card, c, dt, d, kind, near.length > 0);
      if (!card.mesh.visible) continue;
      // A card facing the eye, big enough to hold the drum, standing on the sea where its heart is.
      const half = Math.asin(Math.min(0.96, reach / d)), at = Math.max(60, d * (d > reach ? 1 : 0.5)), k = pullIn(at), L = at * k, top = Math.tan(Math.min(1.35, Math.atan2(H * 1.1 - camera.y, Math.max(30, d - reach)))) * L;
      const dx = (c.x - camera.x) / (d || 1), dz = (c.z - camera.z) / (d || 1), foot = (SEA_LEVEL - camera.y) * k;
      card.mesh.position.set(camera.x + dx * L, camera.y + foot, camera.z + dz * L);
      card.mesh.rotation.y = Math.atan2(-dx, -dz);
      card.mesh.scale.set(L * Math.tan(half), top - foot, 1);
      u.uAt.value.set(c.x, c.z, c.r, H); u.uKind.value.set(BASE[kind], fog ? 1 : 0, kind === 'gale' ? 1 : 0, c.seed ?? 3.7);
      const v = Math.hypot(c.vx, c.vz) || 1; u.uWay.value.set(c.vx / v, c.vz / v);
      u.uTime.value += dt; u.uFade.value = fade; u.uPower.value = Math.min(1, 0.4 + c.power * 0.7);
      u.uSteps.value = STEPS[G.clouds]; u.uSunDir.value.copy(s.lightDir);
      const dark = 1 - s.night * 0.55;
      u.uSun.value.copy(s.sunColor).multiplyScalar(Math.min(1.5, s.sunIntensity * 0.34) * (1 - w.cloud * 0.55)); u.uSky.value.copy(s.hemiSky).multiplyScalar(0.62 * dark * (1 - s.night * 0.6)); u.uHaze.value.copy(s.haze);
      u.uFar.value = Math.min(0.62, 1 - Math.exp(-Math.max(0, d - reach * 0.6) * (0.00021 + w.fog * 0.004)));
    }
  }

  private lightning(card: Card, c: StormCell, dt: number, d: number, kind: string, live: boolean) {
    if (card.cell !== c) { card.cell = c; card.boltT = 1.5 + Math.random() * 4; card.u.uFlash.value = card.u.uStruck.value = 0; }
    const u = card.u;
    u.uFlash.value = Math.max(0, u.uFlash.value - dt * 3.2 * (0.6 + Math.random() * 0.9)); u.uStruck.value = Math.max(0, u.uStruck.value - dt * 3.6);
    if (kind === 'fog' || !live || (card.boltT -= dt) > 0) return;
    card.boltT = (kind === 'gale' ? 2.2 : 7) + Math.random() * (kind === 'gale' ? 6 : 14);
    const a = Math.random() * Math.PI * 2, r = c.r * Math.sqrt(Math.random()) * 0.75, ground = Math.random() < 0.55, H = TALL[kind as 'gale'];
    u.uBolt.value.set(Math.cos(a) * r, ground ? BASE[kind as 'gale'] * 1.2 : H * (0.25 + Math.random() * 0.4), Math.sin(a) * r);
    u.uFlash.value = 0.55 + Math.random() * 0.45; u.uStruck.value = ground ? 1 : 0;
    const far = Math.hypot(d, r) < c.r ? r * 0.7 : Math.max(60, d - r), k = Math.max(0, 1 - far / 2600) ** 1.4;
    if (far < 900) this.onFlash?.(0.25 + 0.75 * (1 - far / 900));
    // Count the seconds: it rolls in at the speed of sound.
    if (k > 0.03) this.flying.push({ t: far / 340, strength: k });
  }
  /** (tests, pictures) strike now */
  strike(i = 0) { if (this.cards[i]) this.cards[i].boltT = 0; }
  hide() { for (const c of this.cards) c.mesh.visible = false; }
}

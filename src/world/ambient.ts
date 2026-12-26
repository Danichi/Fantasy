import * as THREE from 'three';
import { mulberry32 } from '../core/math';

// Motes in the air (docs/ART-DIRECTION.md rule 5 and §8): pollen drifting around
// the camera by day, fireflies after dark. Animated in the vertex shader: one
// draw call and almost no CPU.

const POLLEN = 120;
const POLLEN_BOX = 36;

export class Ambient {
  readonly group = new THREE.Group();
  private pollenCenter = { value: new THREE.Vector3() };
  private clock = { value: 0 };
  private night = { value: 0 };
  private rnd = mulberry32(8080);

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.buildPollen();
  }

  // ---- pollen: soft motes that drift with the wind, wrapped around the camera ----
  private buildPollen() {
    const pos = new Float32Array(POLLEN * 3);
    const seed = new Float32Array(POLLEN);
    for (let i = 0; i < POLLEN; i++) {
      pos[i * 3] = this.rnd() * POLLEN_BOX;
      pos[i * 3 + 1] = this.rnd() * 9;
      pos[i * 3 + 2] = this.rnd() * POLLEN_BOX;
      seed[i] = this.rnd();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.clock, uCenter: this.pollenCenter, uWind: { value: new THREE.Vector2(0.86, 0.5).normalize() }, uBox: { value: POLLEN_BOX }, uNight: this.night },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime, uBox, uNight; uniform vec3 uCenter; uniform vec2 uWind;
        varying float vA; varying float vFly;
        void main() {
          vec3 p = position;
          p.xz += uWind * uTime * (0.6 + aSeed * 0.8);
          p.x += sin(uTime * 0.7 + aSeed * 30.0) * 0.8;
          p.y += sin(uTime * 0.5 + aSeed * 17.0) * 0.6;
          vec3 w = uCenter + vec3(mod(p.x - uCenter.x + uBox * 0.5, uBox) - uBox * 0.5, p.y - 2.0, mod(p.z - uCenter.z + uBox * 0.5, uBox) - uBox * 0.5);
          vec4 mv = viewMatrix * vec4(w, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = length(w - uCenter);
          vA = (1.0 - smoothstep(uBox * 0.3, uBox * 0.5, d)) * (0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 2.0 + aSeed * 50.0)));
          // After dusk the motes become fireflies: low, slow, pulsing.
          vFly = uNight;
          float pulse = smoothstep(0.3, 1.0, sin(uTime * (1.5 + aSeed * 2.0) + aSeed * 40.0));
          vA = mix(vA, vA * pulse * 1.6, uNight);
          // Small on screen, capped: close motes used to swell into big white blobs.
          float px = (0.5 + aSeed * 0.7) * (22.0 / max(-mv.z, 2.0));
          gl_PointSize = clamp(px * mix(1.0, 1.6, uNight), 1.5, mix(4.5, 7.0, uNight));
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; varying float vFly;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          // A bright core with a soft glow for fireflies; faint warm pollen by day.
          if (vFly > 0.5) { gl_FragColor = vec4(vec3(0.8, 1.0, 0.42) * (1.2 + smoothstep(0.25, 0.0, r) * 1.4), smoothstep(0.5, 0.05, r) * vA * 0.9); return; }
          gl_FragColor = vec4(vec3(1.0, 0.95, 0.78), smoothstep(0.5, 0.1, r) * vA * 0.22);
        }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.group.add(pts);
  }

  update(dt: number, camera: THREE.Vector3) {
    this.clock.value += dt;
    this.pollenCenter.value.copy(camera);
  }

  setVisible(v: boolean) {
    this.group.visible = v;
  }

  /** 0 day .. 1 night: pollen turns into fireflies. */
  setNight(n: number) {
    this.night.value = n;
  }
}

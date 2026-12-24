import * as THREE from 'three';

// Wakes (docs/design/sailing.md §5): the foam and the ridges boats leave, kept in a
// square of water that moves with the one you're watching. Written here, read by
// the ocean shader, so foam rides the real waves. R: churned water that fades
// over some seconds; G: the raised arms of the V, redrawn as they run outward.

export const WAKE_SIZE = 256, WAKE_CELL = 0.32, WAKE_SPAN = WAKE_SIZE * WAKE_CELL;

interface Arm { x: number; z: number; vx: number; vz: number; life: number; k: number }

class WakeField {
  readonly texture: THREE.DataTexture;
  /** centre of the drawn square (world), for the shader's edge fade */
  readonly centre = new THREE.Vector2(1e6, 1e6);
  private foam = new Float32Array(WAKE_SIZE * WAKE_SIZE); private ridge = new Float32Array(WAKE_SIZE * WAKE_SIZE);
  private data = new Uint8Array(WAKE_SIZE * WAKE_SIZE * 2);
  private arms: Arm[] = []; private t = 0; private live = 0;
  constructor() {
    this.texture = new THREE.DataTexture(this.data, WAKE_SIZE, WAKE_SIZE, THREE.RGFormat);
    this.texture.wrapS = this.texture.wrapT = THREE.RepeatWrapping;
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    this.texture.unpackAlignment = 1; this.texture.needsUpdate = true;
  }
  private dab(f: Float32Array, x: number, z: number, r: number, k: number) {
    if (Math.abs(x - this.centre.x) > WAKE_SPAN * 0.47 || Math.abs(z - this.centre.y) > WAKE_SPAN * 0.47) return;
    const u = x / WAKE_CELL - 0.5, v = z / WAKE_CELL - 0.5, R = Math.ceil(r / WAKE_CELL) + 1, i0 = Math.round(u), j0 = Math.round(v), M = WAKE_SIZE - 1;
    for (let j = j0 - R; j <= j0 + R; j++) for (let i = i0 - R; i <= i0 + R; i++) {
      const d = Math.hypot(i - u, j - v) * WAKE_CELL / r;
      if (d >= 1) continue;
      const q = k * (1 - d * d), n = (j & M) * WAKE_SIZE + (i & M);
      if (f[n] < q) f[n] = q;
    }
  }
  churn(x: number, z: number, r: number, k: number) { this.live = 9; this.dab(this.foam, x, z, r, k); }
  /** Two crests leaving the bow, running outward as she goes on. */
  bow(x: number, z: number, fx: number, fz: number, speed: number, beam: number) {
    const out = 0.34 * Math.min(speed, 5) + 0.35, k = Math.min(1, speed / 5.5);
    this.live = 9;
    for (const s of [1, -1]) {
      const px = fz * s, pz = -fx * s;
      this.arms.push({ x: x + px * beam * 0.3, z: z + pz * beam * 0.3, vx: px * out + fx * speed * 0.16, vz: pz * out + fz * speed * 0.16, life: 1, k });
    }
    if (this.arms.length > 420) this.arms.splice(0, this.arms.length - 420);
  }
  update(dt: number, x: number, z: number) {
    if (Math.hypot(x - this.centre.x, z - this.centre.y) > WAKE_SPAN * 0.4) { this.foam.fill(0); this.arms.length = 0; }
    this.centre.set(x, z);
    if (this.live <= 0) return;
    this.live -= dt;
    this.t += dt;
    if (this.t < 1 / 32) return;
    const h = Math.min(0.1, this.t), keep = Math.exp(-h / 3.4);
    this.t = 0;
    this.ridge.fill(0);
    for (const a of this.arms) {
      a.x += a.vx * h; a.z += a.vz * h; a.life -= h / 5.2;
      const slow = Math.exp(-h * 0.22); a.vx *= slow; a.vz *= slow;
      if (a.life > 0) this.dab(this.ridge, a.x, a.z, 0.55 + (1 - a.life) * 0.5, a.k * a.life ** 1.3);
    }
    this.arms = this.arms.filter((a) => a.life > 0);
    // Wipe the far edge of the square, or old foam would come round again on the other side.
    const M = WAKE_SIZE - 1, ei = Math.round(x / WAKE_CELL) + WAKE_SIZE / 2, ej = Math.round(z / WAKE_CELL) + WAKE_SIZE / 2;
    for (let k = -4; k <= 4; k++) for (let i = 0; i < WAKE_SIZE; i++) { this.foam[((ej + k) & M) * WAKE_SIZE + i] = 0; this.foam[i * WAKE_SIZE + ((ei + k) & M)] = 0; }
    for (let i = 0; i < this.foam.length; i++) { this.foam[i] = this.foam[i] < 0.004 ? 0 : this.foam[i] * keep; this.data[i * 2] = this.foam[i] * 255; this.data[i * 2 + 1] = this.ridge[i] * 255; }
    this.texture.needsUpdate = true;
  }
  clear() { this.foam.fill(0); this.ridge.fill(0); this.data.fill(0); this.arms.length = 0; this.centre.set(1e6, 1e6); this.texture.needsUpdate = true; }
}
export const WAKES = new WakeField();

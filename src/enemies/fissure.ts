import * as THREE from 'three';
import { traversalSupport } from '../player/traversal';
import { paintedMaterial } from '../render/painted';
import type { Target } from '../combat/targets';
import type { Player } from '../player/player';
import type { FX } from '../fx/particles';

// The ground splitting open in a line: teeth of rock burst up one after
// another, running away from the blow that started it, and sink back. Step
// aside; it does not turn.

const SPEED = 12;
const GAP = 0.55;
const COUNT = 20;
const WIDTH = 0.95;

let rock: THREE.BufferGeometry | null = null;
let stone: THREE.Material | null = null;
/** A split tooth of rock, a metre high: leaning slabs broken off at different heights. */
function makeRock() {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pos: number[] = [], uv: number[] = [];
  const slab = (x: number, z: number, w: number, h: number, lean: number, turn: number) => {
    const rings: THREE.Vector3[][] = [], sides = 6;
    const jag = Array.from({ length: sides }, () => 0.7 + rnd() * 0.6);
    for (let k = 0; k <= 4; k++) {
      const t = k / 4, r = w * (1 - 0.62 * t ** 1.6) * (0.92 + rnd() * 0.16);
      rings.push(jag.map((j, i) => {
        const a = turn + (i / sides) * Math.PI * 2;
        return new THREE.Vector3(x + Math.cos(a) * r * j + lean * t * t, -0.25 + (h + 0.25) * t * (k === 4 ? 0.82 + rnd() * 0.3 : 1), z + Math.sin(a) * r * j * 0.7);
      }));
    }
    const top = rings[4].reduce((m, v) => m.add(v), new THREE.Vector3()).divideScalar(sides);
    top.y += 0.05;
    const tri = (...v: THREE.Vector3[]) => {
      const n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));
      const across = Math.abs(n.y) > Math.max(Math.abs(n.x), Math.abs(n.z)) ? 'top' : Math.abs(n.x) > Math.abs(n.z) ? 'x' : 'z';
      for (const q of v) {
        pos.push(q.x, q.y, q.z);
        uv.push(across === 'x' ? q.z : q.x, across === 'top' ? q.z : q.y);
      }
    };
    for (let k = 0; k < 4; k++) for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides, [p, q, r, u] = [rings[k][i], rings[k][j], rings[k + 1][i], rings[k + 1][j]];
      tri(p, r, q);
      tri(q, r, u);
    }
    for (let i = 0; i < sides; i++) tri(rings[4][i], top, rings[4][(i + 1) % sides]);
  };
  slab(0, 0, 0.24, 1, 0.05, 0.3);
  slab(0.2, 0.08, 0.17, 0.62, 0.12, 1.1);
  slab(-0.17, -0.1, 0.16, 0.5, -0.1, 2);
  slab(0.02, 0.2, 0.13, 0.34, 0.02, 0.7);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export class Fissure {
  private mesh: THREE.InstancedMesh;
  private at: { p: THREE.Vector3; born: number; size: number; q: THREE.Quaternion }[] = [];
  private t = 0;
  private stopped = false;
  private hit = false;
  done = false;

  constructor(private from: THREE.Vector3, private yaw: number, private o: { damage: number; owner: Target; scene: THREE.Object3D; fx: FX }) {
    rock ??= makeRock();
    stone ??= paintedMaterial('rock', { color: 0x9a948c, roughness: 0.95 });
    this.mesh = new THREE.InstancedMesh(rock, stone!, COUNT);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    o.scene.add(this.mesh);
  }

  update(dt: number, player: Player) {
    if (this.done) return;
    this.t += dt;
    const dir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    while (!this.stopped && this.at.length < COUNT && this.t * SPEED >= this.at.length * GAP) {
      const i = this.at.length, prev = this.at[i - 1]?.p.y ?? this.from.y;
      const p = this.from.clone().addScaledVector(dir, i * GAP);
      const ground = traversalSupport(p.x, p.z, prev);
      // A wall, a drop or a high step ends it.
      if (!ground || Math.abs(ground.height - prev) > 0.8) {
        this.stopped = true;
        break;
      }
      p.set(p.x - dir.z * (Math.random() - 0.5) * 0.5, ground.height, p.z + dir.x * (Math.random() - 0.5) * 0.5);
      const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(dir.z, 0, -dir.x), 0.25 + Math.random() * 0.35).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 7));
      this.at.push({ p, born: this.t, size: 0.75 + Math.random() * 0.55, q: lean });
      this.o.fx.dust(p, 0.6);
      this.o.fx.alpha.spawn({ pos: p.clone().setY(p.y + 0.3), spread: 3, count: 4, life: [0.4, 0.8], size: [0.09, 0.05], color: 0x3e3832, alpha: 0.95, gravity: 12, upBias: 1.6 });
      const to = player.pos.clone().sub(p);
      if (!this.hit && !player.dead && Math.abs(to.y) < 0.8 && Math.hypot(to.x, to.z) < WIDTH) {
        this.hit = true;
        player.receiveAttack({ damage: this.o.damage, from: p.clone().addScaledVector(dir, -1), parryable: false, poise: 110, knock: 4, kind: 'unblockable', attacker: this.o.owner });
      }
    }
    const m = new THREE.Matrix4(), s = new THREE.Vector3();
    let up = false;
    this.at.forEach((r, i) => {
      const age = this.t - r.born;
      const h = Math.min(1, age / 0.09) * (1 - THREE.MathUtils.smoothstep(age, 1.1, 1.9));
      if (age < 1.9) up = true;
      s.set(r.size, r.size * Math.max(0.001, h) * 1.1, r.size);
      m.compose(r.p, r.q, s);
      this.mesh.setMatrixAt(i, m);
    });
    this.mesh.count = this.at.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (!up && this.at.length) this.dispose();
  }

  dispose() {
    if (this.done) return;
    this.done = true;
    this.mesh.removeFromParent();
    this.mesh.dispose();
  }
}

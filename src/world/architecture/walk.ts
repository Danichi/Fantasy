import * as T from 'three';
export const story = 3.35;
export type Place = 'cottage' | 'merchant' | 'forge' | 'inn' | 'street';
export type Action = { at: T.Vector3; title: () => string; use: (eye: T.Vector3) => string };
export class Plot {
  root = new T.Group();
  walls: { x: number; z: number; w: number; d: number; min: number; max: number }[] = [];
  doors: { hinge: T.Group; width: number; open: boolean; angle: number; base: number }[] = [];
  stairs: { x: number; y: number }[] = [];
  actions: Action[] = [];
  constructor(
    public kind: Place,
    public x: number,
    public z: number,
    public turn: number,
    public w: number,
    public d: number,
  ) {
    this.root.position.set(x, 0, z);
    this.root.rotation.y = turn;
    this.root.name = kind;
  }
  local(x: number, z: number) {
    const c = Math.cos(this.turn),
      s = Math.sin(this.turn);
    return [(x - this.x) * c - (z - this.z) * s, (z - this.z) * c + (x - this.x) * s];
  }
  block(x: number, z: number, w: number, d: number, y = 0, h = 2.3) {
    this.walls.push({ x, z, w, d, min: y, max: y + h });
  }
  action(x: number, y: number, z: number, title: Action['title'], use: Action['use']) {
    this.actions.push({
      at: new T.Vector3(x, y, z).applyAxisAngle(new T.Vector3(0, 1, 0), this.turn).add(this.root.position),
      title,
      use,
    });
  }
  height(x: number, z: number, feet: number) {
    if (this.kind === 'street') return 0;
    if (this.kind === 'inn' && feet > story - 0.2 && Math.abs(x) < 4.63 && z > this.d && z < this.d + 1.73)
      return story;
    if (Math.abs(x) > this.w + 0.22 || Math.abs(z) > this.d + 0.22) return 0;
    for (const stair of this.stairs) {
      if (Math.abs(x - stair.x) < 0.87 && z >= -2.25 && z <= 2.25) {
        const ramp = stair.y + ((2.25 - z) * story) / 4.5;
        if (Math.abs(feet - ramp) < 0.32) return ramp;
      }
    }
    return Math.round(feet / story) * story;
  }
  doorHits(door: Plot['doors'][number], x: number, z: number, a = door.hinge.rotation.y) {
    const dx = x - door.hinge.position.x,
      dz = z - door.hinge.position.z;
    const u = dx * Math.cos(a) - dz * Math.sin(a),
      v = dx * Math.sin(a) + dz * Math.cos(a);
    return Math.hypot(v, u - T.MathUtils.clamp(u, 0, door.width)) < 0.34;
  }
  animate(dt: number, eye: T.Vector3) {
    const [x, z] = this.local(eye.x, eye.z);
    for (const door of this.doors) {
      const h = door.hinge,
        angle = T.MathUtils.damp(h.rotation.y, door.base + (door.open ? door.angle : 0), 7, dt);
      // Sweep the hinge in small arcs so a slow frame cannot move through a player.
      const start = h.rotation.y,
        steps = Math.max(1, Math.ceil((Math.abs(angle - start) * door.width) / 0.07));
      for (let i = 1; i <= steps; i++) {
        const next = start + ((angle - start) * i) / steps;
        if (eye.y > h.position.y && eye.y < h.position.y + 2.4 && this.doorHits(door, x, z, next)) break;
        h.rotation.y = next;
      }
    }
  }
  reachable(eye: T.Vector3, action: Action) {
    const [u, v] = this.local(eye.x, eye.z),
      [x, z] = this.local(action.at.x, action.at.z);
    // Do not operate a workstation from outside its wall, or from another floor.
    if (Math.abs(action.at.y - eye.y) > 1.85) return false;
    const onDoor = Math.abs(Math.abs(z) - this.d) < 0.01 && Math.abs(x) < 0.01;
    if (onDoor) return true;
    for (let i = 1; i < 20; i++) {
      const t = i / 20,
        px = u + (x - u) * t,
        pz = v + (z - v) * t;
      if (Math.abs(x - px) + Math.abs(z - pz) < 0.12) break;
      if (
        this.walls.some(
          (b) =>
            b.max - b.min >= 2.8 &&
            eye.y > b.min &&
            eye.y < b.max &&
            Math.abs(px - b.x) <= b.w * 0.5 &&
            Math.abs(pz - b.z) <= b.d * 0.5,
        )
      )
        return false;
      if (this.doors.some((d) => Math.abs(d.hinge.position.y + 1.64 - eye.y) < 1.65 && this.doorHits(d, px, pz)))
        return false;
    }
    return true;
  }
  blocked(x: number, z: number, y: number) {
    if (
      this.doors.some(
        (d) => y + 1.78 > d.hinge.position.y && y < d.hinge.position.y + 2.26 && this.doorHits(d, x, z),
      )
    )
      return true;
    for (const b of this.walls) {
      if (y + 0.06 >= b.max || y + 1.78 <= b.min) continue;
      const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2),
        dz = Math.max(0, Math.abs(z - b.z) - b.d / 2);
      if (dx * dx + dz * dz < 0.27 ** 2) return true;
    }
    return false;
  }
}
export class Walker {
  feet = 0;
  constructor(
    public plots: Plot[],
    public eye: T.Vector3,
  ) {}
  move(dx: number, dz: number) {
    const n = Math.ceil(Math.hypot(dx, dz) / 0.075);
    for (let i = 0; i < n; i++) {
      this.tryMove(dx / n, 0);
      this.tryMove(0, dz / n);
    }
  }
  private tryMove(dx: number, dz: number) {
    const x = this.eye.x + dx,
      z = this.eye.z + dz;
    if (Math.abs(x) > 26 || z > 24 || z < -32) return;
    let y = 0;
    for (const p of this.plots) {
      const [u, v] = p.local(x, z);
      if (Math.abs(u) > p.w + 6 || Math.abs(v) > p.d + 6) continue;
      const floor = p.height(u, v, this.feet);
      if (p.blocked(u, v, p.kind === 'street' ? this.feet : floor)) return;
      y = Math.max(y, floor);
    }
    if (Math.abs(y - this.feet) > 0.24) return;
    this.feet = y;
    this.eye.set(x, 1.64 + y, z);
  }
}

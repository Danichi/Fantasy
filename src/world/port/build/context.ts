import * as THREE from 'three';
import { buildShip } from '../../cityKit';
import { registerDoor, type Door, type InteriorKind } from '../../doors';
import type { FishingSpot } from '../../fishing';
import { PORT_ORIGIN } from '../../portCity';
import type { WorldMats } from '../../buildings';
import type { PortKit } from '../kit';
import type { Mason } from './mason';

type ShipKind = Parameters<typeof buildShip>[0];
export interface DoorInfo extends Partial<Door> { kind: InteriorKind; name: string; w?: number; d?: number; floors?: 1 | 2 }

/** What every quarter of the city is built with, and where it leaves the parts that move or matter. */
export class PortYard {
  /** per-frame movers: (seconds, night 0..1, dt) */
  readonly moving: ((t: number, night: number, dt: number) => void)[] = [];
  readonly fishing: FishingSpot[] = [];
  readonly landmarks = new Map<string, THREE.Object3D>();
  readonly stateGroups = new Map<string, THREE.Group>();
  /** tree-free discs in world metres */
  readonly clearings: [number, number, number][] = [];
  /** city metres of every door that opens */
  readonly doorsteps: [number, number][] = [];
  readonly timings: Record<string, number> = {};
  private made: { dispose(): void }[] = [];
  constructor(readonly m: Mason, readonly kit: PortKit, readonly mats: WorldMats) {}

  /** A door you can walk through. (x, z) is the doorstep in the mason's current frame, facing +z turned by yaw. */
  door(x: number, y: number, z: number, info: DoorInfo, yaw = 0) {
    const { w = 12, d = 10, floors = 2, ...extra } = info, g = new THREE.Object3D();
    g.position.copy(this.m.world(x, y, z));
    this.doorsteps.push([g.position.x - PORT_ORIGIN[0], g.position.z - PORT_ORIGIN[1]]);
    g.rotation.y = this.m.yaw + yaw;
    return registerDoor(g, new THREE.Vector3(), { w, d, floors, roof: 'slate', seed: Math.round(Math.abs(g.position.x * 7 + g.position.z * 3)) }, extra);
  }
  /** Put a separate object (something that moves, or a ship) into the city at a frame point. */
  place(o: THREE.Object3D, x: number, y: number, z: number, yaw = 0) {
    const p = this.m.world(x, y, z);
    o.position.set(p.x - PORT_ORIGIN[0], p.y, p.z - PORT_ORIGIN[1]);
    o.rotation.y = this.m.yaw + yaw;
    this.m.root.add(o);
    return o;
  }
  /** A ship riding at anchor: bobs by itself. The bow points along +z turned by yaw. */
  ship(kind: ShipKind, x: number, z: number, yaw: number, o: { hull?: number; trim?: number; scale?: number; draught?: number; flag?: number; still?: boolean; sail?: number } = {}) {
    const g = buildShip(kind, o.hull ?? 0x5a3a24, o.trim ?? 0xc9a25a, { flag: o.flag, sail: o.sail }).group, y = o.draught ?? -0.6;
    g.scale.setScalar(o.scale ?? 1);
    this.place(g, x, y - 0, z, yaw);
    const phase = x * 0.31 + z * 0.17, y0 = g.position.y;
    if (!o.still) this.moving.push((t) => { g.position.y = y0 + Math.sin(t * 0.8 + phase) * 0.1; g.rotation.z = Math.sin(t * 0.6 + phase) * 0.018; });
    return g;
  }
  /** A painted, gilt-lettered board on a wall face (or hung): its centre at x, y, z, facing +z turned by yaw. */
  sign(title: string, sub: string, x: number, y: number, z: number, w = 4, yaw = 0) {
    const h = (w * 232) / 1024;
    this.m.at(x, z, y, yaw, () => { this.m.box('timber', w + 0.2, h + 0.2, 0.12, 0, -h / 2 - 0.1, 0, { tint: 0x7a5a42 }); this.m.board(title, sub, w, 0, 0, 0.075); });
    // (something for a story to point at)
    const o = this.place(new THREE.Object3D(), x, y, z, yaw);
    return o;
  }
  /** Keep something alive with the city and free it with the city. */
  own<T extends { dispose(): void }>(o: T) { this.made.push(o); return o; }
  /** A fishing spot: stand at (x, z), cast to (wx, wz). Heights are absolute metres. */
  fish(name: string, kind: FishingSpot['kind'], x: number, y: number, z: number, wx: number, wz: number) {
    const pos = this.m.world(x, 0, z), water = this.m.world(wx, 0, wz); pos.y = y; water.y = -0.5;
    this.fishing.push({ pos, water, kind, name });
  }
  dispose() { for (const o of this.made) o.dispose(); }
}

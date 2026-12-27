import * as THREE from 'three';
import { physics } from '../../../physics/physics';
import { Mason, type Solid } from './mason';
import { ashDrift, courtStone, oldBronze, stoneGrain } from './stone';

// A place in the Dark that somebody built: its stones are laid once, a
// structure at a time, and kept; they are solid only while you are there.

export type Mat = 'stone' | 'ash' | 'bronze' | 'grain';
export interface Chunk {
  name: string;
  mat: Mat;
  geo: THREE.BufferGeometry;
  /** the same as plain blocks, worn from a way off */
  plain: THREE.BufferGeometry;
  /** hidden beyond this (m from its edge) */
  far: number;
  shadow: boolean;
}
export interface Built {
  chunks: Chunk[];
  solids: Solid[];
  /** what heights its tide lines are told in (mason.ts) */
  span?: readonly [number, number];
}
export interface Part {
  name: string;
  far?: number;
  shadow?: boolean;
  /** its bronze is as big as its stone, and is seen from as far */
  big?: boolean;
  lay(stone: Mason, ash: Mason, bronze: Mason, grain: Mason): void;
}
/** Lay every stone, a structure at a time so no frame is held long. */
export async function layParts(parts: readonly Part[], seed: number, keepOff: [number, number, number] | null = null, span?: readonly [number, number]): Promise<Built> {
  const chunks: Chunk[] = [], solids: Solid[] = [];
  for (const [i, part] of parts.entries()) {
    const s = new Mason(seed + i * 37, span), a = new Mason(seed + 200 + i * 37, span), b = new Mason(seed + 400 + i * 37, span), g = new Mason(seed + 600 + i * 37, span);
    s.keepOff = keepOff;
    part.lay(s, a, b, g);
    for (const [m, mat] of [[s, 'stone'], [a, 'ash'], [b, 'bronze'], [g, 'grain']] as const) {
      solids.push(...m.solids);
      if (m.buf.nv) chunks.push({ name: `${part.name}-${mat}`, mat, geo: m.take(), plain: m.takeFar(), far: mat === 'stone' || (mat === 'bronze' && part.big) ? part.far ?? 700 : mat === 'grain' ? 220 : 160, shadow: (mat === 'stone' || mat === 'bronze') && part.shadow !== false });
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  return { chunks, solids, span };
}

/** how far off (m from its edge) worn stones can be told from plain ones */
const CLOSE = 38;
let mats: Record<Mat, THREE.Material> | null = null;

export class Stones {
  readonly ready: Promise<void>;
  private built: Built | null = null;
  private bodies: ReturnType<typeof physics.addBox>[] = [];
  private parts: { mesh: THREE.Mesh; c: Chunk }[] = [];
  private here = false;
  constructor(readonly group: THREE.Group, laid: Promise<Built>) {
    this.ready = laid.then((b) => {
      this.built = b;
      mats ??= { stone: courtStone(), ash: ashDrift(), bronze: oldBronze(), grain: stoneGrain() };
      const own = b.span && courtStone(0.8, b.span);
      for (const c of b.chunks) {
        const mesh = new THREE.Mesh(c.geo, own && c.mat === 'stone' ? own : mats[c.mat]);
        mesh.name = c.name;
        mesh.castShadow = c.shadow;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        this.group.add(mesh);
        this.parts.push({ mesh, c });
      }
      if (this.here) this.stand();
    });
  }
  /** You are in the Dark: they are solid. */
  warm() {
    this.here = true;
    this.stand();
  }
  private stand() {
    if (!this.built || this.bodies.length) return;
    physics.dark(() => {
      for (const s of this.built!.solids) this.bodies.push(physics.addBox(s.c, s.h, s.q));
    });
  }
  /** You have left. They stay laid; nothing of them is solid. */
  leave() {
    this.here = false;
    for (const c of this.bodies) physics.removeStatic(c);
    this.bodies = [];
  }
  update(eye: THREE.Vector3) {
    for (const { mesh, c } of this.parts) {
      const d = c.geo.boundingBox!.distanceToPoint(eye), near = mesh.geometry === c.geo;
      mesh.visible = d < c.far;
      // (not to and fro on the line)
      if (d < CLOSE !== near && Math.abs(d - CLOSE) > (near ? 5 : 0)) mesh.geometry = d < CLOSE ? c.geo : c.plain;
    }
  }
}

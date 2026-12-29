import type * as THREE from 'three';
import data from './props.json';

// What rooms are made of, by name: how big each surface's picture is, how it is
// polished, which way its grain runs. The room builder (kit.ts) needs only
// this; the paint itself is mixed in shade.ts, on the game's own thread. A
// builder working elsewhere (glen/homes/build.worker.ts) hands back the names.

export interface Sort { file?: string; metres?: number; defines?: string[]; rough?: number; relief?: number; grain?: 'u' | 'v'; mean?: number[]; sides?: THREE.Side; alpha?: number; grime?: number }
const S = data.surfaces as Record<string, { metres: number; mean: number[] }>;
export const SORTS: Record<string, Sort> = {
  waxed: { defines: ['ROOM_BROAD', 'ROOM_FLOOR', 'ROOM_MIRROR'], grain: 'u', rough: 0.72, relief: 1.6 },
  parquet: { defines: ['ROOM_BROAD', 'ROOM_FLOOR', 'ROOM_MIRROR'], rough: 1.5, relief: 1.4 },
  checker: { defines: ['ROOM_BROAD', 'ROOM_FLOOR', 'ROOM_MIRROR'], rough: 0.62, relief: 1.6 },
  flags: { defines: ['ROOM_BROAD', 'ROOM_FLOOR', 'ROOM_MIRROR'], rough: 0.7, relief: 1.6 },
  slate: { defines: ['ROOM_BROAD', 'ROOM_FLOOR', 'ROOM_MIRROR'], rough: 1.2, relief: 1.2 },
  limewash: { defines: ['ROOM_BROAD', 'ROOM_WALL'], rough: 1, relief: 1.8 },
  worn: { defines: ['ROOM_BROAD', 'ROOM_WALL'], rough: 1, relief: 1.6 },
  brick: { defines: ['ROOM_BROAD', 'ROOM_WALL'], rough: 1, relief: 1.1 },
  joinery: { defines: ['ROOM_WOOD'], grain: 'u', rough: 0.95, relief: 1.6 },
  boards: { defines: ['ROOM_BROAD', 'ROOM_WOOD'], grain: 'v', rough: 1, relief: 1.2 },
  damask: { rough: 1, relief: 1 },
  linen: { rough: 1, relief: 1.2 },
  leather: { rough: 1, relief: 1.3 },
};
/** Surfaces whose picture has a direction, and which way it runs. */
export const grainOf = (s: string) => SORTS[s]?.grain;
export const metresOf = (s: string) => S[s]?.metres ?? 1;
export const meanOf = (s: string): number[] => S[s]?.mean ?? [0.5, 0.5, 0.5];
export const isFloor = (s: string) => !!SORTS[s]?.defines?.includes('ROOM_FLOOR');

type Mat = THREE.MeshStandardMaterial;
const bare = (name: string) => ({ name: `room ${name}`, uuid: name, map: null }) as unknown as Mat;
/** Whoever mixes the paint (shade.ts puts itself here); without one, only names. */
export const shop = {
  surface: bare,
  pictured: ((name) => bare(name)) as (name: string, make: () => THREE.Texture, look?: THREE.MeshStandardMaterialParameters) => Mat,
  adopt: ((m) => m as Mat) as (m: THREE.Material) => Mat,
};
export const surface = (name: string) => shop.surface(name);
export const pictured: typeof shop.pictured = (name, make, look) => shop.pictured(name, make, look);
export const adopt = (m: THREE.Material) => shop.adopt(m);

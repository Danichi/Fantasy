import type * as THREE from 'three';
export type Parcel = {
  x: number;
  z: number;
  w: number;
  d: number;
  a: number;
  px: number;
  pz: number;
  floors: 1 | 2;
  roof: 'straw' | 'slate' | 'tile';
  id: number;
  name: string;
  type: number;
  /** how high its roof goes over the walls; dormers in it */
  rise?: number;
  dormers?: boolean;
  /** its ridge runs front to back */
  reverse?: boolean;
  /** where its chimney goes up, in the house's own frame */
  flue?: [number, number];
};
/** A door leaf on its hinge: which house (200 and 201 the guild, 210 and 211 the abbey, 220 the mill), where, and how big. */
export interface Leaf { id: number; x: number; y: number; z: number; yaw: number; w: number; h: number; tint: THREE.Color; flip: boolean }
export type Obstacle = [number, number, number, number, number, number, number?] & { /** a house you can go into: the number of its door */ hollow?: number };
export interface Valley {
  group: THREE.Group;
  obstacles: Obstacle[];
  gates: { x: number; z: number; group: THREE.Group; open: boolean }[];
  orchard: THREE.Vector3[];
  lots: Parcel[];
  hot: { x: number; z: number; name: 'rest' | 'market' | 'gate' | 'spring' | 'bell'; id: number; range: number }[];
  wares: string[];
  upkeep(x: number, z: number): number;
  waterMaterial: THREE.ShaderMaterial;
  leaves: Leaf[];
  /** the village's own paint, by name */
  material(key: string): THREE.ShaderMaterial;
  /** houses whose windows can be seen through: middle and turn; half width, half depth, top, how clear */
  live: { at: THREE.Vector4[]; box: THREE.Vector4[] };
  connect(clearings: number[][]): void;
  deck(x: number): number;
  update(dt: number, p: THREE.Vector3, night: number, rain: number, light: THREE.Vector3, wind: number, moisture?: number): void;
}
export function makeValley(renderer: THREE.WebGLRenderer, fast: boolean): Promise<Valley>;

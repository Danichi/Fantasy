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
};
export interface Valley {
  group: THREE.Group;
  obstacles: [number, number, number, number, number, number, number?][];
  gates: { x: number; z: number; group: THREE.Group; open: boolean }[];
  orchard: THREE.Vector3[];
  lots: Parcel[];
  hot: { x: number; z: number; name: 'rest' | 'market' | 'gate' | 'spring' | 'bell'; id: number; range: number }[];
  wares: string[];
  upkeep(x: number, z: number): number;
  waterMaterial: THREE.ShaderMaterial;
  connect(clearings: number[][]): void;
  deck(x: number): number;
  update(dt: number, p: THREE.Vector3, night: number, rain: number, light: THREE.Vector3, wind: number, moisture?: number): void;
}
export function makeValley(renderer: THREE.WebGLRenderer, fast: boolean): Promise<Valley>;

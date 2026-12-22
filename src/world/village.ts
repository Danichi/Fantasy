import type * as THREE from 'three';

// What a settlement hands to the systems that live in it (built by glen/district.ts).

export interface PlacedHouse {
  x: number;
  z: number;
  rot: number;
  half: THREE.Vector3;
  chimney: THREE.Vector3 | null; // local space
}

export interface Village {
  /** lantern glass (brightens at dusk) */
  lanternMat: THREE.MeshStandardMaterial;
  /** every house in town (authored and generated), for homes and NPC routes */
  houses: PlacedHouse[];
  /** Open spots for town trees (yards, greens). */
  treeSpots: THREE.Vector3[];
  /** Spots for flowers and bushes along walls and fences. */
  flowerSpots: THREE.Vector3[];
  update(dt: number): void;
}

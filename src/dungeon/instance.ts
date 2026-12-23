import type * as THREE from 'three';

// Types every place the player can act in shares (the world, interiors, dungeon/kit).

export interface Interactable {
  pos: THREE.Vector3;
  radius: number;
  label: () => string;
  enabled: () => boolean;
  action: () => void;
  /** only within this height of pos.y (rooms with a gallery upstairs); unset: any height */
  level?: number;
}

export interface DungeonProgress {
  gateOpen: boolean;
  bossDead: boolean;
  chests: string[]; // "floor:i,j" of opened chests
  /** Dungeons Reborn (feat/dungeons): each kit dungeon's progress, by id */
  kit?: Record<string, import('./kit/types').KitProgress>;
}

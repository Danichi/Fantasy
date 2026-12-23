import type * as THREE from 'three';
import type { FX } from '../../fx/particles';
import type { Player } from '../../player/player';
import type { WorldTime } from '../worldTime';
import type { DialogueOption } from '../../ui/dialogue';
import type { GoldenExpanse } from './goldenExpanse';

/** What Ghagrabba's streets and the scrap towns need from the game (main.ts builds this). */
export interface GhagrabbaDeps {
  scene: THREE.Scene;
  fx: FX;
  player: Player;
  time: WorldTime;
  desert: GoldenExpanse;
  /** saved world flags (shared with the rest of the world) */
  flags: Record<string, boolean | number | string>;
  toast(msg: string): void;
  talk(who: string, title: string, text: string, options: DialogueOption[]): void;
  close(): void;
  give(item: string, n: number): void;
}

import * as THREE from 'three';
import { WhiteMountains } from './whiteMountains';
import { IronKettle } from './ironKettle';
import { COLD_VEIN } from './mountainLayout';
import { coldVeinDef } from '../../dungeon/dungeons/coldVein';
import { heightAt } from '../terrainHeight';
import type { WorldMats } from '../buildings';
import type { FX } from '../../fx/particles';
import type { Player } from '../../player/player';
import type { QuestLog } from '../../quests/questLog';
import type { Sailing } from '../sea/sailing';
import type { Realm } from '../../dungeon/realm';
import type { SunwheelNetwork } from '../../story/sunwheel';

// Hooks the White Mountains into the game (main.ts calls this once): the
// world, the Iron Kettle's passage and the Cold Vein.

type Opt = { label: string; run: () => void };

export interface MountainWiring {
  scene: THREE.Scene;
  mats: WorldMats;
  fx: FX;
  player: Player;
  quests: QuestLog;
  sailing: Sailing;
  realm: Realm;
  flags: Record<string, boolean | number | string>;
  wheel: () => SunwheelNetwork | null;
  toast(m: string): void;
  card(title: string, sub: string): void;
  bossBar(t: { hp: number; maxHp: number; alive: boolean } | null, name?: string): void;
  talk(name: string, title: string, text: string, opts: Opt[]): void;
  close(): void;
  save(): void;
  give(id: string, n: number): void;
  shake(n: number): void;
  storm(on: boolean): void;
}

export function setupMountains(d: MountainWiring) {
  const mountains = new WhiteMountains(d.scene, d.mats, d.fx, d.player, {
    toast: d.toast, card: d.card, flags: d.flags, save: d.save, close: d.close, bossBar: d.bossBar, shake: d.shake, give: d.give,
    signal: (id) => d.quests.signal(id),
    talk: (t, s, text, opts) => d.talk(t, s, text, opts),
    attune: (id) => {
      if (d.wheel()?.attune(id)) d.toast('The Sunwheel knows you now. You can travel here from any other wheel.');
    },
  });
  const kettle = new IronKettle({
    sailing: d.sailing, player: d.player, flags: d.flags, toast: d.toast, card: d.card, storm: d.storm, save: d.save, shake: d.shake,
    signal: (id) => d.quests.signal(id),
    ground: (x, z) => heightAt(x, z),
  });
  // Resting in the Kettle's cabin sleeps the passage away: up on deck, landfall close.
  d.sailing.onCharterRest = () => {
    void (async () => {
      if (d.realm.interior) await d.realm.leaveInterior();
      if (d.sailing.inCabin) d.sailing.leaveCabin();
      kettle.rest();
    })();
  };
  // The Cold Vein: its mouth is in the bank east of Copperbrook.
  const [mx, mz] = COLD_VEIN.at;
  const door = new THREE.Vector3(mx - 1.5, heightAt(mx - 1.5, mz), mz);
  const out = new THREE.Vector3(mx - 7, 0, mz);
  d.realm.registerKit(coldVeinDef(), door, out, COLD_VEIN.yaw, 'Go down into the Cold Vein');

  // Passage home from the cove, any day (main.ts sells the ticket north).
  const quay = new THREE.Vector3(4466, heightAt(4466, -3986), -3986);
  mountains.interactables.push({
    pos: quay, radius: 4,
    label: () => 'Sail home to Port Aurelle on the Iron Kettle',
    enabled: () => !kettle.voyaging && !d.sailing.aboard,
    action: () => void kettle.sail('south'),
  });

  let restored = false;
  return {
    mountains,
    kettle,
    update(dt: number, overworld: boolean) {
      // A save made mid-voyage lands you at the far end.
      if (!restored) {
        restored = true;
        kettle.restore();
      }
      kettle.update();
      if (overworld) mountains.update(dt);
    },
    frame(alpha: number, dt: number) {
      mountains.frame(alpha, dt);
    },
  };
}

export type Mountains = ReturnType<typeof setupMountains>;

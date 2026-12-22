import * as THREE from 'three';
import { WAYSTONES } from '../world/kingsRoad';
import { STANDING_STONES } from '../world/glenLandmarks';
import { crownAt } from '../world/crownRoad';
import { CROWN_SITES } from '../world/roadData';
import { CAPITAL_SPOTS } from '../world/royalCapital';
import { heightAt } from '../world/terrainHeight';
import type { Interactable } from '../dungeon/instance';
import type { DialogueOption } from '../ui/dialogue';
import type { FX } from '../fx/particles';
import type { Player } from '../player/player';
import { SunwheelNetwork, type WheelNode } from './sunwheel';

// Where every Sunwheel stands, and what laying a hand on one does (main.ts
// calls this once the world exists). The network itself, with its travel,
// rest and passage to the Dark, is story/sunwheel.ts.

export interface WheelsDeps {
  player: Player;
  fx: FX;
  flags: Record<string, boolean | number | string>;
  show(who: string, title: string, text: string, opts: DialogueOption[]): void;
  close(): void;
  teleport(to: THREE.Vector3): void;
  toast(m: string): void;
  save(): void;
  /** the twelve Sunwheel stones in the wilds (sites) */
  stoneSites(): { id: string; x: number; z: number; n: number; read: boolean }[];
  gravewoodCleared(): boolean;
  gravewoodPedestal(): THREE.Vector3;
  /** something more to do at this wheel */
  rite?(node: WheelNode): DialogueOption | null;
}

export function setupWheels(d: WheelsDeps) {
  const ground = (x: number, z: number) => new THREE.Vector3(x, heightAt(x, z), z);
  const shrine = crownAt(CROWN_SITES.shrine.s, CROWN_SITES.shrine.lat);
  const barrow = crownAt(CROWN_SITES.barrow.s, CROWN_SITES.barrow.lat - 26);
  const ford = crownAt(820, -42);
  /** Every wheel there is. */
  const nodes = (): WheelNode[] => {
    const out: WheelNode[] = WAYSTONES.map((w) => ({ id: w.id, name: w.name, pos: ground(w.pos.x, w.pos.z), kind: 'waystone' as const }));
    out.push({ id: 'ring', name: 'The Standing Stones (above Elder Glen)', pos: ground(STANDING_STONES.x + 3, STANDING_STONES.z + 3), kind: 'ring' });
    out.push({ id: 'crownShrine', name: 'The Shrine of the Dawn (Crown Road)', pos: ground(shrine.x, shrine.z), kind: 'ruin' });
    out.push({ id: 'barrow', name: 'The Barrow of the Old Kings', pos: ground(barrow.x, barrow.z), kind: 'ruin' });
    out.push({ id: 'harrow', name: 'Harrow Ford (Crown Road)', pos: ground(ford.x, ford.z), kind: 'ruin' });
    out.push({ id: 'temple', name: 'The Temple of the Dawn (the Capital)', pos: ground(CAPITAL_SPOTS.temple.x, CAPITAL_SPOTS.temple.z + 6), kind: 'ruin' });
    if (d.gravewoodCleared()) out.push({ id: 'gravewood', name: 'The Gravewood Pedestal', pos: d.gravewoodPedestal(), kind: 'pedestal' });
    for (const s of d.stoneSites()) if (s.read) out.push({ id: 'stone:' + s.id, name: `Sunwheel Stone ${s.n + 1}`, pos: ground(s.x, s.z), kind: 'stone' });
    return out;
  };

  const wheel = new SunwheelNetwork({
    flags: d.flags, nodes, show: d.show, close: d.close, toast: d.toast, save: d.save, rite: d.rite,
    travel: (to, name) => {
      d.fx.add.spawn({ pos: d.player.center, spread: 1.2, count: 60, life: [0.4, 0.9], size: [0.1, 0.02], color: 0xffe0a0, color2: 0xffa040, upBias: 1.4 });
      d.teleport(new THREE.Vector3(to.x + 2.2, heightAt(to.x + 2.2, to.z) + 0.5, to.z));
      d.toast(`The wheel at ${name} lets you go.`);
    },
    rest: () => {
      const p = d.player;
      p.hp = p.maxHp;
      p.mana = p.maxMana;
      p.stamina = p.maxStamina;
    },
  });

  const touch = (id: string) => {
    const n = nodes().find((w) => w.id === id);
    if (n) wheel.touch(n);
  };
  /** Hands on the wheels the world doesn't already have an action for. */
  const interactables: Interactable[] = [];
  for (const w of nodes()) {
    if (w.kind === 'stone' || w.kind === 'pedestal') continue;
    const hooded = WAYSTONES.find((x) => x.id === w.id)?.hooded;
    interactables.push({ pos: w.pos, radius: w.kind === 'waystone' ? 2.4 : 2.8, label: () => 'Touch the Sunwheel', enabled: () => !hooded?.(), action: () => touch(w.id) });
  }
  // The Gravewood pedestal joins once the curse is broken.
  interactables.push({
    get pos() {
      return d.gravewoodPedestal().clone().add(new THREE.Vector3(0, 0, 2.2));
    },
    radius: 2.6, label: () => 'Touch the Sunwheel on the pedestal', enabled: () => d.gravewoodCleared(), action: () => touch('gravewood'),
  });

  return {
    wheel,
    interactables,
    /** a Sunwheel stone (sites) touched after it's been read */
    touchStone: (id: string, quiet = false) => {
      if (!quiet) touch(id);
      else if (wheel.attune(id)) d.toast('The Sunwheel on the stone knows you now.');
    },
  };
}

import type * as THREE from 'three';
import './roadLife.css';
import { buildWayside, type Wayside } from './wayside';
import { buildRoadEvents, type RoadEvents } from './events';
import { Renown, type RoadLifeHooks } from './types';
import { PARKED } from '../parked';
import type { WorldMats } from '../buildings';
import type { FX } from '../../fx/particles';
import type { Player } from '../../player/player';
import type { Interactable } from '../../dungeon/instance';

// Road life on the roads into and out of the Royal Capital (the Crown Road,
// the Caravan Way, the Queen's Road, the Kingsbridge Road and the Logging
// Road out of Elder Glen):
//
//   wayside.ts  places: camps, wells, milestones, shrines, a ruined fort
//   events.ts   things that happen on the road as you travel (world/parked.ts)
//
// Built early (its clearings feed the nature systems); `hooks` is filled in
// by main.ts once the HUD exists.

export { ROAD_LIFE_ITEMS } from './roadItems';
export { stubHooks, type RoadLifeHooks } from './types';

export interface RoadLife extends Pick<Wayside, 'clearings' | 'interactables' | 'herds'> {
  interactables: Interactable[];
  /** start a road event ahead of the player (tests) */
  forceEvent: RoadEvents['force'];
  /** fixed-step: combat (robbers on the road) */
  step(dt: number, player: Player): void;
  /** per frame: fires, lamps, events */
  update(dt: number, player: Player, night: number): void;
  setVisible(v: boolean): void;
  clear(): void;
}

export function buildRoadLife(scene: THREE.Scene, m: WorldMats, fx: FX, hooks: RoadLifeHooks): RoadLife {
  const renown = new Renown(hooks);
  const wayside = buildWayside(scene, m, fx, hooks, renown);
  const events = buildRoadEvents(scene, m, fx, hooks, renown, wayside);
  return {
    clearings: wayside.clearings,
    interactables: [...wayside.interactables, ...(PARKED.roadEvents ? [events.interactable] : [])],
    herds: wayside.herds,
    forceEvent: (kind) => events.force(kind),
    step(dt, player) {
      if (PARKED.roadEvents) events.step(dt, player);
    },
    update(dt, player, night) {
      wayside.frame(dt, player, night);
      if (!PARKED.roadEvents) return;
      events.frame(dt, player);
      events.interactable.update(player.pos);
    },
    setVisible(v) {
      wayside.setVisible(v);
      events.setVisible(v);
    },
    clear() {
      events.clear();
    },
  };
}

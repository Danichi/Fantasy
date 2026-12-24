// Things in the world that are always making a sound: fires, streams, forges.
// Whoever builds one says so here (one line); world.ts mixes the near ones.
import type { BedKey } from './engine';

export interface SoundPlace {
  bed: BedKey;
  at: { x: number; y?: number; z: number };
  /** how loud beside it, and how far it carries (m) */
  gain: number;
  radius: number;
  /** only while this is true (a fire that can be put out) */
  on?: () => boolean;
  daytime?: boolean;
}
const places: SoundPlace[] = [];
/** `at` may move (a torch being carried): it is read as it is now. */
export function soundPlace(p: SoundPlace) {
  places.push(p);
  return () => {
    const i = places.indexOf(p);
    if (i >= 0) places.splice(i, 1);
  };
}
export const soundPlaces: readonly SoundPlace[] = places;
/** A fire of this size: a campfire is 1. */
export const fireSound = (at: { x: number; y?: number; z: number }, size = 1, on?: () => boolean) =>
  soundPlace({ bed: 'fire', at, gain: 0.34 * Math.sqrt(size), radius: 9 + size * 7, on });

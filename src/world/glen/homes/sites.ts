import type { Parcel } from '../valley.js';
import { lightsOf, type Light } from './bones';
import { ABBEY, abbeyWindows, DOOR, FLOOR, GUILD, guildWindows, MILL, windowsOf } from './plan';

/** What a room needs to know of its plot. */
export type Lot = Pick<Parcel, 'id' | 'type' | 'name' | 'floors' | 'reverse' | 'flue' | 'rise' | 'dormers'>;
export interface Site {
  id: number;
  name: string;
  kind: 'house' | 'inn' | 'guild' | 'abbey' | 'mill';
  x: number; y: number; z: number; a: number;
  /** inside, wall to wall */
  W: number; D: number;
  floors: 1 | 2;
  eave: number;
  lights: Light[];
  door: { w: number; h: number; leaves: 1 | 2 };
  lot: Lot;
  daylight?: number;
}
/** Every building with a door, from the village's own plan. */
export function sitesOf(lots: Parcel[], ground: (x: number, z: number) => number): Site[] {
  const none = { type: -1, floors: 2, name: '' } as Lot;
  return [
    ...lots.map((lot): Site => ({ id: lot.id, name: lot.name, kind: lot.type === 4 ? 'inn' : 'house', x: lot.x, y: ground(lot.x, lot.z) + FLOOR, z: lot.z, a: lot.a, W: lot.w - 0.34, D: lot.d - 0.34, floors: lot.floors, eave: 2.9 * lot.floors - FLOOR - 0.14, lights: lightsOf(windowsOf(lot)), door: { ...DOOR, leaves: 1 }, lot: { id: lot.id, type: lot.type, name: lot.name, floors: lot.floors, reverse: lot.reverse, flue: lot.flue, rise: lot.rise, dormers: lot.dormers } })),
    { id: 200, name: 'Elder Glen Adventurers’ Guild', kind: 'guild', x: GUILD.x, y: ground(GUILD.x, GUILD.z) + FLOOR, z: GUILD.z, a: GUILD.a, W: GUILD.w - 0.6, D: GUILD.d - 0.6, floors: 2, eave: 9.3, lights: lightsOf(guildWindows()), door: { ...GUILD.door, leaves: 2 }, lot: { ...none, id: 200 } },
    { id: 210, name: 'Abbey of the Elder Light', kind: 'abbey', x: ABBEY.x, y: ground(ABBEY.x, ABBEY.z) + FLOOR, z: ABBEY.z, a: ABBEY.a, W: ABBEY.w - 0.6, D: ABBEY.d - 0.6, floors: 1, eave: 8.75, lights: lightsOf(abbeyWindows()), door: { ...ABBEY.door, leaves: 2 }, lot: { ...none, id: 210 } },
    { id: 220, name: 'the windmill', kind: 'mill', x: MILL.x, y: ground(MILL.x, MILL.z) + FLOOR, z: MILL.z, a: 0, W: 8.6, D: 8.9, floors: 1, eave: 5.6, lights: [], door: { ...DOOR, leaves: 1 }, lot: { ...none, id: 220 } },
  ];
}


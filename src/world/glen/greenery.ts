// The leaves and the stone of the country: one material each, shared by
// everything that grows or crops out, at home and in the lands beyond.
import * as T from 'three';
import { fieldTime } from './fields';
import { limestone } from './limestone';
import { wildMaterial } from './specimen';
import { woodModel } from './deadwood';
import type { Species } from './species';
import type { ScatterKind } from '../scatter';

function make() {
  const sun = new T.Vector3(0, 1, 0), night = { value: 0 }, rain = { value: 0 }, film = { value: 0 }, breath = { value: 1 };
  const leaves = wildMaterial(sun, night, rain, breath);
  leaves.uniforms.clock = fieldTime;
  return { sun, night, rain, film, breath, leaves, stone: limestone(film) };
}
let made: ReturnType<typeof make> | null = null;
/** (countryside.ts keeps the light and weather in it up to date) */
export const greenery = () => (made ??= make());

/** A kind of tree for a crowd (scatter.ts) out in the wide world: from a long way off one crown stands for three. */
export function wildTree(kind: Species): ScatterKind {
  return { name: 'Trees', material: greenery().leaves, reach: 1150, tiers: [
    { geometry: woodModel(kind, 0).clone().scale(1.45, 1.08, 1.45), every: 3 },
    { geometry: woodModel(kind, 0), within: 300 },
    { geometry: woodModel(kind, 1), within: 85 },
    { geometry: woodModel(kind, 2), within: 30 },
    { geometry: woodModel(kind, 3), within: 9 },
  ] };
}

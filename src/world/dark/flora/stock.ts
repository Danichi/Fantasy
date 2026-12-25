import * as THREE from 'three';
import { cluster, flesh, growLog, growSpire, growSticks, growThorn, growTree, woodMaterial, type Fine, type Skeleton, type TreeKind } from './wood';
import { Mesher } from './mesh';
import { rockGeometry, rockMaterial, screeGeometry, type RockKind } from './stone';
import { grassMaterial, tuftGeometry } from './grass';

// Everything the Dark's wilds are planted from, made once and kept.

export type Family = 'tree' | 'log' | 'spire' | 'rock' | 'thorn' | 'sticks' | 'scree' | 'quartz' | 'tuft';
export interface Kind {
  family: Family;
  /** nearest first; a tree's fourth is for the skyline */
  lods: THREE.BufferGeometry[];
  /** what stands in for it in the shadow map */
  shade?: THREE.BufferGeometry;
  /** what you bump into */
  solid?: { v: Float32Array; i: Uint32Array };
  material: THREE.Material;
  radius: number;
}

const FULL: Fine = { sides: [10, 46, 12, 6, 4, 3], along: 1, least: 0, drop: [0, 0, 0.2], forks: true, crystals: true };
const HALF: Fine = { sides: [4, 14, 5, 3, 3, 3], along: 0.42, least: 0.017, drop: [0, 0.35, 0.82], forks: false, crystals: true };
const FAR: Fine = { sides: [0, 6, 3, 3, 3, 0], along: 0.17, least: 0.045, drop: [0.25, 0.85, 1], forks: false, crystals: false };
/** on the skyline */
const FARTHEST: Fine = { sides: [0, 4, 3, 3, 0, 0], along: 0.1, least: 0.1, drop: [0.72, 1, 1], forks: false, crystals: false };
const SHADE: Fine = { sides: [3, 8, 4, 3, 3, 0], along: 0.32, least: 0.02, drop: [0, 0.55, 1], forks: false, crystals: false };
const BODY: Fine = { sides: [4, 8, 4, 0, 0, 0], along: 0.3, least: 0.05, drop: [1, 1, 1], forks: false, crystals: false };

const TREES: TreeKind[] = [
  { seed: 11, radius: 0.92, length: 19, lean: [-10, 88], boughs: 8, roots: 10, reach: 6.5 },
  { seed: 23, radius: 1.15, length: 22, lean: [4, 100], boughs: 9, roots: 11, reach: 8, crystals: 9 },
  { seed: 37, radius: 0.68, length: 15, lean: [-4, 78], boughs: 8, roots: 9, reach: 4.8 },
  { seed: 41, radius: 0.85, length: 18, lean: [8, 72], boughs: 9, roots: 9, reach: 5.6 },
  { seed: 59, radius: 0.56, length: 13, lean: [2, 92], boughs: 7, roots: 8, reach: 4 },
  { seed: 67, radius: 1.0, length: 18, lean: [0, 60], boughs: 7, roots: 10, reach: 6, snap: 0.42, crystals: 4 },
];
const ROCKS: RockKind[] = [
  { seed: 3, size: [1.5, 1.05, 1.25], slab: 0, cuts: 15 },
  { seed: 5, size: [1.1, 0.8, 1.3], slab: 0.2, cuts: 13 },
  { seed: 8, size: [2.0, 0.62, 1.4], slab: 0.8, cuts: 11 },
  { seed: 13, size: [0.62, 0.42, 0.55], slab: 0.1, cuts: 14 },
  { seed: 21, size: [0.8, 1.35, 0.7], slab: 0.4, cuts: 12 },
];

const body = (s: Skeleton) => {
  const g = flesh({ limbs: s.limbs.filter((l) => l.level === 0 || l.level === -1 || (l.level === 1 && l.pts[0]!.y < 3)), crystals: [] }, BODY);
  const out = { v: g.attributes.position!.array as Float32Array, i: new Uint32Array(g.index!.array) };
  return out;
};
const grown = (family: Family, s: Skeleton, fine: Fine[], material: THREE.Material, seed: number): Kind => {
  const lods = fine.map((f) => flesh(s, f, seed));
  return { family, lods, shade: family === 'tree' ? flesh(s, SHADE, seed) : lods[1], solid: body(s), material, radius: lods[0]!.boundingSphere!.radius };
};

export interface Stock {
  kinds: Kind[];
  of: Record<Family, number[]>;
  /** milliseconds it took */
  took: number;
}
/** Lets one make of a thing melt into the next as you come nearer, grain by grain.
 * `fade`, for each of them: 0 whole; p > 0, that share of it already gone; p < 0, only that share of it here yet. */
function fading(m: THREE.Material) {
  const was = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (sh, r) => {
    was(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float fade; varying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade=fade;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if(vFade!=0.){ float grain=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); if(vFade>0.?grain<vFade:grain>=-vFade) discard; }`);
  };
  return m;
}
let stock: Promise<Stock> | null = null;
export function flora() {
  return (stock ??= make());
}
async function make(): Promise<Stock> {
  const wood = fading(woodMaterial()), stone = fading(rockMaterial()), straw = fading(grassMaterial());
  const kinds: Kind[] = [];
  let took = 0;
  const jobs: (() => Kind)[] = [
    ...TREES.map((t) => () => grown('tree', growTree(t), [FULL, HALF, FAR, FARTHEST], wood, t.seed)),
    () => grown('log', growLog(71, 9.5, 0.72, 5), [{ ...FULL, sides: [10, 44, 12, 7, 4, 3] }, HALF, FAR], wood, 71),
    () => grown('log', growLog(73, 6, 0.95), [{ ...FULL, sides: [10, 44, 12, 7, 4, 3] }, HALF, FAR], wood, 73),
    () => grown('log', growLog(79, 12.5, 0.5, 2), [{ ...FULL, sides: [10, 36, 10, 7, 4, 3] }, HALF, FAR], wood, 79),
    ...[[83, 15, 0.5], [89, 10, 0.36], [97, 6, 0.3]].map(([seed, tall, rad]) => () => grown('spire', growSpire(seed!, tall!, rad!), [{ ...FULL, sides: [7, 26, 7, 5, 4, 3] }, { ...HALF, sides: [4, 9, 4, 3, 3, 3], least: 0.02 }, { ...FAR, sides: [0, 4, 3, 3, 3, 0], along: 0.2, least: 0.045, drop: [0.5, 1, 1] }], wood, seed!)),
    ...ROCKS.map((k) => () => {
      const lods = [rockGeometry(k, 20), rockGeometry(k, 7), rockGeometry(k, 2)], low = lods[2]!;
      return { family: 'rock' as const, lods, shade: lods[1], solid: { v: low.attributes.position!.array as Float32Array, i: new Uint32Array(low.index!.array) }, material: stone, radius: lods[0]!.boundingSphere!.radius };
    }),
    ...[101, 103].map((seed) => () => {
      const s = growThorn(seed, seed === 101 ? 1.7 : 1.0), lods = [flesh(s, { ...FULL, sides: [0, 0, 0, 5, 3, 3] }, seed), flesh(s, { ...HALF, sides: [0, 0, 0, 3, 3, 3], drop: [0, 0.2, 0.75], least: 0.011 }, seed)];
      return { family: 'thorn' as const, lods, shade: lods[1], material: wood, radius: 2 };
    }),
    () => ({ family: 'sticks', lods: [flesh(growSticks(107), { ...FULL, sides: [0, 0, 0, 5, 5, 3] })], material: wood, radius: 1.6 }),
    ...[109, 113].map((seed) => () => ({ family: 'scree' as const, lods: [screeGeometry(seed, 17, 1.5)], material: stone, radius: 1.7 })),
    () => {
      const m = new Mesher();
      cluster(m, { at: new THREE.Vector3(0, -0.05, 0), up: new THREE.Vector3(0.1, 1, 0.05).normalize(), size: 0.85 }, 127, 15);
      const g = m.build();
      return { family: 'quartz', lods: [g], shade: g, material: wood, radius: 1.2 };
    },
    ...[131, 137].map((seed) => () => ({ family: 'tuft' as const, lods: [tuftGeometry(seed, 46, 4, 0.0065), tuftGeometry(seed, 16, 2, 0.015)], material: straw, radius: 0.8 })),
  ];
  for (const job of jobs) {
    const t = performance.now();
    kinds.push(job());
    took += performance.now() - t;
    await new Promise((r) => setTimeout(r)); // (a breath between: nothing waits on this)
  }
  const of = {} as Record<Family, number[]>;
  kinds.forEach((k, i) => (of[k.family] ??= []).push(i));
  return { kinds, of, took };
}

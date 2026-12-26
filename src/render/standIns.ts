import type * as THREE from 'three';

// The hero and the wolves are very detailed and carry light copies of
// themselves. The player's own view draws the real ones; the small side
// pictures (the river's mirror, the overhead light capture) draw the copies,
// where nobody could tell them apart.

export type StandIn = { full: THREE.Mesh; light: THREE.Mesh };
const all = new Map<unknown, StandIn>();

/** Register a body in play under a key (null: gone, or it needs none). `light` normally only casts the shadow, wearing an invisible material. */
export function setStandIn(key: unknown, s: StandIn | null) {
  if (s) all.set(key, s);
  else all.delete(key);
}

const crowds = new Set<(on: boolean) => void>();
/** `fn` is told when such a picture begins and ends, so a crowd of copies (world/scatter.ts) can go plain for it. */
export function inSidePictures(fn: (on: boolean) => void) {
  crowds.add(fn);
  return () => crowds.delete(fn);
}

/**
 * For a mesh that may be there only to cast a shadow for a finer one. While it
 * wears a material that writes no colour it is left out of the picture itself
 * (the graphics card would still work through every one of its points).
 */
export function castsOnly(mesh: THREE.Mesh) {
  const g = mesh.geometry, { start, count } = g.drawRange;
  mesh.onBeforeRender = (_r, _s, _c, _g, material) => void (material.colorWrite || g.setDrawRange(0, 0));
  mesh.onAfterRender = () => g.setDrawRange(start, count);
}

/** Run `draw` with every registered body swapped for its light copy, and crowds in their simplest versions. */
export function withStandIns(draw: () => void) {
  for (const fn of crowds) fn(true);
  const was = [...all.values()].map((s) => [s, s.full.visible, s.light.material] as const);
  for (const [s] of was) (s.full.visible = false), (s.light.material = s.full.material);
  try {
    draw();
  } finally {
    for (const fn of crowds) fn(false);
    for (const [s, visible, casts] of was) (s.full.visible = visible), (s.light.material = casts);
  }
}

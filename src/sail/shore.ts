import RAPIER from '@dimforge/rapier3d-compat';
import { physics, STATIC_ONLY } from '../physics/physics';
import { heightAt } from '../world/terrainHeight';
import { SEA_LEVEL } from '../world/worldMap';

const DOWN = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
/** Other craft lying about the harbour: solid to run into, but nothing to tie up to or step out on. */
export const CRAFT = new Set<number>();
const SHORE = (c: RAPIER.Collider) => !CRAFT.has(c.handle);
/** Height above the sea of what you'd stand on at (x, z): ground, quay or a jetty's planks (or, with `craft`, a boat). */
export function standAt(x: number, z: number, craft = false) {
  DOWN.origin.x = x; DOWN.origin.y = SEA_LEVEL + 4.4; DOWN.origin.z = z;
  const hit = physics.world.castRay(DOWN, 5, false, undefined, STATIC_ONLY, undefined, undefined, craft ? undefined : SHORE);
  return Math.max(heightAt(x, z) - SEA_LEVEL, hit ? 4.4 - hit.timeOfImpact : -9);
}

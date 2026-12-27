import { seaSurfaceAt } from './sea/seaState';
import { inValley } from './glen/layout.js';
import { forestWaterAt } from './elves/layout';
import { forestBaseHeight } from './terrainHeight';
import { CREEK } from './roadData';
import { segment } from './landscape/layout';
import { landscapeWaterAt } from './landscape/layout';
import { darkWater, heightAt, riverX, RIVER_LEVEL, DROWNED_MERE } from './terrainHeight';
import { macroElevAt, SEA_LEVEL } from './worldMap';
import { coastWater } from './port/coast';
import { coastSea } from './coast/land';

// Where the water is (World Expansion phase 5): the Elder Glen river, Port
// Aurelle's harbour and the open sea. Swimming, fishing and wading all ask here.

/** Water surface height at a point, or null if there is no water. */
export function waterSurfaceAt(x: number, z: number): number | null {
  const only = darkWater?.(x, z); // (the Dark has a lake or two of its own, and one place the sea is kept out of)
  if (only !== undefined) return only;
  const ground = heightAt(x, z);
  if (inValley(x,z)) return ground < 0 ? 0 : null;
  const forest = forestWaterAt(x,z,forestBaseHeight);
  if(forest && ground < forest.level) return forest.level;
  const local = landscapeWaterAt(x, z);
  if (local && ground < local.level && local.distance < local.half + local.bank) {
    // A falling ribbon over the coast is not a tall column of swimmable water.
    if (local.id.startsWith('emerald-') && ground < SEA_LEVEL && macroElevAt(x,z) < SEA_LEVEL+1.4) return SEA_LEVEL;
    return local.level;
  }
  // The existing Millbrook ribbon follows its bed at a depth of 1.15 m.
  if(x>1490&&x<1670&&z>-445&&z<185)for(let i=1;i<CREEK.length;i++) {
    const a=CREEK[i-1],b=CREEK[i],s=segment(x,z,a,b);
    if(s.d<4.4) { const level=heightAt(a[0]+(b[0]-a[0])*s.t,a[1]+(b[1]-a[1])*s.t)+1.15; if(ground<level)return level; }
  }
  // The river (constant level along its channel through the valley).
  if (Math.abs(x - riverX(z)) < 32 && z > -702 && z < 600 && ground < RIVER_LEVEL) return RIVER_LEVEL;
  // Port Aurelle's harbour and basin are finer than the map's cells.
  if (ground < SEA_LEVEL && (coastWater(x, z) || coastSea(x, z))) return SEA_LEVEL;
  // (that coast has its own shoreline; the wide map's cells know nothing of it)
  if (x > 2470 && x < 3780 && z > -1130 && z < 600) return null;
  // The mere over the Drowned Watchtower keeps its own level.
  if (Math.abs(x - DROWNED_MERE.x) < DROWNED_MERE.r + 14 && Math.abs(z - DROWNED_MERE.z) < DROWNED_MERE.r + 14 && ground < DROWNED_MERE.water && Math.hypot(x - DROWNED_MERE.x, z - DROWNED_MERE.z) < DROWNED_MERE.r + 14) return DROWNED_MERE.water;
  // The sea: wherever the map says ocean and the ground is below the waterline.
  if (ground < SEA_LEVEL && macroElevAt(x, z) < SEA_LEVEL + 1.4) return SEA_LEVEL;
  return null;
}

/** The camera follows the displaced ocean. Gameplay still samples mean sea level. */
export function cameraWaterLevel(x:number,z:number) {
  const level=waterSurfaceAt(x,z);
  return level===SEA_LEVEL ? seaSurfaceAt(x,z) : level;
}

/** Depth of water standing at a point (0 when dry). */
export function waterDepth(x: number, z: number) {
  const s = waterSurfaceAt(x, z);
  return s === null ? 0 : Math.max(0, s - heightAt(x, z));
}

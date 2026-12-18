import { forestCrossingHeightAt } from '../elves/layout';
import { forestBaseHeight } from '../terrainHeight';
import { heightAt } from '../terrainHeight';
import { crossingHeightAt } from './layout';
/** Grounded travel follows the bridge deck, while boats still sample the bed. */
export function walkHeightAt(x: number, z: number) {
  if (Math.abs(x - 64) < 15.55 && Math.abs(z - 12) < 2.9) return Math.max(heightAt(x, z), 4.992 - 0.007 * (x - 64) ** 2);
  if (Math.abs(x - 1556) < 14.1 && Math.abs(z - 124) < 3.2) return (heightAt(1542, 124) + heightAt(1570, 124)) / 2 + 0.06;
  return Math.max(
    heightAt(x, z),
    crossingHeightAt(x, z, heightAt) ?? -Infinity,
    forestCrossingHeightAt(x, z, forestBaseHeight) ?? -Infinity,
  );
}

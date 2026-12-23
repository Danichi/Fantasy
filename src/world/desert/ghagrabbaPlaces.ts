import { SUNSPIRE, SUNSPIRE_HALF, SUNSPIRE_GATE_Z, SCAV_CAMPS, WEST_GATE, SUNKEN_GATE, sunspireY } from './desertLayout';
import { cellWorld, cellTop, cityDoors, doorFront, worldCell } from './cityGrid';
import { heightAt } from '../terrainHeight';

// Where Ghagrabba's stories happen: squares and doors from the street map,
// and the landmarks out in the dunes the quests send you to. Pure data, so
// the quest definitions can point their markers here without loading a thing.

export type XZ = [number, number];
const cw = (i: number, j: number): XZ => cellWorld(i, j);

/** The Court of the Sun (the obelisk forecourt before the palace). */
export const COURT_CENTER = cw(199, 110);
/** The Great Well: on the court's north side, clear of the throne dais. */
export const GREAT_WELL = cw(205, 100);
/** The Sun Disc shrine where the priests hold the dawn and dusk rites. */
export const SUN_SHRINE = cw(194, 116);
/** The bazaar square (the city's most open square away from the court), and the artisans' square. */
export const BAZAAR = cw(215, 64);
export const ARTISANS = cw(86, 71);
/** The long east-west avenue south of the bazaar, and the main street gate to gate. */
export const AVENUE_J = 90;
export const MAIN_STREET_J = 127;
/** Outside the east gate, on the caravan road. */
export const EAST_GATE: XZ = [SUNSPIRE.x + SUNSPIRE_HALF.x + 26, SUNSPIRE_GATE_Z];
/** Just outside the west gate, on the sand. */
export const WEST_GATE_OUT: XZ = [WEST_GATE.x0 - 22, WEST_GATE.z];

export const camp = (k: number): XZ => [SCAV_CAMPS[k][0], SCAV_CAMPS[k][1]];
export const RUST_MARKET = camp(0), GLASSWIND = camp(1), BONE_WELLS = camp(2), SALTREACH = camp(3), HULKS = camp(4), WAYSTOP = camp(5);
export const DUNEWATCH = camp(6), MIRAGE_WELL = camp(9), GNASHERS_DEN = camp(12), TARP_ROW = camp(13), OLD_OASIS = camp(15), KETTLE_ROCK = camp(17);

/** The Vizier's dig shaft at the Bone Wells. */
export const DIG_SHAFT: XZ = [BONE_WELLS[0] + 9, BONE_WELLS[1] - 7];
/** Where the Prince is held at Saltreach. */
export const SETHI_CAPTIVE: XZ = [SALTREACH[0] + 8, SALTREACH[1] - 6];
/** The Sunken Gate. */
export const SUNKEN: XZ = [SUNKEN_GATE.x, SUNKEN_GATE.z];
/** Star-stones Princess Nefret wants read (the court obelisk is the first). */
export const STAR_STONES: XZ[] = [cw(212, 108), [-6900, 900], [-4500, 1150]];
/** The west wall's watch braziers, outside the gate. */
export const WATCH_BRAZIERS: XZ[] = [-11, -4, 4, 11].map((dz) => [WEST_GATE.x0 - 6, WEST_GATE.z + dz] as XZ);

/** The ground underfoot: the city's paving inside the walls (as the street props sit), the terrain outside. */
export function cityGround(x: number, z: number) {
  const [i, j] = worldCell(x, z);
  const t = cellTop(i, j);
  return t >= 0 && t <= 1.5 ? sunspireY() + Math.max(0, t) : heightAt(x, z);
}

/** The Thirsty Scarab (the first tavern): where Ubaid keeps his dice table. */
export function tavernDoor(n = 0) {
  const d = cityDoors().filter((x) => x.kind === 'tavern')[n];
  return d ? { at: doorFront(d, -2.2) as XZ, door: d } : null;
}

// ---- walking the streets ------------------------------------------------------------------------------

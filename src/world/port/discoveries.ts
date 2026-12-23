import { at, type P2 } from '../portCity';
// Small things to find in the streets, at city metres (east, south) from the Exchange.
// Every one lies in a street or an open court, so it can always be reached.
export const PORT_SECRETS: {
  id: string;
  name: string;
  at: P2;
  text: string;
  gold: number;
}[] = [
  {
    id: 'roses',
    name: 'The Salt Roses',
    at: at(-120, 62),
    text: 'A retired sailor waters roses with painstakingly collected rain. A scratched plaque names the ships whose crews brought each cutting home.',
    gold: 15,
  },
  {
    id: 'gate',
    name: 'The Gatekeeper’s Measure',
    at: at(-59, 90),
    text: 'A line on the gate records the highest storm surge. The oldest date predates the city’s present walls.',
    gold: 12,
  },
  {
    id: 'bell',
    name: 'The Harbour’s Promise',
    at: at(-150, -160),
    text: 'The bell reads: FOR THOSE WHO HAVE A HOME, AND THOSE STILL SEEKING ONE. The first word is polished by generations of hands.',
    gold: 20,
  },
  {
    id: 'figurehead',
    name: 'The Borrowed Figurehead',
    at: at(-9, -268),
    text: 'A ship’s figurehead braces the workshop roof by the dry dock. The carpenter kept its carved hand, palm open toward the sea.',
    gold: 20,
  },
  {
    id: 'rope',
    name: 'The Longest Room',
    at: at(-49, -190),
    text: 'The ropewalk is exactly one standard hawser long. Every post bears a different apprentice’s mark.',
    gold: 15,
  },
  {
    id: 'oath',
    name: 'Names on the Sea Wall',
    at: at(-105, -116.5),
    text: 'Cadets have scratched their names beneath the oath. Some recur on the memorial tablets below.',
    gold: 20,
  },
  {
    id: 'bridge',
    name: 'The Bridge’s Other Face',
    at: at(62, 34),
    text: 'Beneath the newer bridge is an older quay arch. Its mooring ring sits six feet above today’s tide.',
    gold: 22,
  },
  {
    id: 'boots',
    name: 'The Smallest Boat',
    at: at(96, 157),
    text: 'A toy boat made from a discarded clog waits in a gutter. Its sail is a carefully stitched scrap of Academy blue.',
    gold: 12,
  },
  {
    id: 'sail',
    name: 'A Map in the Mending',
    at: at(-43, -158),
    text: 'Repair patches on an old sail trace the shape of the island where it was first torn. Someone has embroidered a tiny house there.',
    gold: 18,
  },
  {
    id: 'court',
    name: 'The Shared Courtyard',
    at: at(-22, 66),
    text: 'Three households share one fig tree, a washing line and a bread oven. A board says whose turn it is to fetch wood.',
    gold: 18,
  },
  {
    id: 'names',
    name: 'The Empty Hooks',
    at: at(66, 157),
    text: 'Each hook on the net rack carries a boat’s name. Two have fresh flowers tied beneath them.',
    gold: 18,
  },
  {
    id: 'coin',
    name: 'The Honest Penny',
    at: at(-30, -20),
    text: 'A coin is nailed above the oldest Exchange counter. The inscription says it was the first penny its owner earned without lying.',
    gold: 25,
  },
  {
    id: 'stars',
    name: 'The Navigator’s Bench',
    at: at(184, -68),
    text: 'Brass pins in the bench mark the horizon at the equinox. A navigator could take a bearing here without standing up.',
    gold: 20,
  },
  {
    id: 'ladder',
    name: 'The Smuggler’s Courtesy',
    at: at(27, 104),
    text: 'A ladder descends from Wisteria Quay to a sheltered landing. The top rung has been repaired so often it is almost entirely brass.',
    gold: 22,
  },
  {
    id: 'kettle',
    name: 'Stonevein’s Good Luck',
    at: at(-41, -272),
    text: 'A small stone kettle hangs over the expedition office door. Its bottom is engraved: TEST THE ROPE.',
    gold: 20,
  },
  {
    id: 'light',
    name: 'The Keeper’s Tallies',
    at: at(441, -435),
    text: 'Notches in the breakwater count ships sighted after storms. Beside the last row someone has carved a small word: ALL.',
    gold: 30,
  },
  {
    id: 'anchor',
    name: 'The Anchor’s Old Table',
    at: at(24, 82),
    text: 'A tavern table bears a ship’s compass rose and the nicknames of seven crew. One place has been left free.',
    gold: 18,
  },
  {
    id: 'vault',
    name: 'The Older City',
    at: at(-9, 114),
    text: 'A reused foundation stone bears a customs stamp from a kingdom no chart in the Academy names.',
    gold: 30,
  },
];

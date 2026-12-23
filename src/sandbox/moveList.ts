// The Proving Grounds' move list (docs/design/combat.md): every move there is and
// how to do it. A move is ticked the first time you pull it off (its action or
// event id, or `impact:<kind>` for the world).

export interface MoveEntry {
  id: string;
  name: string;
  how: string;
  group: 'Attacks' | 'Defence' | 'Critical hits' | 'Getting about' | 'World';
  /** the scenario that suits it */
  where?: string;
}

export const MOVE_LIST: MoveEntry[] = [
  { group: 'Attacks', id: 'slash1', name: 'Light attack', how: 'LMB. Press again as each cut finishes for the rest of the chain.' },
  { group: 'Attacks', id: 'heavy', name: 'Heavy attack', how: 'R. Slower, and wears an enemy down much faster.' },
  { group: 'Attacks', id: 'charged', name: 'Charged heavy', how: 'Hold R until it swings by itself.', where: 'iron' },
  { group: 'Attacks', id: 'sprintAttack', name: 'Running attack', how: 'Sprint (Shift) and press LMB.' },
  { group: 'Attacks', id: 'rollAttack', name: 'Rolling attack', how: 'LMB as a roll or backstep ends.' },
  { group: 'Attacks', id: 'airAttack', name: 'Jump attack', how: 'Jump (C), then LMB or R on the way down.', where: 'iron' },
  { group: 'Attacks', id: 'guardCounter', name: 'Guard counter', how: 'Block a blow (hold RMB), then press R at once.', where: 'melee' },
  { group: 'Defence', id: 'roll', name: 'Roll', how: 'Space while moving. You cannot be hit for the first part of it, so roll through the blow.', where: 'melee' },
  { group: 'Defence', id: 'backstep', name: 'Backstep', how: 'Space while standing still.' },
  { group: 'Defence', id: 'rolledThrough', name: 'Roll through a blow', how: 'Roll just as the swing reaches you.', where: 'melee' },
  { group: 'Defence', id: 'blocked', name: 'Block', how: 'Hold RMB facing the blow. It costs stamina; run out and your guard breaks.', where: 'melee' },
  { group: 'Defence', id: 'parried', name: 'Parry', how: 'F just before the blow lands.', where: 'melee' },
  { group: 'Critical hits', id: 'critical:critical', name: 'Down on its knee', how: 'Wear a big enemy down with heavy, charged and jump attacks. When it kneels, press LMB in front of it.', where: 'iron' },
  { group: 'Critical hits', id: 'critical:riposte', name: 'Riposte', how: 'Parry, then LMB while it reels.', where: 'melee' },
  { group: 'Critical hits', id: 'critical:backstab', name: 'Backstab', how: 'LMB close behind an enemy that has not turned.', where: 'dummy' },
  { group: 'Getting about', id: 'climb', name: 'Rock Climb', how: 'At the chalk-marked wall west of the ring: E to grip, W/S climb, A/D traverse. Space drops.' },
  { group: 'Getting about', id: 'ledgeHang', name: 'Ledge Grip', how: 'Climb to a lip, then A/D to shimmy; W or C pulls you onto the shelf. Watch your stamina.' },
  { group: 'Getting about', id: 'grappleAnchor', name: 'Anchor Grapple', how: 'Aim at a brass ring on the practice wall and press E. Your carried grappling hook pulls you up.' },
  { group: 'Getting about', id: 'glide', name: 'Travel Glider', how: 'Jump off the high shelf and hold C while falling. A/D steers, S brakes; release C to fold.' },
  { group: 'Getting about', id: 'hookYank', name: 'Hook Yank', how: 'Grappling hook (key 4) at a small foe: it is pulled off its feet to you.', where: 'dummy' },
  { group: 'Getting about', id: 'hookZip', name: 'Hook Zip', how: 'Grappling hook at a big foe: you fly in and arrive cutting.', where: 'iron' },
  { group: 'World', id: 'impact:wall', name: 'Into the wall', how: 'Drive a small foe into a wall with a charged heavy, a running attack or a jump attack.', where: 'world' },
  { group: 'World', id: 'impact:fence', name: 'Through the fence', how: 'The same, at the fence (north).', where: 'world' },
  { group: 'World', id: 'impact:brazier', name: 'Into the fire', how: 'The same, at a brazier.', where: 'world' },
  { group: 'World', id: 'impact:water', name: 'Into the water', how: 'The same, at the pool (south-east).', where: 'world' },
  { group: 'World', id: 'impact:ledge', name: 'Off the edge', how: 'The same, off the high ground (north-west).', where: 'world' },
];

export const MOVE_IDS = new Set(MOVE_LIST.map((m) => m.id));

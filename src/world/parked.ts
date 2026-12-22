/**
 * Systems kept for the quest and NPC rework but switched off until it needs
 * them. They work on their own; what they lost was the old cast. Turn one on
 * here once there are people to go with it.
 */
export const PARKED: Record<'raids' | 'encounters' | 'caravans' | 'roadEvents' | 'festivals' | 'wayfolk', boolean> = {
  /** night raids on Elder Glen and the road stops (raid/raids.ts) */
  raids: false,
  /** walkers, wolves and ambushes along the roads (world/encounters.ts) */
  encounters: false,
  /** merchant wagons on their rounds (world/caravans.ts) */
  caravans: false,
  /** broken wagons, robberies, lost children (world/roadLife/events.ts) */
  roadEvents: false,
  /** the festivals' grounds and contests (world/festivals.ts); the calendar itself is on */
  festivals: false,
  /** the unnamed people drawn at wayside sites and field camps */
  wayfolk: false,
};

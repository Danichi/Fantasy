import type * as THREE from 'three';

/** Semantic joints shared by the Mixamo combat rig and the UE townsfolk rig. */
export const HUMANOID_ALIASES: Record<string, string[]> = {
  Hips: ['Hips', 'Pelvis', 'pelvis'],
  Spine: ['Spine', 'spine_01', 'Spine01'],
  Spine1: ['Spine1', 'spine_02', 'Spine02', 'Chest'],
  Spine2: ['Spine2', 'spine_03', 'Spine03', 'UpperChest'],
  Neck: ['Neck', 'neck_01'], Head: ['Head', 'head'],
};
for (const [side, suffix] of [['Left', 'l'], ['Right', 'r']]) {
  const dot = suffix.toUpperCase();
  for (const [joint, names] of Object.entries({
    Shoulder: [`clavicle_${suffix}`, `Shoulder.${dot}`],
    Arm: [`upperarm_${suffix}`, `UpperArm.${dot}`, `Arm.${dot}`],
    ForeArm: [`lowerarm_${suffix}`, `forearm_${suffix}`, `LowerArm.${dot}`, `ForeArm.${dot}`],
    Hand: [`hand_${suffix}`, `Hand.${dot}`],
    UpLeg: [`thigh_${suffix}`, `UpperLeg.${dot}`, `Thigh.${dot}`],
    Leg: [`calf_${suffix}`, `LowerLeg.${dot}`, `Shin.${dot}`],
    Foot: [`foot_${suffix}`, `Foot.${dot}`],
    ToeBase: [`ball_${suffix}`, `Toes.${dot}`, `Toe.${dot}`],
  })) HUMANOID_ALIASES[side + joint] = [side + joint, ...names];
  for (const finger of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
    for (let i = 1; i <= 3; i++) {
      const name = `${side}Hand${finger}${i}`;
      HUMANOID_ALIASES[name] = [name, `${finger.toLowerCase()}_0${i}_${suffix}`];
    }
  }
}

export const boneKey = (name: string) => name.replace(/^mixamorig\d*[:_]?/i, '').replace(/[^a-z0-9]/gi, '').toLowerCase();

/** Preserve dots inside bone names; also accept Three's .bones[Name] binding. */
export function trackBoneName(track: string) {
  const indexed = track.match(/\.bones\[([^\]]+)\]/);
  if (indexed) return indexed[1];
  return track.slice(0, track.lastIndexOf('.')).split('/').pop()!;
}

export function resolveHumanoidBone(bones: ReadonlyMap<string, THREE.Bone>, semantic: string) {
  const direct = bones.get(semantic);
  if (direct) return direct;
  const keys = new Set((HUMANOID_ALIASES[semantic] ?? [semantic]).map(boneKey));
  for (const [name, bone] of bones) if (keys.has(boneKey(name))) return bone;
  return undefined;
}

/** Include each leg's helper/twist/toe descendants, but never the spine. */
export function lowerBodyMask(bones: ReadonlyMap<string, THREE.Bone>) {
  const lower = new Set<string>(['root']);
  const hips = resolveHumanoidBone(bones, 'Hips');
  if (hips) lower.add(boneKey(hips.name));
  for (const side of ['Left', 'Right']) {
    const leg = resolveHumanoidBone(bones, side + 'UpLeg');
    leg?.traverse((node) => { if ((node as THREE.Bone).isBone) lower.add(boneKey(node.name)); });
  }
  // Semantic aliases also cover clips using a different prefix from the model.
  for (const [semantic, aliases] of Object.entries(HUMANOID_ALIASES)) {
    if (semantic === 'Hips' || /^(Left|Right)(UpLeg|Leg|Foot|ToeBase)$/.test(semantic)) {
      for (const alias of aliases) lower.add(boneKey(alias));
    }
  }
  return (track: string) => lower.has(boneKey(trackBoneName(track)));
}

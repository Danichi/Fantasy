import { RigSpec } from '../kit/body';

// The scanned wolf's skeleton, standing square: 35 joints, named as Old Greyjaw's
// simpler one is, plus what makes the difference in motion: a second joint in the
// loins and in the neck, shoulder blades, ear tips, a fifth tail joint. Written by
// tools/rig-wolf (the mesh is bound to these exact places: do not edit by hand).
// +Z forward, +X left, soles on y = 0, metres.

export const SCAN_RIG = new RigSpec([
  { name: 'pelvis', at: [0.0, 0.7014, -0.3696] },
  { name: 'spine', parent: 'pelvis', at: [0.0, 0.741, -0.176] },
  { name: 'spine2', parent: 'spine', at: [0.0, 0.7498, 0.0] },
  { name: 'chest', parent: 'spine2', at: [0.0, 0.7542, 0.176] },
  { name: 'neck', parent: 'chest', at: [0.0, 0.7366, 0.3696] },
  { name: 'neck2', parent: 'neck', at: [0.0, 0.7728, 0.5341] },
  { name: 'head', parent: 'neck2', at: [0.0, 0.8238, 0.7041] },
  { name: 'jaw', parent: 'head', at: [0.0, 0.7322, 0.7871] },
  { name: 'earL', parent: 'head', at: [0.095, 0.9059, 0.7239] },
  { name: 'earL2', parent: 'earL', at: [0.11, 0.9574, 0.7304] },
  { name: 'earR', parent: 'head', at: [-0.095, 0.9059, 0.7239] },
  { name: 'earR2', parent: 'earR', at: [-0.11, 0.9574, 0.7304] },
  { name: 'tail1', parent: 'pelvis', at: [0.0, 0.7304, -0.462] },
  { name: 'tail2', parent: 'tail1', at: [0.0, 0.638, -0.5456] },
  { name: 'tail3', parent: 'tail2', at: [0.0, 0.5254, -0.638] },
  { name: 'tail4', parent: 'tail3', at: [0.0, 0.4259, -0.7216] },
  { name: 'tail5', parent: 'tail4', at: [0.0, 0.3335, -0.792] },
  { name: 'fLb', parent: 'chest', at: [0.0484, 0.8246, 0.3036] },
  { name: 'fLs', parent: 'fLb', at: [0.0862, 0.6354, 0.4136] },
  { name: 'fLe', parent: 'fLs', at: [0.0774, 0.5104, 0.2816] },
  { name: 'fLw', parent: 'fLe', at: [0.0774, 0.1872, 0.2816] },
  { name: 'fLt', parent: 'fLw', at: [0.0774, 0.054, 0.3216] },
  { name: 'hLh', parent: 'pelvis', at: [0.0748, 0.7014, -0.352] },
  { name: 'hLk', parent: 'hLh', at: [0.081, 0.4893, -0.2089] },
  { name: 'hLa', parent: 'hLk', at: [0.081, 0.278, -0.4607] },
  { name: 'hLt', parent: 'hLa', at: [0.081, 0.0446, -0.4206] },
  { name: 'fRb', parent: 'chest', at: [-0.0484, 0.8246, 0.3036] },
  { name: 'fRs', parent: 'fRb', at: [-0.0862, 0.6354, 0.4136] },
  { name: 'fRe', parent: 'fRs', at: [-0.0774, 0.5104, 0.2816] },
  { name: 'fRw', parent: 'fRe', at: [-0.0774, 0.1872, 0.2816] },
  { name: 'fRt', parent: 'fRw', at: [-0.0774, 0.054, 0.3216] },
  { name: 'hRh', parent: 'pelvis', at: [-0.0748, 0.7014, -0.352] },
  { name: 'hRk', parent: 'hRh', at: [-0.081, 0.4893, -0.2089] },
  { name: 'hRa', parent: 'hRk', at: [-0.081, 0.278, -0.4607] },
  { name: 'hRt', parent: 'hRa', at: [-0.081, 0.0446, -0.4206] },
]);

/** Where its eyes are (left, right), for the looks that light them. */
export const SCAN_EYES: [number, number, number][] = [[0.0645, 0.8286, 0.8511], [-0.0573, 0.8296, 0.854]];

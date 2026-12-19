// IDs 3–6 and 8–13 belong to hedges and geological batches.
export const species = {
  0: { name: 'Oak', foliage: 0x527038, bark: 0x674935, height: 17 },
  1: { name: 'Beech', foliage: 0x72943d, bark: 0x867d6b, height: 19 },
  2: { name: 'Silver birch', foliage: 0x86a653, bark: 0xdad3bd, height: 14 },
  7: { name: 'Pine', foliage: 0x385d41, bark: 0x814e32, height: 16 },
  14: { name: 'Alder', foliage: 0x426935, bark: 0x534637, height: 13 },
  15: { name: 'Willow', foliage: 0x80954d, bark: 0x60513b, height: 12 },
  16: { name: 'Spruce', foliage: 0x2b5146, bark: 0x51392b, height: 22 },
  17: { name: 'Apple', foliage: 0x608035, bark: 0x594133, height: 6 },
  18: { name: 'Pear', foliage: 0x56783a, bark: 0x75614a, height: 7 },
} as const;
export type Species = keyof typeof species;
export const kinds = Object.keys(species).map(Number) as Species[];
export function stature(n: number) {
  return n < 0.18 ? 0.22 + n * 1.8 : n < 0.95 ? 0.57 + (n - 0.18) * 0.81 : 1.2 + (n - 0.95) * 6;
}

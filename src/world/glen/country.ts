// Metric coordinates shared by the terrain worker, the foliage pass and the road survey.
import { ROAD_SPECS } from '../roadData';
import { valleyRiver } from './layout.js';
const { abs, sin, cos, exp, max, min } = Math;
export const eastRoad = ROAD_SPECS.find((s) => s.id === 'kings')!.pts;
export const bounds = { x: -768, z: -768, w: 3456, h: 1408 };
export function inCountry(x: number, z: number) {
  return x >= -768 && x < 2688 && z >= -768 && z < 640;
}
export function ease(a: number, b: number, x: number) {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
const bell = (t: number) => exp(-t * t);
export function roadZ(x: number) {
  let i = 1;
  while (i < eastRoad.length - 1 && x > eastRoad[i][0]) i++;
  const [a, b] = eastRoad[i - 1],
    [c, d] = eastRoad[i];
  return b + ((d - b) * (x - a)) / (c - a);
}
// Beyond the village banks the river describes longer bends, without moving the stone span.
export function channel(z: number) {
  const t = ease(0, 97, max(-145 - z, z - 184));
  const course = 110 + 34 * sin(z * 0.018) + 21 * sin(0.034 * z + 1) + 27 * cos(0.009 * z);
  return valleyRiver(z) * (1 - t) + course * t;
}
export function bankWidth(z: number) {
  const t = ease(0, 110, max(-145 - z, z - 184));
  return (10.8 + 1.5 * cos(z * 0.067)) * (1 - t) + (17 + 4 * sin(0.045 * z) + 2 * sin(0.076 * z)) * t;
}
// The natural saddles are wider than the road. The mill ford and inn yard stay level.
export function crown(x: number) {
  x += (1556 - x) * ease(64, 27, abs(x - 1556));
  return (
    6 +
    9 * bell((x - 330) / 104) +
    3 * bell((x - 480) / 100) -
    4.35 * bell((x - 819) / 85) +
    12 * bell((x - 1165) / 107) +
    33 * bell((x - 1810) / 170) +
    35 * bell((x - 2226) / 164) -
    4.5 * ease(2250, 2540, x)
  );
}
export function countryBase(x: number, z: number, h: number) {
  if (!inCountry(x, z)) return h;
  const border = ease(0, 155, min(x + 768, 2688 - x, z + 768, 640 - z));
  const dz = z - roadZ(x),
    d = abs(dz);
  // Long transverse folds, interlocking grassy spurs, glacial benches and a limestone scarp.
  const folds =
    sin(0.016 * x + 0.011 * z + 1.3 * sin(0.018 * z)) + cos(0.029 * z - 0.013 * x) + 0.38 * sin(0.049 * z + 0.056 * x);
  const swell = 19 + 10 * folds + 13 * cos(0.011 * x - 0.007 * z) + 9 * sin(0.024 * x + 0.006 * z);
  const crag = -z - 255 - 38 * cos(0.014 * x) - 15 * sin(0.038 * x + 0.01 * z);
  const scarp = ease(-10, 11, crag) * ease(180, 36, crag) * (bell((x - 334) / 121) + 0.87 * bell((x + 305) / 168));
  let upland = 6 + Math.max(1, swell) * ease(65, 302, d) + 37 * scarp + 25 * bell((z - 320 - 43 * sin(0.012 * x)) / 112);
  const keep =
    ease(40, 105, Math.hypot(x, z + 318)) *
    ease(44, 92, Math.hypot(x + 180, z + 262)) *
    ease(82, 165, Math.hypot(x + 340, z - 330));
  const w = border * keep * ease(2620, 2440, x) * ease(0, 1, 1 - ease(2000, 2600, x) * ease(80, 285, dz));
  let y = h + w * (upland + h * 0.26 - h);
  // The road crests at Gull Ridge so the first view of the harbour is from above.
  if (x > 154 && x < 2560) {
    const track = ease(154, 240, x) * ease(2570, 2558, x) * ease(174, 55, d);
    const apron = max(bell((x - 640) / 95), bell((x - 1385) / 63), bell((x - 1556) / 28), bell((x - 2230) / 42));
    const grade =
      crown(x) * (1 - ease(2470, 2540, x)) + 1.5 * ease(2470, 2540, x) + ease(7, 110, d) * (5 * folds + 4) * (1 - apron);
    y += (grade - y) * track;
  }
  // A wide alluvial basin lets the beck fan out into Lantern Mere.
  const basin = ease(190, 67, Math.hypot(x - 940, z - 350));
  return y + (3.7 + folds * 0.59 - y) * basin;
}
export function riverBed(x: number, z: number, h: number) {
  if (z < -702 || z > 600 || x < -70 || x > 252) return h;
  const shore = abs(x - channel(z)) - bankWidth(z);
  const fade = ease(-702, -576, z) * ease(600, 485, z);
  const gravel = sin(0.56 * x + 0.16 * z) * 0.16 + sin(0.09 * x + 0.22 * z) * 0.42;
  const bank = shore + gravel;
  const contour = -2.8 + ease(-10, 2, bank) * 3.44 + max(0, bank) * 0.245;
  const shaped = contour + (max(0.87, h) - contour) * ease(1, 70, bank);
  return h + (shaped - h) * fade;
}

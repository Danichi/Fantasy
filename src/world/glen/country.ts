import { erodedRise } from '../landscape/geology';
// Metric coordinates shared by the terrain worker, the foliage pass and the road survey.
import { ROAD_SPECS } from '../roadData';
import { valleyRiver } from './layout.js';
const { abs, sin, cos, exp, max, min } = Math;
export const eastRoad = ROAD_SPECS.find((s) => s.id === 'kings')!.pts;
/** Where the King's Road hands over to the coast road and turns away north: roadZ means nothing east of here. */
export const ROAD_END = eastRoad[eastRoad.length - 1][0];
export const bounds = { x: -768, z: -768, w: 3456, h: 1408 };
const inGlen = (x: number, z: number) => x >= -768 && x < 2688 && z >= -768 && z < 640;
/** The Drowned Coast and the hills behind it (world/coast), on the same ground, grass and trees. The two overlap. */
export const coastBounds = { x: 2048, z: -2048, w: 1728, h: 2688 };
export const inCoast = (x: number, z: number) => x >= 2048 && x < 3776 && z >= -2048 && z < 640;
export function inCountry(x: number, z: number) {
  return inGlen(x, z) || inCoast(x, z);
}
/** A box round both, for surveys laid out on one grid. */
export const lands = { x: -768, z: -2048, w: 4544, h: 2688 };
/** Metres inside the edge of the country, where it hands over to the older ground. */
export const countryEdge = (x: number, z: number) =>
  max(min(x + 768, 2688 - x, z + 768, 640 - z), min(x - 2048, 3776 - x, z + 2048, 640 - z));
/**
 * Both painted maps share one sheet: the Glen above, a metre to the texel, and
 * the coast below it lying on its side. West of the seam the Glen's half is read.
 */
export const sheet = { w: 3456, h: 3136, seam: 2560 };
export const onGlenSheet = (x: number, z: number) => x < sheet.seam && z >= -768;
/** Texel of a point on the sheet. */
export const sheetIndex = (x: number, z: number) =>
  onGlenSheet(x, z) ? Math.floor(x + 768) + sheet.w * Math.floor(z + 768) : Math.floor(z + 2048) + sheet.w * (1408 + Math.floor(x - 2048));
export const sheetGL = `
bool onGlen(vec2 p){return p.x<2560.&&p.y>=-768.;}
vec2 landUV(vec2 p){return onGlen(p)?(p+768.)/vec2(3456.,3136.):vec2(p.y+2048.,p.x-640.)/vec2(3456.,3136.);}
float landEdge(vec2 p){
 return max(min(min(p.x+768.,2688.-p.x),min(p.y+768.,640.-p.y)),min(min(p.x-2048.,3776.-p.x),min(p.y+2048.,640.-p.y)));
}
`;
/** Where the turf is wind-dried and golden: the coast road's country, but not the wet wood behind it. */
export const coastTintGL = `
float sere(vec2 p){
 float wood=1.-smoothstep(.78,1.3,length((p-vec2(2284.,-986.))/vec2(232.,215.)));
 return smoothstep(2330.,2590.,p.x+.16*(p.y+300.)*step(p.y,-300.)*-1.)*(1.-wood);
}
`;
export function ease(a: number, b: number, x: number) {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
const bell = (t: number) => exp(-t * t);
export function roadZ(x: number) {
  let i = 1;
  let hi = eastRoad.length - 1;
  while (i < hi) {
    const mid = (i + hi) >> 1;
    if (eastRoad[mid][0] < x) i = mid + 1;
    else hi = mid;
  }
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
  // Flat stone abutments above the river, level coach yard, then two gentle climbs.
  return (
    6 +
    8 * bell((x - 361) / 158) +
    7.6 * ease(480, 710, x) -
    5.8 * ease(945, 1240, x) +
    3.6 * ease(1440, 1520, x) +
    28 * ease(1590, 1820, x) -
    9 * ease(1820, 1950, x) +
    18 * ease(1950, 2180, x) -
    46.9 * ease(2220, 2540, x)
  );
}
export function countryBase(x: number, z: number, h: number) {
  if (!inGlen(x, z)) return h;
  const border = ease(0, 155, min(x + 768, 2688 - x, z + 768, 640 - z));
  const dz = z - roadZ(x),
    d = abs(dz);
  // Long transverse folds, interlocking grassy spurs, glacial benches and a limestone scarp.
  const folds =
    sin(0.016 * x + 0.011 * z + 1.3 * sin(0.018 * z)) + cos(0.029 * z - 0.013 * x) + 0.38 * sin(0.049 * z + 0.056 * x);
  const swell = 19 + 10 * folds + 13 * cos(0.011 * x - 0.007 * z) + 9 * sin(0.024 * x + 0.006 * z);
  const crag = -z - 255 - 38 * cos(0.014 * x) - 15 * sin(0.038 * x + 0.01 * z);
  const scarp = ease(-10, 11, crag) * ease(180, 36, crag) * (bell((x - 334) / 121) + 0.87 * bell((x + 305) / 168));
  const upland = 6 + Math.max(1, swell) * ease(65, 302, d) + 37 * scarp + 25 * bell((z - 320 - 43 * sin(0.012 * x)) / 112);
  const keep =
    ease(40, 105, Math.hypot(x, z + 318)) *
    ease(44, 92, Math.hypot(x + 180, z + 262));
  const w = border * keep * ease(2620, 2440, x) * ease(0, 1, 1 - ease(2000, 2600, x) * ease(80, 285, dz));
  let y = h + w * (upland + h * 0.26 - h);
  // The road crests at Gull Ridge so the first view of the harbour is from above.
  if (x > 154 && x < 2560) {
    const track = ease(154, 238, x) * ease(2560, 2540, x) * ease(180, 42, d);
    const yards = max(bell((x - 642) / 100), bell((x - 1380) / 82), bell((x - 1556) / 37), bell((x - 820) / 76));
    const shoulder = ease(9, 90, d) * (6 * folds + 3) * (1 - yards);
    const crownHeight = 0.104 * (1 - ease(0, 5, d)) * (1 - yards);
    y += (crown(x) + shoulder + crownHeight - y) * track;
  }
  // Broken shoulders and hanging valleys. Each hill mass sits inside a bend,
  // with a level bench left for the full carriageway plus its drainage.
  if (x > 180 && x < 2530) {
    const spur = (a: number, b: number, w: number, l: number) => bell((x - a) / w) * bell((z - b) / l);
    const relief =
      45 * spur(424, 36, 75, 73) +
      98 * spur(988, -57, 146, 125) +
      67 * spur(1060, 86, 90, 87) +
      53 * spur(1158, 304, 105, 74) +
      66 * spur(1752, 157, 100, 106) +
      88 * spur(2010, 40, 120, 112) +
      29 * spur(2320, 174, 60, 66) +
      37 * spur(2114, 389, 133, 87);
    const ridge = sin(0.063 * x + 0.058 * z) + 0.64 * cos(0.128 * x - 0.09 * z) + 0.27 * sin(0.21 * z + 0.19 * x);
    const cut = ease(12, 48, d + 3 * ridge) * 0.42 + ease(26, 112, d) * 0.58;
    y += erodedRise(x,z,relief) * cut * ease(0, 76, min(x - 180, 2530 - x)) * (1 + 0.04 * ridge) * (1 - 0.79 * spur(1072, 46, 36, 33));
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

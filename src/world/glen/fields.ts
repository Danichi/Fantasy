import { fieldMap } from '../../render/grassSnow';
import { fieldAt, inset, makeField, sow, villageFields } from './cropland';
export { fieldMap };
import { landAt } from './environment';
import { canopy } from './woods';
import { COAST_ROAD } from '../port/coast';
import { paintCoast } from '../coast/figures';
import { tread, woodland, cover } from './woodlot';
import { deadwoodAt, woodAt } from './woods';
import { CRYPT_AT, campShelves, GRAVEWOOD_GL, greyBeck, meadowAt, orcPaths } from './glenlands';
import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { ROAD_SPECS, ROAD_HALF } from '../roadData';
import { TRAILS, WATERCOURSES, channelHalf } from '../landscape/layout';
import { bounds as b, coastBounds as c2, onGlenSheet, sheet, sheetGL, coastTintGL, sheetIndex, roadZ, channel, bankWidth, ROAD_END } from './country';

export type Point = [number, number];
type Plot = { edge: Point[]; grain: boolean; tone: number; orchard: boolean };
// Slightly bowed shared boundaries follow the contours. Leave stock lanes between holdings.
function holdings() {
  const plots: Plot[] = [],
    r = mulberry32(80172);
  function belt(from: number, to: number, side: number, rows: number, offset: number, depth: number) {
    let x = from,
      phase = r() * 6;
    const knot = (u: number, j: number) =>
      [
        u + j * (Math.sin(u * 0.026) * 10 + 6) * Math.min(1, (to - u) / 46),
        roadZ(u) + side * (offset + depth * j + 11 * Math.sin(0.032 * u + phase + j * 0.6) + 3 * Math.cos(0.09 * u)),
      ] as Point;
    while (to - x > 36) {
      const end = Math.min(to, x + 52 + 58 * r());
      for (let j = 0; j < rows; j++) {
        if (r() < 0.11) continue;
        let edge: Point[] = [];
        for (let i = 0; i <= 9; i++) edge.push(knot(x + ((end - x) * i) / 9, j));
        for (let i = 9; i >= 0; i--) edge.push(knot(x + ((end - x) * i) / 9, j + 1));
        const orchard = j === 0 && r() < 0.17;
        plots.push({ edge, orchard, grain: !orchard && r() < 0.47, tone: 0.23 + r() * 0.68 });
      }
      x = end;
    }
  }
  belt(-602, -204, 1, 2, 20, 67);
  belt(-571, -196, -1, 2, 24, 78);
  belt(207, 744, 1, 3, 25, 61);
  belt(346, 757, -1, 2, 18, 67);
  // Close southern crofts visible from the overlook.
  plots.push({
    edge: [
      [-185, 201],
      [-81, 187],
      [-39, 208],
      [-46, 229],
      [-124, 226],
      [-184, 238],
    ],
    grain: true,
    tone: 0.56,
    orchard: false,
  });
  // In-bye land on the level ground north and east of the village.
  const inbye: [edge: [number, number][], grain: boolean, tone: number][] = [
    [[[-176, -195], [-124, -198], [-121, -153], [-173, -149]], false, 0.44],
    [[[-97, -197], [-44, -194], [-42, -152], [-94, -149]], true, 0.66],
    [[[184, -137], [237, -134], [239, -92], [186, -89]], false, 0.31],
    [[[264, -117], [318, -113], [316, -71], [262, -69]], true, 0.57],
    [[[183, -77], [239, -75], [236, -32], [185, -30]], false, 0.72],
  ];
  for (const [edge, grain, tone] of inbye) plots.push({ edge, grain, tone, orchard: false });
  // Nobody ploughs a wood, a stream bed or the steep side of the Downs. Filter
  // after the rolls so the holdings elsewhere keep their shapes.
  return plots.filter(({ edge }) => {
    for (const [x, z] of edge) {
      if (deadwoodAt(x, z) > 0 || woodAt(x, z) > 0.2 || meadowAt(x, z) > 0) return false;
      if (x < -300 && x > -470 && greyBeck.some((k) => Math.hypot(k[0] - x, k[1] - z) < 24)) return false;
    }
    return true;
  }).map((plot) => (plot.edge.some(([x]) => x < -430) ? { ...plot, grain: false } : plot));
}
/** Burnt ground on the north field: a byre, a rick, a cart; the trodden rings round the ricks that stand. */
const scorched = [[-33, -161, 8.5], [-29, -193, 5], [-6.6, -157, 5], [-15, -188, 3.4], [-26, -179, 3.4], [-14, -171, 3.4]] as const;
export const plots = holdings();
/** Grain plots too steep to plough, put down to grass once the hedges are planted. */
const fallow = plots.filter((p) => p.grain && !sow(p.edge, p.tone));
export const surveyMap = { value: null as T.DataTexture | null };
function bakeSurvey() {
  if (surveyMap.value) return;
  const columns = sheet.w / 8,
    rows = sheet.h / 8;
  const data = new Uint8ClampedArray(columns * rows * 4);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      // The coast's half lies on its side below the Glen's.
      const x = j < 176 ? i * 8 - 764 : (j - 176) * 8 + 2052,
        z = j < 176 ? j * 8 - 764 : i * 8 - 2044;
      if (z > 640) continue;
      const cell = landAt(x, z);
      const k = 4 * (j * columns + i);
      data[k] = 255 * cell.moisture;
      data[k + 1] = 255 * cell.retention;
      data[k + 2] = 255 * cell.erosion;
      data[k + 3] = (255 * (cell.shore + 16)) / 32;
    }
  const t = new T.DataTexture(new Uint8Array(data.buffer), columns, rows);
  t.minFilter = t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  surveyMap.value = t;
}
export const fieldTime = { value: 0 };
let pixels: Uint8ClampedArray;
// Wet ground must stay clear of blades even when the casting tree is removed.
// Preserve the separate channel mask before tree and building shade is baked.
const channelMask = new Uint8Array(sheet.w * sheet.h);
export function fieldIndex(x: number, z: number) {
  return 4 * sheetIndex(x, z);
}
/** Every texel that shows a point: both halves of the sheet, where the two maps overlap. */
function texels(x: number, z: number) {
  const out: number[] = [];
  if (x >= b.x && x < b.x + b.w && z >= b.z && z < b.z + b.h) out.push(4 * (Math.floor(x - b.x) + sheet.w * Math.floor(z - b.z)));
  if (x >= c2.x && x < c2.x + c2.w && z >= c2.z && z < c2.z + c2.h) out.push(4 * (Math.floor(z - c2.z) + sheet.w * (b.h + Math.floor(x - c2.x))));
  return out;
}
export const grainAt = (i: number) => pixels[i] > 143;
export const roadMask = (i: number) => pixels[i + 2] / 255;
export function prepareFields() {
  const c = document.createElement('canvas');
  c.width = sheet.w;
  c.height = sheet.h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#001600';
  g.fillRect(0, 0, c.width, c.height);
  // Once for each half of the sheet; the coast's lies on its side.
  for (const half of [0, 1]) {
  g.save();
  g.beginPath();
  if (half) g.rect(0, b.h, c2.h, c2.w);
  else g.rect(0, 0, b.w, b.h);
  g.clip();
  if (half) g.setTransform(0, 1, 1, 0, -c2.z, b.h - c2.x);
  else g.translate(-b.x, -b.z);
  g.lineCap = g.lineJoin = 'round';
  function path(line: readonly (readonly number[])[]) {
    g.beginPath();
    for (const [x, z] of line) g.lineTo(x, z);
  }
  for (const p of plots) {
    path(p.edge);
    g.closePath();
    g.fillStyle = 'rgb(' + (p.grain ? 235 : 16) + ',' + Math.floor(p.tone * 255) + ',0)';
    g.fill();
    g.strokeStyle = '#042100';
    g.lineWidth = 3;
    g.stroke();
  }
  // The blue channel reserves roads and water from roots, including bends and landings.
  for (const t of TRAILS) {
    path(t.points);
    g.strokeStyle = '#0019c5';
    g.lineWidth = 3;
    g.stroke();
  }
  // Paths beaten by the warbands, and the ground they live on.
  for (const line of orcPaths) {
    path(line);
    g.strokeStyle = '#0019b4';
    g.lineWidth = 2.6;
    g.stroke();
  }
  // (and what the raiders have burnt: glen/orcRaids.ts)
  const court = [CRYPT_AT[0], CRYPT_AT[1] + 28, 19] as const;
  for (const [x, z, r] of [...campShelves.map((c) => [c.x, c.z, c.r * 0.82] as const), court, ...scorched]) {
    const worn = g.createRadialGradient(x, z, r * 0.45, x, z, r);
    worn.addColorStop(0, 'rgba(0,25,188,1)');
    worn.addColorStop(1, 'rgba(0,25,188,0)');
    g.fillStyle = worn;
    g.fillRect(x - r, z - r, 2 * r, 2 * r);
  }
  if (half) paintCoast(g);
  // Paint the carriageway last so the shoulders of side streets never cut across it.
  for (const r of [...ROAD_SPECS].sort((a, b) => Number(a.id === 'kings') - Number(b.id === 'kings'))) {
    path(r.pts);
    for (const [pad, weight] of [
      [1.7, 58],
      [0.76, 139],
      [0, 255],
    ]) {
      g.strokeStyle = 'rgb(0,23,' + weight + ')';
      g.lineWidth = 2 * ((r.id === 'kings' ? 4.25 : ROAD_HALF[r.kind]) + pad);
      g.stroke();
    }
  }
  // Hard standing for wagons and stock, outside the through lanes.
  g.fillStyle = '#001bea';
  for (const [x, z, w, h] of [
    [1381, 103, 37, 15],
    [754, 102, 18, 14],
    [304, 79.3, 8.6, 8.7],
    [609, 90, 15, 7],
    [631, 89, 8, 8],
    [1358, 92, 13, 7],
    [642, 78, 60, 24],
  ]) {
    g.beginPath();
    g.ellipse(x, z, w, h, 0, 0, 2 * Math.PI);
    g.fill();
  }
  g.restore();
  }
  pixels = g.getImageData(0, 0, sheet.w, sheet.h).data;
  // Store perpendicular distance in the unused tone channel under the main
  // road. This keeps wheel wear continuous on the curves and out of side lanes.
  for (let x = 177; x < ROAD_END; x++) {
    const middle = roadZ(x + 0.5),
      inv = 1 / Math.hypot(1, (roadZ(x + 1) - roadZ(x - 1)) * 0.5);
    for (let z = Math.floor(middle) - 10; z < middle + 11; z++) {
      const i = fieldIndex(x, z),
        lateral = (z + 0.5 - middle) * inv;
      if (Math.abs(lateral) < 5.8 && pixels[i + 2] > 20) pixels[i + 1] = 128 + lateral * 21;
    }
  }
  // The coast road turns through every quarter of the compass, so distance along
  // it is kept too: a rule running out and back every 32 m, under the unused crop channel.
  let run = 0;
  const seen = new Map<number, number>();
  for (let k = 1; k < COAST_ROAD.length; k++) {
    const [ax, az] = COAST_ROAD[k - 1], [bx, bz] = COAST_ROAD[k], ex = bx - ax, ez = bz - az, l = Math.hypot(ex, ez);
    const first = k === 1, last = k === COAST_ROAD.length - 1;
    for (let x = Math.floor(Math.min(ax, bx)) - 8; x < Math.max(ax, bx) + 8; x++)
      for (let z = Math.floor(Math.min(az, bz)) - 8; z < Math.max(az, bz) + 8; z++) {
        if (onGlenSheet(x, z) && x < ROAD_END) continue;
        const dx = x + 0.5 - ax, dz = z + 0.5 - az, t = (dx * ex + dz * ez) / (l * l);
        const u = Math.max(first ? -1 : 0, Math.min(last ? 1.2 : 1, t)), gap = Math.hypot(dx - ex * u, dz - ez * u);
        if (gap > 6.2) continue;
        for (const i of texels(x, z)) {
          if (pixels[i + 2] < 20 || gap >= (seen.get(i) ?? 9)) continue;
          seen.set(i, gap);
          const side = (dz * ex - dx * ez) / l < 0 ? -1 : 1, at = (run + u * l) % 64;
          pixels[i + 1] = 128 + side * gap * 21;
          pixels[i] = Math.round(3 * (at > 32 ? 64 - at : at));
        }
      }
    run += l;
  }
  // Keep the bank clear of planted crops while leaving natural riparian trees.
  for (let z = b.z; z < b.z + b.h; z++) {
    const cx = channel(z),
      w = bankWidth(z);
    for (let x = Math.floor(cx - w - 6); x < cx + w + 6; x++) {
      let i = fieldIndex(x, z);
      pixels[i] = 0;
      pixels[i + 1] = 17;
    }
  }
  channelMask.fill(0);
  const lines: [number, number, number][] = [];
  for (const stream of WATERCOURSES)
    for (let j = 1; j < stream.knots.length; j++) {
      const [x, z] = stream.knots[j - 1],
        [X, Z] = stream.knots[j];
      if (Math.min(x, X) > 2688 || Math.max(x, X) < -768) continue;
      const n = Math.ceil(Math.hypot(X - x, Z - z));
      for (let k = 0; k < n; k++)
        lines.push([x + ((X - x) * k) / n, z + ((Z - z) * k) / n, channelHalf(stream, z + ((Z - z) * k) / n) + 1]);
    }
  const inside = (x: number, z: number) => (x < b.x || z < b.z || z > 639 ? -1 : fieldIndex(x, z));
  function shade(x: number, z: number, r: number, s: number, water = false) {
    for (let j = Math.floor(z - r); j <= z + r; j++)
      for (let k = Math.floor(x - r); k <= x + r; k++) {
        const q = 1 - ((k + 0.5 - x) ** 2 + (j + 0.5 - z) ** 2) / (r * r);
        if (q > 0) for (const i of x < c2.x - r ? [inside(k, j)] : texels(k, j)) {
          if (i < 0) continue;
          pixels[i + 3] = Math.min(pixels[i + 3], 255 * (1 - s * q * q));
          if (water) {
            channelMask[i / 4] = Math.max(channelMask[i / 4], 255 * q * q);
            pixels[i] = 0;
            pixels[i + 1] = 22;
          }
        }
      }
  }
  for (const [x, z, w] of lines) shade(x, z, w, 0.95, true);
  return {
    shade,
    finish() {
      // What is really sown: the hedges and trees above were placed by the first survey.
      const repaint = (edge: Point[], crop: number) => {
        const f = makeField(edge, 'wheat', 0);
        for (let z = Math.floor(f.z0); z <= f.z1; z++) for (let x = Math.floor(f.x0); x <= f.x1; x++) {
          const i = fieldIndex(x, z);
          if (pixels[i + 2] < 90 && inset(f, x + .5, z + .5) > 0) pixels[i] = crop;
        }
      };
      for (const p of fallow) repaint(p.edge, 16);
      for (const p of plots) if (fieldAt(p.edge[0][0], p.edge[0][1], 1)?.crop === 'hay') repaint(p.edge, 16);
      for (const f of villageFields) repaint(f.edge, f.crop === 'hay' ? 16 : 235);
      for (let z = -142; z <= 80; z++) for (let x = 176; x < 310; x++) {
        const i = fieldIndex(x, z);
        const wear = tread(x + .5, z + .5) * (.9 + .1 * Math.cos(z * 1.91 + x * 2.5));
        pixels[i + 2] = Math.max(pixels[i + 2], Math.round(255 * wear));
        const canopy=cover(x+.5,z+.5);
        if(canopy>0) pixels[i+1]=Math.round(22+233*canopy);
        pixels[i + 3] = Math.min(pixels[i + 3], 255 - 75 * woodland(x + .5, z + .5) - 49*canopy);
      }
      // The district's woods share one canopy survey. Red stays empty under
      // trees, which is how the shaders tell closure from crop tone.
      for (let z = b.z; z < 640; z++) for (let x = b.x; x < 310; x++) {
        if (x >= 176 && z >= -142 && z <= 80) continue;
        const shut = cover(x + .5, z + .5);
        if (shut < .02) continue;
        const i = fieldIndex(x, z);
        if (pixels[i] > 143) continue;
        if (shut > .12) pixels[i] = 0;
        if (pixels[i] === 0) pixels[i + 1] = Math.round(22 + 233 * shut);
        pixels[i + 3] = Math.min(pixels[i + 3], 255 - 96 * shut);
      }
      // (and the coast's own wood)
      for (let z = -1250; z < -640; z++) for (let x = 2048; x < 2620; x++) {
        const shut = canopy(x + .5, z + .5);
        if (shut < .02) continue;
        for (const i of texels(x, z)) {
          if (pixels[i + 2] > 90) continue;
          pixels[i] = 0;
          pixels[i + 1] = Math.round(22 + 233 * shut);
          pixels[i + 3] = Math.min(pixels[i + 3], 255 - 96 * shut);
        }
      }
      const texture = new T.DataTexture(new Uint8Array(pixels.buffer), sheet.w, sheet.h);
      texture.magFilter = T.LinearFilter;
      texture.minFilter = T.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.onUpdate = () => { (texture.image as { data: unknown }).data = null; texture.onUpdate = null; }; // (the card has it now)
      texture.needsUpdate = true;
      fieldMap.value = texture;
      bakeSurvey();
    },
  };
}
// Field colour, furrows, trampled edges, wheel tracks and broad cloud shadows.
export const countryGL = `
 if(inland>0.){
 vec2 regional=landUV(vWPos.xz);
 vec2 m=vWPos.xz;
 vec4 land=textureLod(tCountry, regional, max(0., groundLod));
 vec4 survey=textureLod(tSurvey, regional, max(0., groundLod));
 drainage=survey.g;
 float dither=fineN.g-.5;
 // (under the coast road that channel holds distance along it instead)
 bool bend=m.x>2404.;
 float along=bend?land.r*85.:m.x;
 float wheat=smoothstep(.32,.71,land.r+.24*dither)*(bend?0.:1.);
 float gold=sere(m);
 float row=sin(m.y*4.5+2.*sin(m.x*.076)+1.5*sin(m.y*.08));
 float broad=textureLod(tNoise, m*.00094, max(0., groundLod - 2.06)).g;
 // Broad moving shade is now applied once, from reconstructed world position.
 float lush=clamp(.08+land.g*.45+patchN.g*.5+.37*dither,0.,1.);
 vec3 natural=mix(vec3(.074,.125,.038),vec3(.37,.418,.091),lush);
 natural=mix(natural,vec3(.52,.302,.073)*(.9+land.g*.43+.084*row),wheat);
 vec3 textureGrass=turfAt(m*.281, posDx.xz*(.281), posDy.xz*(.281));
 natural*=.64+.55*broad+.51*dither+min(1.,textureGrass.g*2.)*.72;
 natural*=1.+.2*sin(.32*m.x+1.12*sin(.12*m.y)+countryTime*-1.05)*(1.-smoothstep(50.,182.,dist));
 vec3 foot=earthAt(m*.255, posDx.xz*(.255), posDy.xz*(.255));
 float worn=land.b;
 float rut=(1.-smoothstep(.08,.21,abs(worn-.72)));
 vec3 road=vec3(.49,.328,.178)*(.62+foot.r*2.4+.37*dither-.17*rut);
 // Mid and distant grass retains directional streaks and gusts after the
 // silhouette geometry has become subpixel.
 float ridgeWind=sin(.44*m.y+.13*m.x+2.9*patchN.g+1.7*broad-countryTime*.91);
 float streaks=pastureNoise(vec2(m.x*.7,m.y*2.18+.69*ridgeWind));
 float ripple=pastureNoise(vec2(m.x*.21,m.y*.62+ridgeWind*.66));
 float coastal=smoothstep(1630.,2210.,m.x);
 vec3 meadow=mix(vec3(.112,.207,.031),vec3(.46,.55,.091),clamp(.23+land.g*.42+.32*patchN.g+.27*ridgeWind+.24*streaks,0.,1.));
 meadow=mix(meadow,meadow*vec3(1.,.91,1.52),coastal);
 meadow=mix(meadow,vec3(.254,.116,.225),coastal*(1.-.92*gold)*smoothstep(.62,.87,.67*ripple+.33*streaks)*.74);
 vec3 straw=mix(vec3(.40,.335,.085),vec3(.66,.53,.19),clamp(.2+.5*patchN.g+.3*ridgeWind+.25*streaks,0.,1.));
 meadow=mix(meadow,straw,gold*(.34+.42*broad+.2*sin(m.x*.043+1.7*sin(m.y*.031))));
 natural=mix(natural,natural*vec3(1.42,1.12,.72),gold*(.4+.5*broad)*(1.-wheat));
 meadow*=.44+.39*streaks+.44*ripple+.22*broad+.31*dither;
 natural=mix(natural,meadow,(1.-wheat)*smoothstep(9.,50.,dist)*.84);
 // Underfoot the short turf of the moor is as dark as the grass is at its roots, so no bald earth shows between.
 float roots=coastal*(1.-wheat)*(1.-.55*gold)*(1.-smoothstep(16.,52.,dist));
 natural=mix(natural,mix(vec3(.052,.108,.052),vec3(.128,.205,.075),clamp(textureGrass.g*2.6+.5*dither,0.,1.)),roots*.8);
 // Both teams follow the bend, but each wheel path wanders a little.
 float side=(land.g*255.-128.)/21.;
 float meander=.13*sin(.167*along+2.4*patchN.g)+.066*sin(.43*along+.75*side)+.08*dither;
 float centre=abs(side+meander);

 float hard=1.-smoothstep(.17,.48,abs(centre-3.94));
 // The albedo and tangent slopes share a packed map. Broken shell
 // accumulates on the crown and at the outer lip of each polished track.
 vec3 highway=vec3(.38,.274,.18);
 float bed=smoothstep(.17,.85,worn)*smoothstep(163.,207.,m.x);
 // (past a hundred paces the ruts and pebbles are finer than the picture)
 vec3 plain=vec3(.41,.33,.25)*(.80+.34*patchN.g+.3*dither);
 float close=1.-smoothstep(95.,150.,dist);
 if(bed>.001&&close>0.){
   vec4 gravel=READ(tAggregate, m*.278, .278);
   vec4 fines=READ(tAggregate, mat2(.626,-.28,.28,.626)*m, mat2(.626,-.28,.28,.626));
   float seam=abs(abs(centre-1.935)-1.031+.058*sin(.38*along+side));
   float track=abs(centre-1.935)-1.031;
   float crumbling=smoothstep(.2,.73,patchN.r*.55+gravel.b*.55+.1*dither);
   float rutLine=1.-smoothstep(.031,.117,seam);
   float crush=1.-smoothstep(.045,.41,seam);
   float roadNoise=pastureNoise(m*vec2(.36,.88));
   float drift=smoothstep(.42,.81,.53*roadNoise+.29*patchN.g+.18*fines.b);
   float fill=clamp(.56*drift+.58*hard+.39*(1.-smoothstep(.15,.6,centre))-.44*crush,.0,1.);
   float grit=(gravel.b-.35)*1.51+(fines.b-.35)*.8+(gravel.a-.25)*(.91+1.55*fill);
   grit+=.52*(fines.a-.26);
   float tone=.76+.46*roadNoise+.23*dither+.41*(patchN.g-.52)+grit-(.135*crush+.098*rutLine)*(.48+.79*crumbling);
   tone+=.068*sign(track)*crush*(1.-rutLine)-.14*fill*drift;
   // Worn clay and damp grit meet in an uneven lip outside the wheel line.
   tone*=1.-.16*hard*(.45+roadNoise);
   tone+=.074*sin(centre*37.+2.*gravel.a+sin(along*.88))*(crush+.23);
   highway=mix(vec3(.371,.275,.19),vec3(.5,.445,.373),fill)*clamp(tone,.22,2.5);
   highway=mix(highway,highway*vec3(.62,.58,.56),smoothstep(.58,.81,roadNoise+.23*dither)*crush*(.38+.58*uWet));
   roadGloss=bed*(.12+.81*uWet+.29*crush)*smoothstep(.18,.53,1.-roadNoise);
   gritNormal=bed*((gravel.rg-.5)*1.75+(fines.rg-.5)*.63)*mix(1.,.43,crush);
   // Ruts share the cart wheel gauge. Unequal lips drain into the verge.
   float lip=track+.056*sin(.38*along+side)+.056*(fines.a-.3)+.08*(roadNoise-.5);
   float groove=exp(-57.*lip*lip);
   float gutter=exp(-8.*(centre-4.18)*(centre-4.18));
   float gritDepth=clamp(.34+.48*gravel.b+.43*dither+.34*roadNoise,.18,1.);
   float trench=(groove+.74*gutter)*gritDepth;
   // Staggered pairs of worn horseshoe marks inside each team lane.
   float rowSide=centre-1.935;
   float hoofLane=abs(rowSide)-.53;
   float stride=along*1.36+.24*sin(along*.6)+sign(rowSide)*.24+sign(side)*.32;
   float jitter=fract(sin(floor(stride)*17.7+sign(side)*2.8)*236.43);
   vec2 hoof=vec2((fract(stride)-.5)*.735,hoofLane+.16*(jitter-.5));
   float arc=length(hoof*vec2(.8,1.));
   float printMask=(1.-smoothstep(.008,.021,abs(arc-.062)))*smoothstep(-.07,-.03,hoof.x)
     *smoothstep(.25,.68,jitter)*(1.-smoothstep(7.,17.,dist));
   float trapped=clamp(trench+.41*printMask,0.,1.);
   // Small changes in grade break a wet wheel line into separate pools.
   float runout=pastureNoise(vec2(.74*along,side*1.8)+.28*fines.rg);
   float level=.45*uWet+.19*survey.g+.29*trapped+.15*drift+.31*(runout-.5)-.19*gravel.a;
   float film=smoothstep(.675,.797,level)
     *smoothstep(.15,.81,uWet)*smoothstep(.98,.999,wn.y);
   poolFilm=max(poolFilm,film*bed);
   highway*=1.-.21*trench-.34*printMask-.24*film;
   highway=mix(highway,vec3(.11,.094,.076)+vec3(.045,.064,.082)*.92,film*.68);
   vec2 across=vec2(0.,1.);
   if(bend&&dist<60.){
     vec2 q=vec2(1.2,0.);
     across=vec2(textureLod(tCountry, landUV(m+q), max(0., groundLod)).g-textureLod(tCountry, landUV(m-q), max(0., groundLod)).g,textureLod(tCountry, landUV(m+q.yx), max(0., groundLod)).g-textureLod(tCountry, landUV(m-q.yx), max(0., groundLod)).g);
     across/=max(.001,length(across));
   }
   gritNormal+=across*sign(side)*(sign(rowSide)*lip*groove*4.7+(centre-4.18)*gutter*.58);
   gritNormal+=printMask*normalize(hoof+vec2(.0001))*.33;
 }
 road=mix(road,mix(plain,highway,bed>.001?close:0.),smoothstep(160.,214.,m.x));
 float fringe=smoothstep(.12,.8,worn+.33*dither+.39*(streaks-.5)+.31*(ripple-.5));
 float litter=(1.-smoothstep(.24,.74,land.a+.23*dither))*(1.-wheat);
 natural=mix(natural,vec3(.144,.095,.049)*(.43+1.8*foot.g+.62*streaks+.45*dither),litter*.86);
 // Signed shore distance is interpolated between survey centres. Break the
 // margin with stationary aggregate so the bank never moves with the wind.
 float bankDistance=survey.a*32.-16.;
 float shoreBlend=(1.-smoothstep(.45,5.6,bankDistance+2.6*dither+1.4*(broad-.5)))*(1.-wheat);
 float scoured=smoothstep(.14,.73,survey.b+.38*dither+.17*(broad-.5));
 float groundWet=clamp(.45*survey.r+uWet*(.36+.65*survey.g),0.,1.);
 if(shoreBlend+scoured>.005){
   vec4 chips=READ(tAggregate, mat2(.32,-.19,.19,.32)*m, mat2(.32,-.19,.19,.32));
   float gravelMix=smoothstep(.12,.69,scoured+.42*chips.a+.37*patchN.g+.23*dither);
   vec3 mud=mix(vec3(.38,.267,.154),vec3(.146,.118,.085),groundWet);
   if(dist<12. && shoreBlend>.06 && uWet<.91){
     float cracks=clayCracks(m*6.2+.12*chips.rg)*smoothstep(.16,.62,patchN.r+.26*dither)
        *(1.-smoothstep(4.,12.,dist))*(1.-smoothstep(.12,.91,uWet));
     mud*=1.-.48*cracks;
   }
   vec3 stones=mix(vec3(.27,.249,.203),vec3(.456,.343,.229),coastal);
   vec3 sediment=mix(mud,stones,gravelMix)*clamp(.39+1.18*chips.b+1.11*chips.a,.31,1.76);
   float weight=max(shoreBlend,scoured*.72)*(1.-smoothstep(.2,.65,worn));
   natural=mix(natural,sediment,weight);
   gritNormal+=weight*(chips.rg-.5)*1.38;
   roadGloss=max(roadGloss,weight*groundWet*.82);
 }
 natural*=1.-.15*groundWet*(1.-wheat);
 road*=1.-compression(m)*(.075+.18*uWet);
 natural=mix(natural,road,fringe);
 // (red under full blue is the White Stag: coast/figures.ts)
 cutChalk=bend?smoothstep(.52,.78,land.r+.12*dither)*smoothstep(.5,.8,worn):0.;
 // Sour black peat under the dead wood; pale waste round the quarry.
 float fen=1.-smoothstep(150.,214.,length((m-${GRAVEWOOD_GL})*vec2(.96,1.05))+38.*dither+30.*(broad-.5));
 if(fen>.004){
   vec3 peat=mix(vec3(.071,.053,.041),vec3(.168,.133,.079),patchN.r+.3*dither);
   natural=mix(natural,peat*(.55+.7*streaks+.4*dither+.5*foot.g),fen*.9*(1.-fringe*.6));
   natural=mix(natural,natural*vec3(.66,.67,.7),fen*fringe);
   roadGloss=max(roadGloss,fen*smoothstep(.6,.85,survey.r+.4*dither)*(.25+.5*uWet));
 }
 float chalk=1.-smoothstep(41.,68.,length(m-vec2(-212.,-288.))+9.*dither);
 if(chalk>.004){
   vec4 waste=READ(tAggregate, m*.23, .23);
   natural=mix(natural,vec3(.36,.343,.293)*clamp(.5+.62*waste.b+.8*waste.a+.35*dither,.4,1.6),chalk*.84);
   gritNormal+=chalk*(waste.rg-.5)*1.1;
 }
 float hazel=1.-smoothstep(.83,1.,length((m-vec2(242.,-33.))/vec2(66.,105.)));
 float local=max(hazel,(1.-smoothstep(.02,.05,land.r))*(1.-smoothstep(0.,.05,land.b))*smoothstep(.2,.66,land.g+.3*dither+.12*(ripple-.5)));
 if(local>.004){
   float closure=local*clamp((land.g-.10)*1.12,0.,1.);
   float bedMix=smoothstep(.13,.76,closure+.19*dither+.11*(ripple-.5));
   vec4 grit=READ(tAggregate, m*.39, .39);
   vec3 soil=mix(vec3(.189,.108,.054),vec3(.087,.107,.041),smoothstep(.53,.84,patchN.r+.34*dither+.14*streaks));
   soil=mix(soil,vec3(.092,.07,.053)*(.8+.7*patchN.g),fen*.8);
   soil*=clamp(.52+.65*grit.b+1.31*grit.a,.52,1.61)*clamp(forestLitter,.35,2.24);
   gritNormal+=bedMix*(grit.rg-.5)*.95;
   natural=mix(natural,soil,bedMix);
   roadGloss*=1.-local;
   float leafBed=(1.-bedMix)*local*(1.-smoothstep(.44,.84,land.a+.16*dither));
   vec3 loam=vec3(.186,.114,.061)*forestLitter*(.72+.45*foot.r+.51*dither);
   natural=mix(natural,loam,leafBed*.93);
   natural=mix(natural,vec3(.32,.204,.112)*(.72+foot.g*1.8+.34*dither),fringe*(1.-smoothstep(63.,77.,m.y))*hazel);
 }
 float edge=smoothstep(0.,102.,inland);
 float rockWeight=smoothstep(.54,.88,wn.y);
 float influence=edge*max(smoothstep(-.1,1.9,vWPos.y),fen)*rockWeight;
 col=mix(col,natural,influence);
 col*=mix(1.,(.3+.7*land.a)*.84,edge);
 // The drowned coast: dry sand, the weed the last tide left, wet sand, and the
 // sea floor going green and dark. One rule of height, so the shore has no cells in it.
 if(m.x>2440.&&m.y>-1030.&&vWPos.y<4.6){
   coastBed=edge;
   vec4 shell=READ(tAggregate, m*.31, .31);
   vec4 drift=READ(tAggregate, mat2(.071,-.032,.032,.071)*m, mat2(.071,-.032,.032,.071));
   float y=vWPos.y+.55*(patchN.g-.5)+.34*dither;
   float sandy=(1.-smoothstep(1.7,2.9,y+.8*(drift.b-.4)))*smoothstep(.62,.86,wn.y);
   vec3 sand=mix(vec3(.60,.475,.29),vec3(.80,.68,.47),clamp(.3+.55*drift.b+.5*broad+.3*dither,0.,1.));
   sand*=.80+.26*shell.b+.25*(shell.a-.25);
   float ripple2=sin(vWPos.y*21.+.9*sin(m.x*.23)+1.1*sin(m.y*.19)+3.*drift.b);
   sand*=1.+.055*ripple2*(1.-smoothstep(20.,60.,dist));
   // Wrack: two broken lines of weed and shell.
   float wrack=max(1.-smoothstep(.04,.20,abs(y-.42+.35*(drift.a-.3))),.7*(1.-smoothstep(.03,.12,abs(y-1.12+.4*(drift.b-.4)))));
   sand=mix(sand,vec3(.105,.082,.045)*(.6+shell.b),wrack*smoothstep(.3,.62,drift.a+.4*shell.a+.2*dither)*.85);
   float tide=1.-smoothstep(-.95,-.1,y+.35*(drift.b-.4));
   sand*=mix(vec3(1.),vec3(.47,.44,.42),tide);
   roadGloss=max(roadGloss*(1.-sandy),sandy*tide*.86);
   gritNormal=mix(gritNormal,(shell.rg-.5)*.62,sandy);
   float deep=smoothstep(-1.5,-7.5,vWPos.y);
   float weed=smoothstep(.44,.66,.55*drift.a+.5*patchN.r+.2*dither)*smoothstep(-1.3,-2.6,vWPos.y);
   sand=mix(sand,vec3(.062,.092,.058),max(.72*weed,.8*deep));
   col=mix(col,sand,sandy*edge*(1.-smoothstep(.2,.6,worn)*smoothstep(.4,1.6,vWPos.y)));
 }
 }`;

// Read the same two-metre triangle as terrain.tileGeometry, including the opposite diagonal.
export function facet(x: number, z: number, at: (x: number, z: number) => number): [y: number, dx: number, dz: number] {
  let a = 2 * Math.floor(x * 0.5),
    originZ = 2 * Math.floor(z * 0.5);
  let dir = 2;
  if (x - a + z - originZ > 2) {
    dir = -2;
    a += 2;
    originZ += 2;
  }
  const h = at(a, originZ),
    dx = (at(a + dir, originZ) - h) / dir,
    dz = (at(a, originZ + dir) - h) / dir;
  return [h + dx * (x - a) + dz * (z - originZ), dx, dz];
}
/** Height, slopes, wear and sunlight at a point of the country. */
export function countrySoil(x: number, z: number, at: (x: number, z: number) => number) {
  const [y, dx, dz] = facet(x, z, at);
  // Match the GPU's texel centres. Hard nearest-cell reads left square bites
  // out of the verge, and treating ambient shade as wear made bald tree rings.
  const glen = onGlenSheet(x, z), box = glen ? b : c2;
  const u = Math.max(0, Math.min(box.w - 1, x - box.x - 0.5));
  const v = Math.max(0, Math.min(box.h - 1, z - box.z - 0.5));
  const left = Math.floor(u),
    top = Math.floor(v),
    i = glen ? top * sheet.w + left : (b.h + left) * sheet.w + top;
  const right = i + (left + 1 < box.w ? (glen ? 1 : sheet.w) : 0),
    down = top + 1 < box.h ? (glen ? sheet.w : 1) : 0;
  const tx = u - left,
    tz = v - top;
  const wear = (k: number) => Math.max(pixels[4 * k + 2], channelMask[k]);
  const blend = (a: number, c: number, d: number, e: number) => ((a + (c - a) * tx) * (1 - tz) + (d + (e - d) * tx) * tz) / 255;
  const path = blend(wear(i), wear(right), wear(i + down), wear(right + down));
  const sun = blend(pixels[4 * i + 3], pixels[4 * right + 3], pixels[4 * (i + down) + 3], pixels[4 * (right + down) + 3]);
  return [y, dx, dz, path, sun];
}

// Both terrain passes share a strip of colour at the edge of the fine village mesh.
// Work in display space here, before the common colour transform and post pass.
export const fieldNight = { value: 0 };
export const apronGL = sheetGL + coastTintGL + `
uniform sampler2D tCountry;
float pastureHash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
#ifdef GROUND_NOISE
#define pastureNoise latticeNoise
#else
float pastureNoise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(pastureHash(i),pastureHash(i+vec2(1.,0.)),f.x),
 mix(pastureHash(i+vec2(0.,1.)),pastureHash(i+1.),f.x),f.y);
}
#endif
// Two nearest clay cells define the fine cracks left by a drying bank.
float clayCracks(vec2 p){
 vec2 cell=floor(p),f=fract(p);
 vec2 best=vec2(8.);
 for(int x=-1;x<=1;x++)for(int z=-1;z<=1;z++){
   vec2 off=vec2(float(x),float(z));
   vec2 jitter=vec2(pastureHash(cell+off),pastureHash(cell+off+39.));
   vec2 delta=off+.16+.68*jitter-f;
   float d=dot(delta,delta);
   best=vec2(min(best.x,d),min(best.y,max(best.x,d)));
 }
 return 1.-smoothstep(.007,.042,best.y-best.x);
}
float apron(vec2 p) {
 vec2 edge=abs(p-vec2(2.,19.5))-vec2(175.,163.5);
 return max(edge.x,edge.y);
}
vec3 pasture(vec3 point,float darkness,float time){
 vec2 p=point.xz;
 #ifdef GROUND_NOISE
 vec4 a=textureLod(tCountry,landUV(p),max(0.,groundLod));
 #else
 vec4 a=texture2D(tCountry,landUV(p));
 #endif
 float v=pastureNoise(p*.037), n=pastureNoise(p*.28), d=pastureNoise(p*3.);
 vec3 c=mix(vec3(.216,.359,.141),vec3(.574,.607,.197),.44*a.g+.56*v);
 c=mix(c,vec3(.69,.506,.201),a.r);
 c=mix(c,vec3(.599,.466,.302),smoothstep(.23,.8,a.b+.22*(n-.5)));
 c*=.72+.34*n+.21*d+.074*sin(.026*p.x+.032*p.y+2.*v-time*.09);
 c*=.53+.47*a.a;
 c=mix(c,vec3(.58,.68,.773),smoothstep(70.,1270.,length(point-cameraPosition)));
 return c*mix(vec3(1.),vec3(.35,.47,.68),darkness);
}`;

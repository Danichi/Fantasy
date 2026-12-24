// The road network as data (World Expansion phase 4, prompt §18 and §42).
// Pure data so the height worker can import it: each road is a polyline in
// world metres with a type. Terrain flattens under every road, the terrain
// shader paints them (dirt, with cobbles near towns), trees and grass keep
// off them, and the map draws them.
//
//   kings  the King's Road: wide, packed dirt, cobbled through towns
//   lane   farm lanes and branch roads
//   trail  footpaths and spur trails (narrow, rough)

import { DWARF_ROAD } from './mountains/mountainLayout';
import { COAST_ROAD_LINE } from './port/coast';

export type RoadKind = 'kings' | 'lane' | 'trail';
export type P2 = [number, number];

export interface RoadSpec {
  id: string;
  name: string;
  kind: RoadKind;
  pts: P2[];
  /** where the road is closed for now (a later phase opens it) */
  gate?: { at: P2; reason: string };
}

const TOWN_R = 110;
const BRIDGE: P2 = [64, 12]; // midpoint of the stone span in Elder Glen

// X, Z and transverse grade dz/dx. Keep the bridge approaches tangent to
// their decks and follow the contours between settlement and pass.
const stages: [number,number,number][]=[
 [160,53,.42],[235,87,0],[336,64,.08],[448,143,0],[557,98,-.23],[640,99,.08],
 [744,112.9,0],[884,112.9,0],[967,177,1.04],[1047,222,0],[1168,167,-.95],
 [1270,94,0],[1350,114,.11],[1414,114,0],[1525,124,0],[1587,124,0],
 [1685,54,-1.12],[1776,-7,0],[1875,76,1.19],[1960,174,.8],[2054,233,0],
 [2165,177,-.82],[2265,104,-.52],[2325,86,0],[2404,118,.1]
];
function freightRoute(){
 const line:P2[]=[[36,10],[49,12],BRIDGE,[79,12],[97,12],[117,21]];
 for(let i=1;i<stages.length;i++){
   const [x,z,m]=stages[i-1],[X,Z,M]=stages[i],length=X-x,n=Math.ceil(length/9);
   for(let j=0;j<n;j++){
    const t=j/n,u=1-t;
    line.push([x+t*length,z+(Z-z)*t*t*(3-2*t)+length*t*u*(m*u-M*t)]);
   }
 }
 line.push([2404,118]);
 return line;
}
export const ROAD_SPECS: RoadSpec[] = [
  {
    id: 'south', name: 'The Meadow Lane', kind: 'lane',
    pts: [[0, TOWN_R - 6], [0, 130], [-14, 210], [-8, 320], [12, 500], [48, 760], [120, 1100], [210, 1500], [280, 1900], [300, 2300]],
    gate: { at: [48, 760], reason: 'The ford at Willowbrook is flooded. The Southern Marches will have to wait.' },
  },
  {
    id: 'crypt', name: 'The Road to Riches', kind: 'lane',
    // Leaves the river road at the fork, runs west under the Scar past the old
    // quarry, goes over the pass at its end, and drops to the crypt behind.
    pts: [[0, -TOWN_R + 6], [6, -150], [-4, -225], [-50, -224], [-100, -222], [-150, -222], [-205, -214], [-262, -222], [-312, -244], [-368, -240], [-424, -240], [-474, -252], [-522, -258], [-556, -271], [-582, -284], [-596, -314], [-594, -358], [-618, -369], [-635, -380], [-640, -394], [-640, -415]],
  },
  {
    id: 'kings', name: 'The King\'s Road', kind: 'kings',
    pts: freightRoute(),
  },
  {
    // The King's Road turns north above the sea at the old coast, round the bay and over the hill to Port Aurelle.
    id: 'coast', name: 'The Aurelle Coast Road', kind: 'kings',
    pts: COAST_ROAD_LINE,
  },
  {
    id: 'west', name: 'The Logging Road', kind: 'lane',
    pts: [[-TOWN_R + 6, 0], [-145, 8], [-230, 80], [-320, 118]],
  },
  {
    // Continues the logging road west and north-west toward the Royal Capital.
    id: 'capital', name: 'The Crown Road', kind: 'kings',
    pts: [[-320, 118], [-480, 104], [-700, 60], [-960, -10], [-1250, -120], [-1600, -300], [-2000, -520], [-2450, -720], [-2900, -900], [-3060, -1012], [-3150, -1056], [-3196, -1060]], // ends at the capital's East Gate
    gate: { at: [-960, -10], reason: 'By order of the Crown, the capital road is closed to unregistered travellers. Earn your Academy registration in Port Aurelle first.' },
  },
  {
    // Off the Crown Road before its gate: the caravan way west-south-west to
    // Ghagrabba in the Golden Expanse.
    id: 'sunspire', name: 'The Caravan Way', kind: 'kings',
    pts: [[-700, 60], [-1050, 150], [-1500, 260], [-2000, 380], [-2600, 480], [-3200, 560], [-3800, 620], [-4400, 660], [-4900, 690], [-5250, 684], [-5390, 679]],
  },
  {
    // Out of the capital's West Gate, over the Kingsbridge and on toward the Wildlands.
    id: 'kingsbridge', name: 'The Kingsbridge Road', kind: 'kings',
    pts: [[-3696, -1060], [-3800, -1064], [-3930, -1066], [-4000, -1066], [-4090, -1070], [-4250, -1092]],
  },
  {
    // Down to the riverside quay below the capital.
    id: 'crownQuay', name: 'Quay Lane', kind: 'lane',
    pts: [[-3800, -1064], [-3880, -1030], [-3930, -1010]],
  },
  {
    // South from the capital's South Gate to the Caravan Way.
    id: 'queens', name: "The Queen's Road", kind: 'kings',
    pts: [[-3440, -840], [-3436, -700], [-3420, -500], [-3370, -200], [-3300, 120], [-3240, 380], [-3200, 560]],
  },
  {
    // The northern forest road toward the elven woods.
    id: 'forest', name: 'The Greenwood Road', kind: 'lane',
    // Follows the river through its gap in the Scar.
    pts: [[-4, -225], [2, -296], [22, -346], [6, -398], [-22, -446], [-32, -510], [-50, -566], [-96, -630], [-160, -700], [-300, -900], [-520, -1150], [-900, -1500], [-940, -1730], [-1730, -2290], [-2842, -2931]],
    gate: { at: [-160, -700], reason: 'An elven marker stone stands across the road: none pass into the Verdant Woods without a guide.' },
  },
  {
    // North off the King's Road at Millbrook, up the dale behind the hills and into the dead wood.
    id: 'gravewood', name: 'The Gravewood Trail', kind: 'trail',
    pts: [[557, 98], [549, 0], [522, -90], [502, -160], [503, -225], [518, -290], [545, -360], [562, -430], [588, -500], [628, -556], [664, -590], [690, -597], [700, -584]],
  },
  {
    // Spur trails off the King's Road.
    id: 'camp', name: 'The Lantern Camp Trail', kind: 'trail',
    pts: [[1047,222], [1050, 124], [1060, 90], [1070, 52]],
  },
  {
    id: 'hollow', name: 'The Hollow Ridge Trail', kind: 'trail',
    pts: [[1875, 76], [1890, 60], [1905, -40], [1930, -120], [1950, -170]],
  },
  {
    id: 'overlook', name: 'Gull Ridge Path', kind: 'trail',
    pts: [[2185, 160], [2222, 132], [2232, 112]],
  },
  {
    // North off the King's Road to the Old King's Road Mine.
    id: 'mine', name: 'The Old Mine Track', kind: 'trail',
    pts: [[336, 64], [334, 34], [331, 4], [330, -21]],
  },
  {
    id: 'chapel', name: 'Chapel Lane', kind: 'lane',
    pts: [[640, 99], [650, 140], [668, 176]],
  },
  {
    // The White Mountains (world/mountains): from Copperbrook up the valley, past Stonegate, along the High Shelf to Frostpeak.
    id: 'dwarfRoad', name: 'The Dwarf Road', kind: 'lane',
    pts: DWARF_ROAD,
  },
  {
    // Kettle Cove's quay round the bay to the foot of the Great Winch.
    id: 'winchPath', name: 'The Winch Path', kind: 'trail',
    pts: [[4452, -3966], [4390, -3988], [4340, -4022], [4324, -4034]],
  },
];

export const ROAD_POLYS: P2[][] = ROAD_SPECS.map((r) => r.pts);

/** A point `s` metres along a road and `lat` metres to its left (pure: the height worker and the map use it). */
export function roadPoint(id: string, s: number, lat = 0): P2 {
  const pts = ROAD_SPECS.find((r) => r.id === id)!.pts;
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const seg = Math.hypot(bx - ax, bz - az);
    if (acc + seg >= s || i === pts.length - 1) {
      const t = Math.max(0, Math.min(1, (s - acc) / seg));
      const dx = (bx - ax) / seg, dz = (bz - az) / seg;
      return [ax + (bx - ax) * t - dz * lat, az + (bz - az) * t + dx * lat];
    }
    acc += seg;
  }
  return pts[pts.length - 1];
}

/** What lies along the Crown Road: metres along it, and how far off it (+ left). */
export const CROWN_SITES = {
  outpost: { s: 640, lat: 16 },
  shrine: { s: 1010, lat: -10 },
  thornfield: { s: 1290, lat: 0 },
  wreck: { s: 1520, lat: 7 },
  watchtower: { s: 1690, lat: 78 },
  wolfDen: { s: 1930, lat: -64 },
  kingsmile: { s: 2170, lat: 24 },
  cottage: { s: 2390, lat: -26 },
  orcCamp: { s: 2530, lat: -112 },
  barrow: { s: 2790, lat: 62 },
  gateMarket: { s: 3073, lat: 0 },
};
export const crownSitePoint = (k: keyof typeof CROWN_SITES) => roadPoint('capital', CROWN_SITES[k].s, CROWN_SITES[k].lat);

/** Half-widths (metres) of the travelled surface by kind. */
export const ROAD_HALF: Record<RoadKind, number> = { kings: 3.2, lane: 2.2, trail: 1.2 };

/** Cobbled stretches: near towns and bridges (x, z, radius). */
export const COBBLE_ZONES: [number, number, number][] = [
  [140, 12, 60], // Elder Glen's east gate and the stone bridge
  [1380, 130, 70], // the Wayfarer's Rest
  [3790, -970, 170], // the hill above Port Aurelle
  [-3440, -1060, 330], // the Royal Capital and its gates
  [-4000, -1066, 70], // the Kingsbridge
];

/** Millbrook Brook: a creek from the northern hills, under the King's Road's wooden bridge, into Millbrook Mere. */
export const CREEK: P2[] = [[1650, -430], [1630, -300], [1595, -160], [1572, -40], [1560, 60], [1556, 124], [1536, 150], [1512, 168]];
export const CREEK_BRIDGE: P2 = [1556, 124];

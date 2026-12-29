import type { PropName } from '../../rooms/props';
import { CLOTH, type Side } from '../../rooms/dress';
import type { Look, Surf } from '../../rooms/kit';
import { guild } from '../../rooms/guild';
import { caskTable, hung, notes, rack, runestone, anvil } from '../../rooms/aurelle';
import { tableSet } from '../../rooms/shell';
import { against, bones, CEIL, hooks, ridgeOf, STAIR, stairFoot, stairWell, UP, wallAt, type Dress, type House } from './bones';
import { abbey, mill } from './halls';
import type { Site } from './sites';
import { blown, bolts, cheese, churn, dips, hayBale, hayHeap, hide, loom, oven, potterWheel, press, shoe, stall, still, toolboard, vat, washing, workbench } from './pieces';
import { DOOR, FLOOR, GUILD } from './plan';

// What is in each house of Elder Glen. Downstairs is the trade: a counter
// before stocked shelves, the hearth under the chimney, the bench by the
// window. Upstairs is where they live. Every trade has its own fittings, and
// every house its own hand of colours, sizes and clutter.

export function furnishHouse(h: House, site: Site) {
  if (site.kind === 'guild') return guildHall(h);
  if (site.kind === 'abbey') return abbey(h);
  if (site.kind === 'mill') return mill(h);
  const { lot } = site;
  h.tall = lot.reverse ? 'w' : (lot.flue?.[0] ?? 1) > 0 ? 'w' : 'e';
  h.hearth = lot.reverse ? 'n' : h.tall === 'w' ? 'e' : 'w';
  if (site.kind === 'inn') return inn(h);
  trade(h, site);
}

const WALLS = ['#e8dcc4', '#e4d2b0', '#dcd6c4', '#e6cfae', '#d9d2ba', '#ead9bc', '#d6c8b0'];
const WOODS = ['#a08a70', '#8f7860', '#b09a7c', '#7f6a56'];
const CLOTHS = Object.values(CLOTH);

interface Trade {
  /** what they sell over the counter: item and price */
  sells?: [string, number][];
  stock?: string[];
  paint?: string;
  wall?: Surf;
  floor?: 'waxed' | 'flags' | 'brick' | 'checker';
  counter?: (h: House, y: number, len: number) => void;
  /** at the bench under the front window: about 2 m wide, 0.8 deep; z comes out of the wall */
  bench: (h: House, w: number) => void;
  /** the long side of a house with no stair, w wide */
  side?: (h: House, w: number) => void;
  /** in the middle of the floor, when there is room */
  middle?: (h: House) => void;
  hang?: Parameters<typeof hooks>[5];
  litter?: 'straw' | 'paper' | 'shavings' | 'dirt';
  hearth?: 'forge' | 'oven';
  station?: [string, string];
  look?: [string, string];
  /** no counter: they live in this room */
  home?: boolean;
}
const row = (n: number, w: number, f: (x: number, i: number) => void) => { for (let i = 0; i < n; i++) f(-w / 2 + (w * (i + 0.5)) / n, i); };

const TRADES: Trade[] = [
  { // Bakery
    sells: [['battleBread', 20], ['trailRation', 5]], stock: ['bread', 'bread', 'jars', 'bread', 'boxes', 'jars'], floor: 'flags', hearth: 'oven', litter: 'dirt', hang: ['herbs', 'pans'], station: ['kitchen', 'the baker’s oven'],
    counter: ({ d, k }, y, len) => { d.basketOf('bread', -len * 0.33, y, 0, 0.1); d.basketOf('bread', -len * 0.12, y, 0.02, -0.2); k.prop('board', len * 0.08, y, 0, 0.1); k.prop('loaf', len * 0.08, y + 0.04, 0, 0.3, { s: 1.6 }); k.prop('knife', len * 0.16, y + 0.05, 0.08, 0, { rx: Math.PI / 2 }); d.scales(len * 0.3, y, 0, 0.1); },
    bench: (h, w) => { const { k, d } = h, y = d.table(w, 0.72, { turned: false, h: 0.84, tint: '#d0b896' }); k.lathe('plain', [[0, 0], [0.2, 0], [0.19, 0.05], [0.1, 0.1], [0, 0.11]], -w * 0.25, y, 0, { tint: '#eadfc4', rough: 0.9 }, 18); for (let i = 0; i < 5; i++) k.lathe('plain', [[0, 0], [0.06, 0.006], [0.065, 0.03], [0.03, 0.055], [0, 0.058]], w * 0.05 + (i % 3) * 0.15, y, -0.12 + (i > 2 ? 0.16 : 0), { tint: '#eadcbc', rough: 0.9, solid: false }, 10); k.cyl('joinery', 0.03, 0.42, -w * 0.05, y + 0.035, 0.2, {}, 9, Math.PI / 2, 1.2); k.prop('bowl', w * 0.38, y, 0, 0); },
    side: (h, w) => { const { d, k } = h; for (let i = 0; i < 4; i++) d.sack(-w / 2 + 0.35 + i * 0.5, 0, 0.36 + (i % 2) * 0.1, 1.1, '#d8ccb0'); k.at(w / 2 - 0.4, 0.42, 0, () => vat(h, 0.32, 0.55, '#eadfc4')); },
    look: ['Look at the bread oven', 'The bricks hold the heat of three hundred mornings. Loaves go in on the long peel, two dozen at a time.'],
  },
  { // Mercer
    sells: [['bandage', 6], ['wool', 6]], stock: ['cloth', 'cloth', 'boxes', 'cloth', 'cloth', 'odds'], paint: '#6b4a52', station: ['loom', 'the mercer’s loom'],
    counter: ({ k, d }, y, len) => { for (let i = 0; i < 4; i++) k.box('linen', 0.62, 0.09, 0.4, -len * 0.26, y + 0.045 + i * 0.09, 0, { tint: CLOTHS[(i * 3) % 8], edge: 0.035 }, 0, (k.rnd() - 0.5) * 0.12); k.sheet('linen', 14, 12, (a, b) => { const z = 0.3 - b * 0.7; return [len * 0.06 + (a - 0.5) * 0.6, y + (b < 0.3 ? 0.012 - (0.3 - b) * 1.6 : 0.012 + 0.012 * Math.sin(a * 9 + b * 4)), Math.min(0.4, z + 0.12)]; }, { tint: CLOTH.indigo, solid: false }, [0.6, 0.8]); k.box('joinery', 0.9, 0.012, 0.035, len * 0.28, y + 0.01, 0.12, { tint: '#c79a4a', solid: false }, 0, 0.1); d.candles(len * 0.42, y, -0.1, 3); },
    bench: (h, w) => { const { k, d } = h; if (w > 1.9) k.at(0, 0.74, Math.PI, () => loom(h, 1.45, k.pick(CLOTHS))); else { const y = d.table(w, 0.7); d.desk(w, 0.7, y); } },
    side: (h, w) => { bolts(h, Math.floor(w / 0.19)); }, look: ['Look at the bolts of cloth', 'Madder, weld, woad and walnut: eight colours, all of them grown within a day’s walk.'],
  },
  { // Carpenter
    sells: [['plank', 4], ['oakPlank', 7]], stock: ['tools', 'boxes', 'tools', 'odds', 'boxes'], paint: '#a48a68', litter: 'shavings', station: ['workbench', 'the joiner’s bench'],
    counter: ({ k, d }, y, len) => { k.prop('plane', -len * 0.3, y, 0, 0.5); k.prop('clock', -len * 0.05, y, 0, 0, { s: 0.3 }); d.paper('list', 0.24, 0.32, len * 0.15, y, 0.02, 0.2); d.paper('chart', 0.5, 0.36, len * 0.3, y, -0.02, -0.1); k.prop('compass', len * 0.3, y + 0.01, 0.1, 0.4); },
    bench: (h, w) => { workbench(h, w); toolboardOver(h, w); }, side: (h, w) => { const { k } = h; for (let i = 0; i < 9; i++) k.beam('joinery', [-w / 2 + i * 0.1, 0, 0.3 + (i % 3) * 0.06], [-w / 2 + 0.05 + i * 0.1, 2.2 + (i % 4) * 0.08, 0.05], 0.09, 0.03, { tint: ['#c8b096', '#a08468', '#d9c3a0'][i % 3] }); k.prop('chair', w * 0.2, 0, 0.5, 0.4); k.prop('stool', w * 0.42, 0, 0.5, 0.4); },
    middle: ({ k, d }) => { for (const x of [-0.6, 0.6]) for (const z of [-0.2, 0.2]) k.beam('joinery', [x - 0.12, 0, z * 1.3], [x, 0.6, z * 0.4], 0.05, 0.05); k.beam('joinery', [-1, 0.66, 0], [1, 0.66, 0], 0.2, 0.1, { tint: '#d9c3a0' }); k.box('plain', 0.62, 0.1, 0.004, 0.1, 0.78, 0, { tint: '#9a9ea4', metal: 1, rough: 0.35, solid: false }, 0, Math.PI / 2, 0.3); d.solid(1.9, 0.7, 0.5); },
    look: ['Look at the chair on the bench', 'Ash legs, elm seat. One leg is a hair short and there is a shaving folded under it.'],
  },
  { // Farmstead
    home: true, sells: [['wheatSeed', 4], ['carrotSeed', 4]], floor: 'flags', hang: ['ham', 'onions', 'herbs'], litter: 'straw', station: ['kitchen', 'the farmhouse hearth'],
    bench: (h, w) => { const { k, d } = h, y = d.table(w, 0.62, { turned: false, h: 0.86 }); d.basketOf(k.pick(['apples', 'onions'] as const), -w * 0.28, y, 0, 0.1); k.prop('crock', w * 0.02, y, -0.08, 0); k.prop('board', w * 0.26, y, 0.05, 0.2); k.prop('knife', w * 0.26, y + 0.045, 0.05, 0, { rx: Math.PI / 2 }); k.prop('onion', w * 0.32, y + 0.03, -0.02, 0); k.prop('bucket', -w * 0.2, 0, 0.1, 0); },
    side: (h, w) => { const { k, d } = h; k.prop('dresser', -w / 2 + 1.05, 0, 0.36, 0, { s: [1, 0.98, 0.95] }); d.solid(2, 2.1, 0.66, -w / 2 + 1.05, 1.05, 0.35); if (w > 2.9) churn(h, w / 2 - 0.3, 0.4); },
    look: ['Look over the seed drawers', 'Wheat, barley, turnip, bean. Each drawer has the field’s name on it, not the crop’s.'],
  },
  { bench: () => {} }, // the inn has its own
  { // Pottery
    sells: [['clay', 3], ['emptyVial', 3]], stock: ['jars', 'plates', 'mugs', 'jars', 'plates'], floor: 'flags', hearth: 'oven', litter: 'dirt', paint: '#a06a4a',
    counter: ({ d, k }, y, len) => { for (const [x, s] of [[-0.36, 1.5], [-0.24, 1.1], [-0.1, 1.7], [0.06, 1.2]]) d.jar(len * x, y, (k.rnd() - 0.5) * 0.12, s); k.prop('delft', len * 0.22, y, 0, 0.3); k.prop('vase', len * 0.38, y, 0, 0, { s: 0.8 }); },
    bench: (h, w) => h.k.at(0, 0.75, Math.PI, () => { potterWheel(h); if (w > 1.9) h.k.at(w / 2 - 0.3, 0.2, 0, () => vat(h, 0.24, 0.42, '#8a5a40')); }), side: (h, w) => h.d.shelves(Math.min(w, 2.6), 1.9, 0.42, 4, (y, l, i, c) => h.d.stock(i % 2 ? 'plates' : 'jars', y, l, c, 0.36), { back: false }),
    look: ['Look at the pots drying', 'River clay, still dark in the middle. Someone small has pressed a thumb into the third one.'],
  },
  { // Cobbler
    sells: [['leather', 8], ['twine', 2]], stock: ['boxes', 'odds', 'boxes', 'tools', 'boxes'], paint: '#6f5a40', hang: ['yarn'],
    counter: (h, y, len) => { row(5, len * 0.8, (x, i) => shoe(h, x, y, 0.02, 0.3 + i * 0.12, i % 2 > 0)); }, bench: (h, w) => { workbench(h, w, 'last'); toolboardOver(h, w); },
    side: (h, w) => h.d.shelves(Math.min(w, 2.4), 1.9, 0.34, 5, (y, l) => row(Math.floor(l / 0.24), l, (x) => { if (h.k.rnd() < 0.8) { shoe(h, x - 0.05, y, 0, 0.1, h.k.rnd() < 0.4); } })),
    look: ['Look at the lasts', 'A wooden foot for everyone in the Glen, their names burnt into the heels.'],
  },
  { // Dyer
    sells: [['bandage', 6]], stock: ['cloth', 'jars', 'cloth', 'jars', 'boxes'], floor: 'flags', paint: '#3e5a66', hang: ['yarn', 'yarn', 'herbs'],
    counter: ({ k, d }, y, len) => { row(6, len * 0.7, (x, i) => { k.prop('bowl', x, y, 0, i, { s: 0.7 }); k.lathe('plain', [[0, 0], [0.06, 0.005], [0.03, 0.03], [0, 0.036]], x, y + 0.025, 0, { tint: CLOTHS[i], rough: 1, solid: false }, 10); }); d.candle(len * 0.44, y, -0.1, true, 1); },
    bench: (h, w) => { h.k.at(-w * 0.27, 0.62, 0, () => vat(h, 0.42, 0.62, '#1c2f5c', { fire: true })); if (w > 1.9) h.k.at(w * 0.27, 0.6, 0, () => vat(h, 0.4, 0.75, '#6e1f1a')); },
    side: (h, w) => { row(Math.floor(w / 1.0), w, (x, i) => h.k.at(x, 0.52, 0, () => vat(h, 0.4, 0.74, ['#8a5a1a', '#3a4a1c', '#4e2744'][i % 3]))); },
    look: ['Look into the vats', 'Woad goes in yellow, comes out green, and turns blue as you watch it.'],
  },
  { // Herbalist
    sells: [['healthPotion', 22], ['manaPotion', 22], ['yarrow', 4]], stock: ['jars', 'bottles', 'jars', 'bottles', 'jars', 'boxes'], paint: '#5f7264', hang: ['herbs', 'herbs', 'herbs', 'onions'], station: ['alchemy', 'the herbalist’s still'],
    counter: ({ k, d }, y, len) => { d.scales(-len * 0.32, y, 0, 0.2); d.jar(-len * 0.1, y, -0.1, 1.3); d.jar(0, y, 0, 1.1); d.openBook(len * 0.22, y, 0.02, 0.1); d.candles(len * 0.42, y, -0.05, 4); for (let i = 0; i < 4; i++) d.bottle(-len * 0.06 + i * 0.09, y, 0.18, 0.7); k.prop('goblet', len * 0.1, y, -0.1); },
    bench: (h, w) => { const { d } = h, y = d.table(w, 0.72, { turned: false }); still(h, -w * 0.33, y, 0); for (let i = 0; i < 4; i++) d.bottle(w * 0.2 + i * 0.09, y, -0.24, 0.8); d.candle(w * 0.44, y, 0.1, true, 0.9); },
    side: (h, w) => { const { k, d } = h; d.shelves(Math.min(1.9, w), 2.0, 0.34, 5, (y, l, i, c) => d.stock(i % 2 ? 'bottles' : 'jars', y, l, c)); if (w > 2.8) k.prop('plant', w / 2 - 0.3, 0, 0.5, 0.3, { s: 0.8 }); },
    look: ['Read the herbal', 'Yarrow for the bleeding, feverfew for the head. On the last page, in another hand: nothing for the heart, I have looked.'],
  },
  { // Cooper
    sells: [['plank', 4]], stock: ['mugs', 'boxes', 'tools', 'mugs'], litter: 'shavings', paint: '#9a7c58', station: ['workbench', 'the cooper’s block'],
    counter: ({ d, k }, y, len) => { row(4, len * 0.6, (x) => d.mug(x, y, 0)); k.prop('bucket', len * 0.38, y, 0, 0.2, { s: 0.7 }); d.paper('list', 0.22, 0.3, -len * 0.4, y, 0, 0.1); },
    bench: (h, w) => { workbench(h, w, 'none'); toolboardOver(h, w); },
    side: (h, w) => { row(Math.floor(w / 0.75), w, (x, i) => { h.d.barrel(x, 0.45); if (i % 2) h.d.barrel(x + 0.36, 0.45, 0.75); }); },
    middle: (h) => { const { k } = h; vat(h, 0.36, 0.8, '#3a2c20', { level: 0.05 }); k.cord('plain', Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * 6.283; return [0.75 + Math.cos(a) * 0.3, 0.02, Math.sin(a) * 0.3] as [number, number, number]; }), 0.014, { tint: '#24262a', metal: 0.85, rough: 0.46 }); },
    look: ['Look at the half-raised cask', 'The staves lean out like fingers. One more hoop and the hand will close.'],
  },
  { // Chandler
    sells: [['honeycomb', 12], ['twine', 2]], stock: ['boxes', 'jars', 'odds', 'boxes', 'jars'], paint: '#8a6a3a',
    counter: ({ d }, y, len) => { row(6, len * 0.85, (x, i) => d.candles(x, y, (i % 2) * 0.12 - 0.06, 2 + (i % 4), i % 2 ? 0.8 : 0)); }, bench: (h, w) => { h.k.at(-w * 0.22, 0.5, 0, () => vat(h, 0.32, 0.5, '#d8b45a', { fire: true })); if (w > 1.7) h.k.at(w * 0.27, 0.45, 0.2, () => dips(h, w * 0.42)); },
    side: (h, w) => { h.k.at(0, 0.4, 0, () => dips(h, Math.min(w, 2.4))); }, look: ['Look at the dipping frame', 'Forty dips for a good candle. The bees are thanked by name on a slip of paper pinned to the frame.'],
  },
  { // Weaver
    sells: [['bandage', 6], ['wool', 6]], stock: ['cloth', 'cloth', 'odds', 'cloth', 'boxes'], paint: '#74566a', hang: ['yarn', 'yarn', 'yarn', 'herbs'], station: ['loom', 'the weaver’s loom'],
    counter: ({ k, d }, y, len) => { row(7, len * 0.6, (x, i) => k.lathe('linen', [[0, 0], [0.05, 0.015], [0.066, 0.06], [0.05, 0.105], [0, 0.12]], x, y, (i % 2) * 0.12 - 0.05, { tint: CLOTHS[(i * 3) % 8], solid: false }, 10)); d.basketOf('apples', len * 0.4, y, 0, 0.2); },
    bench: (h, w) => { if (w > 1.9) h.k.at(0, 0.74, Math.PI, () => loom(h, 1.5, h.k.pick(CLOTHS))); else h.k.prop('spinningWheel', 0, 0, 0.6, 0.5); },
    side: (h, w) => { h.k.prop('spinningWheel', -w * 0.28, 0, 0.65, 0.9); h.k.prop('stool', -w * 0.05, 0, 0.8, 0.3); h.k.at(w * 0.28, 0, 0, () => bolts(h, 5, 1.0)); }, look: ['Look at the web on the loom', 'A border of hares, nose to tail, running all the way round and never catching up.'],
  },
  { // Cider press
    sells: [['apple', 3], ['trailRation', 5]], stock: ['bottles', 'mugs', 'bottles', 'jars', 'bottles'], floor: 'flags', litter: 'straw', paint: '#8a5f3a',
    counter: ({ d, k }, y, len) => { d.basketOf('apples', -len * 0.34, y, 0, 0.2); row(4, len * 0.4, (x) => d.mug(x, y, 0.05)); k.prop('crock', len * 0.32, y, 0, 0.5); d.bottle(len * 0.42, y, 0.05); },
    bench: (h, w) => { h.k.at(-w * 0.1, 0.5, 0, () => press(h)); if (w > 1.9) h.d.basketOf('apples', w / 2 - 0.2, 0, 0.6, 0.4); },
    side: (h, w) => { const { d, k } = h, n = Math.floor(w / 0.72); k.box('joinery', w, 0.14, 0.7, 0, 0.12, 0.5, { tint: '#86715b' }); row(n, w, (x) => { d.cask(x, 0.2, 0.52, 1); }); d.solid(w, 0.9, 0.9, 0, 0.45, 0.48); },
    look: ['Taste the last pressing', 'Sharp, then sweet, then sharp again. The orchard over the lane, last October.'],
  },
  { // Bookbinder
    sells: [['blankSheet', 6], ['manaPotion', 22]], stock: ['books', 'books', 'scrolls', 'books', 'books', 'boxes'], paint: '#5a3f34', litter: 'paper',
    counter: ({ d }, y, len) => { d.openBook(-len * 0.2, y, 0, 0.1, 1.2); d.stack(-len * 0.4, y, 0, 5); d.ink(0, y, -0.1); d.stack(len * 0.2, y, 0.02, 3); d.candelabrum(len * 0.36, y, -0.05, 3, 0, 1.6); },
    bench: (h, w) => { const { k, d } = h, y = d.table(w, 0.72); d.desk(w * 0.6, 0.7, y); k.at(w * 0.34, 0, 0, () => press(h, true), y); }, side: (h, w) => h.d.bookcase(Math.min(w, 2.4), 2.15), middle: (h) => { h.k.prop('tubChair', 0, 0, 0, 2.6); h.k.prop('tabouret', 0.75, 0, 0.2, 0); h.d.stack(0.75, 0.42, 0.2, 3); },
    look: ['Read the open book', '“The First Men came to the valley with nothing but a bell and a name for it.” The rest of the page is still wet with glue.'],
  },
  { // Net maker
    sells: [['twine', 2], ['fishingLine', 4]], stock: ['boxes', 'odds', 'tools', 'boxes', 'jars'], floor: 'waxed', paint: '#5f747a', hang: ['herbs', 'pans'],
    counter: ({ d, k }, y, len) => { d.coil(-len * 0.32, y, 0, 0.16, 3); d.coil(len * 0.04, y, 0, 0.13, 4); k.prop('creel', len * 0.32, y, 0, 0.3); }, bench: (h, w) => { const { d } = h, y = d.table(w, 0.66, { turned: false }); d.coil(-w * 0.3, y, 0, 0.17, 4); d.net((a, b) => [-w * 0.1 + a * w * 0.55, y + 0.02 + 0.05 * Math.sin(a * 5), -0.25 + b * 0.5], w * 0.5, 0.5, 4, 7); d.coil(-w * 0.3, 0, 0.1, 0.24, 6); },
    side: (h, w) => { h.d.net((a, b) => [(a - 0.5) * w, 2.2 - b * 1.5 - 0.35 * Math.sin(a * Math.PI) * (1 - b * 0.4), 0.06 + 0.1 * Math.sin(b * 3) + 0.03 * Math.sin(a * 11)], w, 1.6, 10, 9); h.k.prop('creel', -w * 0.3, 0, 0.4, 0.2, { s: 1.2 }); h.d.barrel(w * 0.34, 0.45); },
    look: ['Look at the net on the wall', 'Every knot the same, five fingers apart. It takes a winter to make one and a snag to lose it.'],
  },
  { // Dairy
    sells: [['milk', 4], ['trailRation', 5]], stock: ['plates', 'jars', 'plates', 'jars'], floor: 'flags', wall: 'limewash', paint: '#a9b0a4', hang: ['pans'],
    counter: (h, y, len) => { row(4, len * 0.6, (x, i) => { cheese(h, x, y, 0, 0.9 + (i % 3) * 0.15); if (i % 2) cheese(h, x + 0.02, y + 0.1, 0.01, 0.8); }); h.d.scales(len * 0.4, y, 0, 0.1); },
    bench: (h, w) => { const { k, d } = h, y = d.table(w, 0.7, { turned: false, tint: '#d8c8ac' }); row(3, w * 0.8, (x) => { k.prop('bowl', x, y, 0, 0, { s: 1.25 }); k.lathe('plain', [[0, 0], [0.14, 0], [0, 0.004]], x, y + 0.075, 0, { tint: '#f4eedc', rough: 0.25, solid: false }, 16); }); churn(h, w / 2 - 0.05, 0.72); },
    side: (h, w) => h.d.shelves(Math.min(w, 2.7), 1.95, 0.42, 4, (y, l) => row(Math.floor(l / 0.31), l, (x) => { if (h.k.rnd() < 0.85) cheese(h, x, y, 0, 0.95); if (h.k.rnd() < 0.5) cheese(h, x, y + 0.095, 0, 0.9); }), { back: false }),
    look: ['Look at the cheeses', 'Turned every morning. The dates are scratched on the rinds, and the oldest is older than the dog.'],
  },
  { // Stable
    home: true, sells: [['wheatSeed', 4]], floor: 'brick', litter: 'straw', hang: ['yarn'], wall: 'boards',
    bench: (h, w) => { hayHeap(h, w * 0.95, 0.8, 1.1); }, side: (h, w) => { const n = w > 3.4 ? 2 : 1; row(n, w, (x) => h.k.at(x, 0, 0, () => stall(h, w / n - 0.1, 1.7))); },
    middle: (h) => { hayBale(h, 0.2, 0, 0, 0.2); hayBale(h, 0.15, -0.05, 0.46, 0.5, 0.9); h.k.prop('bucket', 0.9, 0, 0.2, 0); }, look: ['Look over the tack', 'Leather gone soft with goose grease. Three bridles, and a very small one that nobody has moved.'],
  },
  { // Mason, and the village forge
    sells: [['stone', 2], ['ironOre', 7]], stock: ['tools', 'boxes', 'tools', 'odds'], floor: 'flags', hearth: 'forge', litter: 'dirt', station: ['forge', 'the forge'], paint: '#77706a',
    counter: ({ k, d }, y, len) => { k.prop('hammer', -len * 0.3, y + 0.02, 0, 0.4, { rx: Math.PI / 2 }); k.prop('lion', len * 0.02, y, 0, 0.2, { s: 1.1 }); k.prop('bust', len * 0.33, y, 0, -0.2); d.paper('chart', 0.5, 0.35, -len * 0.12, y, 0.06, 0.1); },
    bench: (h, w) => { const { k, d } = h; for (const [x, z, s] of [[-0.3, 0.4, 0.62], [0.24, 0.42, 0.5]]) { k.box('flags', s, s * 0.8, s * 0.9, x * w, s * 0.4, z, { tint: '#cfc6b4', edge: 0.02 }, 0, x); d.solid(s, s * 0.8, s, x * w, s * 0.4, z); } k.prop('hammer', w * 0.24, 0.42, 0.42, 1, { rx: Math.PI / 2 }); k.prop('horse', -w * 0.3, 0.5, 0.4, 0.4, { s: 1.5 }); toolboardOver(h, w); },
    side: (h, w) => { h.k.at(-w * 0.3, 0.3, 0, () => runestone(h)); { const p = h.k.here(-w * 0.3, 0, 1.0); h.station('runestone', p.x, p.z, 'the runestone'); } h.k.at(w * 0.22, 0, 0, () => rack(h, 1.5, ['axe', 'warHammer', 'mace'], 1.55)); },
    middle: (h) => { const { k, d } = h; k.cyl('joinery', 0.24, 0.52, 0, 0.26, 0, { tint: '#86715b' }, 14); anvil(h, 0, 0.52, 0); d.solid(0.55, 0.85, 0.5); k.prop('bucket', 0.62, 0, 0.1, 0); },
    look: ['Look at the carvings', 'Every lion in the Glen has the same face. It is the mason’s cat.'],
  },
  { // Tanner
    sells: [['leather', 8], ['hide', 5]], stock: ['boxes', 'cloth', 'odds', 'boxes'], floor: 'flags', paint: '#7a5a3e',
    counter: ({ k }, y, len) => { row(3, len * 0.7, (x, i) => { for (let j = 0; j < 3; j++) k.box('leather', 0.44, 0.014, 0.4, x, y + 0.008 + j * 0.015, 0, { tint: ['#8a5a34', '#5a3a24', '#b98a5a'][(i + j) % 3], edge: 0.004, solid: false }, 0, (k.rnd() - 0.5) * 0.3); }); },
    bench: (h, w) => { row(w > 1.9 ? 2 : 1, w, (x) => h.k.at(x, 0.5, 0, () => vat(h, 0.38, 0.72, '#4a2c18'))); }, side: (h, w) => row(Math.max(1, Math.floor(w / 1.35)), w, (x) => h.k.at(x, 0, 0, () => hide(h))),
    look: ['Look at the hides', 'Oak bark, lime, a year in the pit. You stop noticing the smell, they say, about when everyone else starts.'],
  },
  { // Glassworks
    sells: [['emptyVial', 3], ['glass', 6]], stock: ['bottles', 'glass', 'bottles', 'glass', 'glass'], floor: 'flags', hearth: 'oven', paint: '#54707a',
    counter: (h, y, len) => { blown(h, y, len * 0.86, 0.16); }, bench: (h, w) => { const { k, d } = h, y = d.table(w, 0.7, { turned: false }); blown(h, y, w * 0.7, 0.2); for (let i = 0; i < 3; i++) k.cyl('plain', 0.011, 1.4, 0, y + 0.012 + i * 0.004, 0.28 + i * 0.03, { tint: '#24262a', metal: 0.85, rough: 0.46, solid: false }, 7, 0, i * 0.05, Math.PI / 2); },
    side: (h, w) => h.d.shelves(Math.min(w, 2.5), 1.9, 0.34, 5, (y, l) => blown(h, y, l, 0.14), { back: false }), look: ['Look at the glass', 'Sand from the river, ash from the oven. There is a bubble in every piece; the glassblower says it is where they breathed.'],
  },
];
/** A narrow board of tools between the front window and the door post is too tight: hang it over the bench only when there is wall for it. */
function toolboardOver(h: House, w: number) { if (w > 2.2) h.k.at(-w / 2 + 0.2, 0, 0, () => toolboard(h, 0.5, 1.6)); }

function trade(h: House, site: Site) {
  const { k, d, W, D, lot } = h, t = TRADES[lot.type] ?? TRADES[3], two = h.floors > 1, id = lot.id;
  const wood: Look = { tint: WOODS[(id * 7) % 4] }, curtain = CLOTHS[(id * 5 + lot.type) % 8], e = h.tall === 'e' ? 1 : -1;
  const dress: Dress = {
    wall: t.wall ?? 'limewash', wallLook: { tint: t.wall === 'boards' ? '#a8947a' : WALLS[(id * 3) % 7] }, upWall: 'limewash', upLook: { tint: WALLS[(id * 5 + 2) % 7] },
    floor: t.floor ?? 'waxed', floorLook: t.floor === 'brick' ? { tint: '#b8a08a' } : t.floor === 'flags' ? { tint: '#c0b4a0' } : { tint: ['#c8b49c', '#b39c84', '#a88e74'][id % 3] },
    wood, curtain: id % 4 === 1 ? false : curtain, upCurtain: CLOTHS[(id * 3 + 1) % 8], panel: !t.wall && !t.home && id % 3 !== 0, open: !two || id % 2 === 0 || !!lot.dormers,
  };
  bones(h, dress);
  const top = two ? CEIL : h.eave, sw = two ? STAIR.w + 0.2 : 0;
  // The hearth under the chimney.
  const wide = Math.min(1.75, (h.hearth === 'n' ? W : D) * 0.622 - 1.35), chim = two ? CEIL : breast(h);
  against(h, h.hearth, 0, () => {
    if (t.hearth === 'oven') { oven(h, Math.max(1.5, wide), chim); return; }
    const m = d.hearth(Math.max(1.45, wide), chim, t.hearth === 'forge');
    if (t.hearth !== 'forge') { kettle(h); d.candle(-0.5, m, 0.74, true, 0.7); k.pick([() => k.prop('mantelClock', 0.1, m, 0.74), () => d.plate(0.15, m, 0.74, false), () => k.prop('delft', 0.15, m, 0.74, 0.2, { s: 0.7 })])(); d.jar(0.5, m, 0.72, 0.8); }
  });
  if (t.station?.[0] === 'forge' || t.station?.[0] === 'kitchen') { const p = spotBy(h, h.hearth, 0, 1.25); h.station(t.station[0], p[0], p[1], t.station[1]); }
  // Where the counter goes: across the back, or down the side when the chimney is there.
  const shop: Side = h.hearth === 'n' ? (e > 0 ? 'w' : 'e') : 'n', along = shop === 'n' ? W : D, room = along * 0.622 - 0.72;
  if (!t.home) {
    against(h, shop, 0, () => d.shelves(Math.min(room, 3.6), Math.min(2.25, top - 0.2), 0.36, t.stock!.length > 5 ? 5 : t.stock!.length, (y, w, i, c) => (t.stock![i] === 'glass' ? blown(h, y, w, 0.12) : d.stock(t.stock![i], y, w, c, 0.32)), { tint: t.paint, crown: true }));
    const len = Math.min(along - (shop === 'n' ? 2.2 : 2.6), 3.8), off = shop === 'n' ? (two ? -e * 0.15 : 0) : -0.35;
    against(h, shop, off, () => { const y = d.counter(len, { rough: 0.95, tint: t.paint }); t.counter!(h, y, len); if (k.rnd() < 0.6) d.candle(-len * 0.47, y, -0.18, true, 0.8); }, 0, 1.55);
    const p = spotBy(h, shop, off, 2.2);
    h.act(p[0], 0.9, p[1], 1.35, `Browse ${site.name}`, ['trade', site.name, t.sells ?? []]);
    against(h, shop, along * 0.5 - 0.5, () => { if (k.rnd() < 0.5) { d.crate(0, 0.45, 0.55, 0, 0.1, true); } else d.barrel(0, 0.45); });
    if (shop === 'n' && !two) against(h, shop, -along * 0.5 + 0.5, () => { d.sack(0, 0, 0.4, 1.1); d.sack(0.3, 0, 0.66, 0.9); });
  } else {
    // A farmhouse kitchen: a table to sit at, the bed in the corner, the things of the yard.
    against(h, shop, 0, () => { if (room > 2) { d.shelves(Math.min(room, 2.4), 2.0, 0.32, 4, (y, w, i, c) => d.stock(['plates', 'jars', 'mugs', 'boxes'][i], y, w, c, 0.28), { back: true, crown: true }); } else k.prop('commode', 0, 0, 0.3, 0); });
    if (!two) { const bw = 1.05; k.at(-e * -1 * 0, 0, 0, () => {}); against(h, 'n', e * (W / 2 - 1.15), () => k.at(0, bw / 2 + 0.06, -e * Math.PI / 2, () => d.bed(k.pick(CLOTHS), bw))); bedside(h, e * (W / 2 - 1.15), -D / 2 + 1.5, 0, site.name); }
  }
  // Under the front windows: the bench on the hearth's side, and things by the door on the other.
  const free = W / 2 - DOOR.w / 2 - 0.42, a = -e * (W / 2 - free / 2 - 0.08);
  against(h, 's', a, () => k.at(0, t.bench === TRADES[1].bench || t.bench === TRADES[11].bench ? 0 : 0.42, 0, () => t.bench(h, Math.min(free, 2.6))));
  if (t.station && !['forge', 'kitchen'].includes(t.station[0])) h.station(t.station[0], a, D / 2 - 1.35, t.station[1]);
  if (!two) {
    against(h, 's', e * (W / 2 - free / 2), () => { d.pegs(Math.min(0.9, free * 0.5), 1.72); k.at(free * 0.1, 0.3, 0, () => (k.rnd() < 0.5 ? d.bench(Math.min(1.3, free - 0.2)) : d.settle(Math.min(1.3, free - 0.2), 1.05))); k.prop('broom', -free * 0.42, 0, 0.12, 0, { rx: -0.08 }); });
    // The long side without a stair.
    if (!t.home || lot.type === 3 || lot.type === 16) against(h, h.tall, 0, () => t.side?.(h, Math.min(h.hearth === 'n' ? D * 0.622 - 0.9 : D * 0.622 - 0.9, 4)));
  } else {
    // Under the stair: barrels, a broom, whatever is stored.
    const x = e * (W / 2 - 0.42), z = stairFoot(h) - STAIR.steps * STAIR.run + 0.42;
    d.barrel(x, z + 0.1, 0, 0.92); d.crate(x, z + 0.85, 0.5, 0, 0.1, true); k.prop('broom', x - e * 0.32, 0, z - 0.42, e * 1.2);
  }
  // The middle of the floor.
  const clear = (h.hearth === 'n' ? W - 2.6 : W - 1.2) - sw, mid = h.hearth === 'n' ? -e * -0.2 : -e * -0.05;
  if (t.home) { const q = Math.min(1.5, W * 0.2 + 0.1), z0 = h.hearth === 'n' ? 0.3 : -0.1; tableSet(h, two ? -e * 0.2 : e * 0.25, z0, q, 0.8, h.hearth === 'n' ? 0 : 0, { laid: 0.9 }); if (t.middle && W > 7.6) k.at(e * W * 0.24, D * 0.12, 0.3, () => t.middle!(h)); }
  else if (t.middle && clear > 5.4 && D > 6.2 && h.hearth !== 'n') { const x = -e * -W * 0.16; k.at(two ? -e * W * 0.12 : x, D * 0.08, 0.35, () => t.middle!(h)); }
  else d.rug(two ? -e * 0.35 : mid, D * 0.16, Math.min(2.2, W * 0.28), 1.5, 0, id % 4);
  if (h.hearth !== 'n') { const p = spotBy(h, h.hearth, 0.95, 1.55); k.prop(k.pick(['rocker', 'chair'] as PropName[]), p[0], 0, p[1], h.hearth === 'e' ? 2.4 : -2.4 + Math.PI * 0, {}); }
  // Overhead: a lantern where you work, what is hung to dry.
  d.lantern(-e * W * 0.2, two ? 2.0 : 2.15, -D * 0.12, two ? CEIL - 0.1 : h.eave + 0.6, 6); if (W > 8 || !two) d.lantern(e * W * 0.22, two ? 2.0 : 2.15, D * 0.2, two ? CEIL - 0.1 : h.eave + 0.6, 4.5);
  if (t.hang) hooks(h, -W * 0.3, W * 0.3, two ? CEIL - 0.12 : h.eave - 0.05, h.hearth === 'n' ? -D / 2 + 1.5 : -D / 2 + 0.62, t.hang);
  if (lot.type === 7 || lot.type === 11) washing(h, [-W * 0.36, 2.55, -D * 0.27], [W * 0.36, 2.55, -D * 0.27 - 0.15], 6, 0.5);
  if (t.litter) d.litter(W, D, t.litter, 34, (x, z) => Math.abs(x) < W / 2 - 0.4 && z > -D / 2 + 1);
  if (t.look) { const p = spotBy(h, 's', a, 1.0); h.inspect(p[0] - Math.sign(a) * 0.5, p[1], ...t.look); }
  pictures(h, id);
  dressWalls(h, t, 0);
  hangWalls(h, 0);
  centre(h, t);
  if (two) upstairs(h, site);
}
interface Thing { w: number; d: number; tall?: boolean; put: (h: House) => void }
const THINGS: Record<string, Thing> = {
  barrels: { w: 1.15, d: 0.62, put: ({ d }) => { d.barrel(-0.28, 0.32); d.barrel(0.3, 0.33, 0, 0.88); } },
  cask: { w: 0.62, d: 0.62, put: ({ d, k }) => { d.barrel(0, 0.32); if (k.rnd() < 0.5) k.prop('crock', 0.03, 0.75, 0.3, 0.4, { s: 0.8 }); else d.candle(0, 0.75, 0.32, true, 0.9); } },
  crates: { w: 1.1, d: 0.62, put: ({ d, k }) => { d.crate(-0.26, 0.32, 0.56, 0, 0.06, k.rnd() < 0.5); d.crate(0.3, 0.3, 0.44, 0, -0.12, true); if (k.rnd() < 0.6) d.crate(-0.26, 0.32, 0.4, 0.56, 0.3); } },
  sacks: { w: 1.15, d: 0.65, put: ({ d }) => { d.sack(-0.3, 0, 0.3, 1.15); d.sack(0.2, 0, 0.32, 1.05, '#d8ccb0'); d.sack(-0.02, 0, 0.62, 0.85, '#b9a06e'); d.solid(0.95, 0.6, 0.5, 0, 0.3, 0.3); } },
  bench: { w: 1.4, d: 0.42, put: ({ d, k }) => { k.at(0, 0.22, 0, () => d.bench(1.3)); d.solid(1.3, 0.46, 0.32, 0, 0.23, 0.22); if (k.rnd() < 0.6) d.basketOf(k.pick(['apples', 'onions'] as const), 0.36, 0.475, 0.22, 0.2); } },
  settle: { w: 1.5, d: 0.6, put: ({ d, k }) => k.at(0, 0.3, 0, () => d.settle(1.4, 1.02)) },
  cupboard: { w: 1.15, d: 0.6, put: ({ d, k }) => { k.prop('cupboard', 0, 0, 0.3, 0, { s: [0.92, 0.88, 0.92], full: true }); d.solid(1.1, 1.04, 0.56, 0, 0.52, 0.29); d.candles(-0.3, 1.04, 0.28, 3, 1.1); k.prop('crock', 0.05, 1.04, 0.28, 0); d.plate(0.34, 1.04, 0.3); } },
  chest: { w: 0.95, d: 0.5, put: ({ d, k }) => { k.prop('chest', 0, 0, 0.25, 0, { s: 1.12, full: true }); d.solid(0.9, 0.4, 0.42, 0, 0.2, 0.25); } },
  stand: { w: 0.85, d: 0.55, put: ({ d, k }) => { k.at(0, 0.28, 0, () => { const y = d.table(0.78, 0.48, { h: 0.74 }); k.prop('pot', -0.14, y, 0, 0.3); d.mug(0.22, y, 0.05); }); k.prop('basket', 0, 0.02, 0.28, 0.1); } },
  plant: { w: 0.7, d: 0.65, put: ({ k }) => { k.prop('fern', 0, 0.3, 0.34, 0.6, { s: 0.68 }); k.prop('clayPot', 0, 0, 0.34, 0, { s: 1.5 }); } },
  logs: { w: 1.1, d: 0.5, put: ({ d, k }) => { for (let j = 0; j < 5; j++) for (let i = 0; i < 9 - j; i++) k.cyl('joinery', 0.052 + k.rnd() * 0.01, 0.42, -0.46 + i * 0.112 + j * 0.056, 0.055 + j * 0.098, 0.25, { tint: k.pick(['#b39b7c', '#8f7a62', '#c2aa8a']), solid: false }, 8, Math.PI / 2); d.solid(1.05, 0.5, 0.44, 0, 0.25, 0.25); k.block(1, 0.45, 0.4, 0, 0.23, 0.25); } },
  tub: { w: 0.7, d: 0.65, put: ({ d, k }) => { k.prop('tub', 0, 0, 0.33, 0, { s: 0.98 }); k.prop('bucket', 0.05, 0.02, 0.34, 0.5, { s: 0.8 }); d.solid(0.55, 0.4, 0.55, 0, 0.2, 0.33); } },
  shelf: { w: 1.25, d: 0.4, tall: true, put: ({ d, k }) => { const mix = [k.pick(['jars', 'bottles', 'plates']), 'odds', k.pick(['boxes', 'mugs', 'jars']), k.pick(['cloth', 'boxes'])]; d.shelves(1.2, 1.85, 0.32, 4, (y, w, i, c) => d.stock(mix[i], y, w, c, 0.28)); } },
  books: { w: 1.05, d: 0.4, tall: true, put: ({ d }) => d.bookcase(1.0, 1.85) },
  press: { w: 1.45, d: 0.98, tall: true, put: ({ d, k }) => { k.prop('cabinet', 0, 0, 0.46, 0, { s: 0.82, full: true }); d.solid(1.4, 1.9, 0.9, 0, 0.95, 0.45); } },
  ladder: { w: 0.7, d: 0.4, tall: true, put: ({ k }) => { k.prop('ladder', 0, 0, 0.2, 0, { s: [0.6, 1.45, 0.6] }); } },
  bales: { w: 1.1, d: 0.6, put: (h) => { hayBale(h, 0, 0.3); hayBale(h, 0.04, 0.32, 0.46, 0.12, 0.86); } },
  wheel: { w: 1.1, d: 0.75, put: ({ k, d }) => { k.prop('spinningWheel', 0, 0, 0.36, Math.PI / 2, { s: 0.92 }); d.solid(0.8, 0.8, 0.4, 0, 0.4, 0.36); } },
  desk: { w: 1.4, d: 0.7, put: ({ d, k }) => { k.at(0, 0.34, 0, () => { const y = d.table(1.25, 0.6, { h: 0.74 }); d.desk(1.2, 0.56, y); }); k.prop('stool', 0.1, 0, 0.82, 0.2); } },
};
/** What tends to stand about in each trade. */
const POOL = (type: number): string[] => ({ 0: ['sacks', 'barrels', 'cupboard', 'shelf', 'logs', 'tub'], 1: ['chest', 'crates', 'press', 'shelf', 'settle', 'plant'], 2: ['logs', 'crates', 'ladder', 'barrels', 'shelf', 'bench'], 3: ['sacks', 'barrels', 'cupboard', 'logs', 'press', 'tub', 'settle'], 5: ['crates', 'tub', 'shelf', 'barrels', 'bench', 'logs'], 8: ['plant', 'crates', 'books', 'shelf', 'cupboard', 'plant'], 12: ['barrels', 'crates', 'sacks', 'bench', 'shelf', 'cask'], 13: ['books', 'books', 'desk', 'chest', 'plant', 'settle'], 15: ['tub', 'cupboard', 'barrels', 'shelf', 'bench', 'cask'], 16: ['bales', 'barrels', 'tub', 'bales', 'ladder', 'chest'], 17: ['crates', 'barrels', 'logs', 'tub', 'shelf', 'ladder'] } as Record<number, string[]>)[type] ?? ['crates', 'barrels', 'shelf', 'chest', 'bench', 'cupboard', 'plant', 'logs'];
const ROOM = ['chest', 'plant', 'stand', 'books', 'press', 'settle', 'chest', 'wheel', 'desk', 'tub', 'shelf'];
/** Along every wall, wherever there is still room. */
function dressWalls(h: House, t: Trade | null, y: number) {
  const { k, W, D } = h, two = h.floors > 1, e = h.tall === 'e' ? 1 : -1, well = stairWell(h), up = y > 0;
  const pool = t ? POOL(h.lot.type) : ROOM, start = Math.floor(k.rnd() * pool.length);
  let turn = start, put = 0;
  for (const s of ['n', 'w', 'e', 's'] as Side[]) {
    const side = s === 'w' || s === 'e', L = side ? D : W;
    for (let a = -L / 2 + 0.55; a < L / 2 - 0.4; a += 0.22) {
      if (put > 17) return;
      const f = THINGS[pool[turn % pool.length]], from = a - 0.5, mid = from + f.w / 2;
      if (from < -L / 2 + 0.03 || from + f.w > L / 2 - 0.03) { if (from + f.w > L / 2) turn++; continue; }
      const [x, z] = spotBy(h, s, mid, f.d / 2 + 0.03), w = side ? f.d : f.w, dep = side ? f.w : f.d;
      // (never before a window if it is tall, in the way of the door, or at the head or foot of the stair)
      if (f.tall && h.lights.some((q) => q.side === s && q.up === up && Math.abs(q.at - mid) < (q.w + f.w) / 2 + 0.14)) { if (k.rnd() < 0.25) turn++; continue; }
      if (!up && z + dep / 2 > D / 2 - 1.9 && Math.abs(x) - w / 2 < 1.05) continue;
      if (two && e * x + w / 2 > W / 2 - well.w - 0.15 && (up ? z + dep / 2 > well.z0 - 1.15 : z + dep / 2 > D / 2 - 1.7)) continue;
      if (two && !up && z + dep / 2 > D / 2 - 1.9 && e * x > 0) continue; // (the way from the door to the stair)
      if (up && h.lights.some((q) => q.side === s && q.up && q.bay && Math.abs(q.at - mid) < (q.w + f.w) / 2)) continue;
      if (!h.bare(x, z, w, dep, y)) continue;
      against(h, s, mid, () => f.put(h), y);
      a = from + f.w + 0.5 + (k.rnd() < 0.3 ? 0.4 : 0.02); turn++; put++;
    }
  }
}
/** What hangs on the walls, at the height of your eyes, where nothing tall stands and no window is. */
function hangWalls(h: House, y: number) {
  const { k, d, W, D } = h, up = y > 0, two = h.floors > 1, kinds = ['painting', 'pegs', 'shelf', 'plates', 'notes', 'shelf', 'cloth'];
  let turn = Math.floor(k.rnd() * kinds.length);
  for (const s of ['n', 'e', 'w', 's'] as Side[]) {
    if (two && s === h.tall) continue;
    const L = s === 'w' || s === 'e' ? D : W;
    for (let a = -L / 2 + 0.6; a < L / 2 - 0.55; a += 0.2) {
      const [x, z] = spotBy(h, s, a, 0.2), side = s === 'w' || s === 'e';
      if (h.lights.some((q) => q.side === s && q.up === up && Math.abs(q.at - a) < q.w / 2 + 0.75) || (s === 's' && !up && Math.abs(a) < 1.45) || !h.bare(x, z, side ? 0.3 : 0.75, side ? 0.75 : 0.3, y + 1.25)) continue;
      const what = kinds[turn++ % kinds.length];
      against(h, s, a, () => {
        if (what === 'painting') d.painting(0, 1.7, k.rnd() < 0.3, 0.95);
        else if (what === 'pegs') { d.pegs(0.8, 1.75); }
        else if (what === 'notes') notes(h, 0.62, 0.62, 1.65, 4);
        else if (what === 'cloth') d.banner(0.62, 1.05, 2.15, k.pick(CLOTHS), 1 + Math.floor(k.rnd() * 2));
        else { k.box('joinery', 0.85, 0.035, 0.2, 0, 1.6, 0.1, { tint: '#a08a72' }); for (const q of [-0.3, 0.3]) k.beam('joinery', [q, 1.58, 0.17], [q, 1.42, 0.02], 0.03, 0.03, { tint: '#a08a72', solid: false }); k.at(0, 0.1, 0, () => d.stock(what === 'plates' ? 'plates' : k.pick(['jars', 'odds', 'bottles', 'mugs']), 1.62, 0.8, 0.3, 0.16)); }
      }, y);
      a += 1.25 + k.rnd() * 0.6;
    }
  }
}
/** Out on the floor of the bigger rooms: a table to sit at, or a bigger piece of the work. */
function centre(h: House, t: Trade, more = 0) {
  const { k, d, W, D } = h;
  for (const [w, dep] of [[3.0, 2.5], [2.3, 2.1]]) for (const z of [0.3, 0.9, -0.3, 1.4, -0.9]) for (const f of [0, 0.5, -0.5, 1, -1]) {
    const x = f * (W / 2 - w / 2 - 0.5);
    if (Math.abs(z) + dep / 2 > D / 2 - 0.9 || (z + dep / 2 > D / 2 - 1.75 && Math.abs(x) - w / 2 < 1) || !h.bare(x, z, w, dep)) continue;
    if (t.middle && (more || (h.lot.id % 3 === 1 && w < 2.9))) k.at(x, z, 0.3, () => t.middle!(h));
    else if (w > 2.9 && (h.lot.id % 3 === 1 || h.lot.id % 5 === 3)) continue;
    else if (w > 2.9) { tableSet(h, x, z, 1.7, 0.85, 0, { laid: 0.8 }); if (h.floors > 1) d.lantern(x, 1.98, z, CEIL - 0.1, 5); }
    else k.at(x, z, k.rnd(), () => { k.prop('roundTable', 0, 0, 0, 0, { s: [0.72, 0.76, 0.72] }); d.solid(0.9, 0.76, 0.9); d.laid(0.5, 0.5, 0.765, 1); for (const a of [0.4, 3.3]) k.prop('chair', Math.sin(a) * 0.85, 0, Math.cos(a) * 0.85, a + Math.PI); });
    if (!more && W * D > 52) centre(h, t, 1);
    return;
  }
}
/** A point `out` from a wall, `along` it: x and z. */
const spotBy = (h: House, s: Side, along: number, out: number): [number, number] => { const p = wallAt(h, s) + (s === 'w' || s === 'n' ? out : -out); return s === 'w' || s === 'e' ? [p, along] : [along, p]; };
/** How high a chimney goes on up under an open roof. */
const breast = (h: House) => (h.lot.reverse ? h.eave + 0.3 : ridgeOf(h) - 0.3);
function kettle(h: House) {
  const { k } = h, IRON: Look = { tint: '#24262a', metal: 0.85, rough: 0.46 };
  k.cord('plain', [[0.05, 1.2, 0.4], [0.05, 0.86, 0.4]], 0.008, IRON, 4);
  k.lathe('plain', [[0, 0], [0.09, 0.01], [0.13, 0.07], [0.12, 0.16], [0.13, 0.18], [0.11, 0.18], [0, 0.15]], 0.05, 0.62, 0.4, IRON, 14);
  k.cord('plain', [[-0.07, 0.79, 0.4], [0.05, 0.9, 0.4], [0.17, 0.79, 0.4]], 0.006, IRON, 4);
}
/** Pictures and plates on the bits of wall between things. */
function pictures(h: House, id: number) {
  const { d } = h, s: Side = h.tall, L = h.D;
  if (h.floors > 1) against(h, s, -L / 2 + 0.5, () => { if (id % 2) d.painting(0, 1.75, false, 0.8); else notes(h, 0.7, 0.8, 1.7, 5); });
}
function bedside(h: House, x: number, z: number, y: number, name: string) { h.act(x, y + 0.6, z, 1.3, 'Sleep until morning', ['sleep', name]); }

/** The floor above the shop: beds, a fire, a chest at the foot, someone's things. */
function upstairs(h: House, site: Site) {
  const { k, d, W, D, lot } = h, id = lot.id, e = h.tall === 'e' ? 1 : -1, H = h.eave - UP, well = stairWell(h), open = !!lot.dormers || id % 2 === 0;
  if (W > 8) {
    // The bedroom is boarded off from the landing, its door always open.
    const px = e * (W / 2 - well.w - 1.3), zd = well.z0 - 0.35, way = 0.95, plank = (z0: number, z1: number, y0 = 0) => {
      const w = z1 - z0, n = Math.max(1, Math.round(w / 0.21));
      if (w < 0.05) return;
      for (let i = 0; i < n; i++) k.box('boards', 0.045, H - y0, w / n - 0.005, px, UP + (H + y0) / 2, z0 + (w * (i + 0.5)) / n, { tint: ['#c0aa8e', '#b39c80', '#ccb698'][i % 3], solid: false, edge: 0.004 });
      k.block(0.05, H - y0, w, px, UP + (H + y0) / 2, (z0 + z1) / 2, 0, [0.42, 0.33, 0.24]);
      if (!y0) { h.solid(0.09, H, w, px, UP + H / 2, (z0 + z1) / 2); for (const y of [0.07, 1.02]) for (const s of [-1, 1]) k.box('joinery', 0.03, 0.12, w, px + s * 0.035, UP + y, (z0 + z1) / 2, { tint: '#8f7860', solid: false }); }
    };
    plank(-D / 2, zd - way / 2); plank(zd + way / 2, D / 2); plank(zd - way / 2, zd + way / 2, 2.05);
    for (const s of [-1, 1]) k.box('joinery', 0.14, 2.1, 0.09, px, UP + 1.05, zd + s * (way / 2 + 0.02), { tint: '#8f7860' });
    k.box('joinery', 0.15, 0.12, way + 0.24, px, UP + 2.1, zd, { tint: '#8f7860' }); k.beam('joinery', [px, h.eave - 0.07, -D / 2], [px, h.eave - 0.07, D / 2], 0.16, 0.18, { tint: '#8f7860' });
    k.box('boards', way - 0.08, 1.98, 0.045, px - e * (way / 2), UP + 1.0, zd - way / 2 - 0.03, { tint: '#a8927a' }); h.solid(way - 0.08, 2, 0.06, px - e * (way / 2), UP + 1, zd - way / 2 - 0.03);
  }
  k.at(0, 0, 0, () => {
    const top = open ? breast(h) - UP : H;
    against(h, h.hearth, 0, () => { const m = d.hearth(1.4, top); d.candle(-0.4, m, 0.72, true, 0.8); if (id % 3) d.jar(0.35, m, 0.72, 0.7); else k.prop('horse', 0.3, m, 0.72, 0.4, { s: 0.9 }); }, UP);
    // The great bed in the far corner from the stair, its head to the side wall.
    const bx = -e * (W / 2 - 1.12), bz = -D / 2 + 0.72, big = D > 6.3 ? 1.3 : 1.12;
    k.at(bx, bz, e > 0 ? Math.PI / 2 : -Math.PI / 2, () => d.bed(CLOTHS[(id * 3 + 1) % 8], big), UP);
    bedside(h, bx + e * 0.3, bz + 0.95, UP, site.name);
    if (h.hearth !== 'n') against(h, 'n', e * 0.35 * (W > 7.5 ? 1 : 0.6), () => { if (W > 8.4) { k.prop('cabinet', 0, 0, 0.46, 0, { s: 0.82 }); d.solid(1.4, 1.9, 0.9, 0, 0.95, 0.45); } else { k.prop('commode', 0, 0, 0.3, 0, { s: 0.82 }); d.solid(1, 1, 0.5, 0, 0.5, 0.28); d.candle(0.3, 0.99, 0.28, true, 0.9); } }, UP);
    // By the front windows: a desk, a cradle or a second bed.
    const fx = -e * (W / 2 - 1.2), fz = D / 2 - 0.62;
    if (D > 6.6 && id % 3 !== 1) k.at(fx, fz + 0.02, e > 0 ? Math.PI / 2 : -Math.PI / 2, () => d.bed(CLOTHS[(id + 4) % 8], 0.92), UP);
    else k.at(fx, fz, Math.PI, () => { const y = d.table(1.5, 0.68, { h: 0.74 }); d.desk(1.45, 0.64, y); k.prop('chair', 0.1, 0, 0.62, Math.PI - 0.3); }, UP);
    k.at(0, 0, 0, () => {
      d.rug(-e * W * 0.1, -D * 0.02, Math.min(2.3, W * 0.3), 1.6, 0.05, (id + 2) % 4);
      const cx = -e * W * 0.02;
      if (W > 7.4) { k.prop(k.pick(['rocker', 'tubChair'] as PropName[]), cx - e * 0.2, 0, 0.35, e * 1.9, { tint: '#c4a684', rough: 1.6 }); k.prop('tabouret', cx + e * 0.45, 0, 0.1, 0.3); if (id % 2) d.stack(cx + e * 0.45, 0.42, 0.1, 2); else d.mug(cx + e * 0.45, 0.42, 0.1); }
      k.prop('chest', bx + e * 1.35, 0, bz, e * Math.PI / 2 * -1, { s: 1.05 });
      if (id % 4 === 2) k.prop('spinningWheel', e * (W / 2 - 0.55), 0, -D / 2 + 0.75, 0.4, { s: 0.9 }); else if (id % 4 === 0) k.prop('fern', e * (W / 2 - 0.5), 0, -D / 2 + 0.5, 0, { s: 0.8 }); else k.prop('basket', e * (W / 2 - 0.5), 0, -D / 2 + 0.45, 0.4, { s: 1.2 });
    }, UP);
    against(h, h.tall, -(-D / 2 + 1.2) * 0 + (well.z0 - 0.9), () => d.pegs(0.8, 1.6), UP);
    d.lantern(-e * W * 0.12, UP + 2.0, D * 0.12, open ? h.eave + 0.5 : h.eave - 0.1, 5);
  });
  dressWalls(h, null, UP);
  hangWalls(h, UP);
}

/** The Blue Hart: a tap room with its bar, and rooms to let above. */
function inn(h: House) {
  const { k, d, W, D } = h, e = h.tall === 'e' ? 1 : -1, OAK: Look = { tint: '#8a735c' }, name = h.lot.name;
  bones(h, { wall: 'limewash', wallLook: { tint: '#e6cfa6' }, upLook: { tint: '#e2d6bc' }, floor: 'waxed', floorLook: { tint: '#b39c84', rough: 1.1 }, wood: OAK, curtain: CLOTH.indigo, upCurtain: CLOTH.madder, panel: true, open: true });
  const back = -D / 2, front = D / 2, hx = -e; // the hearth's side
  against(h, h.hearth, 0, () => { const m = d.hearth(2.2, CEIL); kettle(h); d.candles(-0.7, m, 0.74, 3); k.prop('mantelClock', 0.5, m, 0.74); d.bottle(0.8, m, 0.72); });
  { const p = spotBy(h, h.hearth, 0, 1.3); h.station('kitchen', p[0], p[1], 'the tavern hearth'); }
  // The bar across the back, casks and shelves behind it.
  const len = 6.2, bx = e * 0.4;
  k.at(bx, back + 1.75, 0, () => { const y = d.counter(len, { rough: 0.95, brass: true, tint: '#7d5f46' }); row(8, len * 0.9, (x, i) => (i % 3 ? d.mug(x, y, 0.06) : d.bottle(x, y, -0.05))); d.candelabrum(-len * 0.36, y, -0.05, 3, 0, 1.8); d.candelabrum(len * 0.38, y, -0.05, 3, 0, 1.8); k.prop('platter', 0.3, y, 0.02, 0); k.prop('loaf', 0.3, y + 0.03, 0.02, 0.4, { s: 1.5 }); for (const x of [-2.2, -1.2, 0, 1.2, 2.2]) k.prop('stool', x, 0, 0.75, x, { s: [0.86, 1.5, 0.86] }); });
  against(h, 'n', bx - 1.1, () => d.shelves(2.7, 2.2, 0.34, 5, (y, w, i, c) => d.stock(['mugs', 'bottles', 'bottles', 'plates', 'bottles'][i], y, w, c), { tint: '#7d5f46', crown: true }));
  against(h, 'n', bx + 1.7, () => { k.box('joinery', 2.3, 0.5, 0.8, 0, 0.25, 0.44, OAK); row(3, 2.3, (x) => d.cask(x, 0.5, 0.46, 1.02)); d.solid(2.3, 1.2, 0.9, 0, 0.6, 0.45); });
  h.act(bx, 0.9, back + 2.6, 1.7, `Order at ${name}`, ['trade', name, [['battleBread', 20], ['trailRation', 5], ['grainSpirit', 8]]]);
  // Tables in the window light, a settle by the fire.
  tableSet(h, hx * 1.9, 1.05, 2.3, 0.95, 0, { laid: 1 }); tableSet(h, hx * 3.3, front - 1.1, 2.4, 0.9, 0, { laid: 1 });
  tableSet(h, e * 2.5, 0.1, 1.9, 0.9, Math.PI / 2, { laid: 1 });
  k.at(e * 3.3, front - 2.45, 0, () => { k.prop('roundTable', 0, 0, 0, 0, { s: [0.85, 0.78, 0.85] }); d.solid(1.1, 0.78, 1.1); d.cards(0, 0.785, 0); d.candle(0.1, 0.785, 0.05, true, 1); for (const a of [0.4, 2.4, 4.4]) k.prop('chair', Math.sin(a) * 0.95, 0, Math.cos(a) * 0.85, a + Math.PI); });
  k.at(hx * (W / 2 - 2.05), -1.35, 0.25, () => d.settle(1.5, 1.25)); d.rug(hx * (W / 2 - 1.9), 0.3, 2.0, 1.7, 0, 1);
  caskTable(h, hx * (W / 2 - 1.1), back + 1.1); hung(h, [[-3.4, back + 2.05], [0.6, back + 2.05], [4, back + 2.05]], CEIL - 0.35);
  d.wheel(hx * 2.4, 2.12, 1.05, CEIL - 0.1, 0.6, 8, 11); d.wheel(e * 2.5, 2.12, 0.75, CEIL - 0.1, 0.55, 8, 9); d.lantern(bx, 2.05, back + 1.2, CEIL - 0.1, 5);
  against(h, 's', e * 1.3, () => { d.pegs(0.8, 1.75); }); against(h, 's', hx * 1.35, () => notes(h, 0.8, 0.9, 1.6, 6));
  d.litter(W, D, 'straw', 40, (_x, z) => z > back + 2.6);
  h.inspect(hx * 1.35, front - 0.8, 'Read the notices', '“Room and supper, four silver. Dogs free. Bards by arrangement.” And under it, much older: “The Hart is not for hunting.”');
  // Upstairs: a passage from the stair along the back, three rooms to the front, one behind.
  const H = h.eave - UP, wellx = e * (W / 2 - STAIR.w - 0.1), pz = -1.15, wall = (x0: number, x1: number, z: number) => { if (Math.abs(x1 - x0) < 0.05) return; const w = Math.abs(x1 - x0), c = (x0 + x1) / 2; k.box('boards', w, H, 0.06, c, UP + H / 2, z, { tint: '#b7a28a' }); for (const y of [0.05, 1.0, H - 0.06]) for (const s of [-1, 1]) k.box('joinery', w, 0.1, 0.03, c, UP + y, z + s * 0.045, { ...OAK, solid: false }); h.solid(w, H, 0.09, c, UP + H / 2, z); };
  const side = (x: number, z0: number, z1: number) => { const w = z1 - z0; k.box('boards', w, H, 0.06, x, UP + H / 2, (z0 + z1) / 2, { tint: '#b7a28a' }, 0, Math.PI / 2); for (const y of [0.05, 1.0, H - 0.06]) for (const s of [-1, 1]) k.box('joinery', 0.03, 0.1, w, x + s * 0.045, UP + y, (z0 + z1) / 2, { ...OAK, solid: false }); h.solid(0.09, H, w, x, UP + H / 2, (z0 + z1) / 2); };
  const x0 = wellx - e * 0.35, x1 = hx * W / 2, n = 2, w = (x1 - x0) / n, way = 0.92;
  for (let i = 0; i < n; i++) {
    const a = x0 + w * i, b = a + w, m = a + w * 0.24, s = Math.sign(w);
    side(a, pz, front); wall(a, m - (s * way) / 2, pz); wall(m + (s * way) / 2, b, pz);
    for (const q of [-1, 1]) k.box('joinery', 0.1, 2.05, 0.16, m + (q * way) / 2, UP + 1.02, pz, OAK); k.box('joinery', way + 0.2, 0.12, 0.17, m, UP + 2.08, pz, OAK); k.box('boards', way, H - 2.1, 0.06, m, UP + 2.1 + (H - 2.1) / 2, pz, { tint: '#b7a28a' });
    // (the door stands open into the room)
    k.box('boards', 0.05, 1.98, way - 0.06, m - (s * way) / 2, UP + 1.0, pz + way / 2, { tint: '#9a846a' }); h.solid(0.06, 2, way - 0.06, m - (s * way) / 2, UP + 1, pz + way / 2);
    const bed = b - s * 0.75; k.at(bed, front - 1.35, Math.PI, () => d.bed(CLOTHS[(i * 3 + 1) % 8], 1.1), UP); bedside(h, bed - s * 0.7, front - 1.3, UP, name);
    k.at(a + s * 0.62, front - 0.5, Math.PI, () => { const y = d.table(0.9, 0.55, { h: 0.72 }); k.prop('candlestick', 0.2, y, 0, 0); d.candle(0.2, y + 0.2, 0, true, 1.5); k.prop('bowl', -0.18, y, 0, 0); }, UP); k.at(0, 0, 0, () => { k.prop('chest', bed, 0, pz + 1.15, 0); d.rug(m + s * 0.5, front - 2.4, 1.3, 0.95, 0.1, i); }, UP);
    // (a second bed along the partition, a lantern, a chair by the light)
    d.lantern(a + w * 0.52, UP + 2.0, front - 2.0, h.eave + 0.4, 6);
    k.at(a + s * 1.9, front - 1.35, Math.PI, () => d.bed(CLOTHS[(i * 3 + 4) % 8], 1.0), UP); k.at(0, 0, 0, () => { k.prop('chair', b - s * 1.9, 0, pz + 0.7, 0.4 * s); }, UP);
  }
  // The passage: a long runner, sconces, a linen press; behind the hearth's end, the good room.
  k.at(0, 0, 0, () => { d.rug((x0 + x1) / 2, -2.3, 5.4, 1.0, 0, 3); k.prop('commode', e * 1.2, 0, back + 0.32, 0); k.prop('delft', e * 1.2, 1.21, back + 0.3, 0); d.solid(1.2, 1.2, 0.6, e * 1.2, 0.6, back + 0.32); k.prop('cabinet', -e * -0 + hx * 1.1, 0, back + 0.6, 0, { s: 0.9 }); d.solid(1.5, 2, 1, hx * 1.1, 1, back + 0.55); }, UP);
  for (const x of [x0 + w * 0.12, x0 + w * 0.6, x0 + w * 1.12, x0 + w * 1.6]) k.at(x, pz - 0.05, Math.PI, () => d.sconce(1.6, false, 3.4), UP);
  k.at(hx * (W / 2 - 1.15), back + 0.85, e > 0 ? Math.PI / 2 : -Math.PI / 2, () => d.bed(CLOTH.plum, 1.35), UP); bedside(h, hx * (W / 2 - 1.2), back + 1.9, UP, name);
}

/** The Adventurers' Guild stands on the plan its windows and tower leave it (rooms/guild.ts). */
function guildHall(h: House) {
  const { k, W, D, eave } = h, T = 0.27, OAK: Look = { tint: '#9c8268' }, back = -D / 2, right = W / 2, split = 4.45, span = D / 2 + 0.62;
  const wallLook: Look = { tint: '#dcc8a4' };
  h.bones = true;
  k.slab('waxed', [-W / 2, 0, -D / 2], [0, 0, 1], [1, 0, 0], D, W, 0.12, { tint: '#b8a48e' });
  k.box('flags', GUILD.door.w, 0.12, 0.7, 0, -0.045, D / 2 + 0.35, { tint: '#b7ab98', solid: false });
  for (const s of ['w', 'e', 'n', 's'] as Side[]) {
    const side = s === 'w' || s === 'e', at = wallAt(h, s), half = side ? D / 2 : W / 2 + 0.62;
    const hole = (up: boolean) => h.lights.filter((q) => q.side === s && q.up === up).map((q) => ({ at: q.at, w: q.w, y0: q.y0, y1: q.y1, clear: 0.72, dark: false }));
    k.wall('limewash', s, at, -half, half, -0.12, split, T, [...hole(false), ...(s === 's' ? [{ at: 0, w: GUILD.door.w, y0: -0.12, y1: GUILD.door.h - FLOOR, clear: 0, dark: true }] : [])], { tint: '#e0d2b6' });
    k.wall('limewash', s, at, -half, half, split, eave, T + 0.35, hole(true), wallLook);
    // Panelling up to the sills, and frames in every light.
    const run = side ? D : W;
    for (const [a, b] of s === 's' ? [[-run / 2, -GUILD.door.w / 2 - 0.25], [GUILD.door.w / 2 + 0.25, run / 2]] : [[-run / 2, run / 2]]) {
      const len = b - a, n = Math.round(len / 0.62);
      against(h, s, (a + b) / 2, () => {
        k.box('joinery', len, 1.2, 0.03, 0, 0.6, 0.015, { tint: '#8a7058', edge: 0 });
        for (let i = 0; i <= n; i++) k.box('joinery', 0.09, 1.2, 0.05, -len / 2 + (len * i) / n, 0.6, 0.03, { tint: '#9c8268', solid: false });
        for (const y of [0.07, 0.62, 1.2]) k.box('joinery', len, y > 1 ? 0.07 : 0.12, y > 1 ? 0.09 : 0.05, 0, y, 0.035, { tint: '#9c8268', solid: false });
      });
    }
    for (const q of h.lights) if (q.side === s) against(h, s, q.at, () => {
      const L: Look = { ...OAK, solid: false }, tall = q.y1 - q.y0, z = -T + 0.05, mid = (q.y0 + q.y1) / 2;
      for (const e of [-1, 1]) k.box('joinery', 0.09, tall, 0.1, e * (q.w / 2 - 0.045), mid, z, L);
      for (const y of [q.y0 + 0.045, q.y1 - 0.045, q.y0 + tall * 0.62]) k.box('joinery', q.w, 0.09, 0.1, 0, y, z, L);
      for (const e of [-1, 1]) k.box('joinery', 0.06, tall, 0.08, (e * q.w) / 6, mid, z, L);
      k.box('joinery', q.w + 0.3, 0.07, T + 0.2, 0, q.y0 - 0.035, -T / 2 + 0.1, { tint: '#b09a80', solid: false });
    });
    k.beam('joinery', side ? [at, split, -D / 2] : [-W / 2, split, at], side ? [at, split, D / 2] : [W / 2, split, at], 0.2, 0.3, OAK);
  }
  // The great roof, on six trusses.
  const ridge = eave + 5.7, slope = Math.hypot(span, ridge - eave), a = (ridge - eave) / slope, b = span / slope;
  for (const s of [-1, 1]) {
    k.slab('boards', [s < 0 ? W / 2 + 0.4 : -W / 2 - 0.4, eave, s * span], [s < 0 ? -1 : 1, 0, 0], [0, a, -s * b], W + 0.8, slope, 0.1, { tint: '#a08c74' });
    k.slab('limewash', [-W / 2, eave, 0], [1, 0, 0], [0, 0, 1], 0.001, 0.001, 0.001, wallLook);
    for (let j = 0; j < 14; j++) k.box('limewash', 0.24, 5.7 / 14, span * 2 * (1 - j / 14), s * (W / 2 + 0.13), eave + (5.7 * (j + 0.5)) / 14, 0, { ...wallLook, edge: 0 });
    for (const f of [0.3, 0.62]) k.beam('joinery', [-W / 2, eave + 5.7 * f - 0.08, s * span * (1 - f)], [W / 2, eave + 5.7 * f - 0.08, s * span * (1 - f)], 0.2, 0.24, OAK);
  }
  for (let i = 0; i < 7; i++) {
    const x = -W / 2 + 0.3 + ((W - 0.6) * i) / 6;
    k.beam('joinery', [x, eave - 0.1, -D / 2], [x, eave - 0.1, D / 2], 0.28, 0.34, OAK, 0.02); k.beam('joinery', [x, eave, 0], [x, ridge - 0.1, 0], 0.22, 0.22, OAK);
    for (const s of [-1, 1]) { k.beam('joinery', [x, eave, s * (span - 0.1)], [x, ridge - 0.1, 0], 0.2, 0.26, OAK, 0.014); k.beam('joinery', [x, eave + 0.2, s * 0.1], [x, eave + 2.9, s * span * 0.46], 0.15, 0.17, OAK); k.beam('joinery', [x, eave - 1.3, s * (D / 2 - 0.06)], [x, eave - 0.25, s * (D / 2 - 1.2)], 0.17, 0.2, OAK); }
  }
  // The foot of the bell tower comes through the far corner.
  k.box('flags', 4.4, eave + 3, 1.55, right - 2.2, (eave + 3) / 2, back + 0.72, { tint: '#c6b89e' }); h.solid(4.4, eave, 1.55, right - 2.2, eave / 2, back + 0.72);
  for (const s of [-1, 1]) k.beam('joinery', [s * (GUILD.door.w / 2 + 0.1), 0, D / 2 - 0.05], [s * (GUILD.door.w / 2 + 0.1), GUILD.door.h, D / 2 - 0.05], 0.22, 0.2, OAK); k.beam('joinery', [-GUILD.door.w / 2 - 0.4, GUILD.door.h + 0.02, D / 2 - 0.05], [GUILD.door.w / 2 + 0.4, GUILD.door.h + 0.02, D / 2 - 0.05], 0.28, 0.26, OAK);
  k.block(GUILD.door.w, GUILD.door.h, 0.05, 0, GUILD.door.h / 2, D / 2 + 0.3);
  guild(h);
  const up = 3.8;
  h.act(0, 0.5, back + 1.4, 3.0, 'Read the Quest Wall', ['guild', 'wall']); h.act(0.6, up + 0.4, back + 4.4, 2.4, 'Study the Hunt Map', ['guild', 'map']);
  h.act(-3.6, up + 0.4, back + 1.3, 1.8, 'Read the Rank Ladder', ['guild', 'ladder']); h.act(right - 2.9, up + 0.4, back + 3.5, 1.8, 'Trade Guild Marks with the Quartermaster', ['guild', 'quartermaster']);
}

import type { DisciplineDef } from '../paths/data';
import { NODE_COST, TIER_GATE, treeOf, type Paths, type Tree, type TreeNode } from '../paths/paths';
import { ROSTER } from '../paths/roster';
import { emblemIcon } from './icons';
import { EMBLEMS } from './art/emblems';

export const ICONS: Record<string, string> = {
  gale: 'M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h8',
  cross: 'M5 3l11 11M19 3L8 14M13 17l4-4M7 13l4 4M16 16l4 4M8 16l-4 4',
  boundary: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM12 7v10M8 11h8',
  dawnblade: 'M12 2v14M9 16h6M12 16v5M5 6l2 1.5M19 6l-2 1.5M4 11h2.5M17.5 11H20',
  warbreaker: 'M6 21L16 7M13 4c5 0 7 3 7 7-4 0-6-1-7-3z',
  oathbreaker: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8 8l8 8M16 8l-4 4',
  pyromancer: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 1 1 2 2 2 3 1-2 1-4 1-7z',
  windcaller: 'M4 12a8 8 0 1 1 8 8M8 12a4 4 0 1 1 4 4M12 12h.01',
  cryomancer: 'M12 2v20M3.5 7l17 10M20.5 7l-17 10M9 4l3 2 3-2M9 20l3-2 3 2',
  lightbinder: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  shadowcaller: 'M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z',
  voidwalker: 'M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  herbalism: 'M5 19C5 10 11 5 20 4c-1 9-6 15-15 15zM5 19l8-8',
  dungeoneering: 'M5 21V10a7 7 0 0 1 14 0v11M3 21h18M9 21v-4a3 3 0 0 1 6 0v4',
  smithing: 'M4 20l8-8M10 6l4-3 7 7-3 4-3-1-3 3-4-4 3-3z',
  cooking: 'M4 10h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6zM8 7c0-1 1-2 1-3M12 7c0-1 1-2 1-3M16 7c0-1 1-2 1-3',
  runecraft: 'M12 3l7 9-7 9-7-9zM12 3v18M8 9l8 6',
  beastbinding: 'M6 14c0-4 3-7 6-7s6 3 6 7-3 6-6 6-6-2-6-6zM8 7L6 3M16 7l2-4M10 13h.01M14 13h.01',
  tailoring: 'M18 3L6 15M17 2a2 2 0 1 1 3 3M6 15c-3 1-3 5 0 6s5-2 3-5M14 9c4 0 7 2 7 6',
  jewelcrafting: 'M7 4h10l4 5-9 12L3 9zM3 9h18M9 4l3 5 3-5M12 9v12',
  prospecting: 'M3 21l9-9M14 4l6 6M11 7l6-3 3 3-3 6-6-6zM15 15l5 5',
  legendaryHero: 'M3 18h18M4 18l-1-10 5 4 4-8 4 8 5-4-1 10M12 13v2',
};

// The roster's classes carry their own emblems.
for (const s of ROSTER) if (s.icon) ICONS[s.id] = s.icon;

/** Hex values of the discipline colour tokens (the canvas and HUD can't read CSS variables). */
export const HEX: Record<string, string> = {
  '--c-gale': '#6fd6c6', '--c-fire': '#ff8246', '--c-frost': '#9cc8ff', '--c-wind': '#b7e38a', '--c-herb': '#8fcf6a',
  '--c-steel': '#aeb8cc', '--c-ward': '#5fa8ff', '--c-light': '#ffe08a', '--c-shadow': '#b48cff', '--c-blood': '#d8574a', '--c-gold': '#d9b15a',
  '--c-earth': '#d09a5a', '--c-tide': '#4fc3e0', '--c-storm': '#b0a4ff',
};

/** Hotbar icon for a skill: its painted emblem (ui/art/emblems.ts) with the rank as pips. */
export function skillIcon(discId: string, color: string, name: string, rank: number, key = `${discId}:${name}`) {
  const c = HEX[color] ?? '#d9b15a';
  const pips = Array.from({ length: 5 }, (_, i) => `<circle cx="${22 + (i - 2) * 5.2}" cy="41.2" r="1.9" fill="${i < rank ? c : '#2a2420'}" stroke="#120c08" stroke-width="0.7"/>`).join('');
  return `<svg viewBox="0 0 44 44" aria-hidden="true"><image href="${emblemIcon(key)}" x="0" y="-1" width="44" height="44"/>${rank > 0 ? pips : ''}</svg>`;
}

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export function hexA(hex: string, a: number) {
  const h = hex.trim().replace('#', '');
  const v = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
}

/** The skill's emblem (ui/icons.ts) as an image, null until it has loaded. */
const emblemImgs = new Map<string, HTMLImageElement>();
function emblemImg(key: string, ready: () => void) {
  if (!EMBLEMS[key]) return null;
  let img = emblemImgs.get(key);
  if (!img) {
    img = new Image();
    img.src = emblemIcon(key);
    emblemImgs.set(key, img);
  }
  if (img.complete && img.naturalWidth) return img;
  img.addEventListener('load', ready, { once: true });
  return null;
}

// The tree's layout: the first lesson at the top, then three columns (the
// branches) with a row for each level that opens. Every tree reads the same way.
const COL = 336, GAP = 108, ROW = 96, TOP = 128;
const VIEW = { x0: -570, y0: -46, x1: 500, y1: TOP + ROW * 5 + 62 };
const SANS = '"Alegreya Sans", sans-serif';

function layout(t: Tree) {
  for (const n of t.nodes) {
    if (n.type === 'center') { n.x = 0; n.y = 0; continue; }
    n.x = (n.branch - 1) * COL + (n.type === 'cap' ? 0 : (n.k - (n.len - 1) / 2) * GAP);
    n.y = TOP + (n.tier - 1) * ROW;
  }
}

/** Half the node's size on the page. */
const SIZE: Record<TreeNode['type'], number> = { center: 24, minor: 7, notable: 11, active: 21, choice: 13, keystone: 15, cap: 20 };

export class TreeView {
  hover: TreeNode | null = null;
  selected = 'c';
  onSelect?: (n: TreeNode) => void;
  onHover?: (n: TreeNode | null, anchor?: DOMRect) => void;
  private ctx: CanvasRenderingContext2D;
  private tree: Tree;
  private cam = { s: 1, ox: 0, oy: 0 };
  private raf = 0;
  private pulse: { n: TreeNode; t0: number } | null = null;
  private col: string;
  private ro: ResizeObserver;
  private alive = true;

  constructor(private cv: HTMLCanvasElement, private d: DisciplineDef, private paths: Paths) {
    this.ctx = cv.getContext('2d')!;
    this.tree = treeOf(d)!;
    layout(this.tree);
    this.col = getComputedStyle(cv).getPropertyValue(d.color).trim() || '#d9b15a';
    cv.addEventListener('mousemove', (e) => {
      const n = this.pick(e);
      if (n === this.hover) return;
      this.hover = n;
      cv.style.cursor = n ? 'pointer' : 'default';
      this.onHover?.(n, n ? this.screenRect(n) : undefined);
      this.redraw();
    });
    cv.addEventListener('mouseleave', () => { this.hover = null; this.onHover?.(null); this.redraw(); });
    cv.addEventListener('click', (e) => {
      const n = this.pick(e);
      if (!n) return;
      this.selected = n.id;
      this.onSelect?.(n);
      this.redraw();
    });
    this.ro = new ResizeObserver(this.redraw);
    this.ro.observe(cv);
    document.fonts?.ready.then(this.redraw);
    this.redraw();
  }

  dispose() {
    this.onHover?.(null);
    this.alive = false;
    this.ro.disconnect();
    cancelAnimationFrame(this.raf);
  }

  node(id: string) {
    return this.tree.map[id];
  }

  /** A ring spreads once from a node just learned. */
  burst(n: TreeNode | undefined, _strength = 1) {
    if (n) this.pulse = { n, t0: performance.now() };
    this.redraw();
  }

  /** Draw once on the next frame: the page only changes when you do something. */
  redraw = () => {
    if (!this.alive) return;
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => {
      this.draw();
      if (this.pulse) this.redraw();
    });
  };

  private pick(e: MouseEvent) {
    const r = this.cv.getBoundingClientRect(), dpr = this.cv.width / (r.width || 1);
    const x = ((e.clientX - r.left) * dpr - this.cam.ox) / this.cam.s;
    const y = ((e.clientY - r.top) * dpr - this.cam.oy) / this.cam.s;
    // (the name below a node counts as the node)
    return this.tree.nodes.find((n) => Math.abs(n.x! - x) < GAP / 2 - 2 && y > n.y! - 26 && y < n.y! + 60) ?? null;
  }

  private screenRect(n: TreeNode) {
    const r = this.cv.getBoundingClientRect(), ratio = r.width / (this.cv.width || 1), radius = 24 * this.cam.s * ratio;
    return new DOMRect(r.left + (n.x! * this.cam.s + this.cam.ox) * ratio - radius, r.top + (n.y! * this.cam.s + this.cam.oy) * ratio - radius, radius * 2, radius * 2);
  }

  private draw() {
    const { cv, ctx: c, d, tree: t, paths: P } = this;
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const bw = VIEW.x1 - VIEW.x0, bh = VIEW.y1 - VIEW.y0, s = Math.min(w / bw, h / bh, 1.35 * dpr);
    this.cam = { s, ox: (w - bw * s) / 2 - VIEW.x0 * s, oy: Math.min(8 * dpr, (h - bh * s) / 2) - VIEW.y0 * s };
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.setTransform(s, 0, 0, s, this.cam.ox, this.cam.oy);
    c.textAlign = 'center';
    c.lineCap = c.lineJoin = 'round';

    // The levels down the side, and the branch names over their columns.
    const level = P.level(d.id);
    for (let i = 1; i <= 6; i++) {
      const y = TOP + (i - 1) * ROW, open = level >= TIER_GATE[i];
      c.textAlign = 'left';
      c.font = `400 14px ${SANS}`;
      c.fillStyle = open ? '#a9a8a2' : '#62615d';
      c.fillText(`Level ${TIER_GATE[i]}`, VIEW.x0 + 4, y + 5);
    }
    c.textAlign = 'center';
    d.branches!.forEach((b, i) => {
      c.font = `700 17px ${SANS}`;
      c.fillStyle = '#edece8';
      c.fillText(b.name, (i - 1) * COL, TOP - 42);
      c.strokeStyle = 'rgba(237,236,232,0.18)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo((i - 1) * COL - GAP * 1.42, TOP - 30);
      c.lineTo((i - 1) * COL + GAP * 1.42, TOP - 30);
      c.stroke();
    });

    for (const n of t.nodes) if (n.parent) this.link(t.map[n.parent], n);
    for (const n of t.nodes) this.nodeShape(n);
    for (const n of t.nodes) this.nodeName(n);

    if (this.pulse) {
      const k = (performance.now() - this.pulse.t0) / 600, { n } = this.pulse;
      if (k >= 1) this.pulse = null;
      else {
        c.strokeStyle = hexA(this.col, 1 - k);
        c.lineWidth = 2;
        c.beginPath();
        c.arc(n.x!, n.y!, SIZE[n.type] + k * 26, 0, 7);
        c.stroke();
      }
    }
  }

  private link(a: TreeNode, b: TreeNode) {
    const c = this.ctx, P = this.paths, id = this.d.id;
    const on = P.has(id, a.id) && P.has(id, b.id);
    c.strokeStyle = on ? this.col : P.open(id, b) ? 'rgba(237,236,232,0.34)' : 'rgba(237,236,232,0.13)';
    c.lineWidth = on ? 2 : 1;
    const ya = a.y! + SIZE[a.type], yb = b.y! - SIZE[b.type];
    c.beginPath();
    if (a.type === 'center') {
      // The first two hang from the line under their branch's name.
      c.moveTo(b.x!, TOP - 30);
      c.lineTo(b.x!, yb);
    } else {
      c.moveTo(a.x!, ya);
      c.lineTo(b.x!, yb);
    }
    c.stroke();
  }

  private nodeShape(n: TreeNode) {
    const c = this.ctx, { d, paths: P, col } = this, r = SIZE[n.type];
    const on = P.has(d.id, n.id), can = !on && P.canLearn(d.id, n);
    const edge = on ? col : can ? '#edece8' : '#5b5a57';
    c.save();
    c.translate(n.x!, n.y!);
    const shape = (k: number) => {
      c.beginPath();
      if (n.type === 'keystone' || n.type === 'cap') {
        c.moveTo(0, -k * 1.2); c.lineTo(k * 1.2, 0); c.lineTo(0, k * 1.2); c.lineTo(-k * 1.2, 0);
        c.closePath();
      } else c.arc(0, 0, k, 0, 7);
    };
    shape(r);
    c.fillStyle = '#17181b';
    c.fill();
    if (on && n.type !== 'active' && n.type !== 'center') { c.fillStyle = col; c.fill(); }
    c.strokeStyle = edge;
    c.lineWidth = on || can ? 2 : 1.5;
    c.stroke();
    if (n.type === 'active') {
      const img = emblemImg(`${d.id}:${n.name}`, this.redraw);
      if (img) {
        c.save();
        c.globalAlpha = on ? 1 : can ? 0.75 : 0.3;
        if (!on) c.filter = 'grayscale(1)';
        c.beginPath();
        c.arc(0, 0, r - 1.5, 0, 7);
        c.clip();
        c.drawImage(img, -r - 3, -r - 3, r * 2 + 6, r * 2 + 6);
        c.restore();
      }
    } else if (n.type === 'center') {
      c.save();
      c.scale(1.3, 1.3);
      c.translate(-12, -12);
      c.strokeStyle = on ? col : '#8d8c86';
      c.lineWidth = 1.4;
      c.stroke(new Path2D(ICONS[d.id] ?? ICONS.runecraft));
      c.restore();
    } else if (n.type === 'choice') {
      // One of two: a line down the middle.
      c.strokeStyle = on ? '#17181b' : edge;
      c.beginPath();
      c.moveTo(0, -r); c.lineTo(0, r);
      c.stroke();
    }
    // A skill's five ranks.
    const v = P.node(d.id, n.id);
    if (v && n.type === 'active') {
      for (let i = 0; i < 5; i++) {
        c.fillStyle = i < v.r ? '#edece8' : 'rgba(237,236,232,0.22)';
        c.fillRect(-15 + i * 6.4, r + 5, 4.6, 2.5);
      }
    }
    if (this.selected === n.id || this.hover === n) {
      shape(r + 5);
      c.strokeStyle = this.selected === n.id ? '#ffffff' : 'rgba(255,255,255,0.5)';
      c.lineWidth = 1.5;
      c.stroke();
    }
    c.restore();
  }

  private nodeName(n: TreeNode) {
    if (n.type === 'center') return;
    const c = this.ctx, { d, paths: P } = this;
    const on = P.has(d.id, n.id), can = !on && P.canLearn(d.id, n);
    c.font = `${on ? 500 : 400} 13.5px ${SANS}`;
    c.fillStyle = on ? '#edece8' : can ? '#c9c8c2' : '#74736f';
    const wide = n.type === 'cap' ? 260 : GAP - 8;
    const lines: string[] = [];
    for (const word of n.name.replace('|', ' or ').split(' ')) {
      const last = lines[lines.length - 1];
      if (last !== undefined && c.measureText(`${last} ${word}`).width <= wide) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    // (every name in a row starts on the same line)
    const y = n.y! + (n.type === 'cap' ? 44 : 38);
    lines.slice(0, 3).forEach((l, i) => {
      // (the links pass behind the words)
      const lw = c.measureText(l).width;
      c.clearRect(n.x! - lw / 2 - 5, y - 12 + i * 14, lw + 10, 16);
      c.fillText(l, n.x!, y + i * 14);
    });
  }
}

/** A discipline whose tree isn't written yet, or isn't known: one line of text. */
export function drawSealed(cv: HTMLCanvasElement, learned: boolean) {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.max(1, Math.round(r.width * dpr));
  cv.height = Math.max(1, Math.round(r.height * dpr));
  const c = cv.getContext('2d')!;
  c.fillStyle = '#7d7c77';
  c.textAlign = 'center';
  c.font = `${17 * dpr}px ${SANS}`;
  c.fillText(learned ? 'This tree is not written yet' : 'Learn it to see its tree', cv.width / 2, cv.height / 2);
}

export { NODE_COST };

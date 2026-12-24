// The music. It follows what is happening: roads and villages by day, quieter
// pieces at night, a theme for each kind of country, taverns, the deep places,
// then drums when a fight turns serious, more for a raid, most for a boss.
// Out in the world a piece plays once and is followed by a minute or two of only
// the wind; a fight breaks in at once and afterwards the old piece picks up
// where it left off. Pieces are streamed, never held in memory.
import BANK from './bank.json';
import { audio } from './engine';

export type Piece = keyof typeof BANK.music;
export type Mood = 'title' | 'village' | 'evening' | 'night' | 'road' | 'forest' | 'mountain' | 'desert' | 'sea' | 'city' | 'tavern' | 'feast' | 'cave' | 'crypt' | 'dark' | 'camp' | 'fight' | 'raid' | 'boss' | 'quiet';

export const MOODS: Record<Mood, { pieces: Piece[]; vol: number; /** seconds of silence between pieces */ rest: [number, number]; fade: number; /** breaks in at once */ urgent?: boolean }> = {
  title: { pieces: ['title'], vol: 0.8, rest: [2, 4], fade: 2 },
  village: { pieces: ['village1', 'village2', 'village3'], vol: 0.5, rest: [35, 80], fade: 5 },
  evening: { pieces: ['evening', 'night2'], vol: 0.5, rest: [35, 80], fade: 5 },
  night: { pieces: ['night1', 'night2'], vol: 0.45, rest: [60, 130], fade: 6 },
  road: { pieces: ['road1', 'road2', 'road3'], vol: 0.5, rest: [45, 110], fade: 5 },
  forest: { pieces: ['forest', 'road1'], vol: 0.48, rest: [45, 110], fade: 5 },
  mountain: { pieces: ['mountain', 'night1'], vol: 0.5, rest: [45, 100], fade: 5 },
  desert: { pieces: ['desert'], vol: 0.5, rest: [50, 110], fade: 5 },
  sea: { pieces: ['sea', 'road3'], vol: 0.52, rest: [40, 90], fade: 5 },
  city: { pieces: ['city', 'village1'], vol: 0.48, rest: [30, 75], fade: 5 },
  tavern: { pieces: ['tavern'], vol: 0.55, rest: [4, 9], fade: 2.5 },
  feast: { pieces: ['feast', 'tavern'], vol: 0.6, rest: [4, 9], fade: 3 },
  cave: { pieces: ['cave'], vol: 0.5, rest: [30, 60], fade: 4 },
  crypt: { pieces: ['crypt', 'ladder', 'cave'], vol: 0.55, rest: [25, 55], fade: 4 },
  dark: { pieces: ['dark', 'crypt'], vol: 0.6, rest: [15, 35], fade: 4 },
  camp: { pieces: ['camp'], vol: 0.5, rest: [10, 20], fade: 3.5 },
  fight: { pieces: ['fight1', 'fight2'], vol: 0.62, rest: [0, 0], fade: 1.1, urgent: true },
  raid: { pieces: ['raid', 'fight2'], vol: 0.68, rest: [0, 0], fade: 1.4, urgent: true },
  boss: { pieces: ['boss1', 'boss2'], vol: 0.75, rest: [0, 0], fade: 0.9, urgent: true },
  quiet: { pieces: [], vol: 0, rest: [5, 5], fade: 3 },
};

interface Deck { piece: Piece; el: HTMLAudioElement; gain: GainNode; vol: number; ending: number }

export class Score {
  mood: Mood = 'quiet';
  /** what is playing, or was last asked for (tests) */
  piece: Piece | null = null;
  private deck: Deck | null = null;
  private old: Deck[] = [];
  private rest = 0;
  private held = 0;
  private want: Mood = 'quiet';
  private spot = new Map<Piece, number>();
  private last = new Map<Mood, Piece>();
  private duck = 1;
  private asked: Piece | null = null;
  private sting: { el: HTMLAudioElement; left: number } | null = null;

  /** Ask for a boss's own piece the next time a boss fight starts. */
  boss(piece: Piece | null) {
    this.asked = piece;
  }

  /** Every frame, with what is going on. `quietly` while a film or a talk has the floor. */
  update(dt: number, want: Mood, quietly = 1) {
    // Calm moods wait a moment before they take over, so a step over a border doesn't flap.
    if (want !== this.want) (this.want = want), (this.held = 0);
    this.held += dt;
    const now = MOODS[this.want].urgent || this.mood === 'quiet' || this.mood === 'title';
    if (this.want !== this.mood && (now || this.held > (MOODS[this.mood].urgent ? 1.5 : 4))) this.turn(this.want);
    if (this.sting) quietly *= 0.12;
    if (this.sting && (this.sting.left -= dt) <= 0) this.sting = null;
    this.duck += (quietly - this.duck) * (1 - Math.exp(-dt * 3));
    const out = audio.out('music');
    if (!out) return;
    if (this.deck) {
      const d = this.deck, m = MOODS[this.mood];
      d.vol = Math.min(1, d.vol + dt / m.fade);
      d.gain.gain.value = d.vol * d.vol * m.vol * this.duck;
      if (d.el.ended || d.el.error) this.done(d);
    } else if (MOODS[this.mood].pieces.length && (this.rest -= dt) <= 0) this.play(out);
    for (const d of this.old) {
      d.vol = Math.max(0, d.vol - dt / d.ending);
      d.gain.gain.value = d.vol * d.vol * 0.6 * this.duck;
      if (d.vol <= 0) this.drop(d);
    }
    this.old = this.old.filter((d) => d.vol > 0);
  }

  private turn(to: Mood) {
    const was = MOODS[this.mood], m = MOODS[to];
    this.mood = to;
    // The same piece does for both places: let it play on.
    if (this.deck && m.pieces.includes(this.deck.piece) && !m.urgent) return;
    if (this.deck) {
      if (!was.urgent) this.spot.set(this.deck.piece, this.deck.el.currentTime);
      this.deck.ending = m.urgent ? 0.8 : Math.max(2, was.fade * 0.7);
      this.old.push(this.deck);
      this.deck = null;
    }
    // After a fight, a breath first.
    this.rest = m.urgent ? 0 : was.urgent ? 6 : 1.2;
    this.pick();
  }
  /** Choose what comes next; the bank says the choice even when nothing can be heard. */
  private pick() {
    const list = MOODS[this.mood].pieces;
    if (this.mood === 'boss' && this.asked) this.piece = this.asked;
    else {
      const half = list.find((p) => this.spot.has(p)), fresh = list.filter((p) => p !== this.last.get(this.mood));
      this.piece = half ?? (fresh.length ? fresh : list)[Math.floor(Math.random() * (fresh.length || list.length))] ?? null;
    }
    if (this.piece) this.last.set(this.mood, this.piece);
  }
  private play({ c, o }: { c: AudioContext; o: GainNode }) {
    if (!this.piece) this.pick();
    const piece = this.piece;
    if (!piece) return;
    const el = new Audio(`/assets/audio/music/${piece}.ogg`), gain = c.createGain();
    el.preload = 'auto';
    // A place's one tune goes round; pieces that take turns end and give way.
    el.loop = !!MOODS[this.mood].urgent;
    gain.gain.value = 0;
    c.createMediaElementSource(el).connect(gain).connect(o);
    const from = this.spot.get(piece) ?? 0;
    this.spot.delete(piece);
    if (from > 5 && from < BANK.music[piece] - 25) el.currentTime = from;
    void el.play().catch(() => {});
    this.deck = { piece, el, gain, vol: 0, ending: 3 };
  }
  private done(d: Deck) {
    this.drop(d);
    this.deck = null;
    const [a, b] = MOODS[this.mood].rest;
    this.rest = a + Math.random() * (b - a);
    this.piece = null;
    this.pick();
  }
  private drop(d: Deck) {
    d.el.pause();
    d.gain.disconnect();
    // (lets go of the stream; an element with a source is otherwise kept)
    d.el.removeAttribute('src');
    d.el.load();
  }

  /** A short piece over the top of everything: a victory, a death. */
  over(piece: 'victory' | 'defeat') {
    this.piece = piece;
    const out = audio.out('music');
    if (!out) return;
    this.sting?.el.pause();
    const el = new Audio(`/assets/audio/music/${piece}.ogg`), g = out.c.createGain();
    g.gain.value = 0.7;
    out.c.createMediaElementSource(el).connect(g).connect(out.o);
    void el.play().catch(() => {});
    this.sting = { el, left: BANK.music[piece] };
  }
}

/** What is going on, for `moodOf`. */
export interface Going {
  title: boolean;
  mode: 'overworld' | 'dungeon' | 'interior' | 'dark';
  /** regionDefinitions.ts `music` */
  country: string;
  biome: string;
  night: number;
  hour: number;
  room?: string;
  inTown: boolean;
  woods: number;
  sea: number;
  /** an orc camp is near and still held */
  camp: boolean;
  feast: boolean;
  /** 0 calm .. 1 and over a real fight (voices.ts) */
  heat: number;
  raid: boolean;
  boss: boolean;
  dead: boolean;
}
let fighting = false;
export function moodOf(g: Going): Mood {
  if (g.title) return 'title';
  if (g.dead) return 'quiet';
  if (g.boss) return 'boss';
  // Drums start for a real fight and stay until it is well over.
  fighting = g.heat > (fighting ? 0.25 : 1);
  if (g.raid) return 'raid';
  if (fighting) return 'fight';
  if (g.mode === 'dark') return 'dark';
  if (g.mode === 'dungeon') return 'crypt';
  if (g.mode === 'interior') {
    if (g.room === 'tavern') return 'tavern';
    if (['sanctum', 'undercity'].includes(g.room ?? '')) return 'crypt';
    if (g.room === 'palace' || g.room === 'throne' || g.room === 'temple' || g.room === 'library') return 'city';
  }
  if (g.feast) return 'feast';
  if (g.camp) return 'camp';
  const late = g.hour >= 21.5 || g.hour < 5.5;
  if (g.country === 'demon') return 'dark';
  if (g.country === 'desert') return 'desert';
  if (g.country === 'mountain') return g.biome === 'cave' ? 'cave' : 'mountain';
  if (late) return 'night';
  if (g.country === 'city') return g.hour >= 18.5 ? 'evening' : 'city';
  if (g.sea > 0.35 || g.country === 'sea') return 'sea';
  if (g.inTown) return g.hour >= 18.5 ? 'evening' : 'village';
  if (g.biome === 'forest' || g.biome === 'jungle' || g.woods > 0.55) return 'forest';
  return g.hour >= 18.5 ? 'evening' : 'road';
}

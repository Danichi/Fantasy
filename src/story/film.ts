import './film.css';

// Films: short painted cutscenes that play full screen. Today these are the boss
// intros. The first questline's story films are kept in assets-src/film (with
// the prologue's captions), out of the shipped game: to use one again, move it
// back to public/assets/film, name it in FilmId and give it an entry in FILMS.
// Esc or the Skip button ends a film early. Tests and fast mode skip them.

export type FilmId = `boss-${BossFilm}`;

/** Bosses with an intro film, the first time their bar comes up (see bossFilmFor). */
export type BossFilm =
  | 'grukk' | 'edric' | 'rustKnight' | 'hollowThane' | 'motherOoze' | 'varga'
  | 'delver' | 'circleWraith' | 'greymane' | 'thornhorn' | 'kraken' | 'wyrm';

/** match: a piece of the boss bar's name; title and sub go up on the film's title card. */
export const BOSS_FILMS: Record<BossFilm, { match: string; title: string; sub: string }> = {
  grukk: { match: 'grukk', title: 'Grukk', sub: 'the Orc Warlord' },
  edric: { match: 'edric, the hollowed', title: 'Edric', sub: 'the Hollowed' },
  rustKnight: { match: 'rust knight', title: 'The Rust Knight', sub: 'warden of a fallen keep' },
  hollowThane: { match: 'hollow thane', title: 'The Hollow Thane', sub: 'who kept his oath' },
  motherOoze: { match: 'mother ooze', title: 'The Mother Ooze', sub: 'the slime that makes slimes' },
  varga: { match: 'varga', title: 'Varga One-Eye', sub: 'chieftain of the north road' },
  delver: { match: 'delver', title: 'The Delver', sub: 'the blind thing in the old mine' },
  circleWraith: { match: 'wrong circle', title: 'The Wraith of the Wrong Circle', sub: 'what the backwards wheel let in' },
  greymane: { match: 'greymane', title: 'Greymane', sub: 'the Wolf-Mother' },
  thornhorn: { match: 'thornhorn', title: 'Thornhorn', sub: 'the Antlered King' },
  kraken: { match: 'the kraken', title: 'The Kraken', sub: 'arms from below the keel' },
  wyrm: { match: 'storm wyrm', title: 'The Storm Wyrm', sub: 'the storm obeys it' },
};

/** The intro film for a boss bar's name, if it has one. */
export function bossFilmFor(name: string): FilmId | null {
  const n = name.toLowerCase();
  for (const [id, b] of Object.entries(BOSS_FILMS) as [BossFilm, (typeof BOSS_FILMS)[BossFilm]][]) if (n.includes(b.match)) return `boss-${id}`;
  return null;
}

/** lines: captions [start second, text] for the narration baked into a film;
 *  voiced: the film has a narration track (the music ducks under it) */
export const FILMS: Partial<Record<FilmId, { voiced?: boolean; lines: [number, string][] }>> = {};

export const filmUrl = (id: FilmId) => `${import.meta.env.BASE_URL}assets/film/${id}.mp4`;

let playing = 0;
/** a film is up (the world holds still under it) */
export const filmPlaying = () => playing > 0;

const SEEN_KEY = 'film:seen';
const seen = (): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
};

export interface FilmHandle {
  /** true if the film played (to the end or until skipped); false if it couldn't load */
  done: Promise<boolean>;
  skip(): void;
}

/** Play a film full screen. Resolves when it ends, is skipped, or fails to load
 *  (with whether it was shown). */
export function playFilm(id: FilmId): FilmHandle {
  const def = FILMS[id] ?? { lines: [] };
  const boss = id.startsWith('boss-') ? BOSS_FILMS[id.slice(5) as BossFilm] : null;
  const root = document.createElement('div');
  root.className = 'story-film' + (boss ? ' boss' : '');
  root.innerHTML = `<video playsinline preload="auto"></video><div class="film-bars"><i></i><i></i></div>${boss ? `<div class="film-title"><h1></h1><p></p></div>` : ''}<p class="film-cap"></p><button class="film-skip" type="button">Skip <kbd>Esc</kbd></button>`;
  if (boss) {
    root.querySelector('.film-title h1')!.textContent = boss.title;
    root.querySelector('.film-title p')!.textContent = boss.sub;
  }
  playing++;
  (document.getElementById('ui') ?? document.body).appendChild(root);
  const video = root.querySelector('video')!;
  const cap = root.querySelector('.film-cap') as HTMLElement;
  let finish!: (shown: boolean) => void;
  let over = false;
  let shown = false;
  const done = new Promise<boolean>((r) => (finish = r));
  const end = () => {
    if (over) return;
    over = true;
    playing--;
    window.removeEventListener('keydown', onKey, true);
    document.body.classList.remove('film-on');
    root.classList.remove('on');
    video.pause();
    try {
      const s = seen();
      s.add(id);
      localStorage.setItem(SEEN_KEY, JSON.stringify([...s]));
    } catch {}
    setTimeout(() => {
      root.remove();
      finish(shown);
    }, 700);
  };
  let line = -1;
  video.addEventListener('timeupdate', () => {
    let i = -1;
    for (let k = 0; k < def.lines.length; k++) if (video.currentTime >= def.lines[k][0]) i = k;
    if (i === line) return;
    line = i;
    cap.classList.remove('on');
    if (i >= 0 && def.lines[i][1]) {
      cap.textContent = def.lines[i][1];
      void cap.offsetWidth;
      cap.classList.add('on');
    }
  });
  // Esc skips (the story director also routes Esc here while a scene film plays).
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    end();
  };
  window.addEventListener('keydown', onKey, true);
  // The boss's name comes up a moment in.
  if (boss) setTimeout(() => root.classList.add('titled'), 1400);
  video.addEventListener('ended', end);
  video.addEventListener('error', () => {
    shown = false;
    end();
  });
  root.querySelector('.film-skip')!.addEventListener('click', (e) => {
    e.stopPropagation();
    end();
  });
  // (a stalled load shouldn't hold the story forever)
  const stall = setTimeout(() => {
    if (video.readyState < 2) end();
  }, 12000);
  video.addEventListener('playing', () => {
    shown = true;
    clearTimeout(stall);
  }, { once: true });
  video.src = filmUrl(id);
  if (def.voiced) document.body.classList.add('film-on');
  requestAnimationFrame(() => root.classList.add('on'));
  video.play().catch(() => {
    // Autoplay with sound refused: play muted rather than not at all.
    video.muted = true;
    video.play().catch(end);
  });
  return { done, skip: end };
}

export const filmSeen = (id: FilmId) => seen().has(id);

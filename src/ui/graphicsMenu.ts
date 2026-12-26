// The Graphics page of the Settings panel (title and pause screens), and the
// frame counter. Everything here applies at once and is remembered, except the
// screen effects, which need a restart (core/settings.ts).
import { G, graphicsChip, needsRestart, onGraphics, presetNow, Q, QUALITIES, setGraphics, usePreset, type Graphics, type Quality } from '../core/settings';

type Choice<K extends keyof Graphics> = [value: Graphics[K], label: string];
interface Row<K extends keyof Graphics = keyof Graphics> {
  key: K;
  label: string;
  hint: string;
  choices: Choice<K>[];
  /** only does something while the screen effects are on */
  fx?: boolean;
  /** how much turning it down helps: 2 a lot, 1 some */
  cost?: 1 | 2;
}
const row = <K extends keyof Graphics>(key: K, label: string, hint: string, choices: Choice<K>[], more: Partial<Row<K>> = {}) =>
  ({ key, label, hint, choices, ...more }) as unknown as Row;
const onOff: [boolean, string][] = [[false, 'Off'], [true, 'On']];

const PRESET: Record<Quality, [string, string]> = {
  verylow: ['Very low', 'Smoothest. Plain, short views, no grass or shadows.'],
  low: ['Low', 'Smooth on most laptops. Simple shadows and a little grass.'],
  balanced: ['Balanced', 'Good looks at a good speed. Made for laptops.'],
  medium: ['High', 'Full grass and far views. Wants a graphics card of its own.'],
  high: ['Ultra', 'Everything on. Wants a strong graphics card.'],
};

/** One plain line under the chip's name, when there is something to be done about it. */
const CHIP_ADVICE: Partial<Record<ReturnType<typeof graphicsChip>['kind'], string>> = {
  software: 'No graphics chip is in use, which is very slow. Turn on graphics acceleration in the browser settings, then restart the browser.',
  'built-in': 'If this computer has a second graphics chip, set the browser to High performance in Windows Settings, Display, Graphics.',
};

const SECTIONS: [string, Row[]][] = [
  ['Speed', [
    row('resolution', 'Resolution', 'How large the world is drawn. Edge smoothing fills in the rest, and menus always stay sharp.', [[0.5, '50%'], [0.6, '60%'], [0.67, '67%'], [0.75, '75%'], [0.8, '80%'], [0.9, '90%'], [1, '100%'], [1.25, '125%'], [1.5, '150%'], [2, '200%']], { cost: 2 }),
    row('autoResolution', 'Automatic resolution', 'Lowers the resolution for a while when frames come too slowly, then the dearest effects.', onOff),
    row('fpsTarget', 'Aim for', 'The frame rate automatic resolution tries to hold.', [[30, '30 fps'], [40, '40 fps'], [45, '45 fps'], [60, '60 fps'], [90, '90 fps'], [120, '120 fps']]),
    row('fpsLimit', 'Frame rate limit', 'A steady lower rate can feel better than a jumpy high one, and runs cooler.', [[0, 'None'], [30, '30 fps'], [45, '45 fps'], [60, '60 fps'], [90, '90 fps'], [120, '120 fps']]),
    row('showFps', 'Show frame rate', 'A small counter at the top of the screen.', onOff),
  ]],
  ['World', [
    row('viewDistance', 'View distance', 'How far off trees, houses and small things are drawn.', [['near', 'Near'], ['medium', 'Medium'], ['far', 'Far'], ['max', 'Very far']], { cost: 2 }),
    row('detail', 'Model detail', 'How near you must be before things show their finest models.', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], { cost: 2 }),
    row('grass', 'Grass and flowers', 'How thick, and how far out.', [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], { cost: 2 }),
    row('shadows', 'Shadows', 'Moving shadows of people, trees and houses near you.', [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], { cost: 2 }),
    row('reflections', 'River reflections', 'The banks and sky mirrored in still water.', onOff, { cost: 1 }),
    row('clouds', 'Clouds', 'How finely the clouds are drawn.', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], { cost: 1 }),
    row('particles', 'Particles', 'Sparks, dust and magic.', [['low', 'Few'], ['medium', 'Normal'], ['high', 'Many']], { cost: 1 }),
  ]],
  ['Effects', [
    row('effects', 'Screen effects', 'Haze, colour grading, wet ground and all the effects below. Needs a restart.', onOff, { cost: 2 }),
    row('antialias', 'Edge smoothing', '"Best" is a great deal slower than "Smooth".', [['off', 'Off'], ['smooth', 'Smooth'], ['best', 'Best']], { fx: true, cost: 2 }),
    row('ao', 'Corner shading', 'Soft dark where things meet.', onOff, { fx: true, cost: 1 }),
    row('bloom', 'Glow', 'Light spilling from fires and magic.', onOff, { fx: true, cost: 1 }),
    row('sunRays', 'Sun rays', 'Beams of sunlight past trees, roofs and arches, and the sun’s own glare.', onOff, { fx: true, cost: 1 }),
    row('airLight', 'Light in the haze', 'Lamps that glow in the night air, finer beams and mist.', onOff, { fx: true, cost: 1 }),
  ]],
  ['Characters', [
    row('hero', 'Your hero’s model', '"Full" is him exactly as made. "Light" is a simpler copy that is much quicker to draw. Presets never change this.', [['light', 'Light'], ['full', 'Full']], { cost: 2 }),
    row('creatures', 'Wolves up close', 'The finest wolf model within a few steps of you.', [['light', 'Light'], ['full', 'Full']], { cost: 1 }),
  ]],
];

/** Fill `body` with the page. `restart` saves if need be and starts the game again. */
export function graphicsInto(body: HTMLElement, restart: () => void) {
  body.innerHTML = `
    <div class="gfx-presets" role="radiogroup" aria-label="Preset">${QUALITIES.map((q) => `<button role="radio" data-preset="${q}">${PRESET[q][0]}</button>`).join('')}</div>
    <p class="ts-note gfx-about"></p>
    <p class="ts-note gfx-chip"></p>
    <div class="gfx-restart" hidden><span>Restart to finish changing the screen effects.</span><button>Restart now</button></div>
    ${SECTIONS.map(([name, rows]) => `<h3>${name}</h3>${rows.map((r) => `
      <div class="gfx-row" data-key="${r.key}">
        <div><b>${r.label}</b>${r.cost === 2 ? '<i title="Turning this down helps the most">Heavy</i>' : ''}<small>${r.hint}</small></div>
        <div class="gfx-pick"><button aria-label="${r.label}: less">‹</button><output></output><button aria-label="${r.label}: more">›</button></div>
      </div>`).join('')}`).join('')}`;
  const about = body.querySelector<HTMLElement>('.gfx-about')!, again = body.querySelector<HTMLElement>('.gfx-restart')!;
  const chip = graphicsChip();
  body.querySelector('.gfx-chip')!.textContent = (chip.name ? `Drawing with: ${chip.name}. ` : '') + (CHIP_ADVICE[chip.kind] ?? '');
  const presets = [...body.querySelectorAll<HTMLButtonElement>('[data-preset]')];
  const rows = SECTIONS.flatMap(([, list]) => list).map((r) => ({ r, el: body.querySelector<HTMLElement>(`[data-key="${r.key}"]`)! }));
  const at = (r: Row) => {
    const i = r.choices.findIndex(([v]) => v === G[r.key]);
    // (a value between the listed ones, such as a screen's own pixel ratio)
    return i >= 0 ? i : Math.max(0, r.choices.filter(([v]) => (v as number) <= (G[r.key] as number)).length - 1);
  };
  const show = () => {
    const now = presetNow();
    for (const b of presets) {
      const on = b.dataset.preset === now.name;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    }
    about.textContent = PRESET[now.name][1] + (now.custom ? ' With your own changes; pick it again to undo them.' : '');
    again.hidden = !needsRestart();
    for (const { r, el } of rows) {
      const i = at(r), [less, more] = el.querySelectorAll('button');
      el.querySelector('output')!.textContent = r.choices[i][1];
      const idle = (r.fx && !G.effects) || (r.key === 'fpsTarget' && !G.autoResolution);
      el.classList.toggle('idle', !!idle);
      less.disabled = idle || i === 0;
      more.disabled = idle || i === r.choices.length - 1;
    }
  };
  for (const b of presets) b.addEventListener('click', () => (usePreset(b.dataset.preset as Quality), show()));
  for (const { r, el } of rows)
    el.querySelectorAll('button').forEach((b, more) =>
      b.addEventListener('click', () => {
        const next = r.choices[at(r) + (more ? 1 : -1)];
        if (next) setGraphics({ [r.key]: next[0] });
        show();
      }),
    );
  again.querySelector('button')!.addEventListener('click', restart);
  show();
}

/** The frame counter. Call the result once a frame with the milliseconds since the last. `scale` is the resolution in use. */
export function fpsCounter(scale: () => number) {
  let el: HTMLElement | null = null, ms = 0, n = 0, worst = 0;
  const place = () => {
    if (G.showFps === !!el) return;
    el?.remove();
    el = null;
    if (!G.showFps) return;
    el = document.createElement('div');
    el.className = 'fps-counter';
    document.getElementById('ui')!.appendChild(el);
  };
  place();
  onGraphics(place);
  return (dtMs: number) => {
    if (!el) return;
    ms += dtMs;
    n++;
    worst = Math.max(worst, dtMs);
    if (ms < 500) return;
    el.textContent = `${Math.round((n * 1000) / ms)} fps · slowest ${Math.round(worst)} ms · ${Math.round(scale() * 100)}%${Q.post ? '' : ' · no effects'}`;
    ms = n = worst = 0;
  };
}

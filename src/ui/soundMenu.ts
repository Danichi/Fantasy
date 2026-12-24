// The Sound page of the Settings panel (title and pause screens): five sliders,
// heard as they move and remembered (audio/engine.ts).
import { audio, type SoundKey, type Volumes } from '../audio/engine';

const ROWS: [keyof Volumes, string, string, SoundKey | null][] = [
  ['master', 'Everything', 'The whole game at once.', 'ui.confirm'],
  ['music', 'Music', 'Roads, villages, taverns, fights and bosses.', null],
  ['effects', 'Effects', 'Blows, footsteps, voices, creatures and spells.', 'guard.block'],
  ['world', 'Surroundings', 'Wind, rain, sea, rivers, birds and fires.', 'bird'],
  ['interface', 'Menus', 'Buttons, pages and notices.', 'ui.click'],
];
export function soundInto(body: HTMLElement) {
  body.innerHTML = ROWS.map(([k, name, hint]) => `
    <label class="gfx-row snd-row" data-key="${k}">
      <div><b>${name}</b><small>${hint}</small></div>
      <div class="snd-pick"><input type="range" min="0" max="100" step="5" aria-label="${name} volume"><output></output></div>
    </label>`).join('');
  for (const [k, , , sample] of ROWS) {
    const row = body.querySelector<HTMLElement>(`[data-key="${k}"]`)!, input = row.querySelector('input')!, out = row.querySelector('output')!;
    const show = () => {
      const v = Math.round(audio.volumes[k] * 100);
      input.value = String(v);
      input.style.setProperty('--v', `${v}%`);
      out.textContent = v ? `${v}%` : 'Off';
    };
    input.addEventListener('input', () => (audio.setVolume(k, +input.value / 100), show()));
    input.addEventListener('change', () => sample && audio.play(sample, { vol: k === 'effects' || k === 'world' ? 1 / audio.quiet : 1 }));
    // The arrow keys move the slider, not the menu behind it.
    input.addEventListener('keydown', (e) => /^Arrow/.test(e.code) && e.stopPropagation());
    show();
  }
}

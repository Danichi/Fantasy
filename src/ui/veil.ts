// The plain dark page behind a shop, a workshop or a brewing bench. The HUD hides while it is up.
let el: HTMLDivElement | null = null;

export function showVeil(on: boolean) {
  if (!el) {
    el = document.createElement('div');
    el.className = 'ui-scene';
    document.getElementById('ui')?.appendChild(el);
  }
  el.classList.toggle('on', on);
  document.body.classList.toggle('scene-open', on);
}

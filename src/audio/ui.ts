// Menus, heard. Every button in the game's interface gets a soft touch and a
// click from here, whoever made it; an element can ask for another sound with
// data-sound="coins", or none with data-sound="".
import { audio, type SoundKey } from './engine';

const PRESS = 'button, [role="button"], [role="tab"], [role="radio"], a[href], .slot, .item, .cell, select, input[type="checkbox"]';
/** Buttons that mean something particular. */
const MEANS: [RegExp, SoundKey][] = [
  [/\b(close|back|cancel|leave|quit)\b|sk-close|^✕$|^×$/i, 'ui.back'],
  [/\b(buy|sell|pay|trade)\b/i, 'coins'],
  [/\b(craft|make|forge|brew|equip|learn|accept|begin|start|continue|new game|claim|save)\b/i, 'ui.confirm'],
];
export function uiSound(root: HTMLElement) {
  let over: Element | null = null;
  root.addEventListener('pointerover', (e) => {
    const b = (e.target as Element).closest?.(PRESS) ?? null;
    if (b === over) return;
    over = b;
    if (b && !(b as HTMLButtonElement).disabled) audio.play('ui.hover');
  }, { passive: true });
  // (on the way down, and before the click has thrown the button away)
  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest?.(PRESS) as HTMLElement | null;
    if (!b) return;
    const own = b.closest<HTMLElement>('[data-sound]')?.dataset.sound;
    if (own !== undefined) return void (own && audio.play(own as SoundKey));
    const says = `${b.className} ${b.getAttribute('aria-label') ?? ''} ${(b.textContent ?? '').trim().slice(0, 24)}`;
    audio.play(MEANS.find(([re]) => re.test(says))?.[1] ?? 'ui.click');
  }, { capture: true, passive: true });
  root.addEventListener('dragstart', () => audio.play('ui.leather', { vol: 0.6 }), { capture: true, passive: true });
  root.addEventListener('drop', () => audio.play('ui.drop'), { capture: true, passive: true });
}
/** The cloth, metal or glass of a thing picked up, worn or put down. */
export function itemSound(kind: string): SoundKey {
  if (/potion|consumable|brew|oil/.test(kind)) return 'ui.potion';
  if (/sword|dagger|axe|spear|mace|blade/.test(kind)) return 'ui.blade';
  if (/armou?r|helm|shield|plate|ring|amulet/.test(kind)) return 'ui.metal';
  if (/map|book|scroll|spell|note/.test(kind)) return 'ui.page';
  if (/cloak|robe|cloth/.test(kind)) return 'ui.cloth';
  return 'ui.leather';
}

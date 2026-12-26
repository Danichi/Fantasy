import { test, expect } from './fixtures';

test('creative mode: Clear snow melts lying snow everywhere and stops falling snow', async ({ page }) => {
  await page.route('**/creative-snow.html', (r) => r.fulfill({ contentType: 'text/html', body: '<title>Snow</title>' }));
  await page.goto('/creative-snow.html');
  const r = await page.evaluate(async () => {
    const THREE = await import('/node_modules/three/build/three.module.js' as string);
    const { Weather } = await import('/src/world/weather.ts' as string);
    const { CreativeMode } = await import('/src/ui/creative.ts' as string);
    const w = new Weather();
    const time = { hour: 12, day: 1, paused: false, skipTo(h: number) { this.hour = h; } };
    const toasts: string[] = [];
    const c = new CreativeMode({
      camera: new THREE.PerspectiveCamera(), canvas: document.body, time, weather: w,
      playerPos: () => new THREE.Vector3(), land() {}, onToggle() {}, canOpen: () => true,
      toast: (t: string) => toasts.push(t),
    } as any);
    c.toggle(true);
    const key = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    // Snow lying in two regions, still falling here.
    w.update(0.1, 'a'); w.p.pack = 1; w.p.ice = 0.5;
    w.update(0.1, 'b'); w.p.pack = 1; w.forced = 'snow'; w.update(0.1, 'b');
    const btn = [...document.querySelectorAll<HTMLButtonElement>('#creative button')].find((b) => b.textContent === 'Clear snow')!;
    btn.click();
    const here = { pack: w.p.pack, ice: w.p.ice, snow: w.p.snow, forced: w.forced };
    w.update(0.1, 'a');
    const there = { pack: w.p.pack, ice: w.p.ice };
    // The X key, with no snow falling, leaves the weather alone.
    w.forced = 'rain'; w.p.pack = 0.7; w.p.snow = 0;
    key('KeyX');
    return { here, there, keyed: { pack: w.p.pack, forced: w.forced }, toasts };
  });
  expect(r.here).toEqual({ pack: 0, ice: 0, snow: 0, forced: 'clear' });
  expect(r.there).toEqual({ pack: 0, ice: 0 });
  expect(r.keyed).toEqual({ pack: 0, forced: 'rain' });
  expect(r.toasts).toEqual(['Snow cleared, and the sky set to Clear.', 'Snow cleared.']);
});

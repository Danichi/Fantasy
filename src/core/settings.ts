// Graphics settings: presets, the single options behind them, and what they
// mean in numbers. Every option lives in `G`, is saved between sessions, and can
// be changed while playing (menus: ui/graphicsMenu.ts). Whoever draws something
// reads `G`/`Q` when it draws, or listens with `onGraphics`.
export type Quality = 'verylow' | 'low' | 'balanced' | 'medium' | 'high';
export const QUALITIES: Quality[] = ['verylow', 'low', 'balanced', 'medium', 'high'];

export interface Graphics {
  /** picture size as a share of the window's (1 = one pixel per window pixel) */
  resolution: number;
  /** let the picture size give way (down to AUTO_FLOOR of it) to hold `fpsTarget` */
  autoResolution: boolean;
  fpsTarget: number;
  /** never draw more frames a second than this (0: as many as the screen shows) */
  fpsLimit: number;
  /** off; smooth: blended over frames; best: that and 4x multisampling */
  antialias: 'off' | 'smooth' | 'best';
  shadows: 'off' | 'low' | 'medium' | 'high' | 'ultra';
  viewDistance: 'near' | 'medium' | 'far' | 'max';
  /** how far away trees, rocks, houses and creatures keep their full models */
  detail: 'low' | 'medium' | 'high' | 'ultra';
  grass: 'off' | 'low' | 'medium' | 'high' | 'ultra';
  /** the screen pass (haze, grading, wet ground, water light). Changing it needs a restart: materials are built for one or the other. */
  effects: boolean;
  ao: boolean;
  bloom: boolean;
  sunRays: boolean;
  airLight: boolean;
  reflections: boolean;
  clouds: 'low' | 'medium' | 'high';
  particles: 'low' | 'medium' | 'high';
  /** the hero as made (1.5 million triangles), or his 60,000-triangle copy. No preset touches this. */
  hero: 'full' | 'light';
  /** nearby wolves likewise */
  creatures: 'full' | 'light';
  showFps: boolean;
}

/** Automatic resolution never goes below this share of the chosen one. */
export const AUTO_FLOOR = 0.55;
const own = { hero: 'full', showFps: false, fpsLimit: 0, autoResolution: true } as const;
// Aimed at laptops with integrated graphics: Balanced should feel smooth there,
// Low and Very low should run on nearly anything.
const LOOKS: Record<Quality, Graphics> = {
  verylow: { ...own, resolution: 0.6, fpsTarget: 60, antialias: 'off', shadows: 'off', viewDistance: 'near', detail: 'low', grass: 'off', effects: false, ao: false, bloom: false, sunRays: false, airLight: false, reflections: false, clouds: 'low', particles: 'low', creatures: 'light' },
  low: { ...own, resolution: 0.8, fpsTarget: 60, antialias: 'off', shadows: 'low', viewDistance: 'medium', detail: 'low', grass: 'low', effects: false, ao: false, bloom: false, sunRays: false, airLight: false, reflections: false, clouds: 'low', particles: 'low', creatures: 'light' },
  balanced: { ...own, resolution: 1, fpsTarget: 45, antialias: 'smooth', shadows: 'medium', viewDistance: 'medium', detail: 'medium', grass: 'medium', effects: true, ao: true, bloom: true, sunRays: true, airLight: false, reflections: true, clouds: 'medium', particles: 'medium', creatures: 'light' },
  medium: { ...own, resolution: 1, fpsTarget: 30, antialias: 'smooth', shadows: 'high', viewDistance: 'far', detail: 'high', grass: 'high', effects: true, ao: true, bloom: true, sunRays: true, airLight: true, reflections: true, clouds: 'medium', particles: 'medium', creatures: 'full' },
  high: { ...own, resolution: Math.max(1, Math.min(1.5, window.devicePixelRatio || 1)), fpsTarget: 30, antialias: 'best', shadows: 'ultra', viewDistance: 'max', detail: 'ultra', grass: 'ultra', effects: true, ao: true, bloom: true, sunRays: true, airLight: true, reflections: true, clouds: 'high', particles: 'high', creatures: 'full' },
};
/** Options a preset leaves as the player set them. */
const PERSONAL: (keyof Graphics)[] = ['hero', 'showFps', 'fpsLimit', 'autoResolution'];

/** The numbers behind the options. Live: changes with `G`. */
export interface QualitySettings {
  pixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  /** custom post pass: haze, cloud shadows, bloom, grading */
  post: boolean;
  msaa: boolean;
  /** fur on creatures, the heaviest part of one */
  fur: boolean;
  grassCount: number;
  /** meadow grass blades near the camera (a sparse far layer adds 30%) */
  grassBlades: number;
  /** share of the Glen's own grass that grows, and how far out (0: none) */
  grassShare: number;
  grassReach: number;
  maxDynamicLights: number;
  particleScale: number;
  /** multiplies the distances at which models get simpler */
  detail: number;
  /** multiplies how far things are drawn at all */
  view: number;
  /** a thing smaller on screen than this (radius over distance) is not drawn */
  speck: number;
}
function numbers(g: Graphics): QualitySettings {
  const grass = { off: 0, low: 0.35, medium: 0.6, high: 1, ultra: 1.5 }[g.grass];
  return {
    pixelRatio: g.resolution,
    shadows: g.shadows !== 'off',
    shadowMapSize: { off: 512, low: 1024, medium: 1536, high: 2048, ultra: 4096 }[g.shadows],
    post: g.effects,
    msaa: g.antialias === 'best',
    fur: g.detail !== 'low',
    grassCount: Math.round(24000 * grass),
    grassBlades: Math.round(90000 * grass),
    grassShare: Math.min(1, grass),
    grassReach: { off: 0, low: 0.55, medium: 0.72, high: 1, ultra: 1.2 }[g.grass],
    maxDynamicLights: { low: 1, medium: 2, high: 2, ultra: 4 }[g.detail],
    particleScale: { low: 0.55, medium: 0.9, high: 1.4 }[g.particles],
    detail: { low: 0.4, medium: 0.65, high: 1, ultra: 1.5 }[g.detail],
    view: { near: 0.45, medium: 0.75, far: 1, max: 1.35 }[g.viewDistance],
    speck: { near: 0.01, medium: 0.005, far: 0.0035, max: 0.002 }[g.viewDistance],
  };
}

const params = new URLSearchParams(location.search);
export const DEBUG = params.has('debug');
export const TEST_MODE = params.has('test');

const isQuality = (x: unknown): x is Quality => QUALITIES.includes(x as Quality);
const SAVED = 'graphics';
/** What the player chose last time: a preset, and any options changed from it. */
function readSaved(): { preset: Quality; own: Partial<Graphics> } | null {
  try {
    const s = JSON.parse(localStorage.getItem(SAVED) ?? 'null');
    if (s && isQuality(s.preset)) {
      // Only keep options that still exist, with a value of the right kind.
      const base = LOOKS[s.preset as Quality] as unknown as Record<string, unknown>, own: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(s.own ?? {})) if (k in base && typeof v === typeof base[k]) own[k] = v;
      return { preset: s.preset, own: own as Partial<Graphics> };
    }
    const old = localStorage.getItem('quality'); // (how it was kept before the settings page)
    if (isQuality(old)) return { preset: old, own: {} };
  } catch { /* no storage, or damaged: start fresh */ }
  return null;
}
const saved = readSaved();
const asked = isQuality(params.get('quality')) ? (params.get('quality') as Quality) : null;

/**
 * A software rasteriser (SwiftShader: headless CI, or a machine without GPU
 * acceleration) draws every pixel on the CPU. Seconds per frame at the
 * default preset, so it gets a lean one unless a quality is chosen explicitly.
 */
function detectSoftwareGL() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|software/i.test(name);
  } catch {
    return false;
  }
}

export const SOFTWARE_GL = !asked && !saved && detectSoftwareGL();
// The desktop app runs fullscreen on laptops, so it starts on Balanced.
const start = (): Quality => asked ?? saved?.preset ?? ((window as { desktop?: unknown }).desktop ? 'balanced' : 'medium');

let preset: Quality = SOFTWARE_GL ? 'low' : start();
/** The options in force. Read freely; change through `setGraphics`/`usePreset`. */
export const G: Graphics = { ...LOOKS[preset], ...(asked ? {} : saved?.own) };
if (SOFTWARE_GL) Object.assign(G, { hero: 'light', autoResolution: false });
/** The numbers behind them. */
export const Q: QualitySettings = numbers(G);
// Automated tests on a software rasteriser check the world, not the picture:
// draw it as cheaply as possible so the simulation keeps real time.
const lean = () => {
  if (!SOFTWARE_GL) return;
  Object.assign(Q, { pixelRatio: 0.5, shadowMapSize: 1024, grassCount: 3000, grassBlades: 12000, particleScale: 0.4 });
  if (TEST_MODE) Object.assign(Q, { pixelRatio: 0.25, shadows: false, grassCount: 600, grassBlades: 2000, particleScale: 0.2 });
};
lean();
/** an automated test run on a software rasteriser (headless CI) */
export const LEAN_TEST = SOFTWARE_GL && TEST_MODE;

const builtWith = { effects: G.effects };
/** Does something chosen only take effect after a restart? */
export const needsRestart = () => G.effects !== builtWith.effects;

const listeners = new Set<(changed: Set<keyof Graphics>) => void>();
/** Call `fn` whenever options change (not now). */
export function onGraphics(fn: (changed: Set<keyof Graphics>) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function commit(changed: Set<keyof Graphics>, save: boolean) {
  const built = { post: Q.post };
  Object.assign(Q, numbers(G), built); // (the screen pass stays as built until a restart)
  lean();
  if (save)
    try {
      const own: Record<string, unknown> = {};
      for (const k of Object.keys(G) as (keyof Graphics)[]) if (G[k] !== LOOKS[preset][k]) own[k] = G[k];
      localStorage.setItem(SAVED, JSON.stringify({ preset, own }));
      localStorage.removeItem('quality');
    } catch { /* no storage: lasts until the game closes */ }
  if (changed.size) for (const fn of listeners) fn(changed);
}
export function setGraphics(patch: Partial<Graphics>, save = true) {
  const changed = new Set((Object.keys(patch) as (keyof Graphics)[]).filter((k) => patch[k] !== G[k]));
  Object.assign(G, patch);
  commit(changed, save);
}
export function usePreset(name: Quality, save = true) {
  preset = name;
  const next = { ...LOOKS[name] };
  for (const k of PERSONAL) (next as Record<string, unknown>)[k] = G[k];
  setGraphics(next, save);
}
/** The preset in use, and whether options have been changed from it. */
export function presetNow(): { name: Quality; custom: boolean } {
  return { name: preset, custom: (Object.keys(G) as (keyof Graphics)[]).some((k) => !PERSONAL.includes(k) && G[k] !== LOOKS[preset][k]) };
}

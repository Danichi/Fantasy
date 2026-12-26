// Graphics settings: presets, the single options behind them, and what they
// mean in numbers. Every option lives in `G`, is saved between sessions, and can
// be changed while playing (menus: ui/graphicsMenu.ts). Whoever draws something
// reads `G`/`Q` when it draws, or listens with `onGraphics`.
export type Quality = 'verylow' | 'low' | 'balanced' | 'medium' | 'high';
export const QUALITIES: Quality[] = ['verylow', 'low', 'balanced', 'medium', 'high'];

export interface Graphics {
  /**
   * how large the world is drawn, as a share of the window (1 = one pixel per window pixel).
   * With edge smoothing on, less than that is made up to the full size from several frames (render/temporal.ts).
   */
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
export const AUTO_FLOOR = 0.6;
const own = { hero: 'full', showFps: false, fpsLimit: 0, autoResolution: true } as const;
// Balanced is for laptops with integrated graphics: about half a million pixels
// drawn on a common one, blended up to the screen's. High wants a graphics card of
// its own, though a modest one will do. Low and Very low run on nearly anything.
// Someone new gets the one their machine is measured for (firstRun, below).
const LOOKS: Record<Quality, Graphics> = {
  verylow: { ...own, resolution: 0.6, fpsTarget: 60, antialias: 'off', shadows: 'off', viewDistance: 'near', detail: 'low', grass: 'off', effects: false, ao: false, bloom: false, sunRays: false, airLight: false, reflections: false, clouds: 'low', particles: 'low', creatures: 'light' },
  low: { ...own, resolution: 0.8, fpsTarget: 60, antialias: 'off', shadows: 'low', viewDistance: 'medium', detail: 'low', grass: 'low', effects: false, ao: false, bloom: false, sunRays: false, airLight: false, reflections: false, clouds: 'low', particles: 'low', creatures: 'light' },
  balanced: { ...own, resolution: 0.67, fpsTarget: 40, antialias: 'smooth', shadows: 'medium', viewDistance: 'medium', detail: 'medium', grass: 'medium', effects: true, ao: true, bloom: true, sunRays: true, airLight: true, reflections: true, clouds: 'medium', particles: 'medium', creatures: 'light' },
  medium: { ...own, resolution: 0.75, fpsTarget: 40, antialias: 'smooth', shadows: 'high', viewDistance: 'far', detail: 'high', grass: 'high', effects: true, ao: true, bloom: true, sunRays: true, airLight: true, reflections: true, clouds: 'medium', particles: 'medium', creatures: 'full' },
  high: { ...own, resolution: Math.max(1, Math.min(1.5, window.devicePixelRatio || 1)), fpsTarget: 30, antialias: 'best', shadows: 'ultra', viewDistance: 'max', detail: 'ultra', grass: 'ultra', effects: true, ao: true, bloom: true, sunRays: true, airLight: true, reflections: true, clouds: 'high', particles: 'high', creatures: 'full' },
};
/** Options a preset leaves as the player set them. */
const PERSONAL: (keyof Graphics)[] = ['hero', 'showFps', 'fpsLimit', 'autoResolution'];

/** The numbers behind the options. Live: changes with `G`. */
export interface QualitySettings {
  pixelRatio: number;
  /** the world is never drawn larger than this many pixels, whatever the window */
  maxPixels: number;
  /** nor shown larger than this many (blended frames only) */
  maxShown: number;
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
    // (1600 by 900 at the default; asking for full resolution or more lifts it)
    maxPixels: g.resolution > 1 ? 8.3e6 : g.resolution > 0.9 ? 3.7e6 : 1.44e6,
    maxShown: g.antialias === 'best' ? 3.7e6 : 2.1e6,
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
const SOFTWARE = /swiftshader|llvmpipe|software|microsoft basic/i;
let chip: string | null = null;
const readChip = (gl: WebGL2RenderingContext) => {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return (chip = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)));
};
/** What the browser calls the graphics chip it draws with ('' if it will not say). */
function chipName() {
  if (chip === null) try {
    const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' });
    if (gl) readChip(gl);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* unknown */ }
  return (chip ??= '');
}
const detectSoftwareGL = () => SOFTWARE.test(chipName());

/**
 * Nobody has chosen yet: try the graphics card. A heavy little drawing is timed
 * (a few hundredths of a second, once), and its name read: graphics built into
 * the processor share its memory and its cooling, so they are never given more
 * than Balanced however well a short sprint goes. What the first minutes of play
 * then show can still bring it down (`stepDown`). The player's own choice, once
 * made, is never touched.
 */
const TRIED = 'graphics-tried';
const BUILT_IN = /intel|iris|uhd|\bhd graphics|vega \d|radeon\(tm\) graphics|radeon graphics|adreno|mali|powervr|apple (gpu|m\d)/i;
const OWN_CARD = /\barc\b.*\b[ab]\d{3}|radeon (rx|pro)|geforce|rtx|gtx|quadro/i;
/** The chip in use, for the Graphics page: its plain name, and what sort it is. */
export function graphicsChip(): { name: string; kind: 'software' | 'built-in' | 'card' | 'unknown' } {
  const full = chipName();
  // ("ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x0000A7A0) Direct3D11 vs_5_0 ps_5_0, D3D11)")
  const name = (/^ANGLE \([^,]+, (.*)\)$/.exec(full)?.[1] ?? full).replace(/\s*(\(0x|direct3d|opengl|metal renderer:).*$/i, '').replace(/\((r|tm)\)/gi, '').replace(/\s+/g, ' ').trim();
  return { name, kind: SOFTWARE.test(full) ? 'software' : OWN_CARD.test(full) ? 'card' : BUILT_IN.test(full) ? 'built-in' : 'unknown' };
}
function firstRun(): Quality {
  try {
    const past = JSON.parse(localStorage.getItem(TRIED) ?? 'null');
    if (isQuality(past)) return past;
  } catch { /* try again */ }
  let pick: Quality = 'balanced';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const gl = canvas.getContext('webgl2', { powerPreference: 'high-performance', antialias: false, depth: false });
    if (!gl) return 'low';
    const name = readChip(gl);
    const program = gl.createProgram()!;
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}'],
      [gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;out vec4 o;void main(){vec4 v=gl_FragCoord.xyxy*.013;for(int i=0;i<200;i++)v=fract(v.yzwx*1.37+v*.71+.11)+v.wxyz*.03;o=v;}'],
    ] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    const one = new Uint8Array(4), began = performance.now();
    let best = Infinity;
    // (more than once: a resting card needs a moment to wake)
    for (let i = 0; i < 8 && performance.now() - began < 160; i++) {
      const t = performance.now();
      for (let k = 0; k < 4; k++) gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
      best = Math.min(best, performance.now() - t);
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const built = BUILT_IN.test(name) && !OWN_CARD.test(name);
    pick = best > 70 ? 'low' : best > (OWN_CARD.test(name) ? 9 : 5) || built ? 'balanced' : 'medium';
    console.info(`[graphics] ${name}: ${best.toFixed(1)} ms, starting on ${pick}`);
    localStorage.setItem(TRIED, JSON.stringify(pick));
  } catch { /* no storage, or no such card: Balanced */ }
  return pick;
}

export const SOFTWARE_GL = !asked && !saved && detectSoftwareGL();
let preset: Quality = SOFTWARE_GL ? 'low' : (asked ?? saved?.preset ?? firstRun());
/** was the preset picked for the player, and not touched since? */
let picked = !SOFTWARE_GL && !asked && !saved;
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
/** The picked preset turns out too much for this machine: take the next lighter one. False if the player chose for themselves, or there is none. */
export function stepDown(): Quality | null {
  const next = picked && ({ high: 'medium', medium: 'balanced', balanced: 'low' } as Partial<Record<Quality, Quality>>)[preset];
  if (!next) return null;
  usePreset(next, false);
  // (the screen pass can only go with a restart: until then it stays, without its extras)
  if (!G.effects) setGraphics({ effects: builtWith.effects, antialias: 'smooth', resolution: 0.6, sunRays: true }, false);
  picked = true;
  try { localStorage.setItem(TRIED, JSON.stringify(next)); } catch { /* no storage */ }
  return next;
}
export function setGraphics(patch: Partial<Graphics>, save = true) {
  picked = false;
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

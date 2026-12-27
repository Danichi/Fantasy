import * as T from 'three';
import { Q } from '../core/settings';

// One picture, one place in memory. A dozen parts of the world wear the same
// timber, plaster and stone, and each used to load and upload its own copy: a
// gigabyte of them. Every TextureLoader now hands out textures over one shared
// source per file. Each caller still owns its texture and may set repeat,
// wrapping or colour space as it likes; three keeps one upload for all that ask
// for the same filtering.
type Shared = { source: T.TextureSource<HTMLImageElement>; ready: boolean; waiting: { t: T.Texture; done?: (t: T.Texture) => void; failed?: (e: unknown) => void }[] };
const pictures = new Map<string, Shared>();

T.TextureLoader.prototype.load = function (this: T.TextureLoader, url: string, onLoad?: (t: T.Texture<HTMLImageElement>) => void, _progress?: (e: ProgressEvent) => void, onError?: (e: unknown) => void) {
  const t = new T.Texture<HTMLImageElement>(), done = onLoad as Shared['waiting'][number]['done'], key = this.path + url;
  const had = pictures.get(key);
  if (had) {
    t.source = had.source;
    if (had.ready) void Promise.resolve().then(() => (t.version++, done?.(t)));
    else had.waiting.push({ t, done, failed: onError });
    return t;
  }
  const mine: Shared = { source: t.source, ready: false, waiting: [{ t, done, failed: onError }] };
  pictures.set(key, mine);
  new T.ImageLoader(this.manager).setCrossOrigin(this.crossOrigin).setPath(this.path).load(url, (image) => {
    mine.ready = true;
    mine.source.data = fitted(image, url) as HTMLImageElement;
    mine.source.needsUpdate = true;
    for (const w of mine.waiting) w.t.version++;
    for (const w of mine.waiting) w.done?.(w.t);
    mine.waiting.length = 0;
  }, undefined, (e) => {
    pictures.delete(key); // (let a later try fetch it again)
    for (const w of mine.waiting) w.failed?.(e);
  });
  return t;
};

/** Lettering, maps and cut-outs keep their size: small print goes to mush, and leaves lose the colour round their edges. */
const KEEP = /(aggregate|frame|ribbon|arms|sign|banner|map|tree\d?|atlas|alphabet)\w*\.webp$/;
/**
 * The full pictures take a gigabyte and a half on the graphics chip, and a chip
 * built into the processor borrows that from the machine's own memory. Below
 * full detail the picture on screen is smaller too, so stone and timber come at
 * half their size, a quarter of the memory.
 */
function fitted(image: HTMLImageElement, url: string): HTMLImageElement | HTMLCanvasElement {
  const w = image.naturalWidth, h = image.naturalHeight, most = /sky\.webp$/.test(url) ? 3072 : 1024;
  if (Q.detail >= 1 || Math.max(w, h) <= most || KEEP.test(url)) return image;
  const c = document.createElement('canvas'), k = most / Math.max(w, h);
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const pen = c.getContext('2d');
  if (!pen) return image;
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, 0, 0, c.width, c.height);
  return c;
}

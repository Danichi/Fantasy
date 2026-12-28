import data from './props.json';

// The furnishings: a hundred-odd scanned objects in one file (tools/pack-rooms.mjs),
// fetched the first time a room needs them.

interface Entry { v: number; n: number; i: number; c: number; size: number[] }
export type PropName = keyof typeof data.props;
const LIST = data.props as unknown as Record<string, Entry>;
export const propSize = (name: PropName) => LIST[name].size;
export const propTris = (name: PropName) => LIST[name].c / 3;

export interface PropShape { pos: Uint16Array; uv: Uint16Array; idx: Uint16Array; nor: Int8Array; met: Uint8Array; size: number[] }
let from = `${import.meta.env.BASE_URL}assets/rooms/props.bin`;
/** Where the file is, for a worker (which stands somewhere else). */
export const propsAt = (url: string) => { from = url; };
let file: Promise<ArrayBuffer> | null = null, bytes: ArrayBuffer | null = null;
export function propsReady() {
  return (file ??= fetch(from).then(async (r) => (bytes = await r.arrayBuffer())));
}
export function propShape(name: PropName): PropShape | null {
  if (!bytes) return null;
  const { v, n, i, c, size } = LIST[name], V = data.verts, I = data.indices;
  let at = 0;
  const part = <T>(make: new (b: ArrayBuffer, o: number, n: number) => T, unit: number, per: number, total: number, from: number, count: number) => {
    const out = new make(bytes!, at + from * per * unit, count * per);
    at += total * per * unit;
    return out;
  };
  const pos = part(Uint16Array, 2, 3, V, v, n), uv = part(Uint16Array, 2, 2, V, v, n), idx = part(Uint16Array, 2, 1, I, i, c), nor = part(Int8Array, 1, 3, V, v, n), met = part(Uint8Array, 1, 1, V, v, n);
  return { pos, uv, idx, nor, met, size };
}

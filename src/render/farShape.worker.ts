// Works out which triangles of a shape can go without anybody seeing it, at a
// few allowances (metres any part of the surface may move). See settled.ts.
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';

/** `look`: the normal and colour of each point. */
export interface FarAsk { id: number; at: Float32Array; look: Float32Array; index: Uint32Array; slack: number[] }
export interface FarAnswer { id: number; levels: (Uint32Array | null)[] }

self.onmessage = async (e: MessageEvent<FarAsk>) => {
  await S.ready;
  const { id, at, look, index, slack } = e.data, levels: FarAnswer['levels'] = [];
  let from = index;
  for (const s of slack) {
    // Light and paint count too: a normal turned right over is half the allowance, black for white a little more.
    const [kept] = S.simplifyWithAttributes(from, at, 3, look, 6, [s / 4, s / 4, s / 4, s / 1.5, s / 1.5, s / 1.5], null, 0, s, ['ErrorAbsolute', 'Permissive', 'Prune']);
    // (not worth swapping for less than a fifth)
    if (kept.length > from.length * 0.8) { levels.push(null); continue; }
    from = kept;
    levels.push(kept.slice());
  }
  (self as unknown as Worker).postMessage({ id, levels } satisfies FarAnswer, levels.flatMap((l) => (l ? [l.buffer as ArrayBuffer] : [])));
};

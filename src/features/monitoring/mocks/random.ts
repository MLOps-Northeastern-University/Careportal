/*
 * Seeded randomness for the fake API, so the same patient and day always look
 * the same: across reloads, in screenshots and in tests.
 */

/** A 32-bit hash of a string (FNV-1a). */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export interface Random {
  /** Uniform in [0, 1). */
  next(): number;
  /** Roughly normal, mean 0 and standard deviation 1. */
  normal(): number;
}

/** mulberry32: small, fast and good enough for synthetic data. Not for anything secret. */
export function seededRandom(seed: string): Random {
  let state = hashString(seed);
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // The sum of 4 uniforms, re-centred and scaled: close enough to normal here.
  const normal = () => (next() + next() + next() + next() - 2) * Math.sqrt(3);
  return { next, normal };
}

import type { RawChunk, RawMovement } from './monitoring';

export type Axis = 'x' | 'y' | 'z';
export const AXES: readonly Axis[] = ['x', 'y', 'z'];

/** What one uploaded chunk carried, worked out from the samples on screen (thinned, so close, not exact). */
export interface ChunkMetrics {
  chunk: RawChunk;
  /** Seconds from the chunk's end to the server storing it. */
  delaySeconds: number;
  /** Standard deviation of the acceleration's size in g: how much the wrist moved. */
  movement: number | null;
  /** The largest acceleration in g. */
  peak: number | null;
}

/** The whole window: what the phone or watch has sent, all together. */
export interface StreamTotals {
  chunks: number;
  samples: number;
  minutes: number;
  wornMinutes: number;
  /** The average upload delay in seconds, or null with no chunks. */
  averageDelaySeconds: number | null;
}

export function chunkMetrics(raw: RawMovement): ChunkMetrics[] {
  const step = raw.intervalMs;
  const start = raw.start.getTime();
  return raw.chunks.map((chunk) => {
    const from = Math.max(0, Math.round((chunk.start.getTime() - start) / step));
    const to = Math.min(raw.x.length, Math.round((chunk.end.getTime() - start) / step));
    const sizes: number[] = [];
    for (let i = from; i < to; i++) {
      const x = raw.x[i];
      const y = raw.y[i];
      const z = raw.z[i];
      if (x == null || y == null || z == null) continue;
      sizes.push(Math.hypot(x, y, z));
    }
    const n = sizes.length;
    const meanSize = n ? sizes.reduce((a, b) => a + b, 0) / n : 0;
    return {
      chunk,
      delaySeconds: (chunk.receivedAt.getTime() - chunk.end.getTime()) / 1000,
      movement: n ? Math.sqrt(sizes.reduce((a, s) => a + (s - meanSize) ** 2, 0) / n) : null,
      peak: n ? Math.max(...sizes) : null,
    };
  });
}

export function streamTotals(raw: RawMovement): StreamTotals {
  const chunks = raw.chunks;
  const ms = chunks.reduce((sum, c) => sum + (c.end.getTime() - c.start.getTime()), 0);
  const delays = chunks.map((c) => (c.receivedAt.getTime() - c.end.getTime()) / 1000);
  return {
    chunks: chunks.length,
    samples: chunks.reduce((sum, c) => sum + c.samples, 0),
    minutes: ms / 60_000,
    wornMinutes: chunks.reduce((sum, c) => sum + c.wornMinutes, 0),
    averageDelaySeconds: delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : null,
  };
}

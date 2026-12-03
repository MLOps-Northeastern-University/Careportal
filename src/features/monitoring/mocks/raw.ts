import type { ProposedSchemas } from '@/api/schemas';

/*
 * Fake raw wrist movement for the fake API: the same signal for the same clock time, so each poll
 * continues the last one. Chunks are 10 minutes on wall-clock boundaries and arrive 20 s after
 * they end, like the watch's; the newest part of the window is not there yet.
 */

const RATE_HZ = 25;
const MAX_POINTS = 3600 * RATE_HZ;
const CHUNK_MS = 10 * 60_000;
const ARRIVES_AFTER_MS = 20_000;
const TWO_PI = 2 * Math.PI;

/** Acceleration in g at an epoch time: gravity on a tilting forearm, slow movement, a 5 Hz tremor that comes and goes. */
function signalAt(ms: number): [number, number, number] {
  const s = ms / 1000;
  const tilt = 0.6 * Math.sin(TWO_PI * s * 0.01);
  const tremor = 0.05 * (0.5 + 0.5 * Math.sin(TWO_PI * s * 0.02)) * Math.sin(TWO_PI * 5.2 * s);
  const slow = 0.12 * Math.sin(TWO_PI * 0.7 * s) + 0.05 * Math.sin(TWO_PI * 1.9 * s);
  return [
    Math.sin(tilt) + slow + tremor,
    0.15 * Math.sin(TWO_PI * 0.4 * s) + 0.6 * tremor,
    Math.cos(tilt) + 0.08 * Math.sin(TWO_PI * 1.1 * s),
  ];
}

/** Milliseconds a point covers, as the Backend picks it: 40 up to an hour, longer after. */
export function rawIntervalMs(minutes: number): number {
  const base = 1000 / RATE_HZ;
  return base * Math.max(1, Math.ceil((minutes * 60_000) / MAX_POINTS / base));
}

export function simulateRawMovement(now: Date, minutes: number): ProposedSchemas['RawMovement'] {
  const nowMs = now.getTime();
  const interval = rawIntervalMs(minutes);
  // The chunks that end inside the window, as the Backend picks them.
  const firstChunk =
    Math.floor((nowMs - minutes * 60_000 - CHUNK_MS) / CHUNK_MS) * CHUNK_MS + CHUNK_MS;
  const chunks: ProposedSchemas['RawChunk'][] = [];
  for (let start = firstChunk; start + CHUNK_MS + ARRIVES_AFTER_MS <= nowMs; start += CHUNK_MS) {
    chunks.push({
      client_id: `watch:${start}:100:${CHUNK_MS / 10}`,
      start: new Date(start).toISOString(),
      end: new Date(start + CHUNK_MS).toISOString(),
      samples: CHUNK_MS / 10,
      rate_hz: 100,
      worn_minutes: 10,
      received_at: new Date(start + CHUNK_MS + ARRIVES_AFTER_MS).toISOString(),
    });
  }
  const x: number[] = [];
  const y: number[] = [];
  const z: number[] = [];
  const startMs = chunks.length ? Date.parse(chunks[0]!.start) : nowMs;
  const endMs = chunks.length ? Date.parse(chunks[chunks.length - 1]!.end) : nowMs;
  // The fake signal at each point's middle stands in for the average of its samples.
  for (let ms = startMs; ms < endMs; ms += interval) {
    const [a, b, c] = signalAt(ms + interval / 2);
    x.push(Math.round(a * 1000) / 1000);
    y.push(Math.round(b * 1000) / 1000);
    z.push(Math.round(c * 1000) / 1000);
  }
  return {
    wrist: 'right',
    units: 'g',
    rate_hz: 1000 / interval,
    interval_ms: interval,
    start_ms: startMs,
    x,
    y,
    z,
    chunks,
  };
}

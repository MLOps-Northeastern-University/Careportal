import { useEffect, useState } from 'react';

/** The current time, refreshed every `intervalMs`, for text like "Day 23 of 30" or "6 min ago". */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);

  return now;
}

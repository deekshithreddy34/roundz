import { useEffect, useState } from "react";

/**
 * The server's clock. Phones and laptops are often minutes off, and a session starts by the server's
 * time, so every countdown and "is it live yet?" check reads this instead of Date.now().
 * The offset is learned from the server's time in /sessions/next and in every live room update.
 */
let offset = 0;
const listeners = new Set<() => void>();

/** Now, by the server's clock. */
export const serverNow = () => Date.now() + offset;

/** Learn the offset from a reply. The server's time is taken as halfway through the round trip. */
export function syncClock(serverMs: number, sentAt: number, receivedAt = Date.now()) {
  if (!Number.isFinite(serverMs)) return;
  setClockOffset(serverMs + (receivedAt - sentAt) / 2 - receivedAt);
}

export function setClockOffset(ms: number) {
  if (Math.abs(ms - offset) < 250) return; // ignore network jitter
  offset = ms;
  listeners.forEach((l) => l());
}

/** The server's time, ticking every `intervalMs`, and at once when the offset is corrected. */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const tick = () => setNow(serverNow());
    const id = setInterval(tick, intervalMs);
    listeners.add(tick);
    return () => {
      clearInterval(id);
      listeners.delete(tick);
    };
  }, [intervalMs]);
  return now;
}

export const IDLE_TIMEOUT_MS = 120_000;
export const ACTIVE_WINDOW_MS = 300_000;
export const ACTIVITY_WRITE_GAP_MS = 30_000;

export function shouldPauseActivity(hidden: boolean, lastInteraction: number, now: number) {
  return hidden || now - lastInteraction >= IDLE_TIMEOUT_MS;
}
export function shouldRecordActivity(hidden: boolean, lastWrite: number | null, now: number) {
  return !hidden && (lastWrite === null || now - lastWrite >= ACTIVITY_WRITE_GAP_MS);
}
export function activeRecently(lastSeen: string | null, now: number) {
  if (!lastSeen) return false;
  const seen = Date.parse(lastSeen);
  return Number.isFinite(seen) && seen <= now && now - seen <= ACTIVE_WINDOW_MS;
}
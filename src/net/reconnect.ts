/** Timing rules for keeping an online match connected (see useMultiplayerGame). */

export const PING_INTERVAL_MS = 15_000;
export const PONG_TIMEOUT_MS = 6_000;
/** Longer than two missed turns (2 × 90 s) there is no match to return to. */
export const GIVE_UP_AFTER_MS = 4 * 60_000;

const RETRY_DELAYS_MS = [500, 1_000, 2_000, 4_000, 8_000];

export function reconnectDelay(attempt: number): number {
  return RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
}

/** The server ended it on purpose: room expired (1001), full (1008) or message refused (1009). */
export function isFinalClose(code: number): boolean {
  return code === 1001 || code === 1008 || code === 1009;
}

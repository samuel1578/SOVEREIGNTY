// Sprint 5.10 (PLAN.md B3c, S4.P3) — the one number the server and the player must agree on.
// The server signs a playback URL for this many seconds; the browser asks for another shortly before it lapses.
// Kept out of lib/r2.ts so a client component can import it without pulling in server-only signing code.

/** How long a presigned playback URL lives. Long enough to start a track and its first range requests. */
export const PLAYBACK_SECONDS=300
/** How long before expiry the player fetches a fresh URL, so a long listen never hits a dead URL. */
export const REFRESH_LEAD_SECONDS=30
/**
 * True when `expiresAt` is at or past the refresh point. `expiresAt` is a Date.now() value in milliseconds;
 * 0 means no URL has been issued yet, and the first `play()` fetches one anyway.
 */
export const needsFreshUrl=(expiresAt:number,now:number=Date.now())=>
  expiresAt>0&&now>=expiresAt-REFRESH_LEAD_SECONDS*1000

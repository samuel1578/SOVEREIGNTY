import 'server-only'
import {userClient} from '../supabase/server'
import {serviceClient} from '../supabase/service'
import {check} from './errors'
import {isUuid} from './catalog'

// PLAN.md Sprint 5.10 (B3c, S4.P3; D35, D37) — the database half of signed playback.
//   1. `playback_allowed()` answers as the caller (their own client, so preview/entitlement/staff rules apply).
//      Anon uses the same client with no session cookies.
//   2. Only after that does the service role read `r2_key` and sign. The key never reaches the browser or a log.
// Nothing here is cached: every URL is issued for one person, at one moment.

export type PlaybackKind = 'audio' | 'lesson'

/** Does this caller's own session allow playback? The database decides; the app does not guess. */
export async function playbackAllowed(kind: PlaybackKind, id: string): Promise<boolean> {
  if (!isUuid(id)) return false
  const r = await (await userClient()).rpc('playback_allowed', {kind, item: id})
  return check(r) === true
}

/** The object key for an allowed item. Service role only: `r2_key` is not granted to anon or members (D35). */
export async function playbackKey(kind: PlaybackKind, id: string): Promise<string | null> {
  const table = kind === 'lesson' ? 'lessons' : 'audio_tracks'
  const r = await serviceClient().from(table).select('r2_key').eq('id', id).maybeSingle()
  const row = check(r) as {r2_key: string | null} | null
  return row?.r2_key ?? null
}

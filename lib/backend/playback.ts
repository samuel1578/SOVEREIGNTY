import 'server-only'
import {userClient} from '../supabase/server'
import {check} from './errors'
import {isUuid} from './catalog'

// PLAN.md Sprint 5.10 (B3c, S4.P3; D35, D37, D47) — the database half of signed playback.
// `public.playback_key()` (0012) answers as the caller, with their own client (anon has no session cookies), and returns
// the object key in the same call only when they may play the item. No service-role read: the permission and the key
// can't drift apart, and RLS-bypassing credentials are never used for a member's request (SECURITY-REVIEW.md §8 S-05).
// The key never reaches the browser except inside the presigned URL, nor a log. Nothing here is cached.

export type PlaybackKind = 'audio' | 'lesson'
export type Playback = {allowed: false} | {allowed: true; key: string | null}

/** May this caller play the item, and if so, which object? The database decides; the app does not guess. */
export async function playbackKey(kind: PlaybackKind, id: string): Promise<Playback> {
  if (!isUuid(id)) return {allowed: false}
  const r = await (await userClient()).rpc('playback_key', {kind, item: id})
  const rows = (check(r) ?? []) as {allowed: boolean; object_key: string | null}[]
  const row = Array.isArray(rows) ? rows[0] : undefined
  if (!row?.allowed) return {allowed: false}
  return {allowed: true, key: row.object_key ?? null}
}

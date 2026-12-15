import 'server-only'
import {userClient} from '../supabase/server'
import {check, dbError} from './errors'
import {deleteObject, copyObject, headObject, presignPut, readHead, readTail} from '../r2'
import {sniffAudio, probeDuration, type AudioMime} from '../audio-info'
import {MAX_UPLOAD_BYTES, UPLOAD_ERRORS, type UploadFile} from '../upload'
import {UserError} from '../services/errors'

// PLAN.md Sprint 5.8 (F-10) — the single-use upload ticket, from issue to verified object.
// Every query runs through the signed-in user's client (D37), so RLS and public.claim_upload_ticket decide.
// The browser's declared type and size are only hints: the stored object is measured (HEAD) and sniffed.

export const TICKET_EXPIRED = 'This upload link has expired or was already used. Please upload the file again.'
export const UPLOAD_GONE = "We couldn't find that upload. Please upload the file again."

/** A ticket as public.claim_upload_ticket returns it: the final key plus what the browser declared. */
type ClaimedTicket = {r2_key: string; original_name: string; declared_mime: string; declared_size: number}
/** `audioFileId` is the public.audio_files row the verified object became (D54). */
export type VerifiedUpload = {key: string; r2Key: string; mime: AudioMime; sizeBytes: number; durationSeconds: number; audioFileId: string}

const extension = (mime: string) => (mime === 'audio/mpeg' ? 'mp3' : 'm4a')
/** The staging key is the final key with the other prefix; both shapes are check constraints in 0010. */
const stagingKey = (finalKey: string) => finalKey.replace(/^audio\//, 'uploads/')

/**
 * Creates the ticket and returns the one presigned PUT. Nothing is written to R2 here.
 * The URL lives 15 minutes (lib/r2.ts); the ticket lives six hours (the DB default in 0010), so an upload that takes
 * longer than the URL's window can still be finished and confirmed. The URL is bound to `file.size`.
 */
export async function createTicket(file: UploadFile): Promise<{uploadUrl: string; key: string; size: number}> {
  const id = crypto.randomUUID()
  const ext = extension(file.type)
  const r2Key = `audio/${id}.${ext}`
  // Sign first: a missing R2 variable must not leave a ticket behind.
  const uploadUrl = presignPut(stagingKey(r2Key), file.size)
  const c = await userClient()
  check(await c.from('upload_tickets').insert({
    id,
    upload_key: stagingKey(r2Key),
    r2_key: r2Key,
    original_name: file.name,
    declared_mime: file.type,
    declared_size: file.size,
  }))
  return {uploadUrl, key: id, size: file.size}
}

/** Claims the ticket atomically. A key that is unknown, someone else's, expired or used gets one plain refusal. */
export async function claimTicket(id: string): Promise<ClaimedTicket> {
  const c = await userClient()
  const r = await c.rpc('claim_upload_ticket', {ticket: id})
  if (r.error) {
    // RT410 is the function's own code; the message check keeps the plain sentence if PostgREST ever flattens it.
    if (r.error.code === 'RT410' || /expired or was already used/i.test(r.error.message ?? '')) throw new UserError(TICKET_EXPIRED)
    throw dbError(r.error)
  }
  const rows = (Array.isArray(r.data) ? r.data : []) as ClaimedTicket[]
  if (!rows.length) throw new UserError(TICKET_EXPIRED)
  return rows[0]
}

/** The duration as a whole number of seconds, inside the column's range. */
const seconds = (value: number | null) => Math.max(0, Math.min(86_400, Math.round(value ?? 0)))

/**
 * Claims the ticket, measures the stored object, sniffs its real type and reads its duration, moves it from
 * `uploads/` to its final `audio/` key, and records it in the library (public.record_audio_file, D54). A failure
 * best-effort deletes the staging object, so a refused upload leaves nothing behind; if the library row can't be
 * written, the final object is deleted too. From then on the file belongs to the library: a later refused save keeps
 * it there, ready to be picked again, and nothing deletes it because an item let it go.
 */
export async function verifyUpload(id: string): Promise<VerifiedUpload> {
  const ticket = await claimTicket(id)
  const staging = stagingKey(ticket.r2_key)

  let mime: AudioMime
  let sizeBytes: number
  let durationSeconds: number
  let etag: string
  try {
    const head = await headObject(staging)
    if (!head) throw new UserError(UPLOAD_GONE)
    etag = head.etag
    if (head.size < 1 || head.size > MAX_UPLOAD_BYTES) throw new UserError(UPLOAD_ERRORS.size)
    const start = await readHead(staging)
    if (!start) throw new UserError(UPLOAD_GONE)
    const sniffed = sniffAudio(start)
    if (!sniffed) throw new UserError(UPLOAD_ERRORS.type)
    // An MP4 keeps its `moov` at the end; an MP3's first frame is enough.
    const tail = sniffed === 'audio/mp4' ? await readTail(staging) : null
    mime = sniffed
    sizeBytes = head.size
    durationSeconds = seconds(probeDuration(sniffed, start, tail, head.size))
  } catch (e) {
    await deleteObject(staging).catch(() => {})
    throw e
  }

  try {
    // Bound to the bytes just checked, and stored with their real type (SECURITY-REVIEW.md §8 S-02).
    await copyObject(staging, ticket.r2_key, {etag, contentType: mime})
  } catch (e) {
    await deleteObject(staging).catch(() => {})
    throw e
  }
  // The final object is a copy; a failed delete only leaves a staging object for the bucket's lifecycle rule.
  await deleteObject(staging).catch(() => {})
  let audioFileId: string
  try {
    audioFileId = await recordFile(id, {mime, sizeBytes, durationSeconds})
  } catch (e) {
    // No row points at the object yet, so nothing would ever find it again.
    await deleteObject(ticket.r2_key).catch(() => {})
    throw e
  }
  return {key: id, r2Key: ticket.r2_key, mime, sizeBytes, durationSeconds, audioFileId}
}

/** The library row for a claimed, verified ticket. Repeating it returns the same id. */
async function recordFile(ticket: string, f: {mime: AudioMime; sizeBytes: number; durationSeconds: number}): Promise<string> {
  const c = await userClient()
  const r = await c.rpc('record_audio_file', {ticket, file_mime: f.mime, file_bytes: f.sizeBytes, seconds: f.durationSeconds})
  if (r.error) {
    if (r.error.code === 'RT410') throw new UserError(TICKET_EXPIRED)
    throw dbError(r.error)
  }
  if (typeof r.data !== 'string' || !r.data) throw new UserError(UPLOAD_GONE)
  return r.data
}

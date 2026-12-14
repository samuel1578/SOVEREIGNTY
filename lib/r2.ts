import 'server-only'
import {requireEnv} from './env'
import {PLAYBACK_SECONDS} from './playback'
import {amzDate, encode, encodeKey, presignUrl, signRequest, UNSIGNED} from './sigv4'

// PLAN.md Sprint 5.8 — R2 speaks the S3 API, so it is signed here with node:crypto instead of adding an SDK.
// The browser gets exactly one thing from this file: a presigned PUT for one staging key, valid for 15 minutes and
// bound to the declared byte length. HEAD, ranged GET, copy and delete are server-only and signed call by call.
// Credentials come from lib/env.ts; no value is ever logged or included in an error.

const REGION = 'auto'
const SERVICE = 's3'
/** The browser's URL window. The upload ticket lives longer (six hours, 0010), so a slow upload can still be confirmed. */
const PRESIGN_SECONDS = 900
// Sprint 5.10 — a playback URL is a presigned GET for one object, valid for PLAYBACK_SECONDS (lib/playback.ts).
// That is long enough to start a track and for the first range requests, and short enough that a copied URL is not
// a permanent key. The player asks again before it lapses (components/player.tsx).

type R2 = {endpoint: string; host: string; bucket: string; accessKey: string; secretKey: string}
/** D31 — paid audio and site images live in separate buckets, under separate CORS and lifecycle rules. */
export type Bucket = 'audio' | 'images'

/** The required variables (D31). `requireEnv` throws an `EnvError` naming the missing one, never a value. */
function r2(which: Bucket = 'audio'): R2 {
  const endpoint = requireEnv('R2_ENDPOINT').replace(/\/+$/, '')
  // Read as well as used through the endpoint: the contract checks each variable on its own.
  requireEnv('R2_ACCOUNT_ID')
  const url = new URL(endpoint)
  return {
    endpoint,
    host: url.host,
    bucket: requireEnv(which === 'images' ? 'R2_BUCKET_IMAGES' : 'R2_BUCKET_AUDIO'),
    accessKey: requireEnv('R2_ACCESS_KEY_ID'),
    secretKey: requireEnv('R2_SECRET_ACCESS_KEY'),
  }
}

/**
 * A presigned PUT for one staging key. `contentLength` is signed into the URL, so R2 refuses a body of any other
 * size; the browser sends the File unchanged and XHR sets Content-Length from its byte length. The declared size
 * already passed the 300 MB check in the server action, and the stored object is measured again after upload.
 */
export function presignPut(key: string, contentLength: number, expiresSeconds = PRESIGN_SECONDS): string {
  const c = r2()
  return presignUrl({
    method: 'PUT',
    origin: c.endpoint,
    host: c.host,
    path: `/${c.bucket}/${encodeKey(key)}`,
    headers: {'content-length': String(contentLength)},
    region: REGION,
    service: SERVICE,
    accessKey: c.accessKey,
    secretKey: c.secretKey,
    date: new Date(),
    expiresSeconds,
  })
}

/**
 * A presigned GET for one stored object (Sprint 5.10). The caller has already confirmed, in the database, that this
 * person may play the item; this function only signs. `response-content-disposition=inline` and a fixed expiry are
 * part of the signature, so the browser can stream but not ask R2 for a different disposition.
 */
export function presignGet(key: string, expiresSeconds = PLAYBACK_SECONDS): string {
  const c = r2()
  return presignUrl({
    method: 'GET',
    origin: c.endpoint,
    host: c.host,
    path: `/${c.bucket}/${encodeKey(key)}`,
    headers: {},
    extraQuery: {'response-content-disposition': 'inline'},
    region: REGION,
    service: SERVICE,
    accessKey: c.accessKey,
    secretKey: c.secretKey,
    date: new Date(),
    expiresSeconds,
  })
}

/** One signed request. `extra` headers take part in the signature, so the server must receive exactly these values. */
async function send(method: 'HEAD' | 'GET' | 'PUT' | 'DELETE', key: string, extra: Record<string, string> = {}, which: Bucket = 'audio', body?: Uint8Array): Promise<Response> {
  const c = r2(which)
  const date = new Date()
  const path = `/${c.bucket}/${encodeKey(key)}`
  const signed = signRequest({
    method,
    path,
    headers: {host: c.host, ...extra, 'x-amz-content-sha256': UNSIGNED, 'x-amz-date': amzDate(date)},
    region: REGION,
    service: SERVICE,
    accessKey: c.accessKey,
    secretKey: c.secretKey,
    date,
  })
  // fetch sets Host from the URL; it is signed above and must not be overridden here.
  const headers = {...signed.headers} as Record<string, string>
  delete headers.host
  return fetch(`${c.endpoint}${path}`, {
    method,
    headers: {...headers, authorization: signed.authorization},
    // Never follow a redirect with a signed request: the Authorization header would go to another host.
    redirect: 'manual',
    ...(body && {body: body as unknown as BodyInit}),
  })
}

export type StoredObject = {size: number; etag: string}
/** The object's real size and ETag, or null when it isn't there. */
export async function headObject(key: string): Promise<StoredObject | null> {
  const r = await send('HEAD', key)
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`R2 HEAD ${r.status}`)
  const size = Number(r.headers.get('content-length'))
  return {size: Number.isFinite(size) ? size : 0, etag: r.headers.get('etag') ?? ''}
}

/** At most `max` bytes; `needPartial` refuses a server that ignored the Range header instead of buffering the file. */
async function ranged(key: string, range: string, max: number, needPartial: boolean): Promise<Uint8Array | null> {
  const r = await send('GET', key, {Range: range})
  if (r.status === 416) return null
  if (!r.ok) throw new Error(`R2 GET ${r.status}`)
  if (needPartial && r.status !== 206) return null
  if (!r.body) {
    const all = new Uint8Array(await r.arrayBuffer())
    return all.length > max ? all.subarray(0, max) : all
  }
  const reader = r.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (total < max) {
      const {done, value} = await reader.read()
      if (done) break
      if (!value) continue
      const take = value.length > max - total ? value.subarray(0, max - total) : value
      chunks.push(take)
      total += take.length
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  const out = new Uint8Array(total)
  let at = 0
  for (const chunk of chunks) {
    out.set(chunk, at)
    at += chunk.length
  }
  return out
}

/** The first bytes of an object (magic-byte sniffing). */
export const readHead = (key: string, max = 64 * 1024) => ranged(key, `bytes=0-${max - 1}`, max, false)
/** The last bytes of an object (an MP4 `moov`/`mvhd` is usually at the end). */
export const readTail = (key: string, max = 128 * 1024) => ranged(key, `bytes=-${max}`, max, true)

/**
 * Server-side copy, used to move a verified object out of the staging prefix.
 * SECURITY-REVIEW.md §8 S-02: the presigned PUT can be replayed until it expires, so the copy is bound to the ETag of
 * the bytes that were checked (`x-amz-copy-source-if-match`): a swap after verification makes R2 refuse the copy (412).
 * The stored Content-Type is replaced with the sniffed type, never the one the uploading browser sent.
 */
export async function copyObject(source: string, destination: string, verified: {etag: string; contentType: string}): Promise<void> {
  if (!verified.etag) throw new Error('R2 COPY without an ETag')
  const c = r2()
  const from = `/${c.bucket}/${encodeKey(source)}`
  const r = await send('PUT', destination, {
    'x-amz-copy-source': from,
    'x-amz-copy-source-if-match': verified.etag,
    'x-amz-metadata-directive': 'REPLACE',
    'content-type': verified.contentType,
  })
  if (!r.ok) throw new Error(`R2 COPY ${r.status}`)
}

/** Best-effort removal (a failed verify, a refused save, or a deleted audio row). */
export async function deleteObject(key: string, which: Bucket = 'audio'): Promise<void> {
  const r = await send('DELETE', key, {}, which)
  if (!r.ok && r.status !== 404) throw new Error(`R2 DELETE ${r.status}`)
}

// ---------------------------------------------------------------------------------------------------------------
// Images (PLAN.md Sprints 5.6 and 5.7). The originals bucket prefix is never served (SECURITY-REVIEW.md F-05, F-06):
// only the WebP variants that finalise wrote, through the /img route.
// ---------------------------------------------------------------------------------------------------------------

/** A presigned PUT for one original. Both the byte length and the declared type are part of the signature. */
export function presignImagePut(key: string, contentLength: number, contentType: string): string {
  const c = r2('images')
  return presignUrl({
    method: 'PUT',
    origin: c.endpoint,
    host: c.host,
    path: `/${c.bucket}/${encodeKey(key)}`,
    headers: {'content-length': String(contentLength), 'content-type': contentType},
    region: REGION,
    service: SERVICE,
    accessKey: c.accessKey,
    secretKey: c.secretKey,
    date: new Date(),
    expiresSeconds: PRESIGN_SECONDS,
  })
}

/**
 * The whole object, once, or null when it isn't there or is larger than `max` (read stops at `max + 1` bytes, so an
 * oversized or swapped object is never buffered whole). Finalise reads the original with this and uses only these bytes.
 */
export async function readImageObject(key: string, max: number): Promise<Uint8Array | null> {
  const r = await send('GET', key, {}, 'images')
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`R2 GET ${r.status}`)
  if (!r.body) {
    const all = new Uint8Array(await r.arrayBuffer())
    return all.length > max ? null : all
  }
  const reader = r.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const {done, value} = await reader.read()
      if (done) break
      if (!value) continue
      total += value.length
      if (total > max) return null
      chunks.push(value)
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  const out = new Uint8Array(total)
  let at = 0
  for (const chunk of chunks) {
    out.set(chunk, at)
    at += chunk.length
  }
  return out
}

/** Writes one server-made object (a re-encoded variant) with its real type. */
export async function putImageObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
  const r = await send('PUT', key, {'content-type': contentType}, 'images', body)
  if (!r.ok) throw new Error(`R2 PUT ${r.status}`)
}

/** The stored object as a stream for the /img route, or null when it isn't there. */
export async function getImageStream(key: string): Promise<{body: ReadableStream<Uint8Array>; size: number | null; etag: string} | null> {
  const r = await send('GET', key, {}, 'images')
  if (r.status === 404 || r.status === 403) return null
  if (!r.ok || !r.body) throw new Error(`R2 GET ${r.status}`)
  const size = Number(r.headers.get('content-length'))
  return {body: r.body, size: Number.isFinite(size) && size > 0 ? size : null, etag: r.headers.get('etag') ?? ''}
}

/** Every key under a prefix in the images bucket (ListObjectsV2, followed through continuation tokens). */
export async function listImageKeys(prefix: string): Promise<string[]> {
  const c = r2('images')
  const keys: string[] = []
  let token: string | undefined
  do {
    const query: Record<string, string> = {'list-type': '2', prefix, 'max-keys': '1000', ...(token && {'continuation-token': token})}
    const date = new Date()
    const path = `/${c.bucket}`
    const signed = signRequest({
      method: 'GET', path, query,
      headers: {host: c.host, 'x-amz-content-sha256': UNSIGNED, 'x-amz-date': amzDate(date)},
      region: REGION, service: SERVICE, accessKey: c.accessKey, secretKey: c.secretKey, date,
    })
    const headers = {...signed.headers} as Record<string, string>
    delete headers.host
    // The same encoding and order as the signature's canonical query.
    const qs = Object.keys(query).sort().map(k => `${encode(k)}=${encode(query[k])}`).join('&')
    const r = await fetch(`${c.endpoint}${path}?${qs}`, {headers: {...headers, authorization: signed.authorization}, redirect: 'manual'})
    if (!r.ok) throw new Error(`R2 LIST ${r.status}`)
    const xml = await r.text()
    for (const m of xml.matchAll(/<Key>([^<]*)<\/Key>/g)) keys.push(m[1].replace(/&amp;/g, '&'))
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? /<NextContinuationToken>([^<]*)<\/NextContinuationToken>/.exec(xml)?.[1] : undefined
  } while (token)
  return keys
}

/** Deletes every object under a prefix in the images bucket. Missing objects are not an error. */
export async function deleteImagePrefix(prefix: string): Promise<number> {
  const keys = await listImageKeys(prefix)
  for (const key of keys) await deleteObject(key, 'images')
  return keys.length
}

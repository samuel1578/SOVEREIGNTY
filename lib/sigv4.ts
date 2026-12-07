import {createHash, createHmac} from 'node:crypto'

// PLAN.md Sprint 5.8 — the SigV4 primitives that sign R2 requests, kept apart from the S3 request functions in
// lib/r2.ts so the published AWS test vectors (tests/r2-sign.test.ts) exercise the same code the app uses.
// Both paths share one signing key and one canonical-request rule: a header-signed request (HEAD/GET/PUT/DELETE)
// and a presigned URL (the browser's PUT). No credential is ever logged or returned to a caller.

export const ALGORITHM = 'AWS4-HMAC-SHA256'
/** Presigned URLs and our signed requests carry no payload hash; the object is verified after it lands (HEAD). */
export const UNSIGNED = 'UNSIGNED-PAYLOAD'

/** RFC 3986, as SigV4 requires (encodeURIComponent leaves !'()* alone). */
export const encode = (value: string) =>
  encodeURIComponent(value).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())
/** Keys are paths: encode each segment, keep the slashes. */
export const encodeKey = (key: string) => key.split('/').map(encode).join('/')
export const sha256 = (data: string) => createHash('sha256').update(data).digest('hex')
export const hmac = (key: Buffer | string, data: string) => createHmac('sha256', key).update(data).digest()
/** 2026-12-06T12:34:56.789Z -> 20261206T123456Z. */
export const amzDate = (d = new Date()) => d.toISOString().replace(/[:-]|\.\d{3}/g, '')
export const scopeFor = (date: string, region: string, service: string) =>
  `${date}/${region}/${service}/aws4_request`
export function signingKey(secret: string, date: string, region: string, service: string) {
  return hmac(hmac(hmac(hmac('AWS4' + secret, date), region), service), 'aws4_request')
}
/** Parameters in SigV4 order (byte order after encoding); values are encoded exactly once. */
const queryString = (query: Record<string, string>) =>
  Object.keys(query).sort().map(k => `${encode(k)}=${encode(query[k])}`).join('&')

type Common = {region: string; service: string; accessKey: string; secretKey: string; date: Date}

export type SignInput = Common & {
  method: string
  /** The already-encoded path, starting with `/`. */
  path: string
  query?: Record<string, string>
  /** Every header that must be signed; `host` and `x-amz-date` included. */
  headers: Record<string, string>
  /** The payload hash; defaults to UNSIGNED-PAYLOAD. */
  payloadHash?: string
}

/** A header-signed request: the Authorization value and the normalised headers it covers. */
export function signRequest(input: SignInput) {
  const at = amzDate(input.date)
  const date = at.slice(0, 8)
  const scope = scopeFor(date, input.region, input.service)
  const headers: Record<string, string> = {}
  for (const [name, value] of Object.entries(input.headers)) {
    headers[name.toLowerCase()] = value.trim().replace(/\s+/g, ' ')
  }
  const names = Object.keys(headers).sort()
  const canonicalHeaders = names.map(n => `${n}:${headers[n]}\n`).join('')
  const signedHeaders = names.join(';')
  const payload = input.payloadHash ?? UNSIGNED
  const canonical = [input.method, input.path, queryString(input.query ?? {}), canonicalHeaders, signedHeaders, payload].join('\n')
  const toSign = [ALGORITHM, at, scope, sha256(canonical)].join('\n')
  const signature = hmac(signingKey(input.secretKey, date, input.region, input.service), toSign).toString('hex')
  const authorization = `${ALGORITHM} Credential=${input.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
  return {authorization, headers, canonicalRequest: canonical, signature}
}

export type PresignInput = Common & {
  method: string
  /** The origin only, no trailing slash (for example `https://<account>.r2.cloudflarestorage.com`). */
  origin: string
  host: string
  /** The already-encoded path, starting with `/`. */
  path: string
  extraQuery?: Record<string, string>
  /** Extra headers the signature binds, such as `content-length`; `host` is always included. */
  headers?: Record<string, string>
  expiresSeconds: number
}

/** A presigned URL: one method, one path, one expiry and (optionally) a required header value. */
export function presignUrl(input: PresignInput): string {
  const at = amzDate(input.date)
  const date = at.slice(0, 8)
  const scope = scopeFor(date, input.region, input.service)
  const headers: Record<string, string> = {host: input.host}
  for (const [name, value] of Object.entries(input.headers ?? {})) {
    headers[name.toLowerCase()] = value.trim().replace(/\s+/g, ' ')
  }
  const names = Object.keys(headers).sort()
  const canonicalHeaders = names.map(n => `${n}:${headers[n]}\n`).join('')
  const signedHeaders = names.join(';')
  const query = {
    'X-Amz-Algorithm': ALGORITHM,
    'X-Amz-Credential': `${input.accessKey}/${scope}`,
    'X-Amz-Date': at,
    'X-Amz-Expires': String(input.expiresSeconds),
    'X-Amz-SignedHeaders': signedHeaders,
    ...input.extraQuery,
  }
  const canonicalQuery = queryString(query)
  const canonical = [input.method, input.path, canonicalQuery, canonicalHeaders, signedHeaders, UNSIGNED].join('\n')
  const toSign = [ALGORITHM, at, scope, sha256(canonical)].join('\n')
  const signature = hmac(signingKey(input.secretKey, date, input.region, input.service), toSign).toString('hex')
  return `${input.origin}${input.path}?${canonicalQuery}&X-Amz-Signature=${signature}`
}

/*
 * D53 — checks that R2 enforces what a presigned image PUT signs: the byte length and the content type.
 * Uses the app's own signer (lib/r2.ts) and its env contract, against the images bucket.
 *
 * Run it yourself, with the DEV credentials in .env.local (never PROD):
 *   pnpm dlx tsx --conditions=react-server --env-file=.env.local scripts/r2-presign-check.ts
 * (pnpm 12 stops dlx at tsx's esbuild build step with ERR_PNPM_IGNORED_BUILDS; allowing it is your call:
 *  `pnpm dlx --allow-build=esbuild tsx …`. --conditions=react-server makes `server-only` importable.)
 *
 * It PUTs three small objects to one throwaway key under originals/ (the 1-day lifecycle rule covers it too) and
 * deletes the key at the end. Expected:
 *   correct length and type   → 200
 *   one byte more than signed → 403 (SignatureDoesNotMatch, or another 4xx)
 *   another content type      → 403
 * Exits 1 if R2 accepts either wrong request. Prints statuses and S3 error codes only: no credential, no signed URL.
 */
import {randomUUID} from 'node:crypto'
import {deleteObject, presignImagePut} from '../lib/r2'

const SIGNED_TYPE = 'image/jpeg'
const SIGNED_SIZE = 16

type Attempt = {label: string; body: Uint8Array; type: string; wantOk: boolean}

async function put(url: string, body: Uint8Array, type: string): Promise<{status: number; code: string}> {
  const r = await fetch(url, {method: 'PUT', body, headers: {'content-type': type}})
  const text = await r.text().catch(() => '')
  const code = /<Code>([^<]+)<\/Code>/.exec(text)?.[1] ?? ''
  return {status: r.status, code}
}

async function main(): Promise<number> {
  const key = `originals/presign-check-${randomUUID()}`
  const attempts: Attempt[] = [
    {label: 'correct length and type', body: new Uint8Array(SIGNED_SIZE), type: SIGNED_TYPE, wantOk: true},
    {label: `wrong length (${SIGNED_SIZE + 1} bytes, signed ${SIGNED_SIZE})`, body: new Uint8Array(SIGNED_SIZE + 1), type: SIGNED_TYPE, wantOk: false},
    {label: `wrong type (image/png, signed ${SIGNED_TYPE})`, body: new Uint8Array(SIGNED_SIZE), type: 'image/png', wantOk: false},
  ]
  console.log(`Throwaway key: ${key}`)
  let bad = 0
  for (const a of attempts) {
    // A fresh URL each time, signed for SIGNED_SIZE bytes of SIGNED_TYPE, as the app signs a ticket.
    const url = presignImagePut(key, SIGNED_SIZE, SIGNED_TYPE)
    let line: string
    try {
      const {status, code} = await put(url, a.body, a.type)
      const ok = status >= 200 && status < 300
      const verdict = ok === a.wantOk ? 'as expected' : a.wantOk ? 'UNEXPECTED: refused' : 'UNEXPECTED: accepted'
      if (ok !== a.wantOk) bad++
      line = `${status}${code ? ' ' + code : ''} — ${verdict}`
    } catch (e) {
      bad++
      line = `request failed: ${e instanceof Error ? e.message : String(e)}`
    }
    console.log(`${a.label.padEnd(44)} ${line}`)
  }
  try {
    await deleteObject(key, 'images')
    console.log('Throwaway key deleted.')
  } catch (e) {
    console.log(`Could not delete the throwaway key (the originals/ lifecycle rule removes it within a day): ${e instanceof Error ? e.message : String(e)}`)
  }
  console.log(bad ? `${bad} check(s) did not behave as expected.` : 'R2 enforces the signed length and type.')
  return bad ? 1 : 0
}

main().then(code => process.exit(code), e => {
  console.error(e instanceof Error ? e.message : String(e))
  process.exit(1)
})

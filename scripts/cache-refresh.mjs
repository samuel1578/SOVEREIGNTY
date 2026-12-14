// pnpm cache:refresh — expire every database-backed cache tag of a running app (PLAN.md "Cache invalidation", D50).
// For DEV, where Supabase can't reach http://localhost: run it after an SQL or dashboard edit. It sends the same signed
// POST the 0013 triggers send, listing every watched table, to <NEXT_PUBLIC_SITE_URL>/api/revalidate.
// Reads REVALIDATE_SECRET and NEXT_PUBLIC_SITE_URL from the environment or .env.local (only those two lines). Prints the
// HTTP status code only: never the secret, the signature or the body.
import {createHmac} from 'node:crypto'
import {existsSync, readFileSync} from 'node:fs'

/** The same list as REVALIDATE_TABLES in lib/revalidate.ts (tests/revalidate.test.ts keeps the two in step). */
const TABLES = ['tiers', 'tier_prices', 'course_modules', 'lessons', 'audio_categories', 'audio_tracks', 'site_copy', 'image_slots']

const local = existsSync('.env.local') ? readFileSync('.env.local', 'utf8').split(/\r?\n/) : []
function read(name) {
  if (process.env[name]) return process.env[name].trim()
  const line = local.find(l => l.startsWith(`${name}=`))
  return line ? line.slice(name.length + 1).trim().replace(/^(['"])(.*)\1$/, '$2') : ''
}

const secret = read('REVALIDATE_SECRET')
const site = read('NEXT_PUBLIC_SITE_URL')
if (!secret || !site) {
  console.error(`Set ${!secret ? 'REVALIDATE_SECRET' : 'NEXT_PUBLIC_SITE_URL'} in .env.local first (see .env.example).`)
  process.exit(1)
}

const body = JSON.stringify({tables: TABLES, ts: Math.floor(Date.now() / 1000)})
const signature = createHmac('sha256', secret).update(body, 'utf8').digest('hex')
try {
  const res = await fetch(new URL('/api/revalidate', site), {
    method: 'POST',
    headers: {'content-type': 'application/json', 'x-rts-signature': signature},
    body,
  })
  console.log(res.status)
  process.exit(res.status === 204 ? 0 : 1)
} catch {
  console.error('Could not reach the app. Is `pnpm dev` running?')
  process.exit(1)
}

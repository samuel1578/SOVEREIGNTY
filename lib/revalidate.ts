import 'server-only'
import {createHmac,timingSafeEqual} from 'node:crypto'
import {z} from 'zod'
import {COPY_PAGES} from './copy'
import {copyTags} from './services/copy'
import {IMAGE_PAGES,slotTag} from './images'
import type {Database} from './database.types'

// Cache invalidation (PLAN.md "Cache invalidation", D50) — the server side of migration 0013. A statement-level trigger on
// each table below POSTs {"tables":[<table>],"ts":<epoch seconds>} to /api/revalidate, signed with REVALIDATE_SECRET
// (HMAC-SHA256 of the raw body, hex, in x-rts-signature). The route maps table names to cache tags with this allowlist
// only: a tag is never taken from the request, and an unknown table is ignored.
//
// Which tags each table expires (the cached reads are lib/services/catalog.ts and lib/services/public.ts):
//   tiers, tier_prices, course_modules, lessons   `catalog`: every catalogue entry (tier list, tier addresses, each
//                                                 tier's outline and preview transcripts). A trigger can't tell which
//                                                 tier a statement touched, so it expires them all.
//   audio_categories, audio_tracks                `audio`: the free-audio list.
//   site_copy                                     `copy:<page>` for every page (a statement may touch any page).
//   image_slots (trigger in 0014, D53)            `slots:<page>` for every image page (lib/images.ts IMAGE_PAGES), for
//                                                 the same reason. There is no `global` image page and no read is
//                                                 tagged `slots:global`, so none is expired.
// Site settings are not read from the database yet (mock store), so no table maps to them.
// Per-user data (entitlements, progress, purchases) is never cached, so it is never listed.

type Table=keyof Database['public']['Tables']
const tables=<const T extends readonly Table[]>(t:T)=>t
/** Every table a trg_95_revalidate trigger watches (0013, and 0014 for image_slots). tests/revalidate.test.ts checks the
 *  migrations list exactly these. */
export const REVALIDATE_TABLES=tables(['tiers','tier_prices','course_modules','lessons','audio_categories','audio_tracks','site_copy','image_slots'])
/** The tables whose trigger is created by 0013; image_slots gets its own in 0014, after the table exists. */
export const TABLES_IN_0013=REVALIDATE_TABLES.filter(t=>t!=='image_slots')
export type RevalidateTable=typeof REVALIDATE_TABLES[number]
const ALL_COPY=COPY_PAGES.flatMap(p=>copyTags(p))
export const TABLE_TAGS:{readonly [K in RevalidateTable]:readonly string[]}={
  tiers:['catalog'],tier_prices:['catalog'],course_modules:['catalog'],lessons:['catalog'],
  audio_categories:['audio'],audio_tracks:['audio'],
  site_copy:ALL_COPY,
  image_slots:IMAGE_PAGES.map(slotTag),
}

/** Bytes. A body listing every table is about 120. */
export const MAX_BODY=2048
export const MAX_TABLES=20
/** Seconds a signed body stays valid either side of the server's clock. */
export const MAX_SKEW=300
export const SIGNATURE_HEADER='x-rts-signature'

const body=z.object({tables:z.array(z.string().max(63)).max(MAX_TABLES),ts:z.number().int()}).strict()
export type RevalidateBody=z.infer<typeof body>
export const parseBody=(json:unknown):RevalidateBody|null=>{const r=body.safeParse(json);return r.success?r.data:null}

export const sign=(raw:string,secret:string)=>createHmac('sha256',secret).update(raw,'utf8').digest('hex')
/** Constant-time check of a hex signature over the raw body. */
export function validSignature(raw:string,header:string|null,secret:string):boolean{
  if(!header||!/^[0-9a-f]{64}$/i.test(header))return false
  return timingSafeEqual(Buffer.from(sign(raw,secret),'hex'),Buffer.from(header,'hex'))
}
export const freshTimestamp=(ts:number,nowMs=Date.now())=>Math.abs(nowMs/1000-ts)<=MAX_SKEW

const isTable=(t:string):t is RevalidateTable=>Object.hasOwn(TABLE_TAGS,t)
/** The allowlisted tables named in the body, once each, and the distinct tags they expire. */
export function tagsFor(names:readonly string[]):{tables:RevalidateTable[];tags:string[]}{
  const known=[...new Set(names.filter(isTable))]
  return {tables:known,tags:[...new Set(known.flatMap(t=>TABLE_TAGS[t]))]}
}

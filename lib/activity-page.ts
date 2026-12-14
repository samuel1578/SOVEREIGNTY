// Admin → Activity: keyset pages, newest first by (createdAt, id), ACTIVITY_PAGE rows a page. No offset.
// The cursor is the last row shown. Who/What are words the app builds from each row (lib/backend/people.ts), so they
// are matched here, while reading forward from the cursor in batches; the dates bound the read itself.
import type {ActivityEntry} from './types'

export const ACTIVITY_PAGE=25
export type ActivityFilters={who?:string;what?:string;from?:string;to?:string}
/** A position in the log: rows strictly older than (at, id). `id: null` = strictly older than `at`. */
export type ActivityCursor={at:string;id:string|null}
export type ActivityPage={rows:ActivityEntry[];next:string|null}
/** Reads up to `max` rows strictly after `before`, newest first (the database's admin_activity_page, or the mock). */
export type ActivityReader=(before:ActivityCursor|null,max:number)=>Promise<ActivityEntry[]>

const SEP='|'
export const encodeCursor=(c:{at:string;id:string|null})=>c.at+SEP+(c.id??'')
/** null when the text isn't a cursor this module wrote. */
export function decodeCursor(s:string):ActivityCursor|null{
  const i=s.lastIndexOf(SEP)
  if(i<1)return null
  const at=s.slice(0,i),id=s.slice(i+1)
  if(!Number.isFinite(Date.parse(at))||!/^[A-Za-z0-9-]{0,64}$/.test(id))return null
  return {at,id:id||null}
}
const DAY=/^\d{4}-\d{2}-\d{2}$/
/** Start of a UTC day, as a time. */
const dayStart=(d:string)=>Date.parse(d+'T00:00:00Z')

/** One page. `batch` rows are read at a time and at most `maxScan` per call: a narrow filter on a long log returns
 *  what it found so far with a cursor, and "Load more" carries on from there. */
export async function pageActivity(read:ActivityReader,f:ActivityFilters,cursor:string|null,o:{batch?:number;maxScan?:number}={}):Promise<ActivityPage>{
  const batch=o.batch??100,maxScan=o.maxScan??2000
  let before:ActivityCursor|null=cursor?decodeCursor(cursor):null
  if(cursor&&!before)throw new Error('bad cursor')
  // The day after `to`, at midnight: everything on `to` is included.
  if(!before&&f.to&&DAY.test(f.to))before={at:new Date(dayStart(f.to)+86_400_000).toISOString(),id:null}
  const from=f.from&&DAY.test(f.from)?dayStart(f.from):null
  const match=(a:ActivityEntry)=>(!f.who||a.actorName===f.who)&&(!f.what||a.action===f.what)
  const out:ActivityEntry[]=[]
  const done=(more:boolean):ActivityPage=>({rows:out.slice(0,ACTIVITY_PAGE),next:more&&out.length?encodeCursor({at:out[Math.min(out.length,ACTIVITY_PAGE)-1].createdAt,id:out[Math.min(out.length,ACTIVITY_PAGE)-1].id}):null})
  let scanned=0
  for(;;){
    const rows=await read(before,batch)
    for(const r of rows){
      scanned++
      if(from!==null&&Date.parse(r.createdAt)<from)return done(false)
      // One row past a full page proves there is a next page.
      if(match(r)){out.push(r);if(out.length>ACTIVITY_PAGE)return done(true)}
      before={at:r.createdAt,id:r.id}
    }
    if(rows.length<batch)return done(false)
    if(scanned>=maxScan)return {rows:out,next:before?encodeCursor(before):null}
  }
}

/** The mock log in the same order and with the same cursor rule as the database (ids compared as text). */
export function mockReader(all:ActivityEntry[]):ActivityReader{
  const key=(a:{createdAt:string;id:string})=>[Date.parse(a.createdAt),a.id] as const
  const sorted=[...all].sort((a,b)=>{const [ta,ia]=key(a),[tb,ib]=key(b);return tb-ta||(ib<ia?-1:ib>ia?1:0)})
  return async(before,max)=>{
    const rows=before?sorted.filter(a=>{const t=Date.parse(a.createdAt),bt=Date.parse(before.at);return t<bt||(before.id!==null&&t===bt&&a.id<before.id)}):sorted
    return rows.slice(0,max)
  }
}

import 'server-only'
import {createHmac,randomBytes} from 'node:crypto'
import {env} from './env'
import {mocksOn} from './runtime-target'
import {UserError} from './services/errors'
import {copy} from './copy'
import {logError} from './log'
import {serviceClient} from './supabase/service'

// F-14 — fixed-window rate limits (docs/DECISIONS.md D32, D36). Keys are HMAC-SHA256 of the limit name and its parts (an
// address, a normalised email, a user id) with RATE_LIMIT_SALT, so no address, email or id is stored as written.
// Mocks off: one shared count in the database (private.rate_limit_hit, migration 0005) through the service client.
// Mocks on (D6), or if the database call fails: in memory, per process.

export type Limit={readonly max:number;readonly windowMs:number}
export const LIMITS={
  /** Per client address. */
  signUp:{max:5,windowMs:10*60_000},
  /** Per email, whatever the address: one inbox can't be flooded with sign-up links. */
  signUpEmail:{max:3,windowMs:60*60_000},
  /** Sign-in links (Sprint 5.3): per address, then per email. The 6th request in a few minutes is refused. */
  signIn:{max:5,windowMs:10*60_000},
  signInEmail:{max:5,windowMs:60*60_000},
  /** Sign-in codes: attempts per address, then per email, on top of Supabase's own limits. */
  signInCode:{max:20,windowMs:15*60_000},
  signInCodeEmail:{max:5,windowMs:15*60_000},
  contact:{max:5,windowMs:60*60_000},
  contactEmail:{max:5,windowMs:60*60_000},
  progress:{max:60,windowMs:60_000},
  /** Sprint 5.10 — signed playback URL requests. The player needs a handful per listen; 60 a minute allows retries. */
  playback:{max:60,windowMs:60_000},
  /** Cache invalidation (D50) — signed POSTs to /api/revalidate, per client address. The 0013 triggers send one per
   *  write statement, so a bulk edit in the SQL editor can send dozens; past the limit the bounded lifetime catches up. */
  revalidate:{max:120,windowMs:60_000},
  /** PLAN.md 5.6 (D43) — profile photo upload tickets, per member. Each one may cost a sharp decode at finalise. */
  avatarUpload:{max:10,windowMs:60*60_000},
  /** D53 — profile photo finalises across the whole site (key `site`): each one is a sharp decode. */
  avatarFinaliseSite:{max:120,windowMs:60*60_000},
  /** D53 — site image upload tickets, per staff member. */
  imageUpload:{max:60,windowMs:60*60_000},
} as const satisfies Record<string,Limit>
export type LimitName=keyof typeof LIMITS
/** The memory cap: once reached, expired windows go first, then the oldest. */
export const MAX_KEYS=10_000

type Bucket={count:number;resetAt:number}
const g=globalThis as unknown as {__rtsRate?:Map<string,Bucket>;__rtsDevSalt?:string}
const buckets:Map<string,Bucket>=g.__rtsRate??=new Map()

/** The salt. Mock mode without one gets a random salt for this process only. */
function salt():string{
  const s=env('RATE_LIMIT_SALT')
  if(s)return s
  if(mocksOn())return g.__rtsDevSalt??=randomBytes(32).toString('hex')
  throw new UserError(copy('error.tooMany'))
}
export const limitKey=(name:LimitName,parts:readonly string[])=>createHmac('sha256',salt()).update([name,...parts].join('\u0000')).digest('base64url')
/** The form of an email used in a limit key: one inbox, one count. */
export const normalEmail=(email:string)=>email.normalize('NFKC').trim().toLowerCase()

function prune(now:number){
  if(buckets.size<=MAX_KEYS)return
  for(const [k,b] of buckets)if(b.resetAt<=now)buckets.delete(k)
  for(const k of buckets.keys()){if(buckets.size<=MAX_KEYS)break;buckets.delete(k)}
}
export type Hit={ok:true}|{ok:false;retryAfterSeconds:number}
/** The in-memory counter: counts one attempt against `name` for these parts. */
export function hit(name:LimitName,parts:readonly string[],now=Date.now()):Hit{
  const {max,windowMs}=LIMITS[name],key=limitKey(name,parts)
  let b=buckets.get(key)
  if(!b||b.resetAt<=now){b={count:0,resetAt:now+windowMs};buckets.delete(key);buckets.set(key,b);prune(now)}
  b.count++
  return b.count<=max?{ok:true}:{ok:false,retryAfterSeconds:Math.ceil((b.resetAt-now)/1000)}
}

async function sharedHit(name:LimitName,parts:readonly string[]):Promise<boolean>{
  const {max,windowMs}=LIMITS[name]
  const {data,error}=await serviceClient().rpc('rate_limit_hit',{key:limitKey(name,parts),max,window_seconds:Math.ceil(windowMs/1000)})
  if(error||typeof data!=='boolean')throw new Error(`rate_limit_hit failed${error?.code?` (${error.code})`:''}`)
  return data
}
/** Counts one attempt; true while within the limit. */
async function allowed(name:LimitName,parts:readonly string[]):Promise<boolean>{
  if(mocksOn())return hit(name,parts).ok
  try{return await sharedHit(name,parts)}
  catch(e){
    // Degrade to this process's memory rather than letting everything through or blocking everyone.
    logError('rate-limit',e)
    return hit(name,parts).ok
  }
}
const refuse=()=>new UserError(copy('error.tooMany'))

/** For services: refuses with the site's "too many attempts" message once the limit is passed. */
export async function limit(name:LimitName,parts:readonly string[]){if(!(await allowed(name,parts)))throw refuse()}

/** Sign-up, sign-in and contact: always per email; also per client address when there is one. With no address there is no
 *  shared "unknown" count: the email alone decides. */
export async function limitCaller(name:'signUp'|'signIn'|'signInCode'|'contact',email:string,address:string|undefined){
  const byEmail=allowed(`${name}Email`,[normalEmail(email)])
  const byAddress=address?allowed(name,[address]):Promise.resolve(true)
  const [a,b]=await Promise.all([byEmail,byAddress])
  if(!a||!b)throw refuse()
}

/** Tests only. */
export const resetRateLimits=()=>buckets.clear()
export const rateLimitKeys=()=>buckets.size

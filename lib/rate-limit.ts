import 'server-only'
import {createHmac,randomBytes} from 'node:crypto'
import {env} from './env'
import {mocksOn} from './runtime-target'
import {UserError} from './services/errors'
import {copy} from './copy'

// PLAN.md Sprint 5.1 (F-14) — fixed-window rate limits. Keys are HMAC-SHA256 of the limit name and its parts (an IP,
// a user id) with RATE_LIMIT_SALT, so no IP address or id is kept in memory as written.
// In memory, per process: limits reset on restart and aren't shared between processes (docs/DECISIONS.md D32).
// TODO(backend): Sprint 5.2 — move to the `private.rate_limits` table so every process shares one count.

export type Limit={readonly max:number;readonly windowMs:number}
export const LIMITS={
  signUp:{max:5,windowMs:10*60_000},
  contact:{max:5,windowMs:60*60_000},
  progress:{max:60,windowMs:60_000},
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

function prune(now:number){
  if(buckets.size<=MAX_KEYS)return
  for(const [k,b] of buckets)if(b.resetAt<=now)buckets.delete(k)
  for(const k of buckets.keys()){if(buckets.size<=MAX_KEYS)break;buckets.delete(k)}
}
export type Hit={ok:true}|{ok:false;retryAfterSeconds:number}
/** Counts one attempt against `name` for these parts. */
export function hit(name:LimitName,parts:readonly string[],now=Date.now()):Hit{
  const {max,windowMs}=LIMITS[name],key=limitKey(name,parts)
  let b=buckets.get(key)
  if(!b||b.resetAt<=now){b={count:0,resetAt:now+windowMs};buckets.delete(key);buckets.set(key,b);prune(now)}
  b.count++
  return b.count<=max?{ok:true}:{ok:false,retryAfterSeconds:Math.ceil((b.resetAt-now)/1000)}
}
/** For services: refuses with the site's "too many attempts" message once the limit is passed. */
export function limit(name:LimitName,parts:readonly string[]){if(!hit(name,parts).ok)throw new UserError(copy('error.tooMany'))}
/** Tests only. */
export const resetRateLimits=()=>buckets.clear()
export const rateLimitKeys=()=>buckets.size

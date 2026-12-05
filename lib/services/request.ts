import 'server-only'
import {cookies,headers} from 'next/headers'
import {runWith,type RequestContext} from './store'
import {SITE_URL} from '../config'
import {env} from '../env'
import {mocksOn} from '../runtime-target'
import {liveActor,type Actor} from './live-auth'
import {logError} from '../log'
// D6 — wraps every server action / route handler call: snapshots cookies, reads `?mockError=1` and `?mockUpload=…`
// from the calling page (Referer), runs the service, then applies queued cookie writes.
// Sprint 5.4 — mocks off, the caller is resolved here once per request (verified user, role from public.profiles, staff
// session age) and every service's guard() reads it. Only requests that carry a Supabase session cookie pay for it.
/** The client's address as the host's proxies saw it, only ever used hashed as a rate-limit key (F-14).
 *  TRUSTED_PROXY_HOPS (default 1) proxies each append one `X-Forwarded-For` entry, so the client is that many entries
 *  from the end; anything earlier is whatever the client sent. `X-Real-IP` is used only without `X-Forwarded-For`.
 *  0 hops trusts neither header. Unknown: Hostinger's proxy chain (PLAN.md §7). */
export function clientAddress(h:Headers,hops=trustedHops()):string|undefined{
  if(hops<1)return undefined
  const list=h.get('x-forwarded-for')?.split(',').map(s=>s.trim()).filter(Boolean)??[]
  const found=list.length?list.at(-hops):h.get('x-real-ip')?.trim()
  return found?found.slice(0,64):undefined
}
const trustedHops=()=>Number(env('TRUSTED_PROXY_HOPS')??1)
export async function withRequest<T>(fn:()=>Promise<T>):Promise<T>{
  const jar=await cookies(),h=await headers()
  let mockError=false,mockUpload:string|undefined
  try{const q=new URL(h.get('referer')||'').searchParams;mockError=q.get('mockError')==='1';mockUpload=q.get('mockUpload')??undefined}catch{}
  const all=jar.getAll()
  const context:RequestContext={cookies:Object.fromEntries(all.map(c=>[c.name,c.value])),mockError,mockUpload,writes:[],ip:clientAddress(h)}
  if(!mocksOn())context.actor=all.some(c=>SESSION_COOKIE.test(c.name))?await resolveActor():null
  const out=await runWith(context,fn)
  for(const c of context.writes)jar.set(c.name,c.value,{path:'/',sameSite:'lax',maxAge:c.maxAge,secure:SITE_URL.startsWith('https://')})
  return out
}

/** Supabase's session cookies are named sb-<project ref>-auth-token (chunked: .0, .1, …). */
const SESSION_COOKIE=/^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/
/** Fails closed: if the auth server or the database can't answer, the caller is treated as signed out. */
async function resolveActor():Promise<Actor|null>{
  try{return await liveActor()}catch(e){logError('auth.actor',e);return null}
}

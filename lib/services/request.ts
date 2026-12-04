import 'server-only'
import {cookies,headers} from 'next/headers'
import {runWith,type RequestContext} from './store'
import {SITE_URL} from '../config'
import {env} from '../env'
// D6 — wraps every server action / route handler call: snapshots cookies, reads `?mockError=1` and `?mockUpload=…`
// from the calling page (Referer), runs the service, then applies queued cookie writes.
// TODO(backend): server-only — replace the cookie snapshot with the Supabase server client.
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
  const context:RequestContext={cookies:Object.fromEntries(jar.getAll().map(c=>[c.name,c.value])),mockError,mockUpload,writes:[],ip:clientAddress(h)}
  const out=await runWith(context,fn)
  for(const c of context.writes)jar.set(c.name,c.value,{path:'/',sameSite:'lax',maxAge:c.maxAge,secure:SITE_URL.startsWith('https://')})
  return out
}

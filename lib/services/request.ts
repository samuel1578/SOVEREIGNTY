import 'server-only'
import {cookies,headers} from 'next/headers'
import {runWith,type RequestContext} from './store'
import {SITE_URL} from '../config'
// D6 — wraps every server action / route handler call: snapshots cookies, reads `?mockError=1` and `?mockUpload=…`
// from the calling page (Referer), runs the service, then applies queued cookie writes.
// TODO(backend): server-only — replace the cookie snapshot with the Supabase server client.
/** Sprint 5.1 — the address the host's proxy saw: the LAST `X-Forwarded-For` entry (the one the proxy added; earlier
 *  entries are whatever the client sent), else `X-Real-IP`. Only used, hashed, as a rate-limit key.
 *  Unknown: Hostinger's proxy chain (PLAN.md §7). With more than one trusted proxy this must take an earlier entry. */
export function clientAddress(h:Headers):string|undefined{
  const last=h.get('x-forwarded-for')?.split(',').map(s=>s.trim()).filter(Boolean).at(-1)
  return (last||h.get('x-real-ip')?.trim()||undefined)?.slice(0,64)
}
export async function withRequest<T>(fn:()=>Promise<T>):Promise<T>{
  const jar=await cookies(),h=await headers()
  let mockError=false,mockUpload:string|undefined
  try{const q=new URL(h.get('referer')||'').searchParams;mockError=q.get('mockError')==='1';mockUpload=q.get('mockUpload')??undefined}catch{}
  const context:RequestContext={cookies:Object.fromEntries(jar.getAll().map(c=>[c.name,c.value])),mockError,mockUpload,writes:[],ip:clientAddress(h)}
  const out=await runWith(context,fn)
  for(const c of context.writes)jar.set(c.name,c.value,{path:'/',sameSite:'lax',maxAge:c.maxAge,secure:SITE_URL.startsWith('https://')})
  return out
}

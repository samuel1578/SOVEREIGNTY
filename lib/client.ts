'use client'
// Browser-side helpers. These read non-sensitive review cookies for UI hints only;
// the server re-checks identity and role on every action (D6, D8).
import type {Identity,Result} from './types'
import {REVIEW,USE_MOCKS} from './config'
import {parseIdentity} from './identity'
const cookie=(k:string)=>typeof document==='undefined'?undefined:document.cookie.match(new RegExp('(?:^|; )'+k+'=([^;]*)'))?.[1]
/** UI hint only. Review mode: the review cookie. Mocks off: 'member' while proxy.ts says a verified session exists
 *  (`rts-auth`), or the staff role proxy.ts last verified on an /admin page (`rts-staff`, Sprint 5.4). Neither grants
 *  anything: proxy.ts and every action decide permissions from the database themselves. */
export function clientIdentity():Identity{
  if(REVIEW)return parseIdentity(cookie('rts-review'))
  if(USE_MOCKS||cookie('rts-auth')!=='1')return 'visitor'
  const s=cookie('rts-staff')
  return s==='owner'||s==='assistant'?s:'member'
}
export const read=async<T,>(p:Promise<Result<T>>)=>{const r=await p;if(!r.ok)throw Error(r.error);return r.data}

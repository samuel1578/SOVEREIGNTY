import {SITE_URL} from './config'
// D12 / F-07 — only same-origin paths are accepted as a destination after sign-in.
const SITE_ORIGIN=new URL(SITE_URL).origin
/** The checks run on the *resolved* path, because `/a/..//evil.com` only becomes `//evil.com` once resolved.
 *  A leading encoded slash or backslash is refused too: it is harmless here, but not if anything decodes it later. */
export function safeNext(next:string|null|undefined,fallback='/account/library'):string{
  if(typeof next!=='string'||next.length>512||!next.startsWith('/')||/[\u0000-\u001f\u007f\\]/.test(next))return fallback
  try{
    const u=new URL(next,SITE_ORIGIN)
    return u.origin===SITE_ORIGIN&&!/^\/(?:\/|\\|%2f|%5c)/i.test(u.pathname)?u.pathname+u.search+u.hash:fallback
  }catch{return fallback}
}

/** Sprint 5.3 — /auth/confirm: `next` from the link itself, else the `next` inside the same-origin `redirect_to` the
 *  email template carried (the emailRedirectTo the app chose). Anything else falls back to My library. */
export function nextFromEmailLink(q:URLSearchParams):string{
  if(q.get('next'))return safeNext(q.get('next'))
  try{
    const r=new URL(q.get('redirect_to')||'')
    if(r.origin===SITE_ORIGIN)return safeNext(r.searchParams.get('next'))
  }catch{}
  return safeNext(null)
}

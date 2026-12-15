import type {NextRequest} from 'next/server'
import {SITE_URL} from './config'
import {AUTH_HINT,STAFF_HINT} from './supabase/proxy'

// For POST /auth/signout (app/auth/signout/route.ts): which cookies sign-out deletes, and the same-origin check.
const SESSION=/^sb-[A-Za-z0-9_-]+-auth-token(?:-code-verifier)?(?:\.\d+)?$/
const HINTS=new Set([AUTH_HINT,STAFF_HINT,'rts-review'])
export const isAuthCookie=(name:string)=>SESSION.test(name)||HINTS.has(name)

function allowedOrigins(req:NextRequest){
  const out=new Set<string>([req.nextUrl.origin])
  try{out.add(new URL(SITE_URL).origin)}catch{/* unset in tests */}
  const host=req.headers.get('x-forwarded-host')??req.headers.get('host')
  const proto=req.headers.get('x-forwarded-proto')??req.nextUrl.protocol.replace(':','')
  if(host)out.add(`${proto}://${host}`)
  return out
}
/** CSRF: the request must come from this site. A browser always sends Origin on a POST; Referer is the fallback. */
export function sameOrigin(req:NextRequest){
  const allowed=allowedOrigins(req),origin=req.headers.get('origin')
  if(origin&&origin!=='null')return allowed.has(origin)
  const ref=req.headers.get('referer')
  if(!ref)return false
  try{return allowed.has(new URL(ref).origin)}catch{return false}
}


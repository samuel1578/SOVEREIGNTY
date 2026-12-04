import 'server-only'
import {UserError} from './errors'
import {result,session,identity,staff,secure,mfaEnrolled,setCookie,clientIp} from './store'
import {safeNext} from '../redirect'
import {mocksOn,reviewOn} from '../runtime-target'
import type {Identity,Role} from '../types'
import {valid} from './fields'
import {publicArgs as args} from '../schemas/public'
import {copy} from '../copy'
import {limitCaller,normalEmail} from '../rate-limit'
import {GOOGLE_SIGN_IN} from '../config'
import {userClient} from '../supabase/server'
import {AUTH_HINT} from '../supabase/proxy'
import {sendLink,liveMember,liveSignOut,callbackUrl} from './live-auth'
// Sprint 5.3 — services marked `{live:true}` also run with mocks off, against Supabase Auth (lib/services/live-auth.ts).
// The rest (switchIdentity, MFA) are mock-only and refused with mocks off; Sprint 5.4 deletes the MFA ones (D33).
const EMAIL=/^\S+@\S+\.\S+$/

// Review mode only (D4) — sets the mock identity cookie. Never available when REVIEW is off.
export const switchIdentity=(id:Identity)=>result(()=>{if(!reviewOn())return false;valid(args.switchIdentity,[id]);setCookie('rts-review',id);setCookie('rts-mfa','',0);return true})
/** The signed-in person. Mocks off: verified by the auth server, role from public.profiles (F-15). */
export const getSession=()=>result(()=>mocksOn()?session():liveMember(),{live:true})
/** F-20 — the reply is the same whether or not the address has an account; the page says "if there's an account".
 *  Limited per address and per email (D36). */
export const sendMagicLink=(email:string,next?:string)=>result(async()=>{
  const [raw,n]=valid(args.sendMagicLink,[email,next]),e=raw.trim()
  if(!EMAIL.test(e))throw new UserError('Please enter a valid email address.')
  const to=safeNext(n)
  if(mocksOn()){if(e==='error@test.com')throw new UserError(copy('error.tooMany'));return true}
  await limitCaller('signIn',e,clientIp())
  await sendLink(normalEmail(e),{create:false,next:to})
  return true
},{live:true})
/** Google, once the owner has created the OAuth client and NEXT_PUBLIC_GOOGLE_SIGN_IN=true (PLAN.md §1a, 👤).
 *  Returns the provider URL; the browser goes there and comes back through /auth/callback. */
export const signInWithGoogle=(next?:string)=>result(async()=>{
  const [n]=valid(args.signInWithGoogle,[next])
  if(mocksOn())throw new UserError("Google sign-in didn't complete. Please try again.")
  if(!GOOGLE_SIGN_IN)throw new UserError("Google sign-in isn't available yet. Please use your email address.")
  const supabase=await userClient()
  const {data,error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:callbackUrl(safeNext(n)),skipBrowserRedirect:true}})
  if(error||!data.url)throw error??new Error('Google sign-in returned no URL')
  return {url:data.url}
},{live:true})
export const signOut=()=>result(async()=>{
  setCookie('rts-review','',0);setCookie('rts-mfa','',0)
  if(!mocksOn()){await liveSignOut();setCookie(AUTH_HINT,'',0)}
},{live:true})
/** Mocks off: the role comes from public.profiles on every call, so a removed staff member is refused at once (F-15). */
export const requireRole=(roles:Role[])=>result(async()=>{const [r]=valid(args.requireRole,[roles]);const p=mocksOn()?session():await liveMember();return r.includes(p?.role||'visitor')},{live:true})
// Mock only. Sprint 5.4 deletes the security-code screen and these two (D33: no MFA).
export const getMfaStatus=()=>result(()=>({enrolled:mfaEnrolled(),verified:secure()}))
export const verifyMfa=(code:string)=>result(()=>{valid(args.verifyMfa,[code]);if(!reviewOn()||!staff()||!/^\d{6}$/.test(code))throw new UserError("That code didn't work. Codes change every 30 seconds — try the latest one.");setCookie('rts-mfa',identity());setCookie(`rts-enrolled-${identity()}`,'1');return true})

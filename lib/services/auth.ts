import 'server-only'
import {UserError} from './errors'
import {result,session,actor,role,staff,setCookie,clientIp} from './store'
import {safeNext} from '../redirect'
import {mocksOn,reviewOn} from '../runtime-target'
import type {Identity,Role} from '../types'
import {valid} from './fields'
import {publicArgs as args} from '../schemas/public'
import {copy} from '../copy'
import {limitCaller,normalEmail} from '../rate-limit'
import {GOOGLE_SIGN_IN,OTP_LENGTH} from '../config'
import {userClient} from '../supabase/server'
import {AUTH_HINT} from '../supabase/proxy'
import {sendLink,verifyCode,liveMember,liveActor,liveSignOut,callbackUrl,CODE_REFUSED} from './live-auth'
import {isStaffRole} from '../staff-session'
// Sprint 5.3 — services marked `{live:true}` also run with mocks off, against Supabase Auth (lib/services/live-auth.ts).
// switchIdentity is mock-only and refused with mocks off. There is no MFA (D33): Sprint 5.4 removed the security code.
const EMAIL=/^\S+@\S+\.\S+$/

// Review mode only (D4) — sets the mock identity cookie. Never available when REVIEW is off.
export const switchIdentity=(id:Identity)=>result(()=>{if(!reviewOn())return false;valid(args.switchIdentity,[id]);setCookie('rts-review',id);return true})
/** The signed-in person. Mocks off: verified by the auth server, role from public.profiles (F-15). */
export const getSession=()=>result(async()=>{if(mocksOn())return session();const a=actor();return a===undefined?liveMember():a?.member??null},{live:true})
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
/** The code from the sign-in or sign-up email, for a person whose link opens in another app's browser. Spaces and
 *  dashes are dropped. Limited per address and per email, on top of Supabase's own limits; the same refusal whether or
 *  not the address has an account (F-20). Returns where the link would have landed (safeNext). */
export const verifyEmailCode=(email:string,code:string,next?:string)=>result(async()=>{
  const [raw,c,n]=valid(args.verifyEmailCode,[email,code,next]),e=raw.trim(),token=c.replace(/[\s-]/g,'')
  if(!EMAIL.test(e))throw new UserError('Please enter a valid email address.')
  if(!/^\d+$/.test(token)||token.length!==OTP_LENGTH)throw new UserError(`Enter the ${OTP_LENGTH}-digit code from the email.`)
  const to=safeNext(n)
  if(mocksOn()){if(/^0+$/.test(token))throw new UserError(CODE_REFUSED);return {next:to}}
  await limitCaller('signInCode',e,clientIp())
  await verifyCode(normalEmail(e),token)
  return {next:to}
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
  setCookie('rts-review','',0)
  if(!mocksOn()){await liveSignOut();setCookie(AUTH_HINT,'',0)}
},{live:true})
/** Mocks off: the role comes from public.profiles on every request, so a removed staff member is refused at once (F-15).
 *  A staff role counts only while the staff session is inside its time box (D40). */
export const requireRole=(roles:Role[])=>result(async()=>{
  const [r]=valid(args.requireRole,[roles])
  // Outside withRequest (no caller resolved yet) mocks off: resolve it here, the same way.
  if(!mocksOn()&&actor()===undefined){const a=await liveActor(),mine=a?.member.role??'visitor';return r.includes(mine)&&(!isStaffRole(mine)||a!.staffSessionFresh)}
  const mine=role()
  return r.includes(mine)&&(!isStaffRole(mine)||staff())
},{live:true})

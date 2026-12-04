import 'server-only'
import {UserError} from './errors'
import {result,session,identity,staff,secure,mfaEnrolled,setCookie} from './store'
import {safeNext} from '../redirect'
import {reviewOn} from '../runtime-target'
import type {Identity,Role} from '../types'
import {valid} from './fields'
import {publicArgs as args} from '../schemas/public'
// Review mode only (D4) — sets the mock identity cookie. Never available when REVIEW is off.
export const switchIdentity=(id:Identity)=>result(()=>{if(!reviewOn())return false;valid(args.switchIdentity,[id]);setCookie('rts-review',id);setCookie('rts-mfa','',0);return true})
// TODO(backend): Supabase Auth — resolve the verified session.
export const getSession=()=>result(session)
// TODO(backend): Supabase Auth — send the single-use sign-in link.
export const sendMagicLink=(email:string,next?:string)=>result(()=>{valid(args.sendMagicLink,[email,next]);if(!/^\S+@\S+\.\S+$/.test(email))throw new UserError('Please enter a valid email address.');if(email==='error@test.com')throw new UserError('Too many attempts. Please wait a minute and try again.');void safeNext(next);return true})
// TODO(backend): Supabase Auth — start the Google redirect.
export const signInWithGoogle=(next?:string)=>result(()=>{valid(args.signInWithGoogle,[next]);void safeNext(next);throw new UserError("Google sign-in didn't complete. Please try again.")})
// TODO(backend): Supabase Auth — revoke the current session.
export const signOut=()=>result(()=>{setCookie('rts-review','',0);setCookie('rts-mfa','',0)})
// TODO(backend): server-only — enforce role and MFA checks on every operation.
export const requireRole=(roles:Role[])=>result(()=>{const [r]=valid(args.requireRole,[roles]);return r.includes(session()?.role||'visitor')})
// TODO(backend): Supabase Auth — inspect verified enrolment and assurance.
export const getMfaStatus=()=>result(()=>({enrolled:mfaEnrolled(),verified:secure()}))
// TODO(backend): Supabase Auth — verify TOTP; six digits are accepted only in review mode.
export const verifyMfa=(code:string)=>result(()=>{valid(args.verifyMfa,[code]);if(!reviewOn()||!staff()||!/^\d{6}$/.test(code))throw new UserError("That code didn't work. Codes change every 30 seconds — try the latest one.");setCookie('rts-mfa',identity());setCookie(`rts-enrolled-${identity()}`,'1');return true})

import 'server-only'
import type {AuthError} from '@supabase/supabase-js'
import {userClient} from '../supabase/server'
import {SITE_URL} from '../config'
import {logError} from '../log'
import {UserError} from './errors'
import type {MemberProfile,Role} from '../types'
import {isStaffRole,staffSessionFresh} from '../staff-session'

// Sprint 5.3 — the real (mocks off) side of sign-up, sign-in and the session. Used by lib/services/auth.ts and
// lib/services/onboarding.ts. Every call goes through the signed-in user's client (RLS applies, D37).

/** Where an email link lands: /auth/confirm verifies it and then goes to `next` (already checked by safeNext). */
export const confirmUrl=(next:string)=>`${SITE_URL}/auth/confirm?next=${encodeURIComponent(next)}`
export const callbackUrl=(next:string)=>`${SITE_URL}/auth/callback?next=${encodeURIComponent(next)}`

/** Supabase answers for an address it won't send to (no account, sign-ups closed). Not logged: they are routine. */
const ROUTINE=new Set(['otp_disabled','user_not_found','signup_disabled','email_address_not_authorized'])
const serverFault=(e:AuthError)=>!e.status||e.status>=500

/** Sends a magic link (and, with `create`, makes the account on first use). F-20: whatever Supabase answers about the
 *  address, the caller gets the same reply; only an outage becomes an error (with a reference, no detail). */
export async function sendLink(email:string,o:{create:boolean;next:string;data?:Record<string,string|boolean>}){
  const supabase=await userClient()
  const {error}=await supabase.auth.signInWithOtp({email,options:{shouldCreateUser:o.create,emailRedirectTo:confirmUrl(o.next),...(o.data&&{data:o.data})}})
  if(!error)return
  if(serverFault(error))throw error
  if(ROUTINE.has(error.code??''))return
  // Sign-up emails every address, so a refused send says nothing about whether an account exists (F-20 holds):
  // tell the person instead of showing "Check your email" for an email that never went. Sign-in keeps one reply.
  if(o.create){
    if(error.status===429||/rate_limit/.test(error.code??''))throw new UserError("We couldn't send your email just now. Please wait a few minutes and try again.")
    throw error
  }
  logError('auth.link',error)
}

export const PROFILE_COLUMNS='id,email,full_name,preferred_name,role,created_at,avatar_url,country,age_range,brought_you,practice,heard_from,notes,marketing'
export type ProfileRow={
  id:string;email:string|null;full_name:string|null;preferred_name:string|null;role:Exclude<Role,'visitor'>;created_at:string
  avatar_url:string|null;country:string|null;age_range:string|null;brought_you:string|null;practice:string|null
  heard_from:string|null;notes:string|null;marketing:boolean
}
const opt=(v:string|null)=>v??undefined
export const toMember=(p:ProfileRow):MemberProfile=>({
  id:p.id,name:p.full_name||p.preferred_name||'',email:p.email??'',role:p.role,joinedAt:p.created_at.slice(0,10),avatarUrl:opt(p.avatar_url),
  onboarding:{preferredName:opt(p.preferred_name),country:opt(p.country),ageRange:opt(p.age_range),broughtYou:opt(p.brought_you),
    practice:opt(p.practice),heardFrom:opt(p.heard_from),notes:opt(p.notes),marketing:p.marketing},
})

/** The signed-in member, with the role read from public.profiles on every call (F-15), or null. getUser asks the
 *  auth server, so a revoked or deleted session is refused at once. */
export async function liveMember():Promise<MemberProfile|null>{
  const supabase=await userClient()
  const {data:{user},error}=await supabase.auth.getUser()
  if(error||!user)return null
  const {data,error:readError}=await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id',user.id).maybeSingle<ProfileRow>()
  if(readError)throw readError
  return data?toMember(data):null
}

export async function liveSignOut(){
  const supabase=await userClient()
  const {error}=await supabase.auth.signOut({scope:'local'})
  if(error&&serverFault(error))throw error
}

/** Sprint 5.4 — who is calling, resolved once per request by withRequest (lib/services/request.ts) and read by guard().
 *  The person is verified by the auth server (getUser) and the role read from public.profiles (F-15, F-22). For staff,
 *  the session's start comes from auth.sessions through public.session_started_at() (migration 0007), so the 12-hour
 *  limit can't be stretched by refreshing the token (D40). */
export type Actor={member:MemberProfile;staffSessionFresh:boolean}
export async function liveActor():Promise<Actor|null>{
  const member=await liveMember()
  if(!member)return null
  if(!isStaffRole(member.role))return {member,staffSessionFresh:false}
  const supabase=await userClient()
  const {data,error}=await supabase.rpc('session_started_at')
  if(error)throw error
  return {member,staffSessionFresh:staffSessionFresh(typeof data==='string'?data:null)}
}

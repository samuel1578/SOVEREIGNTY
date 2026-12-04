import 'server-only'
import {UserError} from './errors'
import {result,store,session,setCookie,clientIp} from './store'
import type {OnboardingAnswers,MemberProfile} from '../types'
import {mocksOn,reviewOn} from '../runtime-target'
import {AGE_RANGES,PRACTICE,HEARD_FROM,BROUGHT_YOU_MAX} from '../onboarding'
import {valid} from './fields'
import {publicArgs as args} from '../schemas/public'
import {limitCaller,normalEmail} from '../rate-limit'
import {safeNext} from '../redirect'
import {sendLink} from './live-auth'

/** `next`: where the confirmation link should land (checked by safeNext; default My library). */
export type SignUpInput={name:string;email:string;terms:boolean;answers:OnboardingAnswers;avatarUrl?:string;next?:string}
const clip=(v:unknown,n:number)=>typeof v==='string'?v.trim().slice(0,n)||undefined:undefined
const pick=(v:unknown,list:string[])=>typeof v==='string'&&list.includes(v)?v:undefined
/** Accepts only small image data URLs (the browser resizes to 320 px before upload). */
export function checkAvatar(v?:string|null){
  if(!v)return undefined
  if(!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)||v.length>400_000)throw new UserError('That photo could not be used. Please choose a JPG, PNG or WebP image.')
  return v
}

// Sprint 5.3 — mocks off: a passwordless sign-up. signInWithOtp creates the account on first use, with the answers in
// user metadata; the auth.users trigger (migration 0003) writes the profile, always as 'member'. The photo is not sent
// (Storage arrives in Sprint 5.7); the form doesn't offer it with mocks off.
// F-20 — an address that already has an account gets the same reply (and a sign-in link); nothing says it exists.
export const startSignUp=(input:SignUpInput)=>result(async()=>{
  valid(args.startSignUp,[input])
  const name=clip(input.name,120),email=clip(input.email,254)?.toLowerCase()
  if(!name)throw new UserError('Please enter your name.')
  if(!email||!/^\S+@\S+\.\S+$/.test(email))throw new UserError('Please enter a valid email address.')
  if(!input.terms)throw new UserError('Please agree to the Terms and Privacy Policy to continue.')
  // F-14 — counted once the details are valid, so a typo doesn't use up an attempt.
  await limitCaller('signUp',email,clientIp())
  const a=input.answers||{} as OnboardingAnswers
  const answers:OnboardingAnswers={
    preferredName:clip(a.preferredName,60),country:clip(a.country,80),ageRange:pick(a.ageRange,AGE_RANGES),
    // C4 — free text, clipped server-side. Preset `reasons` are no longer accepted.
    broughtYou:clip(a.broughtYou,BROUGHT_YOU_MAX),
    practice:pick(a.practice,PRACTICE),heardFrom:pick(a.heardFrom,HEARD_FROM),notes:clip(a.notes,500),marketing:!!a.marketing,
  }
  if(!mocksOn()){
    const data:Record<string,string|boolean>={full_name:name,marketing:answers.marketing,terms_accepted_at:new Date().toISOString()}
    for(const [k,v] of [['preferred_name',answers.preferredName],['country',answers.country],['age_range',answers.ageRange],['brought_you',answers.broughtYou],
      ['practice',answers.practice],['heard_from',answers.heardFrom],['notes',answers.notes]] as const)if(v)data[k]=v
    await sendLink(normalEmail(email),{create:true,next:safeNext(input.next),data})
    return {email} as {email:string;token?:string}
  }
  const token=crypto.randomUUID().replace(/-/g,'')
  // Drop any earlier unconfirmed sign-up for the same email.
  for(const [k,p] of store.pending)if(p.email===email)store.pending.delete(k)
  // An existing account: the link signs that person in, as the real link does. Same reply either way (F-20).
  const existing=store.people.find(p=>p.email.toLowerCase()===email)
  store.pending.set(token,existing??{id:'u-'+token.slice(0,12),name,email,role:'member',joinedAt:new Date().toISOString().slice(0,10),avatarUrl:checkAvatar(input.avatarUrl),onboarding:answers})
  // Mock: no email is sent. In review mode the token is returned so the reviewer can "open the link".
  return {email,token:reviewOn()?token:undefined}
},{live:true})

// TODO(backend): Supabase Auth — verifyOtp(token_hash) from /auth/confirm; the session cookie replaces this.
const TOKEN=/^[0-9a-f]{32}$/
export const confirmSignUp=(token:string)=>result(()=>{
  valid(args.confirmSignUp,[token])
  // F-12 — the token must be the fixed-length value this server issued before the store is consulted.
  if(!reviewOn()||typeof token!=='string'||!TOKEN.test(token))throw new UserError('That link has expired or was already used. Please sign up again.')
  const p:MemberProfile|undefined=store.pending.get(token)
  if(!p)throw new UserError('That link has expired or was already used. Please sign up again.')
  store.pending.delete(token)
  if(!store.people.some(x=>x.email===p.email))store.people.push(p)
  store.access[p.id]??=[]
  setCookie('rts-review',p.id);setCookie('rts-mfa','',0)
  return {id:p.id}
})

// TODO(backend): Supabase Storage — upload to `avatars/{uid}` and save the public URL on the profile.
export const updateAvatar=(dataUrl:string|null)=>result(()=>{valid(args.updateAvatar,[dataUrl]);const p=session();if(!p)throw new UserError('Please sign in to continue.');p.avatarUrl=checkAvatar(dataUrl);return p.avatarUrl||null})

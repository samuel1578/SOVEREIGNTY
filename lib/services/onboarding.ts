import 'server-only'
import {UserError} from './errors'
import {result,store,session,setCookie,clientIp,actor} from './store'
import type {OnboardingAnswers,MemberProfile} from '../types'
import {mocksOn,reviewOn} from '../runtime-target'
import {AGE_RANGES,PRACTICE,HEARD_FROM,BROUGHT_YOU_MAX} from '../onboarding'
import {valid} from './fields'
import {publicArgs as args} from '../schemas/public'
import {limit,limitCaller,normalEmail} from '../rate-limit'
import {safeNext} from '../redirect'
import {sendLink} from './live-auth'
import {imageErrorMessage,isImageFormat,validateImage,MAX_IMAGE_BYTES} from '../image-upload'
import {AVATAR_MIN} from '../images'
import * as images from '../backend/images'
import type {UploadTicket} from '../media-types'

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
  setCookie('rts-review',p.id)
  return {id:p.id}
})

const SIGN_IN='Please sign in to continue.'
const me=()=>actor()?.member.id
/** Mock: a small data URL kept in memory. Mocks off only null (remove the photo) is accepted here; a new photo takes
 *  requestAvatarUpload → PUT → finaliseAvatarUpload, which saves it on the profile. */
export const updateAvatar=(dataUrl:string|null)=>result(async()=>{
  valid(args.updateAvatar,[dataUrl])
  if(!mocksOn()){
    const uid=me()
    if(!uid)throw new UserError(SIGN_IN)
    if(dataUrl!==null)throw new UserError('That photo could not be used. Please choose a JPG, PNG or WebP image.')
    const old=await images.ownAvatarUrl(uid)
    await images.setOwnAvatar(uid,null)
    // D53 — a removed photo is revoked: its asset is marked deleted and its R2 objects go.
    await images.revokeAvatar(uid,old)
    return null
  }
  const p=session();if(!p)throw new UserError(SIGN_IN);p.avatarUrl=checkAvatar(dataUrl);return p.avatarUrl||null
},{live:true})

/** PLAN.md 5.6 (D43) — a ticket and one presigned PUT for the member's own profile photo. Mocks off only. */
export const requestAvatarUpload=(file:{name:string;type:string;size:number})=>result(async():Promise<UploadTicket>=>{
  const [f]=valid(args.requestAvatarUpload,[file])
  if(mocksOn())throw new UserError('Profile photos are saved directly in the demo.')
  const uid=me()
  if(!uid)throw new UserError(SIGN_IN)
  // SVG, a renamed file, an empty or oversized one: refused before any ticket exists.
  const bad=validateImage(f)
  if(bad||!isImageFormat(f.type))throw new UserError(imageErrorMessage(bad??'type'))
  await limit('avatarUpload',[uid])
  const t=await images.createUpload('avatar',null,{name:f.name,type:f.type,size:f.size})
  return {assetId:t.assetId,uploadUrl:t.uploadUrl,headers:{'Content-Type':f.type},expiresAt:new Date(Date.now()+15*60_000).toISOString(),maxBytes:MAX_IMAGE_BYTES}
},{live:true})

/** Re-encodes the uploaded photo (EXIF and GPS removed) and saves its address on the member's own profile. */
export const finaliseAvatarUpload=(assetId:string)=>result(async():Promise<string>=>{
  const [id]=valid(args.finaliseAvatarUpload,[assetId])
  if(mocksOn())throw new UserError('Profile photos are saved directly in the demo.')
  const uid=me()
  if(!uid)throw new UserError(SIGN_IN)
  // D53 — every member's finalise decodes an image with sharp, so the whole site shares one hourly budget (the shared
  // limiter in the database; this process's memory only if the database can't be reached). Checked before the ticket
  // is claimed, so a refused member can try the same upload again later.
  await limit('avatarFinaliseSite',['site'])
  let done:images.Finalised
  try{done=await images.finaliseUpload(id,()=>undefined)}
  catch(e){
    // Codes become plain words here: the member screens don't use the admin image messages.
    if(e instanceof images.ImageError)throw new UserError(imageErrorMessage(e.message,{minWidth:AVATAR_MIN}))
    throw e
  }
  if(done.purpose!=='avatar')throw new UserError(images.TICKET_EXPIRED)
  const old=await images.ownAvatarUrl(uid)
  await images.setOwnAvatar(uid,done.src)
  // D53 — the replaced photo is revoked once the profile no longer points at it.
  if(old!==done.src)await images.revokeAvatar(uid,old)
  return done.src
},{live:true})

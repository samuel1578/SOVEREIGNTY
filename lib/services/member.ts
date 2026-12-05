import 'server-only'
import {UserError} from './errors'
import {result,store,identity,session,progressFor,setCookie,role} from './store'
import {isStaffRole} from '../staff-session'
import {summarise} from './courses'
import type {OwnedTier,ContinueListening} from '../types'
import {lessonVisible,ownsTier as owned,tierVisible} from './visibility'
import {valid} from './fields'
import {publicArgs as args} from '../schemas/public'
import {limit} from '../rate-limit'
// TODO(backend): Supabase — join active entitlements to tiers, with lesson progress per tier.
export const getLibrary=()=>result(():OwnedTier[]=>store.tiers.filter(t=>owned(t.id)&&tierVisible(t)).map(t=>{
  const published=store.lessons.filter(l=>l.tierId===t.id&&lessonVisible(l))
  const key=(id:string)=>`${identity()}:${id}`
  const total=published.reduce((n,l)=>n+l.durationSeconds,0)
  const heard=published.reduce((n,l)=>n+(store.completed[key(l.id)]?l.durationSeconds:Math.min(l.durationSeconds,store.progress[key(l.id)]||0)),0)
  return {...summarise(store,t),publishedCount:published.length,completedCount:published.filter(l=>store.completed[key(l.id)]).length,percent:total?Math.round(heard/total*100):0}
}))
// TODO(backend): Supabase — latest in-progress lesson across owned tiers.
export const getContinueListening=()=>result(():ContinueListening|null=>{
  const l=store.lessons.find(l=>lessonVisible(l)&&owned(l.tierId)&&(store.progress[`${identity()}:${l.id}`]||0)>0&&!store.completed[`${identity()}:${l.id}`])
  const t=l&&store.tiers.find(t=>t.id===l.tierId)
  return l&&t?{lessonTitle:l.title,lessonSlug:l.slug,tierKey:t.key,tierName:t.name,positionSeconds:store.progress[`${identity()}:${l.id}`]||0,durationSeconds:l.durationSeconds}:null
})
// TODO(backend): Supabase — query non-revoked entitlement for this member.
export const getEntitlement=(id:string)=>result(()=>{const [tierId]=valid(args.getEntitlement,[id]);return owned(tierId)})
// TODO(backend): Supabase — get resume position.
export const getProgress=(id:string)=>result(()=>{const [lessonId]=valid(args.getProgress,[id]);return progressFor(lessonId)})
// TODO(backend): Supabase — upsert member-scoped progress (also reached via `navigator.sendBeacon` on pagehide).
// F-14 — session first, then shape, then the lesson: it must exist, be visible, and be a preview or owned. Else nothing is stored.
export const saveProgress=(id:string,pos:number,complete:boolean)=>result(async()=>{
  if(!session())return
  const [lessonId,position,done]=valid(args.saveProgress,[id,pos,complete])
  const l=store.lessons.find(x=>x.id===lessonId)
  if(!l||!lessonVisible(l)||!(l.isPreview||owned(l.tierId)))throw new UserError('Nothing here yet.')
  await limit('progress',[identity()])
  const k=`${identity()}:${l.id}`;store.progress[k]=position;if(done)store.completed[k]=true
})
// TODO(backend): Supabase — read immutable purchase history.
export const listPurchases=()=>result(()=>store.purchaseHistory[identity()]||[])
// TODO(backend): Supabase — update own profile only.
export const updateProfile=(name:string)=>result(()=>{valid(args.updateProfile,[name]);const p=session();if(!p||!name.trim())throw new UserError('Please sign in to continue.');p.name=name.trim().slice(0,120);return p})
// TODO(backend): server-only — anonymise purchases and erase account data.
/** F-15 — staff can't delete their own account here: the owner removes them from the team first (and the last owner
 *  can never go). Checked before anything else. */
export const STAFF_CANNOT_DELETE='Team accounts can’t be deleted here. Ask the owner to remove you from the team first.'
export const deleteAccount=()=>result(()=>{if(isStaffRole(role()))throw new UserError(STAFF_CANNOT_DELETE);const id=identity();store.access[id]=[];Object.keys(store.progress).filter(k=>k.startsWith(id+':')).forEach(k=>{delete store.progress[k];delete store.completed[k]});store.people=store.people.filter(p=>p.id!==id);setCookie('rts-review','',0)})

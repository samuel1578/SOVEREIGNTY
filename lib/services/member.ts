import 'server-only'
import {UserError} from './errors'
import {result,store,identity,session,progressFor,setCookie,role,actor} from './store'
import {isStaffRole} from '../staff-session'
import {summarise} from './courses'
import type {OwnedTier,ContinueListening,LessonProgress} from '../types'
import {lessonVisible,ownsTier as owned,tierVisible} from './visibility'
import {valid} from './fields'
import {publicArgs as args} from '../schemas/public'
import {limit} from '../rate-limit'
import {mocksOn} from '../runtime-target'
import {price} from '../editorial'
import * as backend from '../backend/catalog'
import * as people from '../backend/people'
// PLAN.md Sprint 5.5c (D6, D26, D37, D46) — with mocks off, a member's own rows (entitlements, owned tiers, progress,
// purchases) are read with their own session and never cached. Signed out, they have none. With mocks on, the store.
const LIVE={live:true}
const live=()=>!mocksOn()
const me=()=>actor()?.member.id
/** The member's library with mocks off: owned tiers (archived included, D26), their visible lessons and progress. */
async function liveLibrary(uid:string):Promise<OwnedTier[]>{
  const owned=await backend.ownedTiers(uid)
  if(!owned.length)return []
  const {lessons}=await backend.memberTierContent(owned.map(o=>o.tier.id))
  const progress=new Map((await backend.progressFor(uid,lessons.map(l=>l.id))).map(p=>[p.lessonId,p]))
  return owned.map(({tier:row},i)=>{
    const tier=backend.toTier(row,i),published=lessons.filter(l=>l.tierId===row.id)
    const total=published.reduce((n,l)=>n+l.durationSeconds,0)
    const heard=published.reduce((n,l)=>{const p=progress.get(l.id);return n+(p?.completedAt?l.durationSeconds:Math.min(l.durationSeconds,p?.positionSeconds||0))},0)
    return {...tier,lessonCount:published.length,totalSeconds:total,samplePrice:false,publishedCount:published.length,
      completedCount:published.filter(l=>progress.get(l.id)?.completedAt).length,percent:total?Math.round(heard/total*100):0}
  })
}
export const getLibrary=()=>result(async():Promise<OwnedTier[]>=>{
  if(live()){const uid=me();return uid?liveLibrary(uid):[]}
  return store.tiers.filter(t=>owned(t.id)&&tierVisible(t)).map(t=>{
  const published=store.lessons.filter(l=>l.tierId===t.id&&lessonVisible(l))
  const key=(id:string)=>`${identity()}:${id}`
  const total=published.reduce((n,l)=>n+l.durationSeconds,0)
  const heard=published.reduce((n,l)=>n+(store.completed[key(l.id)]?l.durationSeconds:Math.min(l.durationSeconds,store.progress[key(l.id)]||0)),0)
  return {...summarise(store,t),publishedCount:published.length,completedCount:published.filter(l=>store.completed[key(l.id)]).length,percent:total?Math.round(heard/total*100):0}
})},LIVE)
export const getContinueListening=()=>result(async():Promise<ContinueListening|null>=>{
  if(live()){
    const uid=me()
    if(!uid)return null
    // D19 order: a course lesson in progress first; free audio is the fallback.
    return (await backend.lastUnfinished(uid))??(await backend.lastUnfinishedAudio(uid))
  }
  const l=store.lessons.find(l=>lessonVisible(l)&&owned(l.tierId)&&(store.progress[`${identity()}:${l.id}`]||0)>0&&!store.completed[`${identity()}:${l.id}`])
  const t=l&&store.tiers.find(t=>t.id===l.tierId)
  if(l&&t)return {kind:'lesson',lessonTitle:l.title,lessonSlug:l.slug,tierKey:t.key,tierName:t.name,positionSeconds:store.progress[`${identity()}:${l.id}`]||0,durationSeconds:l.durationSeconds}
  const a=store.audio.find(a=>a.status==='published'&&store.categories.find(c=>c.id===a.categoryId)?.status==='published'&&(store.audioProgress[`${identity()}:${a.id}`]||0)>0&&!store.audioCompleted[`${identity()}:${a.id}`])
  const c=a&&store.categories.find(c=>c.id===a.categoryId)
  return a&&c?{kind:'audio',audioTitle:a.title,audioSlug:a.slug,categorySlug:c.slug,categoryTitle:c.title,positionSeconds:store.audioProgress[`${identity()}:${a.id}`]||0,durationSeconds:a.durationSeconds}:null
},LIVE)
/** `id` is the tier's address (slug). */
export const getEntitlement=(id:string)=>result(async()=>{const [tierId]=valid(args.getEntitlement,[id]);if(live()){const uid=me();return uid?backend.ownsTierSlug(uid,tierId):false}return owned(tierId)},LIVE)
export const getProgress=(id:string)=>result(async():Promise<LessonProgress>=>{
  const [lessonId]=valid(args.getProgress,[id])
  if(live()){
    const uid=me(),none={memberId:uid??'',lessonId,positionSeconds:0,updatedAt:new Date().toISOString()}
    return uid?(await backend.progressFor(uid,[lessonId]))[0]??none:none
  }
  return progressFor(lessonId)
},LIVE)
/** PLAN.md 5.5c — progress on several lessons (a tier's outline) in one call: with mocks off, one query, not one per
 *  lesson. In the order asked; a lesson with no row is at 0. */
export const listProgress=(ids:string[])=>result(async():Promise<LessonProgress[]>=>{
  const [lessonIds]=valid(args.listProgress,[ids])
  if(live()){
    const uid=me(),now=new Date().toISOString()
    const rows=uid?new Map((await backend.progressFor(uid,lessonIds)).map(p=>[p.lessonId,p])):new Map<string,LessonProgress>()
    return lessonIds.map(lessonId=>rows.get(lessonId)??{memberId:uid??'',lessonId,positionSeconds:0,updatedAt:now})
  }
  return lessonIds.map(progressFor)
},LIVE)
// PLAN.md Sprint 5.10 — progress is written with the member's own client, so RLS re-checks private.can_play_lesson
// (F-14); no service role and no value from the browser beyond the id and position the schema already bounds.
// Mocks off the caller's actor replaces the mock session; the shape and the visibility rule stay the same.
// F-14 — session first, then shape, then the item: it must exist, be visible, and be a preview or owned. Else nothing is stored.
export const saveProgress=(id:string,pos:number,complete:boolean)=>result(async()=>{
  if(live()){
    const uid=me()
    if(!uid)return
    const [lessonId,position,done]=valid(args.saveProgress,[id,pos,complete])
    await limit('progress',[uid])
    await backend.saveLessonProgress(uid,lessonId,position,done)
    return
  }
  if(!session())return
  const [lessonId,position,done]=valid(args.saveProgress,[id,pos,complete])
  const l=store.lessons.find(x=>x.id===lessonId)
  if(!l||!lessonVisible(l)||!(l.isPreview||owned(l.tierId)))throw new UserError('Nothing here yet.')
  await limit('progress',[identity()])
  const k=`${identity()}:${l.id}`;store.progress[k]=position;if(done)store.completed[k]=true
},LIVE)
/** Sprint 5.10 — free-audio progress, the same rules and limit as a lesson. RLS checks the track is playable (0012). */
export const saveAudioProgress=(id:string,pos:number,complete:boolean)=>result(async()=>{
  if(live()){
    const uid=me()
    if(!uid)return
    const [trackId,position,done]=valid(args.saveProgress,[id,pos,complete])
    await limit('progress',[uid])
    await backend.saveAudioProgress(uid,trackId,position,done)
    return
  }
  if(!session())return
  const [trackId,position,done]=valid(args.saveProgress,[id,pos,complete])
  const a=store.audio.find(x=>x.id===trackId),c=a&&store.categories.find(c=>c.id===a.categoryId)
  if(!a||a.status!=='published'||c?.status!=='published')throw new UserError('Nothing here yet.')
  await limit('progress',[identity()])
  const k=`${identity()}:${a.id}`;store.audioProgress[k]=position;if(done)store.audioCompleted[k]=true
},LIVE)
export const listPurchases=()=>result(async()=>{if(live()){const uid=me();return uid?backend.purchaseLines(uid,price):[]}return store.purchaseHistory[identity()]||[]},LIVE)
// TODO(backend): Supabase — update own profile only.
// Live 14 Dec 2026: the name is saved to public.profiles with the member's own session (RLS: own row, full_name only).
export const updateProfile=(name:string)=>result(async()=>{
  valid(args.updateProfile,[name])
  const clean=typeof name==='string'?name.trim().slice(0,120):''
  if(live()){
    if(!me())throw new UserError('Please sign in to continue.')
    if(!clean)throw new UserError('Please enter your name.')
    return people.renameSelf(clean)
  }
  const p=session();if(!p||!clean)throw new UserError('Please sign in to continue.');p.name=clean;return p
},LIVE)
// TODO(backend): server-only — anonymise purchases and erase account data.
/** F-15 — staff can't delete their own account here: the owner removes them from the team first (and the last owner
 *  can never go). Checked before anything else. */
export const STAFF_CANNOT_DELETE='Team accounts can’t be deleted here. Ask the owner to remove you from the team first.'
export const deleteAccount=()=>result(()=>{if(isStaffRole(role()))throw new UserError(STAFF_CANNOT_DELETE);const id=identity();store.access[id]=[];for(const dict of [store.progress,store.completed,store.audioProgress,store.audioCompleted])Object.keys(dict).filter(k=>k.startsWith(id+':')).forEach(k=>{delete dict[k]});store.people=store.people.filter(p=>p.id!==id);setCookie('rts-review','',0)})

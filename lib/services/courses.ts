import 'server-only'
import {result,store,identity,isSamplePrice,actor,type Store} from './store'
import {publicTranscript,lessonVisible,moduleVisible,tierVisible} from './visibility'
import type {Lesson,Tier,TierSummary,CourseModule} from '../types'
import {valid} from './fields'
import {publicArgs as args} from '../schemas/public'
import {mocksOn} from '../runtime-target'
import {catalogPreviewTranscript,catalogTier,catalogTiers,need} from './catalog'
import * as backend from '../backend/catalog'
export const summarise=(s:Store,t:Tier):TierSummary=>{const ls=s.lessons.filter(l=>l.tierId===t.id&&lessonVisible(l));return {...t,lessonCount:ls.length,totalSeconds:ls.reduce((n,l)=>n+l.durationSeconds,0),samplePrice:isSamplePrice(t.id,t.pricePence)}}
// PLAN.md Sprint 5.5c (D6, D46) — with mocks on, the sample store as before. With mocks off, the cached public catalogue
// (lib/services/catalog.ts); a signed-in member also gets the archived tiers they own (D26), read with their own session
// and never cached. `key` / `id` arguments are the tier's address (its slug), as in the routes.
const LIVE={live:true}
const live=()=>!mocksOn()
const me=()=>actor()?.member.id

/** A tier only its owner may see now (archived, D26): the member read, uncached. Null for everyone else. */
async function ownedArchived(slug:string):Promise<{tier:TierSummary;modules:CourseModule[];lessons:Lesson[]}|null>{
  const uid=me()
  if(!uid)return null
  const owned=(await backend.ownedTiers(uid)).find(o=>o.tier.slug===slug)
  if(!owned)return null
  const content=await backend.memberTierContent([owned.tier.id])
  const tier=backend.toTier(owned.tier,0)
  return {tier:{...tier,lessonCount:content.lessons.length,totalSeconds:content.lessons.reduce((n,l)=>n+l.durationSeconds,0),samplePrice:false},...content}
}
/** The public tier, or for its owner an archived one. */
async function tierRead(slug:string){return need(await catalogTier(slug))??await ownedArchived(slug)}

export const listTiers=()=>result(async()=>{
  if(!live())return store.tiers.filter(tierVisible).map(t=>summarise(store,t))
  const tiers=need(await catalogTiers()),uid=me()
  if(!uid)return tiers
  const extra=(await backend.ownedTiers(uid)).filter(o=>o.archived&&!tiers.some(t=>t.id===o.tier.id))
  if(!extra.length)return tiers
  const content=await backend.memberTierContent(extra.map(o=>o.tier.id))
  return [...tiers,...extra.map(o=>{const ls=content.lessons.filter(l=>l.tierId===o.tier.id);return {...backend.toTier(o.tier,0),lessonCount:ls.length,totalSeconds:ls.reduce((n,l)=>n+l.durationSeconds,0),samplePrice:false}})]
},LIVE)
export const getTier=(key:string)=>result(async()=>{
  valid(args.getTier,[key])
  if(live())return (await tierRead(key))?.tier
  const t=store.tiers.find(t=>t.key===key);return tierVisible(t)?summarise(store,t):undefined
},LIVE)
export const listModules=(id:string)=>result(async()=>{
  valid(args.listModules,[id])
  if(live())return (await tierRead(id))?.modules??[]
  return store.modules.filter(m=>m.tierId===id&&moduleVisible(m)).sort((a,b)=>a.sortOrder-b.sortOrder)
},LIVE)
/** Outline metadata only; never transcript text (that is getLesson, for a preview or an owner). */
export const listLessons=(id:string)=>result(async()=>{
  valid(args.listLessons,[id])
  if(live())return (await tierRead(id))?.lessons??[]
  return store.lessons.filter(l=>l.tierId===id&&lessonVisible(l)).sort((a,b)=>a.sortOrder-b.sortOrder).map(l=>publicTranscript(l,false))
},LIVE)
/** A lesson with its module title; the approved transcript for a preview (cached, public) or for its owner (their own
 *  session, never cached: lesson_transcript() decides). */
export const getLesson=(key:string,slug:string)=>result(async()=>{
  valid(args.getLesson,[key,slug])
  if(live()){
    const t=await tierRead(key),l=t?.lessons.find(x=>x.slug===slug)
    if(!t||!l)return null
    const text=l.isPreview?need(await catalogPreviewTranscript(key,l.id)):me()?await backend.memberTranscript(l.id):null
    return {...l,...(text!==null&&{transcriptMd:text}),moduleTitle:t.modules.find(m=>m.id===l.moduleId)?.title||''}
  }
  const l=store.lessons.find(l=>l.tierId===key&&l.slug===slug&&lessonVisible(l));return lessonVisible(l)?{...publicTranscript(l,l.isPreview||!!store.access[identity()]?.includes(key)),moduleTitle:store.modules.find(m=>m.id===l.moduleId)?.title||''}:null
},LIVE)

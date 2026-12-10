import 'server-only'
import {cacheLife,cacheTag} from 'next/cache'
import {store,isSamplePrice} from './store'
import {lessonVisible,moduleVisible,publicTranscript} from './visibility'
import {mocksOn} from '../runtime-target'
import {logError} from '../log'
import * as backend from '../backend/catalog'
import type {AudioCategory,AudioItem,CourseModule,Lesson,TierSummary} from '../types'

// PLAN.md Sprint 5.5c (D7, D43, D46) — the public catalogue, cached and shared by every visitor. Nothing here reads a
// cookie or the request: with mocks off the reads use the anon client (lib/backend/catalog.ts), so they see only what is
// published; with mocks on they read the sample store as a visitor would. Both modes use the same tags, so an admin save
// expires the same entries in a review build as on the live site:
//   tiers           the tier list (also tagged with every tier:<slug>, since its lesson counts change with each tier)
//   tier:<slug>     one tier's modules, lessons and preview transcripts
//   audio           the free audio list (also tagged with every category:<slug>)
//   (tiers also tags the tier addresses, published and archived, that the tier route accepts)
//   catalog         every entry above: the fallback when an admin save can't tell which slug it touched
// A failed read is cached for a minute at most and returned as `ok: false`; the services turn it into their error state.
// Mock data is never a fallback for a failed read.

// A successful read lives for the `content` profile (next.config.mjs): tags expire it at once, and the bounded lifetime
// catches any edit no tag reached (PLAN.md "Cache invalidation", D50).
export type Read<T>={ok:true;data:T}|{ok:false}
export const CONTENT='content'
const MINUTE_RETRY='minutes'
async function guarded<T>(what:string,fn:()=>Promise<T>):Promise<Read<T>>{
  try{const data=await fn();cacheLife(CONTENT);return {ok:true,data}}
  catch(e){logError('catalog-'+what,e);cacheLife(MINUTE_RETRY);return {ok:false}}
}
export const tierTag=(slug:string)=>'tier:'+slug
export const categoryTag=(slug:string)=>'category:'+slug

/** Published tiers, ordered, with their active price and lesson counts. */
export async function catalogTiers():Promise<Read<TierSummary[]>>{
  'use cache'
  cacheTag('catalog','tiers')
  return guarded('tiers',async()=>{
    const out:TierSummary[]=mocksOn()
      ?store.tiers.filter(t=>t.status==='published').map(t=>{const ls=store.lessons.filter(l=>l.tierId===t.id&&lessonVisible(l));return {...t,lessonCount:ls.length,totalSeconds:ls.reduce((n,l)=>n+l.durationSeconds,0),samplePrice:isSamplePrice(t.id,t.pricePence)}})
      :(await backend.publicTiers()).map(({tier,lessonCount,totalSeconds})=>({...tier,lessonCount,totalSeconds,samplePrice:false}))
    cacheTag(...out.map(t=>tierTag(t.key)))
    return out
  })
}

export type PublicTier={tier:TierSummary;modules:CourseModule[];lessons:Lesson[]}
/** One published tier with its published modules and lesson outlines (no transcript text). Null: no such public tier. */
export async function catalogTier(slug:string):Promise<Read<PublicTier|null>>{
  'use cache'
  cacheTag('catalog',tierTag(slug))
  const list=await catalogTiers()
  if(!list.ok){cacheLife(MINUTE_RETRY);return {ok:false}}
  const tier=list.data.find(t=>t.key===slug)
  if(!tier){cacheLife(CONTENT);return {ok:true,data:null}}
  return guarded('tier',async()=>{
    if(mocksOn())return {tier,
      modules:store.modules.filter(m=>m.tierId===tier.id&&moduleVisible(m)).sort((a,b)=>a.sortOrder-b.sortOrder),
      lessons:store.lessons.filter(l=>l.tierId===tier.id&&lessonVisible(l)).sort((a,b)=>a.sortOrder-b.sortOrder).map(l=>publicTranscript(l,false))}
    return {tier,...await backend.publicTierContent(tier.id)}
  })
}

/** The approved transcript of a published preview lesson (anyone may read it), cached with its tier. */
export async function catalogPreviewTranscript(slug:string,lessonId:string):Promise<Read<string|null>>{
  'use cache'
  cacheTag('catalog',tierTag(slug))
  return guarded('preview',async()=>{
    if(mocksOn()){const l=store.lessons.find(x=>x.id===lessonId);return l&&l.isPreview&&lessonVisible(l)?l.transcriptMd??null:null}
    return backend.previewTranscript(lessonId)
  })
}

/** The tier addresses that exist for anyone to visit (published or archived), so the route can 404 the rest without
 *  knowing who is asking. Tagged `tiers`: every tier status change expires it. */
export async function catalogTierAddresses():Promise<Read<string[]>>{
  'use cache'
  cacheTag('catalog','tiers')
  return guarded('addresses',async()=>mocksOn()
    ?store.tiers.filter(t=>t.status==='published'||t.status==='archived').map(t=>t.key)
    :backend.tierAddresses())
}

/** Published categories and their published tracks, ordered, with approved transcripts only. */
export async function catalogAudio():Promise<Read<{categories:AudioCategory[];audio:AudioItem[]}>>{
  'use cache'
  cacheTag('catalog','audio')
  return guarded('audio',async()=>{
    const out=mocksOn()
      ?{categories:store.categories.filter(c=>c.status==='published').sort((a,b)=>a.sortOrder-b.sortOrder),
        audio:store.audio.filter(a=>a.status==='published').sort((a,b)=>a.sortOrder-b.sortOrder).map(a=>publicTranscript(a,true))}
      :await backend.publicAudio()
    cacheTag(...out.categories.map(c=>categoryTag(c.slug)))
    return out
  })
}

/** Fails the service read (its error state, with a logged reference) when the cached read failed. */
export function need<T>(r:Read<T>):T{if(!r.ok)throw new Error('catalogue read failed');return r.data}

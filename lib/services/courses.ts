import 'server-only'
import {result,store,identity,isSamplePrice,type Store} from './store'
import {publicTranscript,lessonVisible,moduleVisible,tierVisible} from './visibility'
import type {Tier,TierSummary} from '../types'
import {valid} from './fields'
import {publicArgs as args} from '../schemas/public'
export const summarise=(s:Store,t:Tier):TierSummary=>{const ls=s.lessons.filter(l=>l.tierId===t.id&&lessonVisible(l));return {...t,lessonCount:ls.length,totalSeconds:ls.reduce((n,l)=>n+l.durationSeconds,0),samplePrice:isSamplePrice(t.id,t.pricePence)}}
// TODO(backend): Supabase — public tier catalogue with lesson counts.
export const listTiers=()=>result(()=>store.tiers.filter(tierVisible).map(t=>summarise(store,t)))
// TODO(backend): Supabase — fetch tier by key.
export const getTier=(key:string)=>result(()=>{valid(args.getTier,[key]);const t=store.tiers.find(t=>t.key===key);return tierVisible(t)?summarise(store,t):undefined})
// TODO(backend): Supabase — ordered module outlines.
export const listModules=(id:string)=>result(()=>{valid(args.listModules,[id]);return store.modules.filter(m=>m.tierId===id&&moduleVisible(m)).sort((a,b)=>a.sortOrder-b.sortOrder)})
// TODO(backend): Supabase — expose outline metadata, never unreleased transcript bodies.
export const listLessons=(id:string)=>result(()=>{valid(args.listLessons,[id]);return store.lessons.filter(l=>l.tierId===id&&lessonVisible(l)).sort((a,b)=>a.sortOrder-b.sortOrder).map(l=>publicTranscript(l,false))})
// TODO(backend): Supabase RLS — fetch lesson details after entitlement check.
export const getLesson=(key:string,slug:string)=>result(()=>{valid(args.getLesson,[key,slug]);const l=store.lessons.find(l=>l.tierId===key&&l.slug===slug&&lessonVisible(l));return lessonVisible(l)?{...publicTranscript(l,l.isPreview||!!store.access[identity()]?.includes(key)),moduleTitle:store.modules.find(m=>m.id===l.moduleId)?.title||''}:null})

import 'server-only'
import {store} from './store'
import {mocksOn} from '../runtime-target'
import {slugsOf} from '../backend/catalog'
import {tierTag,categoryTag} from './catalog'
import {logError} from '../log'
import type * as svc from './admin'

// PLAN.md Sprint 5.5c (D7, D46) — which public cache entries each admin action expires (lib/services/catalog.ts):
//   tier:<slug> + tiers        a tier, or a module or lesson in it
//   audio + category:<slug>    a track or a category
// A ref names the row a write touches. Its slug is looked up before the write and again after it, so a move (a module
// to another tier, a track to another category, a category's new address) expires both the old and the new entry, and
// a new row is found after it is saved. If neither lookup finds anything (the row is gone, or the database couldn't
// answer), the action expires `catalog`, which every public catalogue entry carries.
// Every action of app/actions/admin.ts has an entry, including those that change nothing public (`[]`):
// tests/expiry.test.ts fails for an action without one.

export type Kind='tier'|'module'|'lesson'|'audio'|'category'|'item'
export type Ref={kind:Kind;id:string}
type Rule<A extends unknown[]>={refs?:(...a:A)=>Ref[];tags?:string[]}
type Actions={[K in keyof typeof svc]:(typeof svc)[K] extends (...a:infer A)=>Promise<unknown>?Rule<A>:never}

const NONE={}
export const expiry:Actions={
  getWorkspace:NONE,requestUpload:NONE,
  // A new upload is a draft; the audio list is expired in case a later step publishes from it.
  confirmUpload:{tags:['audio']},
  saveAudio:{refs:id=>[{kind:'audio',id}]},
  saveCategory:{refs:input=>[{kind:'category',id:input.id}]},
  saveModule:{refs:input=>[{kind:'module',id:input.id}]},
  saveLesson:{refs:input=>[{kind:'lesson',id:input.id}]},
  setStatus:{refs:id=>[{kind:'item',id}]},
  setTierStatus:{refs:id=>[{kind:'tier',id}]},
  removeAudio:{refs:id=>[{kind:'audio',id}]},
  // A draft is never public (the outline shows only whether an approved text exists).
  saveTranscript:NONE,readTranscriptFile:NONE,discardTranscript:NONE,regenerateTranscript:NONE,
  approveTranscript:{refs:id=>[{kind:'item',id}]},
  setTierPrice:{refs:id=>[{kind:'tier',id}]},
  reorder:{refs:(kind,from,to)=>{const k=kind==='audio'?'audio':kind==='modules'?'module':'lesson';return [{kind:k,id:from},{kind:k,id:to}]}},
  // Access and staff change no public page; a member's own reads are never cached.
  grantAccess:NONE,removeAccess:NONE,listMembers:NONE,inviteAssistant:NONE,removeStaff:NONE,listActivity:NONE,getDashboardStats:NONE,
  saveSiteSettings:{tags:['settings']},
  // D54 — the course screens' reads and the audio picker change nothing.
  getCourses:NONE,getCourseTier:NONE,getCourseModule:NONE,listAudioFiles:NONE,getAudioFile:NONE,
  // D54 — only a file nothing uses can be deleted, so no public page changes.
  deleteAudioFile:NONE,
}

type Slugs={tier?:string;category?:string}
function mockSlugs(kind:Kind,id:string):Slugs{
  const tier=(tierId?:string)=>store.tiers.find(t=>t.id===tierId)?.key
  const category=(categoryId?:string)=>store.categories.find(c=>c.id===categoryId)?.slug
  const at=(k:Kind):Slugs=>{
    switch(k){
      case 'tier':return {tier:tier(id)}
      case 'module':return {tier:tier(store.modules.find(m=>m.id===id)?.tierId)}
      case 'lesson':return {tier:tier(store.lessons.find(l=>l.id===id)?.tierId)}
      case 'audio':return {category:category(store.audio.find(a=>a.id===id)?.categoryId)}
      case 'category':return {category:category(id)}
      default:return {}
    }
  }
  return kind==='item'?firstFound(['audio','lesson','module','category'].map(k=>at(k as Kind))):at(kind)
}
const firstFound=(all:Slugs[])=>all.find(s=>s.tier||s.category)??{}
async function liveSlugs(kind:Kind,id:string):Promise<Slugs>{
  if(!id)return {}
  if(kind!=='item')return slugsOf(kind,id)
  // An item of setStatus or approveTranscript is a track, a lesson, a module or a category: try each in turn.
  for(const k of ['audio','lesson','module','category'] as const){const s=await slugsOf(k,id);if(s.tier||s.category)return s}
  return {}
}

/** The tags the refs name now, as the signed-in staff member sees them. Null when a lookup failed. */
export async function tagsOf(refs:Ref[]):Promise<string[]|null>{
  try{
    const all=await Promise.all(refs.map(r=>mocksOn()?mockSlugs(r.kind,r.id):liveSlugs(r.kind,r.id)))
    return all.flatMap(s=>[...(s.tier?['tiers',tierTag(s.tier)]:[]),...(s.category?['audio',categoryTag(s.category)]:[])])
  }catch(e){logError('expiry-lookup',e);return null}
}

/** The rule's refs for these arguments. Input is not validated yet (the service does that and refuses it), so anything
 *  that isn't an id names nothing, and the save, if it still succeeds, expires `catalog`. */
function refsOf(rule:Rule<never[]>|Rule<unknown[]>,args:unknown[]):Ref[]{
  if(!rule.refs)return []
  let refs:Ref[]
  try{refs=(rule.refs as (...a:unknown[])=>Ref[])(...args)}catch{return [{kind:'item',id:''}]}
  return refs.map(r=>typeof r.id==='string'?r:{...r,id:''})
}
/** Runs `write` and returns it with the tags to expire if it succeeded: the refs' tags before and after, the rule's
 *  fixed tags, or `catalog` when the refs named nothing that could be found. */
export async function withExpiry<T extends {ok:boolean}>(rule:Rule<never[]>|Rule<unknown[]>,args:unknown[],write:()=>Promise<T>):Promise<{result:T;tags:string[]}>{
  const refs=refsOf(rule,args)
  const before=refs.length?await tagsOf(refs):[]
  const result=await write()
  if(!result.ok)return {result,tags:[]}
  const after=refs.length?await tagsOf(refs):[]
  const found=[...(before??[]),...(after??[])]
  const tags=[...(rule.tags??[]),...found]
  if(refs.length&&(!found.length||before===null||after===null))tags.push('catalog')
  return {result,tags:[...new Set(tags)]}
}

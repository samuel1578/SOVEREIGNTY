import 'server-only'
import type {SupabaseClient} from '@supabase/supabase-js'
import {userClient} from '../supabase/server'
import {UserError} from '../services/errors'
import {checkLive} from '../services/fields'
import {isOwner} from '../services/store'
import {check,list,MISSING,type Meaning} from './errors'
import type {AudioCategory,AudioItem,ContentStatus,CourseModule,Lesson,Tier,TierKey,TierTheme,TranscriptStatus} from '../types'

// PLAN.md Sprint 5.5a (D6, D37, D42) — content saves with mocks off: tiers, modules, lessons, free audio categories and
// track metadata (files arrive in 5.8). Every call uses the signed-in user's client, so RLS, column grants and the guard
// triggers decide; the services in lib/services/admin.ts have already checked the role and the arguments.
// Protected columns (drafts, r2_key) are read only through public.admin_lessons() / public.admin_audio_tracks().

type Db=SupabaseClient
const db=():Promise<Db>=>userClient()

type CategoryRow={id:string;slug:string;title:string;description:string;sort_order:number;status:ContentStatus}
type TierRow={id:string;slug:string;name:string;tagline:string;description_md:string;theme_key:TierTheme;sort_order:number;status:ContentStatus}
type PriceRow={tier_id:string;unit_amount:number}
type ModuleRow={id:string;tier_id:string;title:string;description:string;sort_order:number;status:ContentStatus}
type TranscriptCols={transcript_md:string|null;transcript_draft_md:string|null;transcript_status:TranscriptStatus;updated_at:string}
type AudioRow=TranscriptCols&{id:string;category_id:string;slug:string;title:string;description:string;duration_seconds:number;cover_alt:string|null;status:ContentStatus;published_at:string|null;sort_order:number}
type LessonRow=TranscriptCols&{id:string;module_id:string;tier_id:string;slug:string;title:string;summary:string;duration_seconds:number;is_preview:boolean;sort_order:number;status:ContentStatus}

const opt=<T,>(v:T|null)=>v??undefined
const toCategory=(r:CategoryRow):AudioCategory=>({id:r.id,slug:r.slug,title:r.title,description:r.description,sortOrder:r.sort_order,status:r.status})
const toModule=(r:ModuleRow):CourseModule=>({id:r.id,tierId:r.tier_id,title:r.title,description:r.description,sortOrder:r.sort_order,status:r.status})
/** `version` is updated_at exactly as the database sent it (microseconds kept), for approve-by-version (R-05). */
const toAudio=(r:AudioRow):AudioItem=>({id:r.id,slug:r.slug,categoryId:r.category_id,title:r.title,description:r.description,durationSeconds:r.duration_seconds,
  coverAlt:opt(r.cover_alt),transcriptMd:opt(r.transcript_md),transcriptDraftMd:opt(r.transcript_draft_md),transcriptStatus:r.transcript_status,status:r.status,
  sortOrder:r.sort_order,publishedAt:opt(r.published_at),version:r.updated_at})
const toLesson=(r:LessonRow):Lesson=>({id:r.id,slug:r.slug,tierId:r.tier_id,moduleId:r.module_id,title:r.title,summary:r.summary,durationSeconds:r.duration_seconds,
  isPreview:r.is_preview,transcriptMd:opt(r.transcript_md),transcriptDraftMd:opt(r.transcript_draft_md),transcriptStatus:r.transcript_status,status:r.status,
  sortOrder:r.sort_order,version:r.updated_at})
/** Tiers are labelled by their place in the order ("Tier 1" …), as the mock catalogue does. */
const toTier=(r:TierRow,i:number,price:number|undefined):Tier=>({id:r.id,key:r.slug as TierKey,theme:r.theme_key,label:`Tier ${i+1}`,name:r.name,tagline:r.tagline,
  descriptionMd:r.description_md,pricePence:price??null,currency:'GBP',status:r.status})

const CATEGORY='id,slug,title,description,sort_order,status'
const MODULE='id,tier_id,title,description,sort_order,status'
const TIER='id,slug,name,tagline,description_md,theme_key,sort_order,status'

/** Everything the content screens show, drafts and archived items included (staff read all rows, 0004). */
export async function loadContent(){
  const c=await db()
  const [audio,categories,tiers,prices,modules,lessons]=await Promise.all([
    c.rpc('admin_audio_tracks'),
    c.from('audio_categories').select(CATEGORY).order('sort_order'),
    c.from('tiers').select(TIER).order('sort_order'),
    c.from('tier_prices').select('tier_id,unit_amount').eq('is_active',true),
    c.from('course_modules').select(MODULE).order('sort_order'),
    c.rpc('admin_lessons'),
  ])
  const price=new Map(list<PriceRow>(prices).map(p=>[p.tier_id,p.unit_amount]))
  return {
    audio:list<AudioRow>(audio).map(toAudio),
    categories:list<CategoryRow>(categories).map(toCategory),
    tiers:list<TierRow>(tiers).map((t,i)=>toTier(t,i,price.get(t.id))),
    modules:list<ModuleRow>(modules).map(toModule),
    lessons:list<LessonRow>(lessons).map(toLesson),
  }
}

/** Throws "Nothing here yet." (or `missing`) when an update or delete touched no row: gone, or hidden by RLS. */
function touched(rows:{id:string}[]|null,missing=MISSING){if(!rows?.length)throw new UserError(missing)}

// ---------- Free audio ----------------------------------------------------------------------------------------------
export async function saveAudio(id:string,v:{title?:string;description?:string;categoryId?:string;coverAlt?:string}){
  const c=await db()
  const row=check(await c.from('audio_tracks').select('id,status,category_id').eq('id',id).maybeSingle<{id:string;status:ContentStatus;category_id:string}>())
  if(!row)throw new UserError('No audio yet. Upload your first audio to get started.')
  checkLive(row.status==='published',{categoryId:row.category_id},v,['categoryId'])
  const patch=Object.fromEntries(Object.entries({title:v.title,description:v.description,category_id:v.categoryId,cover_alt:v.coverAlt}).filter(([,x])=>x!==undefined))
  if(!Object.keys(patch).length)return
  touched(check(await c.from('audio_tracks').update(patch).eq('id',id).select('id'),{missing:MISSING}))
}

/** D3, R-07 — no status here: a new category is a draft; the owner publishes it with setStatus. */
export async function saveCategory(v:{id:string;title:string;slug:string;description:string;sortOrder:number}){
  const c=await db(),m:Meaning={duplicate:'Another category already uses this address.'}
  const row=check(await c.from('audio_categories').select('id,slug').eq('id',v.id).maybeSingle<{id:string;slug:string}>())
  if(row){
    checkLive(true,{slug:row.slug},{slug:v.slug},['slug'])
    touched(check(await c.from('audio_categories').update({title:v.title,slug:v.slug,description:v.description,sort_order:Math.round(v.sortOrder)}).eq('id',v.id).select('id'),m))
  }else check(await c.from('audio_categories').insert({id:v.id,title:v.title,slug:v.slug,description:v.description,sort_order:Math.round(v.sortOrder)}),m)
}

export async function removeAudio(id:string){
  const c=await db()
  touched(check(await c.from('audio_tracks').delete().eq('id',id).select('id')))
}

// ---------- Courses ----------------------------------------------------------------------------------------------
/** D3, R-07 — no status here: a new module is a draft; the owner publishes it with setStatus. */
export async function saveModule(v:{id:string;tierId:string;title:string;description?:string;sortOrder:number}){
  const c=await db(),m:Meaning={missing:MISSING}
  const row=check(await c.from('course_modules').select('id,tier_id').eq('id',v.id).maybeSingle<{id:string;tier_id:string}>())
  const fields={title:v.title,description:v.description??'',sort_order:Math.round(v.sortOrder)}
  if(row){
    checkLive(true,{tierId:row.tier_id},{tierId:v.tierId},['tierId'])
    touched(check(await c.from('course_modules').update({...fields,tier_id:v.tierId}).eq('id',v.id).select('id'),m))
  }else check(await c.from('course_modules').insert({id:v.id,tier_id:v.tierId,...fields}),m)
}

export async function saveLesson(v:{id:string;tierId:string;moduleId:string;title:string;summary:string;sortOrder?:number;isPreview?:boolean;uploadKey?:string;durationSeconds?:number}){
  // Audio files are stored from Sprint 5.8; until then requestUpload refuses, so no upload key can arrive here.
  if(v.uploadKey)throw new UserError('Audio files can\'t be uploaded yet. Save the lesson without a file for now.')
  const c=await db(),m:Meaning={duplicate:'Another lesson in this tier already uses this address.',missing:MISSING}
  const mod=check(await c.from('course_modules').select('id,tier_id').eq('id',v.moduleId).maybeSingle<{id:string;tier_id:string}>())
  if(!mod||mod.tier_id!==v.tierId)throw new UserError(MISSING)
  const row=check(await c.from('lessons').select('id,status,tier_id,module_id,duration_seconds').eq('id',v.id)
    .maybeSingle<{id:string;status:ContentStatus;tier_id:string;module_id:string;duration_seconds:number}>())
  const fields={module_id:v.moduleId,tier_id:v.tierId,title:v.title,summary:v.summary,
    ...(v.sortOrder!==undefined&&{sort_order:Math.round(v.sortOrder)}),...(v.isPreview!==undefined&&{is_preview:v.isPreview}),
    ...(v.durationSeconds!==undefined&&{duration_seconds:Math.round(v.durationSeconds)})}
  if(row){
    checkLive(row.status==='published',{tierId:row.tier_id,moduleId:row.module_id,durationSeconds:row.duration_seconds},
      {tierId:v.tierId,moduleId:v.moduleId,durationSeconds:v.durationSeconds},['tierId','moduleId','durationSeconds'])
    touched(check(await c.from('lessons').update(fields).eq('id',v.id).select('id'),m))
  // Sprint 4.5 R-01 — a new lesson's address is its id, unique within its tier.
  }else check(await c.from('lessons').insert({id:v.id,slug:v.id,...fields}),m)
}

// ---------- Status (owner only; D3, R-07) ---------------------------------------------------------------------------
type Kind='lessons'|'audio'|'modules'|'categories'
const TABLE:Record<Kind,string>={lessons:'lessons',audio:'audio_tracks',modules:'course_modules',categories:'audio_categories'}
/** Which list an id belongs to. Ids are UUIDs, so at most one answers. */
async function kindOf(c:Db,id:string):Promise<Kind|null>{
  const kinds=Object.keys(TABLE) as Kind[]
  const found=await Promise.all(kinds.map(async k=>check(await c.from(TABLE[k]).select('id').eq('id',id).maybeSingle<{id:string}>())))
  const i=found.findIndex(Boolean)
  return i<0?null:kinds[i]
}
export const PUBLISH_RULE='A lesson needs a title, audio and an approved transcript before it can be published.'
export async function setStatus(id:string,next:ContentStatus){
  const c=await db(),kind=await kindOf(c,id)
  if(!kind)throw new UserError(MISSING)
  if(next==='published'&&(kind==='lessons'||kind==='audio')){
    const fn=kind==='lessons'?'admin_lessons':'admin_audio_tracks'
    const row=check(await c.rpc(fn).select('title,transcript_status').eq('id',id).maybeSingle<{title:string;transcript_status:TranscriptStatus}>())
    if(!row)throw new UserError(MISSING)
    if(!row.title||row.transcript_status!=='approved')throw new UserError(PUBLISH_RULE)
  }
  touched(check(await c.from(TABLE[kind]).update({status:next}).eq('id',id).select('id')))
}

export const TIER_RULE='Set a price and publish at least one lesson before this tier can go live.'
/** PLAN.md 5.5a tier controls — Publish, Unpublish (back to draft) and Archive. Tiers are owner-only in RLS too. */
export async function setTierStatus(id:string,next:ContentStatus){
  const c=await db()
  const tier=check(await c.from('tiers').select('id,active_price_id').eq('id',id).maybeSingle<{id:string;active_price_id:string|null}>())
  if(!tier)throw new UserError(MISSING)
  if(next==='published'){
    const live=await c.from('lessons').select('id',{count:'exact',head:true}).eq('tier_id',id).eq('status','published')
    check(live)
    if(!tier.active_price_id||!live.count)throw new UserError(TIER_RULE)
  }
  touched(check(await c.from('tiers').update({status:next}).eq('id',id).select('id')))
}

/** Name, tagline and description, then the price through public.set_tier_price (one transaction, 0008). */
export async function setTierPrice(id:string,pricePence:number|null,f:{name?:string;tagline?:string;descriptionMd?:string}){
  const c=await db()
  const patch=Object.fromEntries(Object.entries({name:f.name,tagline:f.tagline,description_md:f.descriptionMd}).filter(([,x])=>x!==undefined))
  if(Object.keys(patch).length)touched(check(await c.from('tiers').update(patch).eq('id',id).select('id')))
  check(await c.rpc('set_tier_price',{tier:id,amount:pricePence}))
}

/** Drag and drop: one RPC, one transaction (0008). */
export async function reorder(kind:'audio'|'modules'|'lessons',from:string,to:string){
  const c=await db()
  check(await c.rpc('reorder_content',{kind,moved:from,target:to}))
}

// ---------- Transcripts (F-02, R-05) ----------------------------------------------------------------------------
async function transcriptItem(c:Db,id:string){
  const [lesson,audio]=await Promise.all([
    c.from('lessons').select('id,status').eq('id',id).maybeSingle<{id:string;status:ContentStatus}>(),
    c.from('audio_tracks').select('id,status').eq('id',id).maybeSingle<{id:string;status:ContentStatus}>(),
  ])
  const l=check(lesson),a=check(audio)
  if(l)return {kind:'lessons' as const,table:'lessons',status:l.status}
  if(a)return {kind:'audio' as const,table:'audio_tracks',status:a.status}
  throw new UserError(MISSING)
}
const LIVE_TRANSCRIPT='Only the owner can change the transcript of live content.'
const RELOAD='Reload the page and review the transcript again before saving or approving it.'
export const STALE_TRANSCRIPT='This transcript changed since you opened it. Reload the page and review it again.'

/** Saves the draft; the approved text stays live (F-02). D43 — only if the item is still at `version` (updated_at as the
 *  screen loaded it, the raw database string, never parsed): one conditional UPDATE, so a draft someone else changed in
 *  between is refused with the same message as a stale approval, and nothing is stored. Returns the new version. */
export async function saveTranscript(id:string,md:string,version:string|undefined):Promise<string>{
  if(!version)throw new UserError(RELOAD)
  const c=await db(),item=await transcriptItem(c,id)
  if(item.status==='published'&&!isOwner())throw new UserError(LIVE_TRANSCRIPT)
  const rows=list<{id:string;updated_at:string}>(await c.from(item.table).update({transcript_draft_md:md,transcript_status:'draft'})
    .eq('id',id).eq('updated_at',version).select('id,updated_at'))
  if(!rows.length)throw new UserError(STALE_TRANSCRIPT,undefined,'conflict')
  return rows[0].updated_at
}

/** R-05 — approves the STORED draft at `version` (updated_at as loaded); refused if it changed since. */
export async function approveTranscript(id:string,version:string|undefined){
  if(!version)throw new UserError(RELOAD)
  const c=await db(),item=await transcriptItem(c,id)
  check(await c.rpc('approve_transcript',{kind:item.kind,item:id,version}),
    {stale:STALE_TRANSCRIPT})
}

/** Dashboard: drafts waiting for review, lessons and audio together. */
export async function transcriptsToReview(){
  const c=await db()
  const [a,l]=await Promise.all([
    c.rpc('admin_audio_tracks').select('id').eq('transcript_status','draft'),
    c.rpc('admin_lessons').select('id').eq('transcript_status','draft'),
  ])
  return list(a).length+list(l).length
}

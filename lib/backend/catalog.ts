import 'server-only'
import type {SupabaseClient} from '@supabase/supabase-js'
import {anonClient} from '../supabase/anon'
import {userClient} from '../supabase/server'
import {check,list} from './errors'
import {UserError} from '../services/errors'
import type {Cols,ViewRow} from './rows'
import type {AudioCategory,AudioItem,CourseModule,Lesson,LessonProgress,Tier,TierKey,TierTheme} from '../types'

// PLAN.md Sprint 5.5c (D7, D37, D43, D46) — catalogue and member reads with mocks off.
//   Public: the anon client (no cookies), so the callers in lib/services/catalog.ts can cache them. RLS decides what is
//   published; anon never sees an archived tier (D26 applies to signed-in owners only).
//   Member: the signed-in user's client, never cached. Their own rows are filtered by user id as well, because staff can
//   read everyone's (0004), and visibility is re-applied in the app, because staff also see drafts.
// One query per area: embedded selects where a foreign key allows (tier → prices, category → tracks, progress → lesson).

type TierRow=Cols<'tiers','id'|'slug'|'name'|'tagline'|'description_md'|'theme_key'|'sort_order'|'status'>&{tier_prices?:Cols<'tier_prices','unit_amount'>[]}
type ModuleRow=Cols<'course_modules','id'|'tier_id'|'title'|'description'|'sort_order'|'status'>
type OutlineRow=ViewRow<'lessons_public'>
type TrackRow=Cols<'audio_tracks','id'|'category_id'|'slug'|'title'|'description'|'transcript_md'|'duration_seconds'|'cover_alt'|'status'|'published_at'|'sort_order'>
type CategoryRow=Cols<'audio_categories','id'|'slug'|'title'|'description'|'sort_order'|'status'>&{audio_tracks?:TrackRow[]}

// PGRST201: tiers and tier_prices are joined by two foreign keys (tier_prices.tier_id and tiers.active_price_id, 0002),
// so the embed must name one. Filters keep the plain `tier_prices.` path.
const TIER='id,slug,name,tagline,description_md,theme_key,sort_order,status,tier_prices!tier_prices_tier_id_fkey(unit_amount)'
const MODULE='id,tier_id,title,description,sort_order,status'
const OUTLINE='id,module_id,tier_id,slug,title,summary,duration_seconds,is_preview,sort_order,status,has_transcript'
const TRACK='id,category_id,slug,title,description,transcript_md,duration_seconds,cover_alt,status,published_at,sort_order'
const CATEGORY=`id,slug,title,description,sort_order,status,audio_tracks(${TRACK})`
/** Ids the database could hold: anything else is answered "not found" without a query. */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid=(s:string)=>UUID.test(s)

/** "Tier 2" from the slug `tier-2` (as the mock catalogue labels them), else from the tier's place in the order. */
export const tierLabel=(slug:string,i:number)=>{const n=/^tier-(\d+)$/.exec(slug);return `Tier ${n?n[1]:i+1}`}
export const toTier=(r:TierRow,i:number):Tier=>({id:r.id,key:r.slug as TierKey,theme:r.theme_key as TierTheme,label:tierLabel(r.slug,i),name:r.name,tagline:r.tagline,
  descriptionMd:r.description_md,pricePence:r.tier_prices?.[0]?.unit_amount??null,currency:'GBP',status:r.status})
const toModule=(r:ModuleRow):CourseModule=>({id:r.id,tierId:r.tier_id,title:r.title,description:r.description,sortOrder:r.sort_order,status:r.status})
/** The outline only: no transcript text (that is lesson_transcript()), and the status says whether approved text exists. */
const toLesson=(r:OutlineRow):Lesson=>({id:r.id,slug:r.slug,tierId:r.tier_id,moduleId:r.module_id,title:r.title,summary:r.summary,durationSeconds:r.duration_seconds,
  isPreview:r.is_preview,transcriptStatus:r.has_transcript?'approved':'none',status:r.status,sortOrder:r.sort_order})
/** A published track with its approved transcript (column-granted); never the draft. */
const toTrack=(r:TrackRow):AudioItem=>({id:r.id,slug:r.slug,categoryId:r.category_id,title:r.title,description:r.description,durationSeconds:r.duration_seconds,
  ...(r.cover_alt!==null&&{coverAlt:r.cover_alt}),...(r.transcript_md!==null&&{transcriptMd:r.transcript_md}),transcriptStatus:r.transcript_md?'approved':'none',
  status:r.status,sortOrder:r.sort_order,...(r.published_at!==null&&{publishedAt:r.published_at})})
const toCategory=(r:CategoryRow):AudioCategory=>({id:r.id,slug:r.slug,title:r.title,description:r.description,sortOrder:r.sort_order,status:r.status})

export type TierWithCounts={tier:Tier;lessonCount:number;totalSeconds:number}
export type TierContent={modules:CourseModule[];lessons:Lesson[]}

function withCounts(tiers:TierRow[],lessons:Cols<'lessons','tier_id'|'duration_seconds'>[]):TierWithCounts[]{
  return tiers.map((r,i)=>{const ls=lessons.filter(l=>l.tier_id===r.id);return {tier:toTier(r,i),lessonCount:ls.length,totalSeconds:ls.reduce((n,l)=>n+l.duration_seconds,0)}})
}

// ---------- Public (anon, cacheable) ----------------------------------------------------------------------------
/** Published tiers with their active price and lesson counts. 2 queries: tiers + prices (embedded), lesson outlines. */
export async function publicTiers():Promise<TierWithCounts[]>{
  const c=anonClient()
  const [tiers,lessons]=await Promise.all([
    c.from('tiers').select(TIER).eq('tier_prices.is_active',true).order('sort_order'),
    c.from('lessons_public').select('tier_id,duration_seconds'),
  ])
  return withCounts(list<TierRow>(tiers),list(lessons))
}
/** A published tier's modules and lesson outlines. 2 queries, in parallel. */
export async function publicTierContent(tierId:string):Promise<TierContent>{
  if(!isUuid(tierId))return {modules:[],lessons:[]}
  const c=anonClient()
  const [modules,lessons]=await Promise.all([
    c.from('course_modules').select(MODULE).eq('tier_id',tierId).order('sort_order'),
    c.from('lessons_public').select(OUTLINE).eq('tier_id',tierId).order('sort_order'),
  ])
  return {modules:list<ModuleRow>(modules).map(toModule),lessons:list<OutlineRow>(lessons).map(toLesson)}
}
/** Published categories with their published tracks. 1 query (tracks embedded). */
export async function publicAudio():Promise<{categories:AudioCategory[];audio:AudioItem[]}>{
  const rows=list<CategoryRow>(await anonClient().from('audio_categories').select(CATEGORY).order('sort_order').order('sort_order',{referencedTable:'audio_tracks'}))
  return {categories:rows.map(toCategory),audio:rows.flatMap(r=>(r.audio_tracks??[]).map(toTrack))}
}
/** Slugs of the tiers anyone may visit at their address: published and archived (D26), never drafts. 1 rpc (0009). */
export async function tierAddresses():Promise<string[]>{
  return list<string>(await anonClient().rpc('tier_addresses'))
}
/** The approved transcript of a preview lesson, as anon: lesson_transcript() answers null for anything else. */
export async function previewTranscript(lessonId:string):Promise<string|null>{
  if(!isUuid(lessonId))return null
  return check(await anonClient().rpc('lesson_transcript',{lesson:lessonId})) as string|null
}

// ---------- Member (the signed-in user's client, never cached) -------------------------------------------------
const db=():Promise<SupabaseClient>=>userClient()
type Owned={tier:TierRow;archived:boolean}
type OwnedRow=Cols<'entitlements','tier_id'>&{tiers:TierRow|null}
type ProgressRow=Cols<'lesson_progress','lesson_id'|'position_seconds'|'completed_at'|'updated_at'>
type LastRow=Cols<'lesson_progress','position_seconds'>&{lessons:(Cols<'lessons','id'|'slug'|'title'|'duration_seconds'|'tier_id'|'status'>&{tiers:Cols<'tiers','slug'|'name'>|null})|null}
type PurchaseRow=Cols<'purchases','amount_total'|'created_at'|'status'>&{tiers:Cols<'tiers','name'>|null}
/** Sprint 5.10 — `audio_progress` is added by 0012, after the generated types were last written (D42 point 8). */
type AudioLastRow={position_seconds:number;updated_at:string;audio_tracks:(Cols<'audio_tracks','id'|'slug'|'title'|'duration_seconds'|'status'>&{audio_categories:Cols<'audio_categories','slug'|'title'|'status'>|null})|null}

/** The tiers this member owns (active entitlements), archived ones included (D26). 1 query: entitlements + tiers + prices. */
export async function ownedTiers(userId:string):Promise<Owned[]>{
  const r=await (await db()).from('entitlements').select(`tier_id,tiers(${TIER})`).eq('user_id',userId).is('revoked_at',null).eq('tiers.tier_prices.is_active',true)
  return list<OwnedRow>(r)
    .flatMap(e=>e.tiers&&(e.tiers.status==='published'||e.tiers.status==='archived')?[{tier:e.tiers,archived:e.tiers.status==='archived'}]:[])
    .sort((a,b)=>a.tier.sort_order-b.tier.sort_order)
}
/** Modules and lessons of tiers the member may see, visibility re-applied (staff callers can read drafts). 2 queries. */
export async function memberTierContent(tierIds:string[]):Promise<TierContent>{
  const ids=tierIds.filter(isUuid)
  if(!ids.length)return {modules:[],lessons:[]}
  const c=await db()
  const [modules,lessons]=await Promise.all([
    c.from('course_modules').select(MODULE).in('tier_id',ids).eq('status','published').order('sort_order'),
    c.from('lessons_public').select(OUTLINE).in('tier_id',ids).eq('status','published').order('sort_order'),
  ])
  const mods=list<ModuleRow>(modules).map(toModule),live=new Set(mods.map(m=>m.id))
  return {modules:mods,lessons:list<OutlineRow>(lessons).filter(l=>live.has(l.module_id)).map(toLesson)}
}
/** This member's progress on the given lessons. 1 query. */
export async function progressFor(userId:string,lessonIds:string[]):Promise<LessonProgress[]>{
  const ids=lessonIds.filter(isUuid)
  if(!ids.length)return []
  const rows=list<ProgressRow>(
    await (await db()).from('lesson_progress').select('lesson_id,position_seconds,completed_at,updated_at').eq('user_id',userId).in('lesson_id',ids))
  return rows.map(r=>({memberId:userId,lessonId:r.lesson_id,positionSeconds:r.position_seconds,...(r.completed_at!==null&&{completedAt:r.completed_at}),updatedAt:r.updated_at}))
}
/** Does this member hold an active entitlement to the tier with this slug? 1 query. */
export async function ownsTierSlug(userId:string,slug:string):Promise<boolean>{
  return list((await (await db()).from('entitlements').select('tier_id,tiers!inner(slug)').eq('user_id',userId).is('revoked_at',null).eq('tiers.slug',slug).limit(1))).length>0
}
/** The latest unfinished lesson in a tier this member owns. 2 queries: progress + lesson + tier (embedded), entitlements. */
export async function lastUnfinished(userId:string){
  const c=await db()
  const [rows,owned]=await Promise.all([
    c.from('lesson_progress').select('position_seconds,lessons(id,slug,title,duration_seconds,tier_id,status,tiers(slug,name))')
      .eq('user_id',userId).is('completed_at',null).gt('position_seconds',0).order('updated_at',{ascending:false}).limit(20),
    c.from('entitlements').select('tier_id').eq('user_id',userId).is('revoked_at',null),
  ])
  const mine=new Set(list<Cols<'entitlements','tier_id'>>(owned).map(e=>e.tier_id))
  const hit=list<LastRow>(rows).find(r=>r.lessons&&r.lessons.status==='published'&&r.lessons.tiers&&mine.has(r.lessons.tier_id))
  if(!hit?.lessons?.tiers)return null
  const l=hit.lessons,t=hit.lessons.tiers
  return {kind:'lesson' as const,lessonTitle:l.title,lessonSlug:l.slug,tierKey:t.slug as TierKey,tierName:t.name,positionSeconds:hit.position_seconds,durationSeconds:l.duration_seconds}
}
/** Sprint 5.10 — the latest unfinished free audio. It is offered only when no lesson is in progress (D19 order). */
export async function lastUnfinishedAudio(userId:string){
  const rows=list<AudioLastRow>(await (await db()).from('audio_progress')
    .select('position_seconds,updated_at,audio_tracks(id,slug,title,duration_seconds,status,audio_categories(slug,title,status))')
    .eq('user_id',userId).is('completed_at',null).gt('position_seconds',0).order('updated_at',{ascending:false}).limit(20))
  const hit=rows.find(r=>r.audio_tracks&&r.audio_tracks.status==='published'&&r.audio_tracks.audio_categories?.status==='published')
  if(!hit?.audio_tracks?.audio_categories)return null
  const a=hit.audio_tracks,c=hit.audio_tracks.audio_categories
  return {kind:'audio' as const,audioTitle:a.title,audioSlug:a.slug,categorySlug:c.slug,categoryTitle:c.title,positionSeconds:hit.position_seconds,durationSeconds:a.duration_seconds}
}
/** SECURITY-REVIEW.md §8 S-06 — only a finished listen writes `completed_at`. A later position (a replay) leaves an
 *  earlier completion in place: the upsert updates only the columns it sends, as the mock never un-completes. */
const completion=(complete:boolean)=>complete?{completed_at:new Date().toISOString()}:{}
/** Upsert a lesson position as the member's own client, so RLS re-checks private.can_play_lesson (F-14). */
export async function saveLessonProgress(userId:string,lessonId:string,position:number,complete:boolean):Promise<void>{
  const at=Math.max(0,Math.min(86_400,Math.round(position)))
  const r=await (await db()).from('lesson_progress').upsert({
    user_id:userId,lesson_id:lessonId,position_seconds:at,...completion(complete),
  },{onConflict:'user_id,lesson_id'})
  if(r.error?.code==='42501')throw new UserError('Nothing here yet.')
  check(r)
}
/** Upsert a free-audio position as the member's own client; RLS re-checks private.can_play_audio (0012). */
export async function saveAudioProgress(userId:string,trackId:string,position:number,complete:boolean):Promise<void>{
  const at=Math.max(0,Math.min(86_400,Math.round(position)))
  const r=await (await db()).from('audio_progress').upsert({
    user_id:userId,track_id:trackId,position_seconds:at,...completion(complete),
  },{onConflict:'user_id,track_id'})
  if(r.error?.code==='42501')throw new UserError('Nothing here yet.')
  check(r)
}
/** The approved transcript, if this member may play the lesson (preview or owned; lesson_transcript decides). */
export async function memberTranscript(lessonId:string):Promise<string|null>{
  if(!isUuid(lessonId))return null
  return check(await (await db()).rpc('lesson_transcript',{lesson:lessonId})) as string|null
}
/** One line per completed purchase, newest first. 1 query (tier name embedded). */
export async function purchaseLines(userId:string,money:(pence:number)=>string):Promise<string[]>{
  const rows=list<PurchaseRow>(
    await (await db()).from('purchases').select('amount_total,created_at,status,tiers(name)').eq('user_id',userId).neq('status','pending').order('created_at',{ascending:false}))
  return rows.map(r=>`${r.tiers?.name??''} · ${money(r.amount_total)} · ${new Date(r.created_at).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/London'})}`)
}

// ---------- Slugs for cache expiry (staff, the signed-in user's client) ----------------------------------------
type Slugs={tier?:string;category?:string}
/** The tier or category slug an admin write touches, read as the staff member (staff read every row, 0004). */
export async function slugsOf(kind:'tier'|'module'|'lesson'|'audio'|'category',id:string):Promise<Slugs>{
  if(!isUuid(id))return {}
  const c=await db()
  const one=async<T,>(q:PromiseLike<{data:unknown;error:{code?:string;message?:string}|null}>)=>list<T>(await q)[0]
  switch(kind){
    case 'tier':return {tier:(await one<Cols<'tiers','slug'>>(c.from('tiers').select('slug').eq('id',id)))?.slug}
    case 'module':return {tier:(await one<{tiers:Cols<'tiers','slug'>|null}>(c.from('course_modules').select('tiers(slug)').eq('id',id)))?.tiers?.slug}
    case 'lesson':return {tier:(await one<{tiers:Cols<'tiers','slug'>|null}>(c.from('lessons').select('tiers(slug)').eq('id',id)))?.tiers?.slug}
    case 'audio':return {category:(await one<{audio_categories:Cols<'audio_categories','slug'>|null}>(c.from('audio_tracks').select('audio_categories(slug)').eq('id',id)))?.audio_categories?.slug}
    case 'category':return {category:(await one<Cols<'audio_categories','slug'>>(c.from('audio_categories').select('slug').eq('id',id)))?.slug}
  }
}

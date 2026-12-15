import 'server-only'
import type {SupabaseClient} from '@supabase/supabase-js'
import {userClient} from '../supabase/server'
import {UserError} from '../services/errors'
import {checkLive} from '../services/fields'
import {isOwner} from '../services/store'
import {check,list,MISSING,type Meaning} from './errors'
import {verifyUpload,type VerifiedUpload} from './uploads'
import {deleteObject} from '../r2'
import {logError} from '../log'
import type {Cols,IdRow,Row} from './rows'
import type {AudioCategory,AudioFile,AudioItem,ContentStatus,CourseModule,Lesson,Tier,TierKey,TierTheme} from '../types'
import type {CourseLesson,CourseOverview,ModuleCourse,TierCourse} from '../course-admin'

// PLAN.md Sprint 5.5a (D6, D37, D42) — content saves with mocks off: tiers, modules, lessons, free audio categories and
// track metadata; audio files arrive from Sprint 5.8 (lib/backend/uploads.ts). Every call uses the signed-in user's
// client, so RLS, column grants and the guard triggers decide; the services in lib/services/admin.ts have already
// checked the role and the arguments.
// Protected columns (drafts, r2_key, audio_file_id) are read only through public.admin_lessons() / admin_audio_tracks().
// D54 — audio is a library (public.audio_files). An item points at a file with audio_file_id; the database keeps r2_key
// in step until 0018 (the contract step). Files are never deleted here: replacing or removing an item's file, or a refused save after an
// upload, leaves the file in the library to be picked again.

type Db=SupabaseClient
const db=():Promise<Db>=>userClient()

type CategoryRow=Cols<'audio_categories','id'|'slug'|'title'|'description'|'sort_order'|'status'>
type TierRow=Cols<'tiers','id'|'slug'|'name'|'tagline'|'description_md'|'theme_key'|'sort_order'|'status'>
type PriceRow=Cols<'tier_prices','tier_id'|'unit_amount'>
type ModuleRow=Cols<'course_modules','id'|'tier_id'|'title'|'description'|'sort_order'|'status'>
type AudioRow=Row<'audio_tracks'>
type LessonRow=Row<'lessons'>

const opt=<T,>(v:T|null)=>v??undefined
const toCategory=(r:CategoryRow):AudioCategory=>({id:r.id,slug:r.slug,title:r.title,description:r.description,sortOrder:r.sort_order,status:r.status})
const toModule=(r:ModuleRow):CourseModule=>({id:r.id,tierId:r.tier_id,title:r.title,description:r.description,sortOrder:r.sort_order,status:r.status})
/** `version` is updated_at exactly as the database sent it (microseconds kept), for approve-by-version (R-05). */
const toAudio=(r:AudioRow):AudioItem=>({id:r.id,slug:r.slug,categoryId:r.category_id,title:r.title,description:r.description,durationSeconds:r.duration_seconds,
  coverAlt:opt(r.cover_alt),transcriptMd:opt(r.transcript_md),transcriptDraftMd:opt(r.transcript_draft_md),transcriptStatus:r.transcript_status,status:r.status,
  sortOrder:r.sort_order,publishedAt:opt(r.published_at),version:r.updated_at,audioFileId:opt(r.audio_file_id)})
const toLesson=(r:LessonRow):Lesson=>({id:r.id,slug:r.slug,tierId:r.tier_id,moduleId:r.module_id,title:r.title,summary:r.summary,durationSeconds:r.duration_seconds,
  isPreview:r.is_preview,transcriptMd:opt(r.transcript_md),transcriptDraftMd:opt(r.transcript_draft_md),transcriptStatus:r.transcript_status,status:r.status,
  sortOrder:r.sort_order,version:r.updated_at,audioFileId:opt(r.audio_file_id)})
/** Tiers are labelled by their place in the order ("Tier 1" …), as the mock catalogue does. */
const toTier=(r:TierRow,i:number,price:number|undefined):Tier=>({id:r.id,key:r.slug as TierKey,theme:r.theme_key as TierTheme,label:`Tier ${i+1}`,name:r.name,tagline:r.tagline,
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
export async function saveAudio(id:string,v:{title?:string;description?:string;categoryId?:string;coverAlt?:string;uploadKey?:string;audioFileId?:string|null;durationSeconds?:number}){
  // durationSeconds is the mock's only: a new upload's length is the one verifyUpload measured.
  const c=await db()
  const row=check(await c.rpc('admin_audio_tracks').select('id,status,category_id,audio_file_id,transcript_draft_md').eq('id',id)
    .maybeSingle<Cols<'audio_tracks','id'|'status'|'category_id'|'audio_file_id'|'transcript_draft_md'>>())
  if(!row)throw new UserError('No audio yet. Upload your first audio to get started.')
  // A new upload or a picked file both change the file; checked before the upload is verified, so a refused role
  // never consumes its ticket.
  checkLive(row.status==='published',{categoryId:row.category_id,audioFileId:row.audio_file_id??undefined},
    {categoryId:v.categoryId,audioFileId:nextFile(row.audio_file_id,v.audioFileId),...(v.uploadKey&&{uploadKey:v.uploadKey})},['categoryId','audioFileId','uploadKey'])
  const audio=await audioChange(c,{id,fileId:row.audio_file_id,hasDraft:!!row.transcript_draft_md},v)
  const patch=Object.fromEntries(Object.entries({title:v.title,description:v.description,category_id:v.categoryId,cover_alt:v.coverAlt,...audio}).filter(([,x])=>x!==undefined))
  if(!Object.keys(patch).length)return
  touched(check(await c.from('audio_tracks').update(patch).eq('id',id).select('id'),{missing:MISSING}))
}

/** D3, R-07 — no status here: a new category is a draft; the owner publishes it with setStatus. */
export async function saveCategory(v:{id:string;title:string;slug:string;description:string;sortOrder:number}){
  const c=await db(),m:Meaning={duplicate:'Another category already uses this address.'}
  const row=check(await c.from('audio_categories').select('id,slug').eq('id',v.id).maybeSingle<Cols<'audio_categories','id'|'slug'>>())
  if(row){
    checkLive(true,{slug:row.slug},{slug:v.slug},['slug'])
    touched(check(await c.from('audio_categories').update({title:v.title,slug:v.slug,description:v.description,sort_order:Math.round(v.sortOrder)}).eq('id',v.id).select('id'),m))
  }else check(await c.from('audio_categories').insert({id:v.id,title:v.title,slug:v.slug,description:v.description,sort_order:Math.round(v.sortOrder)}),m)
}

/** Sprint 5.8 — a new audio item from a verified upload, in the category the uploader chose (checked here, not trusted).
 *  D54 — the file is already in the library; a refused insert leaves it there. */
export async function addAudioFromUpload(id:string,v:{title:string;categoryId:string;upload:VerifiedUpload}){
  const c=await db()
  // The category must exist and be visible to this staff member; the insert below also needs write_content (RLS).
  const category=check(await c.from('audio_categories').select('id').eq('id',v.categoryId).maybeSingle<IdRow>())
  if(!category)throw new UserError('Choose a category for this audio.')
  const last=check(await c.from('audio_tracks').select('sort_order').order('sort_order',{ascending:false}).limit(1)
    .maybeSingle<Cols<'audio_tracks','sort_order'>>())
  const copied=await approvedTextFor(c,v.upload.audioFileId,id)
  check(await c.from('audio_tracks').insert({id,category_id:category.id,slug:id,title:v.title,description:'',
    audio_file_id:v.upload.audioFileId,duration_seconds:v.upload.durationSeconds,
    ...(copied?{transcript_draft_md:copied,transcript_status:'draft'}:{transcript_status:'none'}),sort_order:(last?.sort_order??-1)+1}))
}

/** D54 — the track goes; its file stays in the library (it may be used elsewhere, or picked again). */
export async function removeAudio(id:string){
  const c=await db()
  touched(check(await c.from('audio_tracks').delete().eq('id',id).select('id')))
}

// ---------- Audio files (D54) ----------------------------------------------------------------------------------------
export const PICK_FILE='Choose an audio file from the list.'
/** The file a save asks for, as checkLive compares it: '' takes an existing file off, undefined changes nothing. */
const nextFile=(current:string|null|undefined,asked:string|null|undefined)=>asked===null?(current?'':undefined):asked
type FileRow=Cols<'audio_files','id'|'duration_seconds'>
/** The approved transcript of another item that uses this file, if one has one (lessons first, then tracks). */
async function approvedTextFor(c:Db,fileId:string,exceptId:string):Promise<string|undefined>{
  const [l,a]=await Promise.all([
    c.rpc('admin_lessons').select('id,transcript_md').eq('audio_file_id',fileId).eq('transcript_status','approved').neq('id',exceptId).limit(5),
    c.rpc('admin_audio_tracks').select('id,transcript_md').eq('audio_file_id',fileId).eq('transcript_status','approved').neq('id',exceptId).limit(5),
  ])
  const rows=[...list<Cols<'lessons','id'|'transcript_md'>>(l),...list<Cols<'audio_tracks','id'|'transcript_md'>>(a)]
  return rows.find(r=>r.transcript_md?.trim())?.transcript_md??undefined
}
/**
 * The columns a save writes when the item's file changes, or {} when it doesn't. A new upload is verified here (after
 * the caller's live check, so a refused role never consumes the ticket); a picked file must be in the library. The
 * duration is the file's. D24/D47: the approved text stays public but its stamp is cleared, so it must be approved
 * again for this audio. D54: if another item using the file has an approved transcript, that text becomes this item's
 * DRAFT (never approved) unless this item already has a draft of its own, which is kept.
 */
async function audioChange(c:Db,item:{id:string;fileId:string|null;hasDraft:boolean;isNew?:boolean},
  v:{uploadKey?:string;audioFileId?:string|null}):Promise<Record<string,unknown>>{
  if(v.uploadKey&&v.audioFileId!==undefined)throw new UserError('Choose one audio file: upload a new one or pick one from the list.')
  if(v.audioFileId===undefined&&!v.uploadKey)return {}
  if(v.audioFileId===null){
    if(!item.fileId)return {}
    return {audio_file_id:null,duration_seconds:0,transcript_status:item.hasDraft?'draft':'none',transcript_approved_at:null,transcript_approved_by:null}
  }
  let fileId:string,seconds:number
  if(v.uploadKey){
    const upload=await verifyUpload(v.uploadKey)
    fileId=upload.audioFileId;seconds=upload.durationSeconds
  }else{
    if(v.audioFileId===item.fileId)return {}
    const file=check(await c.from('audio_files').select('id,duration_seconds').eq('id',v.audioFileId!).maybeSingle<FileRow>())
    if(!file)throw new UserError(PICK_FILE)
    fileId=file.id;seconds=file.duration_seconds
  }
  const copied=item.hasDraft?undefined:await approvedTextFor(c,fileId,item.id)
  return {audio_file_id:fileId,duration_seconds:seconds,
    ...(copied?{transcript_draft_md:copied,transcript_status:'draft'}:{transcript_status:item.hasDraft?'draft':'none'}),
    ...(!item.isNew&&{transcript_approved_at:null,transcript_approved_by:null})}
}

type FileListRow={id:string;original_name:string;mime:string|null;bytes:number|null;duration_seconds:number;uploaded_by:string|null;
  uploader_name:string|null;created_at:string;used_in:{kind:'lesson'|'audio';id:string;title:string;status:ContentStatus;tier_id?:string;module_id?:string;category_id?:string}[]|null}
const toFile=(r:FileListRow):AudioFile=>({id:r.id,name:r.original_name,mime:r.mime,bytes:r.bytes,durationSeconds:r.duration_seconds,
  uploadedBy:r.uploader_name,createdAt:r.created_at,usedIn:(r.used_in??[]).map(u=>({kind:u.kind,id:u.id,title:u.title,status:u.status,
    ...(u.tier_id&&{tierId:u.tier_id}),...(u.module_id&&{moduleId:u.module_id}),...(u.category_id&&{categoryId:u.category_id})}))})
/** One keyset page of the library, newest first (public.admin_audio_files, 0016). `before` is the last file shown. */
export async function listAudioFiles(search:string,before:{at:string;id:string}|null,max:number):Promise<AudioFile[]>{
  const c=await db()
  return list<FileListRow>(await c.rpc('admin_audio_files',{search:search||null,before_at:before?.at??null,before_id:before?.id??null,max_rows:max})).map(toFile)
}
/** The files these ids name, for the lesson editor's audio card (no `usedIn`). */
export async function filesById(ids:string[]):Promise<AudioFile[]>{
  if(!ids.length)return []
  const c=await db()
  const rows=list<Cols<'audio_files','id'|'original_name'|'mime'|'bytes'|'duration_seconds'|'uploaded_by'|'created_at'>>(
    await c.from('audio_files').select('id,original_name,mime,bytes,duration_seconds,uploaded_by,created_at').in('id',ids))
  return rows.map(r=>({id:r.id,name:r.original_name,mime:r.mime,bytes:r.bytes,durationSeconds:r.duration_seconds,uploadedBy:null,createdAt:r.created_at,usedIn:[]}))
}

export const FILE_IN_USE='This file is still used by a lesson or a free audio. Remove it from them first.'
export const FILE_GONE='This audio file no longer exists.'
/** D54 — the owner deletes a file nothing uses: public.delete_audio_file (0017) checks the role and every reference and
 *  removes the row; then the object goes. A failed object delete is logged and leaves an orphan object, never a row
 *  pointing at nothing. */
export async function deleteAudioFile(id:string){
  const c=await db()
  const key=check(await c.rpc('delete_audio_file',{file:id}),{inUse:FILE_IN_USE,missing:FILE_GONE})
  try{await deleteObject(key)}catch(e){logError('audio-file-delete',e)}
}
/** One file for the free-audio editor's audio card, or null. */
export async function fileById(id:string):Promise<AudioFile|null>{
  return (await filesById([id]))[0]??null
}

// ---------- Courses ----------------------------------------------------------------------------------------------
/** D3, R-07 — no status here: a new module is a draft; the owner publishes it with setStatus. */
export async function saveModule(v:{id:string;tierId:string;title:string;description?:string;sortOrder:number}){
  const c=await db(),m:Meaning={missing:MISSING}
  const row=check(await c.from('course_modules').select('id,tier_id').eq('id',v.id).maybeSingle<Cols<'course_modules','id'|'tier_id'>>())
  const fields={title:v.title,description:v.description??'',sort_order:Math.round(v.sortOrder)}
  if(row){
    checkLive(true,{tierId:row.tier_id},{tierId:v.tierId},['tierId'])
    touched(check(await c.from('course_modules').update({...fields,tier_id:v.tierId}).eq('id',v.id).select('id'),m))
  }else check(await c.from('course_modules').insert({id:v.id,tier_id:v.tierId,...fields}),m)
}

export async function saveLesson(v:{id:string;tierId:string;moduleId:string;title:string;summary:string;sortOrder?:number;isPreview?:boolean;uploadKey?:string;audioFileId?:string|null;durationSeconds?:number}){
  const c=await db(),m:Meaning={duplicate:'Another lesson in this tier already uses this address.',missing:MISSING}
  const mod=check(await c.from('course_modules').select('id,tier_id').eq('id',v.moduleId).maybeSingle<Cols<'course_modules','id'|'tier_id'>>())
  if(!mod||mod.tier_id!==v.tierId)throw new UserError(MISSING)
  const row=check(await c.rpc('admin_lessons').select('id,status,tier_id,module_id,duration_seconds,audio_file_id,transcript_draft_md').eq('id',v.id)
    .maybeSingle<Cols<'lessons','id'|'status'|'tier_id'|'module_id'|'duration_seconds'|'audio_file_id'|'transcript_draft_md'>>())
  // Sprint 5.8, F-10, D54 — the live check runs before an upload is verified, so a refused role never consumes the
  // ticket. Sending the file a live lesson already has is not a change.
  if(row)checkLive(row.status==='published',{tierId:row.tier_id,moduleId:row.module_id,durationSeconds:row.duration_seconds,audioFileId:row.audio_file_id??undefined},
    {tierId:v.tierId,moduleId:v.moduleId,durationSeconds:v.durationSeconds,audioFileId:nextFile(row.audio_file_id,v.audioFileId),...(v.uploadKey&&{uploadKey:v.uploadKey})},
    ['tierId','moduleId','durationSeconds','audioFileId','uploadKey'])
  const audio=await audioChange(c,{id:v.id,fileId:row?.audio_file_id??null,hasDraft:!!row?.transcript_draft_md,isNew:!row},v)
  const fields={module_id:v.moduleId,tier_id:v.tierId,title:v.title,summary:v.summary,
    ...(v.sortOrder!==undefined&&{sort_order:Math.round(v.sortOrder)}),...(v.isPreview!==undefined&&{is_preview:v.isPreview}),
    ...(!('audio_file_id' in audio)&&v.durationSeconds!==undefined&&{duration_seconds:Math.round(v.durationSeconds)}),...audio}
  if(row)touched(check(await c.from('lessons').update(fields).eq('id',v.id).select('id'),m))
  // Sprint 4.5 R-01 — a new lesson's address is its id, unique within its tier.
  else check(await c.from('lessons').insert({id:v.id,slug:v.id,...fields}),m)
}

// ---------- Course screens (D54): each route reads what it shows ------------------------------------------------------
const LESSON_LITE='id,tier_id,module_id,title,status,duration_seconds,transcript_status,audio_file_id,sort_order,is_preview'
type LessonLiteRow=Cols<'lessons','id'|'tier_id'|'module_id'|'title'|'status'|'duration_seconds'|'transcript_status'|'audio_file_id'|'sort_order'|'is_preview'>
const toCourseLesson=(r:LessonLiteRow):CourseLesson=>({id:r.id,tierId:r.tier_id,moduleId:r.module_id,title:r.title,status:r.status,
  durationSeconds:r.duration_seconds,transcriptStatus:r.transcript_status,audioFileId:opt(r.audio_file_id),sortOrder:r.sort_order,isPreview:r.is_preview})
/** All tiers, labelled by their place in the order, with their active prices. Three rows (D54: no new tiers). */
async function tiersOf(c:Db):Promise<Tier[]>{
  const [tiers,prices]=await Promise.all([c.from('tiers').select(TIER).order('sort_order'),c.from('tier_prices').select('tier_id,unit_amount').eq('is_active',true)])
  const price=new Map(list<PriceRow>(prices).map(p=>[p.tier_id,p.unit_amount]))
  return list<TierRow>(tiers).map((t,i)=>toTier(t,i,price.get(t.id)))
}
/** /admin/courses: every tier with its modules and the outline of every lesson (no transcripts, no keys). */
export async function loadCourses():Promise<CourseOverview>{
  const c=await db()
  const [tiers,modules,lessons]=await Promise.all([tiersOf(c),c.from('course_modules').select(MODULE).order('sort_order'),c.rpc('admin_lessons').select(LESSON_LITE)])
  return {tiers,modules:list<ModuleRow>(modules).map(toModule),lessons:list<LessonLiteRow>(lessons).map(toCourseLesson)}
}
/** /admin/courses/[tier]: one tier, its modules and its lessons' outline. Null when there is no such tier. */
export async function loadTierCourse(tierId:string):Promise<TierCourse|null>{
  const c=await db()
  const [tiers,modules,lessons]=await Promise.all([tiersOf(c),c.from('course_modules').select(MODULE).eq('tier_id',tierId).order('sort_order'),
    c.rpc('admin_lessons').select(LESSON_LITE).eq('tier_id',tierId)])
  const tier=tiers.find(t=>t.id===tierId)
  return tier?{tier,modules:list<ModuleRow>(modules).map(toModule),lessons:list<LessonLiteRow>(lessons).map(toCourseLesson)}:null
}
/** /admin/courses/[tier]/[module]: the module, its tier's other modules (for moving between them), its lessons in full
 *  and the files they use. Null when there is no such module. */
export async function loadModuleCourse(moduleId:string):Promise<ModuleCourse|null>{
  const c=await db()
  const mod=check(await c.from('course_modules').select(MODULE).eq('id',moduleId).maybeSingle<ModuleRow>())
  if(!mod)return null
  const [tiers,modules,lessons]=await Promise.all([tiersOf(c),c.from('course_modules').select(MODULE).eq('tier_id',mod.tier_id).order('sort_order'),
    c.rpc('admin_lessons').eq('module_id',moduleId)])
  const tier=tiers.find(t=>t.id===mod.tier_id)
  if(!tier)return null
  const ls=list<LessonRow>(lessons).map(toLesson).sort((a,b)=>a.sortOrder-b.sortOrder)
  const files=await filesById([...new Set(ls.map(l=>l.audioFileId).filter((x):x is string=>!!x))])
  return {tier,module:toModule(mod),modules:list<ModuleRow>(modules).map(toModule),lessons:ls,files}
}

// ---------- Status (owner only; D3, R-07) ---------------------------------------------------------------------------
type Kind='lessons'|'audio'|'modules'|'categories'
const TABLE:Record<Kind,string>={lessons:'lessons',audio:'audio_tracks',modules:'course_modules',categories:'audio_categories'}
/** Which list an id belongs to. Ids are UUIDs, so at most one answers. */
async function kindOf(c:Db,id:string):Promise<Kind|null>{
  const kinds=Object.keys(TABLE) as Kind[]
  const found=await Promise.all(kinds.map(async k=>check(await c.from(TABLE[k]).select('id').eq('id',id).maybeSingle<IdRow>())))
  const i=found.findIndex(Boolean)
  return i<0?null:kinds[i]
}
export const PUBLISH_RULE='A lesson needs a title, audio and an approved transcript before it can be published.'
export const AUDIO_PUBLISH_RULE='This audio needs a title and an approved transcript before it can be published.'
export async function setStatus(id:string,next:ContentStatus){
  const c=await db(),kind=await kindOf(c,id)
  if(!kind)throw new UserError(MISSING)
  if(next==='published'&&(kind==='lessons'||kind==='audio')){
    const fn=kind==='lessons'?'admin_lessons':'admin_audio_tracks'
    // D54 — "has audio" is a library file.
    const row=check(await c.rpc(fn).select('title,transcript_status,audio_file_id').eq('id',id).maybeSingle<Cols<'lessons','title'|'transcript_status'|'audio_file_id'>>())
    if(!row)throw new UserError(MISSING)
    if(!row.title||!row.audio_file_id||row.transcript_status!=='approved')throw new UserError(kind==='lessons'?PUBLISH_RULE:AUDIO_PUBLISH_RULE)
  }
  touched(check(await c.from(TABLE[kind]).update({status:next}).eq('id',id).select('id')))
}

export const TIER_RULE='Set a price and publish at least one lesson before this tier can go live.'
/** PLAN.md 5.5a tier controls — Publish, Unpublish (back to draft) and Archive. Tiers are owner-only in RLS too. */
export async function setTierStatus(id:string,next:ContentStatus){
  const c=await db()
  const tier=check(await c.from('tiers').select('id,active_price_id').eq('id',id).maybeSingle<Cols<'tiers','id'|'active_price_id'>>())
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
    c.from('lessons').select('id,status').eq('id',id).maybeSingle<Cols<'lessons','id'|'status'>>(),
    c.from('audio_tracks').select('id,status').eq('id',id).maybeSingle<Cols<'audio_tracks','id'|'status'>>(),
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
  const rows=list<Cols<'lessons','id'|'updated_at'>>(await c.from(item.table).update({transcript_draft_md:md,transcript_status:'draft'})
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

/** Sprint 5.9a - the owner throws away a pending draft at `version`. The approved text does not change; the draft
 *  disappears and the status is approved only when approved text exists for the current audio. */
export async function discardTranscript(id:string,version:string|undefined){
  if(!version)throw new UserError(RELOAD)
  const c=await db(),item=await transcriptItem(c,id)
  const next=check(await c.rpc('discard_transcript',{kind:item.kind,item:id,version}),
    {stale:STALE_TRANSCRIPT})
  return next as string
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

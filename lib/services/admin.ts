import 'server-only'
import {store,result,guard,log,identity,session,isOwner,actor,coachingDefaults} from './store'
import {UserError,forbidden} from './errors'
import {checkFields,checkLive,valid} from './fields'
import {adminArgs as args,type AudioInput,type CategoryInput,type LessonInput,type ModuleInput,type TierInput} from '../schemas/admin'
import {canChangeLiveTranscript} from '../permissions'
import {validateUpload,type UploadFile} from '../upload'
import {decodeTranscript,transcriptFileProblem,transcriptTextProblem} from '../transcript'
import {mocksOn} from '../runtime-target'
import * as content from '../backend/content'
import * as uploads from '../backend/uploads'
import * as people from '../backend/people'
import * as settings from '../backend/settings'
import * as inbox from '../backend/messages'
import {pageActivity,mockReader,decodeCursor,type ActivityFilters,type ActivityPage} from '../activity-page'
import {AUDIO_PAGE,BAD_FILE_CURSOR,decodeFileCursor,pageOf,type CourseOverview,type ModuleCourse,type TierCourse} from '../course-admin'
import type {ActivityEntry,AudioCategory,AudioFile,AudioFilePage,AudioItem,CoachingSettings,ContactMessage,ContentStatus,CourseModule,Lesson,MemberProfile,Tier} from '../types'
// Order in every action: role (guard) → owner-only fields (checkFields) → shape (valid) → write named fields only.
// PLAN.md Sprint 5.5a (D6, D37, D42) — with mocks off every action here is `live`: the same checks run, then the write
// goes to lib/backend/* through the signed-in user's client, where RLS and the guard triggers check it again. With mocks
// on (tests, review) the in-memory store below is unchanged. Site copy is lib/services/copy.ts (5.5b).
const MISSING='Nothing here yet.'
const TRANSCRIPT_EMPTY='Add the transcript text before approving.'
const TRANSCRIPT_FILE_ERROR='Choose a .txt or .md file.'
const LIVE={live:true}
const live=()=>!mocksOn()
const item=(id:string):AudioItem|Lesson|undefined=>store.audio.find(a=>a.id===id)||store.lessons.find(l=>l.id===id)
/** F-02 — the transcript of live audio or a live lesson is public text, so changing it is a kind of publishing. */
function guardTranscript(id:string){const a=item(id);if(a?.status==='published'&&!canChangeLiveTranscript(identity()))throw forbidden(['transcript'],'Only the owner can change the transcript of live content.');return a}

export type Workspace={
  audio:AudioItem[];categories:AudioCategory[];tiers:Tier[];modules:CourseModule[];lessons:Lesson[];people:MemberProfile[]
  access:Record<string,string[]>;progress:Record<string,number>;settings:Record<string,string>
  coaching:CoachingSettings;messages:ContactMessage[];activity:ActivityEntry[];me:string
}
/** Content ids → titles and people ids → names, to put the activity log into words. */
const labels=(c:{audio:{id:string;title:string}[];categories:{id:string;title:string}[];tiers:{id:string;label:string}[];modules:{id:string;title:string}[];lessons:{id:string;title:string}[]},ps:MemberProfile[])=>({
  titles:new Map<string,string>([...c.audio,...c.categories,...c.modules,...c.lessons].map(x=>[x.id,x.title] as [string,string]).concat(c.tiers.map(t=>[t.id,t.label]))),
  names:new Map(ps.map(p=>[p.id,p.name||p.email])),
})
/** D54 — the admin areas that read the content lists from the workspace. Courses reads per route (getCourses,
 *  getCourseTier, getCourseModule); the other areas show no content, so with mocks off they don't load it. */
const CONTENT_AREAS=['','audio','transcripts','tiers','members']
const NO_CONTENT={audio:[],categories:[],tiers:[],modules:[],lessons:[]}
async function liveWorkspace(area:string):Promise<Workspace>{
  const owner=isOwner(),withContent=CONTENT_AREAS.includes(area)
  const [c,ps,access,progress,siteSettings,coaching,messages]=await Promise.all([withContent?content.loadContent():NO_CONTENT,people.loadPeople(),people.loadAccess(),
    owner?people.loadProgress():{},owner?settings.loadSiteSettings():{},settings.loadCoaching(coachingDefaults()),inbox.loadMessages()])
  const {titles,names}=labels(c,ps)
  // The dashboard's recent list; Admin → Activity pages through the log with listActivity.
  const activity=owner&&area===''?await people.loadActivity(titles,names,{max:10}):[]
  return {...c,people:ps.filter(p=>owner||p.role==='member'),access,progress,settings:siteSettings,coaching,messages,activity,me:actor()?.member.name||''}
}
/** `area` is the admin area being shown ('' = the dashboard); with mocks off it decides whether content is read. */
export const getWorkspace=(area='')=>result(async():Promise<Workspace>=>{
  guard();const [a]=valid(args.getWorkspace,[area])
  if(live())return liveWorkspace(a)
  const owner=isOwner()
  return {audio:store.audio,categories:store.categories,tiers:store.tiers,modules:store.modules,lessons:store.lessons,people:store.people.filter(p=>owner||p.role==='member'),access:{...store.access},progress:{...store.progress},settings:owner?store.settings:{},coaching:store.coaching,messages:store.messages,activity:owner?store.activity:store.activity.filter(a=>!['Price','Access','Team'].includes(a.action)),me:session()?.name||''}
},LIVE)
// Sprint 5.8 (F-10) — with mocks off the server issues a single-use ticket and returns its one presigned PUT.
// D6 — receives the file's name/type/size only; the bytes go straight to R2, never through this action.
// Mock mode keeps the empty URL, so the demo's simulated progress still runs.
export const requestUpload=(file:UploadFile)=>result(async()=>{
  guard();const [f]=valid(args.requestUpload,[file]);const error=validateUpload(f);if(error)throw new UserError(error)
  if(live())return uploads.createTicket(f)
  return {uploadUrl:'',key:crypto.randomUUID() as string,size:f.size}
},LIVE)
// Sprint 5.8 — server-only: claim the ticket, HEAD the stored object, sniff its real type and probe its duration.
// Transcription is Sprint 5.9b; until then the new item is simply "No transcript yet".
export const confirmUpload=(key:string,meta:{title:string;categoryId:string;durationSeconds?:number})=>result(async()=>{
  guard();checkFields('saveAudio',Object.fromEntries(Object.entries(meta??{}).filter(([k])=>k!=='durationSeconds')))
  const [id,m]=valid(args.confirmUpload,[key,meta])
  if(live()){
    const upload=await uploads.verifyUpload(id)
    await content.addAudioFromUpload(id,{title:m.title,categoryId:m.categoryId,upload})
    return id
  }
  if(item(id))throw new UserError(MISSING)
  // The chosen category must exist here too; the live path checks it against the database in addAudioFromUpload.
  if(!store.categories.some(c=>c.id===m.categoryId))throw new UserError('Choose a category for this audio.')
  const a:AudioItem={id,slug:id,categoryId:m.categoryId,title:m.title,description:'[Short description — client]',durationSeconds:Math.max(0,Math.round(m.durationSeconds||0)),status:'draft',transcriptStatus:'none',sortOrder:store.audio.length,audioFileId:id}
  store.audioFiles.push({id,name:m.title,mime:'audio/mpeg',bytes:null,durationSeconds:a.durationSeconds,uploadedBy:session()?.name??null,createdAt:new Date().toISOString(),usedIn:[]})
  store.audio.push(a);log('Uploaded',a.title);return a.id
},LIVE)
// Publish state is never changed here (D3). F-03 — covers are not part of this save: images change only through media.ts.
export const saveAudio=(id:string,input:AudioInput)=>result(async()=>{
  guard();checkFields('saveAudio',input)
  const [audioId,v]=valid(args.saveAudio,[id,input])
  if(live())return content.saveAudio(audioId,v)
  const a=store.audio.find(a=>a.id===audioId);if(!a)throw new UserError('No audio yet. Upload your first audio to get started.')
  if(v.categoryId!==undefined&&!store.categories.some(c=>c.id===v.categoryId))throw new UserError(MISSING)
  checkLive(a.status==='published',a,{categoryId:v.categoryId,audioFileId:v.audioFileId===null?(a.audioFileId?'':undefined):v.audioFileId,uploadKey:v.uploadKey},['categoryId','audioFileId','uploadKey'])
  const {title,description,categoryId,coverAlt}=v
  Object.assign(a,Object.fromEntries(Object.entries({title,description,categoryId,coverAlt}).filter(([,x])=>x!==undefined)))
  mockAttach(a,v);log('Saved',a.title)
},LIVE)
// D3, R-07 — no status in a save: a new category is a draft; the owner publishes it with setStatus.
export const saveCategory=(input:CategoryInput)=>result(async()=>{
  guard();checkFields('saveCategory',input)
  const [v]=valid(args.saveCategory,[input]),{id,title,slug,description,sortOrder}=v
  if(live())return content.saveCategory(v)
  const c=store.categories.find(c=>c.id===id)
  if(store.categories.some(x=>x.slug===slug&&x.id!==id))throw new UserError('Another category already uses this address.')
  if(c){checkLive(true,c,{slug},['slug']);Object.assign(c,{title,slug,description,sortOrder})}
  else store.categories.push({id,title,slug,description,sortOrder,status:'draft'})
  log('Saved',title)
},LIVE)
// D3, R-07 — no status in a save: a new module is a draft; the owner publishes it with setStatus.
export const saveModule=(input:ModuleInput)=>result(async()=>{
  guard();checkFields('saveModule',input)
  const [v]=valid(args.saveModule,[input]),{id,tierId,title,description,sortOrder}=v
  if(live())return content.saveModule(v)
  const m=store.modules.find(x=>x.id===id)
  if(!store.tiers.some(t=>t.id===tierId))throw new UserError(MISSING)
  if(m){checkLive(true,m,{tierId},['tierId']);Object.assign(m,{tierId,title,description,sortOrder})}
  else store.modules.push({id,tierId,title,description,sortOrder,status:'draft'})
  log('Saved',title)
},LIVE)
// Existing publish state is preserved, new lessons start as draft (D3). The transcript status is decided here: a new
// audio file restarts it, nothing the client sends can set it. The old approved text stays live until a new one is
// approved; `setStatus` won't publish while the status isn't `approved`.
export const saveLesson=(input:LessonInput)=>result(async()=>{
  guard();checkFields('saveLesson',input)
  const [v]=valid(args.saveLesson,[input]),{id,tierId,moduleId,title,summary,sortOrder,isPreview,uploadKey,durationSeconds}=v
  if(live())return content.saveLesson(v)
  const l=store.lessons.find(x=>x.id===id)
  if(!store.modules.some(m=>m.id===moduleId&&m.tierId===tierId)||!l&&item(id))throw new UserError(MISSING)
  // Sprint 4.5 R-01 — the public address is tier + slug, so a slug is unique within its tier. A new lesson's slug is its id.
  const slug=l?.slug??id
  if(store.lessons.some(x=>x.id!==id&&x.tierId===tierId&&x.slug===slug))throw new UserError('Another lesson in this tier already uses this address.')
  const audioFileId=v.audioFileId===null?(l?.audioFileId?'':undefined):v.audioFileId
  if(l){
    checkLive(l.status==='published',l,{tierId,moduleId,uploadKey,audioFileId,durationSeconds},['tierId','moduleId','uploadKey','audioFileId','durationSeconds'])
    Object.assign(l,{tierId,moduleId,title,summary,...(sortOrder!==undefined&&{sortOrder}),...(isPreview!==undefined&&{isPreview}),...(durationSeconds!==undefined&&{durationSeconds})})
    mockAttach(l,v)
  }else{
    const n:Lesson={id,slug:id,tierId,moduleId,title,summary,durationSeconds:durationSeconds??0,isPreview:isPreview??false,transcriptStatus:'none',status:'draft',sortOrder:sortOrder??store.lessons.length}
    mockAttach(n,v,true);store.lessons.push(n)
  }
  log('Saved',title)
},LIVE)
/** The mock of lib/backend/content.ts audioChange (D54): a new upload becomes a library file; a picked file must exist;
 *  its duration is copied; the approval stamp goes (D47); another item's approved text becomes this item's draft. */
function mockAttach(x:Lesson|AudioItem,v:{uploadKey?:string;audioFileId?:string|null;durationSeconds?:number},isNew=false){
  if(v.uploadKey&&v.audioFileId!==undefined)throw new UserError('Choose one audio file: upload a new one or pick one from the list.')
  let file:AudioFile|undefined
  if(v.audioFileId===null){
    if(!x.audioFileId)return
    delete x.audioFileId;x.durationSeconds=0
  }else if(v.uploadKey){
    file={id:v.uploadKey,name:'[Uploaded audio].mp3',mime:'audio/mpeg',bytes:null,durationSeconds:Math.max(0,Math.round(v.durationSeconds??0)),uploadedBy:session()?.name??null,createdAt:new Date().toISOString(),usedIn:[]}
    store.audioFiles.push(file)
  }else if(v.audioFileId!==undefined){
    if(v.audioFileId===x.audioFileId)return
    file=store.audioFiles.find(f=>f.id===v.audioFileId)
    if(!file)throw new UserError(content.PICK_FILE)
  }else return
  if(file){x.audioFileId=file.id;x.durationSeconds=file.durationSeconds}
  const hasDraft=x.transcriptDraftMd!=null
  const copied=file&&!hasDraft?[...store.lessons,...store.audio].find(o=>o.id!==x.id&&o.audioFileId===file.id&&o.transcriptStatus==='approved'&&o.transcriptMd?.trim())?.transcriptMd:undefined
  if(copied){x.transcriptDraftMd=copied;x.transcriptStatus='draft'}else x.transcriptStatus=hasDraft?'draft':'none'
  if(!isNew&&'moduleId' in x&&x.transcriptMd!=null)x.transcriptReplaced=true
}
/** D3, R-07 — the owner's status action for audio, lessons, modules and categories. Audio and lessons need a title and an
 *  approved transcript before they go live. The database refuses anyone else (guard_content, 0004). */
export const setStatus=(id:string,status:ContentStatus)=>result(async()=>{
  guard(true);const [itemId,next]=valid(args.setStatus,[id,status])
  if(live())return content.setStatus(itemId,next)
  const a=item(itemId)
  if(a){
    if(next==='published'){
      const lesson='moduleId' in a
      if(!a.title||a.transcriptStatus!=='approved'||!a.audioFileId)
        throw new UserError(lesson?content.PUBLISH_RULE:content.AUDIO_PUBLISH_RULE)
    }
    a.status=next;log(next,a.title);return
  }
  const other=store.modules.find(m=>m.id===itemId)??store.categories.find(c=>c.id===itemId)
  if(!other)throw new UserError(MISSING)
  other.status=next;log(next,other.title)
},LIVE)
/** PLAN.md 5.5a tier controls — owner only: Publish (needs a price and a published lesson), Unpublish, Archive. A member
 *  who owns an archived tier keeps it (D26, lib/services/visibility.ts). */
export const setTierStatus=(id:string,status:ContentStatus)=>result(async()=>{
  guard(true);const [tierId,next]=valid(args.setTierStatus,[id,status])
  if(live())return content.setTierStatus(tierId,next)
  const t=store.tiers.find(t=>t.id===tierId)
  if(!t)throw new UserError(MISSING)
  if(next==='published'&&(t.pricePence===null||!store.lessons.some(l=>l.tierId===t.id&&l.status==='published')))throw new UserError(content.TIER_RULE)
  t.status=next;log(next,t.label)
},LIVE)
// Sprint 5.8 — the row goes first (RLS decides), then its R2 object is deleted best-effort.
export const removeAudio=(id:string)=>result(async()=>{guard(true);const [audioId]=valid(args.removeAudio,[id]);if(live())return content.removeAudio(audioId);store.audio=store.audio.filter(a=>a.id!==audioId);log('Delete permanently',audioId)},LIVE)
/** Saves draft text without publishing it; the approved text stays live (F-02). Mocks off it saves only over `version`
 *  (D43: a draft changed since is refused, RT409's message) and returns the new version, which the next save or the
 *  approval needs (R-05). */
export const saveTranscript=(id:string,md:string,version?:string)=>result(async():Promise<string|undefined>=>{
  guard();const [itemId,text,v]=valid(args.saveTranscript,[id,md,version])
  const problem=transcriptTextProblem(text);if(problem)throw new UserError(problem)
  if(live())return content.saveTranscript(itemId,text,v)
  const a=guardTranscript(itemId);if(a){a.transcriptDraftMd=text;a.transcriptStatus='draft'}log('Save draft',itemId);return undefined
},LIVE)
/** Sprint 5.9a - read a `.txt`/`.md` upload as strict UTF-8 text. The browser cannot be trusted to decode it, so
 *  the bytes are checked here before the text reaches the editor. */
export const readTranscriptFile=(form:FormData)=>result(async():Promise<string>=>{
  guard();const [data]=valid(args.readTranscriptFile,[form])
  const file=data.get('file') as {name?:string;size?:number;arrayBuffer?:()=>Promise<ArrayBuffer>}|null
  if(!file||typeof file.arrayBuffer!=='function')throw new UserError(TRANSCRIPT_FILE_ERROR)
  const problem=transcriptFileProblem(file);if(problem)throw new UserError(problem)
  const decoded=decodeTranscript(new Uint8Array(await file.arrayBuffer()))
  if('error' in decoded)throw new UserError(decoded.error)
  return decoded.text
},LIVE)
/** R-05 — mocks off, the STORED draft is approved at `version` (as loaded, or as returned by saveTranscript), and a draft
 *  that changed since is refused; `md` is not used. The mock keeps approving `md`. Owner, or assistant where F-02 allows. */
export const approveTranscript=(id:string,md:string,version?:string)=>result(async()=>{
  guard();const [itemId,text,v]=valid(args.approveTranscript,[id,md,version])
  if(!text.trim())throw new UserError(TRANSCRIPT_EMPTY)
  if(live())return content.approveTranscript(itemId,v)
  const a=guardTranscript(itemId);if(a){a.transcriptMd=text;delete a.transcriptDraftMd;a.transcriptStatus='approved';if('transcriptReplaced' in a)delete a.transcriptReplaced}log('approved a transcript',itemId)
},LIVE)
/** Sprint 5.9a - owner only: throw away a pending draft without touching the approved text. The version is the one the
 *  screen loaded, so a stale screen cannot discard someone else's newer draft. */
export const discardTranscript=(id:string,version?:string)=>result(async()=>{
  guard(true);const [itemId,v]=valid(args.discardTranscript,[id,version])
  if(live())return content.discardTranscript(itemId,v)
  const a=guardTranscript(itemId);if(!a)throw new UserError(MISSING)
  if(a.transcriptDraftMd==null)throw new UserError('There is no draft to discard.')
  delete a.transcriptDraftMd
  // D47: approved text survives a replaced file (D24) but is not approved for the new audio.
  a.transcriptStatus=a.transcriptMd?.trim()&&!('transcriptReplaced' in a&&a.transcriptReplaced)?'approved':'none'
  log('Discarded a transcript draft',itemId)
  return undefined
},LIVE)
// TODO(backend): transcription provider — create a new review-only draft (5.9b).
export const regenerateTranscript=(id:string)=>result(()=>{guard();const [itemId]=valid(args.regenerateTranscript,[id]);if(live())throw new UserError('Automatic transcripts aren\'t switched on yet. Type or paste the transcript and save it as a draft.');const a=guardTranscript(itemId);if(a){a.transcriptStatus='processing';setTimeout(()=>{if(a.transcriptStatus==='processing')a.transcriptStatus='draft'},1200)}log('Regenerate',itemId)},LIVE)
// Stores pence, leaving past purchase amounts unchanged (the old price row stays, inactive). Stripe prices: 5.11.
export const setTierPrice=(tierId:string,pricePence:number|null,fields:TierInput={})=>result(async()=>{guard(true);const [id,price,f]=valid(args.setTierPrice,[tierId,pricePence,fields]);if(price!==null&&(!Number.isSafeInteger(price)||price<1))throw new UserError('Set a price and publish at least one lesson before this tier can go live.');if(live())return content.setTierPrice(id,price,f);const t=store.tiers.find(t=>t.id===id);if(!t)throw new UserError(MISSING);const {name=t.name,tagline=t.tagline,descriptionMd=t.descriptionMd}=f;Object.assign(t,{name,tagline,descriptionMd,pricePence:price});log('Price',t.label)},LIVE)
// An audited manual grant (entitlements, owner only in RLS).
export const grantAccess=(memberId:string,tierId:string)=>result(async()=>{guard(true);const [m,t]=valid(args.grantAccess,[memberId,tierId]);if(live())return people.grantAccess(m,t);store.access[m]=Array.from(new Set([...(store.access[m]||[]),t]));log('Access',t)},LIVE)
// Revokes access without removing purchase history.
export const removeAccess=(memberId:string,tierId:string)=>result(async()=>{guard(true);const [m,t]=valid(args.removeAccess,[memberId,tierId]);if(live())return people.removeAccess(m,t);store.access[m]=(store.access[m]||[]).filter(x=>x!==t);log('Access',t)},LIVE)
export const listMembers=(query:string)=>result(async()=>{guard();const [q]=valid(args.listMembers,[query]);if(live())return people.searchMembers(q);return store.people.filter(p=>p.role==='member'&&(p.name+p.email).toLowerCase().includes(q.toLowerCase()))},LIVE)
/** D42 — mocks off, the person must already have an account (signed up on the website); they become an assistant.
 *  No invitation email yet: sending one needs the service role (D37). */
export const inviteAssistant=(name:string,email:string)=>result(async()=>{guard(true);const [n,e]=valid(args.inviteAssistant,[name,email]);if(live())return people.addAssistant(e);if(store.people.some(p=>p.email===e))throw new UserError('Email');store.people.push({id:crypto.randomUUID(),name:n,email:e,role:'assistant',joinedAt:new Date().toISOString().slice(0,10)});log('Team',n)},LIVE)
/** F-15 — demotes to member and ends their sessions (mocks off: public.remove_staff). Never yourself, never the last owner. */
export const removeStaff=(id:string)=>result(async()=>{
  guard(true);const [target]=valid(args.removeStaff,[id])
  if(live())return people.removeStaff(target)
  if(target===identity())throw new UserError(people.NOT_YOURSELF)
  const p=store.people.find(p=>p.id===target&&(p.role==='assistant'||p.role==='owner'))
  if(!p)throw new UserError(MISSING)
  if(p.role==='owner'&&store.people.filter(x=>x.role==='owner').length<=1)throw new UserError(people.LAST_OWNER)
  p.role='member';log('Team',target)
},LIVE)
/** Owner only. One keyset page of Admin → Activity (lib/activity-page.ts): 25 rows, newest first, and the cursor for
 *  the next page (null at the end). Mocks off: public.admin_activity_page (0015; ids, actions, tables, times, no
 *  personal data), put into words here. */
export const listActivity=(filters:ActivityFilters&{cursor?:string}={})=>result(async():Promise<ActivityPage>=>{
  guard(true);const [{cursor,...f}]=valid(args.listActivity,[filters])
  if(cursor&&!decodeCursor(cursor))throw new UserError(people.BAD_CURSOR)
  if(!live())return pageActivity(mockReader(store.activity),f,cursor??null)
  const [c,ps]=await Promise.all([content.loadContent(),people.loadPeople()]),{titles,names}=labels(c,ps)
  return pageActivity((before,max)=>people.loadActivity(titles,names,{max,before}),f,cursor??null)
},LIVE)
// ---------- Courses (D54): each screen reads what it shows ----------------------------------------------------------
const lite=(l:Lesson)=>({id:l.id,tierId:l.tierId,moduleId:l.moduleId,title:l.title,status:l.status,durationSeconds:l.durationSeconds,transcriptStatus:l.transcriptStatus,audioFileId:l.audioFileId,sortOrder:l.sortOrder,isPreview:l.isPreview})
const byOrder=<T extends {sortOrder:number}>(xs:T[])=>[...xs].sort((a,b)=>a.sortOrder-b.sortOrder)
/** /admin/courses — every tier, its modules and its lessons' outline. Staff. */
export const getCourses=()=>result(async():Promise<CourseOverview>=>{
  guard()
  if(live())return content.loadCourses()
  return {tiers:store.tiers.map(t=>({...t})),modules:byOrder(store.modules),lessons:byOrder(store.lessons).map(lite)}
},LIVE)
/** /admin/courses/[tier] — one tier. "Nothing here yet." when there is no such tier. Staff. */
export const getCourseTier=(tierId:string)=>result(async():Promise<TierCourse>=>{
  guard();const [id]=valid(args.getCourseTier,[tierId])
  const found=live()?await content.loadTierCourse(id):((t?:Tier)=>t?{tier:{...t},modules:byOrder(store.modules.filter(m=>m.tierId===t.id)),lessons:byOrder(store.lessons.filter(l=>l.tierId===t.id)).map(lite)}:null)(store.tiers.find(t=>t.id===id))
  if(!found)throw new UserError(MISSING)
  return found
},LIVE)
/** /admin/courses/[tier]/[module] — one module with its lessons and their files. Staff. */
export const getCourseModule=(moduleId:string)=>result(async():Promise<ModuleCourse>=>{
  guard();const [id]=valid(args.getCourseModule,[moduleId])
  if(live()){const found=await content.loadModuleCourse(id);if(!found)throw new UserError(MISSING);return found}
  const m=store.modules.find(x=>x.id===id),tier=m&&store.tiers.find(t=>t.id===m.tierId)
  if(!m||!tier)throw new UserError(MISSING)
  const lessons=byOrder(store.lessons.filter(l=>l.moduleId===id)).map(l=>({...l})),ids=new Set(lessons.map(l=>l.audioFileId))
  return {tier:{...tier},module:{...m},modules:byOrder(store.modules.filter(x=>x.tierId===tier.id)),lessons,files:store.audioFiles.filter(f=>ids.has(f.id)).map(f=>({...f,usedIn:[]}))}
},LIVE)
/** D54 — the audio picker: one keyset page of the library, newest first, with the items using each file. `search` is
 *  plain text matched against file names and item titles. Staff. Mocks off: public.admin_audio_files (0016). */
export const listAudioFiles=(query:{search?:string;cursor?:string}={})=>result(async():Promise<AudioFilePage>=>{
  guard();const [{search='',cursor}]=valid(args.listAudioFiles,[query])
  const before=cursor?decodeFileCursor(cursor):null
  if(cursor&&!before)throw new UserError(BAD_FILE_CURSOR)
  const q=search.trim()
  if(live())return pageOf(await content.listAudioFiles(q,before,AUDIO_PAGE+1))
  const uses=(f:AudioFile)=>[...store.lessons.filter(l=>l.audioFileId===f.id).map(l=>({kind:'lesson' as const,id:l.id,title:l.title,status:l.status,tierId:l.tierId,moduleId:l.moduleId})),
    ...store.audio.filter(a=>a.audioFileId===f.id).map(a=>({kind:'audio' as const,id:a.id,title:a.title,status:a.status,categoryId:a.categoryId}))].sort((a,b)=>a.title.localeCompare(b.title))
  const needle=q.toLowerCase(),key=(f:{createdAt:string;id:string})=>[f.createdAt,f.id] as const
  const rows=store.audioFiles.map(f=>({...f,usedIn:uses(f)}))
    .filter(f=>!needle||f.name.toLowerCase().includes(needle)||f.usedIn.some(u=>u.title.toLowerCase().includes(needle)))
    .sort((a,b)=>a.createdAt===b.createdAt?b.id.localeCompare(a.id):b.createdAt.localeCompare(a.createdAt))
    .filter(f=>!before||(([at,id])=>at<before.at||at===before.at&&id<before.id)(key(f)))
  return pageOf(rows.slice(0,AUDIO_PAGE+1))
},LIVE)
/** D54 — one library file, for the free-audio editor's audio card; null when it is gone. Staff. */
export const getAudioFile=(fileId:string)=>result(async():Promise<AudioFile|null>=>{
  guard();const [id]=valid(args.getAudioFile,[fileId])
  if(live())return content.fileById(id)
  const f=store.audioFiles.find(x=>x.id===id)
  return f?{...f,usedIn:[]}:null
},LIVE)
/** D54 — the owner deletes a library file no lesson or track uses (no automatic sweep). Mocks off the database checks
 *  the role and the references (public.delete_audio_file, 0017), then the R2 object goes. */
export const deleteAudioFile=(fileId:string)=>result(async()=>{
  guard(true);const [id]=valid(args.deleteAudioFile,[fileId])
  if(live())return content.deleteAudioFile(id)
  const f=store.audioFiles.find(x=>x.id===id)
  if(!f)throw new UserError(content.FILE_GONE)
  if(store.lessons.some(l=>l.audioFileId===id)||store.audio.some(a=>a.audioFileId===id))throw new UserError(content.FILE_IN_USE)
  store.audioFiles=store.audioFiles.filter(x=>x.id!==id);log('Deleted file',f.name)
},LIVE)
// Role-safe dashboard metrics: purchases for the owner only.
export const getDashboardStats=()=>result(async()=>{
  guard()
  if(live()){
    const owner=isOwner()
    const [members,unread,reviews,sales]=await Promise.all([people.countMembers(),inbox.countNewMessages(),content.transcriptsToReview(),owner?people.countPurchases(30):0])
    return {Members:members,'New messages':unread,...(owner?{'Tier purchases (30 days)':sales}:{}),'Free audio plays (30 days)':0,'Transcripts to review':reviews}
  }
  return {Members:store.people.filter(p=>p.role==='member').length,'New messages':store.messages.filter(m=>m.status==='new').length,...(isOwner()?{'Tier purchases (30 days)':1}:{}),'Free audio plays (30 days)':0,'Transcripts to review':store.audio.filter(a=>a.transcriptStatus==='draft').length}
},LIVE)
// TODO(backend): Sprint 5.5b — site copy (D39). Stays on the mock until then: with mocks off it refuses (not live).
/** R-04 — merges: the fields sent replace those fields only, never the others. */
export const saveSiteSettings=(input:Record<string,string>)=>result(async()=>{guard(true);const [v]=valid(args.saveSiteSettings,[input]);if(live())return settings.saveSiteSettings(v);store.settings={...store.settings,...Object.fromEntries(Object.entries(v).filter(([,x])=>x!==undefined))};log('Saved','Site settings')},LIVE)
/** One transaction mocks off (public.reorder_content): modules within a tier, lessons within a module, audio as one list. */
export const reorder=(kind:'audio'|'modules'|'lessons',from:string,to:string)=>result(async()=>{guard();const [k,a0,b0]=valid(args.reorder,[kind,from,to]);if(live())return content.reorder(k,a0,b0);const rows=store[k] as {id:string;sortOrder:number}[];const a=rows.findIndex(x=>x.id===a0),b=rows.findIndex(x=>x.id===b0);if(a<0||b<0)return;rows.splice(b,0,...rows.splice(a,1));rows.forEach((r,i)=>r.sortOrder=i);log('Order',a0)},LIVE)

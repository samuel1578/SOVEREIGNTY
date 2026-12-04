import 'server-only'
import {store,result,guard,log,identity,session,isOwner} from './store'
import {UserError,forbidden} from './errors'
import {checkFields,checkLive,valid} from './fields'
import {adminArgs as args,type AudioInput,type CategoryInput,type LessonInput,type ModuleInput,type TierInput} from '../schemas/admin'
import {canChangeLiveTranscript} from '../permissions'
import {pages} from '../editorial'
import {validateUpload,type UploadFile} from '../upload'
import type {AudioItem,ContentStatus,Lesson} from '../types'
import type {PageCopy} from './pages'
// Order in every action: role (guard) → owner-only fields (checkFields) → shape (valid) → write named fields only.
const MISSING='Nothing here yet.'
const item=(id:string):AudioItem|Lesson|undefined=>store.audio.find(a=>a.id===id)||store.lessons.find(l=>l.id===id)
/** F-02 — the transcript of live audio or a live lesson is public text, so changing it is a kind of publishing. */
function guardTranscript(id:string){const a=item(id);if(a?.status==='published'&&!canChangeLiveTranscript(identity()))throw forbidden(['transcript'],'Only the owner can change the transcript of live content.');return a}

// TODO(backend): Supabase — restrict each query to the staff role and verified MFA session.
export const getWorkspace=()=>result(()=>{guard();const owner=isOwner();return {audio:store.audio,categories:store.categories,tiers:store.tiers,modules:store.modules,lessons:store.lessons,people:store.people.filter(p=>owner||p.role==='member'),access:store.access,progress:store.progress,pages:owner?store.pages:{} as typeof store.pages,settings:owner?store.settings:{},coaching:store.coaching,messages:store.messages,activity:owner?store.activity:store.activity.filter(a=>!['Price','Access','Team'].includes(a.action)),me:session()?.name||''}})
// TODO(backend): R2 — issue scoped single-use upload URLs after file validation (`POST /api/uploads/presign`).
// D6 — receives the file's name/type/size only; bytes go straight to R2, never through this action.
export const requestUpload=(file:UploadFile)=>result(()=>{guard();const [f]=valid(args.requestUpload,[file]);const error=validateUpload(f);if(error)throw new UserError(error);return {uploadUrl:'',key:crypto.randomUUID() as string}})
// TODO(backend): server-only — verify the uploaded object (HEAD), read its duration and queue transcription.
export const confirmUpload=(key:string,meta:{title:string;durationSeconds?:number})=>result(()=>{
  guard();checkFields('saveAudio',Object.fromEntries(Object.entries(meta??{}).filter(([k])=>k!=='durationSeconds')))
  const [id,m]=valid(args.confirmUpload,[key,meta])
  if(item(id))throw new UserError(MISSING)
  const a:AudioItem={id,slug:id,categoryId:store.categories[0].id,title:m.title,description:'[Short description — client]',durationSeconds:Math.max(0,Math.round(m.durationSeconds||0)),status:'draft',transcriptStatus:'processing',sortOrder:store.audio.length}
  store.audio.push(a);log('Uploaded',a.title);return a.id
})
// TODO(backend): Supabase — update editable fields only; publish state is never changed here (D3).
// F-03 — covers are not part of this save: images change only through lib/services/media.ts.
export const saveAudio=(id:string,input:AudioInput)=>result(()=>{
  guard();checkFields('saveAudio',input)
  const [audioId,v]=valid(args.saveAudio,[id,input])
  const a=store.audio.find(a=>a.id===audioId);if(!a)throw new UserError('No audio yet. Upload your first audio to get started.')
  if(v.categoryId!==undefined&&!store.categories.some(c=>c.id===v.categoryId))throw new UserError(MISSING)
  checkLive(a.status==='published',a,v,['categoryId'])
  const {title,description,categoryId,coverAlt}=v
  Object.assign(a,Object.fromEntries(Object.entries({title,description,categoryId,coverAlt}).filter(([,x])=>x!==undefined)));log('Saved',a.title)
})
// TODO(backend): Supabase — create and order categories. A new category is a draft unless the owner says otherwise.
export const saveCategory=(input:CategoryInput)=>result(()=>{
  guard();checkFields('saveCategory',input)
  const [{id,title,slug,description,sortOrder,status}]=valid(args.saveCategory,[input]),c=store.categories.find(c=>c.id===id)
  if(store.categories.some(x=>x.slug===slug&&x.id!==id))throw new UserError('Another category already uses this address.')
  if(c){checkLive(true,c,{slug},['slug']);Object.assign(c,{title,slug,description,sortOrder,...(status&&{status})})}
  else store.categories.push({id,title,slug,description,sortOrder,status:status??'draft'})
  log('Saved',title)
})
// TODO(backend): Supabase — create and order course modules.
export const saveModule=(input:ModuleInput)=>result(()=>{
  guard();checkFields('saveModule',input)
  const [{id,tierId,title,description,sortOrder,status}]=valid(args.saveModule,[input]),m=store.modules.find(x=>x.id===id)
  if(!store.tiers.some(t=>t.id===tierId))throw new UserError(MISSING)
  if(m){checkLive(true,m,{tierId},['tierId']);Object.assign(m,{tierId,title,description,sortOrder,...(status&&{status})})}
  else store.modules.push({id,tierId,title,description,sortOrder,status:status??'draft'})
  log('Saved',title)
})
// TODO(backend): Supabase — save lesson fields; existing publish state is preserved, new lessons start as draft (D3).
// The transcript status is decided here: a new audio file restarts it, nothing the client sends can set it. The old
// approved text stays live until a new one is approved; `setStatus` won't publish while the status isn't `approved`.
export const saveLesson=(input:LessonInput)=>result(()=>{
  guard();checkFields('saveLesson',input)
  const [{id,tierId,moduleId,title,summary,sortOrder,isPreview,uploadKey,durationSeconds}]=valid(args.saveLesson,[input])
  const l=store.lessons.find(x=>x.id===id)
  if(!store.modules.some(m=>m.id===moduleId&&m.tierId===tierId)||!l&&item(id))throw new UserError(MISSING)
  // Sprint 4.5 R-01 — the public address is tier + slug, so a slug is unique within its tier. A new lesson's slug is its id.
  const slug=l?.slug??id
  if(store.lessons.some(x=>x.id!==id&&x.tierId===tierId&&x.slug===slug))throw new UserError('Another lesson in this tier already uses this address.')
  if(l){
    checkLive(l.status==='published',l,{tierId,moduleId,uploadKey,durationSeconds},['tierId','moduleId','uploadKey','durationSeconds'])
    Object.assign(l,{tierId,moduleId,title,summary,...(sortOrder!==undefined&&{sortOrder}),...(isPreview!==undefined&&{isPreview}),...(durationSeconds!==undefined&&{durationSeconds}),...(uploadKey&&{transcriptStatus:'processing'})})
  }else store.lessons.push({id,slug:id,tierId,moduleId,title,summary,durationSeconds:durationSeconds??0,isPreview:isPreview??false,transcriptStatus:uploadKey?'processing':'none',status:'draft',sortOrder:sortOrder??store.lessons.length})
  log('Saved',title)
})
// TODO(backend): Supabase — owner-only publish/archive and validate release requirements.
export const setStatus=(id:string,status:ContentStatus)=>result(()=>{guard(true);const [itemId,next]=valid(args.setStatus,[id,status]);const a=item(itemId);if(!a)throw new UserError(MISSING);if(next==='published'&&(!a.title||a.transcriptStatus!=='approved'))throw new UserError('A lesson needs a title, audio and an approved transcript before it can be published.');a.status=next;log(next,a.title)})
// TODO(backend): Supabase/R2 — remove audio metadata and file together.
export const removeAudio=(id:string)=>result(()=>{guard(true);valid(args.removeAudio,[id]);store.audio=store.audio.filter(a=>a.id!==id);log('Delete permanently',id)})
// TODO(backend): Supabase — save draft text without publishing it. The approved text stays live (F-02).
export const saveTranscript=(id:string,md:string)=>result(()=>{guard();valid(args.saveTranscript,[id,md]);const a=guardTranscript(id);if(a){a.transcriptDraftMd=md;a.transcriptStatus='draft'}log('Save draft',id)})
// TODO(backend): Supabase — copy the reviewed draft to the approved text in one transaction; owner, or assistant where guardTranscript allows it.
export const approveTranscript=(id:string,md:string)=>result(()=>{guard();valid(args.approveTranscript,[id,md]);const a=guardTranscript(id);if(!md.trim())throw new UserError('Ready to review');if(a){a.transcriptMd=md;delete a.transcriptDraftMd;a.transcriptStatus='approved'}log('approved a transcript',id)})
// TODO(backend): transcription provider — create a new review-only draft.
export const regenerateTranscript=(id:string)=>result(()=>{guard();valid(args.regenerateTranscript,[id]);const a=guardTranscript(id);if(a){a.transcriptStatus='processing';setTimeout(()=>{if(a.transcriptStatus==='processing')a.transcriptStatus='draft'},1200)}log('Regenerate',id)})
// TODO(backend): Supabase — store pence, leaving past purchase amounts unchanged.
export const setTierPrice=(tierId:string,pricePence:number|null,fields:TierInput={})=>result(()=>{guard(true);const [id,price,f]=valid(args.setTierPrice,[tierId,pricePence,fields]);if(price!==null&&(!Number.isSafeInteger(price)||price<1))throw new UserError('Set a price and publish at least one lesson before this tier can go live.');const t=store.tiers.find(t=>t.id===id);if(!t)throw new UserError(MISSING);const {name=t.name,tagline=t.tagline,descriptionMd=t.descriptionMd}=f;Object.assign(t,{name,tagline,descriptionMd,pricePence:price});log('Price',t.label)})
// TODO(backend): Supabase — record audited manual grant.
export const grantAccess=(memberId:string,tierId:string)=>result(()=>{guard(true);valid(args.grantAccess,[memberId,tierId]);store.access[memberId]=Array.from(new Set([...(store.access[memberId]||[]),tierId]));log('Access',tierId)})
// TODO(backend): Supabase — revoke access without removing purchase history.
export const removeAccess=(memberId:string,tierId:string)=>result(()=>{guard(true);valid(args.removeAccess,[memberId,tierId]);store.access[memberId]=(store.access[memberId]||[]).filter(t=>t!==tierId);log('Access',tierId)})
// TODO(backend): Supabase — searchable member directory.
export const listMembers=(query:string)=>result(()=>{guard();const [q]=valid(args.listMembers,[query]);return store.people.filter(p=>p.role==='member'&&(p.name+p.email).toLowerCase().includes(q.toLowerCase()))})
// TODO(backend): Supabase Auth — invite assistant by email, require TOTP enrolment.
export const inviteAssistant=(name:string,email:string)=>result(()=>{guard(true);const [n,e]=valid(args.inviteAssistant,[name,email]);if(store.people.some(p=>p.email===e))throw new UserError('Email');store.people.push({id:crypto.randomUUID(),name:n,email:e,role:'assistant',joinedAt:new Date().toISOString().slice(0,10)});log('Team',n)})
// TODO(backend): Supabase — revoke assistant role and sessions.
export const removeStaff=(id:string)=>result(()=>{guard(true);valid(args.removeStaff,[id]);store.people=store.people.filter(p=>!(p.role==='assistant'&&p.id===id));log('Team',id)})
// TODO(backend): Supabase — filtered paginated audit events.
export const listActivity=(filters:{who?:string;what?:string}={})=>result(()=>{guard(true);const [f]=valid(args.listActivity,[filters]);return store.activity.filter(a=>(!f.who||a.actorName===f.who)&&(!f.what||a.action===f.what))})
// TODO(backend): Supabase — aggregate role-safe dashboard metrics.
export const getDashboardStats=()=>result(()=>{guard();return {Members:store.people.filter(p=>p.role==='member').length,'New messages':store.messages.filter(m=>m.status==='new').length,...(isOwner()?{'Tier purchases (30 days)':1}:{}),'Free audio plays (30 days)':0,'Transcripts to review':store.audio.filter(a=>a.transcriptStatus==='draft').length}})
// TODO(backend): Supabase — publish edited page; the action revalidates the `pages` tag (D7).
export const savePage=(slug:string,input:PageCopy)=>result(()=>{guard(true);const [page,v]=valid(args.savePage,[slug,input]);if(!Object.hasOwn(pages,page))throw new UserError(MISSING);store.pages[page]={title:v.title,body:v.body,seoTitle:v.seoTitle,seoDescription:v.seoDescription};log('Save and publish',page)})
// TODO(backend): Supabase — update owner-managed site configuration.
export const saveSiteSettings=(input:Record<string,string>)=>result(()=>{guard(true);const [v]=valid(args.saveSiteSettings,[input]);store.settings={...v};log('Saved','Site settings')})
// TODO(backend): Supabase — persist stable ordering transactionally.
export const reorder=(kind:'audio'|'modules'|'lessons',from:string,to:string)=>result(()=>{guard();const [k]=valid(args.reorder,[kind,from,to]);const rows=store[k] as {id:string;sortOrder:number}[];const a=rows.findIndex(x=>x.id===from),b=rows.findIndex(x=>x.id===to);if(a<0||b<0)return;rows.splice(b,0,...rows.splice(a,1));rows.forEach((r,i)=>r.sortOrder=i);log('Order',from)})

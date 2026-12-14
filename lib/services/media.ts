import 'server-only'
import {UserError} from './errors'
import {store,result,staff,role,identity,session,log,mockUpload,guard,actor} from './store'
import {createHash} from 'node:crypto'
import {mocksOn} from '../runtime-target'
import {slotDefs,slotDef,sectionLabels,CENTRE} from '../home-media'
import {MAX_IMAGE_BYTES,canEditImages,clampFocal,isImageFormat,validateAlt,validateImage,validatePixels,validateWidth,type ImageFile} from '../image-upload'
import {readImageInfo} from '../image-info'
import {valid} from './fields'
import {adminArgs as args} from '../schemas/admin'
import type {FocalPoint,ImageErrorCode,ImageSection,ImageSlotDef,ImageSlotValue,ImageSlotView,MediaAsset,SectionKey,SlotHistoryEntry,SlotImages,UploadTicket} from '../media-types'
import * as backend from '../backend/images'
import {limit} from '../rate-limit'
import {publish as publishCopyPage} from '../backend/copy'
import {publishPage as publishCopy} from './copy'
import {isEditablePage} from '../copy'
import {SECTION_PAGE,imgSrc,isImagePage,slotTag,type ImagePage} from '../images'
import type {Result} from '../types'

// PLAN.md Sprint 4.1 — the image service. A failure with an `ImageErrorCode` returns the code as `error`, so the
// screens can say it in plain words (`imageErrorMessage`).
// Mocks on: store.media plays every part, and a change shows on the site at once.
// Mocks off (PLAN.md 5.6/5.7, D39): migration 0014 through lib/backend/images.ts. A change is a draft; the owner
// publishes a section's page (publishImages, or Publish page in Site text) and only then does the site change.
const ImageError=backend.ImageError
const LIVE={live:true}
const live=()=>!mocksOn()
// D5 — the same rule as the admin menu, plus a fresh staff session (mocks off).
const allowed=()=>staff()&&canEditImages(role())
function guardImages(){if(live()&&!staff())guard();if(!allowed())throw new ImageError('forbidden')}

const TICKET_MS=10*60_000
/** Mock only: uploads live in server memory, so cap them. The oldest unused image makes room for a new one. */
const MAX_MOCK_BYTES=150*1024*1024
const MISSING='Nothing here yet.'
const GONE='This image is no longer available. Upload it again.'
const media=()=>store.media
const sha256=(b:ArrayBuffer)=>createHash('sha256').update(new Uint8Array(b)).digest('hex')
const defOf=(key:string):ImageSlotDef=>{const d=slotDef(key);if(!d)throw new UserError(MISSING);return d}
/** The page a slot is published with (D39). */
export const pageOf=(key:string):ImagePage=>SECTION_PAGE[defOf(key).section]
const valueOf=(key:string):ImageSlotValue=>media().slots[key]??{key,assetId:null,alt:'',focal:CENTRE,updatedAt:'',updatedBy:''}
const usedBy=(id:string)=>Object.values(media().slots).filter(v=>v.assetId===id).map(v=>v.key)
const liveAsset=(id:string|null)=>id?media().assets.find(a=>a.id===id&&a.status==='ready'&&!a.deletedAt):undefined
const srcOf=(a:MediaAsset)=>a.variants[a.variants.length-1].key
const copyOf=(a:MediaAsset):MediaAsset=>({...a,variants:[...a.variants],usedBy:usedBy(a.id)})
const who=()=>live()?actor()?.member.name??'':session()?.name||identity()
function remove(a:MediaAsset){a.deletedAt=new Date().toISOString();delete media().uploads[a.id]}
function mockView(def:ImageSlotDef):ImageSlotView{
  const value=valueOf(def.key),a=liveAsset(value.assetId)
  return a?{def,value,src:srcOf(a),alt:value.alt,isDefault:false}:{def,value,src:def.defaultSrc,alt:def.defaultAlt,isDefault:true}
}

// ---------- Mocks off: rows of 0014 as the screens' read models ----------
const num=(v:unknown,d=.5)=>{const n=Number(v);return Number.isFinite(n)?n:d}
function liveView(def:ImageSlotDef,r:backend.SlotRow|undefined):ImageSlotView{
  const asset=r?.draft_asset_id&&r.draft_width?r.draft_asset_id:null
  const value:ImageSlotValue={key:def.key,assetId:asset,alt:asset?r!.draft_alt:'',focal:r?{x:num(r.draft_focal_x),y:num(r.draft_focal_y)}:CENTRE,updatedAt:r?.updated_at??'',updatedBy:r?.updated_by_name??''}
  const pending=!!r&&(r.draft_asset_id!==r.published_asset_id||r.draft_alt!==r.published_alt||num(r.draft_focal_x)!==num(r.published_focal_x)||num(r.draft_focal_y)!==num(r.published_focal_y))
  return asset?{def,value,src:imgSrc(asset,r!.draft_width!),alt:value.alt,isDefault:false,pending}:{def,value,src:def.defaultSrc,alt:def.defaultAlt,isDefault:true,pending}
}
async function views():Promise<(key:string)=>ImageSlotView>{
  if(!live())return key=>mockView(defOf(key))
  const rows=new Map((await backend.loadSlots()).map(r=>[r.key,r]))
  return key=>liveView(defOf(key),rows.get(key))
}

/** Public read: the shown image of every filled slot. No request context, no private fields. Mocks off: published
 *  images only, with the anon client (lib/services/public.ts caches it under every `slots:<page>` tag). */
export async function publicSlotImages():Promise<SlotImages>{
  if(live())return Object.fromEntries((await backend.loadPublished()).flatMap(r=>slotDef(r.key)&&r.width?[[r.key,{src:imgSrc(r.asset_id,r.width),alt:r.alt,focal:{x:num(r.focal_x),y:num(r.focal_y)}}]]:[]))
  return Object.fromEntries(slotDefs.flatMap(d=>{const v=valueOf(d.key),a=liveAsset(v.assetId);return a?[[d.key,{src:srcOf(a),alt:v.alt,focal:v.focal}]]:[]}))
}

export const listImageSections=()=>result(async()=>{
  guardImages()
  const view=await views()
  return (Object.keys(sectionLabels) as SectionKey[]).map((key):ImageSection=>({key,label:sectionLabels[key],page:SECTION_PAGE[key],slots:slotDefs.filter(d=>d.section===key).map(d=>view(d.key))})).filter(s=>s.slots.length)
},LIVE)
export const getSlot=(key:string)=>result(async()=>{guardImages();valid(args.getSlot,[key]);defOf(key);return (await views())(key)},LIVE)

/** A pending asset and one presigned PUT. Mocks off the PUT goes to R2 (originals/<id>), bound to the size and type. */
export const requestImageUpload=(input:ImageFile&{slotKey:string})=>result(async():Promise<UploadTicket>=>{
  guardImages()
  const [{slotKey,name,type,size}]=valid(args.requestImageUpload,[input])
  defOf(slotKey)
  const bad=validateImage({name,type,size});if(bad||!isImageFormat(type))throw new ImageError(bad??'type')
  if(live()){
    // D53 — 60 tickets an hour per staff member (the database also caps open and hourly uploads, trg_10_limit).
    await limit('imageUpload',[actor()?.member.id??''])
    const t=await backend.createUpload('slot',slotKey,{name,type,size})
    return {assetId:t.assetId,uploadUrl:t.uploadUrl,headers:{'Content-Type':type},expiresAt:new Date(Date.now()+15*60_000).toISOString(),maxBytes:MAX_IMAGE_BYTES}
  }
  const now=Date.now(),id=crypto.randomUUID(),expiresAt=new Date(now+TICKET_MS).toISOString()
  // Uploads that never finished are dropped once their ticket runs out.
  for(const a of media().assets)if(a.status==='pending'&&Date.parse(media().uploads[a.id]?.expiresAt??'')<now){a.status='failed';remove(a)}
  media().assets.push({id,status:'pending',originalName:name.slice(0,200),mime:type,bytes:size,width:0,height:0,variants:[],createdBy:identity(),createdAt:new Date(now).toISOString(),usedBy:[]})
  media().uploads[id]={slotKey,expiresAt,used:false}
  return {assetId:id,uploadUrl:mockPath(id),headers:{'Content-Type':type},expiresAt,maxBytes:MAX_IMAGE_BYTES}
},LIVE)

/** Mocks off: claims the ticket once, reads the original once, sniffs it and writes sharp's WebP variants. */
export const finaliseImageUpload=(assetId:string)=>result(async():Promise<MediaAsset>=>{
  guardImages();valid(args.finaliseImageUpload,[assetId])
  if(live()){
    const f=await backend.finaliseUpload(assetId,key=>slotDef(key)?.minWidth)
    if(f.purpose!=='slot')throw new UserError(backend.TICKET_EXPIRED)
    return {id:f.id,status:'ready',originalName:'',mime:f.mime,bytes:f.bytes,width:f.width,height:f.height,
      variants:f.variants.map(v=>({width:v.width,key:imgSrc(f.id,v.width),bytes:v.bytes})),sha256:f.sha256,
      createdBy:who(),createdAt:new Date().toISOString(),usedBy:[]}
  }
  const a=media().assets.find(x=>x.id===assetId&&!x.deletedAt),up=media().uploads[assetId]
  if(!a||!up||a.status!=='pending')throw new UserError(MISSING)
  if(!up.bytes)throw new ImageError('stopped')
  const fail=(code:ImageErrorCode):never=>{a.status='failed';remove(a);throw new ImageError(code)}
  if(mockUpload()==='processing-failed')fail('processing-failed')
  const info=readImageInfo(up.bytes)
  if(!info||info.mime!==a.mime)return fail('type')
  const large=validatePixels(info.width,info.height);if(large)return fail(large)
  const small=validateWidth(info.width,defOf(up.slotKey).minWidth);if(small)fail(small)
  Object.assign(a,{status:'ready',mime:info.mime,sha256:sha256(up.bytes),width:info.width,height:info.height,variants:[{width:info.width,key:mockPath(assetId),bytes:a.bytes}]})
  return copyOf(a)
},LIVE)

/** Puts an image in a slot. Mocks off this is the slot's draft (D39); any slot the image is wide enough for (D53). */
export const assignSlot=(key:string,input:{assetId:string;alt:string;focal:FocalPoint})=>result(async():Promise<ImageSlotValue>=>{
  guardImages()
  const [,{assetId,alt,focal}]=valid(args.assignSlot,[key,input])
  const def=defOf(key)
  const width=live()?await backend.assetWidth(assetId):liveAsset(assetId)?.width??null
  if(width===null)throw new UserError(GONE)
  const small=validateWidth(width,def.minWidth);if(small)throw new ImageError(small)
  const badAlt=validateAlt(alt,def.decorative);if(badAlt)throw new UserError(badAlt)
  const by=who(),text=alt.trim(),point=clampFocal(focal)
  if(live()){
    const at=await backend.saveDraft(key,pageOf(key),assetId,text,point,def.decorative)
    return {key,assetId,alt:text,focal:point,updatedAt:at,updatedBy:by}
  }
  const at=new Date().toISOString()
  const value:ImageSlotValue={key,assetId,alt:text,focal:point,updatedAt:at,updatedBy:by}
  media().slots[key]=value
  media().history[key]=[{assetId,alt:text,focal:point,assignedAt:at,assignedBy:by},...(media().history[key]??[]).filter(h=>h.assetId!==assetId)]
  log('Image',def.label)
  return {...value}
},LIVE)

/** Back to the slot's default image. Mocks off this is a draft too. */
export const resetSlot=(key:string)=>result(async():Promise<ImageSlotValue>=>{
  guardImages();valid(args.resetSlot,[key])
  const def=defOf(key)
  if(live()){
    const at=await backend.saveDraft(key,pageOf(key),null,'',CENTRE,def.decorative)
    return {key,assetId:null,alt:'',focal:CENTRE,updatedAt:at,updatedBy:who()}
  }
  const value:ImageSlotValue={key,assetId:null,alt:'',focal:CENTRE,updatedAt:new Date().toISOString(),updatedBy:who()}
  media().slots[key]=value;log('Image',def.label)
  return {...value}
},LIVE)

/** Mocks off: a slot's draft back to what the site shows. Mocks on there are no drafts, so nothing changes. */
export const discardSlotDraft=(key:string)=>result(async():Promise<boolean>=>{
  guardImages();valid(args.discardSlotDraft,[key]);defOf(key)
  return live()?backend.discardDraft(key):false
},LIVE)

/**
 * Owner: publishes a section's page, so its image drafts go live (D39). The page's text drafts go live with them, as
 * public.publish_page publishes a whole page; for a page with text the copy rules (required text) are checked first,
 * by the same service as Site text. Returns the keys that went live. Mocks on there are no drafts: nothing to publish.
 */
export const publishImages=(section:string)=>result(async():Promise<string[]>=>{
  guardImages();guard(true)
  const [s]=valid(args.publishImages,[section])
  const page=sectionPage(s)
  if(!page)throw new UserError(MISSING)
  if(!live())return []
  if(isEditablePage(page)){
    const r:Result<string[]>=await publishCopy(page)
    if(!r.ok)throw new UserError(r.error,r.fieldErrors,r.code)
    return r.data
  }
  return publishCopyPage(page)
},LIVE)

/** Soft delete; refused while a slot's draft or published value uses it, naming the slots. */
export const deleteAsset=(id:string)=>result(async()=>{
  guardImages();valid(args.deleteAsset,[id])
  if(live()){
    const used=await backend.softDelete(id)
    if(used)throw new ImageError('in-use',{slots:used.map(k=>slotDef(k)?.label??k).join(', ')})
    return
  }
  const a=media().assets.find(x=>x.id===id&&!x.deletedAt);if(!a)throw new UserError(MISSING)
  const used=usedBy(id);if(used.length)throw new ImageError('in-use',{slots:used.map(k=>defOf(k).label).join(', ')})
  remove(a);log('Delete permanently',a.originalName)
},LIVE)

/** Earlier images of a slot, newest first. The current image (the draft, mocks off) is left out. */
export const listSlotHistory=(key:string)=>result(async():Promise<SlotHistoryEntry[]>=>{
  guardImages();valid(args.listSlotHistory,[key]);defOf(key)
  if(live()){
    const current=(await views())(key).value.assetId
    return (await backend.loadHistory(key)).filter(h=>h.asset_id!==current&&h.width)
      .sort((a,b)=>b.published_at.localeCompare(a.published_at))
      .map(h=>({assetId:h.asset_id,src:imgSrc(h.asset_id,h.width),originalName:h.original_name,alt:h.alt,focal:{x:num(h.focal_x),y:num(h.focal_y)},assignedAt:h.published_at,assignedBy:h.published_by_name}))
  }
  const current=valueOf(key).assetId
  return (media().history[key]??[]).flatMap(h=>{const a=h.assetId===current?undefined:liveAsset(h.assetId);return a?[{...h,src:srcOf(a),originalName:a.originalName}]:[]})
},LIVE)

/** The page a section (or a page name) is published as, or null. */
export const sectionPage=(s:string):ImagePage|null=>Object.hasOwn(SECTION_PAGE,s)?SECTION_PAGE[s as SectionKey]:isImagePage(s)?s:null
/** The cache tag a change of this slot expires when it goes live (D39 §3). */
export const slotTagOf=(key:string)=>slotTag(pageOf(key))

// ---------------------------------------------------------------------------------------------
// Mock storage — stands in for R2 in the demo (mocks on). The route app/api/mock-images/[id] is the only caller.
// Every entry point refuses unless mocks are on (F-23), so with mocks off nothing here is reachable.
// ---------------------------------------------------------------------------------------------
const mockPath=(id:string)=>`/api/mock-images/${id}`
/** Stores the uploaded file. Permission and ticket are checked before `readBody` runs, and the ticket is spent before
 *  it too (F-05): whatever happens to this PUT, no other one is accepted, so bytes can't change after validation. */
export async function putMockImage(id:string,readBody:()=>Promise<ArrayBuffer>):Promise<ImageErrorCode|null>{
  if(!mocksOn()||!allowed())return 'forbidden'
  const up=media().uploads[id],a=media().assets.find(x=>x.id===id)
  if(!up||a?.status!=='pending'||up.used||Date.parse(up.expiresAt)<Date.now()||mockUpload()==='stopped')return 'stopped'
  up.used=true
  let bytes:ArrayBuffer
  try{bytes=await readBody()}catch{return 'stopped'}
  if(bytes.byteLength>MAX_IMAGE_BYTES)return 'size'
  if(bytes.byteLength!==a.bytes||media().uploads[id]!==up||a.status!=='pending')return 'stopped'
  const total=()=>Object.values(media().uploads).reduce((n,x)=>n+(x.bytes?.byteLength??0),0)
  while(total()+bytes.byteLength>MAX_MOCK_BYTES){
    const old=media().assets.find(x=>x.status==='ready'&&!x.deletedAt&&!usedBy(x.id).length)
    if(!old)return 'processing-failed'
    remove(old)
  }
  up.bytes=bytes
  return null
}
/** Serves only finalised images whose bytes are still the ones that were validated. The type is the detected one. */
export function readMockImage(id:string):{mime:string;bytes:ArrayBuffer}|null{
  const a=liveAsset(id),bytes=media().uploads[id]?.bytes
  return mocksOn()&&a?.sha256&&bytes&&sha256(bytes)===a.sha256?{mime:a.mime,bytes}:null
}

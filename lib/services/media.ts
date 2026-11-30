import 'server-only'
import {UserError} from './errors'
import {store,result,secure,identity,session,log,mockUpload} from './store'
import {createHash} from 'node:crypto'
import {mocksOn} from '../runtime-target'
import {slotDefs,slotDef,sectionLabels,CENTRE} from '../home-media'
import {MAX_IMAGE_BYTES,canEditImages,clampFocal,isImageFormat,validateAlt,validateImage,validatePixels,validateWidth,type ImageFile} from '../image-upload'
import {readImageInfo} from '../image-info'
import {valid} from './fields'
import {adminArgs as args} from '../schemas/admin'
import type {FocalPoint,ImageErrorCode,ImageSection,ImageSlotDef,ImageSlotValue,ImageSlotView,MediaAsset,SectionKey,SlotHistoryEntry,SlotImages,UploadTicket} from '../media-types'

// PLAN.md Sprint 4.1 — mock image service. A failure with an `ImageErrorCode` returns the code as `error`,
// so the screens can say it in plain words (`imageErrorMessage`).
class ImageError extends UserError{constructor(code:ImageErrorCode,fields?:Record<string,string>){super(code,fields)}}
// D5 — the same rule as the admin menu, plus a verified MFA session.
const allowed=()=>secure()&&canEditImages(identity())
function guardImages(){if(!allowed())throw new ImageError('forbidden')}

const TICKET_MS=10*60_000
/** Mock only: uploads live in server memory, so cap them. The oldest unused image makes room for a new one. */
const MAX_MOCK_BYTES=150*1024*1024
const MISSING='Nothing here yet.'
const media=()=>store.media
const sha256=(b:ArrayBuffer)=>createHash('sha256').update(new Uint8Array(b)).digest('hex')
const defOf=(key:string):ImageSlotDef=>{const d=slotDef(key);if(!d)throw new UserError(MISSING);return d}
const valueOf=(key:string):ImageSlotValue=>media().slots[key]??{key,assetId:null,alt:'',focal:CENTRE,updatedAt:'',updatedBy:''}
const usedBy=(id:string)=>Object.values(media().slots).filter(v=>v.assetId===id).map(v=>v.key)
const live=(id:string|null)=>id?media().assets.find(a=>a.id===id&&a.status==='ready'&&!a.deletedAt):undefined
const srcOf=(a:MediaAsset)=>a.variants[a.variants.length-1].key
const copyOf=(a:MediaAsset):MediaAsset=>({...a,variants:[...a.variants],usedBy:usedBy(a.id)})
const who=()=>session()?.name||identity()
function remove(a:MediaAsset){a.deletedAt=new Date().toISOString();delete media().uploads[a.id]}
function view(def:ImageSlotDef):ImageSlotView{
  const value=valueOf(def.key),a=live(value.assetId)
  return a?{def,value,src:srcOf(a),alt:value.alt,isDefault:false}:{def,value,src:def.defaultSrc,alt:def.defaultAlt,isDefault:true}
}

/** Public read: the uploaded image of every filled slot. No request context, no private fields. */
export function publicSlotImages():SlotImages{
  if(!mocksOn())return {}
  return Object.fromEntries(slotDefs.flatMap(d=>{const v=valueOf(d.key),a=live(v.assetId);return a?[[d.key,{src:srcOf(a),alt:v.alt,focal:v.focal}]]:[]}))
}

// TODO(backend): Supabase — read image_slots joined to media_assets (staff, aal2).
export const listImageSections=()=>result(()=>{guardImages();return (Object.keys(sectionLabels) as SectionKey[]).map((key):ImageSection=>({key,label:sectionLabels[key],slots:slotDefs.filter(d=>d.section===key).map(view)})).filter(s=>s.slots.length)})
// TODO(backend): Supabase — one image_slots row.
export const getSlot=(key:string)=>result(()=>{guardImages();valid(args.getSlot,[key]);return view(defOf(key))})

// TODO(backend): R2 — create the pending media_assets row and sign a single-use PUT URL (`POST /api/images/presign`).
export const requestImageUpload=(input:ImageFile&{slotKey:string})=>result(():UploadTicket=>{
  guardImages()
  const [{slotKey,name,type,size}]=valid(args.requestImageUpload,[input])
  defOf(slotKey)
  const bad=validateImage({name,type,size});if(bad||!isImageFormat(type))throw new ImageError(bad??'type')
  const now=Date.now(),id=crypto.randomUUID(),expiresAt=new Date(now+TICKET_MS).toISOString()
  // Uploads that never finished are dropped once their ticket runs out.
  for(const a of media().assets)if(a.status==='pending'&&Date.parse(media().uploads[a.id]?.expiresAt??'')<now){a.status='failed';remove(a)}
  media().assets.push({id,status:'pending',originalName:name.slice(0,200),mime:type,bytes:size,width:0,height:0,variants:[],createdBy:identity(),createdAt:new Date(now).toISOString(),usedBy:[]})
  media().uploads[id]={slotKey,expiresAt,used:false}
  return {assetId:id,uploadUrl:mockPath(id),headers:{'Content-Type':type},expiresAt,maxBytes:MAX_IMAGE_BYTES}
})

// TODO(backend): server-only — read the object back from R2, sniff its bytes, build WebP variants with sharp.
export const finaliseImageUpload=(assetId:string)=>result(():MediaAsset=>{
  guardImages();valid(args.finaliseImageUpload,[assetId])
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
})

// TODO(backend): Supabase — update the image_slots row; the action expires its `slot:` tag.
export const assignSlot=(key:string,input:{assetId:string;alt:string;focal:FocalPoint})=>result(():ImageSlotValue=>{
  guardImages()
  const [,{assetId,alt,focal}]=valid(args.assignSlot,[key,input])
  const def=defOf(key),a=live(assetId);if(!a)throw new UserError('This image is no longer available. Upload it again.')
  const small=validateWidth(a.width,def.minWidth);if(small)throw new ImageError(small)
  const badAlt=validateAlt(alt,def.decorative);if(badAlt)throw new UserError(badAlt)
  const by=who(),at=new Date().toISOString(),text=alt.trim(),point=clampFocal(focal)
  const value:ImageSlotValue={key,assetId,alt:text,focal:point,updatedAt:at,updatedBy:by}
  media().slots[key]=value
  media().history[key]=[{assetId,alt:text,focal:point,assignedAt:at,assignedBy:by},...(media().history[key]??[]).filter(h=>h.assetId!==assetId)]
  log('Image',def.label)
  return {...value}
})

// TODO(backend): Supabase — set asset_id to null; `getImage` falls back to the default.
export const resetSlot=(key:string)=>result(():ImageSlotValue=>{
  guardImages();valid(args.resetSlot,[key])
  const def=defOf(key),value:ImageSlotValue={key,assetId:null,alt:'',focal:CENTRE,updatedAt:new Date().toISOString(),updatedBy:who()}
  media().slots[key]=value;log('Image',def.label)
  return {...value}
})

// TODO(backend): Supabase — soft delete; image_slots.asset_id is `on delete restrict`.
export const deleteAsset=(id:string)=>result(()=>{
  guardImages();valid(args.deleteAsset,[id])
  const a=media().assets.find(x=>x.id===id&&!x.deletedAt);if(!a)throw new UserError(MISSING)
  const used=usedBy(id);if(used.length)throw new ImageError('in-use',{slots:used.map(k=>defOf(k).label).join(', ')})
  remove(a);log('Delete permanently',a.originalName)
})

// TODO(backend): Supabase — slot history table (or the activity log) joined to media_assets.
/** Earlier images of a slot, newest first. The current image and deleted ones are left out. */
export const listSlotHistory=(key:string)=>result(():SlotHistoryEntry[]=>{
  guardImages();valid(args.listSlotHistory,[key]);defOf(key)
  const current=valueOf(key).assetId
  return (media().history[key]??[]).flatMap(h=>{const a=h.assetId===current?undefined:live(h.assetId);return a?[{...h,src:srcOf(a),originalName:a.originalName}]:[]})
})

// ---------------------------------------------------------------------------------------------
// Mock storage — stands in for R2. The route app/api/mock-images/[id] is the only caller. Delete both in Sprint 5.6.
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
  const a=live(id),bytes=media().uploads[id]?.bytes
  return mocksOn()&&a?.sha256&&bytes&&sha256(bytes)===a.sha256?{mime:a.mime,bytes}:null
}

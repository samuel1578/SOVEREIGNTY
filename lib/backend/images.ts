import 'server-only'
import {createHash} from 'node:crypto'
import {userClient} from '../supabase/server'
import {anonClient} from '../supabase/anon'
import {serviceClient} from '../supabase/service'
import {check,dbError,list} from './errors'
import {presignImagePut,putImageObject,readImageObject} from '../r2'
import {readImageInfo} from '../image-info'
import {MAX_IMAGE_BYTES,validatePixels,validateWidth} from '../image-upload'
import {AVATAR_MIN,imgSrc,originalKey,variantKey} from '../images'
import {encodeAvatar,encodeSlotImage,oneAtATime,type Encoded} from '../image-process'
import {UserError} from '../services/errors'
import type {FocalPoint,ImageErrorCode,ImageFormat} from '../media-types'
import type {Database} from '../database.types'

// PLAN.md Sprints 5.6 and 5.7 (D37, D39, D43, F-19) — images with mocks off, against migration 0014.
// Every call uses the signed-in user's client, so RLS and the functions' own checks decide; the one exception is the
// ready/failed stamp at the end of finalise, written with the service role, so nobody can mark their own upload ready
// with variants they made up (PLAN.md 5.6: "status updates only by the service role").

type Fn<K extends keyof Database['public']['Functions']>=Database['public']['Functions'][K]['Returns']
export type SlotRow=Fn<'admin_image_slots'>[number]
export type HistoryRow=Fn<'admin_image_history'>[number]
export type PublishedRow=Fn<'published_images'>[number]
export type Purpose='slot'|'avatar'

/** An image failure the screens explain in plain words (`imageErrorMessage`). */
export class ImageError extends UserError{constructor(code:ImageErrorCode,fields?:Record<string,string>){super(code,fields)}}
export const TICKET_EXPIRED='This upload link has expired or was already used. Please upload the file again.'
export const AVATAR_REFUSED='That photo could not be used. Please choose a JPG, PNG or WebP image.'
const GONE='This image is no longer available. Upload it again.'

/** 42501 from 0014 means "not allowed to change images"; every other refusal is mapped as usual. */
function imageDbError(e:{code?:string;message?:string;details?:string},m:{missing?:string}={}):Error{
  if(e.code==='42501'&&/permission to change images/.test(e.message??''))return new ImageError('forbidden')
  if(e.code==='RT410')return new UserError(TICKET_EXPIRED)
  return dbError(e,m)
}

/**
 * The pending row is the ticket (0014): it records who, what for, the declared type and size, and an expiry. Returns
 * the asset id and one presigned PUT to `originals/<id>`, bound to the declared size and type.
 */
export async function createUpload(purpose:Purpose,slotKey:string|null,file:{name:string;type:ImageFormat;size:number}):Promise<{assetId:string;uploadUrl:string}>{
  // A missing R2 variable must fail before a row is written.
  presignImagePut(originalKey('00000000-0000-4000-8000-000000000000'),file.size,file.type)
  const c=await userClient()
  const r=await c.from('media_assets').insert({purpose,slot_key:slotKey,original_name:file.name.slice(0,255),mime:file.type,bytes:file.size}).select('id').single()
  if(r.error)throw imageDbError(r.error)
  const assetId=(r.data as {id:string}).id
  return {assetId,uploadUrl:presignImagePut(originalKey(assetId),file.size,file.type)}
}

type Claimed={purpose:Purpose;slot_key:string|null;mime:string;bytes:number}
export type Finalised={id:string;purpose:Purpose;slotKey:string|null;mime:ImageFormat;bytes:number;width:number;height:number;variants:{width:number;bytes:number}[];sha256:string;src:string}

async function stamp(id:string,patch:Record<string,unknown>){
  const r=await serviceClient().from('media_assets').update(patch).eq('id',id).eq('status','processing')
  if(r.error)throw dbError(r.error)
}

/**
 * Finalise (PLAN.md 5.6): claim the ticket once (F-19: someone else's, an expired or a used ticket is refused the same
 * way), read the original ONCE, sniff its bytes, check size and pixels, hash those bytes and re-encode only them into
 * WebP variants. The presigned PUT can be replayed until it expires, so nothing reads the original again afterwards.
 * `minWidth` is the slot's minimum for a site image. A failure marks the asset failed and is reported as a code.
 */
export async function finaliseUpload(id:string,minWidthFor:(slotKey:string)=>number|undefined):Promise<Finalised>{
  const c=await userClient()
  const claim=await c.rpc('claim_image_upload',{asset:id})
  if(claim.error)throw imageDbError(claim.error)
  const t=(Array.isArray(claim.data)?claim.data[0]:undefined) as Claimed|undefined
  if(!t)throw new UserError(TICKET_EXPIRED)
  const fail=async(code:ImageErrorCode):Promise<never>=>{await stamp(id,{status:'failed'}).catch(()=>{});throw new ImageError(code)}
  try{
    const bytes=await readImageObject(originalKey(id),MAX_IMAGE_BYTES)
    // Nothing arrived (the upload stopped), or more than the cap, or not the size that was signed.
    if(!bytes||bytes.length!==Number(t.bytes))return await fail('stopped')
    const info=readImageInfo(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer)
    if(!info||info.mime!==t.mime)return await fail('type')
    const large=validatePixels(info.width,info.height)
    if(large)return await fail(large)
    const minWidth=t.purpose==='avatar'?AVATAR_MIN:t.slot_key?minWidthFor(t.slot_key):undefined
    if(minWidth===undefined)return await fail('type')
    const narrow=t.purpose==='avatar'?(Math.min(info.width,info.height)<AVATAR_MIN?'too-small':null):validateWidth(info.width,minWidth)
    if(narrow)return await fail(narrow)
    const sha256=createHash('sha256').update(bytes).digest('hex')
    let out:Encoded
    try{out=await oneAtATime(()=>t.purpose==='avatar'?encodeAvatar(bytes):encodeSlotImage(bytes))}
    catch{return await fail('processing-failed')}
    // The decoder's size after orientation, checked again (the header reader and sharp must agree on the limits).
    if(validatePixels(out.width,out.height))return await fail('too-large')
    for(const v of out.variants)await putImageObject(variantKey(id,v.width),v.body,'image/webp')
    const variants=out.variants.map(v=>({width:v.width,bytes:v.body.length}))
    await stamp(id,{status:'ready',mime:info.mime,width:out.width,height:out.height,variants,sha256})
    const top=Math.max(...variants.map(v=>v.width))
    return {id,purpose:t.purpose,slotKey:t.slot_key,mime:info.mime,bytes:bytes.length,width:out.width,height:out.height,variants,sha256,src:imgSrc(id,top)}
  }catch(e){
    if(e instanceof UserError)throw e
    await stamp(id,{status:'failed'}).catch(()=>{})
    throw e
  }
}

/** A finished site image's size, for the slot's minimum width when it is assigned (D53: any slot it is wide enough for). */
export async function assetWidth(id:string):Promise<number|null>{
  const c=await userClient()
  const r=await c.from('media_assets').select('width,status,purpose').eq('id',id).maybeSingle<{width:number|null;status:string;purpose:string}>()
  if(r.error)throw imageDbError(r.error)
  return r.data&&r.data.status==='ready'&&r.data.purpose==='slot'?r.data.width:null
}

export async function loadSlots():Promise<SlotRow[]>{
  const r=await (await userClient()).rpc('admin_image_slots')
  if(r.error)throw imageDbError(r.error)
  return (r.data??[]) as SlotRow[]
}
export async function loadHistory(key:string):Promise<HistoryRow[]>{
  const r=await (await userClient()).rpc('admin_image_history',{slot_key:key})
  if(r.error)throw imageDbError(r.error)
  return (r.data??[]) as HistoryRow[]
}
/** Saves a slot's draft; asset null is "back to the default". Returns the draft's new version. */
export async function saveDraft(key:string,page:string,asset:string|null,alt:string,focal:FocalPoint,decorative:boolean):Promise<string>{
  const r=await (await userClient()).rpc('save_image_draft',{slot_key:key,slot_page:page,asset,alt,focal_x:focal.x,focal_y:focal.y,decorative})
  if(r.error)throw imageDbError(r.error,{missing:GONE})
  return r.data as string
}
export async function discardDraft(key:string):Promise<boolean>{
  const r=await (await userClient()).rpc('discard_image_draft',{slot_key:key})
  if(r.error)throw imageDbError(r.error)
  return r.data===true
}
/** Soft delete. Refused while a slot uses it: returns the slot keys in that case, else null. */
export async function softDelete(id:string):Promise<string[]|null>{
  const r=await (await userClient()).rpc('delete_image_asset',{asset:id})
  if(!r.error)return null
  const e=r.error as {code?:string;message?:string;details?:string}
  if(e.code==='RT423')return (e.details??'').split(',').filter(Boolean)
  throw imageDbError(e)
}
/** Published images of every page (anon; cacheable). */
export async function loadPublished():Promise<PublishedRow[]>{
  return list<PublishedRow>(await anonClient().rpc('published_images'))
}
/** The member's own profile photo address (0004 column grant; trg_20_avatar checks the asset is theirs and ready). */
export async function setOwnAvatar(uid:string,src:string|null):Promise<void>{
  const r=await (await userClient()).from('profiles').update({avatar_url:src}).eq('id',uid)
  if(r.error?.code==='42501')throw new UserError(AVATAR_REFUSED)
  check(r,{missing:'Please sign in to continue.'})
}

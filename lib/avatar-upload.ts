// PLAN.md Sprint 5.6 (D43) — a member's profile photo, mocks off. The picker (components/profile.tsx) has already cropped
// and resized the photo in the browser; its JPEG goes up exactly like a site image: a single-use ticket, one PUT to R2
// bound to this size and type, then finalise on the server, which re-encodes it with sharp (EXIF and GPS removed) and
// saves its address on the member's own profile. Returns the new address, or a plain sentence.
import {requestAvatarUpload,finaliseAvatarUpload} from '@/app/actions/onboarding'
import type {Result} from './types'

const STOPPED='The upload stopped. Check your connection and try again.'

/** The bytes of a base64 data URL, and its type. */
export function dataUrlBytes(dataUrl:string):{type:string;bytes:Uint8Array}|null{
  const m=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
  if(!m)return null
  const raw=atob(m[2]),bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  return {type:m[1],bytes}
}

export async function uploadAvatar(dataUrl:string):Promise<Result<string>>{
  const file=dataUrlBytes(dataUrl)
  if(!file)return {ok:false,error:'That photo could not be used. Please choose a JPG, PNG or WebP image.'}
  const ext=file.type.split('/')[1].replace('jpeg','jpg')
  try{
    const ticket=await requestAvatarUpload({name:`photo.${ext}`,type:file.type,size:file.bytes.length})
    if(!ticket.ok)return ticket
    const put=await fetch(ticket.data.uploadUrl,{method:'PUT',headers:ticket.data.headers,body:new Blob([file.bytes as BlobPart],{type:file.type})})
    if(!put.ok)return {ok:false,error:STOPPED}
    return await finaliseAvatarUpload(ticket.data.assetId)
  }catch{
    return {ok:false,error:STOPPED}
  }
}

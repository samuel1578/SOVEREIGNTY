// PLAN.md Sprint 4.1 — image validation shared by the browser (instant feedback) and the server (authoritative).
// Pure functions: no DOM, no server imports. Mirrors lib/upload.ts.
import {ASSISTANT_CAN_EDIT_IMAGES} from './config'
import type {FocalPoint,ImageErrorCode,ImageFormat} from './media-types'
export type ImageFile={name:string;type:string;size:number}
export const MAX_IMAGE_MB=15
export const MAX_IMAGE_BYTES=MAX_IMAGE_MB*1024*1024
export const MAX_ALT_LENGTH=250
/** Allowed types and the file extensions that go with each. SVG is never allowed: it can carry scripts. */
export const IMAGE_TYPES:Record<ImageFormat,RegExp>={'image/jpeg':/\.jpe?g$/i,'image/png':/\.png$/i,'image/webp':/\.webp$/i,'image/avif':/\.avif$/i}
export const IMAGE_ACCEPT=Object.keys(IMAGE_TYPES).join(',')
export const isImageFormat=(t:string):t is ImageFormat=>Object.hasOwn(IMAGE_TYPES,t)
/** File checks. SVG is refused by type and by extension, so a renamed SVG is refused too. */
export function validateImage(f:ImageFile):ImageErrorCode|null{
  if(/svg/i.test(f.type)||/\.svgz?$/i.test(f.name))return 'type'
  if(!isImageFormat(f.type)||!IMAGE_TYPES[f.type].test(f.name)||!(f.size>0))return 'type'
  if(f.size>MAX_IMAGE_BYTES)return 'size'
  return null
}
/** Width check against the slot's minimum, once the real width is known. */
export const validateWidth=(width:number,minWidth:number):ImageErrorCode|null=>width>=minWidth?null:'too-small'
/** Decompression-bomb limits, checked from the header before anything decodes the file. */
export const MAX_IMAGE_PIXELS=50_000_000
export const MAX_IMAGE_DIMENSION=12_000
export const validatePixels=(width:number,height:number):ImageErrorCode|null=>width>MAX_IMAGE_DIMENSION||height>MAX_IMAGE_DIMENSION||width*height>MAX_IMAGE_PIXELS?'too-large':null
/** Alt text is required unless the slot is decorative. Returns a message, or null when it is fine. */
export function validateAlt(alt:string,decorative:boolean):string|null{
  if(!decorative&&!alt.trim())return 'Describe the image in a few words.'
  return alt.trim().length>MAX_ALT_LENGTH?`Keep the description under ${MAX_ALT_LENGTH} characters.`:null
}
/** Keeps a focal point inside the image; anything that isn't a number becomes the centre. */
export function clampFocal(f:FocalPoint):FocalPoint{
  const c=(n:number)=>Number.isFinite(n)?Math.round(Math.min(1,Math.max(0,n))*100)/100:.5
  return {x:c(f.x),y:c(f.y)}
}
const messages:Record<ImageErrorCode,(o:{minWidth?:number;slots?:string})=>string>={
  type:()=>"This file type isn't supported. Please choose a JPEG, PNG, WebP or AVIF image.",
  size:()=>`This image is larger than ${MAX_IMAGE_MB} MB. Please choose a smaller file.`,
  'too-small':o=>o.minWidth?`This image is too small. It needs to be at least ${o.minWidth} pixels wide.`:'This image is too small for this spot.',
  'too-large':()=>`This image has too many pixels. Please choose one under ${MAX_IMAGE_PIXELS/1e6} megapixels and ${MAX_IMAGE_DIMENSION} pixels on each side.`,
  stopped:()=>'The upload stopped. Check your connection and try again.',
  'processing-failed':()=>"We couldn't process this image. Try again, or choose a different file.",
  'in-use':o=>o.slots?`This image is still in use: ${o.slots}. Replace it there first.`:'This image is still in use. Replace it there first.',
  forbidden:()=>"You don't have permission to change images.",
}
export const isImageError=(e:string):e is ImageErrorCode=>Object.hasOwn(messages,e)
/** Plain words for an error code; any other message passes through unchanged. */
export const imageErrorMessage=(error:string,o:{minWidth?:number;slots?:string}={})=>isImageError(error)?messages[error](o):error
/** D5 — who may change images. Used by the admin menu and by the service, so they can't disagree. */
export const canEditImages=(role:string)=>role==='owner'||role==='assistant'&&ASSISTANT_CAN_EDIT_IMAGES

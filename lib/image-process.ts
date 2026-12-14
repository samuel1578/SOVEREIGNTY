import 'server-only'
import sharp from 'sharp'
import {MAX_IMAGE_PIXELS} from './image-upload'
import {AVATAR_SIZE,variantWidths} from './images'

// PLAN.md Sprint 5.6 (SECURITY-REVIEW.md F-05, F-06) — the only code that decodes an uploaded image.
//  - Every output is re-encoded by sharp, so anything appended to the file (a polyglot payload) is dropped, and no
//    metadata is written: EXIF, GPS, XMP and ICC are all left out (sharp keeps none unless asked with keepMetadata or
//    withMetadata, which this file never calls). `.rotate()` with no angle applies the EXIF orientation first.
//  - `limitInputPixels` refuses a decompression bomb from the real header, after the app's own header check.
//  - Memory on Hostinger is unknown (PLAN.md 5.6): one decode at a time, one libvips thread, no libvips cache.
sharp.concurrency(1)
sharp.cache(false)

let queue:Promise<unknown>=Promise.resolve()
/** Runs `fn` after every earlier finalise in this process has finished. */
export function oneAtATime<T>(fn:()=>Promise<T>):Promise<T>{
  const run=queue.then(fn,fn)
  queue=run.catch(()=>{})
  return run
}

export type Encoded={width:number;height:number;variants:{width:number;body:Uint8Array}[]}
const input=(bytes:Uint8Array)=>sharp(bytes,{limitInputPixels:MAX_IMAGE_PIXELS,failOn:'error',animated:false})
const WEBP={quality:80,effort:4} as const

/** The displayed size (after EXIF orientation), from the decoder's own reading of the header. */
export async function displayedSize(bytes:Uint8Array):Promise<{width:number;height:number}>{
  const m=await input(bytes).metadata()
  const o=m.autoOrient
  const width=o?.width??m.width,height=o?.height??m.height
  if(!width||!height)throw new Error('image without a size')
  return {width,height}
}

/** WebP variants for a site image: the widths in lib/images.ts, never wider than the source. */
export async function encodeSlotImage(bytes:Uint8Array):Promise<Encoded>{
  const size=await displayedSize(bytes)
  const variants:Encoded['variants']=[]
  for(const w of variantWidths(size.width)){
    const out=await input(bytes).rotate().resize({width:w,withoutEnlargement:true}).webp(WEBP).toBuffer({resolveWithObject:true})
    variants.push({width:out.info.width,body:new Uint8Array(out.data)})
  }
  return {...size,variants}
}

/** One square WebP for a profile photo, cropped around the most interesting part. */
export async function encodeAvatar(bytes:Uint8Array):Promise<Encoded>{
  const size=await displayedSize(bytes)
  const side=Math.min(AVATAR_SIZE,size.width,size.height)
  const out=await input(bytes).rotate().resize(side,side,{fit:'cover',position:'attention'}).webp(WEBP).toBuffer({resolveWithObject:true})
  return {...size,variants:[{width:out.info.width,body:new Uint8Array(out.data)}]}
}

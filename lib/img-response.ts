import 'server-only'
import {connection} from 'next/server'
import {getImageStream} from './r2'
import {avatarKey,parseVariantPath,variantKey} from './images'
import {mocksOn} from './runtime-target'
import {logError} from './log'

// PLAN.md Sprint 5.7, D53 — the two image routes share this. Each kind maps a checked UUID and width to its own R2
// prefix only, so a site path can never name a profile photo's key, or the other way round, and nothing can name an
// original. Only WebP variants that finalise re-encoded with sharp are ever streamed (SECURITY-REVIEW.md F-05, F-06).
//  - site     /img/<id>/<w>.webp   → variants/<id>/<w>.webp  public, immutable for a year (capability URL; a new
//                                                             upload is a new id, so the bytes never change)
//  - avatar   /img/a/<id>/<w>.webp → avatars/<id>/<w>.webp   private, one day: a removed photo is deleted from R2,
//                                                             and no shared cache keeps a copy
export type ImageKind='site'|'avatar'
export const IMAGE_CACHE:Record<ImageKind,string>={
  site:'public, max-age=31536000, immutable',
  avatar:'private, max-age=86400',
}
const KEY:Record<ImageKind,(id:string,width:number)=>string>={site:variantKey,avatar:avatarKey}
const notFound=(kind:ImageKind)=>new Response(null,{status:404,headers:{'Cache-Control':kind==='site'?'public, max-age=60':'private, no-store'}})

export async function serveImage(kind:ImageKind,id:string,file:string):Promise<Response>{
  await connection()
  if(mocksOn())return notFound(kind)
  const v=parseVariantPath(id,file)
  if(!v)return notFound(kind)
  try{
    const img=await getImageStream(KEY[kind](v.id,v.width))
    if(!img)return notFound(kind)
    return new Response(img.body,{headers:{
      'Content-Type':'image/webp',
      ...(img.size&&{'Content-Length':String(img.size)}),
      ...(img.etag&&{ETag:img.etag}),
      'Cache-Control':IMAGE_CACHE[kind],
      'X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy':'same-origin',
    }})
  }catch(e){
    logError('img-'+kind,e)
    return new Response(null,{status:502,headers:{'Cache-Control':'no-store'}})
  }
}

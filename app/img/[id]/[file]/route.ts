import {connection} from 'next/server'
import {getImageStream} from '@/lib/r2'
import {parseVariantPath,variantKey} from '@/lib/images'
import {mocksOn} from '@/lib/runtime-target'
import {logError} from '@/lib/log'

// PLAN.md Sprint 5.7 — the only public address of an uploaded image: /img/<asset id>/<width>.webp.
// It streams one WebP variant that finalise re-encoded with sharp (SECURITY-REVIEW.md F-05, F-06). Originals live under
// originals/ in the same private bucket and have no route: this handler builds only variants/<id>/<w>.webp keys, from a
// UUID and a number, so no request can name any other object. Not /media: public/media already serves the films.
// A key never changes its bytes (a new upload is a new id), so the response is cached for good.
type Props={params:Promise<{id:string;file:string}>}
const notFound=()=>new Response(null,{status:404,headers:{'Cache-Control':'public, max-age=60'}})

export async function GET(_:Request,{params}:Props){
  await connection()
  if(mocksOn())return notFound()
  const {id,file}=await params
  const v=parseVariantPath(id,file)
  if(!v)return notFound()
  try{
    const img=await getImageStream(variantKey(v.id,v.width))
    if(!img)return notFound()
    return new Response(img.body,{headers:{
      'Content-Type':'image/webp',
      ...(img.size&&{'Content-Length':String(img.size)}),
      ...(img.etag&&{ETag:img.etag}),
      'Cache-Control':'public, max-age=31536000, immutable',
      'X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy':'same-origin',
    }})
  }catch(e){
    logError('img',e)
    return new Response(null,{status:502,headers:{'Cache-Control':'no-store'}})
  }
}

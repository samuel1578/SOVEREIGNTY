import {connection} from 'next/server'
import {putMockImage,readMockImage} from '@/lib/services/media'
import {withRequest} from '@/lib/services/request'
import {MAX_IMAGE_BYTES} from '@/lib/image-upload'

// Mock only — stands in for R2 so uploads have real progress and an address. Delete in PLAN.md Sprint 5.6.
// Same-origin, in memory, gone on restart. Answers an `ImageErrorCode` as plain text when refused.
type Props={params:Promise<{id:string}>}
const refuse=(code:string)=>new Response(code,{status:code==='forbidden'?403:code==='size'?413:400})

export async function PUT(request:Request,{params}:Props){
  const {id}=await params,length=Number(request.headers.get('content-length'))
  if(!(length>0))return refuse('stopped')
  if(length>MAX_IMAGE_BYTES)return refuse('size')
  const error=await withRequest(()=>putMockImage(id,()=>request.arrayBuffer()))
  return error?refuse(error):new Response(null,{status:204})
}

export async function GET(_:Request,{params}:Props){
  await connection()
  const img=readMockImage((await params).id)
  if(!img)return new Response(null,{status:404})
  // An id never changes its image, so it can be cached for good. The type was detected at finalise, never the client's.
  return new Response(img.bytes,{headers:{'Content-Type':img.mime,'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}})
}

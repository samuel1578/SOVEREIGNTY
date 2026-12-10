import {revalidateTag} from 'next/cache'
import {env} from '@/lib/env'
import {limit} from '@/lib/rate-limit'
import {logError} from '@/lib/log'
import {clientAddress} from '@/lib/services/request'
import {MAX_BODY,SIGNATURE_HEADER,freshTimestamp,parseBody,tagsFor,validSignature} from '@/lib/revalidate'

// Cache invalidation (PLAN.md "Cache invalidation", D50) — the database's 0013 triggers and `pnpm cache:refresh` POST
// here after a write that no admin action expired (an SQL editor or dashboard edit). Order: rate limit, size cap, then
// the HMAC over the raw body (constant time), then the timestamp, then the allowlist (lib/revalidate.ts). Only table
// names and the tag count are logged; the body, the signature and the secret never are.
const none=(status:number,headers?:HeadersInit)=>new Response(null,{status,headers})

/** The body as text, or null once it passes `max` bytes (the rest is never read). */
async function readCapped(request:Request,max:number):Promise<string|null>{
  if(!request.body)return ''
  const reader=request.body.getReader(),chunks:Uint8Array[]=[]
  let size=0
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    size+=value.byteLength
    if(size>max){await reader.cancel();return null}
    chunks.push(value)
  }
  return new TextDecoder().decode(Buffer.concat(chunks))
}

function secret():string|undefined{
  try{return env('REVALIDATE_SECRET')}catch(e){logError('revalidate-env',e);return undefined}
}

export async function POST(request:Request){
  try{await limit('revalidate',[clientAddress(request.headers)??'unknown'])}catch{return none(429)}
  const key=secret()
  if(!key)return none(503)
  if(Number(request.headers.get('content-length'))>MAX_BODY)return none(413)
  const raw=await readCapped(request,MAX_BODY)
  if(raw===null)return none(413)
  if(!validSignature(raw,request.headers.get(SIGNATURE_HEADER),key))return none(401)
  let json:unknown
  try{json=JSON.parse(raw)}catch{return none(400)}
  const body=parseBody(json)
  if(!body)return none(400)
  if(!freshTimestamp(body.ts))return none(401)
  const {tables,tags}=tagsFor(body.tables)
  for(const tag of tags)revalidateTag(tag,'max')
  console.info(`[rts revalidate] tables=${tables.join(',')||'-'} tags=${tags.length}`)
  return none(204)
}

const notAllowed=()=>none(405,{Allow:'POST'})
export {notAllowed as GET,notAllowed as PUT,notAllowed as PATCH,notAllowed as DELETE}

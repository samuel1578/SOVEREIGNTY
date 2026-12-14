import {createHash,timingSafeEqual} from 'node:crypto'
import {connection} from 'next/server'
import {sweepImageUploads} from '@/lib/backend/image-sweep'
import {mocksOn} from '@/lib/runtime-target'
import {logError} from '@/lib/log'

// D53 — the image upload sweep (lib/backend/image-sweep.ts), called by a scheduled job (deploy docs: every 15 minutes).
// Auth: `Authorization: Bearer <CRON_SECRET>`, compared in constant time. With no CRON_SECRET (or with mocks on) the
// route does not exist: 404. The answer is never cached.
const NO_STORE={'Cache-Control':'no-store'}
const digest=(s:string)=>createHash('sha256').update(s,'utf8').digest()

export async function POST(request:Request){
  await connection()
  const secret=process.env.CRON_SECRET?.trim()
  if(!secret||mocksOn())return new Response(null,{status:404,headers:NO_STORE})
  const [scheme,token='']=(request.headers.get('authorization')??'').split(' ')
  if(scheme!=='Bearer'||!timingSafeEqual(digest(token),digest(secret)))return new Response(null,{status:401,headers:NO_STORE})
  try{
    return Response.json(await sweepImageUploads(),{headers:NO_STORE})
  }catch(e){
    logError('image-sweep',e)
    return Response.json({error:'sweep failed'},{status:500,headers:NO_STORE})
  }
}

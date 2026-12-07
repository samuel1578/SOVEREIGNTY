import {saveProgress,saveAudioProgress} from '@/lib/services/member'
import {actor,session} from '@/lib/services/store'
import {withRequest} from '@/lib/services/request'
import {mocksOn} from '@/lib/runtime-target'
import {progressBody} from '@/lib/schemas/public'

// F-023 — receives `navigator.sendBeacon` progress on pagehide (Server Actions can't be beaconed).
// F-14 (Sprint 5.1) — the session is checked before the body is touched, and the body is read only up to MAX_BODY:
// a larger one is refused with 413 without being read in full. Then the zod schema (F-16), then saveProgress, which
// checks the item and the rate limit.
// Sprint 5.10 — the same route carries a lesson or a free-audio position; the service writes it with the member's own
// client, so RLS re-checks private.can_play_lesson or private.can_play_audio (0012).
/** Bytes. A real beacon is about 80. */
const MAX_BODY=1024
/** Signed in, mock or live. Mocks off the session is the actor withRequest resolved, never a cookie. */
const signedIn=()=>mocksOn()?!!session():!!actor()?.member.id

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

export async function POST(request:Request){
  return withRequest(async()=>{
    if(!signedIn())return new Response(null,{status:401})
    if(Number(request.headers.get('content-length'))>MAX_BODY)return new Response(null,{status:413})
    const text=await readCapped(request,MAX_BODY)
    if(text===null)return new Response(null,{status:413})
    let json:unknown
    try{json=JSON.parse(text)}catch{return new Response(null,{status:400})}
    const body=progressBody.safeParse(json)
    if(!body.success)return new Response(null,{status:400})
    const {lessonId,audioId,positionSeconds,completed}=body.data
    const r=lessonId
      ?await saveProgress(lessonId,positionSeconds,completed===true)
      :await saveAudioProgress(audioId!,positionSeconds,completed===true)
    return new Response(null,{status:r.ok?204:400})
  })
}

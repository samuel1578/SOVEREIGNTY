import {NextResponse,type NextRequest} from 'next/server'
import {createHash,timingSafeEqual} from 'node:crypto'
import {mocksOn,reviewOn} from './lib/runtime-target'
import {refreshSession,syncHint,redirectWith} from './lib/supabase/proxy'
import {parseIdentity,isMemberIdentity} from './lib/identity'

// D29 / F-13 — a preview deploy is password-protected on every path, including static assets, API routes,
// Server Actions and the mock image route. With a missing or empty credential it fails closed with 503.
// Credentials are server-only, compared in constant time, and never logged.
const same=(a:string,b:string)=>timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest())
function previewGate(request:NextRequest):NextResponse|null{
  if(process.env.DEPLOY_TARGET!=='preview')return null
  const user=process.env.PREVIEW_AUTH_USER,password=process.env.PREVIEW_AUTH_PASSWORD
  if(!user?.trim()||!password?.trim())return new NextResponse(null,{status:503})
  const [scheme,value='']=(request.headers.get('authorization')||'').split(' ')
  let ok=false
  if(scheme==='Basic'&&value){
    const decoded=Buffer.from(value,'base64').toString('utf8'),i=decoded.indexOf(':')
    if(i>=0){
      const userOk=same(decoded.slice(0,i),user),passwordOk=same(decoded.slice(i+1),password)
      ok=userOk&&passwordOk
    }
  }
  return ok?null:new NextResponse(null,{status:401,headers:{'WWW-Authenticate':'Basic realm="Preview"'}})
}

// D8 — request-time gate (Next 16 `proxy`, formerly middleware). Server actions re-check role on every call; this
// only stops the staff/member shells being served to the wrong people.
// Mocks off (Sprint 5.3): the Supabase session is refreshed here and /account needs a verified signed-in user.
// /admin stays closed with mocks off until Sprint 5.4 (staff from public.profiles, no MFA screen, D33).
export async function proxy(request:NextRequest){
  const gate=previewGate(request)
  if(gate)return gate
  const {pathname}=request.nextUrl
  const to=(path:string)=>NextResponse.redirect(new URL(path,request.url))
  const isAdmin=pathname==='/admin'||pathname.startsWith('/admin/')
  const isAccount=pathname==='/account'||pathname.startsWith('/account/')
  if(!mocksOn()){
    // Static files and build assets carry no session work.
    if(pathname.startsWith('/_next/')||/\.[a-z0-9]{2,5}$/i.test(pathname))return NextResponse.next()
    const {response,userId}=await refreshSession(request)
    syncHint(request,response,!!userId)
    if(isAdmin&&pathname!=='/admin/security')return redirectWith(response,new URL('/admin/security',request.url))
    if(isAccount&&!userId)return redirectWith(response,new URL('/sign-in?next='+encodeURIComponent(pathname),request.url))
    return response
  }
  const id=reviewOn()?parseIdentity(request.cookies.get('rts-review')?.value):'visitor'
  const staff=id==='owner'||id==='assistant'
  if(isAdmin){
    if(pathname==='/admin/security')return NextResponse.next()
    if(!staff)return to('/admin/security')
    if(request.cookies.get('rts-mfa')?.value!==id)return to('/admin/security?next='+encodeURIComponent(pathname))
  }
  if(isAccount&&!(isMemberIdentity(id)||staff))
    return to('/sign-in?next='+encodeURIComponent(pathname))
  return NextResponse.next()
}
